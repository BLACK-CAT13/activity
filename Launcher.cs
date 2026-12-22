using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public sealed class GameRule
{
    public string Name, Id, Path, Aliases, Icon, SteamId;
    public int Minutes; public bool IsLauncher, DurationLocked;
    public GameRule Copy() { return (GameRule)MemberwiseClone(); }
    public override string ToString() { return Name + "  |  " + Path; }
}
internal static class Catalogue
{
    public const string Endpoint = "https://discord.com/api/v10/applications/detectable";
    public const int MaxBytes = 64 * 1024 * 1024;
    public static GameRule KnownBO6() { return new GameRule { Name = "Call of Duty: Black Ops 6", Id = "1306357637893587014", Path = @"sp24\sp24-cod.exe", Aliases = "Call of Duty BO6 COD6" }; }
    public static string SafePath(string raw)
    {
        if (String.IsNullOrWhiteSpace(raw) || raw.Length > 160) return null;
        string s = raw.Replace('/', '\\');
        if (System.IO.Path.IsPathRooted(s) || s.IndexOfAny(new char[] { ':', '*', '?', '"', '<', '>', '|', '\0' }) >= 0) return null;
        foreach (string part in s.Split('\\')) {
            if (part.Length == 0 || part == "." || part == ".." || part.EndsWith(".") || part.EndsWith(" ") || part.Any(c => c < 32)) return null;
            string stem = part.Split('.')[0].TrimEnd(' ').ToUpperInvariant();
            if (new[] { "CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$" }.Contains(stem) ||
                (stem.Length == 4 && (stem.StartsWith("COM") || stem.StartsWith("LPT")) && "123456789¹²³".Contains(stem[3]))) return null;
        }
        return s.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? s : null;
    }
    private static string Str(IDictionary<string, object> row, string key) { object x; return row.TryGetValue(key, out x) && x != null ? Convert.ToString(x, CultureInfo.InvariantCulture) : ""; }
    private static IEnumerable<object> ArrayOf(IDictionary<string, object> row, string key) {
        object x; if (!row.TryGetValue(key, out x) || x == null || x is string) return new object[0];
        IEnumerable list = x as IEnumerable; return list == null ? new object[0] : list.Cast<object>();
    }
    public static List<GameRule> Parse(string json, bool forMonitoring = false)
    {
        JavaScriptSerializer js = new JavaScriptSerializer { MaxJsonLength = MaxBytes, RecursionLimit = 100 };
        object obj = js.DeserializeObject(json);
        object[] rows = obj as object[];
        if (rows == null) throw new InvalidDataException("Expected a catalogue JSON array.");
        List<GameRule> result = new List<GameRule>(); HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (object item in rows) {
            var row = item as IDictionary<string, object>; if (row == null) continue;
            string name = Str(row, "name"), id = Str(row, "id");
            if (name.Length == 0 || id.Length == 0 || !id.All(c => c >= '0' && c <= '9')) continue;
            string aliases = String.Join(" ", ArrayOf(row, "aliases").OfType<string>());
            string steamId = ArrayOf(row,"third_party_skus").OfType<IDictionary<string,object>>().Where(x=>Str(x,"distributor")=="steam").Select(x=>Str(x,"id")).FirstOrDefault(LocalStore.ValidId);
            if (id == KnownBO6().Id) aliases += " BO6 COD6";
            foreach (object e in ArrayOf(row, "executables")) {
                var rule = e as IDictionary<string, object>; if (rule == null || Str(rule, "os") != "win32") continue;
                object launcher, args;
                // Only explicit non-launcher rules; argument-dependent rules are not supported.
                bool isLauncher = rule.TryGetValue("is_launcher", out launcher) && launcher is bool && (bool)launcher;
                if (!forMonitoring && (!(launcher is bool) || isLauncher)) continue;
                if (rule.TryGetValue("arguments", out args) && args != null && !(args is string && String.IsNullOrWhiteSpace((string)args)) && !(args is object[] && ((object[])args).Length == 0)) continue;
                string path = SafePath(Str(rule, "name")); if (path == null) continue;
                if (seen.Add(id + "|" + path)) result.Add(new GameRule { Name = name, Id = id, Path = path, Aliases = aliases, Icon = Str(row, "icon"), SteamId=steamId, IsLauncher=isLauncher });
            }
        }
        if (result.Count == 0) throw new InvalidDataException("No eligible Windows rules found; catalogue schema may have changed.");
        return result.OrderBy(r => r.Name, StringComparer.OrdinalIgnoreCase).ThenBy(r => r.Path, StringComparer.OrdinalIgnoreCase).ToList();
    }
    public static string Download()
    {
        return Encoding.UTF8.GetString(CatalogueHttp.Read(Endpoint, MaxBytes, 30));
    }
}
internal sealed class WorkerSession : IDisposable
{
    public Process Process { get; private set; }
    public string Root { get; private set; }
    public string Image { get; private set; }
    public DateTime Started { get; private set; }
    public GameRule Rule { get; private set; }
    public bool Running { get { try { return Process != null && !Process.HasExited; } catch { return false; } } }
    public static WorkerSession Start(GameRule rule)
    {
        string safe = Catalogue.SafePath(rule.Path);
        if (safe == null) throw new ArgumentException("Unsafe executable path.");
        var s = new WorkerSession { Root = Path.Combine(LocalStore.WorkerDir, "GameActivityLab-" + Guid.NewGuid().ToString("N")), Rule = rule };
        try {
            s.Image = Path.GetFullPath(Path.Combine(s.Root, safe));
            if (!s.Image.StartsWith(s.Root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw new IOException("Path escaped staging root.");
            Directory.CreateDirectory(Path.GetDirectoryName(s.Image));
            File.WriteAllText(Path.Combine(s.Root, ".gal-owner"), safe);
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream("GAL.Worker")) {
                if (input == null) throw new IOException("Embedded worker is missing. Rebuild the launcher.");
                using (var output = new FileStream(s.Image, FileMode.CreateNew, FileAccess.Write, FileShare.None)) input.CopyTo(output);
            }
            var si = new ProcessStartInfo(s.Image) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(s.Image) };
            using (Process self = System.Diagnostics.Process.GetCurrentProcess()) {
                si.EnvironmentVariables["GAL_PARENT_PID"] = self.Id.ToString(CultureInfo.InvariantCulture);
                si.EnvironmentVariables["GAL_PARENT_TICKS"] = self.StartTime.ToUniversalTime().Ticks.ToString(CultureInfo.InvariantCulture);
            }
            s.Process = System.Diagnostics.Process.Start(si);
            if (s.Process == null) throw new IOException("Windows did not start the worker.");
            s.Started = DateTime.Now; return s;
        } catch { try { s.Dispose(); } catch { } throw; }
    }
    public void Dispose()
    {
        if (Process != null) {
            if (!Process.HasExited) {
                if (!Process.CloseMainWindow() || !Process.WaitForExit(1500)) {
                    try { Process.Kill(); } catch (InvalidOperationException) { if (!Process.HasExited) throw; }
                    if (!Process.WaitForExit(3000)) throw new IOException("Worker did not exit.");
                }
            }
            Process.Dispose(); Process = null;
        }
        if (Root != null && Directory.Exists(Root)) Directory.Delete(Root, true);
    }
}
// A rotation plan is independent of the UI and process management.
internal sealed class RotationPlan
{
    private GameRule[] games;
    private TimeSpan interval;
    private bool repeat;
    private int index;
    public DateTime DueUtc { get; private set; }
    public GameRule Current { get { return games[index]; } }
    public GameRule Next { get { return index + 1 < games.Length ? games[index + 1] : (repeat && games.Length>1 ? games[0] : null); } }
    public RotationPlan(IEnumerable<GameRule> rules, TimeSpan duration, bool loop)
    {
        games = rules.ToArray(); interval = duration; repeat = loop;
        if (games.Length < 2 || games.Select(g => g.Id).Distinct().Count() != games.Length || duration <= TimeSpan.Zero)
            throw new ArgumentException("Rotation requires at least two distinct games and a positive interval.");
    }
    public TimeSpan Duration { get { return Current.Minutes > 0 ? TimeSpan.FromMinutes(Current.Minutes) : interval; } }
    public void Edit(IEnumerable<GameRule> rules, TimeSpan newInterval, bool loop) {
        var current = Current.Id; var updated = rules.ToArray(); int nextIndex = Array.FindIndex(updated, g=>g.Id==current);
        if(nextIndex<0 || updated.Select(g=>g.Id).Distinct().Count()!=updated.Length || newInterval<=TimeSpan.Zero) throw new ArgumentException("Keep the active game in the queue.");
        games=updated; index=nextIndex; interval=newInterval; repeat=loop;
    }
    public void MarkStarted(DateTime utc) { DueUtc = utc + Duration; }
    public void Resume(DateTime utc, TimeSpan remaining) { DueUtc = utc + remaining; }
    public bool IsDue(DateTime utc) { return utc >= DueUtc; }
    public void SelectQueuedTitle(string id){
        int destination=Array.FindIndex(games,g=>g.Id==id);
        if(destination<0)throw new InvalidOperationException("That game has left the queue.");
        index=destination;
    }
    public bool Advance()
    {
        if (Next == null) return false;
        index = (index + 1) % games.Length; return true;
    }
}
internal sealed partial class MainWindow : Form
{
    private readonly TextBox search = new TextBox();
    private readonly ListBox list = new ListBox();
    private readonly Label catalogStatus = new Label(), count = new Label(), details = new Label(), activity = new Label(), metrics = new Label();
    private readonly Button refresh = new ModernButton(), start = new ModernButton(), stop = new ModernButton(), minimizeWorker = new ModernButton(), restoreWorker = new ModernButton();
    private readonly ListBox queue = new ListBox();
    private readonly Button addGame = new ModernButton(), removeGame = new ModernButton(), clearQueue = new ModernButton(), beginRotation = new ModernButton(), nextGame = new ModernButton();
    private readonly NumericUpDown minutes = new NumericUpDown();
    private readonly CheckBox loopQueue = new CheckBox();
    private readonly Label rotationStatus = new Label(), rotationClock = new Label(), activityTitle = new Label(), activityState = new Label();
    private readonly Panel progressTrack = new Panel();
    private double progressFraction;
    private static Color CanvasColor = Color.FromArgb(17, 20, 28), SurfaceColor = Color.FromArgb(26, 31, 43), InputColor = Color.FromArgb(34, 40, 55), TextColor = Color.FromArgb(237, 240, 248), MutedColor = Color.FromArgb(161, 173, 192), AccentColor = Color.FromArgb(88, 101, 242), GreenColor = Color.FromArgb(94, 211, 157);
    private RotationPlan rotation;
    private bool queueFinished;
    private readonly Random durationRng=new Random();
    private string rotationNote = "Rotation off. Add at least two games.";
    private readonly CheckBox trayOnMinimize = new CheckBox();
    private readonly NotifyIcon tray = new NotifyIcon();
    private readonly Timer timer = new Timer();
    private List<GameRule> monitorRules = new List<GameRule>();
    private List<GameRule> all = new List<GameRule> { Catalogue.KnownBO6() };
    private WorkerSession session;
    private bool loading, closing, switching;
    private static readonly string CacheDir = LocalStore.Root;
    private static readonly string Cache = Path.Combine(CacheDir, "catalogue.json");
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr hwnd, int cmd);
    public MainWindow()
    {
        Text = "Activity"; Size = new Size(1360, 870); MinimumSize = new Size(840, 580);
        StartPosition = FormStartPosition.CenterScreen; Font = new Font("Segoe UI", 10); AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = CanvasColor; ForeColor = TextColor;
        var shell = Layout(1, 3); shell.Padding = new Padding(16, 10, 16, 8); shell.BackColor = CanvasColor;
        shell.RowStyles.Add(new RowStyle(SizeType.Absolute, 68)); shell.RowStyles.Add(new RowStyle(SizeType.Percent, 100)); shell.RowStyles.Add(new RowStyle(SizeType.Absolute, 35));
        Controls.Add(shell);
        var header = Layout(2, 2); header.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); header.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 170));
        header.RowStyles.Add(new RowStyle(SizeType.Absolute, 40)); header.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        header.Controls.Add(LabelOf("Activity", 24, TextColor, true), 0, 0);
        header.Controls.Add(LabelOf("Activity workspace  ·  Local session management", 10, MutedColor, false), 0, 1);
        Label version = LabelOf("DESKTOP  /  v4.0", 10, MutedColor, true); version.TextAlign = ContentAlignment.MiddleRight; header.Controls.Add(version, 1, 0);
        shell.Controls.Add(header, 0, 0);
        var body = Layout(2, 1); body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 51)); body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 49));
        AttachNavigation(shell, body);
        var library = Card(8); library.Margin = new Padding(0, 0, 8, 0);
        foreach (int h in new[] { 34, 42, 29 }) library.RowStyles.Add(new RowStyle(SizeType.Absolute, h));
        library.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        foreach (int h in new[] { 72, 42, 40, 34 }) library.RowStyles.Add(new RowStyle(SizeType.Absolute, h));
        body.Controls.Add(library, 0, 0);
        var libHeading = Pair(); libHeading.Controls.Add(LabelOf("Browse games", 15, TextColor, true),0,0); var libraryView=new ModernButton(); SetupButton(libraryView,"Grid view",delegate{ToggleLibraryView(libraryView);}); libHeading.Controls.Add(libraryView,1,0); library.Controls.Add(libHeading,0,0);
        var searchRow = Layout(2, 1); searchRow.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); searchRow.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 110));
        search.Dock = DockStyle.Fill; search.Margin = new Padding(0, 7, 8, 0); search.BackColor = InputColor; search.ForeColor = TextColor; search.BorderStyle = BorderStyle.FixedSingle;
        search.AccessibleName = "Search games by name, alias, ID or executable path"; searchRow.Controls.Add(search, 0, 0);
        SetupButton(refresh, "Refresh", delegate { RefreshCatalogue(); }); searchRow.Controls.Add(refresh, 1, 0); library.Controls.Add(searchRow, 0, 1);
        StyleLabel(count, MutedColor); library.Controls.Add(count, 0, 2);
        StyleList(list, false); list.AccessibleName = "Game library results"; library.Controls.Add(list, 0, 3);
        StyleLabel(details, MutedColor); details.AutoEllipsis = true; var selectedBox = Layout(2, 1); selectedBox.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 70)); selectedBox.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); artwork.Dock = DockStyle.Fill; artwork.SizeMode = PictureBoxSizeMode.Zoom; artwork.Margin = new Padding(3, 3, 10, 3); selectedBox.Controls.Add(artwork, 0, 0); selectedBox.Controls.Add(details, 1, 0); library.Controls.Add(selectedBox, 0, 4);
        var actions = Pair(); SetupButton(start, "Start activity", delegate { StartSelected(); Navigate("Overview"); }, true); SetupButton(addGame, "Add to queue", delegate { AddGame(); });
        actions.Controls.Add(start, 0, 0); actions.Controls.Add(addGame, 1, 0); library.Controls.Add(actions, 0, 5);
        var extras = Pair(); SetupButton(favButton, "Favorite", delegate { ToggleFavorite(); }); SetupButton(compatButton, "Mark compatibility", delegate { MarkCompatibility(); }); extras.Controls.Add(favButton, 0, 0); extras.Controls.Add(compatButton, 1, 0); library.Controls.Add(extras, 0, 6); library.Controls.Add(LabelOf("Search title, alias, ID or path. Select a game for artwork.", 9, MutedColor, false), 0, 7);
        var right = Layout(1, 2); right.Margin = new Padding(8, 0, 0, 0); right.RowStyles.Add(new RowStyle(SizeType.Absolute, 238)); right.RowStyles.Add(new RowStyle(SizeType.Percent, 100)); body.Controls.Add(right, 1, 0);
        var current = Card(6); current.Margin = new Padding(0, 0, 0, 10);
        foreach (int h in new[] { 25, 35, 26, 29, 41, 29 }) current.RowStyles.Add(new RowStyle(SizeType.Absolute, h));
        right.Controls.Add(current, 0, 0);
        StyleLabel(activityState, MutedColor); activityState.Text = "CURRENT ACTIVITY  /  IDLE"; activityState.Font = new Font(Font, FontStyle.Bold); current.Controls.Add(activityState, 0, 0);
        StyleLabel(activityTitle, TextColor); activityTitle.Font = new Font("Segoe UI", 18, FontStyle.Bold); activityTitle.AutoEllipsis = true; current.Controls.Add(activityTitle, 0, 1);
        StyleLabel(activity, MutedColor); activity.AutoEllipsis = true; current.Controls.Add(activity, 0, 2);
        StyleLabel(metrics, MutedColor); metrics.Font = new Font("Segoe UI", 9); metrics.AutoEllipsis = true; current.Controls.Add(metrics, 0, 3);
        var workerActions = Layout(3, 1); for (int i = 0; i < 3; i++) workerActions.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f / 3));
        SetupButton(stop, "Stop", delegate { StopAll(); }); stop.BackColor = Color.FromArgb(118, 47, 62); stop.ForeColor = Color.White; stop.FlatAppearance.MouseOverBackColor = Color.FromArgb(148, 55, 72);
        SetupButton(minimizeWorker, "Minimize", delegate { WorkerWindow(6); }); SetupButton(restoreWorker, "Restore", delegate { WorkerWindow(9); });
        workerActions.Controls.Add(stop, 0, 0); workerActions.Controls.Add(minimizeWorker, 1, 0); workerActions.Controls.Add(restoreWorker, 2, 0); current.Controls.Add(workerActions, 0, 4);
        trayOnMinimize.Text = "Minimize launcher to system tray"; trayOnMinimize.Checked = true; trayOnMinimize.Dock = DockStyle.Fill; trayOnMinimize.ForeColor = MutedColor; current.Controls.Add(trayOnMinimize, 0, 5);
        var rotationBox = Card(8); rotationBox.Margin = Padding.Empty;
        rotationBox.RowStyles.Add(new RowStyle(SizeType.Absolute, 33)); rotationBox.RowStyles.Add(new RowStyle(SizeType.Absolute, 35));
        rotationBox.RowStyles.Add(new RowStyle(SizeType.Absolute, 8)); rotationBox.RowStyles.Add(new RowStyle(SizeType.Absolute, 39));
        rotationBox.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        foreach (int h in new[] { 38, 36, 42 }) rotationBox.RowStyles.Add(new RowStyle(SizeType.Absolute, h));
        right.Controls.Add(rotationBox, 0, 1);
        var rotationHeader = Layout(2, 1); rotationHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); rotationHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 150));
        rotationHeader.Controls.Add(LabelOf("Rotation queue", 17, TextColor, true), 0, 0);
        StyleLabel(rotationClock, TextColor); rotationClock.Font = new Font("Segoe UI", 18, FontStyle.Bold); rotationClock.TextAlign = ContentAlignment.MiddleRight; rotationHeader.Controls.Add(rotationClock, 1, 0); rotationBox.Controls.Add(rotationHeader, 0, 0);
        StyleLabel(rotationStatus, MutedColor); rotationStatus.AutoEllipsis = true; rotationStatus.Font = new Font("Segoe UI", 9); rotationBox.Controls.Add(rotationStatus, 0, 1);
        progressTrack.Dock = DockStyle.Fill; progressTrack.Margin = new Padding(0, 0, 0, 2); progressTrack.BackColor = InputColor;
        progressTrack.Paint += delegate(object sender, PaintEventArgs e) { using (var brush = new SolidBrush(AccentColor)) e.Graphics.FillRectangle(brush, 0, 0, (int)(progressTrack.ClientSize.Width * progressFraction), progressTrack.ClientSize.Height); };
        progressTrack.Resize += delegate { progressTrack.Invalidate(); }; rotationBox.Controls.Add(progressTrack, 0, 2);
        var queueActions = Layout(3, 1); for (int col = 0; col < 3; col++) queueActions.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f / 3)); SetupButton(removeGame, "Remove selected", delegate { if (rotation == null && queue.SelectedIndex >= 0) queue.Items.RemoveAt(queue.SelectedIndex); SaveState(); UpdateRotationUI(); });
        SetupButton(clearQueue, "Clear queue", delegate { if (rotation == null) queue.Items.Clear(); SaveState(); UpdateRotationUI(); });
        queueActions.Controls.Add(removeGame, 0, 0); queueActions.Controls.Add(clearQueue, 1, 0); SetupButton(durationButton, "Set duration", delegate { SetDuration(); }); queueActions.Controls.Add(durationButton, 2, 0); rotationBox.Controls.Add(queueActions, 0, 3);
        StyleList(queue, true); queue.AccessibleName = "Rotation queue"; queue.SelectedIndexChanged += delegate { UpdateRotationUI(); }; rotationBox.Controls.Add(queue, 0, 4);
        var settings = Layout(3, 1); settings.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 128)); settings.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 80)); settings.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        settings.Controls.Add(LabelOf("Default minutes", 9, MutedColor, false), 0, 0);
        minutes.Minimum = 1; minutes.Maximum = 1440; minutes.Value = 120; minutes.Dock = DockStyle.Fill; minutes.Margin = new Padding(0, 7, 8, 0); minutes.BackColor = InputColor; minutes.ForeColor = TextColor; minutes.BorderStyle = BorderStyle.FixedSingle;
        settings.Controls.Add(minutes, 1, 0); loopQueue.Text = "Repeat queue"; loopQueue.Checked = true; loopQueue.Dock = DockStyle.Fill; loopQueue.ForeColor = MutedColor; settings.Controls.Add(loopQueue, 2, 0); rotationBox.Controls.Add(settings, 0, 5);
        rotationBox.Controls.Add(LabelOf("Drag to reorder. Set duration overrides the default.", 9, MutedColor, false), 0, 6);
        var rotationActions = Pair(); SetupButton(beginRotation, "Start rotation", delegate { StartRotation(); Navigate("Overview"); }, true); SetupButton(nextGame, "Next game now", delegate { SwitchGame(); });
        rotationActions.Controls.Add(beginRotation, 0, 0); rotationActions.Controls.Add(nextGame, 1, 0); rotationBox.Controls.Add(rotationActions, 0, 7);
        StyleLabel(catalogStatus, MutedColor); catalogStatus.Font = new Font("Segoe UI", 9); catalogStatus.AutoEllipsis = true; catalogStatus.Text = "Built-in BO6 rule (offline). Refresh for the full live catalogue."; shell.Controls.Add(catalogStatus, 0, 2);
        var tip = new ToolTip(); tip.SetToolTip(search, "Search game title, alias, application ID or executable path"); tip.SetToolTip(refresh, "Download the live game catalogue"); tip.SetToolTip(progressTrack, "Elapsed fraction of the current rotation interval");
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application; tray.Icon = Icon; tray.Text = "Activity"; tray.Visible = false;
        var menu = new ContextMenuStrip(); menu.Items.Add("Open launcher", null, delegate { RestoreLauncher(); }); menu.Items.Add("Next game", null, delegate { if (rotation != null && suspendedRule == null) SwitchGame(); }); menu.Items.Add("Stop activity / rotation", null, delegate { StopAll(); }); menu.Items.Add("Exit", null, delegate { Close(); }); tray.ContextMenuStrip = menu; tray.DoubleClick += delegate { RestoreLauncher(); };
        Resize += delegate { SendWindowState(); if (WindowState == FormWindowState.Minimized && trayOnMinimize.Checked) { tray.Visible = true; Hide(); } };
        FormClosing += OnClosing;
        search.TextChanged += delegate { Filter(); }; list.SelectedIndexChanged += delegate { SelectionChanged(); };
        timer.Interval = 1000; timer.Tick += delegate { Tick(); TrackRun(); RefreshChartsIfDue(); if(web==null)RefreshOverview(); else SendWebState(true); }; if(!LocalStore.TestMode)timer.Start();
        PrepareModernPages(body, library, right, current, rotationBox); InitializeExtras(); Filter(); UpdateSession(); UpdateRotationUI(); RefreshOverview();
        Shown += delegate { if (LocalStore.TestMode) { if(Environment.GetEnvironmentVariable("GAL_WEB_SMOKE")=="1")OpenWebHost(); return; } OpenWebHost(); if (File.Exists(Cache)) LoadCache(); else RefreshCatalogue(); };
    }
    private new static TableLayoutPanel Layout(int columns, int rows) { return new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = columns, RowCount = rows, Margin = Padding.Empty, Padding = Padding.Empty }; }
    private static TableLayoutPanel Card(int rows) { var c = new RoundedTable { Dock=DockStyle.Fill, ColumnCount=1, RowCount=rows, Margin=Padding.Empty }; c.BackColor = SurfaceColor; c.Padding = new Padding(14, 10, 14, 10); c.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); return c; }
    private static TableLayoutPanel Pair() { var t = Layout(2, 1); t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); return t; }
    private static Label LabelOf(string value, float size, Color color, bool bold) { var label = new Label { Text = value, Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular) }; StyleLabel(label, color); label.AutoEllipsis = true; return label; }
    private static void StyleLabel(Label label, Color color) { label.Dock = DockStyle.Fill; label.ForeColor = color; label.TextAlign = ContentAlignment.MiddleLeft; label.Margin = Padding.Empty; }
    private static void SetupButton(Button b, string text, EventHandler handler, bool primary = false)
    {
        b.Text = text; b.Dock = DockStyle.Fill; b.Margin = new Padding(2, 3, 2, 3); b.FlatStyle = FlatStyle.Flat;
        b.FlatAppearance.BorderSize = 0; b.BackColor = primary ? AccentColor : InputColor; b.ForeColor = primary ? Color.White : TextColor;
        b.FlatAppearance.MouseOverBackColor = primary ? Color.FromArgb(108, 120, 255) : Color.FromArgb(49, 57, 76);
        b.Cursor = Cursors.Hand; b.UseVisualStyleBackColor = false; var modern=b as ModernButton; if(modern!=null)modern.Primary=primary; b.Click += handler;
    }
    private void StyleList(ListBox target, bool numbered)
    {
        target.Dock = DockStyle.Fill; target.IntegralHeight = false; target.BackColor = SurfaceColor; target.ForeColor = TextColor;
        target.BorderStyle = BorderStyle.None; target.DrawMode = DrawMode.OwnerDrawFixed; target.ItemHeight = Math.Max(numbered ? 54 : 62, target.Font.Height * 3);
        target.DrawItem += delegate(object sender, DrawItemEventArgs e) {
            if (e.Index < 0 || e.Index >= target.Items.Count) return;
            var rule = target.Items[e.Index] as GameRule; if (rule == null) return;
            if(target==list&&libraryGrid){DrawLibraryTile(e,rule);return;}
            bool selected = (e.State & DrawItemState.Selected) != 0;
            Color bg = selected ? InputColor : SurfaceColor;
            using (var brush = new SolidBrush(bg)) e.Graphics.FillRectangle(brush, e.Bounds);
            if (selected) using (var brush = new SolidBrush(AccentColor)) e.Graphics.FillRectangle(brush, e.Bounds.X, e.Bounds.Y, 3, e.Bounds.Height);
            string name = (numbered ? (e.Index + 1).ToString("00") + "   " : "") + rule.Name;
            DrawGameIcon(e.Graphics,rule,new Rectangle(e.Bounds.X+10,e.Bounds.Y+7,40,40));
            var bounds = new Rectangle(e.Bounds.X + 60, e.Bounds.Y + 3, Math.Max(0, e.Bounds.Width - 68), e.Bounds.Height - 6);
            var flags = TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix | TextFormatFlags.VerticalCenter;
            if (numbered) TextRenderer.DrawText(e.Graphics, name + "  /  " + (rule.Minutes > 0 ? rule.Minutes + " min" : minutes.Value + " min"), target.Font, bounds, TextColor, flags);
            else {
                var title = new Rectangle(bounds.X, bounds.Y, bounds.Width, bounds.Height / 2);
                var subtitle = new Rectangle(bounds.X, title.Bottom, bounds.Width, bounds.Height - title.Height);
                TextRenderer.DrawText(e.Graphics, (state.Favorites.Contains(rule.Id) ? "★  " : "") + name, target.Font, title, TextColor, flags);
                TextRenderer.DrawText(e.Graphics, rule.Path + "  /  " + Compatibility(rule), target.Font, subtitle, MutedColor, flags);
            }
            if ((e.State & DrawItemState.Focus) != 0) e.DrawFocusRectangle();
        };
    }
    private void RestoreLauncher() { Show(); WindowState = FormWindowState.Normal; if(miniPlayer)MiniMode(false); Activate(); tray.Visible = false; }
    private async void LoadCache()
    {
        if (!File.Exists(Cache) || loading) return;
        loading = true; refresh.Enabled = false;
        try { var rules = await Task.Run(() => { if (new FileInfo(Cache).Length > Catalogue.MaxBytes) throw new IOException("Cache too large."); string json=File.ReadAllText(Cache); return Tuple.Create(Catalogue.Parse(json),Catalogue.Parse(json,true)); }); if (closing) return; all = rules.Item1; monitorRules=rules.Item2; catalogStatus.Text = "Cached catalogue: " + File.GetLastWriteTime(Cache).ToString("yyyy-MM-dd HH:mm") + " (refresh to update)"; Filter(); }
        catch (Exception ex) { if (!closing) catalogStatus.Text = "Cache unavailable; built-in BO6 only: " + ex.Message; }
        finally { loading = false; if (!closing) refresh.Enabled = true; }
    }
    private async void RefreshCatalogue()
    {
        if (loading) return; loading = true; refresh.Enabled = false; catalogStatus.Text = "Downloading current Discord catalogue...";
        try {
            var result = await Task.Run(() => {
                string json = Catalogue.Download(); var rules = Catalogue.Parse(json); string warning = "";
                try { Directory.CreateDirectory(CacheDir); string tmp = Cache + "." + Guid.NewGuid().ToString("N") + ".tmp"; try { File.WriteAllText(tmp, json, new UTF8Encoding(false)); if (File.Exists(Cache)) File.Replace(tmp, Cache, null); else File.Move(tmp, Cache); } finally { if (File.Exists(tmp)) File.Delete(tmp); } } catch (Exception ex) { warning = " | Cache write failed: " + ex.Message; }
                return Tuple.Create(rules, warning, Catalogue.Parse(json,true));
            });
            if (closing) return; all = result.Item1; monitorRules=result.Item3; catalogStatus.Text = "Live catalogue refreshed " + DateTime.Now.ToString("HH:mm:ss") + result.Item2; Filter();
        } catch (Exception ex) { if (!closing) catalogStatus.Text = "Refresh failed; keeping previous rules: " + ex.Message; }
        finally { loading = false; if (!closing) refresh.Enabled = true; }
    }
    private void Filter()
    {
        var old = list.SelectedItem as GameRule; string q = search.Text.Trim();
        var matches = all.Where(r => (!favoritesOnly || state.Favorites.Contains(r.Id)) && (q.Length == 0 || (r.Name + " " + r.Aliases + " " + r.Path + " " + r.Id).IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0)).ToList();
        list.BeginUpdate(); try { list.Items.Clear(); list.Items.AddRange(matches.Cast<object>().ToArray()); if (matches.Count > 0) { int idx = old == null ? -1 : matches.FindIndex(r => r.Id == old.Id && r.Path == old.Path); list.SelectedIndex = idx >= 0 ? idx : 0; } } finally { list.EndUpdate(); }
        count.Text = matches.Select(r=>r.Id).Distinct().Count().ToString("N0") + " games · " + matches.Count.ToString("N0") + " matching rules"; SelectionChanged();
    }
    private void SelectionChanged()
    {
        var rule = list.SelectedItem as GameRule;
        if (rule == null) details.Text = "Select a game rule.";
        else { int collisions = all.Count(r => r.Id != rule.Id && String.Equals(r.Path, rule.Path, StringComparison.OrdinalIgnoreCase)); details.Text = rule.Name + " | ID: " + rule.Id + "\n" + rule.Path + (collisions > 0 ? "  | Shared path: recognition may be ambiguous" : ""); }
        start.Enabled = session == null && rotation == null && suspendedRule == null && rule != null; UpdateRotationUI(); UpdateSelectedArtwork(rule);
    }
    private void StartSelected()
    {
        if (session != null || rotation != null || suspendedRule != null) return; var rule = list.SelectedItem as GameRule; if (rule == null) return;
        try { recoveryAttempts=0; session = Launch(rule); UpdateSession(); UpdateRotationUI(); }
        catch (Exception ex) { MessageBox.Show(this, ex.Message, "Start failed", MessageBoxButtons.OK, MessageBoxIcon.Error); }
    }
    private bool StopSession()
    {
        if (session == null) { cleanupBlocked=false; return true; }
        try { var old = session; old.Dispose(); session = null; cleanupBlocked=false; RecordEnd(old, endReason); endReason = "Stopped"; return true; }
        catch (Exception ex) { cleanupBlocked=true; activity.Text = "Cleanup failed: " + ex.Message; LocalStore.Log("stop-error",ex.Message); if(!closing) MessageBox.Show(this, ex.Message, "Stop or cleanup failed", MessageBoxButtons.OK, MessageBoxIcon.Error); return false; }
    }
    private void AddGame()
    {
        var rule = list.SelectedItem as GameRule;
        if (rotation != null || rule == null) return;
        if (queue.Items.Cast<GameRule>().Any(g => g.Id == rule.Id)) {
            rotationNote = "That game is already queued (one rule per game).";
        } else { queue.Items.Add(rule.Copy()); rotationNote = "Queued: " + rule.Name; SaveState(); }
        UpdateRotationUI();
    }
    private void StartRotation(bool propagateFailure=false, bool planOnly=false, string firstId=null)
    {
        if (session != null || rotation != null || suspendedRule != null || cleanupBlocked || queue.Items.Count < 2) { if(propagateFailure)throw new InvalidOperationException("Stop current activity and add at least two games before starting rotation.");return; }
        var originals = state.RandomDurations ? queue.Items.Cast<GameRule>().Select(g=>g.Minutes).ToArray() : null;
        try {
            queueFinished=false;
            ClearSessionTimer();
            resumeAfter=null;
            if(state.RandomDurations) RandomizeDurations(0,null,state.RandomMin,state.RandomMax);
            rotation = new RotationPlan(queue.Items.Cast<GameRule>(), TimeSpan.FromMinutes((double)minutes.Value), loopQueue.Checked);
            if(firstId!=null)rotation.SelectQueuedTitle(firstId);
            if(LocalStore.TestMode && planOnly){rotation.MarkStarted(DateTime.UtcNow);undoQueue.Clear();redoQueue.Clear();return;} // isolated smoke test: exercise real plan construction without launching a worker
            recoveryAttempts=0; session = Launch(rotation.Current);
            rotation.MarkStarted(DateTime.UtcNow);
            undoQueue.Clear();redoQueue.Clear(); // Obsolete edits may refer to different games or duration settings.
        } catch (Exception ex) {
            rotation = null;
            if (originals!=null) for(int i=0;i<originals.Length;i++) ((GameRule)queue.Items[i]).Minutes=originals[i];
            rotationNote = "Rotation start failed: " + ex.Message;
            if(propagateFailure)throw;
        }
        UpdateSession(); UpdateRotationUI();
    }
    // Applies to this session only. The Windows timer ticks even while the WebView is hidden.
    private string stopPolicy="off";
    private DateTime? stopAtUtc;
    private bool endedByTimer;
    private void ClearSessionTimer(){
        stopAtUtc=null;
        stopPolicy="off";
        endedByTimer=false;
    }
    private void SetSessionTimer(string mode,int length){
        if(mode=="off"){ClearSessionTimer();return;}
        if(session==null && suspendedRule==null)throw new InvalidOperationException("Start a session first.");
        if(mode=="after"){
            if(length<1 || length>1440)throw new ArgumentException("Use a timer between 1 and 1440 minutes.");
            stopAtUtc=DateTime.UtcNow.AddMinutes(length);
        }else if((mode=="game"||mode=="cycle") && rotation!=null){
            stopAtUtc=null;
        }else throw new ArgumentException("This timer needs an active rotation.");
        endedByTimer=false;
        stopPolicy=mode;
    }
    private bool EndIfTimedOut(DateTime now,bool switchingTitle=false){
        bool endAtBoundary=switchingTitle&&rotation!=null&&
            (stopPolicy=="game" || (stopPolicy=="cycle"&&ActiveQueueIndex()==queue.Items.Count-1));
        if(!endAtBoundary&&(!stopAtUtc.HasValue||now<stopAtUtc.Value))return false;
        if(session!=null)endReason="Session timer";
        StopAll();
        endedByTimer=true;
        queueRevision++;
        SaveState(false);
        return true;
    }
    private void SwitchGame(string destination=null)
    {
        if (rotation == null || switching || suspendedRule != null) return;
        switching = true;
        try { SwitchGameCore(destination); }
        finally { switching = false; }
    }
    private void SwitchGameCore(string destination)
    {
        if(EndIfTimedOut(DateTime.UtcNow,true))return;
        queueRevision++;
        if (session == null || !session.Running) { CancelRotation("Rotation stopped: worker exited unexpectedly."); UpdateSession(); UpdateRotationUI(); return; }
        endReason = "Rotation switch"; if (!StopSession()) { CancelRotation("Rotation stopped: previous worker cleanup failed. Use Stop to retry."); UpdateRotationUI(); return; }
        if(destination!=null)rotation.SelectQueuedTitle(destination);
        else if (!rotation.Advance()) { queueFinished=true; CancelRotation("Rotation completed; all workers stopped."); UpdateSession(); UpdateRotationUI(); return; }
        try {
            if(destination==null && ActiveQueueIndex()==0 && state.RandomDurations && state.RerollDurations){undoQueue.Clear();redoQueue.Clear();RandomizeDurations(0,null,state.RandomMin,state.RandomMax); rotation.Edit(queue.Items.Cast<GameRule>(),TimeSpan.FromMinutes((double)minutes.Value),loopQueue.Checked);}
            recoveryAttempts=0; session = Launch(rotation.Current);
            rotation.MarkStarted(DateTime.UtcNow);
        } catch (Exception ex) { CancelRotation("Rotation stopped: next worker failed: " + ex.Message); }
        UpdateSession(); UpdateRotationUI();
    }
    private void CancelRotation(string note) {
        rotation = null; rotationNote = note; ClearSessionTimer();
        if (!closing && !queueFinished && !note.StartsWith("Rotation off"))
            PostWeb(new { type="error", message=note });
    }
    private void StopAll()
    {
        queueFinished=false; manualPaused=false; resumeAfter=null; suspendedRule = null; CancelRotation("Rotation off. Stopped by user.");
        if (StopSession()) UpdateSession(); else stop.Enabled=true;
        UpdateRotationUI();
    }
    private void Tick()
    {
        if (switching || closing || cleanupBlocked) return;
        if (EndIfTimedOut(DateTime.UtcNow))return;
        MonitorEnvironment();
        if (suspendedRule != null) { UpdateRotationUI(); return; }
        if (session != null && !session.Running) { RecoverWorker(); if(cleanupBlocked)return; }
        if (rotation != null && session != null && session.Running && rotation.IsDue(DateTime.UtcNow)) { SwitchGame(); return; }
        UpdateSession(); UpdateRotationUI();
    }
    private void UpdateRotationUI()
    {
        bool on = rotation != null; durationButton.Enabled = !on && queue.SelectedIndex >= 0;
        addGame.Enabled = !on && list.SelectedItem != null;
        removeGame.Enabled = !on && queue.SelectedIndex >= 0;
        clearQueue.Enabled = !on && queue.Items.Count > 0;
        minutes.Enabled = loopQueue.Enabled = !on;
        beginRotation.Enabled = !on && session == null && suspendedRule == null && queue.Items.Count >= 2;
        nextGame.Enabled = on && suspendedRule == null && rotation.Next != null;
        if (suspendedRule != null) { rotationClock.Text = FormatTime(suspendedRemaining); rotationStatus.Text = "Paused by environment monitor"; return; }
        if (!on) { rotationClock.Text = "--:--:--"; rotationClock.ForeColor = MutedColor; rotationStatus.Text = rotationNote + " | " + queue.Items.Count + " queued"; progressFraction = 0; progressTrack.Invalidate(); return; }
        var remaining = rotation.DueUtc - DateTime.UtcNow;
        if (remaining < TimeSpan.Zero) remaining = TimeSpan.Zero;
        string clock = ((int)remaining.TotalHours).ToString("00") + ":" + remaining.Minutes.ToString("00") + ":" + remaining.Seconds.ToString("00");
        rotationClock.Text = clock; rotationClock.ForeColor = GreenColor;
        rotationStatus.Text = rotation.Next == null ? "Final game / rotation ends at zero" : "NEXT: " + rotation.Next.Name;
        progressFraction = Math.Max(0, Math.Min(1, 1 - remaining.TotalMinutes / rotation.Duration.TotalMinutes)); progressTrack.Invalidate();
    }
    private void WorkerWindow(int cmd)
    {
        if (session == null || !session.Running) return;
        try { session.Process.Refresh(); IntPtr hwnd = session.Process.MainWindowHandle; if (hwnd == IntPtr.Zero) throw new IOException("Worker window is not ready."); ShowWindowAsync(hwnd, cmd); }
        catch (Exception ex) { MessageBox.Show(this, ex.Message, "Window control", MessageBoxButtons.OK, MessageBoxIcon.Information); }
    }
    private void UpdateSession()
    {
        if (cleanupBlocked) { stop.Enabled=true; return; }
        if (session != null && !session.Running) {
            try { var old = session; old.Dispose(); session = null; RecordEnd(old, "Unexpected exit"); } catch (Exception ex) { cleanupBlocked=true; activity.Text = "Cleanup pending: " + ex.Message; stop.Enabled = true; return; }
        }
        bool active = session != null && session.Running;
        stop.Enabled = session != null || suspendedRule != null; minimizeWorker.Enabled = restoreWorker.Enabled = active; start.Enabled = session == null && rotation == null && suspendedRule == null && list.SelectedItem != null;
        if (suspendedRule != null) { activityState.Text = "WORKER PAUSED"; activityTitle.Text = suspendedRule.Name; return; }
        if (!active) { activityState.Text = "CURRENT ACTIVITY  /  IDLE"; activityState.ForeColor = MutedColor; activityTitle.Text = "No active game"; activity.Text = "Select a game or start a rotation."; metrics.Text = "Check recognition in Discord; worker status only."; return; }
        try {
            var p = session.Process; p.Refresh(); var elapsed = DateTime.UtcNow - session.Started.ToUniversalTime();
            activityState.Text = rotation == null ? "CURRENT ACTIVITY  /  WORKER RUNNING" : "CURRENT ACTIVITY  /  ROTATING"; activityState.ForeColor = GreenColor;
            activityTitle.Text = session.Rule.Name; activity.Text = "PID " + p.Id + "  |  Elapsed " + ((int)elapsed.TotalHours).ToString("00") + ":" + elapsed.Minutes.ToString("00") + ":" + elapsed.Seconds.ToString("00");
            metrics.Text = String.Format("Private {0:F1} MiB  |  RAM {1:F1} MiB  |  CPU {2:F2}s", p.PrivateMemorySize64 / 1048576.0, p.WorkingSet64 / 1048576.0, p.TotalProcessorTime.TotalSeconds);
        } catch (Exception ex) { metrics.Text = "Metrics unavailable: " + ex.Message; }
    }
    // Run the same start/switch/stop paths as the desktop, isolated from the real catalogue.
    internal void TestRotationLifecycle(List<string> report)
    {
        if (!LocalStore.TestMode || web!=null) throw new InvalidOperationException("Requires the isolated native test host.");
        ReplaceQueue(new[] {
            new GameRule { Id="101", Name="Neutral one", Path="gal-neutral-first.exe", Minutes=10 },
            new GameRule { Id="102", Name="Neutral two", Path="gal-neutral-second.exe", Minutes=20 }
        });
        loopQueue.Checked=false;
        state.RandomDurations=false;
        nextMonitorUtc=DateTime.UtcNow.AddMinutes(10);
        monitorKnown=true;
        discordPresent=true;
        realGame="";
        try {
            StartRotation(true);
            if (rotation==null || session==null || !session.Running || session.Rule.Id!="101")
                throw new Exception("The first rotation worker did not start.");
            var first=session;
            var deadline=rotation.DueUtc;
            var oldDuration=rotation.Duration;
            ReplaceQueue(QueuePlanner.Fit(queue.Items.Cast<GameRule>().ToArray(),ActiveQueueIndex()+1,35,(int)minutes.Value));
            ApplyQueueEdit(oldDuration);
            if (session!=first || !first.Running || rotation.DueUtc!=deadline || rotation.Next.Minutes!=35)
                throw new Exception("A live budget edit interrupted the active worker or changed its deadline.");
            report.Add("PASS live rotation start, worker continuity and unchanged deadline during budget edit");

            PauseManual();
            if (!manualPaused || session!=null || suspendedRule?.Id!="101" || Directory.Exists(first.Root))
                throw new Exception("Pause did not clean up the first worker.");
            var remaining=suspendedRemaining;
            MonitorEnvironment();
            if (!manualPaused || session!=null || suspendedRemaining!=remaining)
                throw new Exception("Monitoring resumed a manually paused worker.");
            PauseManual();
            MonitorEnvironment();
            if (!resumeAfter.HasValue || session!=null) throw new Exception("Resume skipped the grace period.");
            resumeAfter=DateTime.UtcNow.AddSeconds(-1);
            MonitorEnvironment();
            if (session==null || !session.Running || session.Rule.Id!="101" || suspendedRule!=null ||
                Math.Abs((rotation.DueUtc-DateTime.UtcNow-remaining).TotalSeconds)>5)
                throw new Exception("Resume lost the current worker or remaining time.");
            report.Add("PASS manual pause, grace period and resume with preserved rotation time");

            var resumed=session;
            SwitchGame();
            if (session==null || !session.Running || session.Rule.Id!="102" || Directory.Exists(resumed.Root)
                || rotation.Duration!=TimeSpan.FromMinutes(35))
                throw new Exception("Rotation did not launch the updated next segment cleanly.");
            var last=session;
            SwitchGame();
            if (!queueFinished || session!=null || rotation!=null || Directory.Exists(last.Root) ||
                state.History.Any(h=>!h.EndedUtc.HasValue))
                throw new Exception("The non-repeating rotation left a worker or unclosed record.");
            report.Add("PASS rotation advance, final worker cleanup and history closure");
            StartRotation(true,firstId:"102");
            if(session?.Rule.Id!="102")throw new Exception("Unable to start at the selected entry.");
            var jumpedFrom=session;
            SwitchGame("101");
            if(session?.Rule.Id!="101" || Directory.Exists(jumpedFrom.Root) || queue.Items.Cast<GameRule>().First().Id!="101")
                throw new Exception("Jump changed queue order or left a worker running.");
            SetSessionTimer("game",0);
            var timed=session;
            SwitchGame();
            if(!endedByTimer || rotation!=null || session!=null || Directory.Exists(timed.Root))
                throw new Exception("End of game timer did not cleanly stop playback.");
            loopQueue.Checked=true;
            StartRotation(true,firstId:"102");
            SetSessionTimer("cycle",0);
            SwitchGame();
            if(!endedByTimer || session!=null || !loopQueue.Checked)throw new Exception("Cycle timer overrode repeat preferences.");
            StartRotation(true);
            SetSessionTimer("after",15);
            var cutoff=stopAtUtc.Value;
            if(EndIfTimedOut(cutoff.AddSeconds(-1)))throw new Exception("Deadline fired early.");
            PauseManual();
            if(!EndIfTimedOut(cutoff) || suspendedRule!=null || manualPaused || session!=null || !endedByTimer)
                throw new Exception("Wall clock timer did not cancel a paused session.");
            report.Add("PASS selected start, jump cleanup, single-game and cycle timers, timed stop while paused");
        } finally { StopAll(); }
    }
    private void OnClosing(object sender, FormClosingEventArgs e) { if (switching) { e.Cancel = true; return; } suspendedRule=null; CancelRotation("Rotation off."); closing = true; SaveState(); if (!StopSession() && e.CloseReason != CloseReason.WindowsShutDown) { closing = false; e.Cancel = true; return; } if(checkpointWritten){try{File.Delete(CheckpointPath);}catch(Exception ex){LocalStore.Log("checkpoint-cleanup",ex.Message);}} if(!resourceBusy)resourceReader.Close(); ShutdownExtras(); DisposeModern(); if(web!=null)web.Dispose(); timer.Stop(); timer.Dispose(); tray.Visible = false; tray.Dispose(); }
}
internal static class Program
{
    [STAThread] private static int Main(string[] args)
    {
        if (args.Length > 0 && args[0] == "--web-smoke") {
            string isolated=Path.Combine(Path.GetTempPath(),"GAL-web-smoke-"+Guid.NewGuid().ToString("N"));
            Environment.SetEnvironmentVariable("GAL_SELFTEST_ROOT",isolated); Environment.SetEnvironmentVariable("GAL_WEB_SMOKE","1");
            Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
            try { return MainWindow.RunWebSmoke(args.Length > 1 ? args[1] : "web-smoke.txt"); } finally { try { if(Directory.Exists(isolated))Directory.Delete(isolated,true); } catch {} }
        }
        if (args.Length > 0 && args[0] == "--self-test") {
            string isolated=Path.Combine(Path.GetTempPath(),"GAL-selftest-"+Guid.NewGuid().ToString("N"));
            Environment.SetEnvironmentVariable("GAL_SELFTEST_ROOT",isolated); Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
            try { return SelfTest(args.Length > 1 ? args[1] : "self-test.txt"); } finally { try { if(Directory.Exists(isolated))Directory.Delete(isolated,true); } catch {} }
        }
        Environment.SetEnvironmentVariable("GAL_SELFTEST_ROOT",null);
        bool owns; using (var mutex = new System.Threading.Mutex(true, @"Local\GameActivityLab-v3", out owns)) { if (!owns) { MessageBox.Show("Activity is already running."); return 0; } Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); LocalStore.CleanStale(); Application.Run(new MainWindow()); return 0; }
    }
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hwnd);
    private static void Check(bool ok, string label, List<string> report) { if (!ok) throw new Exception("FAIL: " + label); report.Add("PASS: " + label); }
    private static int SelfTest(string output)
    {
        List<string> report = new List<string>(); int code = 0;
        try {
            Check(Catalogue.SafePath("sp24/sp24-cod.exe") == @"sp24\sp24-cod.exe", "path normalization", report);
            Check(new[] { "../x.exe", "C:/x.exe", "x:stream.exe", "CON.exe", "COM1.exe", "a//b.exe", "x.dll" }.All(p => Catalogue.SafePath(p) == null), "unsafe path rejection", report);
            var fixture = "[{\"id\":\"123\",\"name\":\"Neutral test\",\"aliases\":[\"Alias\"],\"executables\":[{\"os\":\"win32\",\"name\":\"gal-neutral.exe\",\"is_launcher\":false},{\"os\":\"win32\",\"name\":\"bad.exe\",\"is_launcher\":true},{\"os\":\"win32\",\"name\":\"args.exe\",\"is_launcher\":false,\"arguments\":\"--game\"}]}]";
            var rules = Catalogue.Parse(fixture); Check(rules.Count == 1 && rules[0].Path == "gal-neutral.exe" && rules[0].Aliases == "Alias", "catalogue filtering", report);
            var second = new GameRule { Id = "456", Name = "Neutral test 2", Path = "gal-neutral-2.exe" };
            DateTime now = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            var plan = new RotationPlan(new[] { rules[0], second }, TimeSpan.FromHours(2), true);
            plan.MarkStarted(now);
            Check(plan.Current == rules[0] && plan.Next == second && !plan.IsDue(now.AddMinutes(119)) && plan.IsDue(now.AddHours(2)), "two-hour rotation deadline", report);
            Check(plan.Advance() && plan.Current == second && plan.Next == rules[0], "rotation advances in order", report);
            plan.MarkStarted(now.AddHours(2));
            Check(!plan.IsDue(now.AddHours(3)) && plan.IsDue(now.AddHours(4)) && plan.Advance() && plan.Current == rules[0], "rotation resets deadline and repeats", report);
            var once = new RotationPlan(new[] { rules[0], second }, TimeSpan.FromMinutes(1), false);
            Check(once.Advance() && once.Next == null && !once.Advance(), "non-repeating queue finishes", report);
            bool rejected = false;
            try { new RotationPlan(new[] { rules[0], rules[0] }, TimeSpan.FromHours(2), true); } catch (ArgumentException) { rejected = true; }
            Check(rejected, "duplicate game IDs rejected", report); ExtrasTests.Run(report); UpgradeTests.Run(report); SqliteState.Test(report); ProfileManager.Test(report); NotesStore.Test(report);
            var pref=new Preferences{RandomMin=30,RandomMax=60,RandomDurations=true,RerollDurations=true,ResourceSeconds=5};pref.Queue.Add(new GameRule{Id="7",Name="Lock fixture",Path="neutral.exe",Minutes=45,DurationLocked=true});var restored=LocalStore.Decode(LocalStore.Encode(pref));Check(restored.Queue[0].DurationLocked&&restored.Queue[0].Minutes==45&&restored.RandomMin==30&&restored.RandomMax==60&&restored.RandomDurations&&restored.RerollDurations&&restored.ResourceSeconds==5,"random duration settings and lock persistence",report);
            var durations=new[]{new GameRule{Id="1",Minutes=11},new GameRule{Id="2",Minutes=22},new GameRule{Id="3",Minutes=33,DurationLocked=true},new GameRule{Id="4",Minutes=44},new GameRule{Id="5",Minutes=55}};
            DurationAllocator.Assign(durations,2,g=>g.Id!="5",60,60,new Random(7));Check(durations[0].Minutes==11&&durations[1].Minutes==22&&durations[2].Minutes==33&&durations[3].Minutes==60&&durations[4].Minutes==55,"random durations preserve past/current, locked and unselected rows",report);
            DurationAllocator.Assign(durations,0,null,15,25,new Random(8));Check(durations.Where(g=>!g.DurationLocked).All(g=>g.Minutes>=15&&g.Minutes<=25)&&durations[2].Minutes==33,"random duration bounds",report);
            bool badRange=false;try{DurationAllocator.Assign(durations,0,null,40,20,new Random(9));}catch(ArgumentException){badRange=true;}Check(badRange,"random duration invalid range rejection",report);
            using(var own=Process.GetCurrentProcess()){var reader=new ResourceReader();reader.Read(own.Id,0,new int[0]);System.Threading.Thread.Sleep(150);var measured=reader.Read(own.Id,0,new int[0]);Check(measured.ramTotal.HasValue&&measured.ramTotal.Value>0&&measured.ram.HasValue&&measured.ram.Value>=0&&measured.ram.Value<=100,"Windows physical memory telemetry",report);Check(measured.hostMemory.HasValue&&measured.hostMemory.Value>0,"native private memory measurement",report);}
            string root;
            using (var s = WorkerSession.Start(rules[0])) {
                root = s.Root; Check(s.Running && File.Exists(s.Image), "worker launched", report);
                var watch = Stopwatch.StartNew(); IntPtr hwnd = IntPtr.Zero;
                while (watch.ElapsedMilliseconds < 8000 && s.Running) { s.Process.Refresh(); hwnd = s.Process.MainWindowHandle; if (hwnd != IntPtr.Zero) break; System.Threading.Thread.Sleep(100); }
                Check(hwnd != IntPtr.Zero, "worker main window exists", report);
                for(int wait=0;wait<20&&!IsIconic(hwnd);wait++)System.Threading.Thread.Sleep(100);
                Check(IsIconic(hwnd), "worker starts minimized", report);
            }
            Check(!Directory.Exists(root), "owned worker and staging directory cleanup", report);
            string root2;
            using (var s2 = WorkerSession.Start(second)) {
                root2 = s2.Root;
                Check(s2.Running && !Directory.Exists(root), "next worker launches after previous cleanup", report);
            }
            Check(!Directory.Exists(root2), "next worker cleanup", report);
            using(var ui=new MainWindow()) { ui.Show(); Application.DoEvents(); ui.TestDesign(report); ui.TestRotationLifecycle(report); ui.Close(); }
        } catch (Exception ex) { report.Add(ex.ToString()); code = 1; }
        report.Add("Discord recognition and real resource usage are not verified by this self-test.");
        File.WriteAllLines(output, report.ToArray()); return code;
    }
}
