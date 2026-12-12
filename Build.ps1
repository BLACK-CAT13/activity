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
try { & node.exe (Join-Path $root 'visual_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Visual system regression tests failed.' }; & node.exe (Join-Path $root 'search_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Fuzzy search regression tests failed.' }; if (Test-Path -LiteralPath 'package-lock.json') { & npm.cmd ci --no-audit --no-fund } else { & npm.cmd install --no-audit --no-fund }; if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency install failed.' }; & npm.cmd run build; if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' } } finally { Pop-Location }
$out = Join-Path $root 'release'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$build = Join-Path $env:TEMP ('GAL-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $build | Out-Null
try {
    if (!(Get-Command dotnet.exe -ErrorAction SilentlyContinue)) { throw 'Install the .NET 10 SDK (x64) before building this modernization candidate.' }
    $sdks = & dotnet.exe --list-sdks
    if ($LASTEXITCODE -ne 0 -or !($sdks -match '^10\.')) { throw '.NET 10 SDK is required.' }
    $worker = Join-Path $build 'Worker.exe'
    Write-Host 'Compiling the lightweight unchanged Framework worker...'
    & $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$worker" /reference:System.Windows.Forms.dll (Join-Path $source 'Worker.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Worker compilation failed.' }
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
    foreach ($name in @('index.html','styles.css','bundle.js')) { Copy-Item (Join-Path (Join-Path $root 'ui') $name) -Destination $uiOut -Force }
    Write-Host 'Testing actual WebView2 startup and native bridge (isolated settings, no game launch)...'
    $webReport = Join-Path $out 'web-smoke.txt'
    if (Test-Path -LiteralPath $webReport) { Remove-Item -LiteralPath $webReport }
    $smoke = Start-Process -FilePath $final -ArgumentList ('--web-smoke "' + $webReport + '"') -PassThru
    if (!$smoke.WaitForExit(120000)) { Stop-Process -Id $smoke.Id -Force; throw 'WebView2 smoke test timed out.' }
    if (Test-Path -LiteralPath $webReport) { Get-Content -LiteralPath $webReport }
    if ($smoke.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $webReport)) { throw 'WebView2 smoke test failed; inspect release/web-smoke.txt and confirm runtime installation.' }
    Copy-Item -LiteralPath (Join-Path $root 'LocalUpdate.ps1'),(Join-Path $root 'UpdateWindow.ps1'),(Join-Path $root 'ReleaseSecurity.ps1'),(Join-Path $root 'ReleaseInventory.ps1') -Destination $out -Force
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
