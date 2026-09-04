import sys
import os
import subprocess
import datetime
from pathlib import Path
import tkinter as tk
from tkinter import ttk, messagebox
import threading


class StatusWindow:
    def __init__(self, agent_core, on_hide_callback=None):
        self.agent = agent_core
        self.on_hide_callback = on_hide_callback
        self.root = None
        self.is_visible = False
        self._after_id = None

    def create_or_show(self):
        if self.root is None:
            self._build_ui()
        else:
            self.root.deiconify()
            self.root.lift()
            self.root.focus_force()
        self.is_visible = True
        self.update_data()

    def hide(self):
        if self.root:
            self.root.withdraw()
        self.is_visible = False
        if self.on_hide_callback:
            try:
                self.on_hide_callback()
            except Exception:
                pass

    def _build_ui(self):
        self.root = tk.Tk()
        self.root.title("Painel TV — Status do Agente Local")
        self.root.geometry("680x620")
        self.root.minsize(580, 520)

        # Configurar cores modernas
        BG_COLOR = "#F8FAFC"
        CARD_BG = "#FFFFFF"
        BORDER_COLOR = "#E2E8F0"
        TEXT_MAIN = "#0F172A"
        TEXT_MUTED = "#64748B"

        self.root.configure(bg=BG_COLOR)
        self.root.protocol("WM_DELETE_WINDOW", self.hide)

        # Container Principal com padding
        main_container = tk.Frame(self.root, bg=BG_COLOR, padx=16, pady=14)
        main_container.pack(fill=tk.BOTH, expand=True)

        # 1. Header com Status Geral
        self.header_card = tk.Frame(main_container, bg=CARD_BG, highlightbackground=BORDER_COLOR, highlightthickness=1, padx=16, pady=12)
        self.header_card.pack(fill=tk.X, pady=(0, 12))

        header_left = tk.Frame(self.header_card, bg=CARD_BG)
        header_left.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)

        self.lbl_app_title = tk.Label(header_left, text="AGENTE DE SINCRONIZAÇÃO DE PREÇOS", font=("Segoe UI", 9, "bold"), fg=TEXT_MUTED, bg=CARD_BG)
        self.lbl_app_title.pack(anchor="w")

        self.status_badge_frame = tk.Frame(header_left, bg=CARD_BG)
        self.status_badge_frame.pack(anchor="w", pady=(2, 0))

        self.lbl_status_icon = tk.Label(self.status_badge_frame, text="●", font=("Segoe UI", 16), fg="#10B981", bg=CARD_BG)
        self.lbl_status_icon.pack(side=tk.LEFT, padx=(0, 6))

        self.lbl_status_text = tk.Label(self.status_badge_frame, text="Monitoramento Ativo e Operacional", font=("Segoe UI", 13, "bold"), fg="#047857", bg=CARD_BG)
        self.lbl_status_text.pack(side=tk.LEFT)

        # Botão rápido de sincronização no topo
        self.btn_sync_now = tk.Button(
            self.header_card,
            text="⚡ Sincronizar Agora",
            command=self._on_force_sync,
            font=("Segoe UI", 9, "bold"),
            bg="#2563EB",
            fg="white",
            activebackground="#1D4ED8",
            activeforeground="white",
            relief=tk.FLAT,
            padx=12,
            pady=6,
            cursor="hand2"
        )
        self.btn_sync_now.pack(side=tk.RIGHT)

        # 2. Informações em Grid (Cards)
        info_grid = tk.Frame(main_container, bg=BG_COLOR)
        info_grid.pack(fill=tk.X, pady=(0, 12))
        info_grid.columnconfigure(0, weight=1)
        info_grid.columnconfigure(1, weight=1)

        # Card: Arquivo Monitorado
        file_card = tk.Frame(info_grid, bg=CARD_BG, highlightbackground=BORDER_COLOR, highlightthickness=1, padx=12, pady=10)
        file_card.grid(row=0, column=0, sticky="nsew", padx=(0, 6))

        tk.Label(file_card, text="ARQUIVO DA BALANÇA (MGV)", font=("Segoe UI", 8, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(anchor="w")
        self.lbl_file_path = tk.Label(file_card, text="...", font=("Segoe UI", 9), fg=TEXT_MAIN, bg=CARD_BG, wraplength=280, justify=tk.LEFT)
        self.lbl_file_path.pack(anchor="w", pady=(2, 4))
        self.lbl_file_info = tk.Label(file_card, text="Verificando...", font=("Segoe UI", 8), fg=TEXT_MUTED, bg=CARD_BG)
        self.lbl_file_info.pack(anchor="w")

        # Card: Servidor & API
        server_card = tk.Frame(info_grid, bg=CARD_BG, highlightbackground=BORDER_COLOR, highlightthickness=1, padx=12, pady=10)
        server_card.grid(row=0, column=1, sticky="nsew", padx=(6, 0))

        tk.Label(server_card, text="NUVEM (OFERTAS CAIQUE)", font=("Segoe UI", 8, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(anchor="w")
        self.lbl_api_url = tk.Label(server_card, text="...", font=("Segoe UI", 9), fg=TEXT_MAIN, bg=CARD_BG, wraplength=280, justify=tk.LEFT)
        self.lbl_api_url.pack(anchor="w", pady=(2, 4))

        server_sub = tk.Frame(server_card, bg=CARD_BG)
        server_sub.pack(fill=tk.X)
        self.lbl_api_status = tk.Label(server_sub, text="Status da API", font=("Segoe UI", 8), fg=TEXT_MUTED, bg=CARD_BG)
        self.lbl_api_status.pack(side=tk.LEFT)
        self.btn_test_conn = tk.Button(
            server_sub,
            text="Testar Conexão",
            command=self._on_test_conn,
            font=("Segoe UI", 7),
            bg="#F1F5F9",
            fg=TEXT_MAIN,
            relief=tk.FLAT,
            padx=6,
            pady=2,
            cursor="hand2"
        )
        self.btn_test_conn.pack(side=tk.RIGHT)

        # 3. Métricas e Estatísticas
        metrics_frame = tk.Frame(main_container, bg=CARD_BG, highlightbackground=BORDER_COLOR, highlightthickness=1, padx=12, pady=8)
        metrics_frame.pack(fill=tk.X, pady=(0, 12))
        for col in range(4):
            metrics_frame.columnconfigure(col, weight=1)

        # Submétrica 1: Último envio
        m1 = tk.Frame(metrics_frame, bg=CARD_BG)
        m1.grid(row=0, column=0, sticky="nsew")
        tk.Label(m1, text="ÚLTIMO ENVIO", font=("Segoe UI", 7, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(anchor="w")
        self.lbl_last_sync = tk.Label(m1, text="Nunca", font=("Segoe UI", 9, "bold"), fg=TEXT_MAIN, bg=CARD_BG)
        self.lbl_last_sync.pack(anchor="w")

        # Submétrica 2: Resposta
        m2 = tk.Frame(metrics_frame, bg=CARD_BG)
        m2.grid(row=0, column=1, sticky="nsew")
        tk.Label(m2, text="STATUS RESPOSTA", font=("Segoe UI", 7, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(anchor="w")
        self.lbl_sync_resp = tk.Label(m2, text="—", font=("Segoe UI", 9, "bold"), fg="#10B981", bg=CARD_BG)
        self.lbl_sync_resp.pack(anchor="w")

        # Submétrica 3: Total OK
        m3 = tk.Frame(metrics_frame, bg=CARD_BG)
        m3.grid(row=0, column=2, sticky="nsew")
        tk.Label(m3, text="ENVIOS BEM SUCEDIDOS", font=("Segoe UI", 7, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(anchor="w")
        self.lbl_sync_count = tk.Label(m3, text="0", font=("Segoe UI", 9, "bold"), fg="#10B981", bg=CARD_BG)
        self.lbl_sync_count.pack(anchor="w")

        # Submétrica 4: Fila Pendente
        m4 = tk.Frame(metrics_frame, bg=CARD_BG)
        m4.grid(row=0, column=3, sticky="nsew")
        tk.Label(m4, text="FILA PENDENTE", font=("Segoe UI", 7, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(anchor="w")
        self.lbl_queue_count = tk.Label(m4, text="0", font=("Segoe UI", 9, "bold"), fg=TEXT_MAIN, bg=CARD_BG)
        self.lbl_queue_count.pack(anchor="w")

        # 4. Logs em Tempo Real
        log_card = tk.Frame(main_container, bg=CARD_BG, highlightbackground=BORDER_COLOR, highlightthickness=1, padx=12, pady=10)
        log_card.pack(fill=tk.BOTH, expand=True, pady=(0, 10))

        log_header = tk.Frame(log_card, bg=CARD_BG)
        log_header.pack(fill=tk.X, pady=(0, 6))

        tk.Label(log_header, text="ATIVIDADE RECENTE (LOGS)", font=("Segoe UI", 8, "bold"), fg=TEXT_MUTED, bg=CARD_BG).pack(side=tk.LEFT)

        btn_open_log_file = tk.Button(
            log_header,
            text="📄 Abrir sync.log",
            command=self._open_log_file,
            font=("Segoe UI", 7),
            bg="#F1F5F9",
            fg=TEXT_MAIN,
            relief=tk.FLAT,
            padx=6,
            pady=1,
            cursor="hand2"
        )
        btn_open_log_file.pack(side=tk.RIGHT, padx=(4, 0))

        btn_open_folder = tk.Button(
            log_header,
            text="📁 Pasta do Agente",
            command=self._open_agent_dir,
            font=("Segoe UI", 7),
            bg="#F1F5F9",
            fg=TEXT_MAIN,
            relief=tk.FLAT,
            padx=6,
            pady=1,
            cursor="hand2"
        )
        btn_open_folder.pack(side=tk.RIGHT)

        # Caixa de texto de log com barra de rolagem
        log_container = tk.Frame(log_card, bg="#0F172A")
        log_container.pack(fill=tk.BOTH, expand=True)

        scrollbar = tk.Scrollbar(log_container)
        scrollbar.pack(side=tk.RIGHT, fill=tk.Y)

        self.txt_logs = tk.Text(
            log_container,
            bg="#0F172A",
            fg="#F8FAFC",
            insertbackground="white",
            font=("Consolas", 8),
            wrap=tk.WORD,
            yscrollcommand=scrollbar.set,
            relief=tk.FLAT,
            padx=6,
            pady=6
        )
        self.txt_logs.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        scrollbar.config(command=self.txt_logs.yview)

        # 5. Barra Inferior com Dica e Botão Ocultar
        footer_frame = tk.Frame(main_container, bg=BG_COLOR)
        footer_frame.pack(fill=tk.X)

        tk.Label(
            footer_frame,
            text="💡 O agente continua rodando na bandeja oculta do Windows (perto do relógio).",
            font=("Segoe UI", 8),
            fg=TEXT_MUTED,
            bg=BG_COLOR
        ).pack(side=tk.LEFT)

        btn_hide = tk.Button(
            footer_frame,
            text="Minimizar para Bandeja",
            command=self.hide,
            font=("Segoe UI", 8),
            bg="#E2E8F0",
            fg=TEXT_MAIN,
            relief=tk.FLAT,
            padx=10,
            pady=4,
            cursor="hand2"
        )
        btn_hide.pack(side=tk.RIGHT)

        # Inicia loop de atualização periódica
        self._schedule_refresh()

    def _schedule_refresh(self):
        if self.root:
            self.update_data()
            self._after_id = self.root.after(2000, self._schedule_refresh)

    def update_data(self):
        if not self.root or not self.is_visible:
            return

        try:
            snapshot = self.agent.get_status_snapshot()

            # Status visual badge
            st = snapshot["status"]
            if st == "ok":
                self.lbl_status_icon.config(text="●", fg="#10B981")
                self.lbl_status_text.config(text="Operando Normalmente (Vigilante Ativo)", fg="#047857")
            elif st == "syncing":
                self.lbl_status_icon.config(text="●", fg="#F59E0B")
                self.lbl_status_text.config(text="Sincronizando Preços com a Nuvem...", fg="#B45309")
            elif st == "error":
                self.lbl_status_icon.config(text="●", fg="#EF4444")
                err = snapshot.get("last_error", "Erro detectado")
                self.lbl_status_text.config(text=f"Atenção: {err[:50]}", fg="#B91C1C")
            else:
                self.lbl_status_icon.config(text="●", fg="#64748B")
                self.lbl_status_text.config(text="Agente Parado", fg="#334155")

            # Arquivo
            self.lbl_file_path.config(text=snapshot["watched_file"])
            if snapshot["file_exists"]:
                kb = snapshot["file_size_bytes"] / 1024.0
                self.lbl_file_info.config(
                    text=f"✓ Arquivo Localizado ({kb:.1f} KB) | Modificado: {snapshot['file_mtime_str']}",
                    fg="#047857"
                )
            else:
                self.lbl_file_info.config(text="✗ Arquivo não encontrado no caminho indicado!", fg="#DC2626")

            # Servidor
            self.lbl_api_url.config(text=snapshot["api_url"])

            # Métricas
            self.lbl_last_sync.config(text=snapshot["last_sync_time"])
            
            resp = snapshot["last_sync_response"] or snapshot["last_sync_status"]
            self.lbl_sync_resp.config(text=resp)
            if snapshot["last_sync_status"] == "Sucesso":
                self.lbl_sync_resp.config(fg="#10B981")
            elif snapshot["last_sync_status"] == "Falha":
                self.lbl_sync_resp.config(fg="#EF4444")

            self.lbl_sync_count.config(text=str(snapshot["total_syncs_ok"]))
            
            pq = snapshot["pending_count"]
            self.lbl_queue_count.config(text=str(pq))
            if pq > 0:
                self.lbl_queue_count.config(fg="#F59E0B")
            else:
                self.lbl_queue_count.config(fg=TEXT_MAIN if 'TEXT_MAIN' in locals() else "#0F172A")

            # Logs
            recent_logs = self.agent.mem_log_handler.get_recent_lines()
            if recent_logs:
                text_content = "\n".join(recent_logs[-35:])
                self.txt_logs.delete("1.0", tk.END)
                self.txt_logs.insert(tk.END, text_content)
                self.txt_logs.see(tk.END)

        except Exception as exc:
            pass

    def _on_force_sync(self):
        self.btn_sync_now.config(state=tk.DISABLED, text="Enviando...")
        def _task():
            success = self.agent.force_sync_now()
            if self.root:
                def _done():
                    self.btn_sync_now.config(state=tk.NORMAL, text="⚡ Sincronizar Agora")
                    self.update_data()
                    if success:
                        messagebox.showinfo("Sincronização", "Arquivo enviado com sucesso para o servidor!")
                    else:
                        messagebox.showwarning("Aviso", "Falha ao enviar arquivo. O item foi para a fila de retentativa.")
                self.root.after(0, _done)
        threading.Thread(target=_task, daemon=True).start()

    def _on_test_conn(self):
        self.btn_test_conn.config(state=tk.DISABLED, text="Testando...")
        def _task():
            ok, msg = self.agent.test_connection()
            if self.root:
                def _done():
                    self.btn_test_conn.config(state=tk.NORMAL, text="Testar Conexão")
                    if ok:
                        messagebox.showinfo("Teste de Conexão", f"Conexão com a nuvem bem sucedida!\n\n{msg}")
                    else:
                        messagebox.showerror("Erro de Conexão", f"Falha ao conectar no servidor:\n\n{msg}")
                self.root.after(0, _done)
        threading.Thread(target=_task, daemon=True).start()

    def _open_log_file(self):
        log_file = self.agent.logs_dir / "sync.log"
        if not log_file.exists():
            with open(log_file, "w", encoding="utf-8") as f:
                f.write("Log iniciado.\n")
        try:
            if sys.platform == "win32":
                os.startfile(str(log_file))
            else:
                subprocess.Popen(["xdg-open", str(log_file)])
        except Exception as e:
            messagebox.showerror("Erro", f"Não foi possível abrir o log: {e}")

    def _open_agent_dir(self):
        try:
            if sys.platform == "win32":
                os.startfile(str(self.agent.base_dir))
            else:
                subprocess.Popen(["xdg-open", str(self.agent.base_dir)])
        except Exception as e:
            messagebox.showerror("Erro", f"Não foi possível abrir a pasta: {e}")


if __name__ == "__main__":
    from agent_core import SyncAgentCore
    agent = SyncAgentCore()
    agent.start()
    win = StatusWindow(agent)
    win.create_or_show()
    win.root.mainloop()
