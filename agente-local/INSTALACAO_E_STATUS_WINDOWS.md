# Instalação, Operação e Status do Agente Local no Windows

Este documento descreve como instalar, configurar e operar o **Agente Local de Sincronização de Preços do Painel TV**.
O sistema conta com um **ícone dinâmico na bandeja do Windows (System Tray)**, **janela visual de status em tempo real**, **detecção híbrida à prova de falhas** e **mecanismo de auto-recuperação contínua**.

---

## 1. O que há de novo na versão resiliente?

1. **Bandeja do Sistema (System Tray)**:
   - Fica ativo discretamente ao lado do relógio do Windows.
   - Ícone com cores em tempo real:
     - 🟢 **Verde**: Operando normalmente (último envio com sucesso).
     - 🟡 **Amarelo**: Sincronizando preços ou aguardando debounce.
     - 🔴 **Vermelho**: Alerta (arquivo ausente, erro de conexão ou token inválido).
2. **Janela Visual de Status**:
   - Ao clicar no ícone da bandeja, abre uma interface gráfica nativa com:
     - Estado de saúde geral e estatísticas de envios.
     - Detalhes do arquivo da balança (MGV/Toledo): tamanho, data de modificação e status.
     - Botão **"⚡ Sincronizar Agora"** para forçar atualização imediata.
     - Botão **"🌐 Testar Conexão"** para validar comunicação com o servidor na nuvem.
     - Log em tempo real das últimas ações.
3. **Detecção Híbrida (Watchdog + Polling Fallback)**:
   - Monitora eventos imediatos do Windows e realiza checagem periódica a cada 20 segundos. Se o Windows suspender ou o Watchdog perder algum evento de arquivo, o polling de segurança detecta e sincroniza automaticamente.
4. **Proteção contra Bloqueio de Arquivo (Anti File-Lock)**:
   - Trata tentativas de leitura enquanto o SGLinx/Toledo está gerando o `ITENSMGV.TXT`, aguardando a liberação do arquivo sem falhar o processo.
5. **Correção Definitiva de Paradas no Windows**:
   - Elimina o limite de 72 horas do Agendador de Tarefas do Windows configurando tempo ilimitado (`ExecutionTimeLimit = 0`) e 5 tentativas de auto-reinício.
   - Disponibiliza início automático via pasta `Inicializar` do usuário.

---

## 2. Estrutura de Arquivos

Recomenda-se manter os arquivos em `C:\agente-local`:

```text
C:\agente-local\
  config.json                  <- Configurações de conexão e arquivo
  requirements.txt             <- Dependências Python (requests, watchdog, pystray, pillow)
  agent_core.py                <- Núcleo resiliente de sincronização e detecção híbrida
  status_window.py             <- Interface gráfica nativa de status (Tkinter)
  tray_app.py                  <- Aplicação de bandeja do Windows (System Tray)
  sync_agent.py                <- Ponto de entrada universal (inicia bandeja ou console)
  retry_queue.py               <- Gerenciador da fila de retentativas
  start_agent.ps1              <- Script para iniciar o agente manualmente
  setup_autostart.ps1          <- Configura início automático na inicialização do Windows
  install_agent_task.ps1       <- Registra tarefa agendada (tempo ilimitado)
  logs\sync.log                <- Log rotativo com histórico de operações
  pendentes\                   <- Fila de arquivos em retry
```

---

## 3. Pré-Requisitos e Instalação

1. **Python 3.8 ou superior** instalado no Windows com a opção *"Add Python to PATH"* marcada.
2. Abra o PowerShell como Administrador e instale as dependências:
   ```powershell
   cd C:\agente-local
   pip install -r requirements.txt
   ```

---

## 4. Configuração (`config.json`)

Edite o arquivo `config.json` com os dados da sua loja:

```json
{
  "arquivo_monitorado": "C:\\SGLinx\\TOLEDO\\ITENSMGV.TXT",
  "api_url": "https://ofertascaique.cloud/api/importar-precos",
  "token": "SEU_TOKEN_DE_SINCRONIZACAO",
  "debounce_segundos": 10,
  "retry_segundos": 60
}
```

* `arquivo_monitorado`: Caminho completo do arquivo gerado pelo software de balança (ex: Toledo/MGV).
* `api_url`: Endpoint de importação de preços da sua aplicação na nuvem.
* `token`: Token Bearer configurado no backend.
* `debounce_segundos`: Tempo de espera (em segundos) para agrupar alterações repetidas antes do envio.
* `retry_segundos`: Intervalo entre tentativas caso o servidor esteja temporariamente inacessível.

---

## 5. Como Iniciar e Configurar a Inicialização Automática

### Opção A — Inicialização Automática na Bandeja (Recomendado):
Execute o script no PowerShell:
```powershell
powershell -ExecutionPolicy Bypass -File .\setup_autostart.ps1
```
* Isso cria o atalho `PainelTVSyncAgent.lnk` na pasta `Inicializar` do Windows.
* Toda vez que o computador for ligado e o usuário fizer login, o ícone aparecerá automaticamente na bandeja do sistema.

### Opção B — Iniciar Imediatamente em Segundo Plano:
```powershell
powershell -ExecutionPolicy Bypass -File .\start_agent.ps1 -Background
```

### Opção C — Agendador de Tarefas do Windows (Serviço sem Limite de 72h):
```powershell
powershell -ExecutionPolicy Bypass -File .\install_agent_task.ps1
```

---

## 6. Como Usar a Bandeja do Sistema (System Tray)

1. Localize o ícone do **Painel TV** junto ao relógio do Windows (na bandeja oculta).
2. **Clique no ícone**: Abre imediatamente a **Janela Visual de Status**.
3. **Clique com o Botão Direito no ícone**:
   - **📊 Visualizar Status**: Exibe a janela gráfica com todos os detalhes.
   - **⚡ Sincronizar Agora**: Força a leitura do arquivo e o envio para a nuvem na hora.
   - **🌐 Testar Conexão com a Nuvem**: Verifica se o servidor e o token estão operacionais.
   - **📄 Ver Arquivo de Log**: Abre o arquivo `sync.log` no Bloco de Notas.
   - **📁 Abrir Pasta do Agente**: Abre a pasta de instalação no Windows Explorer.
   - **🔄 Reiniciar Agente**: Reinicia todos os observadores e threads do agente.
   - **❌ Sair**: Finaliza o agente de sincronização.

---

## 7. Solução de Problemas (Troubleshooting)

* **O ícone está vermelho**:
  - Abra a janela de status clicando no ícone.
  - Verifique se o caminho do arquivo `ITENSMGV.TXT` existe e está acessível.
  - Clique em "Testar Conexão" para verificar se a internet da loja está funcionando e se o token é válido.
* **O arquivo de log apresenta "Token inválido (401)"**:
  - Verifique o valor do campo `"token"` no `config.json`.
* **Os preços não atualizam nas TVs**:
  - Use o botão **"⚡ Sincronizar Agora"** na janela de status para realizar um teste forçado.
  - Verifique na tela se o retorno foi `HTTP 200` ou `HTTP 202`.
