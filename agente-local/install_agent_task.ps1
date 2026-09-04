$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$taskName = "PainelTVSyncAgent"
$agentScript = Join-Path $scriptDir "sync_agent.py"

# Localiza pythonw.exe (ou python.exe)
$pythonwCmd = Get-Command pythonw -ErrorAction SilentlyContinue
if ($pythonwCmd) {
    $pythonExe = $pythonwCmd.Source
} else {
    $pythonExe = (Get-Command python -ErrorAction Stop).Source
}

if (-not (Test-Path $agentScript)) {
    throw "Arquivo sync_agent.py nao encontrado em: $scriptDir"
}

# Ação com WorkingDirectory explícito para evitar falha com caminhos relativos no Windows
$action = New-ScheduledTaskAction -Execute $pythonExe -Argument "`"$agentScript`"" -WorkingDirectory $scriptDir

# Disparo no logon do usuário (garante ambiente gráfico com bandeja e acesso aos arquivos)
$trigger = New-ScheduledTaskTrigger -AtLogOn

# Configurações resilientes:
# - ExecutionTimeLimit = 0 (TEMPO ILIMITADO: nunca encerra compulsoriamente após 72h)
# - RestartCount = 5 e RestartInterval = 1 min (reinicia automaticamente em caso de falha)
# - StartWhenAvailable (se o computador estava desligado no horário, inicia assim que ligar)
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Days 0) `
    -RestartCount 5 `
    -RestartInterval (New-TimeSpan -Minutes 1)

$principal = New-ScheduledTaskPrincipal `
    -UserId "$env:USERDOMAIN\$env:USERNAME" `
    -LogonType Interactive `
    -RunLevel Highest

Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Force | Out-Null

Write-Host "============================================================" -ForegroundColor Green
Write-Host " SUCESSO: Tarefa '$taskName' registrada com tempo ilimitado!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host "Configurações aplicadas:"
Write-Host " - Limite de tempo de execução: ILIMITADO (não encerra após 72h)"
Write-Host " - Recuperação automática: 5 tentativas a cada 1 minuto"
Write-Host " - Diretório de trabalho: $scriptDir"
Write-Host ""
Write-Host "Para iniciar a tarefa agora:"
Write-Host "  Start-ScheduledTask -TaskName $taskName"
Write-Host ""
