const R = window.React;
const { Icon, Art } = require('./elements.tsx');
const { noteChanged, clock } = require('./studio-model.js');
const { useState, useRef } = R;
const { cleanOrder, reorder, validName, matchingName, duration, filterNotes, emptyNote } = require('./workspace-model.js');
const labels = {
  preferences: 'Rotation preferences',
  random: 'Random durations',
  profiles: 'Saved queues',
  help: 'Queue guidance',
};
function RotationSide({ order, onOrder, panels }) {
  const drag = useRef(null),
    [over, setOver] = useState(null),
    ids = cleanOrder(order);
  return (
    <aside className="rotation-side">
      <div className="rotation-side-head">
        <span>Queue tools</span>
        <button className="text-button" onClick={() => onOrder(cleanOrder([]))}>
          Reset order
        </button>
      </div>
      {ids.map((id, i) => (
        <section
          key={id}
          data-rotation-panel={id}
          className={'panel rotation-tool ' + (over === id ? 'drop-target' : '')}
          onDragOver={(e) => {
            if (drag.current) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              setOver(id);
            }
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(null);
          }}
          onDrop={(e) => {
            if (!drag.current) return;
            e.preventDefault();
            onOrder(reorder(ids, drag.current, id));
            drag.current = null;
            setOver(null);
          }}
        >
          <header className="rotation-tool-head">
            <h2>{labels[id]}</h2>
            <div className="rotation-tool-actions">
              <button
                className="icon-btn"
                aria-label={'Move ' + labels[id] + ' up'}
                disabled={!i}
                onClick={() => onOrder(reorder(ids, id, ids[i - 1]))}
              >
                ↑
              </button>
              <button
                className="icon-btn"
                aria-label={'Move ' + labels[id] + ' down'}
                disabled={i === ids.length - 1}
                onClick={() => onOrder(reorder(ids, id, ids[i + 1]))}
              >
                ↓
              </button>
              <span
                className="section-grip"
                draggable
                title={'Drag ' + labels[id]}
                aria-label={'Drag ' + labels[id]}
                onDragStart={(e) => {
                  drag.current = id;
                  e.dataTransfer.setData('text/plain', id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  drag.current = null;
                  setOver(null);
                }}
              >
                ⋮⋮
              </span>
            </div>
          </header>
          {panels[id]}
        </section>
      ))}
    </aside>
  );
}
function SavedQueues({ state, onChange, onAction }) {
  const names = state.profiles || [],
    details = state.profileDetails || [],
    selected = names.includes(state.profileChoice) ? state.profileChoice : '',
    info = details.find((x) => x.name === selected),
    name = state.profileName,
    duplicate = matchingName(names, name),
    pending = state.profilePending,
    confirm = state.profileConfirm;
  const choose = (value) => onChange({ profileChoice: value, profileConfirm: null, profileRename: false, profileName: '' });
  const request = (op, payload, label) => onChange({ profileConfirm: { op, payload, label } });
  const submit = () => {
    if (!validName(name)) return;
    if (state.profileRename) {
      if (duplicate && duplicate !== selected) return;
      onAction('renameProfile', { name: selected, newName: name.trim() });
      return;
    }
    if (duplicate)
      request('saveProfile', { name: duplicate, overwrite: true }, 'Replace “' + duplicate + '” with the current queue?');
    else onAction('saveProfile', { name: name.trim(), overwrite: false });
  };
  return (
    <div className="saved-queues">
      <p className="section-copy">Save a reusable snapshot of your games, durations, locks and rotation preferences.</p>
      {state.randomDraft && (
        <p className="small muted">Save the random duration range first if you want to include your unsaved changes.</p>
      )}
      <div className="profile-summary">
        <span>{names.length} / 50 saved</span>
        <span>{state.queue.length} games in current queue</span>
      </div>
      <label className="profile-field">
        {state.profileRename ? 'Rename selected queue' : 'Save current queue'}
        <input
          aria-label="Profile name"
          placeholder={state.profileRename ? 'New profile name' : 'e.g. Evening rotation'}
          maxLength={60}
          value={name}
          disabled={pending}
          onChange={(e) => onChange({ profileName: e.target.value, profileConfirm: null })}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !pending &&
              validName(name) &&
              (state.profileRename || (state.queue.length && (names.length < 50 || duplicate)))
            )
              submit();
          }}
        />
      </label>
      <div className="profile-actions">
        <button
          className="btn primary"
          disabled={
            pending ||
            !validName(name) ||
            (state.profileRename
              ? !!duplicate && duplicate !== selected
              : !state.queue.length || (names.length >= 50 && !duplicate))
          }
          onClick={submit}
        >
          {state.profileRename ? 'Rename' : duplicate ? 'Overwrite…' : 'Save as new'}
        </button>
        {state.profileRename && (
          <button className="btn" onClick={() => onChange({ profileRename: false, profileName: '' })}>
            Cancel rename
          </button>
        )}
      </div>
      <label className="profile-field">
        Saved profile
        <select aria-label="Saved profile" value={selected} disabled={pending} onChange={(e) => choose(e.target.value)}>
          <option value="">Choose a saved queue</option>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {info && (
        <div className="profile-preview">
          <strong>{info.name}</strong>
          <span>
            {info.count} games · {duration(info.minutes)} · {info.locked} locked
          </span>
          <span>
            {info.repeat == null ? 'Repeat not saved' : info.repeat ? 'Repeat on' : 'Repeat off'} ·{' '}
            {info.random == null ? 'Random settings not saved' : info.random ? 'Random on' : 'Random off'}
          </span>
          {info.titles?.length > 0 && (
            <div className="profile-titles">
              {info.titles.map((x, i) => (
                <span key={i}>
                  {i + 1}. {x}
                </span>
              ))}
              {info.count > info.titles.length && <span>+ {info.count - info.titles.length} more</span>}
            </div>
          )}
        </div>
      )}
      {!names.length && <p className="small muted">No saved queues yet. Save your current queue to create one.</p>}
      <div className="profile-actions">
        <button
          className="btn"
          disabled={pending || !selected || state.rotation}
          onClick={() =>
            request(
              'loadProfile',
              { name: selected },
              'Load “' + selected + '” and replace the current queue? Undo restores the previous queue and preferences.',
            )
          }
        >
          Load…
        </button>
        <button
          className="btn"
          disabled={pending || !selected || !state.queue.length}
          onClick={() =>
            request('saveProfile', { name: selected, overwrite: true }, 'Update “' + selected + '” using the current queue?')
          }
        >
          Update…
        </button>
        <button
          className="btn"
          disabled={pending || !selected}
          onClick={() => onChange({ profileRename: true, profileName: selected, profileConfirm: null })}
        >
          Rename…
        </button>
        <button
          className="btn profile-delete"
          disabled={pending || !selected}
          onClick={() =>
            request('deleteProfile', { name: selected }, 'Delete “' + selected + '”? Your current queue will not change.')
          }
        >
          Delete…
        </button>
      </div>
      {state.rotation && <p className="small muted">Stop the rotation before loading a saved queue.</p>}
      {confirm && (
        <div className="profile-confirm" role="group" aria-label="Confirm profile action">
          <p>{confirm.label}</p>
          <div className="profile-actions">
            <button className="btn primary" disabled={pending} onClick={() => onAction(confirm.op, confirm.payload)}>
              Confirm
            </button>
            <button className="btn" disabled={pending} onClick={() => onChange({ profileConfirm: null })}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {pending && (
        <p role="status" className="small muted">
          Saving changes…
        </p>
      )}
    </div>
  );
}
function NotesPage({ game, state, onChange, onAction }) {
  const [query, setQuery] = useState(''),
    [kind, setKind] = useState('All'),
    [status, setStatus] = useState('All'),
    [confirm, setConfirm] = useState(null),
    [showExport, setShowExport] = useState(false),
    [copyStatus, setCopyStatus] = useState('');
  const d = state.noteDraft,
    notes = state.notes || [],
    filtered = filterNotes(notes, query, kind, status),
    dirty = noteChanged(d, notes);
  R.useEffect(() => {
    setConfirm(null);
  }, [d.id, state.notes]);
  R.useEffect(() => {
    if (!state.notePending && !dirty) {
      setQuery('');
      setKind('All');
      setStatus('All');
    }
  }, [state.notes]);
  const setDraft = (x) => {
      if (!state.notePending) {
        setConfirm(null);
        onChange({ noteDraft: { ...d, ...x } });
      }
    },
    choose = (n) => {
      if (state.notePending) return;
      setConfirm(null);
      if (dirty) {
        setConfirm({ action: 'switch', note: n });
        return;
      }
      onChange({ noteDraft: n });
    };
  const exportText = filtered
    .map((n) => '[' + n.kind + ' / ' + (n.resolved ? 'Resolved' : 'Open') + '] ' + (n.title || 'Untitled') + '\n' + n.body)
    .join('\n\n---\n\n');
  return (
    <div className="notes-page">
      <div className="page-header">
        <div>
          <h1>Notes</h1>
          <p>Capture a thought or mark a moment in your session.</p>
        </div>
        <button className="btn primary" onClick={() => choose(emptyNote())}>
          + New note
        </button>
      </div>
      <div className="notes-layout">
        <section className="panel notes-list-panel">
          <div className="panel-heading">
            <h2>Notebook</h2>
            <span className="small muted">{notes.length} notes</span>
          </div>
          <input
            aria-label="Search notes"
            placeholder="Search notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="notes-filters">
            <select aria-label="Note category filter" value={kind} onChange={(e) => setKind(e.target.value)}>
              {['All', 'Note', 'Bug', 'Idea'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select aria-label="Note status filter" value={status} onChange={(e) => setStatus(e.target.value)}>
              {['All', 'Open', 'Resolved'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="notes-list">
            {filtered.map((n) => (
              <button key={n.id} className={'note-item ' + (d.id === n.id ? 'selected' : '')} onClick={() => choose({ ...n })}>
                <span className="note-meta">
                  {n.kind} · {n.resolved ? 'Resolved' : 'Open'}{' '}
                  {n.updatedUtc && ' · ' + new Date(n.updatedUtc).toLocaleDateString()}
                </span>
                <strong>{n.title || 'Untitled note'}</strong>
                <span className="note-snippet">{n.body || 'No text'}</span>
              </button>
            ))}
            {!filtered.length && (
              <div className="blank-notebook">
                <Icon name="notes" size={28} />
                <strong>{notes.length ? 'No matching notes' : 'Your notebook is empty'}</strong>
                <span>{notes.length ? 'Try another search or filter.' : 'Start writing in the editor.'}</span>
              </div>
            )}
          </div>
          <button
            className="btn"
            disabled={!filtered.length}
            onClick={async () => {
              setShowExport(true);
              try {
                await navigator.clipboard.writeText(exportText);
                setCopyStatus('Copied filtered notes');
              } catch {
                setCopyStatus('Select the text below to copy manually');
              }
            }}
          >
            Copy / export text
          </button>
          {showExport && (
            <>
              <span role="status" className="small muted">
                {copyStatus}
              </span>
              <textarea
                className="notes-export"
                aria-label="Exported notes text"
                readOnly
                value={exportText}
                onFocus={(e) => e.target.select()}
              />
            </>
          )}
        </section>
        <section className="panel note-editor">
          <div className="panel-heading">
            <h2>{d.id ? 'Edit existing note' : 'New note'}</h2>
            <span className="small muted">
              {state.notePending
                ? 'Saving…'
                : dirty
                  ? state.draftError
                    ? 'Unsaved changes'
                    : 'Draft saved locally'
                  : d.id
                    ? 'Saved locally'
                    : 'Draft'}
            </span>
          </div>
          {d.id && <p className="small muted">Use Save as new to keep the original and create a second note.</p>}
          <label>
            Title
            <input
              aria-label="Note title"
              maxLength={120}
              disabled={state.notePending}
              value={d.title}
              placeholder="Untitled note"
              onChange={(e) => setDraft({ title: e.target.value })}
            />
          </label>
          <div className="notes-filters">
            <label>
              Category
              <select
                aria-label="Note category"
                disabled={state.notePending}
                value={d.kind}
                onChange={(e) => setDraft({ kind: e.target.value })}
              >
                {['Note', 'Bug', 'Idea'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="note-resolved">
              <input
                type="checkbox"
                checked={d.resolved}
                disabled={state.notePending}
                onChange={(e) => setDraft({ resolved: e.target.checked })}
              />{' '}
              Resolved
            </label>
          </div>
          {state.running && state.current && (
            <button
              type="button"
              className="stamp-note"
              disabled={
                state.notePending || d.body.length + game(state.current).name.length + clock(state.elapsed).length + 7 > 10000
              }
              onClick={() => {
                const g = game(state.current),
                  stamp = '[' + clock(state.elapsed) + '] ' + g.name;
                const body = (d.body ? d.body + '\n' : '') + stamp + ' — ';
                if (body.length <= 10000) {
                  setDraft({ title: d.title || g.name.slice(0, 120), body });
                  requestAnimationFrame(() => {
                    const el = document.querySelector('[aria-label="Note details"]');
                    el?.focus();
                    el?.setSelectionRange(body.length, body.length);
                  });
                }
              }}
            >
              <Art id={state.current} />
              <span>{game(state.current).name}</span>
              <b>{clock(state.elapsed)}</b>
              <Icon name="plus" size={16} /> Insert timestamp
            </button>
          )}
          <label>
            Details
            <textarea
              aria-label="Note details"
              disabled={state.notePending}
              value={d.body}
              maxLength={10000}
              placeholder="Write something…"
              onChange={(e) => setDraft({ body: e.target.value })}
            />
          </label>
          <div className="note-editor-footer">
            <span className="small muted">{d.body.length} / 10,000</span>
            <button
              className="btn"
              disabled={!d.id || state.notePending}
              onClick={() => setConfirm({ action: 'delete', id: d.id })}
            >
              Delete…
            </button>
            <button
              className="btn primary"
              disabled={state.notePending || !state.notesReady || (!d.title.trim() && !d.body.trim())}
              onClick={() => onAction(d.id ? 'notesUpdate' : 'notesCreate', d)}
            >
              {d.id ? 'Save changes' : 'Add note'}
            </button>
            {d.id && (
              <button
                className="btn"
                disabled={state.notePending || !state.notesReady || (!d.title.trim() && !d.body.trim())}
                onClick={() => onAction('notesCreate', { ...d, id: '' })}
              >
                Save as new
              </button>
            )}
          </div>
          {confirm && (
            <div className="profile-confirm">
              <p>
                {confirm.action === 'delete' ? 'Delete this note permanently?' : 'Discard unsaved changes and switch notes?'}
              </p>
              <div className="profile-actions">
                <button
                  className="btn primary"
                  onClick={() => {
                    if (confirm.action === 'delete' && confirm.id === d.id) onAction('notesDelete', { id: confirm.id });
                    else onChange({ noteDraft: confirm.note });
                    setConfirm(null);
                  }}
                >
                  Confirm
                </button>
                <button className="btn" onClick={() => setConfirm(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          <p className="small muted">
            {window.activityDemo
              ? 'Use sample text. Saved examples reset on reload.'
              : 'Notes stay on this device. Unfinished drafts reopen automatically.'}
          </p>
          {state.draftError && <p role="alert">{state.draftError}</p>}
          {state.notesError && (
            <p className="small" role="alert">
              {state.notesError}{' '}
              <button className="text-button" onClick={() => onAction('notesRead', {})}>
                Try again
              </button>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
module.exports = { RotationSide, SavedQueues, NotesPage };
