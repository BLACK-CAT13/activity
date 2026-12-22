# Build.ps1 starts this script in a separate process. All Git traffic stays on disk.
param([Parameter(Mandatory=$true)][string]$Sandbox)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$ps=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$repo=Join-Path $Sandbox 'remote'
$env:LOCALAPPDATA=Join-Path $Sandbox 'profile'
$env:GIT_ALLOW_PROTOCOL='file'
$env:GIT_CONFIG_NOSYSTEM='1'
$env:GIT_CONFIG_GLOBAL='NUL'
$env:GIT_TERMINAL_PROMPT='0'
$env:GIT_CONFIG_COUNT='1'
$env:GIT_CONFIG_KEY_0='url.'+([uri]$repo).AbsoluteUri+'.insteadOf'
$env:GIT_CONFIG_VALUE_0='https://github.com/BLACK-CAT13/activity.git'
$updates=Join-Path $repo 'updates'
$local=Join-Path $env:LOCALAPPDATA 'Activity\LocalUpdates'
$state=Join-Path $local 'active.json'
$scriptPath=Join-Path $PSScriptRoot 'LocalUpdate.ps1'
New-Item -ItemType Directory -Path $updates,$env:LOCALAPPDATA -Force | Out-Null
function FixtureGit {
    $out=& git.exe -C $repo @args
    if ($LASTEXITCODE -ne 0) { throw "Git fixture failed: $args" }
    return $out
}
function SetFeed([string]$name,$manifest) {
    $manifest | ConvertTo-Json | Set-Content -Encoding Ascii -LiteralPath (Join-Path $updates ($name+'.json'))
    FixtureGit add updates
    FixtureGit commit -qm manifest
}
function AssertCheck($channel,$running,$expected,[string]$script=$scriptPath,[string]$pin='') {
    $extra=@()
    if ($pin) { $extra=@('-ExpectedCommit',$pin) }
    $out=& $ps -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File $script -CheckOnly -RunningVersion $running -Channel $channel -Verbose @extra
    $code=$LASTEXITCODE
    $lines=@($out | Where-Object {$_ -like 'ACTIVITY_CHECK *'})
    if ($lines.Count -ne 1) { throw "No unique result for $channel from $running. $out" }
    $record=ConvertFrom-Json -InputObject ($lines[0].Substring(15))
    if ($record.status -cne $expected -or ($code -ne 0) -ne ($expected -eq 'error')) {
        throw "Expected $expected for $channel from $running, exit $code. $out"
    }
    if ($expected -eq 'available') {
        $target=if ($channel -eq 'stable') { $stable } else { $beta }
        if ($record.commit -cne $target.commit -or $record.version -cne $target.version) {
            throw 'Incorrect update target.'
        }
    }
}
FixtureGit init -q -b main
FixtureGit config user.name Activity
FixtureGit config user.email activity@localhost
FixtureGit config uploadpack.allowFilter true
FixtureGit commit --allow-empty -qm base
$base=FixtureGit rev-parse HEAD
FixtureGit checkout -qb develop
FixtureGit commit --allow-empty -qm candidate
$candidate=FixtureGit rev-parse HEAD
FixtureGit commit --allow-empty -qm later
FixtureGit checkout -q main
$stable=@{schema=1;channel='stable';approved=$true;sequence=4;version='6.0.1';commit=$base}
$beta=@{schema=1;channel='beta';approved=$true;sequence=8;version='7.0.0-beta.1';commit=$candidate}
SetFeed stable $stable
$mainOnly=FixtureGit rev-parse HEAD
SetFeed beta $beta
AssertCheck 'beta' '7.0.0-preview.6' 'available'
AssertCheck 'beta' '7.0.0-beta.1' 'current'
AssertCheck 'beta' '7.0.0-beta.10' 'ahead'
AssertCheck 'stable' '7.0.0-beta.1' 'ahead'
AssertCheck 'development' '6.0.1' 'empty'
$stable.version='7.0.0'
$stable.sequence=9
$stable.commit=$mainOnly
SetFeed stable $stable
AssertCheck 'stable' '6.0.1' 'available'
AssertCheck 'stable' '7.0.0-beta.1' 'available'
AssertCheck 'stable' '7.0.0' 'current'
AssertCheck 'beta' '7.0.0' 'ahead'
if (Test-Path -LiteralPath $local) { throw 'Portable check created a managed installation.' }
Write-Host 'PASS: portable check, 6.x and beta to stable, current, prerelease ordering, downgrade protection and missing channel'

$dir=$base+'-'+[guid]::NewGuid().ToString('N')
$managed=Join-Path (Join-Path $local 'versions') $dir
New-Item -ItemType Directory -Path $managed -Force | Out-Null
Copy-Item -LiteralPath $scriptPath,(Join-Path $PSScriptRoot 'ReleaseSecurity.ps1') -Destination $managed
$managedScript=Join-Path $managed 'LocalUpdate.ps1'
@{schema=1;active=@{sequence=7;version='6.2.1-beta.1';commit=$base;directory=$dir};previous=$null} |
    ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $state
$before=(Get-FileHash -LiteralPath $state).Hash
AssertCheck 'stable' '6.2.1-beta.1' 'available' $managedScript $mainOnly
AssertCheck 'beta' '6.2.1-beta.1' 'available' $managedScript
AssertCheck 'beta' '6.2.1-beta.1' 'error' $managedScript $base
AssertCheck 'beta' '6.0.1' 'managed'
$beta.sequence=7
SetFeed beta $beta
AssertCheck 'beta' '6.2.1-beta.1' 'blocked' $managedScript
$beta.sequence=8
$beta.approved=$false
SetFeed beta $beta
AssertCheck 'beta' '6.2.1-beta.1' 'error' $managedScript
$beta.approved=$true
$beta.commit=$mainOnly
SetFeed beta $beta
AssertCheck 'beta' '6.2.1-beta.1' 'error' $managedScript
$beta.commit=$candidate
$beta.version='999.0.0-beta.1'
SetFeed beta $beta
New-Item -ItemType File -Path (Join-Path $local 'require-signed-releases') | Out-Null
AssertCheck 'beta' '6.2.1-beta.1' 'error' $managedScript
if ((Get-FileHash -LiteralPath $state).Hash -cne $before) { throw 'A check changed the active installation.' }
Write-Host 'PASS: managed 6.2.1 update, changed revision rejection, separate portable copy, sequence, approval, ancestry, signing policy and unchanged active state'
