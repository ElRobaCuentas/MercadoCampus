$localConfig = Join-Path $PSScriptRoot "environment.local.ps1"
$projectRoot = Split-Path $PSScriptRoot -Parent

if (-not (Test-Path $localConfig)) {
    throw "Missing scripts/environment.local.ps1"
}

. $localConfig

if (-not (Test-Path (Join-Path $MC_NODE_HOME "node.exe"))) {
    throw "Node.js executable not found."
}

if (-not (Test-Path (Join-Path $MC_NODE_HOME "npm.cmd"))) {
    throw "npm executable not found."
}

if (-not (Test-Path $MC_PLAYWRIGHT_HOME -PathType Container)) {
    throw "Playwright browsers directory not found."
}

$package = Get-Content (Join-Path $projectRoot "package.json") -Raw |
    ConvertFrom-Json

$nodeVersion = & (Join-Path $MC_NODE_HOME "node.exe") --version
$npmVersion = & (Join-Path $MC_NODE_HOME "npm.cmd") --version

if ($nodeVersion -ne "v$($package.engines.node)") {
    throw "Incorrect Node.js version: $nodeVersion"
}

if ($npmVersion -ne $package.engines.npm) {
    throw "Incorrect npm version: $npmVersion"
}

$remainingPath = ($env:Path -split ";" |
    Where-Object { $_ -and $_ -ne $MC_NODE_HOME }) -join ";"

$env:Path = "$MC_NODE_HOME;$remainingPath"
$env:PLAYWRIGHT_BROWSERS_PATH = $MC_PLAYWRIGHT_HOME

Set-Location $projectRoot

Write-Host ""
Write-Host "MercadoCampus environment activated" -ForegroundColor Green
Write-Host "Node.js:    $(node --version)"
Write-Host "npm:        $(npm.cmd --version)"
Write-Host "Playwright: $env:PLAYWRIGHT_BROWSERS_PATH"
Write-Host "Workspace:  $projectRoot"
Write-Host ""
