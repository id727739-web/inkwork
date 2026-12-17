param([Parameter(Mandatory=$true)][ValidateSet('improve','train','strategies','tower','backup','addon','test','release','connect')][string]$Task)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$python=Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
function Invoke-KittModule([string]$Name,[string[]]$Options=@()){
 & $python -m $Name @Options
 if($LASTEXITCODE -ne 0){throw "KITT module $Name failed"}
}
switch($Task){
 'test'{Invoke-KittModule 'pytest' @('-q','tests')}
 'train'{Invoke-KittModule 'tools.train';Invoke-KittModule 'tools.academy';Invoke-KittModule 'tools.team'}
 'improve'{Invoke-KittModule 'pytest' @('-q','tests');Invoke-KittModule 'tools.train';Invoke-KittModule 'tools.evolve'}
 'tower'{
  Invoke-KittModule 'virtual_office.registry'
  if(-not (Test-Path node_modules\vite)){npm.cmd ci;if($LASTEXITCODE){throw 'Node dependency install failed'}}
  npm.cmd run build
  if($LASTEXITCODE){throw 'Production build failed'}
 }
 'addon'{Invoke-KittModule 'tools.checklist'; Get-ChildItem addons -Filter '*.md' | Get-FileHash}
 'backup'{Invoke-KittModule 'deployment.backup'}
 'connect'{Invoke-KittModule 'deployment.mirror' @('pull')}
 'release'{Invoke-KittModule 'deployment.release'}
 'strategies'{
  $r=Get-Content -Raw -Encoding UTF8 reports\lab.json | ConvertFrom-Json
  Write-Output 'Historical ECB study, previously evaluated. No promotion.'
  $r.strategies.psobject.Properties | ForEach-Object {
   [PSCustomObject]@{Strategy=$_.Name; ValidationNet=$_.Value.validation.net; EvaluationNet=$_.Value.evaluation.net; Drawdown=$_.Value.evaluation.drawdown; StressNet=$_.Value.stress.net}
  } | Sort-Object ValidationNet -Descending | Format-Table
 }
}
