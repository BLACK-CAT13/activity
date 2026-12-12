# Windows acceptance checklist — 5.2

**All Windows items are pending until measured on the actual PC.** Exit v5.1. Back up `%LOCALAPPDATA%\GameActivityLab` if needed. Use only the application’s local session functionality. Do not equate a process or local activity record with actual gameplay, Discord verification or rewards.

- [ ] Build succeeds, `release/self-test.txt` passes, `release/web-smoke.txt` passes. No old WinForms screen is exposed during normal operation except the native title bar and transient startup (if any).
- [ ] Existing catalogue, favorites, compatibility, queue and history are retained. Refresh catalogue; check successful live or cached status. Search by exact title, alias, ID and path. Unknown artwork shows a placeholder.
- [ ] Grid and list layouts at 100% and 150% DPI; resize to minimum supported window; no clipping or horizontal overflow. Page navigation and theme transitions respond promptly.
- [ ] Favorite heart clear in both light and dark modes; fill and pressed state change, persistence after restart.
- [ ] Appearance popover closes with Done and Escape. Accent/surface wheel, independent hue, linked tint and separate background/card tint all work; Light/Dark/OLED/System and font/density/text/motion settings persist on restart.
- [ ] Confirm a local worker starts, metrics are actual values, and minimize/restore works. Stop and confirm owned worker cleanup. Check activity manually where relevant, record compatibility only if independently observed.
- [ ] Queue reorder, removal, default/individual durations, repeat off/on, start rotation, stop and manual pause/resume. Edit a running queue; verify the existing worker PID and unrelated-edit countdown remain unchanged. No orphan worker after stop.
- [ ] Monitoring works when Discord closes/reopens or a recognized genuine game runs; environment pause should resume only when blockers clear. Manual pause remains paused until Resume.
- [ ] Unexpected worker exit triggers at most one automatic retry if enabled. Sleep/resume does not silently advance the entire rotation. Tray controls and shutdown cleanup work.
- [ ] History is real local segments only; dates, duration, seven-day stats and outcomes are consistent. No demonstration numbers remain in native mode.
- [ ] Check total memory (including `msedgewebview2.exe` descendants) and CPU on visible dashboard versus minimized tray. Record actual measurements, not estimated targets.

If any step fails, supply `release/self-test.txt`, `release/web-smoke.txt`, sanitized `%LOCALAPPDATA%\GameActivityLab\diagnostics.jsonl` and a screenshot. Do not send credentials or tokens. No native validation was run on Linux.

## Additional v5.2 tests

- [ ] Start a two-title local rotation; launch a genuine installed game. In Settings > Real-game diagnostics, observe title, PID, path and scan method. Check that the owned worker stops and countdown freezes; close the genuine game and verify resume after the existing grace period. Repeat minimized and with the actual games previously missed. If no match, send the diagnostic detail, game title, actual path if available and sanitized logs.
- [ ] During an active rotation, add/remove/reorder upcoming titles, change duration and repeat, shuffle and undo. Verify next title reflects edits. Changing active duration keeps elapsed time; clearing retains current and ends after it. Try active removal and cancel the confirmation; then confirm and verify clean stop.
- [ ] Save a named queue, restart, load it while idle, verify durations, then delete it. Test search and bulk duration updates.
- [ ] Refresh catalogue and charts; check actual chart timestamp and error handling. Index Steam metadata, verify progress and stop; restart and check cache. Verify genres/year/publisher and Steam installation filter against known games. Unknown records remain uncategorized. Check popular, rising rank, top sellers and critic score where data exists; never invent values.
- [ ] Select random games within a genre and exclude existing queue titles; inspect results before adding. Select a page or filtered results, add in bulk, verify no duplicate application IDs.
- [ ] Set 24/120/240 results per page, jump to a valid page, change filters, verify bounds, and restart to check saved preferences. Measure performance with a large page and cached artwork.
