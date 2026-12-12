$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = $PSScriptRoot
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw 'Built-in x64 .NET Framework C# compiler not found.' }
$source = $root
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npm) { throw 'Node.js LTS (including npm) is required for the first build. Install from https://nodejs.org/ and reopen the terminal.' }
Push-Location (Join-Path $root 'ui')
try { & node.exe (Join-Path $root 'search_checks.cjs'); if ($LASTEXITCODE -ne 0) { throw 'Fuzzy search regression tests failed.' }; if (Test-Path -LiteralPath 'package-lock.json') { & npm.cmd ci --no-audit --no-fund } else { & npm.cmd install --no-audit --no-fund }; if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency install failed.' }; & npm.cmd run build; if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' } } finally { Pop-Location }
$out = Join-Path $root 'release'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$build = Join-Path $env:TEMP ('GAL-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $build | Out-Null
try {
    Write-Host 'Downloading pinned Microsoft WebView2 SDK...'
    $version = '1.0.4370.26'
    $archive = Join-Path $build 'webview2.zip'
    $pkg = Join-Path $build 'webview2'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $archive
    Expand-Archive -LiteralPath $archive -DestinationPath $pkg
    $core = Join-Path $pkg 'lib\net462\Microsoft.Web.WebView2.Core.dll'
    $forms = Join-Path $pkg 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
    if (!(Test-Path $core) -or !(Test-Path $forms)) { throw 'Unexpected WebView2 package layout.' }
    $loader = Get-ChildItem $pkg -Recurse -Filter WebView2Loader.dll | Where-Object { $_.FullName -match '(win-x64|\\x64\\)' } | Select-Object -First 1
    if (!$loader) { throw 'x64 WebView2 loader not found.' }
    Copy-Item $core,$forms,$loader.FullName -Destination $build
    $worker = Join-Path $build 'Worker.exe' 
    $launcher = Join-Path $build 'GameActivityLab.exe'
    Write-Host 'Compiling x64 WinForms worker...'
    & $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$worker" /reference:System.Windows.Forms.dll (Join-Path $source 'Worker.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Worker compilation failed.' }
    Write-Host 'Compiling WebView2 desktop host with embedded worker...'
    & $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$launcher" "/win32icon:$root\Activity.ico" "/resource:$worker,GAL.Worker" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll /reference:System.Core.dll (Join-Path $source 'Launcher.cs') (Join-Path $source 'Extras.cs') (Join-Path $source 'Modern.cs') (Join-Path $source 'WebHost.cs') (Join-Path $source 'Upgrade.cs') (Join-Path $source 'Resources.cs') "/reference:$core" "/reference:$forms"
    if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }
    Write-Host 'Running native Windows self-test (a neutral test window will open briefly)...'
    $report = Join-Path $out 'self-test.txt'
    if (Test-Path -LiteralPath $report) { Remove-Item -LiteralPath $report }
    $p = Start-Process -FilePath $launcher -ArgumentList ('--self-test "' + $report + '"') -PassThru
    if (!$p.WaitForExit(120000)) { Stop-Process -Id $p.Id -Force; throw 'Native self-test timed out.' }
    if (Test-Path -LiteralPath $report) { Get-Content -LiteralPath $report }
    if ($p.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $report)) { throw 'Native self-test failed; inspect release/self-test.txt.' }
    $final = Join-Path $out 'GameActivityLab.exe'
    Copy-Item -LiteralPath $launcher -Destination $final -Force
    Copy-Item $core,$forms,$loader.FullName -Destination $out -Force
    $uiOut = Join-Path $out 'ui'
    New-Item -ItemType Directory -Path $uiOut -Force | Out-Null
    foreach ($name in @('index.html','styles.css','bundle.js')) { Copy-Item (Join-Path (Join-Path $root 'ui') $name) -Destination $uiOut -Force }
    Write-Host 'Testing actual WebView2 startup and native bridge (isolated settings, no game launch)...'
    $webReport = Join-Path $out 'web-smoke.txt'
    if (Test-Path -LiteralPath $webReport) { Remove-Item -LiteralPath $webReport }
    $smoke = Start-Process -FilePath $final -ArgumentList ('--web-smoke "' + $webReport + '"') -PassThru
    if (!$smoke.WaitForExit(60000)) { Stop-Process -Id $smoke.Id -Force; throw 'WebView2 smoke test timed out.' }
    if (Test-Path -LiteralPath $webReport) { Get-Content -LiteralPath $webReport }
    if ($smoke.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $webReport)) { throw 'WebView2 smoke test failed; inspect release/web-smoke.txt and confirm runtime installation.' }
    Copy-Item -LiteralPath (Join-Path $root 'LocalUpdate.ps1') -Destination $out -Force
    Get-FileHash -LiteralPath $final -Algorithm SHA256 | Format-List | Out-String | Set-Content -LiteralPath (Join-Path $out 'SHA256.txt')
    Write-Host "Build passed: $final"
} finally {
    Remove-Item -LiteralPath $build -Recurse -Force -ErrorAction SilentlyContinue
}
