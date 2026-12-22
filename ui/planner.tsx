import React, { useMemo, useRef, useEffect, useState } from 'react';
import { Art, Icon, Button, live, post } from './elements';
import { budgetPlan, rotationTime, span } from './studio-model';
import { fuzzyScore } from './fuzzy';
import { Minutes } from './sessions';

const labels = ['All games', 'Favorites', 'Recent', 'Installed', 'Unplayed', 'Confirmed'];
export function poolFor(app, source) {
  const s = app.state;
  const queued = new Set(s.queue.map((x) => app.appId(x.id)));
  const history = new Set(s.records.map((x) => x.appId || x.id));
  const favorites = new Set(s.favorites);
  const list = source === 'Recent' ? s.records.filter((r) => app.known(r.id)).map((r) => app.game(r.id)) : app.games();
  return app.unique(
    list.filter((g) => {
      const key = g.appId || g.id;
      if (queued.has(key) || g.status === 'Failed') return false;
      switch (source) {
        case 'Favorites':
          return favorites.has(g.id);
        case 'Installed':
          return g.installed;
        case 'Unplayed':
          return !history.has(key);
        case 'Confirmed':
          return g.status === 'Confirmed';
        default:
          return true;
      }
    }),
  );
}
function sample(pool, count, retain = []) {
  const selected = retain.slice(0, count);
  const skip = new Set(selected.map((x) => x.id));
  const available = pool.filter((x) => !skip.has(x.id));
  while (available.length && selected.length < count) {
    const i = Math.floor(Math.random() * available.length);
    selected.push(available[i]);
    available[i] = available[available.length - 1];
    available.pop();
  }
  return selected;
}
export function QuickMix({ app }) {
  const s = app.state,
    ref = useRef(null);
  const [source, setSource] = useState(s.mixSeed?.source || 'All games'),
    [minutes, setMinutes] = useState(String(s.mixSeed?.minutes || 120));
  const pool = useMemo(() => poolFor(app, source), [source, s.queue, s.favorites, s.records, app.games()]);
  const max = Math.max(0, Math.min(12, pool.length, 1000 - s.queue.length));
  const [choices, setChoices] = useState(() => s.mixSeed?.games || sample(pool, Math.min(max, 4)));
  const [pins, setPins] = useState([]);
  const [error, setError] = useState('');
  const close = () => {
    if (!app.state.queuePending) app.setState({ mixOpen: false, mixSeed: null });
  };
  useEffect(() => {
    const dlg = ref.current;
    dlg.showModal();
    return () => dlg.close();
  }, []);
  const pending = useRef(false);
  useEffect(() => {
    if (s.queuePending) pending.current = true;
    else if (pending.current && s.toast) setError(s.toast);
  }, [s.queuePending, s.toast]);
  const poolIds = new Set(pool.map((x) => x.id));
  const stale = choices.some((x) => !poolIds.has(x.id)) || choices.length > max;
  const plan = budgetPlan(choices, -1, +minutes);
  const keep = choices.filter((g) => pins.includes(g.id) && poolIds.has(g.id));
  const reroll = () => {
    const n = Math.min(max, choices.length || 4);
    const next = sample(pool, n, keep);
    if (n > 0 && n === choices.length && next.every((g, i) => g.id === choices[i].id) && keep.length < n) {
      const excluded = pool.find((g) => !next.some((x) => x.id === g.id));
      if (excluded) next[n - 1] = excluded;
      else if (n > keep.length + 1) [next[n - 1], next[n - 2]] = [next[n - 2], next[n - 1]];
    }
    setChoices(next);
    setError('');
  };
  const add = () => {
    if (!plan.valid || stale || s.queuePending) return;
    if (live) {
      app.setState({ queuePending: true });
      post('mix', { revision: s.queueRevision, ids: choices.map((g) => g.id), minutes: +minutes });
    } else
      app.setState({
        mixOpen: false,
        mixSeed: null,
        queue: [...s.queue, ...plan.entries.map((g) => ({ id: g.id, minutes: g.minutes }))],
        page: 'Overview',
        homeShelf: 'queue',
      });
  };
  return (
    <dialog
      ref={ref}
      className="mix-dialog"
      aria-label="Quick mix"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="mix-content">
        <header>
          <div>
            <span className="eyebrow">
              <Icon name="shuffle" size={15} /> Rotation builder
            </span>
            <h2>Quick mix</h2>
          </div>
          <button className="icon-btn" aria-label="Close mix" onClick={close} disabled={s.queuePending}>
            <Icon name="close" />
          </button>
        </header>
        <div className="mix-fields">
          <label>
            Pick from
            <select
              aria-label="Mix source"
              value={source}
              onChange={(e) => {
                const v = e.target.value;
                setSource(v);
                setPins([]);
                setError('');
                setChoices(sample(poolFor(app, v), Math.min(choices.length || 4, 1000 - s.queue.length)));
              }}
            >
              {labels.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Games
            <select
              aria-label="Mix size"
              value={choices.length}
              disabled={!max}
              onChange={(e) => {
                const n = +e.target.value;
                const next = sample(pool, n, [...keep, ...choices.filter((g) => !pins.includes(g.id) && poolIds.has(g.id))]);
                setChoices(next);
                setPins(keep.slice(0, n).map((x) => x.id));
              }}
            >
              {!max && <option value="0">0</option>}
              {Array.from({ length: max }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            Total minutes
            <input
              type="number"
              min={plan.min}
              max={plan.max}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              aria-label="Mix minutes"
            />
          </label>
        </div>
        <div className="mix-summary">
          <span>
            {max
              ? pool.length.toLocaleString() + ' eligible · Queued and failed games excluded'
              : 'No eligible games in this source'}
          </span>
          <Button icon="shuffle" disabled={!max || (!stale && keep.length === choices.length)} onClick={reroll}>
            Reshuffle
          </Button>
        </div>
        <div className="mix-picks">
          {plan.entries.map((g, i) => (
            <div key={g.id}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <Art id={g.id} />
              <strong>{g.name}</strong>
              <b>{plan.valid ? span(g.minutes * 60) : '—'}</b>
              <button
                className="icon-btn"
                aria-pressed={pins.includes(g.id)}
                aria-label={'Keep ' + g.name}
                title="Keep when reshuffling"
                onClick={() => setPins(pins.includes(g.id) ? pins.filter((id) => id !== g.id) : [...pins, g.id])}
              >
                <Icon name="pin" size={16} />
              </button>
            </div>
          ))}
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : stale ? (
          <p role="alert">The queue changed. Reshuffle to choose available games.</p>
        ) : !!max && !plan.valid ? (
          <p role="alert">
            Enter {plan.min}–{plan.max} whole minutes.
          </p>
        ) : (
          <p className="muted">
            {s.randomDurations || s.rerollDurations
              ? 'Your random duration settings may change these times.'
              : 'Pin a game to keep it when reshuffling. The mix appends to your queue.'}
          </p>
        )}
        <footer>
          <div>
            <b>{plan.valid ? span(+minutes * 60) : '—'}</b> / {choices.length} games
          </div>
          <Button icon="plus" kind="primary" disabled={stale || !plan.valid || s.queuePending} onClick={add}>
            Add mix to queue
          </Button>
        </footer>
      </div>
    </dialog>
  );
}

export function QueueTray({ app }) {
  const s = app.state;
  const [expanded, setExpanded] = useState(false),
    [drag, setDrag] = useState(false);
  const { total, current } = rotationTime(s);
  const last = s.queue.length - 1;
  const track = useRef(null);
  useEffect(() => {
    if (expanded) track.current.scrollLeft = track.current.scrollWidth;
  }, [s.queue.length, expanded]);
  const canDrop = (e) => e.dataTransfer.types.includes('application/x-activity-game');
  return (
    <section
      className={'tray ' + (drag ? 'accept' : '')}
      onDragOver={(e) => {
        if (canDrop(e)) {
          e.preventDefault();
          setDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const id = e.dataTransfer.getData('application/x-activity-game');
        if (!app.known(id)) return;
        if (s.queue.some((x) => app.appId(x.id) === app.appId(id))) return app.toast('Already in the queue');
        app.add(id);
        setExpanded(true);
      }}
    >
      {expanded && (
        <div className="tray-strip" ref={track}>
          {s.queue.map((x, i) => (
            <div key={x.id}>
              <Art id={x.id} />
              <span>
                <strong>{app.game(x.id).name}</strong>
                <small>{span(x.minutes * 60)}</small>
              </span>
              {i > current && (
                <button
                  className="icon-btn"
                  aria-label={'Unqueue ' + app.game(x.id).name}
                  onClick={() => post('remove', { index: i, revision: s.queueRevision })}
                >
                  <Icon name="close" size={15} />
                </button>
              )}
            </div>
          ))}
          {!s.queue.length && <p className="muted">Drop a cover here or use the plus on any game.</p>}
        </div>
      )}
      <div className="tray-line">
        <button
          className="tray-count"
          aria-label="Toggle queue tray"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <Icon name={expanded ? 'down' : 'up'} size={16} />
          <b>Queue</b>
          <strong>{s.queue.length}</strong>
          <em />
          {span(total)}
        </button>
        {!expanded && s.queue.length > 0 && (
          <div className="tray-faces">
            {s.queue.slice(-6).map((q) => (
              <Art id={q.id} key={q.id} />
            ))}
          </div>
        )}
        <span>{drag ? 'Release to add' : expanded && last >= 0 ? 'Edit exact times in Rotation' : 'Drag covers here'}</span>
        <Button icon="shuffle" onClick={() => app.setState({ mixOpen: true })}>
          Quick mix
        </Button>
        <Button kind="primary" icon="repeat" onClick={() => app.go('Rotation')}>
          Edit queue
        </Button>
      </div>
    </section>
  );
}

export function Ribbon({ app }) {
  const s = app.state,
    { current, total } = rotationTime(s);
  const [drag, setDrag] = useState(null),
    [resize, setResize] = useState(null),
    [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(800);
  const timeline = useRef(null);
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const queued = new Set(s.queue.map((g) => app.appId(g.id)));
    return app
      .unique(
        app
          .games()
          .filter((g) => !queued.has(g.appId || g.id))
          .map((g) => [g, fuzzyScore(g, query)])
          .filter((pair) => pair[1] > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 24)
          .map((x) => x[0]),
      )
      .slice(0, 5);
  }, [query, s.queue, app.games()]);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    o.observe(timeline.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const el = timeline.current,
      child = el.children[current];
    if (child) el.scrollLeft = Math.max(0, child.offsetLeft - el.clientWidth / 4);
  }, [current]);
  useEffect(() => {
    setResize(null);
    setDrag(null);
  }, [s.queueRevision, current]);
  const count = s.queue.length;
  const scale = resize?.scale || Math.min(7, Math.max(0.56, (width - count * 5) / (total / 60 || 1))) * zoom;
  const choose = (i) => {
    app.setState({ queueSearch: '' }, () => {
      const field = document.querySelectorAll('.queue-editor .minute-input')[i];
      if (field) {
        if (field.disabled) {
          const lock=field.closest('.duration-field')?.querySelector('.duration-lock');
          if(lock){lock.focus();lock.scrollIntoView({block:'nearest'})}
          return;
        }
        field.focus({ preventScroll: true });
        field.select();
        field.scrollIntoView({ block: 'nearest' });
      }
    });
  };
  const [fold,setCollapsed]=useState(null);
  const collapsed=fold??(window.innerHeight<730||count<2);
  let offset = 0;
  return (
    <section className={'ribbon'+(collapsed?' tape-shut':'')}>
      <div className="tape-top">
        <button className="tape-toggle" aria-expanded={!collapsed} aria-label={collapsed?'Expand timeline':'Collapse timeline'} onClick={()=>setCollapsed(!collapsed)}>
          <Icon name="waveform" size={16}/>Timeline<Icon name={collapsed?'down':'up'} size={15}/>
        </button>
        <span>
          {count
            ? span(total + (resize ? (resize.value - resize.start) * 60 : 0)) + ' · ' + count + (count===1?' game':' games')
            : 'Start by adding a game'}
        </span>
        <div className="finder">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder="Add from library"
            aria-label="Find a game to queue"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('');
            }}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim() && (
            <div className="flyout suggestions">
              {results.map((g) => (
                <button
                  key={g.id}
                  aria-label={'Queue ' + g.name}
                  onClick={() => {
                    app.add(g.id);
                    setQuery('');
                  }}
                >
                  <Art id={g.id} />
                  <b>{g.name}</b>
                  <Icon name="plus" />
                </button>
              ))}
              {!results.length && <p>No available matches</p>}
            </div>
          )}
        </div>
        <button className="icon-btn" aria-label="Zoom timeline out" disabled={zoom <= 0.5} onClick={() => setZoom(zoom / 2)}>
          <Icon name="minus" size={16} />
        </button>
        <button className="zoom-label" title="Reset zoom" onClick={() => setZoom(1)}>
          {zoom * 100}%
        </button>
        <button className="icon-btn" aria-label="Zoom timeline in" disabled={zoom >= 4} onClick={() => setZoom(zoom * 2)}>
          <Icon name="plus" size={16} />
        </button>
      </div>
      <div ref={timeline} className="tape">
        {s.queue.map((q, i) => {
          const g = app.game(q.id),
            active = current === i,
            editable = i > current,
            resizable = editable && !q.locked;
          const minutes = resize?.i === i ? resize.value : q.minutes;
          const at = offset;
          offset += minutes;
          const dur = span(minutes * 60);
          const label = '+' + Math.floor(at / 60) + ':' + String(at % 60).padStart(2, '0');
          return (
            <div
              key={q.id}
              className={
                'clip ' +
                (active ? 'marked ' : '') +
                (i < current ? 'played ' : '') +
                (resize?.i === i ? 'resizing ' : '') +
                (drag?.over === i ? 'hovered' : '')
              }
              style={{ width: Math.max(100, scale * minutes) + 'px' }}
              draggable={editable && !resize}
              onDragStart={(e) => {
                if (e.target.closest('[role=slider]') || resize) {
                  e.preventDefault();
                  return;
                }
                e.dataTransfer.setData('text/plain', q.id);
                setDrag({ i, rev: s.queueRevision });
              }}
              onDragOver={(e) => {
                if (editable && drag && drag.i !== i) {
                  e.preventDefault();
                  if (drag.over !== i) setDrag({ ...drag, over: i });
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (editable && drag && drag.rev === s.queueRevision) app.reorder(drag.i, i);
                setDrag(null);
              }}
              onDragEnd={() => setDrag(null)}
            >
              <span>{label}</span>
              <button
                className="clip-body"
                onClick={() => choose(i)}
                title={g.name + ' · ' + dur + ' · Click to edit'}
                aria-label={'Jump to ' + g.name}
              >
                <Art id={q.id} />
                <b>{g.name}</b>
                <small>
                  {q.locked && <Icon name="lock" size={12} />}
                  {active ? 'Now · ' : ''}
                  {dur}
                </small>
                {active && <i style={{ width: (100 * s.elapsed) / (s.duration || 1) + '%' }} />}
              </button>
              {resizable && (
                <div
                  role="slider"
                  aria-label={'Resize ' + g.name}
                  aria-valuemin={1}
                  aria-valuemax={1440}
                  aria-valuenow={minutes}
                  aria-valuetext={dur}
                  tabIndex={0}
                  title="Drag for 5-minute steps. Hold Shift for single minutes."
                  className="stretch"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    e.currentTarget.focus();
                    setResize({ i, start: q.minutes, value: q.minutes, x: e.clientX, rev: s.queueRevision, scale });
                  }}
                  onPointerMove={(e) => {
                    if (resize?.i === i && e.currentTarget.hasPointerCapture(e.pointerId)) {
                      const step = e.shiftKey ? 1 : 5;
                      const value = Math.max(
                        1,
                        Math.min(1440, resize.start + Math.round((e.clientX - resize.x) / resize.scale / step) * step),
                      );
                      setResize({ ...resize, value });
                    }
                  }}
                  onPointerUp={(e) => {
                    if (resize?.i === i && resize.rev === s.queueRevision && resize.value !== q.minutes)
                      app.setMinutes(i, resize.value);
                    setResize(null);
                  }}
                  onPointerCancel={() => setResize(null)}
                  onLostPointerCapture={() => setResize(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setResize(null);
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      const value = Math.max(
                        1,
                        Math.min(1440, minutes + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 5)),
                      );
                      if (value !== minutes) app.setMinutes(i, value);
                    }
                  }}
                >
                  <i />
                </div>
              )}
            </div>
          );
        })}
        {!count && (
          <button className="build-from-mix" onClick={() => app.setState({ mixOpen: true })}>
            <Icon name="shuffle" /> Create a mix from your library
          </button>
        )}
      </div>
      <div className="tape-foot">
        <span>Drag clips to reorder · Drag the right edge to change time · Click to edit</span>
        <span>Short clips use a minimum width</span>
      </div>
    </section>
  );
}
