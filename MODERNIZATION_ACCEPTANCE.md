# Windows modernization acceptance gate
- Install .NET 10 SDK x64 on supported Windows; confirm Git, Node/npm, WebView2 and legacy worker compiler.
- Run PrepareLocks.ps1 on a network-enabled clean checkout, review generated lockfiles, commit them before candidate installation. Build uses locked dependency restore when present.
- Run INSTALL_PREVIEW.cmd. Both self-test and real WebView2 smoke test must pass. Save reports and verify previous v5.3 can be restored.
- Confirm migration preserves actual history, durations, locks, queue profiles, metadata, theme and favorites. Verify SQLite file exists, JSON compatibility mirror remains, and rollback edits reconcile on the next modern launch.
- Test graphical check/update dialog, no-update, declined build, declined activation, unsupported/empty channels, failed build, readiness failure and manual rollback. Do not deliberately corrupt production settings; use isolated test fixtures.
- Enable extended hardware sensors and compare real values with trusted local readings. Unsupported/ambiguous hardware must display N/A. No privilege escalation.
- Provision signing certificate only if desired; test valid, modified and unsigned manifests with a pinned public key before requiring signatures. Never publish a private key.
- Release authorization: no modernization stable manifest until the owner confirms this candidate works. Do not replace the already-approved 5.3 manifest with untested source.

Verify the complete staged SHA-256 file inventory and ephemeral signature test in the build output. The manifest and hashes do not substitute for actual Windows tests.
