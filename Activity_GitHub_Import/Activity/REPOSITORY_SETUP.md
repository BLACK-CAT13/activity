# Activity — repository and release setup

## Phase 1: bootstrap (this package)

- Create an empty private GitHub repository `BLACK-CAT13/activity` (no starter README, license or gitignore).
- Grant the ChatGPT GitHub integration access only to this repository. Verify write and workflow permissions.
- Use the repository as the single source of truth. If the local v5.2 source has been edited since the distributed package, reconcile it before importing this seed; never overwrite local changes blindly.
- Extract into a new folder; from that folder run `git init -b main`, `git add .`, `git commit -m "Bootstrap Activity from v5.2"`, `git remote add origin https://github.com/BLACK-CAT13/activity.git`, `git push -u origin main` if importing manually. GitHub authentication takes place through Git Credential Manager or the official GitHub CLI, not in chat. Do not commit user settings, cache, tokens, logs or build output.
- CI builds the existing .NET Framework host and React bundle on a hosted Windows runner using Build.ps1. It runs native self-tests and WebView2 startup checks. If the runner cannot run WebView2, diagnose and report the failure; never silently bypass the gate. On success a downloadable CI artifact and checksum are produced. No automatic release or installation occurs. First CI run is unverified.
- Create develop after main is imported and baseline CI is reviewed. Use feature branches and review PRs before merging. Pin third-party action commit SHAs and generate/commit the npm lockfile after resolving dependencies in CI; current seed uses official major action tags and existing direct dependency pins.

## Phase 2: v5.3 architecture and features

Preserve the approved React design. Remove redundant header, add a proper icon; implement resource monitor, customizable dashboard, randomized durations and duration locks, full queue with active highlighting and scroll-follow, minimized worker launch (test recognition), and fuzzy search. No AI, hotkeys or command palette. Validate previous real-game detection and live queue editing. Do not claim Discord recognition from process state alone or automate rewards.

Plan modular .NET migration and SQLite with backups and compatibility tests; preserve legacy `%LOCALAPPDATA%\GameActivityLab` and WebView2 profile until a tested migration exists. Rename executable in the installer phase, not by changing persistence identifiers blindly.

## Phase 3: installer and updater

Integrate Velopack startup and update APIs into the native host; package the complete tested output. Stable, Beta and Development channels use separate feeds and explicitly approved publishing. Start with manual check and user-approved restart; never interrupt active rotation unexpectedly. Add package authenticity checks, migration backups and tested rollback before enabling unattended installation. Select distribution visibility with the owner before publishing binaries: private source plus public binary releases is simplest, or authenticated private distribution with user-managed credentials. Never embed a repository token in the application. Signing and release credentials must stay outside source control.

No updater, installer, release publishing or v5.3 feature code is implemented in this seed. CI cannot replace native Discord and hardware acceptance on the owner's PC. Read WINDOWS_ACCEPTANCE.md for the existing tests.
