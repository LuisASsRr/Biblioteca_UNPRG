param([switch] $SinBase)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Push-Location $raiz
try {
    if (!(Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
    $env:UV_PYTHON_INSTALL_DIR = Join-Path $raiz '.runtime/python'
    $env:UV_CACHE_DIR = Join-Path $raiz '.runtime/uv-cache'
    & uv sync --project backend --python 3.13 --locked
    if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación de Python o de las dependencias de la API.' }
    & npm.cmd --prefix frontend ci
    if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación de las dependencias de React.' }
    if (!$SinBase) {
        Push-Location backend
        try {
            & .\.venv\Scripts\python.exe -m app.core.init_db
            if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la base de desarrollo.' }
            & .\.venv\Scripts\python.exe -m alembic upgrade head
            if ($LASTEXITCODE -ne 0) { throw 'Falló la migración de la base de desarrollo.' }
        }
        finally { Pop-Location }
    }
}
finally { Pop-Location }
