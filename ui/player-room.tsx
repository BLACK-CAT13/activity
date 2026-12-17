import React, { useMemo, useState, useRef, useEffect, useDeferredValue } from 'react';
import { Art, Icon, Button, live, post } from './elements';
import { IllustratedCover } from './covers';
import { shelfItems } from './console';
import { Sheet, Deadline } from './desk';
import { Minutes, pauseText } from './sessions';
import { clock, span, rotationTime } from './studio-model';
import { fuzzyScore } from './fuzzy';

const pad = (v) => String(v).padStart(2, '0');
const wrap = (n, len) => ((n % len) + len) % len;
const request = (s, id) => ({ id, revision: s.queueRevision, activeId: s.activeQueueId || '' });
const blocked = (s) => s.startPending || s.queuePending || s.cleanupBlocked;
const timerActive = (s) => s.running && s.stopPolicy && s.stopPolicy !== 'off';
const timerEnds = (s, i) => s.stopPolicy === 'game' || (s.stopPolicy === 'cycle' && i === s.queue.length - 1);
const toTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
// Real game icons and landscape headers must never replace a chosen
// illustration after the native cache responds. Use one source for both layers.
function Cover({ app, id, poster = false }) {
  return app.state.theme.playerCovers === 'Originals' ? (
    <Art key={id} id={id} poster={poster} />
  ) : (
    <IllustratedCover game={app.game(id)} />
  );
}
function Round({ label, icon, size = 19, children, className = '', ...props }) {
  return (
    <button type="button" className={'round-key ' + className} title={label} aria-label={label} {...props}>
      {icon && <Icon name={icon} size={size} />}
      {children}
    </button>
  );
}
function Waves({ moving }) {
  return (
    <span aria-hidden="true" className={'meter-bars' + (moving ? ' moving' : '')}>
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

function insert(app, id, at) {
  const s = app.state;
  if (!live) return app.add(id);
  app.setState({ queuePending: true });
  post('insert', { ...request(s, id), at, minutes: s.defaultMinutes });
}
function startHere(app, id) {
  const s = app.state;
  if (blocked(s)) return;
  if (s.running) {
    if (!s.paused && s.rotation) post('jump', request(s, id));
  } else if (s.queue.length > 1 && s.queue.some((g) => g.id === id)) {
    if (id === s.queue[0].id || !live) return app.rotate();
    app.setState({ startPending: true });
    post('rotateFrom', request(s, id));
  } else app.start(id);
}

function useCountdown(s) {
  const [now, update] = useState(Date.now);
  useEffect(() => {
    if (!s.stopAtUtc) return;
    update(Date.now());
    const t = setInterval(() => update(Date.now()), 1000);
    return () => clearInterval(t);
  }, [s.stopAtUtc]);
  return s.stopPolicy === 'after' && s.stopAtUtc != null ? Math.max(0, Math.ceil((s.stopAtUtc - now) / 1000)) : null;
}
function TimerLabel({ s, countdown }) {
  if (countdown !== null) return <>{clock(countdown)}</>;
  return <>{s.stopPolicy === 'game' ? 'After game' : s.stopPolicy === 'cycle' ? 'After cycle' : 'Timer'}</>;
}
function TimerSheet({ app, close }) {
  const s = app.state;
  const [mins, set] = useState(s.playerSheet === 'timer15' ? 15 : 30);
  const valid = Number.isInteger(+mins) && +mins >= 1 && +mins <= 1440;
  function apply(mode) {
    post('sessionTimer', { id: s.current, revision: s.queueRevision, mode, ...(mode === 'after' ? { minutes: +mins } : {}) });
    close();
  }
  return (
    <Sheet title="Session timer" close={close}>
      <div className="sleep-sheet">
        {timerActive(s) && (
          <div className="sleep-summary">
            <Icon name="moon" />
            <b>
              Stopping{' '}
              {s.stopAtUtc ? 'at ' + toTime(s.stopAtUtc) : s.stopPolicy === 'game' ? 'after this game' : 'after this cycle'}
            </b>
            <Button onClick={() => apply('off')}>Cancel timer</Button>
          </div>
        )}
        <p>Choose when Activity stops this session. The countdown continues while paused or minimized.</p>
        <div className="sleep-presets">
          {[15, 30, 60, 90].map((n) => (
            <button key={n} onClick={() => set(n)} aria-pressed={+mins === n}>
              {n} min
            </button>
          ))}
        </div>
        <form
          className="sleep-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) apply('after');
          }}
        >
          <label>
            <input
              type="number"
              autoComplete="off"
              aria-label="Stop after minutes"
              min={1}
              max={1440}
              step={1}
              value={mins}
              onChange={(e) => set(e.target.value)}
            />{' '}
            minutes
          </label>
          <button className="btn primary" type="submit" disabled={!valid}>
            Set timer
          </button>
        </form>
        <p>
          {valid
            ? 'Stops at ' +
              toTime(Date.now() + 60000 * Number(mins)) +
              (+mins >= 1440 || new Date(Date.now() + 60000 * Number(mins)).getDate() !== new Date().getDate()
                ? ' tomorrow'
                : ' today') +
              '.'
            : 'Enter a whole number from 1 to 1,440.'}
        </p>
        {s.rotation && (
          <div className="stop-points">
            <button aria-label="After this game" aria-describedby="timer-game-hint" onClick={() => apply('game')}>
              <Icon name="next" />
              <span>
                <b>After this game</b>
                <small id="timer-game-hint">Stop when the current timer ends or you skip.</small>
              </span>
              <Icon name="chevron" />
            </button>
            <button aria-label="After this cycle" aria-describedby="timer-cycle-hint" onClick={() => apply('cycle')}>
              <Icon name="repeat" />
              <span>
                <b>After this cycle</b>
                <small id="timer-cycle-hint">Finish the queue once. Keep your repeat setting.</small>
              </span>
              <Icon name="chevron" />
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
function ResultsRow({ app, g, sub, children, onClick, label, active }) {
  return (
    <div className={'find-row' + (active ? ' focus-row' : '')}>
      <button className="find-title" onClick={onClick} aria-label={label + ' ' + g.name}>
        <Cover app={app} id={g.id} />
        <span>
          <b title={g.name}>{g.name}</b>
          <small>{sub}</small>
        </span>
      </button>
      {children}
    </div>
  );
}
function Finder({ app, close, select }) {
  const s = app.state,
    catalog = app.games(),
    { current } = rotationTime(s);
  const [text, search] = useState(''),
    q = useDeferredValue(text.trim()),
    [tab, setTab] = useState('All games'),
    [count, show] = useState(30);
  const rows = useMemo(() => {
    let source = catalog;
    if (tab === 'Favorites') source = s.favorites.filter(app.known).map(app.game);
    if (tab === 'Recent')
      source = s.records
        .map((x) => x.id)
        .filter(app.known)
        .map(app.game);
    const hits = q
      ? source
          .map((g) => [g, fuzzyScore(g, q)])
          .filter((x) => x[1] > 0)
          .sort((a, b) => b[1] - a[1])
          .map((x) => x[0])
      : source;
    return app.unique(hits);
  }, [catalog, tab, s.favorites, s.records, q]);
  const queued = new Map(s.queue.map((g, i) => [app.appId(g.id), i]));
  const field = useRef(null);
  useEffect(() => {
    field.current?.focus();
  }, []);
  return (
    <Sheet title="Find a game" close={close}>
      <div className="player-search">
        <label className="game-find">
          <Icon name="search" />
          <input
            ref={field}
            type="search"
            placeholder="Search by title, genre or year"
            aria-label="Search all games"
            value={text}
            onChange={(e) => {
              search(e.target.value);
              show(30);
            }}
          />
        </label>
        <div className="search-tabs">
          {['All games', 'Favorites', 'Recent'].map((a) => (
            <button
              key={a}
              aria-pressed={tab === a}
              onClick={() => {
                setTab(a);
                show(30);
              }}
            >
              {a}
            </button>
          ))}
          <small>{rows.length.toLocaleString()} found</small>
        </div>
        <div className="found-list" key={tab + '-' + q} aria-busy={q !== text.trim()}>
          {!rows.length && (
            <p>
              {q
                ? 'No matches. Try a shorter name.'
                : tab === 'Favorites'
                  ? 'Use the heart on a game to save it here.'
                  : tab === 'Recent'
                    ? 'Your recent sessions will appear here.'
                    : s.catalogueStatus}
            </p>
          )}
          {rows.slice(0, count).map((g) => {
            const i = queued.get(app.appId(g.id)),
              id = i != null ? s.queue[i].id : g.id,
              active = id === s.current;
            return (
              <ResultsRow
                app={app}
                key={g.id}
                g={g}
                active={active}
                label="Preview"
                onClick={() => select(id)}
                sub={
                  active
                    ? 'Current session'
                    : i != null
                      ? 'In queue · ' + pad(i + 1)
                      : [g.genre, g.year, g.status === 'Failed' && 'Failed'].filter(Boolean).join(' · ') || g.status
                }
              >
                {i == null ? (
                  <>
                    {s.rotation && !timerEnds(s, current) && (
                      <Round
                        icon="next"
                        label={'Play ' + g.name + ' next'}
                        disabled={blocked(s)}
                        onClick={() => insert(app, id, current + 1)}
                      />
                    )}
                    <Round
                      label={'Add ' + g.name + ' to queue'}
                      icon="plus"
                      disabled={blocked(s)}
                      onClick={() => insert(app, id, s.queue.length)}
                    />
                  </>
                ) : (
                  <Round label={'Show ' + g.name + ' in player'} icon="check" onClick={() => select(id)} />
                )}
              </ResultsRow>
            );
          })}
          {rows.length > count && <Button onClick={() => show(count + 30)}>Show more</Button>}
        </div>
        <footer>
          {s.toast && <span role="status">{s.toast}</span>}
          <Button icon="queue" onClick={() => app.setState({ playerSheet: 'queue' })}>
            View queue ({s.queue.length})
          </Button>
          <Button kind="primary" onClick={close}>
            Done
          </Button>
        </footer>
      </div>
    </Sheet>
  );
}

function Lineup({ app, select, close, open }) {
  const s = app.state,
    { current, rest, total } = rotationTime(s);
  const list = useRef(null);
  const [filter, search] = useState('');
  const rows = s.queue
    .map((x, i) => ({ x, i, g: app.game(x.id) }))
    .filter(({ g }) => !filter.trim() || fuzzyScore(g, filter) > 0);
  useEffect(() => {
    list.current?.querySelector('.focus-row')?.scrollIntoView({ block: 'center' });
  }, [s.activeQueueId, filter]);
  return (
    <Sheet title="Play queue" close={close}>
      <div className="player-search">
        <div className="lineup-info">
          <span>
            {s.queue.length} {s.queue.length === 1 ? 'game' : 'games'} · {span(current < 0 ? total : rest)}{' '}
            {current < 0 ? 'total' : 'left in cycle'}
          </span>
          <Round
            icon="undo"
            label="Undo"
            disabled={!s.canUndo || blocked(s)}
            onClick={() => post('undo', { revision: s.queueRevision })}
          />
          <Round
            icon="redo"
            label="Redo"
            disabled={!s.canRedo || blocked(s)}
            onClick={() => post('redo', { revision: s.queueRevision })}
          />
          <Button icon="plus" onClick={() => open('find')}>
            Add games
          </Button>
        </div>
        {(s.queue.length > 7 || filter) && (
          <label className="game-find">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Filter play queue"
              value={filter}
              placeholder="Find in queue"
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        <div className="found-list play-list" ref={list}>
          {!rows.length && (
            <p>{s.queue.length ? 'No games match this filter.' : 'Add games from your library or create a Quick mix.'}</p>
          )}
          {rows.map(({ x, i, g }) => (
            <ResultsRow
              app={app}
              g={g}
              label="Preview"
              key={x.id}
              active={i === current}
              onClick={() => select(x.id)}
              sub={
                pad(i + 1) +
                ' · ' +
                (i < current
                  ? 'Earlier'
                  : i === current
                    ? s.paused
                      ? 'Paused'
                      : 'Now playing'
                    : i === current + 1
                      ? current < 0
                        ? 'First'
                        : 'Up next'
                      : 'Queued')
              }
            >
              {x.locked && <Icon name="lock" size={15} />}
              <Minutes
                value={x.minutes}
                label={'Minutes for ' + g.name}
                disabled={x.locked || i < current || blocked(s)}
                onCommit={(v) => app.setMinutes(i, v)}
              />
              <small>min</small>
              <Round
                label={'Move ' + g.name + ' to next'}
                icon="next"
                disabled={i <= current + 1 || blocked(s)}
                onClick={() => app.reorder(i, current + 1)}
              />
              <Round
                label={'Remove ' + g.name}
                icon="close"
                disabled={i <= current || blocked(s)}
                onClick={() => post('remove', { index: i, revision: s.queueRevision })}
              />
            </ResultsRow>
          ))}
        </div>
        {s.toast && (
          <div role="status" className="queue-note">
            {s.toast}
          </div>
        )}
        <footer>
          <Button icon="mix" onClick={() => app.setState({ playerSheet: null, mixOpen: true })}>
            Quick mix
          </Button>
          <Button icon="clock" onClick={() => open('deadline')} disabled={!s.queue.length}>
            Finish by
          </Button>
          <Button icon="studio" kind="primary" onClick={() => app.setState({ playerSheet: null, studio: true })}>
            Edit in Studio
          </Button>
        </footer>
      </div>
    </Sheet>
  );
}

// Keep the physical deck small even when the queue has hundreds of entries.
// Carousel focus is local. Only the explicit transport actions contact the worker.
function Deck({ app, rows, focus, choose, inspect }) {
  const s = app.state,
    count = rows.length,
    stage = useRef(null),
    drag = useRef(null),
    ignore = useRef(false),
    scroll = useRef({ sum: 0, until: 0 });
  const browse = (n) => {
    if (count > 1) choose(rows[wrap(focus + n, count)].id);
  };
  const visible = [];
  for (let n = -Math.min(2, Math.floor((count - 1) / 2)); n <= Math.min(2, Math.floor(count / 2)); n++) {
    const index = wrap(focus + n, count),
      x = rows[index],
      g = app.game(x.id);
    visible.push({ g, x, n, index });
  }
  function move(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 7 && !ignore.current) {
      ignore.current = true;
      stage.current?.setPointerCapture(e.pointerId);
    }
    if (ignore.current) stage.current.style.setProperty('--drag', Math.min(65, Math.max(-65, dx / 2)) + 'px');
  }
  function release(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pid) return;
    drag.current = null;
    stage.current.style.removeProperty('--drag');
    const dx = d.x - e.clientX;
    if (e.type === 'pointerup' && Math.abs(dx) > 35) browse(dx > 0 ? 1 : -1);
  }
  return (
    <section
      className="collection-stage"
      ref={stage}
      aria-label="Game covers"
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          stage.current.focus({ preventScroll: true });
          browse(e.key === 'ArrowLeft' ? -1 : 1);
        } else if (e.target === stage.current && e.key === 'Enter') inspect();
      }}
      onWheel={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = performance.now(),
          d = scroll.current;
        if (t < d.until) return;
        if (t > d.until + 300) d.sum = 0;
        const v = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        d.sum += v * (e.deltaMode ? 30 : 1);
        if (Math.abs(d.sum) > 36) {
          browse(Math.sign(d.sum));
          d.until = t + 320;
          d.sum = 0;
        } else d.until = t;
      }}
      onPointerDown={(e) => {
        if (e.button === 0 && e.isPrimary) {
          ignore.current = false;
          drag.current = { pid: e.pointerId, x: e.clientX };
        }
      }}
      onClickCapture={(e) => {
        if (ignore.current && e.detail) {
          e.stopPropagation();
          ignore.current = false;
        }
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="case-rack">
        {visible.map(({ g, n, x, index }) => {
          const active = s.running && s.current === x.id,
            first = !n;
          const label = (first ? 'Details for ' : 'Preview ') + g.name;
          return (
            <button
              key={x.id}
              type="button"
              className="game-case"
              data-offset={n}
              aria-current={first || undefined}
              aria-label={label}
              title={label}
              onClick={() => (first ? inspect() : choose(x.id))}
            >
              <div className="case-cover">
                <Cover app={app} id={x.id} poster />
                <div className="case-print">
                  <b>{g.name}</b>
                  <span>
                    {active ? (s.paused ? 'Paused' : 'Now playing') : x.minutes ? span(x.minutes * 60) : g.genre || g.status}
                  </span>
                </div>
                {first && (
                  <span className="case-badge">
                    {active ? <Waves moving={!s.paused} /> : <Icon name={x.minutes ? 'queue' : 'game'} size={16} />}
                    {active
                      ? s.paused
                        ? 'Paused'
                        : 'Now playing'
                      : s.running
                        ? 'Preview' + (x.minutes ? ' · ' + span(x.minutes * 60) : '')
                        : s.endedByTimer && index === 0
                          ? 'Timer ended'
                          : s.queueFinished && index === 0
                            ? 'Finished'
                            : !x.minutes
                              ? 'Explore'
                              : index === 0
                                ? 'Up first'
                                : 'In queue'}
                  </span>
                )}
                <span className="case-gloss" />
              </div>
            </button>
          );
        })}
      </div>
      {count > 1 && (
        <>
          <Round className="browse-back" icon="left" size={22} label="Browse previous game" onClick={() => browse(-1)} />
          <Round className="browse-forward" icon="chevron" size={22} label="Browse next game" onClick={() => browse(1)} />
        </>
      )}
      {!count && (
        <div className="empty-deck">
          <Icon name="library" size={52} />
          <p>{s.catalogueStatus || 'Getting your library ready'}</p>
          <Button icon="library" onClick={() => app.go('Library')}>
            Browse library
          </Button>
        </div>
      )}
    </section>
  );
}
// Inspect the schedule in proportion to each game's duration. This control can
// change the cover in focus. It cannot change the host clock or seek a worker.
function CycleStrip({ app, id, choose }) {
  const s = app.state,
    { current, total, rest } = rotationTime(s);
  const [tip, hover] = useState(-1);
  const drag = useRef(null);
  const cells = useMemo(() => {
    let cursor = 0;
    return s.queue.map((x, i) => {
      const start = cursor;
      cursor += x.minutes * 60;
      return { start, end: cursor, id: x.id, index: i };
    });
  }, [s.queue]);
  const activeIndex = Math.max(
    0,
    cells.findIndex((x) => x.id === id),
  );
  const pos = tip >= 0 && tip < cells.length ? tip : activeIndex;
  const item = cells[pos],
    g = app.game(item.id);
  const pct = (v) => (v / total) * 100 + '%';
  const label = pad(pos + 1) + ' · ' + g.name;
  const random = !s.rotation && s.randomDurations;
  const startsIn = item.start - (total - rest);
  const afterTimer =
    (s.stopPolicy === 'game' && pos > current) || (s.stopAtUtc && pos > current && Date.now() + startsIn * 1000 >= s.stopAtUtc);
  const detail =
    span(item.end - item.start) +
    ' · ' +
    (pos === current
      ? 'Current game'
      : pos < current
        ? 'Earlier in cycle'
        : random
          ? 'Randomized at start'
          : afterTimer
            ? 'Past stop time'
            : (s.paused ? 'If resumed at once, ' : 'Est. ') + toTime(Date.now() + startsIn * 1000));
  function at(e) {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const time = ((e.clientX - left) * total) / width;
    const n = cells.findIndex((x) => time < x.end);
    return n < 0 ? cells.length - 1 : n;
  }
  function move(e) {
    const n = at(e);
    hover(n);
    if (drag.current === e.pointerId) choose(cells[n].id);
  }
  return (
    <div
      className="cycle-strip"
      role="slider"
      tabIndex={0}
      aria-label="Preview cycle by time"
      aria-valuemin={1}
      aria-valuemax={cells.length}
      aria-valuenow={activeIndex + 1}
      aria-valuetext={app.game(cells[activeIndex].id).name}
      onKeyDown={(e) => {
        let n = {
          ArrowLeft: activeIndex - 1,
          ArrowDown: activeIndex - 1,
          ArrowRight: activeIndex + 1,
          ArrowUp: activeIndex + 1,
          Home: 0,
          End: cells.length - 1,
        }[e.key];
        if (n == null) return;
        e.preventDefault();
        n = Math.min(cells.length - 1, Math.max(0, n));
        hover(n);
        choose(cells[n].id);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = e.pointerId;
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerLeave={() => {
        if (drag.current == null) hover(-1);
      }}
      onBlur={() => hover(-1)}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) hover(activeIndex);
      }}
    >
      <div className="cycle-ruler" style={{ '--played': pct(total - rest) }}>
        {cells.length <= 80 && cells.map((x) => <i key={x.id} style={{ left: pct(x.end) }} />)}
        <b style={{ left: pct(item.start), width: pct(item.end - item.start) }} />
      </div>
      {tip >= 0 && (
        <div className="cycle-tip" style={{ left: pct((item.start + item.end) / 2) }}>
          <Cover app={app} id={item.id} />
          <div>
            <b>{label}</b>
            <small>{detail}</small>
          </div>
        </div>
      )}
    </div>
  );
}
function TimeRail({ app, id, choose }) {
  const s = app.state,
    { rest, total } = rotationTime(s);
  const [cycle, toggle] = useState(false);
  const progress = s.duration > 0 ? Math.max(0, Math.min(100, (s.elapsed / s.duration) * 100)) : 0;
  const schedule = cycle || !s.running;
  return (
    <div className="play-progress">
      {s.running && (
        <button
          className="rail-mode"
          title={cycle ? 'Show game progress' : 'Explore cycle by time'}
          aria-label={cycle ? 'Show game progress' : 'Explore cycle by time'}
          aria-pressed={cycle}
          onClick={() => toggle(!cycle)}
        >
          <Icon name={cycle ? 'clock' : 'layers'} size={16} />
        </button>
      )}
      {schedule ? (
        <>
          <time>{s.running ? 'Cycle' : 'Timing'}</time>
          <CycleStrip app={app} id={id} choose={choose} />
          <time>{!s.rotation && s.randomDurations ? 'Random' : s.running ? span(rest) + ' left' : span(total)}</time>
        </>
      ) : (
        <>
          <time title="Elapsed">{clock(s.elapsed)}</time>
          <div
            className="time-tape"
            role="progressbar"
            aria-label="Game progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            aria-valuetext={clock(s.remaining) + ' left'}
            style={{ '--played': progress + '%' }}
          >
            <i />
            <b />
          </div>
          <time title="Remaining">−{clock(s.remaining)}</time>
        </>
      )}
    </div>
  );
}

// For open-ended playback the ruler indicates minutes in the current hour.
// It never invents a duration. A real stop timer replaces the hour ruler.
function SoloRail({ s, countdown, open }) {
  const elapsed = Math.max(0, s.elapsed || 0);
  const openEnded = countdown == null;
  const amount = openEnded ? (elapsed % 3600) / 3600 : elapsed / Math.max(1, elapsed + countdown);
  const hint = openEnded
    ? 'Minutes in the current hour. No time limit.'
    : 'Elapsed session time and time left on the stop timer';
  return (
    <div className="play-progress solo-progress">
      <button
        type="button"
        className="rail-mode"
        title="Set a stop time"
        aria-label="Set a stop time"
        onClick={() => open('timer')}
      >
        <Icon name="clock" size={16} />
      </button>
      <time title="Elapsed">{clock(elapsed)}</time>
      <div className="time-tape" title={hint} role="img" aria-label={hint} style={{ '--played': amount * 100 + '%' }}>
        <i />
        <b />
      </div>
      <time title={hint}>{openEnded ? 'Solo · No limit' : '−' + clock(countdown)}</time>
    </div>
  );
}
function Dock({ app, id, open, choose, rows, focus }) {
  const s = app.state,
    { current, total } = rotationTime(s);
  const running = s.running,
    timed = running && current >= 0,
    paused = s.paused,
    editing = blocked(s),
    len = s.queue.length;
  const countdown = useCountdown(s);
  const stopNext = timerEnds(s, current) || len === 1 || (!s.repeat && current === len - 1);
  const next = timed && !stopNext ? s.queue[(current + 1) % len] : null;
  const startLabel =
    !!id && len > 1 && s.queue.some((x) => x.id === id)
      ? s.queue[0].id === id
        ? 'Start rotation'
        : 'Play from here'
      : 'Start solo';
  const active = s.queue[current],
    armed = timerActive(s),
    limited = timerEnds(s, current),
    autoPaused = s.paused && !s.manualPaused;
  const name = running ? (s.paused ? 'Resume' : 'Pause') : startLabel;
  const prev = timed && len > 1 && (current > 0 || s.repeat) ? s.queue[wrap(current - 1, len)] : null;
  const canRotate = !running && startLabel !== 'Start solo';
  const isAway = running && id !== s.current;
  const play = () => {
    if (running) live ? post('pause') : app.setState({ paused: !s.paused, manualPaused: !s.paused });
    else startHere(app, id);
  };
  return (
    <section className="player-dock" aria-label="Playback">
      {timed || canRotate ? (
        <TimeRail app={app} id={id} choose={choose} />
      ) : running ? (
        <SoloRail s={s} countdown={countdown} open={open} />
      ) : (
        <div className="dock-note">
          {!id
            ? 'Browse the library to choose a title'
            : len === 1
              ? 'Queue one more game to start a rotation'
              : 'Play this title or build a queue'}
        </div>
      )}
      <div className="control-strip">
        <div className="dock-wing">
          <button className="room-queue" type="button" onClick={() => open('queue')} aria-label="Open play queue">
            <span>
              <Icon name="queue" size={22} />
            </span>
            <span>
              <b>
                Queue <em>{timed ? pad(current + 1) + ' / ' + pad(len) : len || ''}</em>
              </b>
              <small>
                {timed
                  ? next
                    ? 'Next · ' + app.game(next.id).name
                    : 'Last game'
                  : len
                    ? canRotate
                      ? 'Edit lineup'
                      : span(total) + ' in queue'
                    : 'Add games'}
              </small>
            </span>
          </button>
        </div>
        <div className="deck-controls">
          {timed || canRotate ? (
            <Round
              icon="shuffle"
              label="Shuffle upcoming"
              disabled={editing || len - current - 1 < 2}
              onClick={() => post('shuffle', { revision: s.queueRevision })}
            />
          ) : running ? (
            <Round label="Quick mix" icon="mix" onClick={() => app.setState({ mixOpen: true })} />
          ) : null}
          {running && !timed && (
            <Round
              className="skip-key"
              label="Preview previous cover"
              icon="rewind"
              size={23}
              disabled={rows.length < 2}
              onClick={() => choose(rows[wrap(focus - 1, rows.length)].id)}
            />
          )}
          {timed && (
            <Round
              className="skip-key"
              label="Previous game"
              icon="rewind"
              size={23}
              disabled={editing || !prev || paused || limited}
              onClick={() => startHere(app, prev.id)}
            />
          )}
          <Round
            className={running ? 'main-key' : 'main-key launch-label'}
            label={name}
            icon={!running || paused ? 'play' : 'pause'}
            size={28}
            disabled={editing || (!running && !id) || autoPaused}
            onClick={play}
          >
            {!running && <span>{name}</span>}
          </Round>
          {running && !timed && (
            <Round
              className="skip-key"
              label="Preview next cover"
              icon="next"
              size={23}
              disabled={rows.length < 2}
              onClick={() => choose(rows[wrap(focus + 1, rows.length)].id)}
            />
          )}
          {timed && (
            <Round
              className="skip-key"
              label={stopNext ? 'Finish session' : 'Next'}
              icon="next"
              size={23}
              disabled={paused || editing}
              onClick={() => app.next()}
            />
          )}
          {timed || canRotate ? (
            <Round
              label="Repeat queue"
              icon="repeat"
              aria-pressed={!!s.repeat}
              disabled={editing}
              onClick={() => post('repeat', { value: !s.repeat })}
            />
          ) : running ? (
            <Round icon="search" label="Browse catalogue" onClick={() => open('find')} />
          ) : null}
        </div>
        <div className="dock-wing dock-right">
          {running ? (
            <>
              {!timed && !armed && (
                <Round className="extend-key" label="Set a 15-minute stop timer" onClick={() => open('timer15')}>
                  15 min
                </Round>
              )}
              {timed && !armed && (
                <Round
                  className="extend-key"
                  disabled={active.locked || active.minutes > 1425 || editing}
                  label={active.locked ? 'Duration locked' : 'Extend by 15 minutes'}
                  onClick={() => app.setMinutes(current, active.minutes + 15)}
                >
                  +15
                </Round>
              )}
              <Round
                icon="moon"
                className="sleep-key"
                label="Session timer"
                aria-pressed={!!armed}
                onClick={() => open('timer')}
              >
                <span>{timed ? <TimerLabel s={s} countdown={countdown} /> : armed ? 'Edit timer' : 'Timer'}</span>
              </Round>
              <Round
                className="stop-key"
                icon="stop"
                size={21}
                label="Stop"
                onClick={() => (live ? post('stop') : app.setState({ running: false, current: null }))}
              />
            </>
          ) : (
            <>
              <Round icon="search" label="Search for a game" onClick={() => open('find')} />
              <Round className="sleep-key" icon="mix" label="Create quick mix" onClick={() => app.setState({ mixOpen: true })}>
                <span>Quick mix</span>
              </Round>
            </>
          )}
        </div>
      </div>
      {isAway && (
        <button className="return-live" onClick={() => choose(null)} title={app.game(s.current).name}>
          <Waves moving={!s.paused} />
          <b>{s.paused ? 'Paused' : 'Playing'}</b>
          <span>{app.game(s.current).name}</span>
          <Icon name="undo" size={15} />
        </button>
      )}
    </section>
  );
}

export function PlayRoom({ app }) {
  const s = app.state,
    catalog = app.games(),
    { current } = rotationTime(s);
  const [preview, previewGame] = useState(null);
  const open = (playerSheet) => app.setState({ playerSheet }),
    close = () => open(null);
  const choose = (id) => previewGame(id === s.current ? null : id);
  const select = (id) => {
    choose(id);
    close();
  };
  useEffect(() => {
    previewGame(null);
  }, [s.current]);
  useEffect(() => {
    if (!s.running && ['timer', 'timer15'].includes(s.playerSheet)) close();
  }, [s.running, s.playerSheet]);
  const base = useMemo(() => {
    if (s.queue.length !== 1) return shelfItems(s, app, 'queue');
    const saved = s.queue[0];
    return [saved, ...shelfItems({ ...s, queue: [] }, app, 'queue').filter((x) => app.appId(x.id) !== app.appId(saved.id))];
  }, [catalog, s.queue, s.records, s.favorites]);
  const rows = useMemo(() => {
    const added = [];
    for (const id of [s.current, preview]) {
      if (id && app.known(id) && !base.some((x) => x.id === id) && !added.some((x) => x.id === id)) added.push({ id });
    }
    return added.length ? [...added, ...base] : base;
  }, [base, preview, s.current, catalog]);
  let focus = rows.findIndex((x) => x.id === preview);
  if (focus < 0)
    focus = Math.max(
      0,
      rows.findIndex((x) => x.id === s.current),
    );
  const row = rows[focus],
    id = row?.id,
    g = id ? app.game(id) : null,
    selected = s.queue.findIndex((x) => x.id === id),
    active = s.running && id === s.current;
  const inspect = () => {
    if (id && app.known(id)) app.setState({ detailId: id });
  };
  const favorite = s.favorites.includes(id);
  const paused = s.paused && s.running;
  const browsing = s.running && !active;
  const boundary = timerEnds(s, current);
  const meta = [
    g?.genre,
    g?.year,
    row?.minutes && (s.randomDurations && !s.rotation && !row.locked ? 'Random duration' : span(row.minutes * 60)),
    g?.status === 'Failed' && 'Failed',
  ].filter(Boolean);
  const title = g?.name || 'Your library';
  const sub = paused && active ? pauseText(s) : meta.join('  ·  ') || s.catalogueStatus;
  return (
    <div className="play-room">
      <div className="room-wall" aria-hidden="true" data-style={s.theme.artStyle}>
        {s.theme.artStyle === 'Game cover' && id && (
          <div className="wall-art" key={id}>
            <Cover app={app} id={id} />
          </div>
        )}
      </div>
      <Deck app={app} rows={rows} focus={focus} choose={choose} inspect={inspect} />
      <section className="playing-title" aria-live="polite" aria-atomic="true">
        <h1 key={id} className={title.length > 40 ? 'long-name' : title.length > 22 ? 'mid-name' : ''} title={title}>
          {title}
        </h1>
        {id && (
          <div className="player-meta">
            <Round
              icon="heart"
              label={favorite ? 'Remove from favorites' : 'Add to favorites'}
              aria-pressed={favorite}
              onClick={() => {
                choose(id);
                app.fav(id);
              }}
            />
            {!browsing && <span title={sub}>{sub}</span>}
            {!s.running && g && selected < 0 && (
              <div className="audition-actions">
                <button onClick={() => insert(app, id, s.queue.length)} disabled={blocked(s)}>
                  <Icon name="plus" size={17} />
                  Add to queue
                </button>
              </div>
            )}
            {browsing && (
              <div className="audition-actions">
                <button onClick={() => choose(null)}>
                  <Icon name="undo" size={16} />
                  Back to {paused ? 'session' : 'live'}
                </button>
                {s.rotation && selected > current + 1 && (
                  <button className="move-later" onClick={() => app.reorder(selected, current + 1)} disabled={blocked(s)}>
                    <Icon name="next" size={16} />
                    Move next
                  </button>
                )}
                {selected < 0 ? (
                  <button
                    disabled={blocked(s)}
                    onClick={() => insert(app, id, s.rotation && !boundary ? current + 1 : s.queue.length)}
                  >
                    <Icon name="plus" size={16} />
                    {s.rotation && !boundary ? 'Play next' : 'Add to queue'}
                  </button>
                ) : s.rotation && !paused && !boundary ? (
                  <button disabled={blocked(s)} onClick={() => startHere(app, id)}>
                    <Icon name="play" size={16} />
                    Play now
                  </button>
                ) : boundary ? (
                  <button onClick={() => open('timer')}>Edit timer</button>
                ) : (
                  <button onClick={inspect}>{s.running && !s.rotation ? 'Solo active' : 'Paused'}</button>
                )}
              </div>
            )}
            <Round label="Game details" icon="info" onClick={inspect} />
          </div>
        )}
      </section>
      <Dock app={app} id={id} choose={choose} open={open} rows={rows} focus={focus} />
      {['timer', 'timer15'].includes(s.playerSheet) && s.running && <TimerSheet key={s.current} app={app} close={close} />}
      {s.playerSheet === 'queue' && <Lineup app={app} open={open} select={select} close={close} />}
      {s.playerSheet === 'find' && <Finder app={app} select={select} close={close} />}
      {s.playerSheet === 'deadline' && <Deadline app={app} now={new Date()} close={close} />}
    </div>
  );
}
