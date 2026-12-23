# Activity 7.0

Developed by BLACK CAT

Activity manages local activity sessions and timed rotations on Windows x64. The desktop application uses React inside WebView2, a self-contained .NET 10 host, and the existing .NET Framework worker. Compatibility is recorded manually. Session time reflects local worker segments.

## Workspace changes in 7.0.2

- **Studio** shows the current game, a scrollable play queue, recent games, hardware graphs and today's session time. Use **Edit layout** to add, move or save shelves. The version menu also opens Classic studio and My dashboard.
- **Library** has a single search row, shelves, cover grid and list, selection mode and queue shortcut. Open **Add games** for catalogue maintenance and Steam tools. The queue count opens Rotation. Personal cover choices take precedence over the matching illustrations.
- **Rotation** shows a compact time strip and three tool cards. Select the strip to open timeline editing, Quick mix and queue search. Choose a saved queue by name to manage it.
- **History**, **Resources**, **Notes**, **Settings** and **Appearance** use the same workspace design. Detailed hardware readings remain available under the charts. Software updates are under Settings.
- **Player** keeps its existing covers, playback controls and navigation. The new workspace uses the rose theme by default in Dark mode. Your earlier Player palette is still available there.

For a layout regression check, build the UI and run `node tests/workspace-visuals.cjs` with Playwright and Chromium. The browser fixture supplies isolated records. Windows CI runs the WebView2 smoke test with the packaged frontend. Device-specific sensors, native DPI and live monitoring also need local verification.

## Update to 7.0.1

In Activity, open **Settings → Software updates → Stable → Check for updates**. If you opted into Beta, switch to Stable to get 7.0.1. Managed 6.x builds open the updater in a separate window. Activity 7 displays update results in Settings. The check requires Git for Windows with private repository access. Building an update also requires Node.js with npm and the .NET 10 SDK. [Update, installation and recovery guide](LOCAL_UPDATES.md).

## Portable build

