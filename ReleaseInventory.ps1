# Compatible with Windows PowerShell 5.1 and PowerShell 7.
function Test-ActivityInventory {
    param([Parameter(Mandatory=$true)][string]$Directory)
    $root=(Get-Item -LiteralPath $Directory -ErrorAction Stop).FullName.TrimEnd('\','/')
    $inventory=Join-Path $root 'SHA256-FILES.json'
    if(!(Test-Path -LiteralPath $inventory -PathType Leaf)){throw 'Modern release integrity inventory missing.'}
    # Windows PowerShell 5.1 returns a JSON array as one pipeline object.
    # Assign the result first, then enumerate its entries explicitly.
    $raw=Get-Content -LiteralPath $inventory -Raw -ErrorAction Stop
    if(!$raw.TrimStart().StartsWith('[')){throw 'Expected a JSON array in release inventory.'}
    $parsed=ConvertFrom-Json -InputObject $raw -ErrorAction Stop
    $items=[Collections.Generic.List[object]]::new()
    foreach($entry in $parsed){$items.Add($entry)}
    $actual=[Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($file in (Get-ChildItem -LiteralPath $root -Recurse -File -ErrorAction Stop)){
        if($file.FullName -eq $inventory){continue}
        $relative=$file.FullName.Substring($root.Length+1)
        $actual.Add($relative,$file.FullName)
    }
    if($items.Count -eq 0 -or $items.Count -ne $actual.Count){
        throw "Release file inventory count mismatch: manifest=$($items.Count), disk=$($actual.Count)."
    }
    $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($item in $items){
        if($null -eq $item -or !$item.PSObject.Properties['path'] -or !$item.PSObject.Properties['sha256'] -or $item.path -isnot [string] -or $item.path -match '(^[\\/]|:|(^|[\\/])\.\.?([\\/]|$))' -or !$seen.Add($item.path) -or $item.sha256 -isnot [string] -or $item.sha256 -cnotmatch '^[A-F0-9]{64}$'){throw 'Unsafe release inventory record.'}
        if(!$actual.ContainsKey($item.path)){throw "Unexpected or missing release path: $($item.path)"}
        if((Get-FileHash -LiteralPath $actual[$item.path] -Algorithm SHA256 -ErrorAction Stop).Hash -cne $item.sha256){throw "Release integrity check failed: $($item.path)"}
    }
    Write-Host "Verified $($items.Count) staged release files."
}
