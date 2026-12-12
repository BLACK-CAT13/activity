[CmdletBinding(DefaultParameterSetName='Check')]
param(
    [Parameter(ParameterSetName='Bootstrap',Mandatory=$true)][switch]$Bootstrap,
    [Parameter(ParameterSetName='Candidate',Mandatory=$true)][switch]$Candidate,
    [Parameter(ParameterSetName='Launch',Mandatory=$true)][switch]$Launch,
    [Parameter(ParameterSetName='Rollback',Mandatory=$true)][switch]$Rollback,
    [Parameter(ParameterSetName='Check')][ValidateSet('stable','beta','development')][string]$Channel='stable',
    [Parameter(ParameterSetName='Check')][string]$ProtocolDir
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$origin = 'https://github.com/BLACK-CAT13/activity.git'
$root = Join-Path $env:LOCALAPPDATA 'Activity\LocalUpdates'
$versions = Join-Path $root 'versions'
$statePath = Join-Path $root 'active.json'
$legacy = Join-Path $env:LOCALAPPDATA 'GameActivityLab'
$mutex = $null
$locked = $false
$stage = $null
$failed = $false

function AskStep([string]$prompt,[string]$expected) {
    if (!$ProtocolDir) { return ((Read-Host $prompt) -ceq $expected) }
    $id=[guid]::NewGuid().ToString('N')
    $request=Join-Path $ProtocolDir ($id+'.request.json')
    $answer=Join-Path $ProtocolDir ($id+'.answer')
    @{id=$id;prompt=$prompt;expected=$expected} | ConvertTo-Json -Compress | Set-Content -LiteralPath ($request+'.tmp') -Encoding UTF8
    Move-Item -LiteralPath ($request+'.tmp') -Destination $request
    $deadline=[DateTime]::UtcNow.AddMinutes(15)
    while (!(Test-Path -LiteralPath $answer -PathType Leaf)) {
        if ([DateTime]::UtcNow -ge $deadline) { throw 'Graphical confirmation timed out; no activation.' }
        Start-Sleep -Milliseconds 250
    }
    return ((Get-Content -LiteralPath $answer -Raw).Trim() -ceq $expected)
}
function GitText {
    param([string[]]$Arguments)
    $result = & git.exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git operation failed (exit $LASTEXITCODE). Check GitHub access and network." }
    return ($result -join [Environment]::NewLine)
}
function GitRun {
    param([string[]]$Arguments)
    $null = GitText -Arguments $Arguments
}
function ReadState {
    if (!(Test-Path -LiteralPath $statePath -PathType Leaf)) { return $null }
    $s = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    if ($s.schema -ne 1) { throw 'Unknown local update state format.' }
    return $s
}
function VersionDir($entry) {
    if ($null -eq $entry -or $entry.directory -cnotmatch '^[a-f0-9]{40}-[a-f0-9]{32}$') { throw 'Invalid installed version record.' }
    return (Join-Path $versions $entry.directory)
}
function StartVersion($entry,[switch]$ValidateStartup) {
    $dir = VersionDir $entry
    $exe = Join-Path $dir 'GameActivityLab.exe'
    if (!(Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Installed executable missing. Use rollback or repair.' }
    if (!$ValidateStartup -or !(Test-Path -LiteralPath (Join-Path $dir 'UpdateWindow.ps1'))) {
        Start-Process -FilePath $exe -WorkingDirectory $dir
        return
    }
    $token=[guid]::NewGuid().ToString('N')
    $marker=Join-Path $root ('ready-'+$token+'.txt')
    $old=$env:ACTIVITY_UPDATE_READY
    $p=$null
    try{
        $env:ACTIVITY_UPDATE_READY=$token
        $p=Start-Process -FilePath $exe -WorkingDirectory $dir -PassThru
        $deadline=[DateTime]::UtcNow.AddSeconds(40)
        while([DateTime]::UtcNow -lt $deadline){
            if($p.HasExited){throw "Updated app exited before readiness (code $($p.ExitCode))."}
            if(Test-Path -LiteralPath $marker){
                if((Get-Content -LiteralPath $marker -Raw).Trim() -ceq [string]$p.Id){
                    Start-Sleep -Seconds 2
                    if(!$p.HasExited){return}
                    throw 'Updated app exited immediately after readiness.'
                }
            }
            Start-Sleep -Milliseconds 250
        }
        throw 'Updated app did not confirm a rendered idle dashboard.'
    }catch{
        if($null -ne $p -and !$p.HasExited){$null=$p.CloseMainWindow();$null=$p.WaitForExit(5000)}
        throw
    }finally{
        $env:ACTIVITY_UPDATE_READY=$old
        if($null -ne $p){$p.Dispose()}
        if(Test-Path -LiteralPath $marker){Remove-Item -LiteralPath $marker -Force -ErrorAction SilentlyContinue}
    }
}
function WriteState($active,$previous) {
    $tmp = Join-Path $root ('active-'+[guid]::NewGuid().ToString('N')+'.tmp')
    try {
        @{schema=1;active=$active;previous=$previous} | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $tmp -Encoding UTF8
        if (Test-Path -LiteralPath $statePath) { [IO.File]::Replace($tmp,$statePath,$statePath+'.bak') }
        else { [IO.File]::Move($tmp,$statePath) }
    } finally { if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force } }
}
function IsActivityOpen {
    $m = $null
    try { $m = [Threading.Mutex]::OpenExisting('Local\GameActivityLab-v3'); return $true }
    catch [Threading.WaitHandleCannotBeOpenedException] { return $false }
    finally { if ($null -ne $m) { $m.Dispose() } }
}
function RequireClosed {
    while (IsActivityOpen) {
        Write-Host 'Stop any session and exit Activity completely (including the tray icon).'
        if (!(AskStep 'Type RETRY once closed, or press Enter to cancel' 'RETRY')) { throw 'Installation cancelled; existing version unchanged.' }
    }
}
function BackupSettings {
    $backup = Join-Path $root ('settings-backups\'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')+'-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $backup -Force | Out-Null
    foreach ($name in @('settings-v3.json','settings-v3.json.bak','activity.sqlite3','activity.sqlite3-wal','activity.sqlite3-shm')) {
        $p = Join-Path $legacy $name
        if (Test-Path -LiteralPath $p -PathType Leaf) { Copy-Item -LiteralPath $p -Destination $backup }
    }
    Write-Host "Settings backup: $backup (legacy data is not moved or deleted)"
}
function ConfirmManifest($m) {
    if ($m.schema -ne 1 -or $m.channel -cne $Channel -or $m.approved -isnot [bool] -or !$m.approved) { throw 'Manifest is not an approved update for the selected channel.' }
    if ($m.commit -isnot [string] -or $m.commit -cnotmatch '^[a-f0-9]{40}$') { throw 'Manifest must specify an exact full commit SHA.' }
    if ($m.version -isnot [string] -or $m.version -cnotmatch '^[0-9]+\.[0-9]+\.[0-9]+(?:-(?:beta|dev)\.[0-9]+)?) { throw 'Invalid release version.' }
    if ($Channel -eq 'stable' -and $m.version -match '-') { throw 'Stable channel cannot contain prereleases.' }
    if (($m.sequence -isnot [int] -and $m.sequence -isnot [long]) -or $m.sequence -lt 1 -or $m.sequence -gt 2147483647) { throw 'Invalid release sequence.' }
    $publicKey=Join-Path $root 'trusted-release-key.xml'
    $requireFlag=Join-Path $root 'require-signed-releases'
    if((Test-Path -LiteralPath $publicKey) -or (Test-Path -LiteralPath $requireFlag)){
        . (Join-Path $PSScriptRoot 'ReleaseSecurity.ps1')
        Test-ActivitySignature $m $publicKey
        Write-Host 'Release manifest signature verified against your local trusted public key.'
    }else{
        Write-Host 'No trusted signing key configured. Authenticity relies on GitHub access, the pinned Git commit and your explicit approval.'
    }
}
function InstallLauncher {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'LocalUpdate.ps1') -Destination (Join-Path $root 'LocalUpdate.ps1') -Force
    $launcher = @'
@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0LocalUpdate.ps1" -Launch
if errorlevel 1 pause
'@
    $rollbackCmd = @'
@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0LocalUpdate.ps1" -Rollback
pause
'@
    Set-Content -LiteralPath (Join-Path $root 'Start Activity.cmd') -Value $launcher -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $root 'Rollback Activity.cmd') -Value $rollbackCmd -Encoding ASCII
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    if ($desktop -and (Test-Path -LiteralPath $desktop)) {
        try {
            $shell = New-Object -ComObject WScript.Shell
            $linkPath = Join-Path $desktop 'Activity (Local Updates).lnk'
            if (!(Test-Path -LiteralPath $linkPath)) {
                $shortcut = $shell.CreateShortcut($linkPath)
                $shortcut.TargetPath = Join-Path $root 'Start Activity.cmd'
                $shortcut.WorkingDirectory = $root
                $shortcut.Save()
            }
        } catch { Write-Warning "Could not create desktop shortcut: $_" }
    }
}
try {
    New-Item -ItemType Directory -Path $root,$versions -Force | Out-Null
    $mutex = [Threading.Mutex]::new($false,'Local\Activity-LocalUpdate-v1')
    try { $locked = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) { throw 'Another Activity update is already in progress.' }
    $s = ReadState
    if ($Launch) {
        if ($null -eq $s) { throw 'Activity local installation not found.' }
        if (IsActivityOpen) { throw 'Activity is already running.' }
        StartVersion $s.active
        return
    }
    if ($Rollback) {
        if ($null -eq $s -or $null -eq $s.previous) { throw 'No previous managed version is available.' }
        $old = VersionDir $s.previous
        if (!(Test-Path -LiteralPath (Join-Path $old 'GameActivityLab.exe') -PathType Leaf)) { throw 'Previous executable is missing.' }
        Write-Host "Rollback to $($s.previous.version). Application binaries only; settings remain unchanged."
        if (!(AskStep 'Type ROLLBACK to confirm' 'ROLLBACK')) { return }
        RequireClosed
        BackupSettings
        WriteState $s.previous $s.active
        try { StartVersion $s.previous } catch { WriteState $s.active $s.previous; throw }
        return
    }
    if (!(Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Install Git for Windows and sign in using Git Credential Manager.' }
    if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'Install Node.js LTS with npm and reopen Activity.' }
    $stage = Join-Path $root ('staging-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    $checkout = Join-Path $stage 'source'
    if ($Bootstrap -or $Candidate) {
        if ($Candidate -and $null -eq $s) { throw 'No managed installation. Use the bootstrap first.' }
        if ($Bootstrap -and $null -ne $s) { throw 'A managed installation already exists. Use Check for updates.' }
        $remote = GitText -Arguments @('-C',$PSScriptRoot,'remote','get-url','origin')
        if ($remote -cne $origin -and $remote -cne 'https://github.com/BLACK-CAT13/activity') { throw 'Unexpected bootstrap repository origin.' }
        $commit = GitText -Arguments @('-C',$PSScriptRoot,'rev-parse','HEAD')
        if ($commit -cnotmatch '^[a-f0-9]{40}$') { throw 'Invalid bootstrap commit.' }
        $dirty = GitText -Arguments @('-C',$PSScriptRoot,'status','--porcelain','--untracked-files=no')
        if ($dirty) { throw 'Tracked source has local changes. Use a clean checkout.' }
        $version = '6.0.0-preview'
        $sequence = 0
        if ($Candidate) { $sequence = $s.active.sequence }
        Write-Host "Reviewed local preview from $commit. This is not a stable release."
        if (!(AskStep 'Type BUILD to explicitly authorize building this source' 'BUILD')) { return }
        GitRun -Arguments @('clone','--no-hardlinks','--no-checkout','--',$PSScriptRoot,$checkout)
    } else {
        if ($null -eq $s) { throw 'This installation is not managed. Run the one-time bootstrap first.' }
        Write-Host "Installed: $($s.active.version) ($($s.active.commit))"
        GitRun -Arguments @('init',$checkout)
        GitRun -Arguments @('-C',$checkout,'remote','add','origin',$origin)
        GitRun -Arguments @('-C',$checkout,'fetch','--no-tags','origin','refs/heads/main:refs/remotes/origin/main')
        $manifestPath='updates/'+$Channel+'.json'
        $manifestPaths = GitText -Arguments @('-C',$checkout,'ls-tree','--name-only','-r','refs/remotes/origin/main','--',$manifestPath)
        if ($manifestPaths -cne $manifestPath) { Write-Host "No approved $Channel update has been published."; return }
        $m = (GitText -Arguments @('-C',$checkout,'show',('refs/remotes/origin/main:'+$manifestPath))) | ConvertFrom-Json
        ConfirmManifest $m
        if ($m.sequence -le $s.active.sequence) { Write-Host 'No newer approved update on the selected channel (sequence must increase).'; return }
        $commit = $m.commit
        $version = $m.version
        $sequence = $m.sequence
        $releaseRef='refs/remotes/origin/main'
        if ($Channel -ne 'stable') { GitRun -Arguments @('-C',$checkout,'fetch','--no-tags','origin','refs/heads/develop:refs/remotes/origin/develop'); $releaseRef='refs/remotes/origin/develop' }
        & git.exe -C $checkout merge-base --is-ancestor $commit $releaseRef
        if ($LASTEXITCODE -ne 0) { throw 'Approved commit is not in the designated release branch history.' }
        Write-Host "Approved update: $version (sequence $sequence)"
        Write-Host "Exact source commit: $commit"
        Write-Host 'This executes the approved repository build script and installs its dependencies under your Windows account.'
        if (!(AskStep 'Type BUILD to authorize this update' 'BUILD')) { return }
    }
    GitRun -Arguments @('-C',$checkout,'checkout','--detach',$commit)
    if ((GitText -Arguments @('-C',$checkout,'rev-parse','HEAD')) -cne $commit) { throw 'Checked-out commit verification failed.' }
    $build = Join-Path $checkout 'Build.ps1'
    if (!(Test-Path -LiteralPath $build -PathType Leaf)) { throw 'Approved source is missing Build.ps1.' }
    $powershell = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    & $powershell -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File $build
    if ($LASTEXITCODE -ne 0) { throw 'Update build or native tests failed; existing installation unchanged.' }
    $release = Join-Path $checkout 'release'
    foreach ($file in @('GameActivityLab.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','ui\index.html','ui\styles.css','ui\bundle.js','self-test.txt','web-smoke.txt','LocalUpdate.ps1')) {
        if (!(Test-Path -LiteralPath (Join-Path $release $file) -PathType Leaf)) { throw "Missing build output: $file" }
    }
    foreach ($report in @('self-test.txt','web-smoke.txt')) {
        $reportText = Get-Content -LiteralPath (Join-Path $release $report) -Raw
        if ($reportText -notmatch '(?m)^PASS:' -or $reportText -match '(?m)^FAIL:') { throw "Validation report did not pass: $report" }
    }
    $entry = [pscustomobject]@{directory=$commit+'-'+[guid]::NewGuid().ToString('N');commit=$commit;version=$version;sequence=$sequence}
    $dest = VersionDir $entry
    Write-Host 'Build and native smoke tests passed. Existing installation has not been changed.'
    if (!(AskStep 'Type INSTALL to activate the staged build' 'INSTALL')) { Write-Host 'Activation cancelled. Current installation unchanged.'; return }
    RequireClosed
    BackupSettings
    Move-Item -LiteralPath $release -Destination $dest
    if ($Bootstrap) { InstallLauncher }
    $previous = $null
    if ($null -ne $s) { $previous = $s.active }
    WriteState $entry $previous
    try { StartVersion $entry -ValidateStartup } catch { if ($null -ne $s) { WriteState $s.active $s.previous; if (!(IsActivityOpen)) { try { StartVersion $s.active } catch { Write-Warning 'Previous version restored; open it with the desktop shortcut.' } } else { Write-Warning 'Previous pointer restored. Exit the failed app before restarting.' } } else { Remove-Item -LiteralPath $statePath -Force }; throw }
    Write-Host "Activated $version. Previous managed binaries are retained."
    Write-Host "Stable launcher: $(Join-Path $root 'Start Activity.cmd')"
} catch {
    $failed = $true
    Write-Host ("Update stopped: "+$_.Exception.Message) -ForegroundColor Red
} finally {
    if ($stage -and (Test-Path -LiteralPath $stage)) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
    if ($locked) { $mutex.ReleaseMutex() }
    if ($null -ne $mutex) { $mutex.Dispose() }
}
if ($failed) { exit 1 }
) { throw 'Invalid release version.' }
    if (($m.sequence -isnot [int] -and $m.sequence -isnot [long]) -or $m.sequence -lt 1 -or $m.sequence -gt 2147483647) { throw 'Invalid release sequence.' }
}
function InstallLauncher {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'LocalUpdate.ps1') -Destination (Join-Path $root 'LocalUpdate.ps1') -Force
    $launcher = @'
@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0LocalUpdate.ps1" -Launch
if errorlevel 1 pause
'@
    $rollbackCmd = @'
@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0LocalUpdate.ps1" -Rollback
pause
'@
    Set-Content -LiteralPath (Join-Path $root 'Start Activity.cmd') -Value $launcher -Encoding ASCII
    Set-Content -LiteralPath (Join-Path $root 'Rollback Activity.cmd') -Value $rollbackCmd -Encoding ASCII
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    if ($desktop -and (Test-Path -LiteralPath $desktop)) {
        try {
            $shell = New-Object -ComObject WScript.Shell
            $linkPath = Join-Path $desktop 'Activity (Local Updates).lnk'
            if (!(Test-Path -LiteralPath $linkPath)) {
                $shortcut = $shell.CreateShortcut($linkPath)
                $shortcut.TargetPath = Join-Path $root 'Start Activity.cmd'
                $shortcut.WorkingDirectory = $root
                $shortcut.Save()
            }
        } catch { Write-Warning "Could not create desktop shortcut: $_" }
    }
}
try {
    New-Item -ItemType Directory -Path $root,$versions -Force | Out-Null
    $mutex = [Threading.Mutex]::new($false,'Local\Activity-LocalUpdate-v1')
    try { $locked = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) { throw 'Another Activity update is already in progress.' }
    $s = ReadState
    if ($Launch) {
        if ($null -eq $s) { throw 'Activity local installation not found.' }
        if (IsActivityOpen) { throw 'Activity is already running.' }
        StartVersion $s.active
        return
    }
    if ($Rollback) {
        if ($null -eq $s -or $null -eq $s.previous) { throw 'No previous managed version is available.' }
        $old = VersionDir $s.previous
        if (!(Test-Path -LiteralPath (Join-Path $old 'GameActivityLab.exe') -PathType Leaf)) { throw 'Previous executable is missing.' }
        Write-Host "Rollback to $($s.previous.version). Application binaries only; settings remain unchanged."
        if (!(AskStep 'Type ROLLBACK to confirm' 'ROLLBACK')) { return }
        RequireClosed
        BackupSettings
        WriteState $s.previous $s.active
        try { StartVersion $s.previous } catch { WriteState $s.active $s.previous; throw }
        return
    }
    if (!(Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Install Git for Windows and sign in using Git Credential Manager.' }
    if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'Install Node.js LTS with npm and reopen Activity.' }
    $stage = Join-Path $root ('staging-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    $checkout = Join-Path $stage 'source'
    if ($Bootstrap -or $Candidate) {
        if ($Candidate -and $null -eq $s) { throw 'No managed installation. Use the bootstrap first.' }
        if ($Bootstrap -and $null -ne $s) { throw 'A managed installation already exists. Use Check for updates.' }
        $remote = GitText -Arguments @('-C',$PSScriptRoot,'remote','get-url','origin')
        if ($remote -cne $origin -and $remote -cne 'https://github.com/BLACK-CAT13/activity') { throw 'Unexpected bootstrap repository origin.' }
        $commit = GitText -Arguments @('-C',$PSScriptRoot,'rev-parse','HEAD')
        if ($commit -cnotmatch '^[a-f0-9]{40}$') { throw 'Invalid bootstrap commit.' }
        $dirty = GitText -Arguments @('-C',$PSScriptRoot,'status','--porcelain','--untracked-files=no')
        if ($dirty) { throw 'Tracked source has local changes. Use a clean checkout.' }
        $version = '5.3.0-preview'
        $sequence = 0
        if ($Candidate) { $sequence = $s.active.sequence }
        Write-Host "Reviewed local preview from $commit. This is not a stable release."
        if (!(AskStep 'Type BUILD to explicitly authorize building this source' 'BUILD')) { return }
        GitRun -Arguments @('clone','--no-hardlinks','--no-checkout','--',$PSScriptRoot,$checkout)
    } else {
        if ($null -eq $s) { throw 'This installation is not managed. Run the one-time bootstrap first.' }
        Write-Host "Installed: $($s.active.version) ($($s.active.commit))"
        GitRun -Arguments @('init',$checkout)
        GitRun -Arguments @('-C',$checkout,'remote','add','origin',$origin)
        GitRun -Arguments @('-C',$checkout,'fetch','--no-tags','origin','refs/heads/main:refs/remotes/origin/main')
        $manifestPaths = GitText -Arguments @('-C',$checkout,'ls-tree','--name-only','-r','refs/remotes/origin/main','--','updates/stable.json')
        if ($manifestPaths -cne 'updates/stable.json') { Write-Host 'No approved stable update has been published.'; return }
        $m = (GitText -Arguments @('-C',$checkout,'show','refs/remotes/origin/main:updates/stable.json')) | ConvertFrom-Json
        ConfirmManifest $m
        if ($m.sequence -le $s.active.sequence) { Write-Host 'No newer approved stable update.'; return }
        $commit = $m.commit
        $version = $m.version
        $sequence = $m.sequence
        & git.exe -C $checkout merge-base --is-ancestor $commit refs/remotes/origin/main
        if ($LASTEXITCODE -ne 0) { throw 'Approved commit is not in the main branch history.' }
        Write-Host "Approved update: $version (sequence $sequence)"
        Write-Host "Exact source commit: $commit"
        Write-Host 'This executes the approved repository build script and installs its dependencies under your Windows account.'
        if (!(AskStep 'Type BUILD to authorize this update' 'BUILD')) { return }
    }
    GitRun -Arguments @('-C',$checkout,'checkout','--detach',$commit)
    if ((GitText -Arguments @('-C',$checkout,'rev-parse','HEAD')) -cne $commit) { throw 'Checked-out commit verification failed.' }
    $build = Join-Path $checkout 'Build.ps1'
    if (!(Test-Path -LiteralPath $build -PathType Leaf)) { throw 'Approved source is missing Build.ps1.' }
    $powershell = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    & $powershell -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File $build
    if ($LASTEXITCODE -ne 0) { throw 'Update build or native tests failed; existing installation unchanged.' }
    $release = Join-Path $checkout 'release'
    foreach ($file in @('GameActivityLab.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','ui\index.html','ui\styles.css','ui\bundle.js','self-test.txt','web-smoke.txt','LocalUpdate.ps1')) {
        if (!(Test-Path -LiteralPath (Join-Path $release $file) -PathType Leaf)) { throw "Missing build output: $file" }
    }
    foreach ($report in @('self-test.txt','web-smoke.txt')) {
        $reportText = Get-Content -LiteralPath (Join-Path $release $report) -Raw
        if ($reportText -notmatch '(?m)^PASS:' -or $reportText -match '(?m)^FAIL:') { throw "Validation report did not pass: $report" }
    }
    $entry = [pscustomobject]@{directory=$commit+'-'+[guid]::NewGuid().ToString('N');commit=$commit;version=$version;sequence=$sequence}
    $dest = VersionDir $entry
    Write-Host 'Build and native smoke tests passed. Existing installation has not been changed.'
    if (!(AskStep 'Type INSTALL to activate the staged build' 'INSTALL')) { Write-Host 'Activation cancelled. Current installation unchanged.'; return }
    RequireClosed
    BackupSettings
    Move-Item -LiteralPath $release -Destination $dest
    if ($Bootstrap) { InstallLauncher }
    $previous = $null
    if ($null -ne $s) { $previous = $s.active }
    WriteState $entry $previous
    try { StartVersion $entry } catch { if ($null -ne $s) { WriteState $s.active $s.previous } else { Remove-Item -LiteralPath $statePath -Force }; throw }
    Write-Host "Activated $version. Previous managed binaries are retained."
    Write-Host "Stable launcher: $(Join-Path $root 'Start Activity.cmd')"
} catch {
    $failed = $true
    Write-Host ("Update stopped: "+$_.Exception.Message) -ForegroundColor Red
} finally {
    if ($stage -and (Test-Path -LiteralPath $stage)) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
    if ($locked) { $mutex.ReleaseMutex() }
    if ($null -ne $mutex) { $mutex.Dispose() }
}
if ($failed) { exit 1 }