1. Exit the existing instance, including the tray icon. Back up `%LOCALAPPDATA%\GameActivityLab` before upgrading. The desktop application uses your existing data directory.
2. Download **Activity-7.0.1-Windows-x64.zip** and its SHA-256 checksum from [Activity 7.0](https://github.com/BLACK-CAT13/activity/releases/tag/v7.0.1). Check the ZIP with `Get-FileHash .\Activity-7.0.1-Windows-x64.zip -Algorithm SHA256`. Extract the whole ZIP to a fresh folder and launch `GameActivityLab.exe`. Keep all DLLs, the UI folder and other files together. The Evergreen WebView2 runtime is required.
3. To build from source, use Git for Windows, the .NET 10 x64 SDK, .NET Framework 4.x compiler, Windows PowerShell, Node.js 24 with npm, WebView2 and network access. Run `BUILD_AND_RUN.cmd` from a writable checkout. Running `Build.ps1` alone builds and tests without launching a normal session.

A new installation defaults to Stable. The app keeps any release channel you previously selected. No update installs automatically. The import scripts and original source manifest belong to the initial repository bootstrap. They are not part of setup.

## New in 7.0.1

- Library groups game rules by application. Open details to set a preferred rule, search aliases or a personal cover. Save a filtered view or build a collection from selected games.
- Game health shows missing artwork sources, multiple rules, invalid catalogue paths and compatibility observations. It cannot confirm what other people see in Discord.
- Smart rotation replaces the idle queue with 2–12 games. Set a time budget, genre, cooldown and priority. Quick mix still appends. You can undo both operations.
- After an unexpected exit, a matching rotation can be restored paused. Recovery points save about every five seconds. Solo play resumes as a new segment. Review the latest session recap in History.
- Under Settings, Library & backup exports a Windows JSON backup including preferences, saved notes, queues, favorites, collections and history. Stop playback and save open notes first. Restore requires matching game rules. Activity writes a safety copy to Documents before replacing data. Keep backups private. Custom cover files stay on the device.

## Player highlights

- **Choose the cover for one game.** Hover over the center card and click the picture button. You can also right-click any visible cover or open **Game details → Edit cover**. Preview a bundled illustration, the original, or your own PNG, JPEG or WebP. Drop an image on the editor or choose **My image**. Drag to frame it, then choose **Save cover**. **Cancel** discards the draft. **Default → Save cover** removes the override, including the local copy of an imported image.
- **Follow your queue.** Open **Queue** for the active countdown and estimated start of each upcoming title. The timer marks games beyond the cutoff. Estimates assume uninterrupted playback. Drag an upcoming game by its handle, click the handle for move controls, or focus it and use the arrow keys. Clear the queue filter before dragging. The padlock controls duration edits independently of game order. **Undo** and **Redo** also work here.
- **Browse smoothly.** A swipe follows the pointer, the backdrop fades between covers, and short queues wrap at the edges. Reduced motion is respected. Browsing leaves playback alone.

Personal artwork stays in the local WebView2 profile. Changes apply across views for rules with the same application ID. The standalone preview uses its own browser storage. Opening a different file or clearing browser data may remove access to those choices. Images are limited to 12 MB and 32 megapixels. The original user file is never modified.

## Match the HTML Player

Open the palette and select **Match preview** for the dark Player, labeled tabs, cover colors and illustrated cards. Text size, motion, display density, window frame and resource colors stay as configured. On upgrade, the old dark Summit or compact setup automatically switches to this look. **Previous look** restores the old appearance and navigation if you had saved settings. The earlier preferences remain intact.

**Illustrated** uses the same 32 local illustrations on Windows and in the HTML. Games may share a design. **Originals** fits the full game artwork inside the card, with the illustration as a fallback. Library art remains independent. The Player's background, cover and controls respond to the selected game and window size.

The standalone HTML opens with a sample rotation. Choose **Load solo sample** to see a solo run with no queue. This replaces the demo session and resets its queue. The desktop uses your games, queue and timers. In a solo run the ruler tracks minutes within the current hour. The arrows browse without switching games. **15 min** opens a timer for confirmation. In a rotation the ruler shows remaining time for the active game and **+15** extends an unlocked entry.

## What to explore

- **Player** opens on your current game. Click or swipe a cover, use the wheel, or focus the row and press an arrow key to preview another title. **Back to live** returns to the current one. **Play now** switches workers without rearranging the queue. **Play from here** starts an idle rotation at that title. Earlier entries wait until the next cycle when repeat is on. With an empty queue, Activity suggests titles from your own catalogue.
- **Timing** lets you explore a cycle before it starts. During a rotation, click the layers icon beside elapsed time to see the same strip. Hover for the scheduled time and drag to preview. The strip leaves the worker and elapsed time alone. Start estimates can change after a pause, a worker transition or a duration change.
- **Find a game** searches the catalogue, favorites and recent titles. Use the plus button to append a title or the skip icon to put it next. **Queue** opens the lineup, duration fields, undo and redo.
- **Session timer** stops the session after 1–1,440 minutes, after the current game, or at the end of this cycle. A countdown uses wall time, including pauses. Game and cycle boundaries follow rotation time. Skipping at a stop boundary ends the run. Repeat stays set for the next run. The timer resets when the session ends. It does not wake a sleeping PC.
- **Classic studio** keeps the player, library and queue in one window. Drag a cover between upcoming games, use **+** to append it or choose **Play next**. The checkmark on a cover locates that game in the queue. Use **Expand library** beside the list toggle to fold the player down to a compact bar. Click a row to edit, lock or move it. Use the divider to resize the queue, then double-click to reset. My dashboard retains your custom widgets.
- **Finish by** distributes whole minutes between upcoming games while protecting the current timer and locked entries. Review the plan before applying it. Pauses and worker transitions can change the estimated end. Repeat continues into the next cycle. Undo and redo keep up to 20 queue edits in memory. New edits clear redo and a new rotation clears both stacks.
- **Theater** expands the current game with a horizontal queue and a focus view. Press Escape to leave focus, then again to return to the previous player. **Mini** shrinks the existing window to a movable player with optional always-on-top. Expand it to return to your previous workspace. These views share playback and queue state.
- **Library** supports adding a game with the plus button or by dragging the cover to Queue. A checkmark removes an upcoming game. Use **Select** for bulk changes.
- **Quick mix** on Studio, Theater, Library or Rotation picks up to 12 distinct titles from one source. Pin picks to keep them when reshuffling. Enter the total minutes for the new titles. Locked or queued games are left alone and failed titles are excluded. Adding the mix is a single undoable operation.
- **Rotation** shows the order and start offsets for a single cycle. Drag upcoming clips into a new order or drag their right edges in five-minute increments. Hold Shift for single minutes, or edit the numeric field below. Short clips have a minimum display width. Search for additions right in the timeline. Fit to time includes locked durations in the budget and distributes the remainder among unlocked games. During a run it applies to upcoming games. Random duration settings can change the next cycle. The estimated finish assumes continuous running.
- **History** groups up to 5,000 local records by start date. Choose a bar to narrow the records and JSON export to that day. History uses the full duration of completed segments starting within the period. The dashboard clips segments to each local day.
- **Resources** lets you hide individual traces or inspect one sample across CPU, RAM, GPU and VRAM. Baselines, ranges, peak and average data are available on the same page. Readings depend on device sensors and drivers.
- **Notes** can insert the current game and elapsed time. Draft recovery preserves existing notes when a recovered copy conflicts. Use Add note or Save as new to create separate entries.
- **Settings** supports search. Use the palette to switch player artwork between Summit, Game cover and Minimal. The session status menu includes diagnostics and compact navigation.

## Verification

The current build runs deterministic tests, native tests with isolated storage, and the real WebView2 smoke test. Check the current Windows CI run and its reports for the exact commit under review. See [the Activity 7 checklist](V7_ACCEPTANCE.md) for the scope and manual checks.

---

<details>
<summary>Historical setup notes for earlier versions</summary>

# Activity 5.3 preview

This is an unmerged Windows validation candidate. See [V5_3_ACCEPTANCE.md](V5_3_ACCEPTANCE.md) and [LOCAL_UPDATES.md](LOCAL_UPDATES.md) before using INSTALL_PREVIEW.cmd. Existing managed installation and user data are preserved; the staged build must pass native tests before activation. No stable update manifest is published yet.

# Activity — repository bootstrap

This is the v5.2 source baseline with visible branding changed to Activity and an initial Windows CI workflow. It is not the v5.3 feature release. The native worker, engine behavior, existing data paths, executable filename and mutex are intentionally preserved during initial CI validation. Historical documentation below uses the old project name.

See [repository setup and release plan](REPOSITORY_SETUP.md). No updater or automated public release is enabled yet.

---

# Game Activity Lab 5.2 — React/WebView2 Windows release candidate

This package replaces the visible WinForms interface with the approved React frontend. The existing C# engine and unchanged WinForms worker remain native; old WinForms controls are used internally as an adapter for the previously tested engine. The application's frontend is HTML/CSS/React rendered by WebView2, not a screenshot or a mockup. The Windows host has a standard Windows title bar.

## First build

1. Exit any older Game Activity Lab instance, including the tray icon.
2. Install **Node.js LTS with npm** if not already installed (https://nodejs.org/). Install/repair Microsoft's **Evergreen WebView2 Runtime** if missing (https://developer.microsoft.com/microsoft-edge/webview2/). Windows 11 usually includes WebView2. Internet access is required on first build to get React, esbuild and Microsoft's pinned SDK.
3. Extract the ZIP into a writable folder. Double-click `BUILD_AND_RUN.cmd` or run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Build.ps1` from that folder.
4. The build downloads dependencies, compiles the frontend and native x64 worker/host, runs the original isolated native self-test, copies the release files, and runs an actual WebView2 handshake/idle overview smoke test. It launches only if all these steps succeed. If it stops, preserve the error output and `release/self-test.txt` / `release/web-smoke.txt`.
5. Subsequently launch `release\GameActivityLab.exe`. **Keep the entire release folder together**, including WebView2 DLLs and `ui/`.

No Node.js or development compiler is required for subsequent runs of the already built release. The WebView2 runtime is still required. First build is local; this package does not contain a precompiled executable. No automatic dependency installation with elevated permissions.

## Existing v5.1 functionality retained

- Favorite hearts are larger, have a contrasting circular target, and become filled when active. Accessible pressed state is exposed.
- Appearance popover: use the same hue wheel to edit Accent or Surfaces. Surface hue can match the accent or be independent. By default background/card tint are linked; uncheck the link for independent card and canvas tint sliders. Theme, size, font, density, motion and appearance persist in WebView2 local storage. UI appearance starts from the preview defaults; old v4 native color/font preferences are not migrated.
- Library uses the actual local/downloaded catalogue, with paginated artwork grid/list, filtering, aliases, favorites, manual compatibility marking and exact executable rules. Art is requested through the existing native official-icon/Steam-header cache, with placeholders for unavailable images. The installed UI contains no mockup artwork or demo readings.
- Overview and History display actual local records, current process metrics and rotation time. CPU is cumulative seconds, memory is private MiB. The statistics chart counts completed local worker segments and clips them to the seven-day window; it is not actual gameplay or a Discord badge statistic.
- Native engine retains queue, two-hour default and per-game overrides, repeat, bounded recovery, tray, single-instance lock, parent monitoring and cleanup. Use the ellipsis on an active session for minimize/restore worker window. Manual pause stops the owned worker and preserves rotation time; resume starts a fresh local worker segment once monitoring conditions permit. No claim is made that a running worker is verified by Discord. Compatibility is user-recorded only.
- Existing `settings-v3.json`, catalogue, favorites, queue, compatibility and local history remain in `%LOCALAPPDATA%\GameActivityLab`. The new frontend stores its appearance separately in the WebView2 profile. Back up this data before migrating if desired. Do not run two versions simultaneously.

## Original v5.1 verification background

The React/TSX source transpiled locally, JavaScript syntax passed, and 17 Chromium tests passed against the prior offline React runtime, including a mock native bridge. These do **not** test the C# implementation, modern npm bundle, WebView2 runtime, process recognition, recovery, or Windows GUI. The worker source SHA-256 matches v4.0. `Build.ps1` runs the original native lifecycle tests and the new real WebView2 startup smoke test. Native Windows build, appearance persistence, recognition and end-to-end tests are pending on the user's machine. This is a release candidate, not a certified or signed production binary. Node and NuGet packages are pinned at direct versions but not resolved or audited here; npm creates a lockfile on the initial build. No silent fallback to the old frontend or sample data if the WebView2 host fails.

The standalone HTML preview distributed separately is only a browser design check with illustrative local data and the old offline React runtime. Do not mistake it for the Windows application. `browser_checks.py` takes the path to that HTML preview; requires Python Playwright and Chromium at `/usr/bin/chromium` (Linux check environment).

## v5.2 functionality update

This package is based on v5.1. Keep the whole release folder together and close the earlier version before building. The worker source is unchanged. Existing settings and WebView2 appearance remain in the same data directory.

- Real-game diagnostics now use limited-information process image queries, scan non-launcher executable matches without requiring a visible main window, and consider visible launcher matches. Worker staging paths are excluded; ambiguous matches are not treated as confirmed. The UI shows scan time, matching method, candidate/inaccessible/unmatched counts, and a detected game's PID/path. The detector is local and best effort, not Discord's own detector. Protected processes, missing catalogue entries and overlapping paths can still prevent recognition. The existing automatic pause/resume uses this result.
- Live queue editing: the active title retains its current position and deadline when unrelated edits are made. Upcoming entries can be added, removed, reordered and shuffled. Changing the active duration preserves elapsed time, potentially making the next switch due immediately. Clear retains the current title and finishes after it. Removing the current title requires confirmation and stops the rotation. Save/load/delete named queue snapshots; loading a profile requires stopping rotation. Undo is in-memory and restores queue entries, not playback history or repeat/default settings. The queue is capped at 1000 unique Discord application IDs. Bulk actions validate IDs against the catalogue.
- Library: genre, publisher/year search, release-year filter, free/multiplayer/single-player, Steam manifest-based installed filter, hide failed, popular/trending, weekly top sellers and critic-score sorting. Each executable rule remains individually visible, but random and bulk queue additions deduplicate by Discord application ID. Random preview draws without replacement from the current filters and excludes already queued titles. Choose 12–240 results per page and jump directly to a page. Filter/sort/page size persist. Artwork requests are lazy near the viewport.
- Discovery: Steam appdetails is fetched using existing catalogue SKU mappings, with no account key. Use Load next metadata batch (up to 40) or Index Steam metadata to incrementally fill the cache; stop indexing is available. The index waits at least 2.1 seconds between successful store queries and stops on network errors. Steam chart refresh automatically runs roughly every six hours and may also be requested manually. Trending means positive chart rank movement versus the previous week, not real-time player growth. Critic score is the Steam store's Metacritic field where present, not Steam user review ratings. Top sellers uses the public weekly chart endpoint; a failed fetch retains cached data. Data may be incomplete, stale or unavailable. Non-Steam titles and unmapped IDs stay uncategorized; there is no IGDB integration. Installed means a Steam manifest was found in a registered library, not a full installation verification. No non-Steam installation scanner is included.
- Browser test results: 17 original + 22 upgrade checks passed using the offline React runtime and a mocked native host. Native C# compilation, live Steam API calls, actual process scanning and pause/resume, queue persistence and actual WebView2 rendering remain unverified here. Build.ps1 includes native regression fixtures and the existing WebView2 smoke test. Do not assume native tests have passed until running the build.

</details>
