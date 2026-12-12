$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'ReleaseInventory.ps1')
$dir=Join-Path ([IO.Path]::GetTempPath()) ('Activity-inventory-test-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dir | Out-Null
function WriteFixtureInventory {
    $entries=@(Get-ChildItem -LiteralPath $dir -Recurse -File | Where-Object {$_.Name -ne 'SHA256-FILES.json'} | ForEach-Object {
        [pscustomobject]@{path=$_.FullName.Substring($dir.Length+1);sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}
    })
    ConvertTo-Json -InputObject $entries -Depth 3 | Set-Content -LiteralPath (Join-Path $dir 'SHA256-FILES.json') -Encoding UTF8
}
function MustReject([string]$label) {
    $rejected=$false
    try { Test-ActivityInventory -Directory $dir } catch { $rejected=$true }
    if(!$rejected){throw "Inventory test failed to reject $label"}
}
try {
    Set-Content -LiteralPath (Join-Path $dir 'one.txt') -Value 'one'
    WriteFixtureInventory
    Test-ActivityInventory -Directory $dir
    New-Item -ItemType Directory -Path (Join-Path $dir 'nested') | Out-Null
    Set-Content -LiteralPath (Join-Path $dir 'nested\two.txt') -Value 'two'
    WriteFixtureInventory
    Test-ActivityInventory -Directory $dir
    Set-Content -LiteralPath (Join-Path $dir 'one.txt') -Value 'modified'
    MustReject 'modified content'
    Set-Content -LiteralPath (Join-Path $dir 'one.txt') -Value 'one'
    Set-Content -LiteralPath (Join-Path $dir 'extra.txt') -Value 'extra'
    MustReject 'extra file'
    Remove-Item -LiteralPath (Join-Path $dir 'extra.txt')
    Remove-Item -LiteralPath (Join-Path $dir 'nested\two.txt')
    MustReject 'missing file'
    Write-Host 'PASS: inventory single/multiple files, nested path, tamper, extra and missing file checks'
} finally { Remove-Item -LiteralPath $dir -Recurse -Force }
