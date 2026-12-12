[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{40}$')][string]$CertificateThumbprint,
    [Parameter(Mandatory=$true)][string]$ManifestPath,
    [Parameter(Mandatory=$true)][string]$PublicKeyPath
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'ReleaseSecurity.ps1')
$cert=Get-Item -LiteralPath ('Cert:\CurrentUser\My\'+$CertificateThumbprint)
if(!$cert.HasPrivateKey){throw 'Signing certificate has no local private key.'}
$m=Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
if($m.schema -ne 1 -or $m.approved -ne $true -or $m.channel -cnotin @('stable','beta','development') -or $m.commit -cnotmatch '^[a-f0-9]{40}$' -or $m.version -cnotmatch '^[0-9]+\.[0-9]+\.[0-9]+(?:-(?:beta|dev)\.[0-9]+)?$' -or ($m.sequence -isnot [int] -and $m.sequence -isnot [long]) -or $m.sequence -lt 1){throw 'Invalid approved manifest.'}
if((Read-Host 'Type SIGN to sign this exact approved commit with your local certificate') -cne 'SIGN'){return}
$private=[Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
$public=[Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPublicKey($cert)
try {
    if($null -eq $private -or $private.KeySize -lt 2048){throw 'RSA key of at least 2048 bits required.'}
    $bytes=Get-ActivityManifestBytes $m
    $signature=$private.SignData($bytes,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $m | Add-Member -NotePropertyName signature -NotePropertyValue ([Convert]::ToBase64String($signature)) -Force
    if(Test-Path -LiteralPath $PublicKeyPath){if((Get-Content -LiteralPath $PublicKeyPath -Raw).Trim() -cne $public.ToXmlString($false)){throw 'Refusing to overwrite a different trusted public key.'}}
    else{[IO.File]::WriteAllText([IO.Path]::GetFullPath($PublicKeyPath),$public.ToXmlString($false),[Text.UTF8Encoding]::new($false))}
    Test-ActivitySignature $m $PublicKeyPath
    $m | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $ManifestPath -Encoding UTF8
    Write-Host 'Manifest signed and verified. Review before committing. The private key remains in the Windows certificate store.'
}finally{if($private){$private.Dispose()};if($public){$public.Dispose()}}
