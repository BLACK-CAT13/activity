$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'ReleaseSecurity.ps1')
$folder=Join-Path ([IO.Path]::GetTempPath()) ('Activity-sign-test-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $folder | Out-Null
$rsa=[Security.Cryptography.RSACryptoServiceProvider]::new(2048)
$rsa.PersistKeyInCsp=$false
try{
    $key=Join-Path $folder 'public.xml'
    [IO.File]::WriteAllText($key,$rsa.ToXmlString($false))
    $m=[pscustomobject]@{schema=1;channel='stable';sequence=2;version='6.0.0';commit=('a'*40);approved=$true}
    $bytes=Get-ActivityManifestBytes $m
    $m | Add-Member -NotePropertyName signature -NotePropertyValue ([Convert]::ToBase64String($rsa.SignData($bytes,[Security.Cryptography.CryptoConfig]::MapNameToOID('SHA256'))))
    Test-ActivitySignature $m $key
    $m.version='6.0.1';$rejected=$false
    try{Test-ActivitySignature $m $key}catch{$rejected=$true}
    if(!$rejected){throw 'Tampered manifest accepted.'}
    $m.version='6.0.0';$m.PSObject.Properties.Remove('signature');$rejected=$false
    try{Test-ActivitySignature $m $key}catch{$rejected=$true}
    if(!$rejected){throw 'Unsigned manifest accepted.'}
    Write-Host 'PASS: RSA valid signature, tamper rejection and missing signature rejection'
}finally{$rsa.Dispose();Remove-Item -LiteralPath $folder -Recurse -Force}
