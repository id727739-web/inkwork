param([switch]$Stop,[switch]$Paper,[switch]$NoBrowser)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$python=Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if(-not (Test-Path $python)) {throw 'Use SETUP.ps1 first.'}
if($Stop){ & $python -m backend.launch --stop; exit $LASTEXITCODE }
$options=@('-m','backend.launch')
if($Paper){$options+='--paper'}
if(-not $NoBrowser){$options+='--open'}
& $python @options

