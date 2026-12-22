using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Web.Script.Serialization;
internal sealed class ActivityNote {
    public string id,title,body,kind,updatedUtc;public bool resolved;
}
internal static class NotesStore {
    private static string FilePath=>Path.Combine(LocalStore.Root,"notes-v1.json");
    private static JavaScriptSerializer Json()=>new JavaScriptSerializer{MaxJsonLength=4*1024*1024};
    internal static List<ActivityNote> Read(){
        if(!File.Exists(FilePath))return new List<ActivityNote>();
        if(new FileInfo(FilePath).Length>4*1024*1024)throw new IOException("Notes file too large.");
        var notes=Json().Deserialize<List<ActivityNote>>(File.ReadAllText(FilePath));
        if(notes==null||notes.Count>200||notes.Any(n=>n==null||!Guid.TryParseExact(n.id,"N",out _)||n.title==null||n.body==null||n.title.Length>120||n.body.Length>10000||!new[]{"Note","Bug","Idea"}.Contains(n.kind))||notes.Select(n=>n.id).Distinct().Count()!=notes.Count)throw new IOException("Notes could not be validated. Existing file was not overwritten.");
        return notes.OrderByDescending(n=>n.updatedUtc,StringComparer.Ordinal).ToList();
    }
    internal static string Create(string title,string body,string kind,bool resolved)=>Save("",title,body,kind,resolved);
    internal static string Update(string id,string title,string body,string kind,bool resolved){if(String.IsNullOrEmpty(id))throw new ArgumentException("Select an existing note to update.");return Save(id,title,body,kind,resolved);}
    private static string Save(string id,string title,string body,string kind,bool resolved){
        title=(title??"").Trim();body=body??"";
        if(title.Length>120||body.Length>10000||title.Length==0&&String.IsNullOrWhiteSpace(body)||!new[]{"Note","Bug","Idea"}.Contains(kind))throw new ArgumentException("Enter a note title or text within the size limits.");
        var notes=Read();var old=notes.FirstOrDefault(n=>n.id==id);
        if(!String.IsNullOrEmpty(id)&&old==null)throw new ArgumentException("Note no longer exists.");
        if(old==null&&notes.Count>=200)throw new ArgumentException("Maximum 200 notes.");
        if(old!=null)notes.Remove(old);
        string key=old?.id??Guid.NewGuid().ToString("N");notes.Add(new ActivityNote{id=key,title=title,body=body,kind=kind,resolved=resolved,updatedUtc=DateTime.UtcNow.ToString("o")});
        string raw=Json().Serialize(notes);if(System.Text.Encoding.UTF8.GetByteCount(raw)>4*1024*1024)throw new IOException("Notebook storage limit reached. Export or remove older notes.");LocalStore.SaveAt(FilePath,raw);return key;
    }
    internal static void Delete(string id){var notes=Read();if(notes.RemoveAll(n=>n.id==id)!=1)throw new ArgumentException("Note not found.");LocalStore.SaveAt(FilePath,Json().Serialize(notes));}
    internal static string CheckedJson(List<ActivityNote> list){
        if(list==null||list.Count>200||list.Any(n=>n==null||!Guid.TryParseExact(n.id,"N",out _)||n.title==null||n.body==null||n.title.Length>120||n.body.Length>10000||!new[]{"Note","Bug","Idea"}.Contains(n.kind))||list.Select(n=>n.id).Distinct().Count()!=list.Count)throw new InvalidDataException("Invalid notes in this backup.");
        string raw=Json().Serialize(list);
        if(System.Text.Encoding.UTF8.GetByteCount(raw)>4194304)throw new IOException("Notebook exceeds 4 MB.");
        return raw;
    }
    internal static void Replace(string validated){LocalStore.SaveAt(FilePath,validated);}
    internal static void Test(List<string> report){
        if(!LocalStore.TestMode)throw new InvalidOperationException("Notes test requires isolated settings.");
        string id=Create("Fixture","Bug report","Bug",false),other=Create("Fixture","Second distinct note","Idea",false);var notes=Read();if(notes.Count!=2||id==other||notes.Single(n=>n.id==id).body!="Bug report")throw new Exception("Consecutive note creation overwrote a previous note.");
        Update(id,"Fixture edited","Fixed","Bug",true);notes=Read();if(notes.Count!=2||!notes.Single(n=>n.id==id).resolved||notes.Single(n=>n.id==other).body!="Second distinct note")throw new Exception("Note edit changed an unrelated note.");
        bool rejected=false;try{Update("","No ID","Invalid","Note",false);}catch(ArgumentException){rejected=true;}if(!rejected)throw new Exception("Update without ID accepted.");
        Delete(id);if(Read().Single().id!=other)throw new Exception("Note delete affected another note.");Delete(other);if(Read().Count!=0)throw new Exception("Notes delete failed.");
        report.Add("PASS isolated notes create, persistence, update and delete");
    }
}
