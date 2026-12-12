using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public sealed class ActivityRecord {
    public string Id {get;set;} public string Name {get;set;} public DateTime StartedUtc {get;set;}
    public DateTime? EndedUtc {get;set;} public string Result {get;set;}
}
public sealed class DurationProfile { public int Min=60,Max=180; public bool Enabled,Reroll; public bool? Repeat; public int? DefaultMinutes; }
public sealed class Preferences {
    public List<GameRule> Queue = new List<GameRule>(); public List<string> Favorites = new List<string>();
    public Dictionary<string,string> Compatibility = new Dictionary<string,string>();
    public List<ActivityRecord> History = new List<ActivityRecord>();
    public Dictionary<string,List<GameRule>> Profiles = new Dictionary<string,List<GameRule>>();
    public Dictionary<string,DurationProfile> DurationProfiles = new Dictionary<string,DurationProfile>();
    public int RandomMin=60, RandomMax=180; public int ResourceSeconds=1; public bool ExtendedSensors=true; public bool RandomDurations, RerollDurations;
    public int DefaultMinutes = 120; public bool Repeat = true, Tray = true, Recover = true, PauseForGames = true, PauseWithoutDiscord = true;
    public string Theme = "Light", Accent = "Indigo"; public int Hue = -1, Tint = 40, TextScale = 100;
}
internal static class LocalStore {
    static LocalStore() {}
    public static readonly bool TestMode = !String.IsNullOrEmpty(Environment.GetEnvironmentVariable("GAL_SELFTEST_ROOT"));
    public static readonly string Root = TestMode ? Environment.GetEnvironmentVariable("GAL_SELFTEST_ROOT") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GameActivityLab");
    public static readonly string WorkerDir = Path.Combine(Root,"workers");
    public static readonly string StateFile = Path.Combine(Root,"settings-v3.json");
    private static JavaScriptSerializer Serializer() { return new JavaScriptSerializer { MaxJsonLength = 16*1024*1024, RecursionLimit=100 }; }
    public static string Encode(Preferences data) { return Serializer().Serialize(data); }
    public static Preferences Decode(string raw) {
        var p=Serializer().Deserialize<Preferences>(raw); if(p==null) throw new InvalidDataException("Empty settings");
        p.Queue=(p.Queue ?? new List<GameRule>()).Where(g=>g!=null && !String.IsNullOrEmpty(g.Name) && ValidId(g.Id) && Catalogue.SafePath(g.Path)!=null && g.Minutes>=0 && g.Minutes<=1440).GroupBy(g=>g.Id).Select(g=>g.First()).Take(1000).ToList();
        p.Profiles=p.Profiles ?? new Dictionary<string,List<GameRule>>(); p.DurationProfiles=p.DurationProfiles??new Dictionary<string,DurationProfile>();
        p.Favorites=(p.Favorites ?? new List<string>()).Where(ValidId).Distinct().ToList();
        p.Compatibility=p.Compatibility ?? new Dictionary<string,string>(); p.History=(p.History ?? new List<ActivityRecord>()).Where(h=>h!=null).Take(5000).ToList();
        p.Hue=Math.Max(-1,Math.Min(359,p.Hue));p.Tint=Math.Max(0,Math.Min(100,p.Tint));p.TextScale=Math.Max(90,Math.Min(120,p.TextScale));p.DefaultMinutes=Math.Max(1,Math.Min(1440,p.DefaultMinutes)); if(p.ResourceSeconds!=1&&p.ResourceSeconds!=2&&p.ResourceSeconds!=5)p.ResourceSeconds=1; p.RandomMin=Math.Max(1,Math.Min(1440,p.RandomMin));p.RandomMax=Math.Max(p.RandomMin,Math.Min(1440,p.RandomMax)); return p;
    }
    public static bool ValidId(string id) { return !String.IsNullOrEmpty(id) && id.Length<=25 && id.All(c=>c>='0'&&c<='9'); }
    public static bool ValidIcon(string hash) { return !String.IsNullOrEmpty(hash) && hash.Length>=16 && hash.Length<=64 && hash.All(c=>Uri.IsHexDigit(c)); }
    public static readonly string DatabaseFile=Path.Combine(Root,"activity.sqlite3");
    public static Preferences Load() { return SqliteState.Load(StateFile,DatabaseFile); }
    public static void Save(string data) { SqliteState.Save(StateFile,DatabaseFile,data); }
    public static void SaveAt(string path,string data) { Directory.CreateDirectory(Path.GetDirectoryName(path)); string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp"; try {File.WriteAllText(tmp,data,new UTF8Encoding(false)); if(File.Exists(path)) File.Replace(tmp,path,path+".bak"); else File.Move(tmp,path);} finally {if(File.Exists(tmp)) File.Delete(tmp);} }
    public static void Log(string kind,string message) { try { Directory.CreateDirectory(Root); string path=Path.Combine(Root,"diagnostics.jsonl"); if(File.Exists(path)&&new FileInfo(path).Length>2*1024*1024){ string old=path+".old"; if(File.Exists(old)) File.Delete(old); File.Move(path,old); } File.AppendAllText(path,Serializer().Serialize(new {utc=DateTime.UtcNow.ToString("o"),kind=kind,message=message})+Environment.NewLine); } catch(IOException){} catch(UnauthorizedAccessException){} }
    public static void CleanStale() {
        try { if(!Directory.Exists(WorkerDir) || (File.GetAttributes(WorkerDir)&FileAttributes.ReparsePoint)!=0) return;
            foreach(string dir in Directory.GetDirectories(WorkerDir,"GameActivityLab-*")) try {
                if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0) continue;
                string marker=Path.Combine(dir,".gal-owner"); if(!File.Exists(marker)||new FileInfo(marker).Length>1024||(File.GetAttributes(marker)&FileAttributes.ReparsePoint)!=0) continue;
                string rule=Catalogue.SafePath(File.ReadAllText(marker)); if(rule==null) continue;
                string image=Path.Combine(dir,rule); string folder=Path.GetDirectoryName(image); bool safe=true;
                for(string d=folder; !String.Equals(d,dir,StringComparison.OrdinalIgnoreCase);d=Path.GetDirectoryName(d)) { if(Directory.Exists(d)&&(File.GetAttributes(d)&FileAttributes.ReparsePoint)!=0){safe=false;break;} }
                if(!safe) continue; if(File.Exists(image)) { if((File.GetAttributes(image)&FileAttributes.ReparsePoint)!=0) continue; File.Delete(image); } // Windows refuses deletion of a live image.
                for(string d=folder;!String.Equals(d,dir,StringComparison.OrdinalIgnoreCase);d=Path.GetDirectoryName(d)) if(Directory.Exists(d)) Directory.Delete(d,false);
                File.Delete(marker); Directory.Delete(dir,false); Log("cleanup","Removed stale owned staging directory");
            } catch(Exception ex){Log("cleanup-deferred",ex.Message);}
        } catch(Exception ex){Log("cleanup-error",ex.Message);}
    }
    public static string ArtworkKey(GameRule rule){return rule==null?"":rule.Id+"|"+rule.Icon+"|"+rule.SteamId;}
    public static bool HasArtwork(GameRule rule){return rule!=null&&ValidId(rule.Id)&&(ValidIcon(rule.Icon)||ValidId(rule.SteamId));}
    public static string ArtworkPath(GameRule rule) {
        if(!HasArtwork(rule))return null;string dir=Path.Combine(Root,"artwork");Directory.CreateDirectory(dir);
        if(ValidIcon(rule.Icon)){string path=Path.Combine(dir,rule.Id+"-"+rule.Icon+".png");try{return FetchArtwork(path,"https://cdn.discordapp.com/app-icons/"+rule.Id+"/"+rule.Icon+".png?size=128");}catch(WebException){if(!ValidId(rule.SteamId))throw;}}
        if(ValidId(rule.SteamId)){string path=Path.Combine(dir,"steam-"+rule.SteamId+".png");return FetchArtwork(path,"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+rule.SteamId+"/header.jpg");}return null;
    }
    private static string FetchArtwork(string path,string url){
        if(File.Exists(path))return path;ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;var req=(HttpWebRequest)WebRequest.Create(url);req.AllowAutoRedirect=false;req.Timeout=8000;req.ReadWriteTimeout=8000;req.UserAgent="GameActivityLab/4.0";
        using(var res=(HttpWebResponse)req.GetResponse())using(var input=res.GetResponseStream())using(var mem=new MemoryStream()){
            if(res.StatusCode!=HttpStatusCode.OK)throw new WebException("Artwork HTTP "+(int)res.StatusCode);byte[] b=new byte[8192];int n;while((n=input.Read(b,0,b.Length))>0){if(mem.Length+n>1024*1024)throw new IOException("Artwork too large");mem.Write(b,0,n);}mem.Position=0;
            using(var img=Image.FromStream(mem,true,true)){if(img.Width>1024||img.Height>1024)throw new IOException("Artwork dimensions too large");string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";try{img.Save(tmp,System.Drawing.Imaging.ImageFormat.Png);if(!File.Exists(path)){try{File.Move(tmp,path);}catch(IOException){if(!File.Exists(path))throw;}}}finally{if(File.Exists(tmp))File.Delete(tmp);}}
        }return path;
    }

}
internal static class ExtrasTests {
    public static void Run(List<string> report) {
        var a=new GameRule{Id="1",Name="A",Path="neutral.exe",Minutes=1}; var b=new GameRule{Id="2",Name="B",Path="neutral2.exe",Minutes=7};
        var p=new RotationPlan(new[]{a,b},TimeSpan.FromHours(2),true); DateTime now=DateTime.UtcNow;p.MarkStarted(now);
        Require(p.DueUtc==now.AddMinutes(1)&&p.Advance(),"individual duration first",report);p.MarkStarted(now);Require(p.DueUtc==now.AddMinutes(7),"individual duration next",report);p.Resume(now,TimeSpan.FromSeconds(15));Require(p.DueUtc==now.AddSeconds(15),"resume deadline",report);
        var pref=new Preferences();pref.Queue.Add(a);pref.Favorites.Add(a.Id);pref.Theme="Light";pref.Compatibility["1|neutral.exe"]="Confirmed";pref.History.Add(new ActivityRecord{Id="1",Name="A",StartedUtc=now});
        var copy=LocalStore.Decode(LocalStore.Encode(pref));Require(copy.Queue.Count==1&&copy.Queue[0].Minutes==1&&copy.Favorites.Contains("1")&&copy.Theme=="Light"&&copy.Compatibility.Count==1&&copy.History.Count==1,"settings round trip",report);
        string testDir=Path.Combine(Path.GetTempPath(),"GAL-state-test-"+Guid.NewGuid().ToString("N"));try{string file=Path.Combine(testDir,"settings.json");LocalStore.SaveAt(file,LocalStore.Encode(pref));pref.DefaultMinutes=31;LocalStore.SaveAt(file,LocalStore.Encode(pref));Require(LocalStore.Decode(File.ReadAllText(file)).DefaultMinutes==31&&File.Exists(file+".bak"),"atomic settings write and backup",report);}finally{if(Directory.Exists(testDir))Directory.Delete(testDir,true);}
        Require(!LocalStore.ValidId("../1")&&!LocalStore.ValidIcon("../bad")&&LocalStore.ValidIcon(new string('a',32)),"artwork input validation",report);
    }
    private static void Require(bool ok,string name,List<string> report){if(!ok)throw new Exception("FAIL: "+name);report.Add("PASS: "+name);}
}
internal sealed partial class MainWindow {
    private Preferences state=new Preferences(); private string lastSaved="",endReason="Stopped";
    private readonly PictureBox artwork=new PictureBox(); private readonly Button favButton=new ModernButton(),compatButton=new ModernButton(),durationButton=new ModernButton();
    private readonly Label environment=new Label(),navEnvironment=new Label(),saveStatus=new Label(),historySummary=new Label();
    private readonly ListView historyList=new ListView(); private readonly Panel pageHost=new Panel();
    private Control dashboard,historyPage,settingsPage; private bool favoritesOnly,initialized,cleanupBlocked;
    private GameRule suspendedRule; private TimeSpan suspendedRemaining; private int recoveryAttempts; private DateTime lastTickUtc=DateTime.UtcNow;
    private DateTime nextMonitorUtc=DateTime.MinValue; private bool monitoring,discordPresent,monitorKnown; private string realGame=""; private DateTime? resumeAfter;
    private int dragIndex=-1; private bool artworkBusy; private GameRule pendingArtwork; private string artworkKey="";
    private static string FormatTime(TimeSpan v){if(v<TimeSpan.Zero)v=TimeSpan.Zero;return ((int)v.TotalHours).ToString("00")+":"+v.Minutes.ToString("00")+":"+v.Seconds.ToString("00");}
    private string RuleKey(GameRule r){return r.Id+"|"+r.Path.ToLowerInvariant();}
    private string Compatibility(GameRule r){string result;return state.Compatibility.TryGetValue(RuleKey(r),out result)?result:"Untested";}
    private void AttachNavigation(TableLayoutPanel shell,Control body) { BuildNavigation(shell,body); }
    private void ShowPage(Control c){if(c==null)return;foreach(Control item in pageHost.Controls)item.Visible=item==c;c.BringToFront();}
    private void InitializeExtras(){
        try {state=LocalStore.Load();}catch(Exception ex){LocalStore.Log("settings-load-error",ex.Message);throw new IOException("Settings could not be loaded; startup stopped to protect existing data.",ex);}
        foreach(var item in state.History.Where(h=>!h.EndedUtc.HasValue))item.Result="Interrupted — end time unknown";
        foreach(var g in state.Queue)queue.Items.Add(g);minutes.Value=state.DefaultMinutes;loopQueue.Checked=state.Repeat;trayOnMinimize.Checked=state.Tray;
        queue.AllowDrop=true;queue.MouseDown+=delegate(object sender,MouseEventArgs e){dragIndex=queue.IndexFromPoint(e.Location);};queue.MouseMove+=delegate(object sender,MouseEventArgs e){if(rotation==null&&e.Button==MouseButtons.Left&&dragIndex>=0&&dragIndex<queue.Items.Count){int old=dragIndex;dragIndex=-1;queue.DoDragDrop(old,DragDropEffects.Move);}};
        queue.DragOver+=delegate(object sender,DragEventArgs e){e.Effect=rotation==null&&e.Data.GetDataPresent(typeof(int))?DragDropEffects.Move:DragDropEffects.None;};
        queue.DragDrop+=delegate(object sender,DragEventArgs e){if(rotation!=null||!e.Data.GetDataPresent(typeof(int)))return;int from=(int)e.Data.GetData(typeof(int)),to=queue.IndexFromPoint(queue.PointToClient(new Point(e.X,e.Y)));if(to<0)to=queue.Items.Count-1;if(from<0||from>=queue.Items.Count||to==from||to<0)return;var item=queue.Items[from];queue.Items.RemoveAt(from);queue.Items.Insert(Math.Min(to,queue.Items.Count),item);queue.SelectedItem=item;SaveState();};
        historyPage=BuildHistory();settingsPage=BuildSettings();pageHost.Controls.Add(historyPage);pageHost.Controls.Add(settingsPage);Navigate("Overview");
        artwork.Paint+=delegate(object sender,PaintEventArgs e){if(artwork.Image==null){e.Graphics.Clear(InputColor);TextRenderer.DrawText(e.Graphics,"GAL",Font,artwork.ClientRectangle,MutedColor,TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter);}}; initialized=true; minutes.ValueChanged+=delegate{SaveState();queue.Invalidate();};loopQueue.CheckedChanged+=delegate{SaveState();};trayOnMinimize.CheckedChanged+=delegate{SaveState();};ApplyTheme();SaveState();
    }
    private Control BuildHistory(){var p=Card(3);p.RowStyles.Add(new RowStyle(SizeType.Absolute,48));p.RowStyles.Add(new RowStyle(SizeType.Absolute,48));p.RowStyles.Add(new RowStyle(SizeType.Percent,100));p.Controls.Add(LabelOf("Activity history",21,TextColor,true),0,0);StyleLabel(historySummary,MutedColor);p.Controls.Add(historySummary,0,1);historyList.Dock=DockStyle.Fill;historyList.View=View.Details;historyList.FullRowSelect=true;historyList.GridLines=false;historyList.BorderStyle=BorderStyle.None;historyList.BackColor=InputColor;historyList.ForeColor=TextColor;historyList.Columns.Add("Game",250);historyList.Columns.Add("Started (local)",175);historyList.Columns.Add("Duration",110);historyList.Columns.Add("Result",220);p.Controls.Add(historyList,0,2);return p;}
    private void RefreshHistory(){historyList.BeginUpdate();try{historyList.Items.Clear();foreach(var h in state.History.Take(5000)){var row=new ListViewItem(h.Name??"");row.SubItems.Add(h.StartedUtc.ToLocalTime().ToString("yyyy-MM-dd HH:mm:ss"));row.SubItems.Add(h.EndedUtc.HasValue?FormatTime(h.EndedUtc.Value-h.StartedUtc):"Unknown / active");row.SubItems.Add(h.Result??"");historyList.Items.Add(row);}}finally{historyList.EndUpdate();}historySummary.Text=state.History.Count+" local worker sessions  /  Not verified gameplay";}
    private Control BuildSettings(){var p=Card(10);foreach(int h in new[]{52,48,48,48,48,48,48,48,44})p.RowStyles.Add(new RowStyle(SizeType.Absolute,h));p.RowStyles.Add(new RowStyle(SizeType.Percent,100));p.Controls.Add(LabelOf("Preferences",21,TextColor,true),0,0);
        var appearance=new ModernButton();SetupButton(appearance,"Customize appearance",delegate{OpenAppearance();});p.Controls.Add(appearance,0,1);AddCheck(p,2,"Minimize to system tray",state.Tray,delegate(bool x){trayOnMinimize.Checked=x;SaveState();});
        AddCheck(p,3,"Recover a failed worker (one retry per game)",state.Recover,delegate(bool x){state.Recover=x;SaveState();});AddCheck(p,4,"Pause worker when a real catalogue game is visible",state.PauseForGames,delegate(bool x){state.PauseForGames=x;SaveState();});AddCheck(p,5,"Pause worker while Discord desktop is closed",state.PauseWithoutDiscord,delegate(bool x){state.PauseWithoutDiscord=x;SaveState();});
        StyleLabel(environment,MutedColor);p.Controls.Add(environment,0,6);StyleLabel(saveStatus,MutedColor);p.Controls.Add(saveStatus,0,7);var open=new ModernButton();SetupButton(open,"Open local data and logs",delegate{try{Directory.CreateDirectory(LocalStore.Root);Process.Start("explorer.exe","\""+LocalStore.Root+"\"");}catch(Exception ex){MessageBox.Show(ex.Message);}});p.Controls.Add(open,0,8);p.Controls.Add(LabelOf("Settings and queues persist. Monitoring is best-effort and local only. Resume after sleep preserves the remaining rotation interval. The launcher does not read Discord tokens or automate rewards.",10,MutedColor,false),0,9);return p;}
    private void AddChoice(TableLayoutPanel panel,int row,string title,string[] values,string selected,Action<string> action){var pair=Pair();pair.Controls.Add(LabelOf(title,11,TextColor,false),0,0);var c=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Dock=DockStyle.Fill,BackColor=InputColor,ForeColor=TextColor,Margin=new Padding(2,8,2,4)};c.Items.AddRange(values);c.SelectedItem=values.Contains(selected)?selected:values[0];c.SelectedIndexChanged+=delegate{action((string)c.SelectedItem);};pair.Controls.Add(c,1,0);panel.Controls.Add(pair,0,row);}
    private void AddCheck(TableLayoutPanel panel,int row,string title,bool value,Action<bool> action){var c=new CheckBox{Text=title,Checked=value,Dock=DockStyle.Fill,ForeColor=TextColor};c.CheckedChanged+=delegate{action(c.Checked);};panel.Controls.Add(c,0,row);}
    private void ApplyTheme(){ ApplyModernTheme(); }
    private void ToggleFavorite(){var r=list.SelectedItem as GameRule;if(r==null)return;if(!state.Favorites.Remove(r.Id))state.Favorites.Add(r.Id);SaveState();Filter();}
    private void MarkCompatibility(){var r=list.SelectedItem as GameRule;if(r==null)return;var result=MessageBox.Show(this,"Did you independently observe this exact title in Discord?\nYes = Confirmed, No = Failed, Cancel = no change.","Manual compatibility check",MessageBoxButtons.YesNoCancel,MessageBoxIcon.Question);if(result==DialogResult.Cancel)return;state.Compatibility[RuleKey(r)]=result==DialogResult.Yes?"Confirmed":"Failed";SaveState();list.Invalidate();}
    private void SetDuration(){if(rotation!=null||queue.SelectedIndex<0)return;var r=(GameRule)queue.SelectedItem;using(var dialog=new Form{Text="Individual duration",Size=new Size(340,175),FormBorderStyle=FormBorderStyle.FixedDialog,StartPosition=FormStartPosition.CenterParent,MinimizeBox=false,MaximizeBox=false}){var input=new NumericUpDown{Minimum=0,Maximum=1440,Value=r.Minutes,Dock=DockStyle.Top};var msg=new Label{Text="Minutes (0 = use default)",Dock=DockStyle.Top,Height=28};var ok=new Button{Text="Save",DialogResult=DialogResult.OK,Dock=DockStyle.Bottom};dialog.Controls.Add(input);dialog.Controls.Add(msg);dialog.Controls.Add(ok);dialog.AcceptButton=ok;if(dialog.ShowDialog(this)==DialogResult.OK){r.Minutes=(int)input.Value;queue.Invalidate();SaveState();}}}
    private void SaveState(bool throwOnError=false){if(!initialized)return;try{state.Queue=queue.Items.Cast<GameRule>().Select(g=>g.Copy()).ToList();state.DefaultMinutes=(int)minutes.Value;state.Repeat=loopQueue.Checked;state.Tray=trayOnMinimize.Checked;string raw=LocalStore.Encode(state);if(raw==lastSaved)return;LocalStore.Save(raw);lastSaved=raw;saveStatus.Text="Saved locally at "+DateTime.Now.ToString("HH:mm:ss");}catch(Exception ex){saveStatus.Text="Settings save failed: "+ex.Message;LocalStore.Log("settings-save-error",ex.Message);if(throwOnError)throw;}}
    private async void UpdateSelectedArtwork(GameRule r){favButton.Enabled=compatButton.Enabled=r!=null;favButton.Text=r!=null&&state.Favorites.Contains(r.Id)?"Remove favorite":"Add favorite";if(r==null){pendingArtwork=null;artworkKey="";SetArtwork(null);return;}pendingArtwork=r;if(artworkBusy)return;artworkBusy=true;try{while(pendingArtwork!=null&&!closing){var item=pendingArtwork;pendingArtwork=null;string key=LocalStore.ArtworkKey(item);if(key==artworkKey)continue;artworkKey=key;SetArtwork(null);string path=null;try{path=await Task.Run(()=>LocalStore.ArtworkPath(item));}catch(Exception ex){LocalStore.Log("artwork-unavailable",ex.Message);}if(closing)break;var current=list.SelectedItem as GameRule;if(current!=null&&LocalStore.ArtworkKey(current)==LocalStore.ArtworkKey(item)&&path!=null){try{using(var img=Image.FromFile(path))SetArtwork(new Bitmap(img));}catch(Exception ex){LocalStore.Log("artwork-read-error",ex.Message);}}}}finally{artworkBusy=false;}}
    private void SetArtwork(Image img){var old=artwork.Image;artwork.Image=img;if(old!=null)old.Dispose();artwork.Invalidate();}
    private WorkerSession Launch(GameRule r){var s=WorkerSession.Start(r);state.History.Insert(0,new ActivityRecord{Id=r.Id,Name=r.Name,StartedUtc=s.Started.ToUniversalTime(),Result="Worker running"});if(state.History.Count>5000)state.History.RemoveAt(state.History.Count-1);SaveState();LocalStore.Log("worker-start",r.Name);RefreshHistory();return s;}
    private void RecordEnd(WorkerSession old,string reason){var record=state.History.FirstOrDefault(h=>h.Id==old.Rule.Id&&!h.EndedUtc.HasValue&&h.Result=="Worker running");if(record!=null){record.EndedUtc=DateTime.UtcNow;record.Result=reason;}LocalStore.Log("worker-end",old.Rule.Name+": "+reason);SaveState();RefreshHistory();}
    private void RecoverWorker(){if(session==null)return;var rule=session.Rule;TimeSpan remaining=rotation==null?TimeSpan.Zero:rotation.DueUtc-DateTime.UtcNow;endReason="Unexpected exit";if(!StopSession()){CancelRotation("Recovery blocked by cleanup failure");recoveryAttempts=1;return;}if(!state.Recover||recoveryAttempts>=1){CancelRotation("Worker exited; recovery stopped");return;}recoveryAttempts++;try{session=Launch(rule);if(rotation!=null)rotation.Resume(DateTime.UtcNow,remaining>TimeSpan.Zero?remaining:TimeSpan.Zero);LocalStore.Log("recovery","Restarted worker once");}catch(Exception ex){CancelRotation("Recovery failed: "+ex.Message);LocalStore.Log("recovery-error",ex.Message);}}
    private void MonitorEnvironment(){DateTime now=DateTime.UtcNow;TimeSpan gap=now-lastTickUtc;lastTickUtc=now;if(gap>TimeSpan.FromSeconds(15)&&rotation!=null&&suspendedRule==null)rotation.Resume(now,rotation.DueUtc-(now-gap));
        if(now>=nextMonitorUtc&&!monitoring){nextMonitorUtc=now.AddSeconds(5);ScanEnvironment();}if(!monitorKnown||cleanupBlocked)return;
        string reason=state.PauseForGames&&realGame.Length>0?"Real game: "+realGame:state.PauseWithoutDiscord&&!discordPresent?"Discord closed":"";
        if(reason.Length>0){resumeAfter=null;if(session!=null&&session.Running&&suspendedRule==null){var r=session.Rule;var remain=rotation==null?TimeSpan.Zero:rotation.DueUtc-now;endReason="Paused: "+reason;if(StopSession()){suspendedRule=r;suspendedRemaining=remain>TimeSpan.Zero?remain:TimeSpan.Zero;activityState.Text="WORKER PAUSED";activityTitle.Text=r.Name;activity.Text=reason;metrics.Text="Resumes when environment clears";stop.Enabled=true;start.Enabled=false;}}}
        else if(suspendedRule!=null&&!manualPaused){if(!resumeAfter.HasValue)resumeAfter=now.AddSeconds(5);if(now>=resumeAfter.Value){var r=suspendedRule;suspendedRule=null;resumeAfter=null;try{session=Launch(r);if(rotation!=null)rotation.Resume(now,suspendedRemaining);}catch(Exception ex){CancelRotation("Resume failed: "+ex.Message);LocalStore.Log("resume-error",ex.Message);}}}
    }
    private async void ScanEnvironment(){
        monitoring=true; try {
            var rules=monitorRules.Count>0?monitorRules:all;
            var result=await Task.Run(()=>RealGameScanner.Scan(rules,LocalStore.WorkerDir));
            if(closing)return;
            if(realGame!=result.Name || monitorDetail!=result.Detail) LocalStore.Log("real-game-scan",result.Name+" | "+result.Detail);
            discordPresent=result.Discord;realGame=result.Name;monitorDetail=result.Detail;realGamePath=result.Path;realGamePid=result.Pid;monitorKnown=true;lastMonitor=DateTime.Now.ToString("HH:mm:ss");
            environment.Text="Discord: "+(discordPresent?"running":"not running")+" | Real game: "+(realGame.Length==0?"none detected":realGame);
            navEnvironment.Text=environment.Text;
        } catch(Exception ex){monitorKnown=false;monitorDetail=ex.Message;LocalStore.Log("monitor-error",ex.Message);}finally{monitoring=false;}
    }
    private void ShutdownExtras(){SaveState();SetArtwork(null);}
}
