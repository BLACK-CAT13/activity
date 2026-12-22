# Activity releases

## 7.0.1 · Stable

[Activity 7.0.1 for Windows x64](https://github.com/BLACK-CAT13/activity/releases/tag/v7.0.1) groups game rules by title and adds custom search aliases, collections, smart rotations, compact timing controls, a live color editor, game health and session recaps. Interrupted rotations can be restored paused when the queue still matches. Settings now supports Windows JSON backup and restore. Custom cover files remain on the device.

Open **Settings → Software updates → Stable → Check for updates** to upgrade. Stable sequence **10** pins [`a2ff03a4`](https://github.com/BLACK-CAT13/activity/commit/a2ff03a4428f0712e010724575b15b05c17d9a47). The [tested Windows package](https://github.com/BLACK-CAT13/activity/actions/runs/51150431467) requires the WebView2 runtime. This build is unsigned. See [setup and recovery](LOCAL_UPDATES.md).

Developed by BLACK CAT

## Previous releases

### 7.0.0

[Activity 7.0 for Windows x64](https://github.com/BLACK-CAT13/activity/releases/tag/v7.0.0) includes the Player, personal covers, live queue editing, session timers, Studio, Theater and Mini. The desktop version is 7.0.0. The native worker and application behavior match the 7.0.0-beta.1 build. Fresh profiles default to Stable, and existing profiles keep their selected channel.

Choose **Settings → Software updates → Stable → Check for updates** to upgrade from 6.x or 7.0.0-beta.1. Stable sequence **9** pins [`b9be6764`](https://github.com/BLACK-CAT13/activity/commit/b9be67641c52a3ea4280710a01ca34fe8d7d1c55). The Beta feed still points to 7.0.0-beta.1. Switching channels does not downgrade an existing 7.0.0 installation.

The [Windows build](https://github.com/BLACK-CAT13/activity/actions/runs/50999071164) runs the native and WebView2 tests and packages the self-contained desktop application. The portable package requires WebView2. For a source update, see [setup and recovery](LOCAL_UPDATES.md). This release uses the existing unsigned distribution policy. Clients configured to require signed manifests reject it.

### 7.0.0-beta.1

**Settings → Software updates → Beta → Check for updates**

This beta includes the Player from Preview 6, personal covers, the live queue editor, Studio, session timers and a mini player. It keeps the existing profile and native worker. At the time of this beta, Stable was 6.0.1.

Activity 7 shows update results directly in Settings. Checking requires Git for Windows and access to this private repository. Older managed builds open the updater window directly. Building from source also requires Node.js with npm and the .NET 10 SDK. Review and confirm the build, then exit Activity fully when prompted to activate it. [Installation and recovery](https://github.com/BLACK-CAT13/activity/blob/88e93bcf2024c8e65184687c217307f1688414bb/LOCAL_UPDATES.md).

Beta sequence **8** pins [`88e93bcf2024c8e65184687c217307f1688414bb`](https://github.com/BLACK-CAT13/activity/commit/88e93bcf2024c8e65184687c217307f1688414bb). [Windows verification](https://github.com/BLACK-CAT13/activity/actions/runs/50175041286) covered the matching source tree, the native worker, the packaged WebView2 update button and the private-feed format using a temporary Git repository. The app rechecks approval and branch history before installation. The manifest uses the existing unsigned policy. Clients configured to require signatures will reject it.

## Earlier releases

- 6.0.0 stable: owner reported modernization candidate working after native compilation, smoke tests and inventory fix. Exact target 3f46f2649c37a0ce194389d5243ee03ee5734a9c.
- 6.1.0-beta.1: complete responsive monitoring/theme/window UI redesign. 8,221 deterministic visual checks passed; Windows-specific build, UI smoke and manual hardware/window acceptance pending. Exact target 3d8a0830e84dfecb570ed1f78a3178a9017c5553.

Use Settings > Software updates > Release channel. The beta is approved for user validation, not claimed stable. Global sequence values increase; switching to an older release is intentionally not automatic. The local updater builds and verifies before activation. No production signing key is provisioned.

## Build isolation repair
- 6.0.1 stable-channel repair: same accepted 6.0 UI, explicit Framework assembly paths, isolated compiler working directory and readable update logs. Native rebuild pending.
- 6.1.0-beta.2: same full UI redesign with the same worker compiler isolation repair. Native rebuild pending. No worker behavior or dependencies changed.

- 6.2.0-beta.1: improved saved queue/profile management, reorderable rotation tools, persistent compact sidebar, local notes notebook, native and WebView2 UX tests. 16 workspace, 8221 visual and nine fuzzy assertions passed in JavaScript; Windows acceptance pending. Stable channel unchanged.

- 6.2.1-beta.1: restore missing rotate bridge dispatch, distinguish new notes from existing-note edits, clear editor after creation, add Save as new and include notebook files in update backups. All 38 literal frontend command names matched native handlers; existing 8246 JavaScript assertions passed. Expanded native/WebView2 regression tests await Windows execution. Stable unchanged.
