using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

internal sealed partial class MainWindow {
    private bool updateCheckPending;
    private (string Channel, string Commit)? updateOffer;

    // The renderer chooses only a channel. It cannot supply a script, release URL or revision.
    private static ProcessStartInfo UpdateCommand(string channel, bool review) {
        if (channel is not ("stable" or "beta" or "development"))
            throw new InvalidOperationException("Unknown release channel.");
        if (review && LocalStore.TestMode)
            throw new InvalidOperationException("Installation is disabled during tests.");
        string dir = AppContext.BaseDirectory;
        string script = Path.Combine(dir, review ? "UpdateWindow.ps1" : "LocalUpdate.ps1");
        if (!File.Exists(script))
            throw new FileNotFoundException("Updater missing. Extract the complete release folder and try again.");
        var command = new ProcessStartInfo {
            FileName = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
            WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = !review, RedirectStandardError = !review
        };
        foreach (var arg in new[]{"-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "RemoteSigned",
            "-File", script, "-Channel", channel, "-RunningVersion", BuildVersion})
            command.ArgumentList.Add(arg);
        command.Environment["GIT_TERMINAL_PROMPT"] = "0";
        if (!review) command.ArgumentList.Add("-CheckOnly");
        if (LocalStore.TestMode) {
            // Only the build's isolated, file-only Git repository is reachable during WebView smoke tests.
            var fixture = Environment.GetEnvironmentVariable("ACTIVITY_SMOKE_FEED");
            if (String.IsNullOrEmpty(fixture) || !Path.IsPathFullyQualified(fixture) ||
                new Uri(fixture).IsUnc || !Directory.Exists(fixture))
                throw new InvalidOperationException("Missing isolated update fixture.");
            command.Environment["LOCALAPPDATA"] = LocalStore.Root;
            command.Environment["GIT_ALLOW_PROTOCOL"] = "file";
            command.Environment["GIT_CONFIG_NOSYSTEM"] = "1";
            command.Environment["GIT_CONFIG_GLOBAL"] = "NUL";
            command.Environment["GIT_CONFIG_COUNT"] = "1";
            command.Environment["GIT_CONFIG_KEY_0"] = "url." + new Uri(fixture).AbsoluteUri + ".insteadOf";
            command.Environment["GIT_CONFIG_VALUE_0"] = "https://github.com/BLACK-CAT13/activity.git";
        }
        return command;
    }

    private void UpdateResult(string channel, string status, string message, string version = null) =>
        PostWeb(new {type="updateResult", channel, status, message, version});

    private async Task CheckUpdatesAsync(string channel) {
        if (updateCheckPending) return;
        updateCheckPending = true;
        updateOffer = null;
        try {
            using var process = Process.Start(UpdateCommand(channel, false));
            if (process == null) throw new InvalidOperationException("Could not start the update check.");
            var output = process.StandardOutput.ReadToEndAsync();
            var diagnostics = process.StandardError.BaseStream.CopyToAsync(Stream.Null);
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(90));
            try {
                await Task.WhenAll(process.WaitForExitAsync(), output, diagnostics).WaitAsync(timeout.Token);
            } catch (OperationCanceledException) {
                if (!process.HasExited) process.Kill(entireProcessTree:true);
                UpdateResult(channel, "error", "Check timed out. Verify GitHub access and your connection, then retry.");
                return;
            }
            const string marker = "ACTIVITY_CHECK ";
            var line = (await output).Split('\n').LastOrDefault(l => l.StartsWith(marker, StringComparison.Ordinal));
            if (line == null || line.Length > 2048) throw new InvalidDataException();
            using var doc = JsonDocument.Parse(line.Substring(marker.Length));
            var root = doc.RootElement;
            string status = root.GetProperty("status").GetString();
            string message = root.GetProperty("message").GetString();
            if (process.ExitCode != 0 && status != "error") throw new InvalidDataException();
            string version = null;
            if (status == "available") {
                string commit = root.GetProperty("commit").GetString();
                version = root.GetProperty("version").GetString();
                if (!Regex.IsMatch(commit, @"\A[a-f0-9]{40}\z") ||
                    !Regex.IsMatch(version, @"\A\d+\.\d+\.\d+(-(beta|dev)\.\d+)?\z"))
                    throw new InvalidDataException();
                updateOffer = (channel, commit);
            }
            UpdateResult(channel, status, message, version);
        } catch (FileNotFoundException ex) {
            UpdateResult(channel, "error", ex.Message);
        } catch (Exception ex) {
            LocalStore.Log("update-check", ex.GetType().Name);
            UpdateResult(channel, "error", "Update check failed. Check Windows PowerShell permissions and the updater files, then retry.");
        } finally { updateCheckPending = false; }
    }

    private void ReviewUpdate(string channel) {
        try {
            if (updateCheckPending || updateOffer is not {} offer || offer.Channel != channel)
                throw new InvalidOperationException("Check this channel again before installing.");
            var command = UpdateCommand(channel, true);
            command.ArgumentList.Add("-ExpectedCommit");
            command.ArgumentList.Add(offer.Commit);
            using var window = Process.Start(command);
            if (window == null) throw new IOException();
            updateOffer = null;
            UpdateResult(channel, "review", "Review the version and commit in the Activity update window. You can cancel there.");
        } catch (Exception ex) {
            LocalStore.Log("update-review", ex.GetType().Name);
            UpdateResult(channel, "error", "Could not open the updater. Verify the release files and check again.");
        }
    }
}
