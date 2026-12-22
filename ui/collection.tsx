import React, { useMemo, useState, useEffect, useRef } from 'react';
import { CalendarStrip } from './insights';
const { Button, Icon, Art, live, post } = require('./elements.tsx');
const { historyFor, span, clock } = require('./studio-model.js');

function Detail({ app, g }) {
  const s = app.state,
    ref = useRef(null);
  useEffect(() => {
    const dlg = ref.current;
    dlg.showModal();
    return () => dlg.close();
  }, []);
  const close = () => app.setState({ detailId: null });
  const rules=useMemo(()=>app.games().filter(x=>(x.appId||x.id)===(g.appId||g.id)),[app.games(),g.id]);
  const gameKey=g.appId||g.id;
  const inQueue = s.queue.findIndex((x) => app.appId(x.id) === (g.appId || g.id));
  const records = s.records.filter((x) => (x.appId || x.id) === (g.appId || g.id));
  const total = records.reduce((t, x) => t + (x.hours || 0) * 3600, 0);
  return (
    <dialog
      ref={ref}
      className="game-detail"
      aria-label={g.name + ' details'}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="detail-sheet">
        <div className="detail-cover">
          <Art id={g.id} />
          <button
            className="icon-btn glass detail-edit-cover"
            aria-label="Edit cover"
            title="Edit cover"
            onClick={() => app.setState({ coverId: g.id })}
          >
            <Icon name="picture" />
          </button>
          <button className="icon-btn glass" aria-label="Close details" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <section>
          <div className="detail-title">
            <h2>{g.name}</h2>
            <button
              className={'icon-btn favorite ' + (s.favorites.includes(g.id) ? 'hearted' : '')}
              aria-label="Favorite game"
              aria-pressed={s.favorites.includes(g.id)}
              onClick={() => app.fav(g.id)}
            >
              <Icon name="heart" />
            </button>
          </div>
          <p className="muted">
            {[g.genre, g.year || '', g.publisher].filter(Boolean).join(' · ') || 'No store details cached'}
          </p>
          <div className="detail-controls">
            <Button
              icon="play"
              kind="primary"
              disabled={live && (s.running || s.cleanupBlocked)}
              onClick={() => {
                close();
                app.start(g.id);
              }}
            >
              Start solo
            </Button>
            {inQueue >= 0 ? (
              <Button
                icon="check"
                onClick={() => {
                  close();
                  app.go('Rotation');
                }}
              >
                Queued · #{inQueue + 1}
              </Button>
            ) : (
              <Button icon="plus" onClick={() => app.add(g.id)}>
                Add to queue
              </Button>
            )}
          </div>
          {rules.length>1&&<label className="detail-option">Preferred game rule<select value={g.id} onChange={e=>app.setState({preferred:{...s.preferred,[gameKey]:e.target.value},detailId:e.target.value})}>{rules.map(x=><option value={x.id} key={x.id}>{x.path} · {x.status}</option>)}</select></label>}
          <label className="detail-option">Search aliases<input maxLength={150} placeholder="Short names or abbreviations" value={s.aliases[gameKey]||''} onChange={e=>app.setState({aliases:{...s.aliases,[gameKey]:e.target.value}})}/></label>
          <div className="new-actions"><Button icon="bookmark" onClick={()=>app.setState({tool:'collections'})}>Collect</Button>
          <Button icon="notes" onClick={()=>{const dirty=require('./studio-model.js').noteChanged(s.noteDraft,s.notes);app.go('Notes');if(!dirty)app.setState({noteDraft:{...require('./workspace-model.js').emptyNote(),title:g.name.slice(0,120)}});else app.toast('Save your existing draft before starting another note.')}}>Game note</Button></div>
          <dl>
            <dt>Local time</dt>
            <dd>
              {span(total)} · {records.length} sessions
            </dd>
            {records.length > 0 && (
              <>
                <dt>Last session</dt>
                <dd>{records[0].start}</dd>
              </>
            )}
            <dt>Application</dt>
            <dd>{g.appId || g.id}</dd>
            <dt>Game rule</dt>
            <dd>{g.path}</dd>
            <dt>Compatibility</dt>
            <dd>
              {g.status}{' '}
              {live && (
                <button className="text-button" onClick={() => post('compat', { id: g.id })}>
                  Record observation
                </button>
              )}
            </dd>
            {g.steamId && (
              <>
                <dt>Steam ID</dt>
                <dd>
                  {g.steamId}
                  {g.installed ? ' · Manifest found' : ''}
                </dd>
              </>
            )}
            {!!g.critic && (
              <>
                <dt>Critic score</dt>
                <dd>{g.critic} / 100</dd>
              </>
            )}
            {!!g.rank && (
              <>
                <dt>Steam chart</dt>
                <dd>#{g.rank}</dd>
              </>
            )}
          </dl>
          <p className="footnote">Compatibility reflects your own observations. Each game can appear once in a rotation.</p>
        </section>
      </div>
    </dialog>
  );
}

