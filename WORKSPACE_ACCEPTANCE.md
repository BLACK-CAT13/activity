# Activity 6.2 workspace acceptance
Review the beta update before activation. Native profile and notes tests and the real WebView2 smoke test run automatically in isolated data directories. No actual sessions are launched in the UX test.
- Saved queues: save a nonempty queue, inspect games, total duration and locks; duplicate names require confirmation; cancel does not change stored profile; update, rename, delete and load are explicit. Load is blocked during rotation; undo after loading restores queue and its preferences; ordinary queue edits do not undo unrelated preferences. Legacy profiles without repeat/default settings retain current values for those fields.
- Move the right-hand panels by drag handle or up/down controls; reset order; restart and confirm order persists.
- Collapse and expand the sidebar; all pages, appearance and status icons remain reachable; preference survives restart.
- Notes: create, edit, categorize Note/Bug/Idea, mark resolved, search, filter, copy/export text and delete with confirmation. Save before closing the application; notes are stored in a separate local JSON file with atomic writes and backup, not synced or sent to GitHub.
- Test real existing profiles and note persistence on Windows. The source-level checks do not establish native compilation or interaction success.
