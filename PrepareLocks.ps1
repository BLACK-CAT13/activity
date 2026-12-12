# Resolve real dependency metadata. Run from a clean checkout on Windows with network.
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Push-Location (Join-Path $PSScriptRoot 'ui')
try {
    & npm.cmd install --package-lock-only --ignore-scripts --no-audit --no-fund
    if($LASTEXITCODE -ne 0){throw 'npm dependency resolution failed.'}
    if(!(Test-Path -LiteralPath 'package-lock.json')){throw 'npm lockfile missing.'}
}finally{Pop-Location}
& dotnet.exe restore (Join-Path $PSScriptRoot 'Activity.csproj') -r win-x64 --use-lock-file
if($LASTEXITCODE -ne 0){throw 'NuGet dependency resolution failed.'}
if(!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'packages.lock.json'))){throw 'NuGet lockfile missing.'}
Write-Host 'Review and commit ui/package-lock.json and packages.lock.json. Never commit credentials or generated binaries.'
