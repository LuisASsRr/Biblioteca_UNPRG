param([switch] $Sql)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$env:UV_PYTHON_INSTALL_DIR = Join-Path $raiz '.runtime/python'
$env:UV_CACHE_DIR = Join-Path $raiz '.runtime/uv-cache'
$sqlAnterior = $env:BIBLIOTECA_TEST_SQL
Push-Location (Join-Path $raiz 'backend')
try {
    $env:BIBLIOTECA_TEST_SQL = if ($Sql) { '1' } else { '0' }
    & uv run --locked --offline python -m pytest -q
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de la API.' }
}
finally {
    $env:BIBLIOTECA_TEST_SQL = $sqlAnterior
    Pop-Location
}
& npm.cmd --prefix (Join-Path $raiz 'frontend') run build
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del frontend.' }
