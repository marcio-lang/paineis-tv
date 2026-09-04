$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

# Localiza pythonw.exe (execução sem janela preta de console)
$pythonwCmd = Get-Command pythonw -ErrorAction SilentlyContinue
if (-not $pythonwCmd) {
    $pythonCmd = Get-Command python -ErrorAction SilentlyContinue
    if (-not $pythonCmd) {
        throw "Python não encontrado no PATH do sistema. Instale o Python com a opção 'Add Python to PATH'."
    }
    $pythonExe = $pythonCmd.Source
} else {
    $pythonExe = $pythonwCmd.Source
}

$trayScript = Join-Path $scriptDir "tray_app.py"
if (-not (Test-Path $trayScript)) {
    throw "Arquivo tray_app.py não encontrado em $scriptDir"
}

# 1. Cria atalho na pasta 'Inicializar' do Windows (Startup)
$startupFolder = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupFolder "PainelTVSyncAgent.lnk"

$wshShell = New-Object -ComObject WScript.Shell
$shortcut = $wshShell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $pythonExe
$shortcut.Arguments = "`"$trayScript`""
$shortcut.WorkingDirectory = $scriptDir
$shortcut.Description = "Agente Local de Sincronizacao de Precos do Painel TV"
$shortcut.Save()

Write-Host "============================================================" -ForegroundColor Green
Write-Host " SUCESSO: Inicializacao automatica configurada!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host "O Agente de Preços agora iniciará automaticamente com o Windows."
Write-Host "Atalho criado em: $shortcutPath"
Write-Host ""
Write-Host "Para iniciar o agente agora mesmo na bandeja, execute:"
Write-Host "  Start-Process -FilePath `"$pythonExe`" -ArgumentList `"`"$trayScript`"`" -WorkingDirectory `"$scriptDir`""
Write-Host ""