const GameTile = React.memo(function GameTile({ app, g, selected, favorite, queued, busy }) {
  const open = () => app.setState({ detailId: g.id });
  return (
    <article className={'game-card ' + (selected ? 'picked' : '')}>
      <button
        className="game-cover"
        draggable={!queued}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData('application/x-activity-game', g.id);
        }}
        onClick={open}
        aria-label={'Details for ' + g.name}
      >
        <Art id={g.id} illustrated={g.artSource===false||!live} />
      </button>
      <label className="card-selection" title="Select game">
        <input type="checkbox" aria-label={'Select ' + g.name} checked={selected} onChange={() => app.selectGame(g.id)} />
      </label>
      <button
        className={'icon-btn favorite ' + (favorite ? 'hearted' : '')}
        title={favorite ? 'Remove favorite' : 'Add favorite'}
        aria-pressed={favorite}
        aria-label={'Toggle favorite ' + g.name}
        onClick={() => app.fav(g.id)}
      >
        <Icon name="heart" size={18} />
      </button>
      <div className="game-card-body">
        <div className="tile-copy">
          <button className="tile-title" title={g.name} onClick={open}>
            {g.name}
          </button>
          <span title={g.path}>
            {[g.rank > 0 ? '#' + g.rank + (g.trend > 0 ? ' ↑ ' + g.trend : '') : '', g.genre || g.path, g.year || '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <div className="game-meta">
          <button
            disabled={!live}
            className={'compat status-' + g.status}
            title="Record observed compatibility"
            aria-label={'Record compatibility for ' + g.name}
            onClick={() => post('compat', { id: g.id })}
          >
            <i />
            {g.status}
          </button>
          <div>
            <button
              className={'icon-btn ' + (queued ? 'queued' : '')}
              title={queued ? 'Show queue' : 'Add to queue'}
              aria-label={queued ? g.name + ' already queued' : 'Add ' + g.name + ' to queue'}
              onClick={() => (queued ? app.go('Rotation') : app.add(g.id))}
            >
              <Icon name={queued ? 'check' : 'plus'} size={17} />
            </button>
            <button
              className="icon-btn play-mini"
              title={busy ? 'Stop the current session first' : 'Start local session'}
              disabled={busy}
              aria-label={(live ? 'Start ' : 'Preview ') + g.name}
              onClick={() => app.start(g.id)}
            >
              <Icon name="play" size={15} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});
function GameTiles({ app, items }) {
  const s = app.state;
  const queued = new Set(s.queue.map((x) => app.appId(x.id))),
    selected = new Set(s.selected),
    fav = new Set(s.favorites);
  return (
    <div className={s.view === 'Grid' ? 'game-grid covers-'+s.librarySize : 'game-list'}>
      {items.map((g) => (
        <GameTile
          key={g.id}
          app={app}
          g={g}
          queued={queued.has(g.appId || g.id)}
          selected={selected.has(g.id)}
          favorite={fav.has(g.id)}
          busy={live && (s.running || s.cleanupBlocked)}
        />
      ))}
    </div>
  );
}
const filterFields = ['collection','search', 'filter', 'gameType', 'genreFilter', 'yearFilter', 'hideFailed', 'hideQueued', 'sortOrder'];
function SavedViews({ app }) {
  const [name, setName] = useState('');
  const views = app.state.views;
  const save = () => {
    const title = name.trim();
    if (!title) return;
    if (views.some((v) => v.title.toLowerCase() === title.toLowerCase())) return app.toast('This name is already used.');
    if (views.length >= 24) return app.toast('Remove a saved filter before adding another.');
    const filters = Object.fromEntries(filterFields.map((k) => [k, app.state[k]]));
    app.setState({ views: [...views, { title, filters }] });
    setName('');
  };
  return (
    <div className="saved-filters">
      {views.map((v) => (
        <span className="saved-filter" key={v.title}>
          <button onClick={() => app.setState({ collection:'',...v.filters, pageIndex: 0, pageJump: '1', randomPreview: null })}>
            <Icon name="bookmark" size={14} />
            {v.title}
          </button>
          <button
            aria-label={'Remove filter ' + v.title}
            onClick={() => app.setState({ views: views.filter((x) => x.title !== v.title) })}
          >
            <Icon name="close" size={13} />
          </button>
        </span>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          aria-label="Filter name"
          value={name}
          placeholder="Name these filters"
          maxLength={32}
          onChange={(e) => setName(e.target.value)}
        />
        <Button disabled={!name.trim()}>Save filters</Button>
      </form>
    </div>
  );
}
function History({ app }) {
  const s = app.state,
    records = s.records;
  const [query, setQuery] = useState(''),
    [outcome, setOutcome] = useState(''),
    [range, setRange] = useState(0),
    [page, setPage] = useState(0),
    [exported, setExported] = useState(false);
  const today = new Date().toDateString();
  const [day, setDay] = useState('');
  const all = useMemo(() => historyFor(records, query, range, outcome), [records, query, range, outcome, today]);
  const model = useMemo(
    () =>
      day
        ? historyFor(
            all.rows.filter((r) => r.start.slice(0, 10) === day),
            '',
            0,
            '',
          )
        : all,
    [all, day],
  );
  const results = useMemo(() => [...new Set(records.map((r) => r.result).filter(Boolean))].sort(), [records]);
  const { rows, top, seconds, complete } = model;
  const pages = Math.max(1, Math.ceil(rows.length / 40)),
    index = Math.min(page, pages - 1);
  function reset() {
    setQuery('');
    setRange(0);
    setOutcome('');
    setDay('');
    setPage(0);
  }
  const exportedText = useMemo(
    () =>
      exported
        ? JSON.stringify(
            rows.map((r) => ({ name: r.name, start: r.start, hours: r.hours, result: r.result })),
            null,
            2,
          )
        : '',
    [exported, rows],
  );
  return (
    <>
      {app.header(
        'History',
        'Local worker sessions, grouped by start date.',
        <div className="new-actions">{s.recap&&<Button onClick={()=>app.setState({tool:'recap'})}>Last recap</Button>}<Button icon="copy" disabled={!rows.length&&!exported} onClick={() => setExported(!exported)}>
          {exported ? 'Close export' : 'Export results'}
        </Button></div>,
      )}
      <div className="history-filters">
        <div className="search-box">
          <Icon name="search" />
          <input
            aria-label="Search history"
            value={query}
            placeholder="Search history"
            onChange={(e) => {
              setPage(0);
              setDay('');
              setQuery(e.target.value);
            }}
          />
          {query && (
            <button
              className="icon-btn"
              aria-label="Clear history search"
              onClick={() => {
                setPage(0);
                setQuery('');
              }}
            >
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
        <select
          aria-label="History range"
          value={range}
          onChange={(e) => {
            setPage(0);
            setDay('');
            setRange(+e.target.value);
          }}
        >
          <option value={0}>All time</option>
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
        <select
          aria-label="History outcome"
          value={outcome}
          onChange={(e) => {
            setPage(0);
            setDay('');
            setOutcome(e.target.value);
          }}
        >
          <option value="">All outcomes</option>
          {results.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <Button onClick={reset}>Reset</Button>
      </div>
      {exported && (
        <section className="panel export-panel">
          <div className="panel-heading">
            <h2>{rows.length} records · JSON</h2>
            <Button
              icon="copy"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(exportedText);
                  app.toast('Copied selected history');
                } catch {
                  document.getElementById('export-json')?.select();
                  app.toast('Text selected. Copy it from the text box.');
                }
              }}
            >
              Copy results
            </Button>
          </div>
          <textarea
            readOnly
            aria-label="History JSON"
            id="export-json"
            value={exportedText}
            onFocus={(e) => e.target.select()}
          />
        </section>
      )}
      <CalendarStrip
        key={query + range + outcome}
        records={all.rows}
        day={day}
        range={range}
        onDay={(day) => {
          setPage(0);
          setDay(day);
        }}
      />
      <div className="history-overview">
        <section className="panel">
          <h2>Completed sessions</h2>
          <div className="week-totals">
            <div>
              <strong>{span(seconds)}</strong>
              <span>Total time</span>
            </div>
            <div>
              <strong>{complete}</strong>
              <span>Sessions</span>
            </div>
            <div>
              <strong>{complete ? span(seconds / complete) : '—'}</strong>
              <span>Average</span>
            </div>
          </div>
        </section>
        <section className="panel top-titles">
          <h2>Most time spent</h2>
          {!top.length && <p className="muted">No completed sessions in this view.</p>}
          {top.slice(0, 3).map((t) => (
            <button
              key={t.id}
              title={'Filter by ' + t.name}
              onClick={() => {
                setDay('');
                setQuery(t.name || '');
                setPage(0);
              }}
            >
              <span>{t.name}</span>
              <div>
                <i style={{ width: (100 * t.seconds) / Math.max(1, top[0].seconds) + '%' }} />
              </div>
              <b>{span(t.seconds)}</b>
            </button>
          ))}
        </section>
      </div>
      <section className="panel records">
        <div className="panel-heading">
          <h2>Session records</h2>
          <span className="small muted">{rows.length} results</span>
        </div>
        {!rows.length ? (
          <div className="empty">
            <Icon name="history" size={28} />
            <strong>{records.length ? 'No matching sessions' : 'No sessions yet'}</strong>
            <Button onClick={records.length ? reset : () => app.go('Library')}>
              {records.length ? 'Clear filters' : 'Browse library'}
            </Button>
          </div>
        ) : (
          <div className="history-rows">
            {rows.slice(index * 40, index * 40 + 40).map((r, i) => (
              <div className="history-row" key={[index, i, r.id, r.start].join('-')}>
                <Art id={r.id} />
                <div>
                  <strong>{r.name || 'Unknown game'}</strong>
                  <span>{r.start}</span>
                </div>
                <b>{r.hours == null ? '—' : clock(r.hours * 3600)}</b>
                <span>{r.result || 'Unknown outcome'}</span>
                <button
                  className="icon-btn"
                  aria-label={'Inspect ' + r.name}
                  title={app.known(r.id) ? 'View game details' : 'Game absent from catalogue'}
                  disabled={!app.known(r.id)}
                  onClick={() => app.setState({ detailId: r.id })}
                >
                  <Icon name="chevron" />
                </button>
              </div>
            ))}
          </div>
        )}
        {pages > 1 && (
          <div className="pagination-bar">
            <Button disabled={!index} onClick={() => setPage(index - 1)}>
              Previous
            </Button>
            Page {index + 1} of {pages}
            <Button disabled={index + 1 >= pages} onClick={() => setPage(index + 1)}>
              Next page
            </Button>
          </div>
        )}
        <p className="footnote">Totals use completed local segments. Pausing and resuming creates separate records.</p>
      </section>
    </>
  );
}
function QuickPlay({ app, game }) {
  const s = app.state;
  const [mode, setMode] = useState('Favorites');
  const ids = mode === 'Favorites' ? s.favorites : s.records.map((x) => x.id);
  const list = app.unique(ids.filter(app.known).map(game)).slice(0, 20);
  const queued = new Set(s.queue.map((x) => app.appId(x.id)));
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Quick launch</h2>
        <select aria-label="Quick launch source" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option>Favorites</option>
          <option>Recent sessions</option>
        </select>
      </div>
      {!list.length && (
        <div className="empty">
          <strong>{mode === 'Favorites' ? 'No favorites yet' : 'No recent titles'}</strong>
          <Button icon="library" onClick={() => app.go('Library')}>
            Browse games
          </Button>
        </div>
      )}
      {list.map((g) => (
        <div className="quick-game" key={g.id}>
          <button className="session-return" onClick={() => app.setState({ detailId: g.id })}>
            <Art id={g.id} />
            <span>
              <strong>{g.name}</strong>
              <small>{g.genre || g.path}</small>
            </span>
          </button>
          <button
            className="icon-btn"
            aria-label={'Queue ' + g.name}
            disabled={queued.has(g.appId || g.id)}
            onClick={() => app.add(g.id)}
          >
            <Icon name={queued.has(g.appId || g.id) ? 'check' : 'plus'} />
          </button>
          <button
            className="icon-btn play-mini"
            aria-label={'Launch ' + g.name}
            disabled={s.running || s.startPending || s.cleanupBlocked}
            onClick={() => app.start(g.id)}
          >
            <Icon name="play" size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
module.exports = { Detail, GameTiles, History, SavedViews, QuickPlay };
