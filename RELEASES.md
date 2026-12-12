# Activity local-source releases

- 6.0.0 stable: owner reported modernization candidate working after native compilation, smoke tests and inventory fix. Exact target 3f46f2649c37a0ce194389d5243ee03ee5734a9c.
- 6.1.0-beta.1: complete responsive monitoring/theme/window UI redesign. 8,221 deterministic visual checks passed; Windows-specific build, UI smoke and manual hardware/window acceptance pending. Exact target 3d8a0830e84dfecb570ed1f78a3178a9017c5553.

Use Settings > Software updates > Release channel. The beta is approved for user validation, not claimed stable. Global sequence values increase; switching to an older release is intentionally not automatic. The local updater builds and verifies before activation. No production signing key is provisioned.

## Build isolation repair
- 6.0.1 stable-channel repair: same accepted 6.0 UI, explicit Framework assembly paths, isolated compiler working directory and readable update logs. Native rebuild pending.
- 6.1.0-beta.2: same full UI redesign with the same worker compiler isolation repair. Native rebuild pending. No worker behavior or dependencies changed.

- 6.2.0-beta.1: improved saved queue/profile management, reorderable rotation tools, persistent compact sidebar, local notes notebook, native and WebView2 UX tests. 16 workspace, 8221 visual and nine fuzzy assertions passed in JavaScript; Windows acceptance pending. Stable channel unchanged.

- 6.2.1-beta.1: restore missing rotate bridge dispatch, distinguish new notes from existing-note edits, clear editor after creation, add Save as new and include notebook files in update backups. All 38 literal frontend command names matched native handlers; existing 8246 JavaScript assertions passed. Expanded native/WebView2 regression tests await Windows execution. Stable unchanged.
