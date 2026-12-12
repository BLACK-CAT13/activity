using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.Sqlite;

// One atomic, versioned state snapshot. The legacy JSON remains the rollback mirror and
// reconciliation source if an older release or an interrupted dual write changes it.
internal static class SqliteState {
    private const int Max=16*1024*1024;
    private static string Hash(string s)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    private static SqliteConnection Open(string file){
        var c=new SqliteConnection(new SqliteConnectionStringBuilder{DataSource=file,Mode=SqliteOpenMode.ReadWriteCreate,Pooling=false,DefaultTimeout=5}.ToString());
        c.Open();
        try{
            using var q=c.CreateCommand();
            q.CommandText="PRAGMA user_version";long version=Convert.ToInt64(q.ExecuteScalar());
            if(version!=0&&version!=1)throw new InvalidDataException("Unknown SQLite state schema; no automatic downgrade.");
            if(version==0){
                using var tx=c.BeginTransaction();q.Transaction=tx;
                q.CommandText="CREATE TABLE IF NOT EXISTS preference_snapshot (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, sha256 TEXT NOT NULL, updated_utc TEXT NOT NULL); PRAGMA user_version=1;";
                q.ExecuteNonQuery();tx.Commit();
            }
            return c;
        }catch{c.Dispose();throw;}
    }
    private static string ReadSnapshot(SqliteConnection c){
        using var q=c.CreateCommand();q.CommandText="SELECT length(payload), payload, sha256 FROM preference_snapshot WHERE id=1";
        using var r=q.ExecuteReader();if(!r.Read())return null;
        if(r.GetInt64(0)>Max)throw new InvalidDataException("SQLite settings exceed size limit.");
        string raw=r.GetString(1);if(!String.Equals(Hash(raw),r.GetString(2),StringComparison.Ordinal))throw new InvalidDataException("SQLite settings checksum mismatch.");
        return raw;
    }
    private static void Upsert(SqliteConnection c,string raw){
        using var tx=c.BeginTransaction();using var q=c.CreateCommand();q.Transaction=tx;
        q.CommandText="INSERT INTO preference_snapshot(id,payload,sha256,updated_utc) VALUES(1,$p,$h,$t) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, sha256=excluded.sha256, updated_utc=excluded.updated_utc";
        q.Parameters.AddWithValue("$p",raw);q.Parameters.AddWithValue("$h",Hash(raw));q.Parameters.AddWithValue("$t",DateTime.UtcNow.ToString("o"));q.ExecuteNonQuery();tx.Commit();
    }
    internal static Preferences Load(string json,string db){
        Directory.CreateDirectory(Path.GetDirectoryName(db));
        string legacy=null;
        if(File.Exists(json)){if(new FileInfo(json).Length>Max)throw new InvalidDataException("Legacy settings too large.");legacy=File.ReadAllText(json);LocalStore.Decode(legacy);}
        using var c=Open(db);
        string stored=ReadSnapshot(c);
        if(legacy!=null&&(stored==null||Hash(legacy)!=Hash(stored))){
            // Validated legacy mirror wins to preserve changes made by a rolled-back version.
            Upsert(c,legacy);stored=legacy;
        }
        if(stored==null)return new Preferences();
        if(legacy==null)LocalStore.SaveAt(json,stored);
        return LocalStore.Decode(stored);
    }
    internal static void Save(string json,string db,string raw){
        if(raw.Length>Max)throw new InvalidDataException("Settings too large.");
        LocalStore.Decode(raw);Directory.CreateDirectory(Path.GetDirectoryName(db));
        using var c=Open(db);ReadSnapshot(c);
        // Mirror first: if SQLite commit fails, next launch explicitly reconciles the valid mirror.
        LocalStore.SaveAt(json,raw);Upsert(c,raw);
    }
    internal static void Test(System.Collections.Generic.List<string> report){
        string dir=Path.Combine(Path.GetTempPath(),"Activity-db-test-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(dir);
        try{
            string json=Path.Combine(dir,"legacy.json"),db=Path.Combine(dir,"activity.sqlite3");
            var p=new Preferences{DefaultMinutes=61};p.History.Add(new ActivityRecord{Id="1",Name="Fixture",StartedUtc=new DateTime(2026,1,2,3,4,5,DateTimeKind.Utc)});
            LocalStore.SaveAt(json,LocalStore.Encode(p));var a=Load(json,db);
            if(a.DefaultMinutes!=61||a.History[0].StartedUtc!=p.History[0].StartedUtc)throw new Exception("SQLite migration lost state/date.");
            a.DefaultMinutes=73;Save(json,db,LocalStore.Encode(a));if(Load(json,db).DefaultMinutes!=73||LocalStore.Decode(File.ReadAllText(json)).DefaultMinutes!=73)throw new Exception("SQLite save/mirror failed.");
            a.DefaultMinutes=91;LocalStore.SaveAt(json,LocalStore.Encode(a));if(Load(json,db).DefaultMinutes!=91)throw new Exception("Rollback mirror reconciliation failed.");
            File.Delete(json);if(Load(json,db).DefaultMinutes!=91||!File.Exists(json))throw new Exception("Snapshot recovery failed.");
            report.Add("PASS SQLite migration, date preservation, transactional save, rollback mirror and recovery");
        }finally{Directory.Delete(dir,true);}
    }
}
