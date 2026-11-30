param([switch] $SoloApi)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $raiz 'backend'
$python = Join-Path $backend '.venv/Scripts/python.exe'
$frontend = Join-Path $raiz 'frontend'
if (!(Test-Path -LiteralPath $python)) { throw 'Ejecuta scripts/configurar.ps1 para instalar la API.' }

$puertos = if ($SoloApi) { @(8001) } else { @(8001, 5173) }
$usados = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port
foreach ($puerto in $puertos) {
    if ($puerto -in $usados) { throw "El puerto $puerto está ocupado." }
}

if ($SoloApi) {
    Push-Location $backend
    try { & $python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 }
    finally { Pop-Location }
    exit $LASTEXITCODE
}

$api = Start-Process -FilePath $python -ArgumentList '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8001' -WorkingDirectory $backend -WindowStyle Hidden -PassThru
Push-Location $frontend
try { & npm.cmd run dev }
finally {
    Pop-Location
    if (!$api.HasExited) { Stop-Process -Id $api.Id }
}
