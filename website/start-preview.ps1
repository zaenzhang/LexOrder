$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:THEMIS_PREVIEW_PORT = '49355'
node (Join-Path $PSScriptRoot 'preview.mjs')
