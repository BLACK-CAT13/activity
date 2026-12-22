# Activity 6.1 UI refinement — Windows acceptance
This is a validation candidate, not a stable release. Uses the same locked dependencies and worker as the previously accepted modern host.

## Automated gate
- Deterministic visual helpers: text/button contrast, metric color contrast, zero/missing sensor formatting, and resize span bounds (8,221 assertions).
- Real Windows WebView2 smoke: synthetic test-only CPU/GPU temperatures, zero fan RPM, four monitor presentation modes, widget width/height changes, theme presets, integrated/native frame fallback. It must pass before activation.
- Existing native worker, storage, dependency, release integrity and signing regressions remain in the build.

## Manual acceptance on Windows
1. Integrated frame: native white title bar removed; use the compact themed title strip to move the window, controls to minimize/maximize/restore/close, and borders/corners to resize. Appearance > Window frame switches to standard native Windows behavior. Confirm multi-monitor and taskbar behavior on your own desktop.
2. Dashboard: change between Compact, Rings, Detailed and History. Resize small and wide widgets, change height, save and restore layouts. Confirm no clipped labels or sideways scrolling; tall detailed content can scroll vertically.
3. Appearance: try Clean light, Soft rose, Slate blue, Midnight, Neutral and OLED. Adjust accent and linked/unlinked surface tint, metric palette, density, text size, and animation preference.
4. Resources: compare CPU and GPU usage and temperature with local sensor utilities; enable extended sensors if needed. Hardware/driver limitations must display N/A, not zero. GPU fan RPM displays zero only when measured; percent fallback is labeled. Check details, clock, power, core utilization and graphs.
5. Confirm existing queue, duration locks, favorites, search, theme, data and local updater work as before. Validate Discord recognition independently.

The authoring environment can run deterministic JS tests but cannot execute the Windows GUI/native build. Actual hardware sensor accuracy, window dragging and native resize must be tested on Windows. The stable release is not replaced by this candidate until acceptance.
