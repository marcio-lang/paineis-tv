import os
import sys
import json
import time
import logging
import datetime
import threading
from pathlib import Path
from collections import deque
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

try:
    from watchdog.observers import Observer
    from watchdog.events import FileSystemEventHandler
except ImportError:
    Observer = None
    FileSystemEventHandler = object

from retry_queue import ensure_runtime_dirs, list_pending_files, queue_file, remove_pending_file


class SafeLogHandler(logging.Handler):
    """Handler de log em memória para exibição em tempo real na janela de status."""
    def __init__(self, max_lines=100):
        super().__init__()
        self.buffer = deque(maxlen=max_lines)
        self.buf_lock = threading.RLock()
        self.callback = None

    def emit(self, record):
        try:
            msg = self.format(record)
            with self.buf_lock:
                self.buffer.append(msg)
            if self.callback:
                try:
                    self.callback(msg)
                except Exception:
                    pass
        except Exception:
            self.handleError(record)

    def get_recent_lines(self):
        with self.buf_lock:
            return list(self.buffer)


class FileWatchHandler(FileSystemEventHandler):
    def __init__(self, agent):
        super().__init__()
        self.agent = agent

    def on_modified(self, event):
        self.agent.handle_fs_event(event)

    def on_created(self, event):
        self.agent.handle_fs_event(event)

    def on_moved(self, event):
        self.agent.handle_fs_event(event)


