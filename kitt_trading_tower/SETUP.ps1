param([switch]$QA)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
function Confirm-KittResult { if($LASTEXITCODE -ne 0){throw "Installer command exited with $LASTEXITCODE"} }
if(Get-Command uv -ErrorAction SilentlyContinue) {
 if(-not (Test-Path .venv\Scripts\python.exe)){uv venv --python 3.13;Confirm-KittResult}
 uv pip install -r requirements.txt
 Confirm-KittResult
 if($QA){uv pip install -r deployment\desktop-qa.in;Confirm-KittResult}
} else {
 if(-not (Test-Path .venv\Scripts\python.exe)){py -3.13 -m venv .venv;Confirm-KittResult}
 .\.venv\Scripts\python.exe -m pip install -r requirements.txt
 Confirm-KittResult
 if($QA){.\.venv\Scripts\python.exe -m pip install -r deployment\desktop-qa.in;Confirm-KittResult}
}
if($QA){.\.venv\Scripts\python.exe -m playwright install chromium;Confirm-KittResult}
if(-not (Test-Path frontend\dist\index.html)){
 npm.cmd ci
 Confirm-KittResult
 npm.cmd run build
 Confirm-KittResult
}
.\.venv\Scripts\python.exe -m pytest -q tests
Confirm-KittResult
