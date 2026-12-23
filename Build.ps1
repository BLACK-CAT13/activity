$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = $PSScriptRoot
& (Join-Path $root 'TestReleaseSecurity.ps1')
& (Join-Path $root 'TestReleaseInventory.ps1')
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw 'Built-in x64 .NET Framework C# compiler not found.' }
$source = $root
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npm) { throw 'Node.js LTS (including npm) is required for the first build. Install from https://nodejs.org/ and reopen the terminal.' }
Push-Location (Join-Path $root 'ui')
try { & node.exe (Join-Path $root 'studio_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Session planning tests failed.' }; & node.exe (Join-Path $root 'workspace_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Workspace regression tests failed.' }; & node.exe (Join-Path $root 'visual_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Visual system regression tests failed.' }; & node.exe (Join-Path $root 'search_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Fuzzy search regression tests failed.' }; if (Test-Path -LiteralPath 'package-lock.json') { & npm.cmd ci --no-audit --no-fund } else { & npm.cmd install --no-audit --no-fund }; if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency install failed.' }; & npm.cmd run build; if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' } } finally { Pop-Location }
$out = Join-Path $root 'release'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$build = Join-Path $env:TEMP ('GAL-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $build | Out-Null
try {
    $feedTest=Join-Path $build 'update test'
    $powershell=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    & $powershell -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File (Join-Path $root 'TestUpdateCheck.ps1') -Sandbox $feedTest
    if ($LASTEXITCODE -ne 0) { throw 'Isolated Git update checks failed.' }
    if (!(Get-Command dotnet.exe -ErrorAction SilentlyContinue)) { throw 'Install the .NET 10 SDK (x64) before building this modernization candidate.' }
    $sdks = & dotnet.exe --list-sdks
    if ($LASTEXITCODE -ne 0 -or !($sdks -match '^10\.')) { throw '.NET 10 SDK is required.' }
    $worker = Join-Path $build 'Worker.exe'
    Write-Host 'Compiling the lightweight unchanged Framework worker...'
    # A self-contained installed host has .NET 10 DLLs in its working directory.
    # Never allow the Framework compiler to resolve assemblies from that directory.
    $framework = Split-Path -Parent $csc
    $references = @()
    foreach ($item in @(
        @{Name='mscorlib';Token='b77a5c561934e089'},
        @{Name='System';Token='b77a5c561934e089'},
        @{Name='System.Core';Token='b77a5c561934e089'},
        @{Name='System.Windows.Forms';Token='b77a5c561934e089'},
        @{Name='System.Drawing';Token='b03f5f7f11d50a3a'}
    )) {
        $dll = $item.Name+'.dll'
        $candidates = @((Join-Path $framework $dll))
        foreach ($gac in @('GAC_MSIL','GAC_64')) {
            $candidates += Join-Path $env:WINDIR ('Microsoft.NET\assembly\'+$gac+'\'+$item.Name+'\v4.0_4.0.0.0__'+$item.Token+'\'+$dll)
        }
        $resolved = $null
        foreach ($path in $candidates) {
            if (!(Test-Path -LiteralPath $path -PathType Leaf)) { continue }
            $identity = [Reflection.AssemblyName]::GetAssemblyName($path)
            $token = ([BitConverter]::ToString($identity.GetPublicKeyToken())).Replace('-','').ToLowerInvariant()
            if ($identity.Name -ceq $item.Name -and $identity.Version -eq [version]'4.0.0.0' -and $token -ceq $item.Token) { $resolved = $path; break }
        }
        if (!$resolved) { throw "Required .NET Framework 4.x assembly not found: $dll. Repair Windows .NET Framework; do not substitute .NET 10 DLLs." }
        Write-Host "Framework reference: $resolved (4.0.0.0)"
        $references += "/reference:$resolved"
    }
    $priorLib = $env:LIB
    Push-Location -LiteralPath $build
    try {
        $env:LIB = $null
        & $csc /noconfig /nostdlib+ /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$worker" @references (Join-Path $source 'Worker.cs')
        $workerExit = $LASTEXITCODE
    } finally { $env:LIB = $priorLib; Pop-Location }
    if ($workerExit -ne 0) { throw 'Isolated .NET Framework worker compilation failed.' }
    Write-Host 'Publishing modern .NET 10 Windows x64 desktop host...'
    $restoreMode=@()
    if(Test-Path -LiteralPath (Join-Path $root 'packages.lock.json')){$restoreMode+= '-p:RestoreLockedMode=true'}else{Write-Warning 'NuGet lockfile absent; validation candidate only.'}
    & dotnet.exe publish (Join-Path $root 'Activity.csproj') -c Release -r win-x64 --self-contained true -o $out "-p:WorkerPath=$worker" @restoreMode
    if ($LASTEXITCODE -ne 0) { throw '.NET 10 publish failed.' }
    $final = Join-Path $out 'GameActivityLab.exe'
    $report = Join-Path $out 'self-test.txt'
    if (Test-Path -LiteralPath $report) { Remove-Item -LiteralPath $report }
    $p = Start-Process -FilePath $final -ArgumentList ('--self-test "' + $report + '"') -PassThru
    if (!$p.WaitForExit(120000)) { Stop-Process -Id $p.Id -Force; throw 'Native self-test timed out.' }
    if (Test-Path -LiteralPath $report) { Get-Content -LiteralPath $report }
    if ($p.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $report)) { throw 'Native self-test failed.' }
    $uiOut = Join-Path $out 'ui'
    New-Item -ItemType Directory -Path $uiOut -Force | Out-Null
    foreach ($name in @('index.html','styles.css','studio.css','player.css','desk.css','player-room.css','prototype.css','Lucide-LICENSE.txt','studio-parity.css','library-parity.css','rotation-parity.css','tools-parity.css','summit.webp','sleeves.webp','sleeves2.webp','grotesk-latin.woff2','grotesk-latin-ext.woff2','Grotesk-LICENSE.txt','bundle.js','inter-latin.woff2','inter-latin-ext.woff2','Inter-LICENSE.txt')) { Copy-Item (Join-Path (Join-Path $root 'ui') $name) -Destination $uiOut -Force }
    Write-Host 'Testing actual WebView2 startup and native bridge (isolated settings, no game launch)...'
    $webReport = Join-Path $out 'web-smoke.txt'
    if (Test-Path -LiteralPath $webReport) { Remove-Item -LiteralPath $webReport }
    Copy-Item -LiteralPath (Join-Path $root 'LocalUpdate.ps1'),(Join-Path $root 'UpdateWindow.ps1'),(Join-Path $root 'ReleaseSecurity.ps1'),(Join-Path $root 'ReleaseInventory.ps1') -Destination $out -Force
    $priorFeed=$env:ACTIVITY_SMOKE_FEED
    try {
        $env:ACTIVITY_SMOKE_FEED=Join-Path $feedTest 'remote'
        $smoke = Start-Process -FilePath $final -ArgumentList ('--web-smoke "' + $webReport + '"') -PassThru
    } finally { $env:ACTIVITY_SMOKE_FEED=$priorFeed }
    if (!$smoke.WaitForExit(180000)) { Stop-Process -Id $smoke.Id -Force; throw 'WebView2 smoke test timed out.' }
    if (Test-Path -LiteralPath $webReport) { Get-Content -LiteralPath $webReport }
    if ($smoke.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $webReport)) { throw 'WebView2 smoke test failed; inspect release/web-smoke.txt and confirm runtime installation.' }
    Get-FileHash -LiteralPath $final -Algorithm SHA256 | Format-List | Out-String | Set-Content -LiteralPath (Join-Path $out 'SHA256.txt')
    $inventory=Join-Path $out 'SHA256-FILES.json'
    if(Test-Path -LiteralPath $inventory){Remove-Item -LiteralPath $inventory -Force}
    $files=@(Get-ChildItem -LiteralPath $out -Recurse -File | Sort-Object FullName | ForEach-Object {
        [pscustomobject]@{path=$_.FullName.Substring($out.Length+1);sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}
    })
    ConvertTo-Json -InputObject $files -Depth 3 | Set-Content -LiteralPath $inventory -Encoding UTF8
    . (Join-Path $root 'ReleaseInventory.ps1')
    Test-ActivityInventory -Directory $out
    Write-Host "Build passed: $final"
} finally {
    Remove-Item -LiteralPath $build -Recurse -Force -ErrorAction SilentlyContinue
}
