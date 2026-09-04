import subprocess
import sys
import time
from pathlib import Path

agent_script = Path(__file__).resolve().parent / "sync_agent.py"
log_file = Path(__file__).resolve().parent / "diagnostic_output.log"

print("====================================================")
print("=== INICIANDO DIAGNÓSTICO DO AGENTE LOCAL ===")
print("====================================================")
print(f"Script do Agente: {agent_script}")
print(f"Arquivo de Log:   {log_file}")
print("Pressione CTRL+C para encerrar o diagnóstico manualmente.")
print("====================================================\n")

try:
    with open(log_file, "w", encoding="utf-8") as f:
        f.write("=== LOG DE DIAGNÓSTICO DO AGENTE LOCAL ===\n")
        f.write(f"Iniciado em: {time.asctime()}\n\n")
        f.flush()
        
        # Executa o sync_agent.py capturando stdout e stderr juntos
        process = subprocess.Popen(
            [sys.executable, str(agent_script)],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8"
        )
        
        try:
            # Lê a saída linha por linha e imprime no console e no arquivo
            for line in process.stdout:
                sys.stdout.write(line)
                sys.stdout.flush()
                f.write(line)
                f.flush()
        except KeyboardInterrupt:
            print("\n[DIAGNÓSTICO] Interrupção detectada. Finalizando o agente...")
            process.terminate()
            
        process.wait()
        
        f.write(f"\n=== PROCESSO FINALIZADO ===\n")
        f.write(f"Código de Retorno (Exit Code): {process.returncode}\n")
        f.write(f"Finalizado em: {time.asctime()}\n")
        
    print("\n====================================================")
    print("=== O AGENTE ENCERROU O PROCESSO ===")
    print(f"Código de saída: {process.returncode}")
    print(f"Os detalhes foram salvos em: {log_file}")
    print("====================================================")
    
except Exception as e:
    print(f"Erro ao executar o diagnóstico: {e}")

# Mantém a janela do console aberta no Windows para o usuário ler o resultado
input("\nPressione Enter para fechar esta janela...")
