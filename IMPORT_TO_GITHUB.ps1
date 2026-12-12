$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = 'https://github.com/BLACK-CAT13/activity.git'
$baseline = 'bea9f21f99321d3128c5af98b1f3fdce9318f214'
$source = Join-Path $PSScriptRoot 'Activity'
$dest = Join-Path $PSScriptRoot 'Activity-repository'
function Invoke-Git {
    & git @args
    if ($LASTEXITCODE -ne 0) { throw "Git command failed (exit $LASTEXITCODE). See the output above." }
}
if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Install Git for Windows from https://git-scm.com/download/win and reopen this script.' }
if (Test-Path -LiteralPath $dest) { throw "Destination already exists: $dest. Nothing overwritten. If a previous push failed, inspect that clone before retrying." }
$manifest = Join-Path $source 'SOURCE_SHA256.txt'
$expected = @('SOURCE_SHA256.txt')
foreach ($line in Get-Content -LiteralPath $manifest) {
    if ($line -notmatch '^([a-f0-9]{64})  \./(.+)$') { throw 'Invalid source manifest' }
    $hash = $Matches[1]; $relative = $Matches[2]
    if ($relative -match '(^|/)\.\.(/|$)|[:\\]' -or $relative.StartsWith('/')) { throw 'Unsafe manifest path' }
    $path = Join-Path $source $relative
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash -ne $hash) { throw "Source checksum mismatch: $relative" }
    $expected += $relative
}
Write-Host 'Verified source checksums. Cloning the private Activity repository...'
Invoke-Git clone --branch main --single-branch $repo $dest
Push-Location -LiteralPath $dest
try {
    $head = (Invoke-Git rev-parse HEAD).Trim()
    if ($head -ne $baseline) { throw "Remote already changed ($head). No source files copied. Reconcile with the current repository first." }
    foreach ($relative in $expected) {
        $target = Join-Path $dest $relative
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
        Copy-Item -LiteralPath (Join-Path $source $relative) -Destination $target -Force
    }
    Invoke-Git add --all
    Invoke-Git diff --cached --stat
    Invoke-Git commit -m 'Import Activity v5.2 baseline and Windows CI'
    Invoke-Git push -u origin main
    $commit = (Invoke-Git rev-parse HEAD).Trim()
    Write-Host "Source import succeeded. Commit: $commit" -ForegroundColor Green
    Write-Host 'Windows CI: https://github.com/BLACK-CAT13/activity/actions'
    Write-Host 'No application was installed or started. Keep this clone for future development.'
} finally { Pop-Location }
