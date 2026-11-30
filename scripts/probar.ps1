param([switch] $Sql)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $raiz 'backend')
try {
    if ($Sql) { $env:BIBLIOTECA_TEST_SQL = '1' }
    & .\.venv\Scripts\python.exe -m pytest -q
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de la API.' }
}
finally { Pop-Location }
& npm.cmd --prefix (Join-Path $raiz 'frontend') run build
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del frontend.' }
