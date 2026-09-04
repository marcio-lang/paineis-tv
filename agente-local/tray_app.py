import os
import sys
import time
import subprocess
import threading
from pathlib import Path
import tkinter as tk
from tkinter import messagebox
from PIL import Image, ImageDraw, ImageFont
import pystray

from agent_core import SyncAgentCore
from status_window import StatusWindow


def create_tray_icon(color_type="green"):
    """Gera um ícone circular limpo e nítido de 64x64 para a bandeja do sistema."""
    size = 64
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    colors = {
        "green": ("#10B981", "#059669"),
        "yellow": ("#F59E0B", "#D97706"),
        "red": ("#EF4444", "#DC2626"),
        "gray": ("#6B7280", "#4B5563")
    }

    fill_color, border_color = colors.get(color_type, colors["green"])

    # Círculo externo
    draw.ellipse((4, 4, size - 4, size - 4), fill=fill_color, outline=border_color, width=3)

    # Detalhe central no ícone
    if color_type == "green":
        # Símbolo "P" de Preço/Painel ou checkmark simples
        draw.line((18, 33, 27, 43), fill="white", width=5)
        draw.line((27, 43, 46, 20), fill="white", width=5)
    elif color_type == "yellow":
        # Duas linhas horizontais (sincronizando)
        draw.rectangle((20, 24, 44, 30), fill="white")
        draw.rectangle((20, 34, 44, 40), fill="white")
    elif color_type == "red":
        # Ponto de exclamação
        draw.line((32, 18, 32, 36), fill="white", width=6)
        draw.ellipse((29, 42, 35, 48), fill="white")
    else:
        # Ponto
        draw.ellipse((26, 26, 38, 38), fill="white")

    return image


class TrayApplication:
    def __init__(self):
        self.base_dir = Path(__file__).resolve().parent
        self.agent = SyncAgentCore(on_status_change=self._on_agent_status_change)
        
        # Tkinter Root no Main Thread
        self.root = tk.Tk()
        self.root.withdraw()  # Inicia invisível
        self.status_window = StatusWindow(self.agent, on_hide_callback=None)

        # Cache de ícones
        self.icons = {
            "green": create_tray_icon("green"),
            "yellow": create_tray_icon("yellow"),
            "red": create_tray_icon("red"),
            "gray": create_tray_icon("gray"),
        }

        self.current_icon_state = "green"
        self.tray_icon = None
        self._init_tray()

    def _init_tray(self):
        menu = pystray.Menu(
            pystray.MenuItem("📊 Visualizar Status", self.show_status, default=True),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("⚡ Sincronizar Agora", self.force_sync),
            pystray.MenuItem("🌐 Testar Conexão com a Nuvem", self.test_connection),
            pystray.MenuItem("📄 Ver Arquivo de Log", self.open_log_file),
            pystray.MenuItem("📁 Abrir Pasta do Agente", self.open_folder),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("🔄 Reiniciar Agente", self.restart_agent),
            pystray.MenuItem("❌ Sair", self.exit_app),
        )

        self.tray_icon = pystray.Icon(
            name="PainelTVSyncAgent",
            icon=self.icons["green"],
            title="Painel TV — Agente de Sincronização\nStatus: Iniciando...",
            menu=menu
        )

    def _on_agent_status_change(self, snapshot):
        st = snapshot.get("status")
        new_state = "green"
        tooltip_status = "Operacional"

        if st == "ok":
            new_state = "green"
            tooltip_status = f"Operacional (Último: {snapshot.get('last_sync_time')})"
        elif st == "syncing":
            new_state = "yellow"
            tooltip_status = "Sincronizando preços agora..."
        elif st == "error":
            new_state = "red"
            tooltip_status = f"Alerta: {snapshot.get('last_error', '')[:40]}"
        else:
            new_state = "gray"
            tooltip_status = "Parado"

        if self.tray_icon:
            if new_state != self.current_icon_state:
                self.current_icon_state = new_state
                self.tray_icon.icon = self.icons[new_state]
            self.tray_icon.title = f"Painel TV Agente\n{tooltip_status}"

        # Atualiza tela visual se aberta
        if self.root and self.status_window and self.status_window.is_visible:
            self.root.after(0, self.status_window.update_data)

    def show_status(self, icon=None, item=None):
        if self.root:
            self.root.after(0, self.status_window.create_or_show)

    def force_sync(self, icon=None, item=None):
        def _task():
            ok = self.agent.force_sync_now()
            if self.tray_icon:
                if ok:
                    self.tray_icon.notify("Preços sincronizados com sucesso!", "Painel TV")
                else:
                    self.tray_icon.notify("Falha ao enviar arquivo. O item foi para a fila de retentativa.", "Painel TV")
        threading.Thread(target=_task, daemon=True).start()

    def test_connection(self, icon=None, item=None):
        def _task():
            ok, msg = self.agent.test_connection()
            if self.tray_icon:
                if ok:
                    self.tray_icon.notify(f"Conexão OK!\n{msg}", "Painel TV")
                else:
                    self.tray_icon.notify(f"Falha de Conexão:\n{msg}", "Painel TV")
        threading.Thread(target=_task, daemon=True).start()

    def open_log_file(self, icon=None, item=None):
        log_file = self.agent.logs_dir / "sync.log"
        if not log_file.exists():
            log_file.touch()
        try:
            if sys.platform == "win32":
                os.startfile(str(log_file))
            else:
                subprocess.Popen(["xdg-open", str(log_file)])
        except Exception:
            pass

    def open_folder(self, icon=None, item=None):
        try:
            if sys.platform == "win32":
                os.startfile(str(self.base_dir))
            else:
                subprocess.Popen(["xdg-open", str(self.base_dir)])
        except Exception:
            pass

    def restart_agent(self, icon=None, item=None):
        def _task():
            self.agent.logger.info("Reiniciando o agente a pedido do usuario...")
            self.agent.stop()
            time.sleep(1)
            self.agent.start()
            if self.tray_icon:
                self.tray_icon.notify("O agente local foi reiniciado com sucesso.", "Painel TV")
        threading.Thread(target=_task, daemon=True).start()

    def exit_app(self, icon=None, item=None):
        self.agent.logger.info("Encerramento solicitado pelo usuario na bandeja.")
        self.agent.stop()
        if self.tray_icon:
            self.tray_icon.stop()
        if self.root:
            self.root.after(0, self.root.destroy)

    def run(self):
        # 1. Inicia o agente de sincronização
        self.agent.start()

        # 2. Inicia o ícone da bandeja em modo desacoplado (thread de background com sua própria fila de eventos)
        self.tray_icon.run_detached()

        # Notificação inicial na bandeja
        try:
            self.tray_icon.notify("O agente de preços está em execução na bandeja.", "Painel TV")
        except Exception:
            pass

        # 3. Executa o loop do Tkinter no Main Thread (para gerenciar janelas e diálogos nativos)
        try:
            self.root.mainloop()
        except KeyboardInterrupt:
            self.exit_app()


if __name__ == "__main__":
    app = TrayApplication()
    app.run()
