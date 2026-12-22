param(
    [ValidateSet('stable','beta','development')][string]$Channel='stable',
    [ValidatePattern('^\d+\.\d+\.\d+(-(beta|dev|preview)\.\d+)?$')][string]$RunningVersion,
    [ValidatePattern('^[a-f0-9]{40}$')][string]$ExpectedCommit
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$dir=Join-Path $env:LOCALAPPDATA ('Activity\LocalUpdates\ui-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$stdout=Join-Path $dir 'output.log'
$stderr=Join-Path $dir 'error.log'
$ps=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$updater=Join-Path $PSScriptRoot 'LocalUpdate.ps1'
$form=New-Object Windows.Forms.Form
$form.Text='Activity - Software updates'
$form.Size=New-Object Drawing.Size(720,520)
$form.MinimumSize=New-Object Drawing.Size(560,400)
$form.StartPosition='CenterScreen'
$form.Font=New-Object Drawing.Font('Segoe UI',10)
$title=New-Object Windows.Forms.Label
$title.Text='Checking '+$Channel+' channel'
$title.Dock='Top';$title.Height=40;$title.Padding=New-Object Windows.Forms.Padding(12,10,0,0)
$bar=New-Object Windows.Forms.ProgressBar
$bar.Dock='Top';$bar.Height=5;$bar.Style='Marquee';$bar.MarqueeAnimationSpeed=30
$log=New-Object Windows.Forms.TextBox
$log.Multiline=$true;$log.ReadOnly=$true;$log.ScrollBars='Both';$log.WordWrap=$true;$log.Dock='Fill'
$log.Font=New-Object Drawing.Font('Consolas',9)
$close=New-Object Windows.Forms.Button
$close.Text='Close';$close.Dock='Bottom';$close.Height=36;$close.Enabled=$false
$form.Controls.Add($log);$form.Controls.Add($bar);$form.Controls.Add($title);$form.Controls.Add($close)
$close.Add_Click({$form.Close()})
$script:done=$false;$script:asking=$false;$script:last='';$script:seen=@{}
$form.Add_FormClosing({param($sender,$e) if(!$script:done){$e.Cancel=$true}})
$script:proc=$null
$timer=New-Object Windows.Forms.Timer
$timer.Interval=350
function ReadLog($path){
    if (!(Test-Path -LiteralPath $path)) { return '' }
    try {
        $stream=[IO.File]::Open($path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite)
        try {
            if($stream.Length -gt 262144){$stream.Position=$stream.Length-262144}
            $reader=New-Object IO.StreamReader($stream)
            try{return $reader.ReadToEnd()}finally{$reader.Dispose()}
        }finally{$stream.Dispose()}
    }catch{return ''}
}
$timer.Add_Tick({
    if($script:asking){return}
    try{
        $out=(ReadLog $stdout);$err=(ReadLog $stderr)
        $current=($out -replace '\r?\n', "`r`n")
        if($err){$current += [Environment]::NewLine+'Diagnostics:'+[Environment]::NewLine+($err -replace '\r?\n', "`r`n")}
        if($current -cne $script:last){$log.Text=$current;$log.SelectionStart=$log.TextLength;$log.ScrollToCaret();$script:last=$current}
        foreach($file in @(Get-ChildItem -LiteralPath $dir -Filter '*.request.json' -File)){
            if($script:seen.ContainsKey($file.Name)){continue}
            $request=Get-Content -LiteralPath $file.FullName -Raw | ConvertFrom-Json
            if($request.id -cnotmatch '^[a-f0-9]{32}$' -or $file.Name -cne ($request.id+'.request.json')){throw 'Invalid updater request.'}
            if($request.expected -cnotin @('BUILD','INSTALL','RETRY','ROLLBACK')){throw 'Invalid updater confirmation.'}
            $script:seen[$file.Name]=$true;$script:asking=$true
            try{
                $message=switch($request.expected){
                    'BUILD' {'Download dependencies and compile this approved source revision? Review the version and exact commit in the log first. The build runs under your Windows account.'}
                    'INSTALL' {'All build tests passed. Activate the staged version? Stop any current session and exit Activity first.'}
                    'RETRY' {'Activity is still open. Exit it completely, then choose Yes to retry. Choose No to cancel.'}
                    'ROLLBACK' {'Restore the previous application binaries?'}
                }
                $answer=[Windows.Forms.MessageBox]::Show($form,$message,'Activity updates',[Windows.Forms.MessageBoxButtons]::YesNo,[Windows.Forms.MessageBoxIcon]::Question)
                $value=if($answer -eq [Windows.Forms.DialogResult]::Yes){$request.expected}else{'CANCEL'}
                $response=Join-Path $dir ($request.id+'.answer')
                Set-Content -LiteralPath ($response+'.tmp') -Value $value -Encoding ASCII
                Move-Item -LiteralPath ($response+'.tmp') -Destination $response
            }finally{$script:asking=$false}
        }
        if($script:proc.HasExited){
            $script:done=$true;$timer.Stop();$bar.Style='Continuous';$bar.Value=100
            $title.Text=if($script:proc.ExitCode -eq 0){'Update check finished - review the log'}else{'Update stopped - previous installation retained where possible'}
            $close.Enabled=$true
        }
    }catch{
        $title.Text='Updater interface error: '+$_.Exception.Message
        if($script:proc.HasExited){$script:done=$true;$timer.Stop();$close.Enabled=$true}
    }
})
$form.Add_Shown({
    try{
        $arguments='-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "'+$updater+'" -Channel '+$Channel+' -ProtocolDir "'+$dir+'"'
        if ($RunningVersion) { $arguments+=' -RunningVersion '+$RunningVersion }
        if ($ExpectedCommit) { $arguments+=' -ExpectedCommit '+$ExpectedCommit }
        $env:GIT_TERMINAL_PROMPT='0'
        $script:proc=Start-Process -FilePath $ps -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
        $timer.Start()
    }catch{$script:done=$true;$title.Text='Could not start updater: '+$_.Exception.Message;$close.Enabled=$true}
})
try{[Windows.Forms.Application]::Run($form)}finally{
    $timer.Dispose();$form.Dispose()
    if($script:proc){$script:proc.Dispose()}
    # Keep output logs for troubleshooting. No credentials should be printed by the build.
}
