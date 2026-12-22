import React, { useEffect, useRef, useState, useMemo, useDeferredValue } from 'react';
import { Icon, Art, Button, live, post } from './elements';
import { Minutes, Transport, pauseText, timerStatus } from './sessions';
import { WorkerMenu, Performance } from './console';
import { poolFor } from './planner';
import { SavedQueues } from './workspace-tools';
import { clock, span, dayKey, rotationTime } from './studio-model';
import { estimate, wallTime, planUntil, dropIndex } from './schedule';
import { fuzzyScore } from './fuzzy';

const frame = (action) => post('windowCommand', { action });
const pct = (s) => (s.rotation && s.duration > 0 ? Math.min(100, Math.max(0, (s.elapsed / s.duration) * 100)) : 0);
const launchable = (s) => !s.cleanupBlocked && !s.startPending && !s.queuePending;
const displayID = (s) => (s.running ? s.current : s.queue[0]?.id);
const two = (n) => String(n).padStart(2, '0');
const relative = (d, now) =>
  dayKey(d) === dayKey(now) ? wallTime(d) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ' + wallTime(d);
function Tool({ label, icon, size = 17, ...props }) {
  return (
    <button className="desk-tool" type="button" title={label} aria-label={label} {...props}>
      <Icon name={icon} size={size} />
    </button>
  );
}
function Meter({ s }) {
  return (
    <span aria-hidden="true" className={'meter-bars' + (s.running && !s.paused ? ' moving' : '')}>
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
function Start({ app, mini = false }) {
  const s = app.state,
    id = displayID(s),
    rotate = s.queue.length >= 2;
  const label = rotate ? 'Start rotation' : id ? 'Start solo' : 'Quick mix';
  return (
    <Button
      kind="primary"
      aria-label={label}
      title={label}
      icon={id ? 'play' : 'shuffle'}
      disabled={!launchable(s) || (!id && !app.games().length)}
      onClick={() => {
        if (rotate) app.rotate();
        else if (id) app.start(id);
        else {
          if (mini) frame('expand');
          app.setState({ mixOpen: true });
        }
      }}
    >
      {!mini && label}
    </Button>
  );
}
function Extend({ app }) {
  const s = app.state,
    { current } = rotationTime(s),
    row = s.queue[current];
  if (!row || !s.running) return null;
  return (
    <button
      className="add-time"
      title={row.locked ? 'Unlock the current duration first' : 'Extend current game by 15 minutes'}
      aria-label="Extend by 15 minutes"
      disabled={row.locked || row.minutes > 1425 || s.cleanupBlocked}
      onClick={() => app.setMinutes(current, Math.min(1440, row.minutes + 15))}
    >
      +15<span> min</span>
    </button>
  );
}

export function MiniPlayer({ app }) {
  const s = app.state,
    id = displayID(s),
    next = s.upcoming?.[0];
  const expand = useRef(null),
    grab = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const reset = () => setOffset({ x: 0, y: 0 });
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);
  useEffect(() => {
    expand.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="mini-veil">
      <section
        className="mini-player"
        aria-label="Mini player"
        style={{ translate: offset.x + 'px ' + offset.y + 'px' }}
        onPointerDown={(e) => {
          if (e.button !== 0 || e.target.closest('button')) return;
          if (!window.activityDemo) return frame('drag');
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
        }}
        onDoubleClick={(e) => {
          if (!e.target.closest('button')) frame('expand');
        }}
        onPointerMove={(e) => {
          if (!grab.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const el = e.currentTarget,
            wrap = el.parentElement;
          const clamp = (n, space) => Math.max(-space / 2, Math.min(n, space / 2));
          setOffset({
            x: clamp(e.clientX - grab.current.x, wrap.clientWidth - el.offsetWidth),
            y: clamp(e.clientY - grab.current.y, wrap.clientHeight - el.offsetHeight),
          });
        }}
        onLostPointerCapture={() => {
          grab.current = null;
        }}
      >
        {id && (
          <div className="mini-haze">
            <Art id={id} />
          </div>
        )}
        <div className="mini-cap">
          <Meter s={s} />
          <span>
            {s.running
              ? s.paused
                ? pauseText(s)
                : timerStatus(s) || (s.rotation ? 'In rotation' : 'Solo session')
              : 'Activity'}
          </span>
          <Tool
            label={s.miniPinned ? 'Unpin window' : 'Pin window'}
            icon="pin"
            aria-pressed={!!s.miniPinned}
            onClick={() => frame('pin')}
          />
          <button
            className="desk-tool"
            ref={expand}
            aria-label="Expand player"
            title="Expand player"
            onClick={() => frame('expand')}
          >
            <Icon name="focus" size={16} />
          </button>
        </div>
        <div className="mini-meta">
          {id && <Art id={id} />}
          <div>
            <strong>{id ? app.game(id).name : 'Build a rotation'}</strong>
            <small>
              {s.cleanupBlocked
                ? 'Cleanup pending · Expand to retry'
                : s.saveError
                  ? 'Save failed · Expand for details'
                  : s.running
                    ? s.rotation && next
                      ? 'Next · ' + app.game(next.id).name
                      : 'Session time'
                    : s.queue.length
                      ? s.queue.length + ' queued'
                      : 'Choose games in Studio'}
            </small>
          </div>
          {s.running && <b>{clock(s.rotation ? s.remaining : s.elapsed)}</b>}
        </div>
        <div className="mini-controls">
          {s.running ? <Transport mini app={app} /> : <Start app={app} mini />}
          <Extend app={app} />
          {!window.activityDemo && <Tool label="Minimize to taskbar" icon="minus" onClick={() => frame('minimize')} />}
        </div>
        {s.running && s.rotation && (
          <div className="mini-line">
            <i style={{ width: pct(s) + '%' }} />
          </div>
        )}
      </section>
    </div>
  );
}

function Player({ app }) {
  const s = app.state,
    id = displayID(s),
    game = id && app.game(id),
    { current, total } = rotationTime(s);
  const timed = s.running && s.rotation;
  const [reverse, setReverse] = useState(false);
  const status = s.cleanupBlocked
    ? 'Cleanup pending'
    : s.running
      ? s.paused
        ? pauseText(s)
        : timerStatus(s) || (timed ? 'Now playing' : 'Solo session')
      : s.endedByTimer
        ? 'Timer ended'
        : s.queueFinished
          ? 'Rotation complete'
          : id
            ? 'Ready to play'
            : 'No active session';
  const title = game?.name || (s.ready ? 'Build a rotation' : 'Opening Activity');
  const style = s.theme.artStyle;
  return (
    <section
      className={
        'studio-player ' +
        (s.shelfWide ? 'folded ' : '') +
        (s.running ? 'playing' : 'idle') +
        (style === 'Minimal' ? ' reduced-art' : '')
      }
      aria-label="Session player"
    >
      <div className="player-atmosphere" key={id}>
        {id && style !== 'Summit' && style !== 'Minimal' && <Art id={id} />}
      </div>
      <div className="player-hardware">
        {id ? (
          <button
            className={'record-set' + (s.running && !s.paused ? ' running' : '')}
            key={id}
            title={'View ' + game.name}
            aria-label={'Inspect ' + game.name}
            onClick={() => app.setState({ detailId: id })}
          >
            <span className="vinyl">
              <span>
                <Art id={id} />
              </span>
            </span>
            <span className="jewel">
              <Art id={id} />
              <span className="jewel-spine" />
              <span className="jewel-band">
                <Icon name="waveform" size={15} /> ACT <i /> {two(Math.max(1, current + 1))}
              </span>
            </span>
          </button>
        ) : (
          <div className="empty-print" />
        )}
      </div>
      <div className="play-info">
        <div className="studio-status">
          {s.running ? <Meter s={s} /> : <Icon name="queue" size={18} />}
          <span title={status}>{status}</span>
          {timed && current >= 0 && (
            <em>
              {two(current + 1)} / {two(s.queue.length)}
            </em>
          )}
        </div>
        <h1
          className="studio-heading"
          key={id}
          data-length={title.length > 30 ? 'long' : title.length > 16 ? 'medium' : 'short'}
          title={title}
        >
          {title}
        </h1>
        {timed ? (
          <button
            className="studio-time"
            title="Switch between elapsed and remaining time"
            onClick={() => setReverse(!reverse)}
          >
            <span>
              <b>{reverse ? '−' + clock(s.remaining) : clock(s.elapsed)}</b>
              <small>{reverse ? clock(s.duration) : '−' + clock(s.remaining)}</small>
            </span>
            <span className="time-line">
              <i style={{ width: pct(s) + '%' }} />
            </span>
          </button>
        ) : (
          <div className="idle-info">
            {s.running ? (
              <>
                <strong>{clock(s.elapsed)}</strong> elapsed
              </>
            ) : !id ? (
              app.games().length ? (
                'Pick games below or start with a quick mix.'
              ) : (
                'Open the library to load your games.'
              )
            ) : s.queue.length === 1 ? (
              'Add a second game to rotate.'
            ) : (
              s.queue.length + ' games · ' + span(total) + ' per cycle'
            )}
          </div>
        )}
        <div className="play-controls">
          {s.running ? (
            <>
              <Transport app={app} />
              <Extend app={app} />
              <WorkerMenu app={app} />
            </>
          ) : (
            <>
              <Start app={app} />
              <Button icon={id ? 'info' : 'library'} onClick={() => (id ? app.setState({ detailId: id }) : app.go('Library'))}>
                {id ? 'Details' : 'Browse games'}
              </Button>
            </>
          )}
        </div>
      </div>
      <button
        className="theater-link"
        aria-label="Open theater"
        title="Open theater"
        onClick={() => app.setState({ theater: true })}
      >
        <Icon name="focus" size={16} />
      </button>
    </section>
  );
}

function Shelf({ app, begin, end, insert, inspect }) {
  const s = app.state,
    games = app.games(),
    text = s.shelfQuery || '',
    filter = s.shelfFilter || 'All games';
  const [limit, setLimit] = useState(app.shelfPosition?.limit || 36),
    list = useRef(null),
    search = useRef(null);
  const query = useDeferredValue(text.trim());
  const nextPosition = rotationTime(s).current + 1;
  const queued = useMemo(() => new Map(s.queue.map((x) => [app.appId(x.id), x.id])), [s.queue, games]);
  const favs = useMemo(() => new Map(s.favorites.map((id) => [app.appId(id), id])), [s.favorites, games]);
  const filterSet =
    filter === 'Available' ? queued : filter === 'Recent' ? s.records : filter === 'Favorites' ? s.favorites : null;
  const matches = useMemo(() => {
    let rows =
      filter === 'Recent'
        ? s.records
            .map((x) => x.id)
            .filter(app.known)
            .map(app.game)
        : filter === 'Favorites'
          ? s.favorites.filter(app.known).map(app.game)
          : games;
    if (filter === 'Installed') rows = rows.filter((g) => g.installed);
    if (filter === 'Available') rows = rows.filter((g) => !queued.has(app.appId(g.id)));
    if (s.hideFailed) rows = rows.filter((g) => g.status !== 'Failed');
    if (query)
      rows = rows
        .map((g) => ({ g, score: fuzzyScore(g, query) }))
        .filter((m) => m.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((m) => m.g);
    else if (filter === 'All games')
      rows = [...rows].sort(
        (a, b) => Number(!!b.installed) - Number(!!a.installed) || (a.rank || Infinity) - (b.rank || Infinity),
      );
    return app.unique(rows);
  }, [query, games, filter, s.hideFailed, filterSet]);
  // Going to Theater and back should return to the same spot in a large library.
  React.useLayoutEffect(() => {
    const node = list.current;
    const old = app.shelfPosition;
    if (old && old.query === query && old.filter === filter) node.scrollTop = old.top;
    else {
      setLimit(36);
      node.scrollTop = 0;
    }
    return () => {
      app.shelfPosition = { query, filter, limit, top: node.scrollTop };
    };
  }, [query, filter, limit]);
  return (
    <section className="studio-shelf" aria-label="Browse games">
      <div className="browse-top">
        <h2>
          Library <span>{matches.length.toLocaleString()}</span>
        </h2>
        <div className="desk-search">
          <Icon name="search" size={17} />
          <input
            ref={search}
            aria-label="Search games in Studio"
            placeholder="Find a game…"
            value={text}
            maxLength={100}
            onChange={(e) => app.setState({ shelfQuery: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') app.setState({ shelfQuery: '' });
              if (e.key === 'Enter' && matches.length && query === text.trim()) app.setState({ detailId: matches[0].id });
            }}
          />
          {text && (
            <Tool
              icon="close"
              label="Clear Studio search"
              size={14}
              onClick={() => {
                app.setState({ shelfQuery: '' });
                search.current.focus();
              }}
            />
          )}
        </div>
        <button
          className="browse-all"
          onClick={() => {
            app.go(filter === 'Favorites' ? 'Favorites' : 'Library');
            app.setState({
              search: text,
              filter: 'All games',
              genreFilter: 'All genres',
              yearFilter: '',
              gameType: filter === 'Installed' ? 'Installed (Steam)' : 'All games',
              hideQueued: filter === 'Available',
            });
          }}
        >
          View all <Icon name="arrow" size={15} />
        </button>
      </div>
      <div className="filter-strip">
        {['All games', 'Favorites', 'Recent', 'Installed', 'Available'].map((f) => (
          <button
            key={f}
            aria-label={'Filter · ' + f}
            aria-pressed={f === filter}
            title={f === 'Available' ? 'Games outside the queue' : f}
            onClick={() => app.setState({ shelfFilter: f })}
          >
            {f}
          </button>
        ))}
        <Tool
          label={s.shelfList ? 'Show covers' : 'Show list'}
          icon={s.shelfList ? 'grid' : 'list'}
          size={16}
          onClick={() => app.setState({ shelfList: !s.shelfList })}
        />
        <Tool
          label={s.shelfWide ? 'Restore full player' : 'Expand library'}
          icon={s.shelfWide ? 'down' : 'up'}
          size={17}
          onClick={() => app.setState({ shelfWide: !s.shelfWide })}
        />
      </div>
      <div ref={list} className="shelf-scroll" aria-busy={query !== text.trim()}>
        <div className={'shelf-grid ' + (s.shelfList ? 'as-list' : '')}>
          {matches.slice(0, limit).map((g) => {
            const key = app.appId(g.id),
              entry = queued.get(key),
              fav = favs.get(key);
            return (
              <article
                key={g.id}
                className={'game-print' + (entry ? ' in-queue' : '')}
                draggable={!entry && !s.queuePending}
                onDragStart={(e) => begin(e, g.id)}
                onDragEnd={end}
              >
                <button
                  className="print-open"
                  aria-label={'Details for ' + g.name}
                  title={g.name}
                  onClick={() => app.setState({ detailId: g.id })}
                >
                  <div className="print-cover">
                    <Art id={g.id} />
                  </div>
                  <b>{g.name}</b>
                  {s.shelfList && <small>{g.genre || g.path}</small>}
                </button>
                <button
                  aria-label={(fav ? 'Unfavorite ' : 'Favorite ') + g.name}
                  aria-pressed={!!fav}
                  className="print-fav"
                  onClick={() => app.fav(fav || g.id)}
                >
                  <Icon name="heart" size={16} fill={fav ? 'currentColor' : 'none'} />
                </button>
                {!entry && !s.shelfList && s.queue.length > nextPosition && (
                  <button
                    disabled={s.queuePending}
                    className="print-next"
                    aria-label={(s.rotation ? 'Play next · ' : 'Queue first · ') + g.name}
                    onClick={() => insert(g.id, nextPosition)}
                  >
                    <Icon name="queue" size={14} />
                    {s.rotation ? 'Play next' : 'Queue first'}
                  </button>
                )}
                <button
                  className="print-action"
                  aria-label={(entry ? 'Show in queue · ' : 'Add to queue · ') + g.name}
                  title={entry ? 'Locate in queue' : 'Add ' + g.name + ' · ' + s.defaultMinutes + ' min'}
                  disabled={!entry && s.queuePending}
                  onClick={() => (entry ? inspect(entry) : insert(g.id, s.queue.length))}
                >
                  <Icon name={entry ? 'check' : 'plus'} size={17} />
                </button>
              </article>
            );
          })}
        </div>
        {matches.length > limit && (
          <Button className="load-prints" onClick={() => setLimit(limit + 36)}>
            Show more games
          </Button>
        )}
        {!matches.length && (
          <div className="desk-empty">
            <Icon name="search" size={25} />
            <b>{games.length ? 'No games here' : 'Your library is empty'}</b>
            {games.length ? (
              <Button onClick={() => app.setState({ shelfFilter: 'All games', shelfQuery: '' })}>Clear filters</Button>
            ) : (
              <Button onClick={() => app.go('Library')}>Open library</Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function Sheet({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="desk-sheet"
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <Tool size={20} icon="close" label="Close dialog" onClick={close} />
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Deadline({ app, now, close }) {
  const s = app.state,
    initial = new Date(Math.ceil((now.getTime() + 2 * 3600000) / 900000) * 900000);
  const [date, setDate] = useState(dayKey(initial)),
    [time, setTime] = useState(wallTime(initial));
  const plan = planUntil(s, date, time, now),
    random = !s.rotation && s.randomDurations;
  function quick(n) {
    const target = new Date(Math.ceil(now.getTime() / 60000) * 60000 + n * 60000);
    setTime(wallTime(target));
    setDate(dayKey(target));
  }
  return (
    <Sheet title="Finish by" close={close}>
      <p>Split the remaining time across unlocked games. The current timer and locked games stay as they are.</p>
      <div className="target-fields">
        <input type="date" aria-label="Target date" min={dayKey(now)} value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="time" aria-label="Target time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      <div className="target-picks">
        {[60, 120, 180, 240].map((n) => (
          <button key={n} onClick={() => quick(n)}>
            +{n / 60}h
          </button>
        ))}
      </div>
      {random ? (
        <Button onClick={() => app.randomConfig(false, s.rerollDurations)}>Turn off random durations to plan</Button>
      ) : plan.error ? (
        <p className="plan-error" role="alert">
          {plan.error}
        </p>
      ) : (
        <>
          <div className="timing-preview">
            {plan.entries.map((x) => (
              <div key={x.id}>
                <Art id={x.id} />
                <span>{app.game(x.id).name}</span>
                {x.locked && <Icon name="lock" size={14} />}
                <b>{span(x.minutes * 60)}</b>
              </div>
            ))}
          </div>
          <p>
            {s.repeat ? 'Repeat is on. This sets one cycle and does not stop playback. ' : ''}Estimated end if{' '}
            {s.paused ? 'resumed' : s.running ? 'continued' : 'started'} now. Pauses and switching can shift the end time.
          </p>
        </>
      )}
      {s.toast?.startsWith('Time changed') && <p role="alert">{s.toast}</p>}
      <footer>
        <Button onClick={close}>Cancel</Button>
        <Button
          kind="primary"
          icon="clock"
          disabled={!!plan.error || random || s.queuePending || !live}
          onClick={() => {
            const latest = planUntil(s, date, time, new Date());
            if (latest.error || latest.minutes !== plan.minutes) return app.toast('Time changed. Review the new durations.');
            app.setState({ queuePending: true });
            post('fitQueue', { minutes: plan.minutes, revision: s.queueRevision, activeId: s.activeQueueId || '' });
            close();
          }}
        >
          Apply timing
        </Button>
      </footer>
    </Sheet>
  );
}
function QueueTools({ app, row, i, current, close }) {
  const s = app.state,
    locked = !!row.locked,
    past = i < current;
  return (
    <div className="track-tools">
      <div>
        {!past && (
          <>
            <Tool
              icon="minus"
              label="Subtract 15 minutes"
              disabled={locked || row.minutes <= 1}
              onClick={() => app.setMinutes(i, Math.max(1, row.minutes - 15))}
            />
            <Minutes label="Track minutes" value={row.minutes} disabled={locked} onCommit={(v) => app.setMinutes(i, v)} /> min
            <Tool
              icon="plus"
              label="Add 15 minutes"
              disabled={locked || row.minutes >= 1440}
              onClick={() => app.setMinutes(i, Math.min(1440, row.minutes + 15))}
            />
            <Tool
              icon={locked ? 'lock' : 'unlock'}
              label={locked ? 'Unlock duration' : 'Lock duration'}
              aria-pressed={locked}
              onClick={() => post('durationLock', { index: i, revision: s.queueRevision, value: !locked })}
            />
          </>
        )}
        <Tool icon="info" label="Game details" onClick={() => app.setState({ detailId: row.id })} />
        <Tool icon="close" label="Close track editor" onClick={close} />
      </div>
      {i > current && (
        <div>
          <button disabled={i === current + 1} onClick={() => app.reorder(i, current + 1)}>
            <Icon name="pin" size={14} />
            {s.rotation ? 'Play next' : 'Play first'}
          </button>
          <Tool icon="up" label="Move earlier" disabled={i <= current + 1} onClick={() => app.reorder(i, i - 1)} />
          <Tool icon="down" label="Move later" disabled={i >= s.queue.length - 1} onClick={() => app.reorder(i, i + 1)} />
          <Tool
            icon="trash"
            label="Remove from queue"
            onClick={() => {
              post('remove', { index: i, revision: s.queueRevision });
              close();
            }}
          />
        </div>
      )}
    </div>
  );
}

// Empty queues can be filled from the user's own catalogue without starting playback.
function Starters({ app, ready }) {
  const s = app.state;
  const plans = useMemo(() => {
    const options = [
      ['Favorites', 'Favorites', 60, 3],
      ['Installed', 'On this PC', 90, 3],
      ['Recent', 'Recently played', 120, 4],
      ['Unplayed', 'Unplayed', 120, 4],
      ['Confirmed', 'Confirmed games', 90, 3],
      ['All games', 'Library mix', 180, 6],
    ];
    const seen = new Set(),
      result = [];
    for (const [source, title, minutes, count] of options) {
      const games = poolFor(app, source).slice(0, count);
      if (games.length < 2) continue;
      const key = games
        .map((g) => g.id)
        .sort()
        .join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ source, title, minutes, games });
      if (result.length === 3) break;
    }
    return result;
  }, [app.games(), s.favorites, s.records]);
  if (!plans.length || ready)
    return (
      <div className={'desk-empty ' + (ready ? 'drop-ready' : '')}>
        <Icon name="queue" size={34} />
        <b>{ready ? 'Drop to add' : 'Start a queue'}</b>
        <span>Drag games here or use the + on a cover. Add two to rotate.</span>
        <Button icon="library" onClick={() => app.go('Library')}>
          Browse library
        </Button>
      </div>
    );
  return (
    <div className="starters">
      <h3>Start with a mix</h3>
      <p>Preview a lineup or drag games here.</p>
      {plans.map((plan) => (
        <button key={plan.source} onClick={() => app.setState({ mixOpen: true, mixSeed: plan })}>
          <span className="starter-covers">
            {plan.games.slice(0, 3).map((g) => (
              <Art key={g.id} id={g.id} />
            ))}
          </span>
          <span>
            <b>{plan.title}</b>
            <small>
              {plan.games.length} games · {span(plan.minutes * 60)}
            </small>
          </span>
          <Icon name="chevron" size={15} />
        </button>
      ))}
    </div>
  );
}
export function Queue({ app, now, drag, begin, end, insert, picked, setPicked }) {
  const s = app.state;
  const [sheet, setSheet] = useState(''),
    [over, setOver] = useState(-1);
  useEffect(() => {
    if (sheet !== 'profiles' && (s.profileConfirm || s.profileRename))
      app.setState({ profileConfirm: null, profileRename: false });
  }, [sheet]);
  const list = useRef(null),
    close = () => setSheet('');
  const { current, rest, total, starts, end: finish } = estimate(s, now);
  const q = s.queue,
    count = q.length;
  const [limit, setLimit] = useState(48);
  const selected = picked ? q.findIndex((r) => r.id === picked) : -1;
  const visible = Math.max(limit, selected + 8, current + 8);
  const random = !s.rotation && s.randomDurations;
  function reveal(i) {
    const node = list.current?.children[i];
    if (!node) return;
    const wrap = list.current;
    const top = node.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
    if (top < 0 || top + node.offsetHeight > wrap.clientHeight) {
      wrap.scrollTo({
        top: wrap.scrollTop + top - (wrap.clientHeight - node.offsetHeight) / 2,
        behavior:
          s.theme.motion && Math.abs(top) < wrap.clientHeight * 3 && !matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'smooth'
            : 'auto',
      });
    }
  }
  useEffect(() => {
    if (s.queueFollow && current >= 0) {
      setPicked(null);
      reveal(current);
    }
  }, [s.activeQueueId, s.queueFollow]);
  useEffect(() => {
    if (picked) {
      if (selected < 0) setPicked(null);
      else reveal(selected);
    }
  }, [picked, selected]);
  function boundary(e) {
    const row = e.target.closest('.desk-track');
    if (!row) return count;
    const bounds = row.getBoundingClientRect();
    return Number(row.dataset.index) + (e.clientY > bounds.top + bounds.height / 2 ? 1 : 0);
  }
  function destination(e) {
    const info = drag.current;
    if (!info || info.rev !== s.queueRevision || info.active !== s.activeQueueId) return -1;
    return dropIndex(count, current, boundary(e), info.from);
  }
  function hover(e) {
    if (!drag.current) return;
    e.preventDefault();
    const to = destination(e);
    e.dataTransfer.dropEffect = to < 0 ? 'none' : drag.current.from === undefined ? 'copy' : 'move';
    setOver(to < 0 ? -1 : boundary(e));
    const scroll = list.current,
      rect = scroll.getBoundingClientRect();
    if (e.clientY < rect.top + 30) scroll.scrollTop -= 16;
    if (e.clientY > rect.bottom - 30) scroll.scrollTop += 16;
  }
  function drop(e) {
    e.preventDefault();
    setOver(-1);
    const to = destination(e),
      info = drag.current;
    if (!info) return;
    if (to >= 0) {
      if (info.from === undefined) insert(info.id, to);
      else app.reorder(info.from, to);
    } else if (info.rev !== s.queueRevision || info.active !== s.activeQueueId) app.toast('Queue changed. Please drag again.');
    end();
  }
  const timeLabel =
    s.paused && s.rotation ? 'If resumed' : s.rotation ? 'Cycle ends' : s.running ? 'Queue length' : 'If started now';
  const toggleRepeat = () => (live ? post('repeat', { value: !s.repeat }) : app.setState({ repeat: !s.repeat }));
  return (
    <aside aria-label="Live queue" className="desk-queue">
      <header>
        <h2>
          Queue <span>{count}</span>
        </h2>
        <Tool label="Smart rotation" icon="mix" onClick={()=>app.setState({tool:'smart'})}/>
        <Tool label="Undo queue change" icon="undo" disabled={!s.canUndo} onClick={() => post('undo')} />
        <Tool label="Redo queue change" icon="redo" disabled={!s.canRedo} onClick={() => post('redo')} />
        <Tool icon="focus" label="Open rotation editor" onClick={() => app.go('Rotation')} />
      </header>
      <div className="queue-sub">
        <button aria-label="Saved queues" onClick={() => setSheet('profiles')}>
          <Icon name="bookmark" size={15} /> Saved queues
        </button>
        <button
          aria-label={!count && !s.running ? 'Create a custom mix' : 'Quick mix'}
          disabled={s.queuePending || !app.games().length}
          onClick={() => app.setState({ mixOpen: true })}
        >
          <Icon name="shuffle" size={15} /> Quick mix
        </button>
        <Tool label="Repeat rotation" icon="repeat" onClick={toggleRepeat} aria-pressed={s.repeat} />
      </div>
      <div
        className="desk-tracks"
        ref={list}
        onDragOver={hover}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOver(-1);
        }}
        onDrop={drop}
        onScroll={(e) => {
          const n = e.currentTarget;
          if (visible < count && n.scrollHeight - n.scrollTop - n.clientHeight < 160) setLimit(visible + 48);
        }}
      >
        {q.slice(0, visible).map((row, i) => {
          const active = i === current,
            done = i < current,
            open = picked === row.id;
          const title = app.game(row.id).name,
            canDrag = i > current && !open;
          const status = active
            ? s.paused
              ? 'Paused'
              : 'Playing'
            : done
              ? 'Played'
              : s.running && !s.rotation
                ? 'Queued'
                : i === current + 1
                  ? current >= 0
                    ? 'Up next'
                    : 'First'
                  : random
                    ? 'Random start'
                    : relative(starts[i], now);
          return (
            <div
              className={
                'desk-track' +
                (active ? ' active' : done ? ' done' : '') +
                (open ? ' expanded' : '') +
                (drag.current && over === i ? ' before' : '') +
                (drag.current && i === count - 1 && over === count ? ' after' : '')
              }
              key={row.id}
              data-index={i}
              aria-current={active ? 'step' : undefined}
              draggable={canDrag}
              onDragStart={(e) => begin(e, row.id, i)}
              onDragEnd={() => {
                setOver(-1);
                end();
              }}
            >
              <button
                className="track-hit"
                title={title + ' · Edit track'}
                aria-label={'Edit track · ' + title}
                aria-expanded={open}
                onClick={() => setPicked(open ? null : row.id)}
              >
                <span className="track-number">
                  {active ? (
                    <Meter s={s} />
                  ) : done ? (
                    <Icon name="check" size={15} />
                  ) : (
                    <>
                      <span>{two(i + 1)}</span>
                      <Icon name="grip" size={16} />
                    </>
                  )}
                </span>
                <Art id={row.id} />
                <span className="track-title">
                  <b>{title}</b>
                  <small>
                    {status}
                    {i === current + 1 && current >= 0 && !s.paused && ' · ' + relative(starts[i], now)}
                  </small>
                </span>
                <span className="track-duration">
                  {row.locked && <Icon name="lock" size={12} />}
                  {active ? span(s.remaining) : random && !row.locked ? 'Auto' : span(row.minutes * 60)}
                </span>
              </button>
              {active && (
                <div className="track-progress">
                  <i style={{ width: pct(s) + '%' }} />
                </div>
              )}
              {open && <QueueTools app={app} row={row} i={i} current={current} close={() => setPicked(null)} />}
            </div>
          );
        })}
        {visible < count && (
          <Button className="load-prints" onClick={() => setLimit(visible + 48)}>
            Show more
          </Button>
        )}
        {!count && <Starters app={app} ready={!!drag.current && over === 0} />}
      </div>
      <footer>
        {count > 0 && (
          <>
            <div className="cycle-label">
              <span>{random ? 'Random durations' : timeLabel}</span>
              <b>{random ? 'On start' : s.running && !s.rotation ? span(total) : relative(finish, now)}</b>
            </div>
            {!random && (
              <div className="cycle-map" aria-hidden="true">
                {q.slice(0, 100).map((r, i) => (
                  <i
                    key={r.id}
                    className={i === current ? 'active' : i < current ? 'done' : ''}
                    style={{ flex: r.minutes }}
                    title={app.game(r.id).name + ' · ' + span(r.minutes * 60)}
                  />
                ))}
                {q.length > 100 && <i style={{ flex: q.slice(100).reduce((n, x) => n + x.minutes, 0) }} />}
              </div>
            )}
            <div className="cycle-actions">
              <button
                onClick={() => setSheet('timing')}
                disabled={count < 2}
                title={count < 2 ? 'Queue at least two games' : 'Fit upcoming durations to a time'}
              >
                <Icon name="clock" size={16} />
                Finish by
              </button>
              {s.rotation && (
                <button
                  className="locate"
                  aria-label="Find current game"
                  onClick={() => {
                    setPicked(null);
                    reveal(current);
                  }}
                >
                  <Icon name="waveform" size={15} />
                </button>
              )}
              <small>{random ? 'Variable' : span(rest) + (s.rotation ? ' left' : ' total')}</small>
            </div>
          </>
        )}
        {!count && (
          <button className="empty-config" onClick={() => app.go('Rotation')}>
            <Icon name="sliders" size={16} />
            Default duration · {span(s.defaultMinutes * 60)}
          </button>
        )}
      </footer>
      {sheet === 'profiles' && (
        <Sheet title="Saved queues" close={close}>
          {s.toast && (
            <p className="profile-toast" role="status">
              {s.toast}
            </p>
          )}
          <SavedQueues state={s} onAction={app.profileAction} onChange={(v) => app.setState(v)} />
        </Sheet>
      )}
      {sheet === 'timing' && <Deadline app={app} now={now} close={close} />}
    </aside>
  );
}

export function Studio({ app }) {
  const s = app.state,
    desk = useRef(null),
    drag = useRef(null),
    [picked, setPicked] = useState(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (s.mini) return;
    const update = () => setNow(new Date());
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [s.mini]);
  const [width, setWidth] = useState(() => {
    try {
      return Number(localStorage.getItem('activity-queue-width')) || 0;
    } catch {
      return 0;
    }
  });
  function resize(n) {
    const w = n ? Math.max(292, Math.min(510, desk.current.clientWidth - 485, n)) : 0;
    setWidth(w);
    try {
      localStorage.setItem('activity-queue-width', String(w));
    } catch {
      app.toast('Could not save queue width.');
    }
  }
  function begin(e, id, from) {
    if (!e.currentTarget.draggable) {
      e.preventDefault();
      return;
    }
    drag.current = { id, from, rev: s.queueRevision, active: s.activeQueueId };
    e.dataTransfer.setData('text/plain', app.game(id).name);
    e.dataTransfer.effectAllowed = from === undefined ? 'copy' : 'move';
    desk.current.classList.add('arranging');
  }
  function end() {
    drag.current = null;
    desk.current?.classList.remove('arranging');
  }
  function insert(id, at) {
    if (!live) return app.add(id);
    if (s.queuePending) return;
    app.setState({ queuePending: true });
    post('insert', { id, at, minutes: s.defaultMinutes, revision: s.queueRevision, activeId: s.activeQueueId || '' });
  }
  return (
    <div className="desk" ref={desk} style={width ? { '--queue-width': width + 'px' } : {}}>
      <div className="desk-center">
        <Player app={app} />
        <Shelf app={app} begin={begin} end={end} insert={insert} inspect={setPicked} />
        <div className="desk-foot">
          <Performance app={app} />
          <button title="Session history" onClick={() => app.go('History')}>
            <Icon name="history" size={15} />
            {span(s.stats.hours * 3600)} this week
            <Icon name="chevron" size={14} />
          </button>
        </div>
      </div>
      <div
        className="desk-divider"
        role="separator"
        tabIndex={0}
        aria-label="Resize queue"
        aria-orientation="vertical"
        title="Drag to resize · Double-click to reset"
        aria-valuenow={Math.max(292, Math.min(510, width || Math.round(innerWidth * 0.27)))}
        aria-valuemin={292}
        aria-valuemax={510}
        onPointerDown={(e) => {
          if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            resize(Math.round(desk.current.getBoundingClientRect().right - e.clientX));
        }}
        onDoubleClick={() => resize(0)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            resize(e.currentTarget.nextSibling.offsetWidth + (e.key === 'ArrowLeft' ? 20 : -20));
          }
          if (e.key === 'Home') resize(0);
        }}
      />
      <Queue app={app} now={now} drag={drag} begin={begin} end={end} insert={insert} picked={picked} setPicked={setPicked} />
    </div>
  );
}
