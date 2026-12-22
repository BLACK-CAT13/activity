using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed partial class MainWindow {
    private sealed class Checkpoint {
        public string key, queueKey, policy;
        public int remaining;
        public DateTime? cutoff;
        public bool timed;
    }
    private sealed class Snapshot {
        public string format;
        public Preferences preferences;
        public List<ActivityNote> notes;
        public string library;
    }
    private static JavaScriptSerializer BackupJson() => new JavaScriptSerializer {MaxJsonLength=24000000,RecursionLimit=64};
    private static string CheckpointPath => Path.Combine(LocalStore.Root,"session-checkpoint.json");
    private string QueueSignature() => String.Join("\n",queue.Items.Cast<GameRule>().Select(g=>WebId(g)+"|"+g.Minutes+"|"+g.DurationLocked))+"|"+minutes.Value+"|"+loopQueue.Checked;
    private Checkpoint offered;
    private bool checkpointWritten, checkpointError;
    private DateTime nextSave;
    private void TrackRun(bool force=false) {
        if(LocalStore.TestMode || closing || switching)return;
        try {
            var g=suspendedRule??session?.Rule;
            if(g==null) {
                if(checkpointWritten){File.Delete(CheckpointPath);checkpointWritten=false;}
                return;
            }
            if(!force&&DateTime.UtcNow<nextSave)return;
            nextSave=DateTime.UtcNow.AddSeconds(5);
            var data=new Checkpoint{key=WebId(g),timed=rotation!=null,queueKey=rotation!=null?QueueSignature():null,
                remaining=rotation==null?0:(int)Math.Ceiling((suspendedRule==null?rotation.DueUtc-DateTime.UtcNow:suspendedRemaining).TotalSeconds),
                policy=stopPolicy,cutoff=stopAtUtc};
            LocalStore.SaveAt(CheckpointPath,BackupJson().Serialize(data));
            checkpointWritten=true;offered=null;checkpointError=false;
        } catch(Exception ex){if(!checkpointError){LocalStore.Log("checkpoint",ex.Message);PostWeb(new{type="error",message="Could not save session recovery point."});}checkpointError=true;}
    }
    private void OfferRun(){
        if(LocalStore.TestMode||session!=null||rotation!=null||suspendedRule!=null||!File.Exists(CheckpointPath))return;
        if(new FileInfo(CheckpointPath).Length>4000000)throw new IOException("Invalid recovery point.");
        var item=BackupJson().Deserialize<Checkpoint>(File.ReadAllText(CheckpointPath));
        if(item==null||String.IsNullOrEmpty(item.key))throw new IOException("Incomplete recovery point.");
        offered=item;
        PostWeb(new{type="checkpoint",id=item.key,item.remaining,item.timed});
    }
    private void RecoverRun(bool discard){
        var item=offered;
        if(item==null||session!=null||rotation!=null||suspendedRule!=null||cleanupBlocked)throw new InvalidOperationException("Recovery is no longer available.");
        if(discard){File.Delete(CheckpointPath);offered=null;PostWeb(new{type="checkpoint",id=""});return;}
        var rule=WebRule(item.key);
        if(rule==null||item.cutoff<=DateTime.UtcNow)throw new InvalidOperationException("The game is unavailable or its stop timer expired. Discard this checkpoint and start again.");
        RotationPlan plan=null;
        if(item.timed){
            if(item.queueKey!=QueueSignature()||queue.Items.Count<2)throw new InvalidOperationException("The saved rotation no longer matches the queue. Start a new session.");
            plan=new RotationPlan(queue.Items.Cast<GameRule>(),TimeSpan.FromMinutes((double)minutes.Value),loopQueue.Checked);
            plan.SelectQueuedTitle(rule.Id);
            if(item.remaining<1||item.remaining>plan.Duration.TotalSeconds)throw new InvalidOperationException("Invalid time remaining.");
            rule=plan.Current;
        }
        ClearSessionTimer();
        rotation=plan; suspendedRule=rule; manualPaused=true; resumeAfter=null;
        suspendedRemaining=TimeSpan.FromSeconds(item.remaining);suspendedSoloSeconds=0;
        if(item.policy=="game"||item.policy=="cycle"||item.cutoff.HasValue){stopPolicy=item.policy;stopAtUtc=item.cutoff;}
        offered=null;queueFinished=false;queueRevision++;recoveryAttempts=0;
        undoQueue.Clear();redoQueue.Clear();PostWeb(new{type="checkpoint",id=""});
    }
    private void PlanGames(Dictionary<string,object> message){
        if(session!=null||rotation!=null||suspendedRule!=null||cleanupBlocked||!message.ContainsKey("revision"))
            throw new InvalidOperationException("Stop the current session before replacing the queue.");
        var selected=IdArgs(message);int total=IntArg(message,"minutes");
        if(selected.Length<2||selected.Length>12||total<selected.Length||total>1440*selected.Length)
            throw new ArgumentException("Choose 2–12 games and 1–1440 minutes per game.");
        var rows=selected.Select((key,i)=>{
            var r=WebRule(key)?.Copy()??throw new ArgumentException("A game is no longer available.");
            r.Minutes=total/selected.Length+(i<total%selected.Length?1:0);r.DurationLocked=false;return r;
        }).ToArray();
        if(rows.Select(x=>x.Id).Distinct().Count()!=rows.Length)throw new ArgumentException("Select unique titles.");
        RememberQueue(true);ReplaceQueue(rows);state.RandomDurations=false;state.RerollDurations=false;
    }
    private void ValidateRestore(Preferences p){
        if(p==null||p.Profiles==null||p.Profiles.Count>50||p.Queue==null||p.Favorites==null||p.History==null||p.History.Count>5000||
            p.History.Any(h=>h==null||!LocalStore.ValidId(h.Id)||String.IsNullOrEmpty(h.Name)||h.EndedUtc<h.StartedUtc)||
            p.Favorites.Any(id=>!LocalStore.ValidId(id))||p.DurationProfiles==null||p.DurationProfiles.Values.Any(v=>v==null||v.Min<1||v.Max<v.Min||v.Max>1440||v.DefaultMinutes<1||v.DefaultMinutes>1440))
            throw new InvalidDataException("Invalid settings, profiles or history.");
        var known=WebRules().ToDictionary(WebId);
        foreach(var key in p.Profiles.Keys)ProfileManager.Name(key);
        foreach(var rows in p.Profiles.Values.Append(p.Queue)){
            if(rows==null||rows.Count>1000||rows.Any(x=>x==null||x.Minutes<0||x.Minutes>1440)||rows.Select(x=>x.Id).Distinct().Count()!=rows.Count)
                throw new InvalidDataException("Invalid saved queue.");
            for(int i=0;i<rows.Count;i++){
                var row=rows[i];
                if(!known.TryGetValue(WebId(row),out var original))throw new InvalidDataException("A saved game is missing. Refresh the catalogue before restoring.");
                var copy=original.Copy();copy.Minutes=row.Minutes;copy.DurationLocked=row.DurationLocked;rows[i]=copy;
            }
        }
    }
    private bool fileDialogOpen;
    private void Transfer(bool restore,string library){
        if(fileDialogOpen||rotation!=null||session!=null||suspendedRule!=null||cleanupBlocked||switching)throw new InvalidOperationException("Stop the session before transferring data.");
        fileDialogOpen=true;
        try {
            using FileDialog dlg=restore?(FileDialog)new OpenFileDialog():new SaveFileDialog{FileName="Activity-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".json",OverwritePrompt=true};
            dlg.Filter="Activity backup (*.json)|*.json";dlg.DefaultExt="json";dlg.RestoreDirectory=true;
            if(dlg.ShowDialog(this)!=DialogResult.OK)return;
            if(!dlg.FileName.EndsWith(".json",StringComparison.OrdinalIgnoreCase)||Path.GetFullPath(dlg.FileName).StartsWith(Path.GetFullPath(LocalStore.Root)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                throw new IOException("Choose a JSON file outside the Activity data folder.");
            SaveState(true);
            var json=BackupJson();
            var original=new Snapshot{format="Activity-7-backup",preferences=state,notes=NotesStore.Read(),library=library};
            string before=json.Serialize(original);
            if(!restore){
                if(System.Text.Encoding.UTF8.GetByteCount(before)>24000000)throw new IOException("Backup exceeds 24 MB.");
                File.WriteAllText(dlg.FileName,before);
                PostWeb(new{type="transfer",message="Backup exported"});return;
            }
            if(new FileInfo(dlg.FileName).Length>24000000)throw new IOException("Backup exceeds 24 MB.");
            var data=json.Deserialize<Snapshot>(File.ReadAllText(dlg.FileName));
            if(data?.format!="Activity-7-backup"||data.library==null||data.library.Length>240000)throw new IOException("Choose a valid Windows Activity backup.");
            ValidateRestore(data.preferences);
            var fresh=LocalStore.Decode(LocalStore.Encode(data.preferences));
            string noteJson=NotesStore.CheckedJson(data.notes);
            if(MessageBox.Show(this,"Replace this device’s settings, library preferences, queues, notes and history?\n\n"+fresh.Queue.Count+" queued games, "+fresh.Profiles.Count+" profiles, "+data.notes.Count+" notes, "+fresh.History.Count+" history items.\n\nA recovery copy will be saved in Documents.","Restore Activity",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
            if(session!=null||rotation!=null||suspendedRule!=null||switching)throw new IOException("Stop playback and try again.");
            var docs=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            if(String.IsNullOrEmpty(docs))throw new IOException("Documents is unavailable. Cannot create recovery copy.");
            var recovery=Path.Combine(docs,"Activity-before-restore-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+".json");
            File.WriteAllText(recovery,before);
            var previous=state;
            void Apply(Preferences value,string notes){
                state=value;ReplaceQueue(value.Queue);
                minutes.Value=value.DefaultMinutes;loopQueue.Checked=value.Repeat;trayOnMinimize.Checked=value.Tray;
                SaveState(true);NotesStore.Replace(notes);
            }
            try{Apply(fresh,noteJson);}catch{Apply(previous,NotesStore.CheckedJson(original.notes));throw;}
            undoQueue.Clear();redoQueue.Clear();queueRevision++;historyRevision++;queueFinished=false;
            SendCatalogue();SendNotes();SendWebState();
            PostWeb(new{type="transfer",message="Backup restored",library=data.library});
        }finally{fileDialogOpen=false;}
    }
}
