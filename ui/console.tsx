import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Icon, Button, Art, live, post } from './elements';
import { Transport, pauseText, timerStatus, Minutes } from './sessions';
import { span, clock, rotationTime } from './studio-model';
import { percent, validPercent } from './visual-system';

const twin = (n) => String(n).padStart(2, '0');
function drag(e) {
  if (live && e.button === 0 && !e.target.closest('button, .flyout, nav'))
    post('windowCommand', { action: e.detail === 2 ? 'maximize' : 'drag' });
}
function useDismiss(ref, opened, close) {
  useEffect(() => {
    if (!opened) return;
    const handler = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', handler);
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('pointerdown', handler);
      document.removeEventListener('keydown', handler);
    };
  }, [opened]);
}
export function Mast({ app, nav, draft }) {
  const s = app.state,
    theater = s.page === 'Overview' && !s.board && s.theater,
    studio = s.page === 'Overview' && !s.board && !s.theater && s.studio,
    room = s.page === 'Overview' && !s.board && !s.theater && !s.studio,
    compact = s.sidebarMini,
    integrated = live && s.theme.chrome !== 'native' && !window.activityDemo;
  const [info, setInfo] = useState(false),
    anchor = useRef(null);
  useDismiss(anchor, info, () => setInfo(false));
  const status = s.discord == null ? 'Checking' : s.discord ? 'Online' : 'Offline';
  const item = ([label, icon], tool = false) => (
    <button
      className={'destination ' + (tool ? 'tool' : '')}
      title={label === 'Overview' ? 'Player' : label}
      key={label}
      aria-label={label}
      aria-current={s.page === label && (label !== 'Overview' || room) ? 'page' : undefined}
      onClick={() => app.go(label)}
    >
      <Icon name={label === 'Overview' ? 'home' : icon} size={19} />
      {!tool && <span>{label === 'Overview' ? 'Player' : label}</span>}
      {label === 'Notes' && draft && <i />}
    </button>
  );
  return (
    <>
      <header
        inert={!!s.mini}
        className={'mast room-mast ' + (integrated ? 'window-chrome ' : '') + (compact ? 'tight-nav' : '')}
        onPointerDown={integrated ? drag : undefined}
      >
        <div className="wordmark" title="Activity">
          <svg viewBox="0 0 40 34" aria-hidden="true">
            <path fill="currentColor" d="M1 31 17 3h9L10 31ZM15 31l6-11h9l-6 11ZM25 14l4-8 10 25h-9Z" />
          </svg>
          <b>Activity</b>
        </div>
        <nav aria-label="Workspace">
          <div className="dest-main">
            {item(nav[0])}
            {item(nav[1])}
            <button
              className="destination"
              aria-label="Studio"
              title="Studio"
              aria-current={studio ? 'page' : undefined}
              onClick={() => {
                app.go('Overview');
                app.setState({ studio: true });
              }}
            >
              <Icon name="studio" size={18} />
              <span>Studio</span>
            </button>
            {item(nav[3])}
            {item(nav[4])}
          </div>
          <div className="dest-tools">
            {(!room || compact) && [2, 5, 6].map((i) => item(nav[i], true))}
            {room && !compact && (
              <button
                className="destination tool"
                title="Find a game"
                aria-label="Find a game"
                onClick={() => app.setState({ playerSheet: 'find' })}
              >
                <Icon name="search" size={20} />
              </button>
            )}
            <button
              className="destination tool"
              title="Appearance"
              aria-label="Appearance"
              aria-expanded={!!s.appearance}
              onClick={() => app.setState({ appearance: !s.appearance })}
            >
              <Icon name="palette" size={19} />
            </button>
            {item(nav[7], true)}
            {live && (
              <button
                className="destination tool"
                aria-label="Mini player"
                title="Mini player"
                onClick={() => post('windowCommand', { action: 'mini' })}
              >
                <Icon name="mini" size={19} />
              </button>
            )}
            {!theater && (
              <button
                className="destination tool"
                aria-label="Theater"
                title="Theater"
                onClick={() =>
                  app.setState({ page: 'Overview', theater: true, board: false, editDashboard: false, appearance: false })
                }
              >
                <Icon name="cinema" size={19} />
              </button>
            )}
          </div>
        </nav>
        <div className="status-anchor" ref={anchor}>
          <button
            className="app-state"
            aria-label="Session status"
            title={'Discord · ' + status}
            aria-expanded={info}
            onClick={() => setInfo(!info)}
          >
            <Icon name="more" size={20} />
            {draft && <i className="draft-dot" />}
          </button>
          {info && (
            <aside className="flyout diagnostics">
              <div className="tools-home">
                {!s.board && (
                  <Button
                    icon="layout"
                    onClick={() => {
                      app.setState({ page: 'Overview', board: true, editDashboard: false });
                      setInfo(false);
                    }}
                  >
                    My dashboard
                  </Button>
                )}
                {!s.board && (
                  <Button
                    icon="sliders"
                    onClick={() => {
                      app.setState({ page: 'Overview', board: true, editDashboard: true });
                      setInfo(false);
                    }}
                  >
                    Customize dashboard
                  </Button>
                )}
                {room &&
                  !compact &&
                  [2, 5, 6].map((i) => (
                    <Button
                      key={i}
                      icon={nav[i][1]}
                      onClick={() => {
                        app.go(nav[i][0]);
                        setInfo(false);
                      }}
                    >
                      {nav[i][0]}
                    </Button>
                  ))}
              </div>
              <strong>Session status</strong>
              <p>
                Discord <b>{window.activityDemo ? 'Simulated' : status}</b>
              </p>
              <p>
                Worker <b>{s.running ? (s.paused ? 'Paused' : 'Active') : 'Idle'}</b>
              </p>
              <p>
                Game detected <b>{s.monitorKnown ? s.realGame || 'None' : 'Unavailable'}</b>
              </p>
              <span>
                {s.catalogueStatus} · {app.games().length.toLocaleString()} rules
              </span>
              <span>{s.appVersion ? 'v' + s.appVersion : 'Preview'}</span>
              <Button icon="panel" onClick={app.toggleSidebar}>
                {compact ? 'Expand navigation' : 'Compact navigation'}
              </Button>
              <Button
                icon="settings"
                onClick={() => {
                  app.go('Settings');
                  setInfo(false);
                }}
              >
                Diagnostics
              </Button>
            </aside>
          )}
        </div>
        {integrated && (
          <div className="window-actions">
            {[
              ['minimize', 'Minimize window', 'minus'],
              ['maximize', 'Maximize or restore window', s.windowMaximized ? 'copy' : 'square'],
              ['close', 'Close window', 'close'],
            ].map(([action, name, icon]) => (
              <button
                className={action === 'close' ? 'window-close' : ''}
                key={action}
                aria-label={name}
                title={name}
                onClick={() => post('windowCommand', { action })}
              >
                <Icon name={icon} size={15} />
              </button>
            ))}
          </div>
        )}
      </header>
      {integrated &&
        ['left', 'right', 'top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'].map((edge) => (
          <div
            key={edge}
            className={'window-edge edge-' + edge}
            onPointerDown={(e) => {
              if (!e.button) {
                e.preventDefault();
                post('windowCommand', { action: edge });
              }
            }}
          />
        ))}
    </>
  );
}

