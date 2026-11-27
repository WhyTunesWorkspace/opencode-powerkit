# opencode-powerkit installer (Windows PowerShell)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "node is required (18+). Install it from https://nodejs.org"
}
& node (Join-Path $PSScriptRoot "install.js") @args