class SyncAgentCore:
    def __init__(self, config_path=None, on_status_change=None):
        self.base_dir = Path(__file__).resolve().parent
        self.config_path = Path(config_path) if config_path else (self.base_dir / "config.json")
        self.on_status_change = on_status_change
        
        self.config = self._load_config()
        self.pending_dir, self.logs_dir = ensure_runtime_dirs(self.base_dir)
        
        # In-memory log buffer
        self.mem_log_handler = SafeLogHandler(max_lines=100)
        self.logger = self._build_logger()

        self.api_url = self._sanitize_url(self.config.get("api_url", ""))
        self.watched_file = self._resolve_file_path(self.config.get("arquivo_monitorado", "ITENSMGV.TXT"))
        self.debounce_seconds = int(self.config.get("debounce_segundos", 10))
        self.retry_seconds = int(self.config.get("retry_segundos", 60))
        self.sync_token = os.environ.get("SYNC_TOKEN") or self.config.get("token", "")

        # Locks and controls
        self.send_lock = threading.Lock()
        self.timer_lock = threading.Lock()
        self.debounce_timer = None
        self.last_event_at = 0.0
        self.cooldown_until = 0.0
        self.last_handled_mtime = 0.0
        self.last_handled_size = -1
        self.is_running = False

        # Status tracking
        self.status = "iniciando"  # "ok", "syncing", "error", "stopped"
        self.last_sync_time = None
        self.last_sync_status = "Nenhuma"
        self.last_sync_response = ""
        self.last_error = ""
        self.total_syncs_ok = 0
        self.total_syncs_error = 0
        
        # Thread handles
        self.observer = None
        self.polling_thread = None
        self.retry_thread = None

        self._init_session()
        self._check_initial_file_state()

    def _load_config(self):
        try:
            with open(self.config_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            return {
                "arquivo_monitorado": "C:\\SGLinx\\TOLEDO\\ITENSMGV.TXT",
                "api_url": "https://ofertascaique.cloud/api/importar-precos",
                "token": "",
                "debounce_segundos": 10,
                "retry_segundos": 60
            }

    def _build_logger(self):
        logger = logging.getLogger("sync-agent-core")
        logger.setLevel(logging.INFO)
        logger.handlers.clear()

        formatter = logging.Formatter("%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")

        # Rotating file handler (5MB, 3 backups)
        from logging.handlers import RotatingFileHandler
        file_handler = RotatingFileHandler(
            self.logs_dir / "sync.log",
            maxBytes=5 * 1024 * 1024,
            backupCount=3,
            encoding="utf-8"
        )
        file_handler.setFormatter(formatter)
        logger.addHandler(file_handler)

        # In-memory buffer for UI
        self.mem_log_handler.setFormatter(formatter)
        logger.addHandler(self.mem_log_handler)

        # Console
        stream_handler = logging.StreamHandler()
        stream_handler.setFormatter(formatter)
        logger.addHandler(stream_handler)

        return logger

    def _init_session(self):
        self.session = requests.Session()
        retries = Retry(total=2, backoff_factor=0.5, status_forcelist=[502, 503, 504])
        self.session.mount("https://", HTTPAdapter(max_retries=retries))
        self.session.mount("http://", HTTPAdapter(max_retries=retries))

    def _sanitize_url(self, value):
        return (value or "").strip().strip("`").strip()

    def _resolve_file_path(self, value):
        path = Path(value).expanduser()
        if not path.is_absolute():
            path = (self.base_dir / path).resolve()
        return path

    def _check_initial_file_state(self):
        try:
            if self.watched_file.exists():
                stat = self.watched_file.stat()
                self.last_handled_mtime = stat.st_mtime
                self.last_handled_size = stat.st_size
        except Exception:
            pass

    def notify_status(self):
        if self.on_status_change:
            try:
                self.on_status_change(self.get_status_snapshot())
            except Exception:
                pass

    def get_status_snapshot(self):
        file_exists = self.watched_file.exists()
        file_size = 0
        file_mtime_str = "N/A"
        if file_exists:
            try:
                stat = self.watched_file.stat()
                file_size = stat.st_size
                file_mtime_str = datetime.datetime.fromtimestamp(stat.st_mtime).strftime("%d/%m/%Y %H:%M:%S")
            except Exception:
                file_mtime_str = "Bloqueado para leitura"

        pending_count = 0
        try:
            pending_count = len(list_pending_files(self.pending_dir))
        except Exception:
            pass

        return {
            "status": self.status,
            "is_running": self.is_running,
            "watched_file": str(self.watched_file),
            "file_exists": file_exists,
            "file_size_bytes": file_size,
            "file_mtime_str": file_mtime_str,
            "api_url": self.api_url,
            "has_token": bool(self.sync_token),
            "last_sync_time": self.last_sync_time.strftime("%d/%m/%Y %H:%M:%S") if self.last_sync_time else "Nunca",
            "last_sync_status": self.last_sync_status,
            "last_sync_response": self.last_sync_response,
            "last_error": self.last_error,
            "total_syncs_ok": self.total_syncs_ok,
            "total_syncs_error": self.total_syncs_error,
            "pending_count": pending_count,
            "debounce_seconds": self.debounce_seconds,
            "retry_seconds": self.retry_seconds
        }

    def _read_file_with_retry(self, file_path, max_attempts=4, delay=0.5):
        """Lê o arquivo tratando bloqueios temporários de escrita (File Lock pelo Toledo)."""
        last_exc = None
        for attempt in range(1, max_attempts + 1):
            try:
                with open(file_path, "rb") as handle:
                    data = handle.read()
                    return data
            except (PermissionError, IOError) as exc:
                last_exc = exc
                self.logger.warning(
                    "Arquivo bloqueado para leitura (tentativa %d/%d): %s. Aguardando %.1fs...",
                    attempt, max_attempts, file_path.name, delay
                )
                time.sleep(delay)
        raise last_exc or IOError(f"Falha ao ler arquivo: {file_path}")

    def _upload_file(self, file_path):
        """Envia o arquivo para a API com proteção contra bloqueio e timeout."""
        data = self._read_file_with_retry(file_path)
        
        response = self.session.post(
            self.api_url,
            headers={"Authorization": f"Bearer {self.sync_token}"},
            files={"file": (file_path.name, data, "text/plain")},
            timeout=(10, 30)  # 10s connect, 30s read
        )

        if response.status_code == 401:
            raise RuntimeError("Token de sincronizacao invalido ou expirado (401)")
        if response.status_code >= 400:
            raise RuntimeError(f"Erro do servidor ({response.status_code}): {response.text[:300]}")
        
        return response

    def _pending_already_exists(self, original_name):
        try:
            return any(path.name.endswith(original_name) for path in list_pending_files(self.pending_dir))
        except Exception:
            return False

    def _send_or_queue(self, file_path, reason, from_queue=False):
        with self.send_lock:
            if not file_path.exists():
                self.logger.warning("Arquivo nao encontrado para envio: %s", file_path)
                self.status = "error"
                self.last_error = f"Arquivo nao encontrado: {file_path.name}"
                self.notify_status()
                return False

            self.status = "syncing"
            self.notify_status()

            try:
                stat = file_path.stat()
                self.last_handled_mtime = stat.st_mtime
                self.last_handled_size = stat.st_size
            except Exception:
                pass

            success = False
            try:
                response = self._upload_file(file_path)
                self.cooldown_until = time.time() + self.debounce_seconds
                self.status = "ok"
                self.last_sync_time = datetime.datetime.now()
                self.last_sync_status = "Sucesso"
                self.last_sync_response = f"HTTP {response.status_code}"
                self.last_error = ""
                self.total_syncs_ok += 1
                
                self.logger.info(
                    "Sincronizacao concluida com sucesso! origem=%s arquivo=%s resposta=%s",
                    reason, file_path.name, response.status_code
                )

                if from_queue:
                    remove_pending_file(file_path)
                success = True

            except Exception as exc:
                self.cooldown_until = time.time() + self.debounce_seconds
                self.status = "error"
                self.last_sync_status = "Falha"
                self.last_error = str(exc)
                self.total_syncs_error += 1
                self.logger.error("Falha ao sincronizar arquivo (%s): %s", file_path.name, exc)

                try:
                    if not from_queue:
                        if not self._pending_already_exists(file_path.name):
                            queued = queue_file(file_path, self.pending_dir)
                            self.logger.info("Arquivo adicionado a fila de retry: %s", queued.name)
                        else:
                            self.logger.info("Arquivo ja esta na fila de retry.")
                except Exception as queue_exc:
                    self.logger.error("Erro ao enfileirar arquivo: %s", queue_exc)

            finally:
                self.notify_status()
            
            return success

    def _flush_debounce(self, reason):
        with self.timer_lock:
            elapsed = time.time() - self.last_event_at
            if elapsed < self.debounce_seconds:
                wait_time = self.debounce_seconds - elapsed
                self.debounce_timer = threading.Timer(wait_time, self._flush_debounce, args=(reason,))
                self.debounce_timer.daemon = True
                self.debounce_timer.start()
                return
            self.debounce_timer = None

        self._send_or_queue(self.watched_file, reason)

    def schedule_sync(self, reason):
        if time.time() < self.cooldown_until:
            self.logger.debug("Evento ignorado (cooldown): %s", reason)
            return

        with self.timer_lock:
            self.last_event_at = time.time()
            if self.debounce_timer is not None:
                self.debounce_timer.cancel()
            self.debounce_timer = threading.Timer(
                self.debounce_seconds,
                self._flush_debounce,
                args=(reason,),
            )
            self.debounce_timer.daemon = True
            self.debounce_timer.start()

        self.logger.info("Alteracao detectada (%s); sincronizando em %ds...", reason, self.debounce_seconds)
        self.status = "syncing"
        self.notify_status()

    def handle_fs_event(self, event):
        try:
            event_path = getattr(event, "dest_path", None) or getattr(event, "src_path", None)
            if not event_path:
                return

            event_str = str(Path(event_path).resolve()).lower()
            watched_str = str(self.watched_file.resolve()).lower()

            if event_str != watched_str:
                return

            self.schedule_sync(type(event).__name__)
        except Exception as exc:
            self.logger.error("Erro no processamento do evento de arquivo: %s", exc)

    def force_sync_now(self):
        """Dispara uma sincronização forçada imediata (ignora timers)."""
        self.logger.info("Sincronizacao manual disparada pelo usuario")
        with self.timer_lock:
            if self.debounce_timer is not None:
                self.debounce_timer.cancel()
                self.debounce_timer = None
        self.cooldown_until = 0.0
        return self._send_or_queue(self.watched_file, "manual_force")

    def test_connection(self):
        """Testa conexão com o servidor e validação da API."""
        try:
            health_url = self.api_url.replace("/importar-precos", "/health")
            # Tenta endpoint health ou options/post na api
            r = self.session.get(health_url, timeout=10)
            if r.status_code == 200:
                return True, f"Servidor acessível (HTTP {r.status_code})"
        except Exception:
            pass

        try:
            # Testa o próprio endpoint da API (sem enviar arquivo para checar autenticação)
            r = self.session.post(
                self.api_url,
                headers={"Authorization": f"Bearer {self.sync_token}"},
                timeout=10
            )
            if r.status_code in (200, 202, 400):
                # 400 Bad Request significa que a API está viva e respondeu (faltou apenas o arquivo)
                return True, f"API online e respondendo (HTTP {r.status_code})"
            elif r.status_code == 401:
                return False, "Token inválido (HTTP 401 Não autorizado)"
            else:
                return False, f"Servidor retornou status inesperado (HTTP {r.status_code})"
        except requests.exceptions.ConnectionError:
            return False, "Erro de conexão: Servidor inacessível ou sem internet"
        except requests.exceptions.Timeout:
            return False, "Tempo limite esgotado ao conectar no servidor"
        except Exception as e:
            return False, f"Falha na conexão: {str(e)}"

    def _polling_loop(self):
        """Verificação periódica de segurança (Fallback): detecta se o arquivo mudou mesmo se o watchdog falhar."""
        poll_interval = 20  # verifica a cada 20 segundos
        while self.is_running:
            try:
                time.sleep(poll_interval)
                if not self.is_running:
                    break

                if self.watched_file.exists():
                    stat = self.watched_file.stat()
                    current_mtime = stat.st_mtime
                    current_size = stat.st_size

                    # Se o arquivo foi modificado ou mudou de tamanho
                    if (current_mtime > self.last_handled_mtime) or (current_size != self.last_handled_size):
                        # Só agenda se passou tempo suficiente desde o último evento
                        if time.time() > self.cooldown_until:
                            self.logger.info("Polling de seguranca detectou alteracao no arquivo (mtime=%s, size=%d)", current_mtime, current_size)
                            self.schedule_sync("polling_fallback")
            except Exception as e:
                self.logger.error("Erro no loop de polling de seguranca: %s", e)

    def _retry_pending_loop(self):
        """Loop de retentativas para arquivos retidos na pasta 'pendentes'."""
        while self.is_running:
            try:
                time.sleep(self.retry_seconds)
                if not self.is_running:
                    break

                if time.time() >= self.cooldown_until:
                    pending_files = list_pending_files(self.pending_dir)
                    if pending_files:
                        self.logger.info("Tentando reenviar %d arquivo(s) pendente(s)...", len(pending_files))
                        self._send_or_queue(pending_files[0], "retry_queue", from_queue=True)
            except Exception as e:
                self.logger.error("Erro no retry de pendentes: %s", e)

    def start(self):
        """Inicia os observadores e threads de supervisão."""
        self.is_running = True
        self.status = "ok" if self.watched_file.exists() else "error"
        if not self.watched_file.exists():
            self.last_error = f"Arquivo monitorado nao existe: {self.watched_file}"

        watch_parent = self.watched_file.parent
        watch_parent.mkdir(parents=True, exist_ok=True)

        # 1. Inicia Watchdog
        if Observer:
            try:
                self.observer = Observer()
                self.observer.schedule(FileWatchHandler(self), str(watch_parent), recursive=False)
                self.observer.start()
                self.logger.info("Watcher ativo no diretorio: %s", watch_parent)
            except Exception as e:
                self.logger.error("Erro ao iniciar watchdog: %s. Operando via polling.", e)
                self.observer = None

        # 2. Inicia Polling Fallback
        self.polling_thread = threading.Thread(target=self._polling_loop, daemon=True, name="sync-polling")
        self.polling_thread.start()

        # 3. Inicia Retry Queue
        self.retry_thread = threading.Thread(target=self._retry_pending_loop, daemon=True, name="sync-retry")
        self.retry_thread.start()

        self.logger.info("Agente iniciado com sucesso. Monitorando: %s", self.watched_file)
        self.logger.info("API: %s | Debounce: %ds | Retry: %ds", self.api_url, self.debounce_seconds, self.retry_seconds)
        self.notify_status()

    def stop(self):
        """Para todas as threads de forma graciosa."""
        self.is_running = False
        self.status = "stopped"
        if self.debounce_timer:
            self.debounce_timer.cancel()
        if self.observer:
            try:
                self.observer.stop()
                self.observer.join(timeout=2)
            except Exception:
                pass
        self.logger.info("Agente encerrado.")
        self.notify_status()