export function Spark({ history, metric }) {
  const rows = history.slice(-48);
  let d = '',
    join = false;
  rows.forEach((row, i) => {
    const n = row[metric];
    if (!validPercent(n)) {
      join = false;
      return;
    }
    d += (join ? 'L' : 'M') + (i + 48 - rows.length) * 2 + ' ' + (28 - 0.26 * n).toFixed(2);
    join = true;
  });
  return (
    <svg viewBox="0 0 96 30" preserveAspectRatio="none" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Performance({ app }) {
  const s = app.state;
  return (
    <button
      className="readout"
      title="Open system resources"
      aria-label="View system monitor"
      onClick={() => app.go('Resources')}
    >
      {['cpu', 'gpu', 'ram'].map((metric) => (
        <span key={metric}>
          <small>{metric.toUpperCase()}</small>
          <b>{percent(s.resourceSample?.[metric])}</b>
          <Spark history={s.resourceHistory} metric={metric} />
        </span>
      ))}
      <Icon name="chevron" size={15} />
    </button>
  );
}
export function WorkerMenu({ app }) {
  const [open, setOpen] = useState(false),
    ref = useRef(null),
    s = app.state;
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div className="actions-anchor" ref={ref}>
      <button
        className="hero-round"
        title="Session options"
        aria-label="Session options"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" size={21} />
      </button>
      {open && (
        <aside className="flyout worker-options">
          <Button
            icon="info"
            onClick={() => {
              app.setState({ detailId: s.current });
              setOpen(false);
            }}
          >
            Game details
          </Button>
          {!s.paused &&
            live &&
            !window.activityDemo &&
            ['minimize', 'restore'].map((op) => (
              <Button
                key={op}
                icon={op === 'minimize' ? 'minus' : 'square'}
                onClick={() => {
                  post(op);
                  setOpen(false);
                }}
              >
                {op === 'minimize' ? 'Minimize worker' : 'Restore worker'}
              </Button>
            ))}
          {Number.isFinite(s.memory) && (
            <small>
              Worker · {s.memory.toFixed(1)} MiB {Number.isFinite(s.cpu) && ' · ' + s.cpu.toFixed(1) + ' CPU s'}
            </small>
          )}
        </aside>
      )}
    </div>
  );
}
function Now({ app }) {
  const s = app.state,
    { current, total } = rotationTime(s);
  const liveNow = s.running;
  const queued = s.queue.length >= 2;
  const id = liveNow ? s.current : s.queue[0]?.id;
  const g = id ? app.game(id) : null;
  const next = s.upcoming?.[0];
  const timed = s.rotation && s.duration > 0;
  const progress = timed ? Math.max(0, Math.min(100, (100 * s.elapsed) / s.duration)) : 0;
  const [focus, setFocus] = useState(false),
    [reverse, setReverse] = useState(false);
  const hero = useRef(null),
    exit = useRef(null);
  useEffect(() => {
    if (!focus) return;
    const off = (e) => {
      if (e.key === 'Escape') setFocus(false);
    };
    window.addEventListener('keydown', off);
    hero.current.closest('.main')?.scrollTo({ top: 0 });
    exit.current?.focus();
    return () => window.removeEventListener('keydown', off);
  }, [focus]);
  useEffect(() => {
    if (!liveNow) setFocus(false);
  }, [liveNow]);
  const title = g?.name || (app.games().length ? 'Choose your game' : 'Your next session');
  const homeStatus = s.paused ? 'Paused' : timerStatus(s) || (s.rotation ? 'In rotation' : 'Solo session');
  const idleLabel = s.endedByTimer
    ? 'Timer ended'
    : s.queueFinished
      ? 'Rotation complete'
      : s.queue.length
        ? 'Up first'
        : 'No active session';
  const [mainTime, lastTime] = reverse ? [s.remaining, s.elapsed] : [s.elapsed, s.remaining];
  return (
    <section
      className={'feature ' + (focus ? 'focus-room ' : '') + (liveNow ? 'playing' : 'idle')}
      aria-label="Current activity"
      ref={hero}
    >
      <div
        className={
          'landscape ' +
          (s.theme.artStyle === 'Minimal' ? 'minimal' : g && s.theme.artStyle === 'Game cover' ? 'cover-scene' : '')
        }
        aria-hidden="true"
      >
        {!!g && s.theme.artStyle === 'Game cover' && <Art id={id} key={id} />}
      </div>
      <div className="feature-body">
        <div key={id || 'welcome'} className="title-block">
          <div className="kicker">
            <span className={liveNow && !s.paused ? 'on-air' : ''}>
              {liveNow && !s.paused ? (
                <i className="meter">
                  <i />
                  <i />
                  <i />
                  <i />
                </i>
              ) : (
                <i className="state-dot" />
              )}
              {liveNow ? homeStatus : idleLabel}
            </span>
            {timed && (
              <>
                <em />
                {twin(current + 1)} / {twin(s.queue.length)}
              </>
            )}
            {!liveNow && s.queue.length > 0 && (
              <>
                <em />
                {s.queue.length + ' ' + (queued ? 'games' : 'game')}
              </>
            )}
          </div>
          <h1 className={title.length > 33 ? 'long' : title.length > 20 ? 'medium' : ''} title={title}>
            {title}
          </h1>
        </div>
        {liveNow ? (
          <div className="time-stack">
            <div className="time-row">
              <button
                disabled={!timed}
                className="clock-swap"
                title={timed ? 'Switch elapsed and remaining time' : 'Elapsed time'}
                aria-label={timed ? 'Switch timer display' : 'Elapsed time'}
                onClick={() => setReverse(!reverse)}
              >
                {clock(timed ? mainTime : s.elapsed)}
                {timed && reverse && <small> left</small>}
              </button>
              {timed && (
                <>
                  <div
                    className="elapsed-rule"
                    role="progressbar"
                    aria-label="Game progress"
                    aria-valuenow={Math.round(progress)}
                  >
                    <i style={{ width: progress + '%' }} />
                  </div>
                  <b>{clock(s.duration)}</b>
                </>
              )}
            </div>
            <div className="coming">
              {s.paused ? (
                pauseText(s)
              ) : timed ? (
                <>
                  {next ? (
                    <>
                      <span>Up next</span> <strong>{app.game(next.id).name}</strong>
                    </>
                  ) : (
                    <span>Last game</span>
                  )}
                  <i /> {reverse ? clock(lastTime) + ' elapsed' : clock(lastTime) + ' left'}
                </>
              ) : (
                <span>Elapsed time · No timer</span>
              )}
            </div>
          </div>
        ) : (
          <p className="feature-dek">
            {queued
              ? (s.randomDurations ? 'Random durations' : span(total) + ' per cycle') +
                '  ·  ' +
                (s.repeat ? 'Repeats' : 'Plays once')
              : g
                ? 'Start solo or add another game to rotate.'
                : app.games().length
                  ? 'Start solo or build a timed rotation from your library.'
                  : s.catalogueStatus}
          </p>
        )}
        <div className="hero-controls">
          {liveNow ? (
            <>
              <Transport app={app} />
              <WorkerMenu app={app} />
            </>
          ) : (
            <>
              <Button
                kind="primary"
                icon={g ? 'play' : 'library'}
                disabled={s.startPending || s.cleanupBlocked || !s.ready}
                onClick={() => (queued ? app.rotate() : g ? app.start(g.id) : app.go('Library'))}
              >
                {queued ? 'Start rotation' : g ? 'Start solo' : 'Browse library'}
              </Button>
              <Button
                icon={queued ? 'sliders' : 'mix'}
                disabled={!queued && !app.games().length}
                onClick={() => (queued ? app.go('Rotation') : app.setState({ mixOpen: true }))}
              >
                {queued ? 'Edit rotation' : 'Quick mix'}
              </Button>
            </>
          )}
          {liveNow && (
            <button
              className="hero-round"
              ref={exit}
              title={focus ? 'Leave focus mode' : 'Focus mode'}
              aria-label={focus ? 'Leave focus mode' : 'Focus mode'}
              onClick={() => setFocus(!focus)}
            >
              <Icon name={focus ? 'exit' : 'focus'} size={18} />
            </button>
          )}
        </div>
      </div>
      <Performance app={app} />
    </section>
  );
}
export function shelfItems(s, app, mode) {
  if (mode === 'queue') {
    if (s.queue.length) return s.queue;
    // Keep the first visit useful without inventing a queue or starting a worker.
    const catalog = app.games().filter((g) => g.status !== 'Failed');
    const pinned = new Set(s.favorites),
      played = new Set(s.records.map((r) => r.id));
    const ranked = catalog.filter((g) => g.rank > 0).sort((a, b) => a.rank - b.rank);
    return app
      .unique([
        ...catalog.filter((g) => pinned.has(g.id)),
        ...catalog.filter((g) => g.installed),
        ...catalog.filter((g) => played.has(g.id)),
        ...ranked,
        ...catalog,
      ])
      .slice(0, 18);
  }
  const ids = mode === 'favorites' ? s.favorites : s.records.map((x) => x.id);
  const used = new Set(),
    rows = [];
  for (const id of ids) {
    const key = app.appId(id);
    if (app.known(id) && !used.has(key)) {
      used.add(key);
      rows.push({ id });
    }
    if (rows.length === 64) break;
  }
  return rows;
}
function Rail({ app }) {
  const s = app.state,
    mode = s.homeShelf || 'queue';
  const rows = useMemo(() => shelfItems(s, app, mode), [mode, s.queue, s.favorites, s.records, app.games()]);
  const track = useRef(null);
  const [limits, setLimits] = useState([true, true]);
  const { current, rest, total } = rotationTime(s);
  const [picked, setPicked] = useState(null),
    [drag, setDrag] = useState(null),
    [target, setTarget] = useState(null);
  const index = s.queue.findIndex((x) => x.id === picked);
  const song = s.queue[index];
  const suggest = mode === 'queue' && !s.queue.length && rows.length > 0;
  const queued = mode === 'queue' && !suggest;
  const smooth = s.theme.motion && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant';
  function measure() {
    const el = track.current;
    if (!el) return;
    const a = el.scrollLeft < 2,
      b = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setLimits((old) => (old[0] === a && old[1] === b ? old : [a, b]));
  }
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(track.current);
    measure();
    return () => observer.disconnect();
  }, [rows.length, mode]);
  useEffect(() => {
    const el = track.current;
    const child = queued && s.queueFollow ? el.children[s.queueFinished ? rows.length - 1 : current] : null;
    el.scrollTo({ left: child ? Math.max(0, child.offsetLeft - child.clientWidth - 18) : 0, behavior: smooth });
  }, [current, s.queueFinished, mode, s.queueFollow]);
  function step(sign) {
    track.current.scrollBy({ left: sign * (track.current.clientWidth * 0.82), behavior: smooth });
  }
  useEffect(() => {
    if (!picked) return;
    const edit = track.current?.nextElementSibling;
    if (edit?.classList.contains('quick-edit')) edit.scrollIntoView({ block: 'nearest', behavior: smooth });
  }, [picked]);
  const switchTo = (key) => {
    app.setState({ homeShelf: key });
    setPicked(null);
  };
  return (
    <section className="rail">
      <div className="rail-top">
        <div className="rail-tabs">
          {[
            ['queue', 'Rotation queue'],
            ['favorites', 'Favorites'],
            ['recent', 'Recent'],
          ].map(([k, n]) => (
            <button key={k} aria-label={'Show ' + n.toLowerCase()} aria-pressed={mode === k} onClick={() => switchTo(k)}>
              {k === 'queue' && !s.queue.length ? 'Start here' : n}
              {k === 'queue' && s.queue.length > 0 && <span>{s.queue.length}</span>}
            </button>
          ))}
        </div>
        <div className="rail-tools">
          {suggest && <small className="rail-empty-label">Nothing queued</small>}
          {queued && s.queue.length > 0 && (
            <small>
              {span(s.rotation ? rest : total)} {s.rotation ? 'left' : 'total'} {s.repeat && <Icon name="repeat" size={14} />}
            </small>
          )}
          <Button icon="plus" onClick={() => app.go('Library')}>
            Add games
          </Button>
          {queued && (
            <button className="rail-edit" onClick={() => app.go('Rotation')}>
              Open editor <Icon name="arrow" size={15} />
            </button>
          )}
          {(!limits[0] || !limits[1]) && (
            <>
              <button className="icon-btn" aria-label="Previous games" disabled={limits[0]} onClick={() => step(-1)}>
                <Icon name="left" />
              </button>
              <button className="icon-btn" aria-label="More games" disabled={limits[1]} onClick={() => step(1)}>
                <Icon name="chevron" />
              </button>
            </>
          )}
        </div>
      </div>
      <div ref={track} className="album-track" onScroll={measure}>
        {rows.map((x, i) => {
          const g = app.game(x.id),
            active = queued && current === i,
            done = queued && (i < current || s.queueFinished),
            movable = queued && i > current;
          const caption = active
            ? s.paused
              ? 'Paused'
              : 'Live'
            : done
              ? 'Played'
              : queued
                ? i === current + 1
                  ? 'Next'
                  : twin(i + 1)
                : '';
          return (
            <button
              key={x.id}
              className={
                'album ' +
                (active ? 'air ' : '') +
                (done ? 'past ' : '') +
                (picked === x.id ? 'inspected ' : '') +
                (target === i ? 'drop-here' : '')
              }
              draggable={movable}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', x.id);
                setDrag({ i, rev: s.queueRevision });
              }}
              onDragEnd={() => {
                setDrag(null);
                setTarget(null);
              }}
              onDragOver={(e) => {
                if (movable && drag && drag.i !== i) {
                  e.preventDefault();
                  setTarget(i);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (movable && drag && drag.rev === s.queueRevision) app.reorder(drag.i, i);
                setDrag(null);
                setTarget(null);
              }}
              aria-label={(queued ? 'Edit ' : 'Details for ') + g.name}
              aria-pressed={queued ? picked === x.id : undefined}
              onClick={() => (queued ? setPicked(picked === x.id ? null : x.id) : app.setState({ detailId: x.id }))}
            >
              <div className="album-face">
                <Art id={x.id} />
                {queued && (
                  <>
                    <span className="album-state">
                      {active ? (
                        <Icon name={s.paused ? 'pause' : 'waveform'} size={13} />
                      ) : done ? (
                        <Icon name="check" size={13} />
                      ) : null}
                      {caption}
                    </span>
                    {x.locked && (
                      <i>
                        <Icon name="lock" size={13} />
                      </i>
                    )}
                    {active && (
                      <div className="air-progress">
                        <i style={{ width: (100 * s.elapsed) / (s.duration || 1) + '%' }} />
                      </div>
                    )}
                  </>
                )}
              </div>
              <strong title={g.name}>{g.name}</strong>
              <small>{queued ? span(x.minutes * 60) : g.genre || 'View details'}</small>
            </button>
          );
        })}
        {!rows.length && (
          <div className="rail-empty">
            <Icon name={queued ? 'layers' : mode === 'recent' ? 'history' : 'heart'} size={26} />
            <div>
              <strong>{queued ? 'Nothing queued' : mode === 'recent' ? 'No recent games' : 'No favorites yet'}</strong>
              <p>
                {queued
                  ? 'Add games individually or let Quick mix build a lineup.'
                  : mode === 'recent'
                    ? 'Finished sessions will appear here.'
                    : 'Mark games with a heart in your library.'}
              </p>
            </div>
            <Button icon="library" onClick={() => app.go('Library')}>
              Browse games
            </Button>
          </div>
        )}
      </div>
      {queued && song && (
        <div className="quick-edit" key={picked}>
          <strong>{app.game(picked).name}</strong>
          <button
            className="icon-btn"
            aria-label="Subtract 15 minutes"
            disabled={song.minutes === 1 || index < current || song.locked}
            onClick={() => app.setMinutes(index, Math.max(1, song.minutes - 15))}
          >
            <Icon name="minus" size={16} />
          </button>
          <Minutes
            disabled={index < current || song.locked}
            value={song.minutes}
            label="Quick duration"
            onCommit={(n) => app.setMinutes(index, n)}
          />{' '}
          min
          <button
            className="icon-btn"
            aria-label="Add 15 minutes"
            disabled={song.minutes === 1440 || index < current || song.locked}
            onClick={() => app.setMinutes(index, Math.min(1440, song.minutes + 15))}
          >
            <Icon name="plus" size={16} />
          </button>
          {index > current + 1 && (
            <Button icon="pin" onClick={() => app.reorder(index, current + 1)}>
              Move next
            </Button>
          )}
          <Button icon="info" onClick={() => app.setState({ detailId: picked })}>
            Details
          </Button>
          {index > current && (
            <Button
              icon="trash"
              onClick={() => {
                post('remove', { index, revision: s.queueRevision });
                setPicked(null);
              }}
            >
              Remove
            </Button>
          )}
          <button className="icon-btn" aria-label="Close quick edit" onClick={() => setPicked(null)}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </section>
  );
}
export function Home({ app }) {
  const s = app.state;
  useEffect(() => {
    const escape = (e) => {
      if (
        e.key === 'Escape' &&
        !document.querySelector('.feature.focus-room, [role="dialog"], dialog[open], .flyout, .popover-dismiss, .mini-player')
      )
        app.setState({ theater: false });
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [app]);
  return (
    <div className="home-screen">
      <Now app={app} />
      {s.realGame && (
        <div className="detection">
          <Icon name="game" /> Detected · {s.realGame}{' '}
          <span>{s.paused ? pauseText(s) : s.settings.real ? 'Automatic pause enabled' : 'Automatic pause off'}</span>
          <Button onClick={() => app.go('Settings')}>Diagnostics</Button>
        </div>
      )}
      <Rail app={app} />
      <div className="shortcuts">
        <button onClick={() => app.go('History')}>
          <Icon name="chart" />
          <b>{span(3600 * s.stats.hours)}</b> in the last 7 days <em /> {s.stats.sessions} sessions
        </button>
        <div>
          {(s.running || s.queue.length >= 2) && (
            <button disabled={s.queuePending} onClick={() => app.setState({ mixOpen: true })}>
              <Icon name="shuffle" />
              Quick mix
            </button>
          )}
          <button onClick={() => app.setState({ board: true })}>
            <Icon name="layout" />
            My dashboard
          </button>
          <button
            title="Customize dashboard"
            aria-label="Customize dashboard"
            onClick={() => app.setState({ board: true, editDashboard: true })}
          >
            <Icon name="sliders" />
          </button>
        </div>
      </div>
    </div>
  );
}
