using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed class ScanResult { public bool Discord; public string Name="",Path="",Detail=""; public int Pid; }
internal static class RealGameScanner {
    [DllImport("kernel32.dll",SetLastError=true)] private static extern IntPtr OpenProcess(uint access,bool inherit,int pid);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] private static extern bool QueryFullProcessImageName(IntPtr h,int flags,StringBuilder path,ref int size);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);
    internal static string Image(int pid){IntPtr h=OpenProcess(0x1000,false,pid);if(h==IntPtr.Zero)return "";try{var b=new StringBuilder(32768);int n=b.Capacity;return QueryFullProcessImageName(h,0,b,ref n)?b.ToString():"";}finally{CloseHandle(h);}}
    internal static GameRule Match(IEnumerable<GameRule> candidates,string path,bool hasWindow,string workerDir){
        if(String.IsNullOrEmpty(path)||path.StartsWith(workerDir.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase))return null;
        var matches=candidates.Where(g=>(!g.IsLauncher||hasWindow)&&path.EndsWith("\\"+g.Path,StringComparison.OrdinalIgnoreCase)).OrderBy(g=>g.IsLauncher).ThenByDescending(g=>g.Path.Length).ToArray();
        if(matches.Length==0)return null;
        var best=matches[0];return matches.Any(g=>g.IsLauncher==best.IsLauncher&&g.Path.Length==best.Path.Length&&g.Id!=best.Id)?null:best;
    }
    internal static ScanResult Scan(IEnumerable<GameRule> rules,string workerDir){
        var result=new ScanResult();int inaccessible=0,unmatched=0,candidateCount=0;
        var map=rules.GroupBy(g=>System.IO.Path.GetFileNameWithoutExtension(g.Path),StringComparer.OrdinalIgnoreCase).ToDictionary(g=>g.Key,g=>g.ToArray(),StringComparer.OrdinalIgnoreCase);
        int session;using(var self=Process.GetCurrentProcess())session=self.SessionId;bool bestLauncher=true;var missed=new List<string>();
        foreach(var p in Process.GetProcesses())using(p){try{
            if(p.SessionId!=session)continue;string name=p.ProcessName;
            if(new[]{"Discord","DiscordPTB","DiscordCanary"}.Contains(name,StringComparer.OrdinalIgnoreCase))result.Discord=true;
            GameRule[] candidates;if(!map.TryGetValue(name,out candidates))continue;candidateCount++;
            string path=Image(p.Id);if(path.Length==0){inaccessible++;if(missed.Count<5)missed.Add(name+" (path unavailable)");continue;}
            if(path.StartsWith(workerDir.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase))continue;
            bool visible=false;try{visible=p.MainWindowHandle!=IntPtr.Zero;}catch{}
            var found=Match(candidates,path,visible,workerDir);if(found==null){unmatched++;if(missed.Count<5)missed.Add(name+" (unmatched)");continue;}
            if(result.Pid==0||(bestLauncher&&!found.IsLauncher)){result.Name=found.Name;result.Path=path;result.Pid=p.Id;bestLauncher=found.IsLauncher;}
        }catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}catch(NotSupportedException){}}
        result.Detail=(result.Pid==0?"No confirmed catalogue path match":bestLauncher?"Catalogue launcher path + window":"Catalogue executable path (window not required)")+" | candidates "+candidateCount+", inaccessible "+inaccessible+", unmatched/ambiguous "+unmatched+(missed.Count>0?" | "+String.Join(", ",missed):"");return result;
    }
}
public sealed class SteamInfo { public string Genre="",Publisher=""; public int Year,CriticScore; public bool Free,Single,Multi; public string CheckedUtc=""; }
public sealed class ChartInfo { public int Rank,Previous; public string CheckedUtc=""; }
public sealed class DiscoveryCache { public Dictionary<string,SteamInfo> Games=new Dictionary<string,SteamInfo>(); public Dictionary<string,ChartInfo> Charts=new Dictionary<string,ChartInfo>(); public string ChartUtc=""; public Dictionary<string,ChartInfo> Sellers=new Dictionary<string,ChartInfo>(); public string SellersUtc=""; }
internal static class Discovery {
    internal static Dictionary<string,object> Dict(object o){return o as Dictionary<string,object>??new Dictionary<string,object>();}
    internal static object Get(object o,string key){object v;return Dict(o).TryGetValue(key,out v)?v:null;}
    internal static string Text(object o,string key){return Convert.ToString(Get(o,key),CultureInfo.InvariantCulture)??"";}
    internal static int Number(object o,string key){int v;return Int32.TryParse(Text(o,key),out v)?v:0;}
    internal static object[] Arr(object o,string key){return Get(o,key) as object[]??new object[0];}
    internal static object Fetch(string url){
        const int limit=4*1024*1024;
        return new JavaScriptSerializer{MaxJsonLength=limit}.DeserializeObject(Encoding.UTF8.GetString(CatalogueHttp.Read(url,limit,15)));
    }
    internal static SteamInfo ParseInfo(object data){var d=Get(data,"data");if(!(Get(data,"success") is bool)||!(bool)Get(data,"success")||Text(d,"type")!="game")return new SteamInfo{CheckedUtc=DateTime.UtcNow.ToString("o")};var categories=Arr(d,"categories").Select(x=>Number(x,"id")).ToArray();var release=Text(Get(d,"release_date"),"date");var m=System.Text.RegularExpressions.Regex.Match(release,@"\b(19|20)\d{2}\b");return new SteamInfo{Genre=String.Join(" · ",Arr(d,"genres").Select(x=>Text(x,"description")).Where(x=>x.Length>0)),Publisher=String.Join(", ",Arr(d,"publishers").OfType<string>()),Year=m.Success?Int32.Parse(m.Value):0,CriticScore=Number(Get(d,"metacritic"),"score"),Free=Get(d,"is_free") is bool&&(bool)Get(d,"is_free"),Single=categories.Contains(2),Multi=categories.Any(x=>new[]{1,9,20,24,27,36,38,39,47,48,49}.Contains(x)),CheckedUtc=DateTime.UtcNow.ToString("o")};}
    internal static Dictionary<string,ChartInfo> ParseCharts(object raw){var result=new Dictionary<string,ChartInfo>();foreach(var r in Arr(Get(raw,"response"),"ranks")){var id=Text(r,"appid");if(id.Length==0)id=Text(Get(r,"item_id"),"appid");int rank=Number(r,"rank");if(LocalStore.ValidId(id)&&rank>0)result[id]=new ChartInfo{Rank=rank,Previous=Number(r,"last_week_rank"),CheckedUtc=DateTime.UtcNow.ToString("o")};}if(result.Count==0)throw new IOException("Steam chart response did not include ranks");return result;}
}
internal sealed partial class MainWindow {
    private HashSet<string> installedSteam=new HashSet<string>();private bool installScanBusy;
    private async void ScanInstalled(){if(installScanBusy||LocalStore.TestMode)return;installScanBusy=true;try{installedSteam=await Task.Run(()=>{var found=new HashSet<string>();var roots=new HashSet<string>(StringComparer.OrdinalIgnoreCase);using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam")){if(key!=null){var path=key.GetValue("SteamPath") as string;if(!String.IsNullOrEmpty(path))roots.Add(path);}}foreach(var root in roots.ToArray()){var vdf=Path.Combine(root,"steamapps","libraryfolders.vdf");if(File.Exists(vdf)&&new FileInfo(vdf).Length<4*1024*1024){foreach(System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(File.ReadAllText(vdf),"\"path\"\\s*\"([^\"]+)\""))roots.Add(m.Groups[1].Value.Replace(@"\\",@"\"));}}foreach(var root in roots){var dir=Path.Combine(root,"steamapps");if(!Directory.Exists(dir))continue;foreach(var file in Directory.GetFiles(dir,"appmanifest_*.acf")){var id=Path.GetFileNameWithoutExtension(file).Substring("appmanifest_".Length);if(LocalStore.ValidId(id))found.Add(id);}}return found;});SendCatalogue();}catch(Exception ex){LocalStore.Log("installed-scan-error",ex.Message);}finally{installScanBusy=false;}}
    private string monitorDetail="Waiting for scan",lastMonitor="",realGamePath="";private int realGamePid;
    private readonly List<QueueSnapshot> redoQueue=new List<QueueSnapshot>();
    private readonly List<QueueSnapshot> undoQueue=new List<QueueSnapshot>();
    private DiscoveryCache discovery;private bool discoveryBusy,indexAll,stopIndex;private DateTime nextCharts=DateTime.MinValue;private string discoveryStatus="Metadata not refreshed";
    private DiscoveryCache Metadata {get{if(discovery==null){try{discovery=File.Exists(MetadataPath)&&new FileInfo(MetadataPath).Length<32*1024*1024?wire.Deserialize<DiscoveryCache>(File.ReadAllText(MetadataPath)):new DiscoveryCache();}catch{discovery=new DiscoveryCache();}if(discovery==null)discovery=new DiscoveryCache();if(discovery.Games==null)discovery.Games=new Dictionary<string,SteamInfo>();if(discovery.Charts==null)discovery.Charts=new Dictionary<string,ChartInfo>();if(discovery.Sellers==null)discovery.Sellers=new Dictionary<string,ChartInfo>();}return discovery;}}
    private string MetadataPath {get{return Path.Combine(LocalStore.Root,"discovery-v52.json");}}
    private SteamInfo Info(GameRule g){SteamInfo info;return g.SteamId!=null&&Metadata.Games.TryGetValue(g.SteamId,out info)?info:new SteamInfo();}
    private ChartInfo Chart(GameRule g){ChartInfo info;return g.SteamId!=null&&Metadata.Charts.TryGetValue(g.SteamId,out info)?info:new ChartInfo();}
    private ChartInfo Seller(GameRule g){ChartInfo info;return g.SteamId!=null&&Metadata.Sellers.TryGetValue(g.SteamId,out info)?info:new ChartInfo();}
    private async void RefreshDiscovery(bool chartsOnly){if(discoveryBusy||LocalStore.TestMode)return;stopIndex=false;discoveryBusy=true;try{
        var cache=Metadata;string warning="";nextCharts=DateTime.UtcNow.AddHours(6);var ids=all.Select(g=>g.SteamId).Where(LocalStore.ValidId).Distinct().ToArray();
        discoveryStatus="Refreshing Steam charts…";SendWebState();
        try{var chart=await Task.Run(()=>Discovery.ParseCharts(Discovery.Fetch("https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/")));cache.Charts=chart;cache.ChartUtc=DateTime.UtcNow.ToString("o");}catch(Exception ex){LocalStore.Log("charts-error",ex.Message);warning="Chart refresh failed; cached data retained. ";discoveryStatus=warning;}
        try{var seller=await Task.Run(()=>Discovery.ParseCharts(Discovery.Fetch("https://api.steampowered.com/IStoreTopSellersService/GetWeeklyTopSellers/v1/?input_json="+Uri.EscapeDataString("{\"context\":{\"language\":\"english\",\"country_code\":\"US\"},\"data_request\":{},\"page_count\":100}"))));cache.Sellers=seller;cache.SellersUtc=DateTime.UtcNow.ToString("o");}catch(Exception ex){warning+="Top sellers refresh failed; cached data retained. ";LocalStore.Log("sellers-error",ex.Message);}
        if(!chartsOnly){do{var now=DateTime.UtcNow;var pending=ids.OrderBy(id=>cache.Charts.ContainsKey(id)?cache.Charts[id].Rank:Int32.MaxValue).Where(id=>!cache.Games.ContainsKey(id)||Stale(cache.Games[id].CheckedUtc,now)).Take(40).ToArray();if(pending.Length==0)break;int done=0;foreach(var id in pending){if(closing||stopIndex)break;try{var info=await Task.Run(()=>Discovery.ParseInfo(Discovery.Get(Discovery.Fetch("https://store.steampowered.com/api/appdetails?appids="+id+"&l=english&cc=us"),id)));cache.Games[id]=info;done++;discoveryStatus="Metadata batch: "+done+" / "+pending.Length;await Task.Delay(2100);}catch(Exception ex){LocalStore.Log("metadata-error",ex.Message);warning+="Metadata refresh stopped: "+ex.Message+". ";discoveryStatus=warning;stopIndex=true;break;}}LocalStore.SaveAt(MetadataPath,wire.Serialize(cache));SendCatalogue();}while(indexAll&&!stopIndex&&!closing);}
        LocalStore.SaveAt(MetadataPath,wire.Serialize(cache));discoveryStatus=warning+"Cached Steam metadata: "+cache.Games.Count+" app IDs; charts: "+cache.Charts.Count+" ("+(cache.ChartUtc??"")+")";SendCatalogue();
    }catch(Exception ex){discoveryStatus="Metadata unavailable: "+ex.Message;}finally{discoveryBusy=false;indexAll=false;SendWebState();}}
    private void RefreshChartsIfDue(){if(!LocalStore.TestMode&&all.Count>1&&!discoveryBusy&&webReady&&DateTime.UtcNow>=nextCharts){DateTime last;if(DateTime.TryParse(Metadata.ChartUtc,null,DateTimeStyles.RoundtripKind,out last)&&DateTime.UtcNow-last.ToUniversalTime()<TimeSpan.FromHours(6)){nextCharts=last.ToUniversalTime().AddHours(6);return;}RefreshDiscovery(true);}}
    private static bool Stale(string value,DateTime now){DateTime t;return !DateTime.TryParse(value,null,DateTimeStyles.RoundtripKind,out t)||now-t.ToUniversalTime()>TimeSpan.FromDays(30);}
    private void RandomizeDurations(int begin,HashSet<string> ids,int low,int high){DurationAllocator.Assign(queue.Items.Cast<GameRule>().ToArray(),begin,ids==null?(Func<GameRule,bool>)null:(Func<GameRule,bool>)(g=>ids.Contains(WebId(g))),low,high,durationRng);}
    private QueueSnapshot CaptureQueue(bool includeOptions){
        return new QueueSnapshot { Items=queue.Items.Cast<GameRule>().Select(g=>g.Copy()).ToArray(),
            Options=includeOptions?CurrentQueueOptions():null };
    }
    private void RememberQueue(bool includeOptions=false){
        redoQueue.Clear();
        if(undoQueue.Count>=20)undoQueue.RemoveAt(0);
        undoQueue.Add(CaptureQueue(includeOptions));
    }
    private void TravelQueue(bool redo){
        var source=redo?redoQueue:undoQueue;
        var destination=redo?undoQueue:redoQueue;
        if(!CanRestoreQueue(source))throw new InvalidOperationException("This edit no longer matches the active game.");
        var snapshot=source.Last();
        var current=CaptureQueue(snapshot.Options!=null);
        ReplaceQueue(snapshot.Items);
        RestoreQueueOptions(snapshot.Options);
        source.RemoveAt(source.Count-1);
        destination.Add(current);
    }
    private DurationProfile CurrentQueueOptions(){return new DurationProfile{Min=state.RandomMin,Max=state.RandomMax,Enabled=state.RandomDurations,Reroll=state.RerollDurations,Repeat=loopQueue.Checked,DefaultMinutes=(int)minutes.Value};}
    private void RestoreQueueOptions(DurationProfile p){if(p==null)return;if(p.Min>=1&&p.Max<=1440&&p.Min<=p.Max){state.RandomMin=p.Min;state.RandomMax=p.Max;state.RandomDurations=p.Enabled;state.RerollDurations=p.Reroll;}if(p.DefaultMinutes is int n&&n>=1&&n<=1440)minutes.Value=n;if(p.Repeat.HasValue)loopQueue.Checked=p.Repeat.Value;}
    private string ActiveQueueId(){return rotation==null?null:rotation.Current.Id;}
    private int ActiveQueueIndex(){return rotation==null?-1:Array.FindIndex(queue.Items.Cast<GameRule>().ToArray(),g=>g.Id==rotation.Current.Id);}
    private void ApplyQueueEdit(TimeSpan oldDuration){if(rotation==null)return;var now=DateTime.UtcNow;var remaining=suspendedRule!=null?suspendedRemaining:rotation.DueUtc-now;rotation.Edit(queue.Items.Cast<GameRule>(),TimeSpan.FromMinutes((double)minutes.Value),loopQueue.Checked);var next=remaining+rotation.Duration-oldDuration;if(next<TimeSpan.Zero)next=TimeSpan.Zero;if(suspendedRule!=null)suspendedRemaining=next;else rotation.Resume(now,next);}
    private void ReplaceQueue(IEnumerable<GameRule> replacement){var items=replacement.Select(g=>g==null?null:g.Copy()).ToArray();if(items.Length>1000||items.Any(g=>g==null||!LocalStore.ValidId(g.Id)||Catalogue.SafePath(g.Path)==null||g.Minutes<0||g.Minutes>1440)||items.Select(g=>g.Id).Distinct().Count()!=items.Length)throw new InvalidOperationException("Queue limit is 1000 unique titles.");if(rotation!=null&&!items.Any(g=>g.Id==ActiveQueueId()))throw new InvalidOperationException("The active game must remain in the queue.");queue.Items.Clear();foreach(var g in items)queue.Items.Add(g);}
    private void AppendIds(IEnumerable<string> ids,int duration,int? mixTotal=null){var seen=new HashSet<string>(queue.Items.Cast<GameRule>().Select(g=>g.Id));var lookup=all.Concat(queue.Items.Cast<GameRule>()).GroupBy(WebId).ToDictionary(g=>g.Key,g=>g.First());var additions=new List<GameRule>();foreach(string id in ids){GameRule g;if(!lookup.TryGetValue(id,out g))throw new ArgumentException("A selected game is no longer in the catalogue. Refresh the selection.");if(seen.Add(g.Id)){var copy=g.Copy();copy.Minutes=duration;copy.DurationLocked=false;additions.Add(copy);}}if(mixTotal.HasValue) {
            // A timed mix is one undoable append. Resolve every rule before changing the queue.
            if(additions.Count!=ids.Count() || additions.Count<1 || additions.Count>12)
                throw new ArgumentException("Review this mix. Select 1–12 different games outside the current queue.");
            int total=mixTotal.Value;
            if(total<additions.Count || total>1440*additions.Count)
                throw new ArgumentException("Mix duration must allow 1–1440 minutes per game.");
            for(int i=0;i<additions.Count;i++) additions[i].Minutes=total/additions.Count+(i<total%additions.Count?1:0);
        }
        if(additions.Count==0)throw new InvalidOperationException("These games are already in the queue.");if(queue.Items.Count+additions.Count>1000)throw new InvalidOperationException("Queue limit is 1000 titles. Select fewer games.");RememberQueue();foreach(var g in additions)queue.Items.Add(g);}
    private string[] IdArgs(Dictionary<string,object> m){object v;if(!m.TryGetValue("ids",out v)||v is string||!(v is System.Collections.IEnumerable))throw new ArgumentException("Missing ID list");var values=((System.Collections.IEnumerable)v).Cast<object>().ToArray();if(values.Any(x=>!(x is string s)||String.IsNullOrWhiteSpace(s)))throw new ArgumentException("Invalid game selection.");var ids=values.Cast<string>().ToArray();if(ids.Length>1000)throw new ArgumentException("Maximum 1000 titles per operation");return ids;}
}
internal sealed class QueueSnapshot {public GameRule[] Items;public DurationProfile Options;}
internal static class ProfileManager {
    internal static string Name(string value){
        string n=(value??"").Trim();if(n.Length<1||n.Length>60||n.Any(char.IsControl))throw new ArgumentException("Profile name must be 1–60 characters without control characters.");return n;
    }
    internal static string Find(Preferences p,string name){
        if(p.Profiles.ContainsKey(name))return name;
        var matches=p.Profiles.Keys.Where(x=>String.Equals(x,name,StringComparison.OrdinalIgnoreCase)).ToArray();
        if(matches.Length>1)throw new InvalidOperationException("Multiple older profiles have this name. Select an exact profile name.");
        return matches.FirstOrDefault();
    }
    internal static void Save(Preferences p,string input,IEnumerable<GameRule> source,DurationProfile options,bool overwrite){
        string name=Name(input),existing=Find(p,name);
        if(existing!=null&&!overwrite)throw new InvalidOperationException("A profile with this name already exists. Confirm overwrite.");
        if(existing==null&&p.Profiles.Count>=50)throw new InvalidOperationException("Maximum 50 profiles.");
        var items=source.Select(g=>g.Copy()).ToList();
        if(items.Count==0)throw new InvalidOperationException("Add games before saving a queue.");
        if(items.Count>1000||items.Any(g=>!LocalStore.ValidId(g.Id)||Catalogue.SafePath(g.Path)==null||g.Minutes<0||g.Minutes>1440)||items.Select(g=>g.Id).Distinct().Count()!=items.Count)throw new InvalidOperationException("Invalid saved queue.");
        name=existing??name;p.Profiles[name]=items;
        p.DurationProfiles[name]=new DurationProfile{Min=options.Min,Max=options.Max,Enabled=options.Enabled,Reroll=options.Reroll,Repeat=options.Repeat,DefaultMinutes=options.DefaultMinutes};
    }
    internal static void Rename(Preferences p,string oldName,string input){
        string old=Find(p,oldName)??throw new ArgumentException("Unknown profile"),name=Name(input),existing=Find(p,name);
        if(existing!=null&&existing!=old)throw new InvalidOperationException("That profile name already exists.");
        if(old==name)return;
        var items=p.Profiles[old];p.Profiles.Remove(old);p.Profiles.Add(name,items);
        if(p.DurationProfiles.TryGetValue(old,out var options)){p.DurationProfiles.Remove(old);p.DurationProfiles[name]=options;}
    }
    internal static void Delete(Preferences p,string name){
        string key=Find(p,name)??throw new ArgumentException("Unknown profile");
        p.Profiles.Remove(key);p.DurationProfiles.Remove(key);
    }
    internal static void Test(List<string> report){
        var p=new Preferences();var a=new GameRule{Id="11",Name="A",Path="a.exe",Minutes=31,DurationLocked=true};var b=new GameRule{Id="22",Name="B",Path="b.exe",Minutes=47};
        var opts=new DurationProfile{Min=15,Max=90,Enabled=true,Reroll=true,Repeat=false,DefaultMinutes=75};
        Save(p,"  Evening  ",new[]{a,b},opts,false);a.Minutes=99;opts.Min=20;
        if(p.Profiles["Evening"][0].Minutes!=31||p.DurationProfiles["Evening"].Min!=15)throw new Exception("Saved queue aliases live objects.");
        bool duplicate=false;try{Save(p,"evening",new[]{a},opts,false);}catch(InvalidOperationException){duplicate=true;}if(!duplicate||p.Profiles["Evening"].Count!=2)throw new Exception("Duplicate profile overwrite.");
        var round=LocalStore.Decode(LocalStore.Encode(p));var o=round.DurationProfiles["Evening"];
        if(round.Profiles["Evening"][0].DurationLocked!=true||round.Profiles["Evening"][1].Id!="22"||o.Repeat!=false||o.DefaultMinutes!=75||!o.Reroll||!o.Enabled)throw new Exception("Profile persistence lost configuration.");
        Rename(round,"Evening","Night");if(round.Profiles.ContainsKey("Evening")||!round.DurationProfiles.ContainsKey("Night"))throw new Exception("Rename lost options.");
        Save(round,"night",new[]{b},opts,true);if(round.Profiles["Night"].Count!=1)throw new Exception("Confirmed overwrite failed.");
        Delete(round,"Night");if(round.Profiles.Count!=0||round.DurationProfiles.Count!=0)throw new Exception("Profile delete left metadata.");
        bool empty=false;try{Save(round,"Empty",new GameRule[0],opts,false);}catch(InvalidOperationException){empty=true;}if(!empty)throw new Exception("Empty profile accepted.");
        report.Add("PASS saved queue snapshots, case-insensitive duplicates, confirmed overwrite, persistence, rename, delete and empty rejection");
    }
}
internal static class DurationAllocator {
    internal static void Assign(GameRule[] items,int begin,Func<GameRule,bool> selected,int low,int high,Random rng){
        if(low<1||high>1440||low>high)throw new ArgumentException("Duration range must be 1–1440 minutes, minimum ≤ maximum.");
        for(int i=Math.Max(0,begin);i<items.Length;i++){var g=items[i];if(!g.DurationLocked&&(selected==null||selected(g)))g.Minutes=rng.Next(low,high+1);}
    }
}
internal static class UpgradeTests {
    internal static void Run(List<string> report){QueuePlanner.Test(report);var a=new GameRule{Id="11",Name="A",Path=@"bin\a.exe"};var b=new GameRule{Id="22",Name="B",Path="b.exe"};var c=new GameRule{Id="33",Name="C",Path="c.exe"};var plan=new RotationPlan(new[]{a,b},TimeSpan.FromHours(2),true);var now=DateTime.UtcNow;plan.MarkStarted(now);plan.Edit(new[]{a,c,b},TimeSpan.FromHours(2),false);if(plan.Current!=a||plan.Next!=c||plan.DueUtc!=now.AddHours(2))throw new Exception("Live edit lost session");report.Add("PASS live rotation edit preserves current/deadline");if(RealGameScanner.Match(new[]{a},@"C:\Games\bin\a.exe",false,@"C:\workers")!=a||RealGameScanner.Match(new[]{a},@"C:\workers\1\bin\a.exe",true,@"C:\workers")!=null)throw new Exception("Monitor path rules");report.Add("PASS real game path match without window and worker exclusion");
        var clone=a.Copy();clone.Id="44";if(RealGameScanner.Match(new[]{a,clone},@"C:\Games\bin\a.exe",true,@"C:\workers")!=null)throw new Exception("Ambiguous detection accepted");report.Add("PASS ambiguous path rejected");
        plan.Edit(new[]{a},TimeSpan.FromHours(2),true);if(plan.Next!=null)throw new Exception("Single remaining game repeated");report.Add("PASS clearing queue retains current and finishes");
        var serializer=new JavaScriptSerializer();var chart=Discovery.ParseCharts(serializer.DeserializeObject("{\"response\":{\"ranks\":[{\"rank\":5,\"appid\":570,\"last_week_rank\":9}]}}"));if(chart["570"].Previous-chart["570"].Rank!=4)throw new Exception("Chart parser");report.Add("PASS Steam chart fixture and movement");
        var info=Discovery.ParseInfo(serializer.DeserializeObject("{\"success\":true,\"data\":{\"type\":\"game\",\"genres\":[{\"description\":\"Action\"}],\"release_date\":{\"date\":\"Dec 1, 2020\"},\"publishers\":[\"Example\"],\"metacritic\":{\"score\":91},\"categories\":[{\"id\":2}],\"is_free\":true}}"));if(info.Genre!="Action"||info.Year!=2020||info.CriticScore!=91||!info.Single||!info.Free)throw new Exception("Metadata parser");report.Add("PASS Steam metadata fixture");
    }
}
