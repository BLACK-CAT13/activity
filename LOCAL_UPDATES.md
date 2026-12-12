# Local updates (preview)
Draft implementation; no approved stable release. Cloud CI is optional until Actions works.

## Bootstrap on Windows
Install Git for Windows with Git Credential Manager, Node.js LTS with npm, and Edge WebView2 Runtime. The existing x64 .NET Framework compiler is required. Sign into GitHub via Git Credential Manager; no token is stored by Activity. From a deliberately reviewed clean checkout of this feature branch, run BOOTSTRAP_LOCAL_UPDATE.cmd. Review the exact commit, type BUILD to compile and run native tests, then INSTALL to activate. Stop activity and exit completely (including tray) when prompted. No administrator rights required. Existing %LOCALAPPDATA%\GameActivityLab data stays in place. The original unmanaged app is not removed.

## Normal use
Use the desktop shortcut Activity (Local Updates) or %LOCALAPPDATA%\Activity\LocalUpdates\Start Activity.cmd. Settings > Software updates > Check for updates opens the local PowerShell updater. It reads an approved stable manifest from main in the private repository, validates the sequence and exact commit, and asks before executing any build. It stages independently and requires both native tests to pass. It asks again before activation, atomically changes the active pointer, and retains previous binaries. No update is offered until a real stable manifest is published. The manifest is an owner-approved commit, not a digital signature; GitHub account and repository write access must be trusted. No arbitrary frontend-provided URL, command or path is accepted.

## Rollback
Exit Activity, then run Rollback Activity.cmd in the local updater root. It swaps the active and previous version pointers and starts the earlier build. This is manual binary rollback, not automatic crash recovery or database rollback. settings-v3.json and its backup are copied before activation; WebView2 profile and other user data remain untouched. Future schema-changing versions need migration/rollback compatibility tests.

## Release publication
Only after owner-approved review and native Windows testing, commit updates/stable.json to main with schema 1, channel stable, approved true, increasing integer sequence, semver version and exact tested SHA already in main history. Never use a moving branch as a release target. No real manifest is included. No automatic publishing. Dependencies are direct-version-pinned in existing package.json but not transitively locked; resolve npm lockfile and signing before stable distribution. Local builds execute trusted repository/dependency code under your Windows account.

## Acceptance (not yet run)
- Bootstrap authenticates and builds; both native smoke reports pass.
- Managed launcher opens existing settings; original unmanaged app remains.
- Missing manifest reports no approved update; invalid/unapproved/non-ancestor commit is rejected.
- Failed build/test or cancelled activation leaves active pointer unchanged.
- Active session is never terminated by updater; activation requires explicit exit.
- Approved test update activates a separate directory; rollback launches previous build.
- No credentials stored by updater; no admin required.
- Confirm Discord recognition independently on Windows; smoke tests do not prove it.

## Existing managed installation: explicit preview validation
Clone the reviewed feature branch to a separate directory and run INSTALL_PREVIEW.cmd. The candidate mode requires an existing managed install, preserves the current release sequence and keeps the prior binaries. It is not a stable publication. Once the candidate is validated, a separate approved stable manifest can be published to main. The original stable launcher remains in place; if launching a new executable itself throws, the active pointer is restored. Delayed crashes still require manual rollback.
