using System;
using System.IO;
using System.Text.RegularExpressions;
using System.Diagnostics;
using System.Threading.Tasks;

internal static class UpdateReadiness {
    internal static void Signal(){
        if(LocalStore.TestMode)return;
        string token=Environment.GetEnvironmentVariable("ACTIVITY_UPDATE_READY");
        if(string.IsNullOrEmpty(token)||!Regex.IsMatch(token,@"\A[a-f0-9]{32}\z"))return;
        string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Activity\LocalUpdates");
        if(!Directory.Exists(root))return;
        string path=Path.Combine(root,"ready-"+token+".txt");
        using var self=Process.GetCurrentProcess();
        using var file=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.Read);
        using var writer=new StreamWriter(file);writer.Write(self.Id.ToString(System.Globalization.CultureInfo.InvariantCulture));
    }
}
internal sealed partial class MainWindow {
    private bool readinessSent;
    private async void SignalWhenRendered(){
        if(readinessSent||LocalStore.TestMode)return;
        if(String.IsNullOrEmpty(Environment.GetEnvironmentVariable("ACTIVITY_UPDATE_READY")))return;
        try{
            for(int i=0;i<40&&!closing;i++){
                if(await web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('.shell') && document.querySelector('.desk .studio-player.idle h1') && document.querySelector('.desk-tracks') && document.querySelector('.studio-shelf'))")=="true"){
                    UpdateReadiness.Signal();readinessSent=true;return;
                }
                await Task.Delay(250);
            }
        }catch(Exception ex){LocalStore.Log("update-ready-error",ex.Message);}
    }
}
