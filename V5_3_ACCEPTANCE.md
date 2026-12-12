# Activity 5.3 preview — Windows acceptance
This branch is not a stable release. Run INSTALL_PREVIEW.cmd only in a reviewed clean checkout. It uses the existing managed installation and builds in staging. Both real native tests must pass before activation. The updater does not run as administrator. Do not share tokens.

## Verify on the PC after installing
1. Existing theme, history, queues, favorites, profile and catalogue remain available.
2. Native title bar remains; redundant in-app top bar is gone. Taskbar/tray/window icon displays Activity pulse.
3. Start an activity manually and through rotation. Worker opens minimized; restore/minimize controls still work. Independently check recognition; process state is not proof.
4. Rotation overview shows the full queue. Active row highlights and follows progress; completed rows remain; repeating resets the cycle. Stop and nonrepeat completion behave correctly.
5. Rotation random range: test 30–60, lock one title, randomize all, selected, and repeat. Locked values and active duration survive randomization; invalid ranges are rejected. Save/load a queue profile and restart to confirm persistence.
6. Overview: remove/add widgets, reorder by drag or arrows, resize with corner or arrow keys, save/load layouts and restart. Existing appearance settings are honored. Layout is a responsive ordered grid, not arbitrary absolute placement.
7. Resources page: compare CPU/physical RAM/RTX GPU with Task Manager and nvidia-smi. Check VRAM, temperature, watts, fan percent, clocks, app process totals. Unsupported readings show N/A. Change refresh and graph ranges/styles. Sampling stops while minimized; history is in-memory only.
8. Library: search Cyberpnk, BO6, GTA 5, reversed words and metadata. No AI or cloud inference. Test existing catalogue filters and favorites.
9. Settings > Software updates continues to use approved stable manifest. No stable version is published yet. Test rollback via existing desktop launcher folder if necessary.

## Known scope/limits
- Existing .NET Framework build and JSON persistence intentionally retained; migration to modern .NET and SQLite is separate and requires compatibility/migration validation.
- NVIDIA NVML device 0 only; no AMD/Intel GPU sensors, CPU temperature, per-core readings or fan RPM. No automatic post-launch rollback or code signing.
- UI, native sensor behavior and Discord detection need real Windows acceptance. No cloud CI pass is claimed.

Fuzzy-search logic: seven assertions executed against committed module in JavaScript; all passed. Native checks added for random ranges, selected rows, locks, prior rows and minimized startup; they must run on Windows. No browser or native test pass claimed for this preview.

The native WebView2 smoke gate now checks the real dashboard, add/reset controls, unavailable resource page and update settings as well as idle startup. Windows physical memory and process private memory are tested in the native self-test. These tests have not been executed in this environment.
