# Activity updates on Windows

## Check for a release

Open **Settings → Software updates**, select **Stable** and click **Check for updates**. Activity 7.0.1 defaults to Stable on a fresh profile. If you previously chose Beta, switch to Stable to get 7.0.0. Activity remembers your choice. The HTML sample runs offline and cannot check or install updates.

- A check requires Git for Windows and access to the private repository through Git Credential Manager. An authentication or network failure appears in Settings. No tokens are stored by Activity.
- A check runs without building, stopping playback or changing the active installation. It uses a temporary Git checkout. A portable copy can check directly. If there's a separate managed installation, launch **Activity (Local Updates)** to update it.
- When an update is available, choose **Review update**. The updater fetches the manifest again and checks the offered commit. Review the version and full commit before authorizing a build. You can cancel.
- Older managed 6.x versions open the separate updater immediately. Select **Stable** in Settings before checking. An older portable download may require the new Windows package for its first update.

## Build and activate

The updater builds the selected revision from source on Windows x64. It needs Node.js 24 with npm, .NET 10 SDK x64, the .NET Framework 4.x compiler, Edge WebView2 Runtime and internet access to restore dependencies. Building runs the approved source and its dependencies under your account.

Native tests, the real WebView2 smoke test and the staged SHA-256 inventory must pass. A separate confirmation is required for installation. Stop any session and exit Activity completely, including the tray icon, before activation. The updater backs up settings, notes and SQLite data. It starts the selected build and checks for a rendered Player. If startup fails, it restores the previous managed pointer where available.

A first installation from the portable build creates **Activity (Local Updates)** and retains the portable folder. Future launches should use that shortcut or `%LOCALAPPDATA%\Activity\LocalUpdates\Start Activity.cmd`. Existing user data remains under `%LOCALAPPDATA%\GameActivityLab`. The portable and managed versions share that data.

## Recovery and local builds

Exit the app and use `Rollback Activity.cmd` in the local updater folder to switch managed binaries. This leaves settings and the database as they are. The previous managed version must still exist. Keep a separate backup before upgrading.

For a reviewed clean checkout, `BOOTSTRAP_LOCAL_UPDATE.cmd` creates a managed installation. `INSTALL_PREVIEW.cmd` stages a reviewed local candidate for an existing managed installation and preserves the release sequence. Both require build and activation approvals.

## Publishing an approved version

Run Windows CI for the exact source revision and confirm approval first. The in-app feed is `updates/<channel>.json` on `main`. A GitHub tag or Releases entry alone cannot publish an in-app update.

- Use schema 1, the matching channel, boolean approval, a globally increasing integer sequence, release version and full lowercase 40-character commit SHA.
- Stable requires a commit in the history of `main`. Beta and Development require a commit in the history of `develop`. Merge the tested source there before advancing the feed in its own pull request. Keep the other channel files unchanged.
- The client verifies membership, version and sequence before offering an update. The channel selection does not authorize a downgrade.
- See [release trust](RELEASE_SECURITY.md) for optional local signature enforcement. With no configured key, trust depends on private GitHub access, repository maintainers, the pinned revision and explicit approval. Clients requiring signed releases reject unsigned manifests.

## Checks

`Build.ps1` runs the PowerShell updater against a temporary Git repository, including portable and managed installations, older versions, missing channels, failed approval, invalid ancestry and signature enforcement. WebView2 clicks the actual Settings button against the same isolated repository. No user installation is changed during these tests. GitHub credentials, activation on a particular PC, tray exit and manual rollback require that PC.
