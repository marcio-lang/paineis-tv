param (
    [switch]$Background,
    [switch]$Headless
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

$pythonCmd = Get-Command python -ErrorAction SilentlyContinue
$pythonwCmd = Get-Command pythonw -ErrorAction SilentlyContinue

if (-not $pythonCmd -and -not $pythonwCmd) {
    throw "Python não encontrado no PATH do sistema. Instale o Python com a opção 'Add to PATH'."
}

if ($Background) {
    $exe = if ($pythonwCmd) { $pythonwCmd.Source } else { $pythonCmd.Source }
    Write-Host "Iniciando o agente na bandeja em segundo plano..." -ForegroundColor Cyan
    Start-Process -FilePath $exe -ArgumentList "`"$scriptDir\sync_agent.py`"" -WorkingDirectory $scriptDir
    Write-Host "Agente iniciado. Verifique o ícone na bandeja do sistema (perto do relógio)." -ForegroundColor Green
} elseif ($Headless) {
    $exe = if ($pythonCmd) { $pythonCmd.Source } else { $pythonwCmd.Source }
    Write-Host "Iniciando em modo console/headless..." -ForegroundColor Cyan
    & $exe "$scriptDir\sync_agent.py" --headless
} else {
    $exe = if ($pythonCmd) { $pythonCmd.Source } else { $pythonwCmd.Source }
    Write-Host "Iniciando o Agente Local com Bandeja e Janela de Status..." -ForegroundColor Cyan
    & $exe "$scriptDir\sync_agent.py"
}
