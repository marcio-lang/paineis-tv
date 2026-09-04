import sys
import os
import time
import datetime
import traceback
from pathlib import Path

def log_crash(title, message=""):
    try:
        crash_file = Path(__file__).resolve().parent / "crash.log"
        with open(crash_file, "a", encoding="utf-8") as f:
            f.write(f"--- {title} ({datetime.datetime.now()}) ---\n")
            if message:
                f.write(f"{message}\n")
            traceback.print_exc(file=f)
            f.write("\n")
    except Exception:
        pass


def run_headless():
    from agent_core import SyncAgentCore
    agent = SyncAgentCore()
    agent.start()
    print("\n[INFO] Agente em execução em modo console/headless. Pressione Ctrl+C para encerrar.\n")
    try:
        while True:
            time.sleep(1)
    except (KeyboardInterrupt, SystemExit):
        print("\n[INFO] Encerrando agente...")
        agent.stop()


def run_tray():
    try:
        from tray_app import TrayApplication
        app = TrayApplication()
        app.run()
    except Exception as e:
        log_crash("TRAY_APP_FALLBACK", f"Falha ao iniciar interface de bandeja ({e}). Iniciando em modo console.")
        print(f"[AVISO] Não foi possível iniciar a bandeja do sistema ({e}). Executando em modo console...")
        run_headless()


if __name__ == "__main__":
    is_headless = "--headless" in sys.argv or "--cli" in sys.argv or os.environ.get("HEADLESS") == "1"

    try:
        if is_headless:
            run_headless()
        else:
            run_tray()
    except BaseException as exc:
        log_crash("RUNTIME_FATAL_ERROR", str(exc))
        sys.exit(1)
