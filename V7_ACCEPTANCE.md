# Activity 7 checks

The 7.0.0 source promotes the 7.0.0-beta.1 build to Stable. A separate change on main pins the Stable feed to the tested revision. The native worker is unchanged. The redesigned frontend uses the existing local settings, artwork, SQLite snapshot, notes file and WebView2 profile.

## Checks run during implementation

| Area | Scope |
| --- | --- |
| Frontend | Clean locked npm install and optimized React bundle. Inter and Space Grotesk Latin and Latin Extended files and their licenses are packaged locally. |
| Software updates | [Windows update checks](LOCAL_UPDATES.md) run in a temporary profile against a local Git repository. The Settings test covers the Stable and Beta defaults, preference retention, disabled state, retry after error, stale replies, manual review and the current-version result. |
| Models | 4,340 budget cases plus time formatting, history, draft conflict recovery, search, profile and theme checks. |
| Chromium | 78 browser checks, 45 interaction checks, 54 Studio checks and 52 Player checks with an isolated fixture. The layout suite includes 840×580 and 980×680 at 120% text, 1360×870 and 1920×1080. Studio controls were checked at nine sizes from 840×580 to 2560×1440 plus 428×164 for Mini. Theater control collisions were checked across eight sizes up to 2560×1080. Four monitor modes also checked across widget widths at four window sizes. |
| Player | Cover browsing, drag and keyboard scheduling, explicit jumps, stale command rejection, queue edits, cutoff policies, Mini, pause handling and large text at 12 window sizes. The 5,000-title catalogue and 1,000-entry queue were also exercised in a separate browser run. |
| Portable C# | Isolated runs of the platform-independent methods covering live plan edits, budgets, path matching, Steam parsing fixtures, atomic notes, profiles, SQLite migration, recovery and rollback reconciliation. |
| Windows target | The unchanged worker was cross-compiled with Framework 4.8 references. The .NET 10 host built with the NuGet lock and published for self-contained Windows x64. |
| Windows CI | See the run for the head commit. The workflow runs Build.ps1 on Windows, including an isolated two-worker rotation, live budget edit, manual pause and resume, switch, cleanup and the real WebView2 smoke test. The WebView2 test uses a plan without a worker. It also checks the default Player, rejection of unknown queue targets, starting partway through the queue, Studio, Theater, Mini, pin state and size restoration, timeline rendering, timed mix allocation, positioned insertion, undo, redo, stale drops and duplicate rejection. The separate native test launches neutral workers to check jumps, cleanup and timer expiry during both playback and pause. The package step depends on successful tests. |

Run the browser checks from the repository root with Playwright installed for Node and a Chromium browser available. Set the CHROMIUM_PATH environment variable for a custom executable.

```sh
npm ci --prefix ui
npm run build --prefix ui
node search_checks.cjs
node workspace_checks.cjs
node visual_checks.cjs
node studio_checks.cjs
node tests/browser.cjs
node tests/interaction.cjs
node tests/updates.cjs
node tests/studio.cjs
node tests/room.cjs
node tests/parity.cjs
node tests/refinements.cjs
```

For a packaged comparison, pass the extracted Windows UI directory as the argument to `node tests/parity.cjs`. It checks solo and rotation at 1405×850, 2048×1091 and 2560×1360 CSS pixels, accounting for the sample strip above the app. It compares the five titles’ cover choices, backdrop, accent, visible tab labels and six control or layout rectangles within one pixel. It also checks the old Summit and compact preferences, reversible presets, uncropped originals, artwork cache updates, timer confirmation, local persistence and offline behavior. WebView2 independently checks the Player tabs, preview preset, illustrated cover, background and dock in the Windows host.

The refinements test also accepts an extracted UI directory. It uses an existing packaged WebP to check local import, positioning, cancellation, persistence, storage reset and invalid input. It checks duration locks, queue ordering by mouse and keyboard, stale drag rejection, stop-time estimates and rapid carousel wrapping. The Windows smoke test saves a cover from the bundled illustrations and checks card and backdrop agreement, reorders two entries using the real Player controls and verifies undo restores the original lock.

To reproduce the offline sample directly from an extracted package, run `node tests/preview.cjs Activity-7-Preview-6.html path/to/ui`. Use a new filename each time. This reads the packaged script, font licenses and stylesheets in index order and embeds their local assets. The sample selector and simulated bridge live only in the standalone file.

The fixture lives under tests and is excluded from the Windows build. The older Python browser scripts target historical standalone prototypes.

## Manual checks on a Windows PC

- [ ] Pick a local image in WebView2, drag to reframe, restart, check it in Player and Studio, then reset to the default. Try an invalid file and check the saved cover is unaffected.
- [ ] Reorder an upcoming title on a scaled Windows display. Verify the elapsed time continues and the pointer can scroll a long queue. Check reduced motion with Windows animations disabled.
- [ ] Compare the same title and session type with **Appearance → Match preview** at the same window size. Check **Previous look** on an upgraded profile, then restart with **Originals** and verify a wide banner fits inside its card.
- [ ] Leave a short session timer running in the tray. Verify the stop and check the next rotation uses the saved repeat setting. Repeat over Windows sleep and resume.
- [ ] Test an existing profile after making a backup. Verify appearance, dashboard layouts, favorites, saved queues, note drafts, local history and restart persistence.
- [ ] Run a two-game rotation. Confirm duration entry can be cleared without switching games. Apply a budget, undo, advance, pause, resume, clear upcoming games and verify worker cleanup. Check elapsed time while editing unrelated entries.
- [ ] Move the Mini window between monitors, unpin it, switch tracks and expand. Repeat from maximized and native frame modes.
- [ ] Check tray and title bar behavior, minimize, restore, DPI changes, sleep and resume. Compare sensor readings and resource overhead on the target PC.
- [ ] Test the live catalogue, artwork, Steam scans and metadata. Check failures with the network disconnected. Verify monitoring with a real game and the desktop client present and absent.
- [ ] Verify recognition independently. The local worker, elapsed time and monitor readings do not establish gameplay or Discord recognition.

Review [the Windows checklist](WINDOWS_ACCEPTANCE.md), [monitor and appearance checks](UI_ACCEPTANCE.md) and [profile checks](WORKSPACE_ACCEPTANCE.md) for detailed cases.
