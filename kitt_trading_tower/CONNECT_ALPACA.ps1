param()
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$python=Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if(-not (Test-Path $python)) {throw 'Use SETUP.ps1 first.'}
& $python -m tools.alpaca_setup @args
exit $LASTEXITCODE
