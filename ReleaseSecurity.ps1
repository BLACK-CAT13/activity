# Shared manifest canonicalization and verification, compatible with Windows PowerShell 5.1.
function Get-ActivityManifestBytes($manifest) {
    $payload=[string]::Join([string][char]10,@('Activity-source-release-v1','schema=1',('channel='+$manifest.channel),('sequence='+([string]$manifest.sequence)),('version='+$manifest.version),('commit='+$manifest.commit),'approved=true'))
    return ,([Text.UTF8Encoding]::new($false).GetBytes($payload))
}
function Test-ActivitySignature($manifest,[string]$keyPath) {
    if(!(Test-Path -LiteralPath $keyPath -PathType Leaf)){throw 'Trusted release key missing.'}
    if((Get-Item -LiteralPath $keyPath).Length -gt 16384){throw 'Release key too large.'}
    $xml=Get-Content -LiteralPath $keyPath -Raw
    if($xml -match '<(?:D|P|Q|DP|DQ|InverseQ)>'){throw 'Only a public release key may be installed.'}
    if(!$manifest.PSObject.Properties['signature'] -or $manifest.signature -isnot [string] -or $manifest.signature.Length -gt 8192){throw 'Signed release required; manifest signature missing or invalid.'}
    $rsa=[Security.Cryptography.RSACryptoServiceProvider]::new()
    try {
        $rsa.PersistKeyInCsp=$false
        $rsa.FromXmlString($xml)
        if($rsa.KeySize -lt 2048){throw 'Release key is too short.'}
        $sig=[Convert]::FromBase64String($manifest.signature)
        $bytes=Get-ActivityManifestBytes $manifest
        if(!$rsa.VerifyData($bytes,[Security.Cryptography.CryptoConfig]::MapNameToOID('SHA256'),$sig)){throw 'Release manifest signature verification failed.'}
    }finally{$rsa.Dispose()}
}
