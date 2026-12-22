import React, { useEffect, useState, useRef } from 'react';
import { Nightfall } from './scenery';
const { Art, Button, Icon, live, post } = require('./elements.tsx');
const { clock, span, rotationTime, budgetPlan } = require('./studio-model.js');

function pauseText(s) {
  if (s.manualPaused) return 'Paused by you';
  if (!s.monitorKnown) return 'Waiting for monitoring';
  if (s.settings.real && s.realGame) return 'Waiting for ' + s.realGame + ' to close';
  if (s.settings.discord && !s.discord) return 'Waiting for Discord';
  return 'Resuming shortly';
}

function Transport({ app, mini = false }) {
  const s = app.state;
  const pausedByMonitor = live && s.paused && !s.manualPaused;
  return (
    <div className="transport">
      <Button
        icon={s.paused ? 'play' : 'pause'}
        kind="primary"
        disabled={pausedByMonitor || s.cleanupBlocked}
        aria-label={s.paused ? 'Resume' : 'Pause'}
        title={s.paused ? pauseText(s) : 'Pause'}
        onClick={() => (live ? post('pause') : app.setState({ paused: !s.paused }))}
      >
        {!mini && (s.paused ? (pausedByMonitor ? 'Waiting' : 'Resume') : 'Pause')}
      </Button>
      {s.rotation && (
        <Button
          icon="next"
          disabled={s.paused || s.cleanupBlocked}
          title={s.upcoming?.length ? 'Switch to next game' : 'Finish rotation'}
          aria-label="Next"
          onClick={app.next}
        >
          {!mini && (s.upcoming?.length ? 'Next' : 'Finish')}
        </Button>
      )}
      <Button
        icon="stop"
        title="Stop session"
        aria-label="Stop"
        kind="danger"
        onClick={() => (live ? post('stop') : app.setState({ running: false, paused: false, rotation: false }))}
      >
        {!mini && 'Stop'}
      </Button>
    </div>
  );
}
function timerStatus(s) {
  if (!s.running) return '';
  if (s.stopPolicy === 'after' && s.stopAtUtc)
    return 'Stops at ' + new Date(s.stopAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (s.stopPolicy === 'game') return 'Stops after this game';
  if (s.stopPolicy === 'cycle') return 'Stops after this cycle';
  return '';
}
function SessionBar({ app, game }) {
  const s = app.state;
  if (!s.running || s.page === 'Overview') return null;
  return (
    <div className="session-bar">
      <button className="session-return" onClick={() => app.go('Overview')} title="Back to current activity">
        <Art id={s.current} />
        <span>
          <strong>{game(s.current).name}</strong>
          <small>{s.paused ? pauseText(s) : timerStatus(s) || (s.rotation ? 'In rotation' : 'Solo session')}</small>
        </span>
      </button>
      <b>
        {clock(s.rotation ? s.remaining : s.elapsed)}
        <small>{s.rotation ? ' left' : ' elapsed'}</small>
      </b>
      <Transport app={app} mini />
    </div>
  );
}
function SessionHero({ app, game }) {
  const s = app.state,
    { current, total } = rotationTime(s);
  const running = s.running,
    queued = s.queue.length >= 2;
  const focus = running ? s.current : s.queue[0]?.id;
  const title = game(focus);
  const hasTimer = s.rotation && s.duration > 0;
  const percent = hasTimer ? Math.min(100, (100 * s.elapsed) / s.duration) : 0;
  const next = s.upcoming?.[0];
  const label = running
    ? s.paused
      ? 'Paused'
      : s.rotation
        ? 'In rotation'
        : 'Solo session'
    : s.queueFinished
      ? 'Rotation complete'
      : 'No active session';
  const [more, setMore] = useState(false);
  const menu = useRef(null);
  useEffect(() => {
    if (!more) return;
    function close(e) {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !menu.current?.contains(e.target))) setMore(false);
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [more]);
  return (
    <section className={'panel session-hero ' + (running ? 'is-running' : 'is-idle')} aria-label="Current activity">
      <Nightfall />
      <div className="scene-content">
        <div className="scene-top">
          <span className="scene-status">
            <i className={'led ' + (running && !s.paused ? 'lit' : '')} />
            {label}
          </span>
          {running && live && !s.paused && (
            <div ref={menu} className="worker-menu-anchor">
              <button
                className="icon-btn glass"
                aria-label="Worker window controls"
                aria-expanded={more}
                onClick={() => setMore(!more)}
              >
                <Icon name="more" />
              </button>
              {more && (
                <div className="worker-menu">
                  {['minimize', 'restore'].map((op) => (
                    <Button
                      key={op}
                      icon={op === 'minimize' ? 'minus' : 'square'}
                      onClick={() => {
                        post(op);
                        setMore(false);
                      }}
                    >
                      {op === 'minimize' ? 'Minimize worker' : 'Restore worker'}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {running ? (
          <div className="scene-live">
            <div className="scene-identity">
              <Art key={focus} id={focus} />
              <div>
                <span className="scene-kicker">
                  {s.rotation ? 'Game ' + (current + 1) + ' of ' + s.queue.length : 'Local session'}
                </span>
                <h2 title={title.name}>{title.name}</h2>
              </div>
            </div>
            <div className="scene-clock">
              <strong>{clock(s.elapsed)}</strong>
              {hasTimer && <span>/ {clock(s.duration)}</span>}
            </div>
            {hasTimer && (
              <div
                className="scene-progress"
                role="progressbar"
                aria-label="Game time elapsed"
                aria-valuenow={Math.round(percent)}
              >
                <i style={{ width: percent + '%' }} />
              </div>
            )}
            <div className="scene-caption">
              {s.paused
                ? pauseText(s)
                : hasTimer
                  ? (next ? 'Next · ' + game(next.id).name : 'Last game') + ' in ' + clock(s.remaining)
                  : 'Elapsed time in this session'}
            </div>
          </div>
        ) : (
          <div className="scene-idle">
            <span className="scene-kicker">
              {queued ? 'Rotation ready' : s.queue.length ? 'First in queue' : 'Local sessions'}
            </span>
            <h2>{queued ? s.queue.length + ' games queued' : s.queue.length ? title.name : 'Ready to play?'}</h2>
            <p>
              {queued
                ? (s.randomDurations ? 'Random durations on start' : span(total) + ' per cycle') +
                  ' · ' +
                  (s.repeat ? 'Repeats' : 'Plays once')
                : s.queue.length
                  ? 'Add one more game to start a rotation.'
                  : 'Pick a game or build a rotation.'}
            </p>
          </div>
        )}
        <div className="scene-bottom">
          {running ? (
            <>
              <Transport app={app} />
              <div className="process-meta" title="Worker private memory and cumulative CPU time">
                {s.memory != null && <span>{s.memory.toFixed(1)} MiB</span>}
                {s.cpu != null && <span>CPU {s.cpu.toFixed(2)} s</span>}
              </div>
            </>
          ) : (
            <>
              <Button
                icon={queued || focus ? 'play' : 'library'}
                kind="primary"
                disabled={!s.ready || s.cleanupBlocked}
                onClick={() => (queued ? app.rotate() : focus ? app.start(focus) : app.go('Library'))}
              >
                {queued ? 'Start rotation' : focus ? 'Start solo' : 'Browse library'}
              </Button>
              <Button icon={queued ? 'sliders' : 'plus'} onClick={() => app.go(queued || !focus ? 'Rotation' : 'Library')}>
                {queued ? 'Edit queue' : focus ? 'Add games' : 'Build rotation'}
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
function Weekly({ app }) {
  const s = app.state,
    stats = s.stats;
  const max = Math.max(1, ...stats.days),
    [selected, setSelected] = useState(null);
  return (
    <section className="panel weekly">
      <div className="panel-heading">
        <h2>Session statistics</h2>
        <button className="text-button" onClick={() => app.go('History')}>
          History <Icon name="arrow" size={15} />
        </button>
      </div>
      <div className="week-totals">
        <div>
          <strong>{span(stats.hours * 3600)}</strong>
          <span>Last 7 days</span>
        </div>
        <div>
          <strong>{stats.sessions}</strong>
          <span>Sessions</span>
        </div>
        <div>
          <strong>{stats.titles}</strong>
          <span>Unique titles</span>
        </div>
      </div>
      <div className="week-plot" role="group" aria-label="Local session time per day" onMouseLeave={() => setSelected(null)}>
        {stats.days.map((hours, i) => (
          <button
            type="button"
            key={i}
            aria-label={stats.labels[i] + ' ' + span(hours * 3600)}
            onFocus={() => setSelected(i)}
            onBlur={() => setSelected(null)}
            onMouseEnter={() => setSelected(i)}
            onClick={() => setSelected(i)}
            className={'day-bar ' + (selected === i ? 'highlight ' : '') + (i === 6 ? 'today' : '')}
          >
            <div>
              <i style={{ height: (100 * hours) / max + '%' }} />
              {selected === i && <b>{span(hours * 3600)}</b>}
            </div>
            <span>{stats.labels[i] || '—'}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// The user can clear the field to replace the value without racing the native one-second clock.
function Minutes({ value, onCommit, label, disabled = false }) {
  const [draft, setDraft] = useState(null);
  const skip = useRef(false);
  const invalid = draft != null && (!Number.isInteger(Number(draft)) || Number(draft) < 1 || Number(draft) > 1440);
  return (
    <input
      aria-label={label}
      className="minute-input"
      type="number"
      min="1"
      max="1440"
      step="1"
      disabled={disabled}
      value={draft ?? value}
      aria-invalid={invalid}
      title={invalid ? 'Choose 1–1440 whole minutes' : 'Minutes · Enter to apply, Escape to cancel'}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Enter') {
          e.preventDefault();
          skip.current = e.key === 'Escape';
          if (!invalid || skip.current) e.currentTarget.blur();
          else e.currentTarget.reportValidity();
        }
      }}
      onBlur={() => {
        if (!skip.current && draft != null && !invalid && Number(draft) !== value) onCommit(Number(draft));
        skip.current = false;
        setDraft(null);
      }}
      required
    />
  );
}
function Budget({ app, game }) {
  const s = app.state,
    { current, rest, total } = rotationTime(s);
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState('120');
  const [hover, setHover] = useState(null);
  React.useEffect(()=>{
    if(!open)return;
    const close=e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]'))setOpen(false)};
    document.addEventListener('keydown',close);
    return ()=>document.removeEventListener('keydown',close);
  },[open]);
  const plan = budgetPlan(s.queue, current, Number(draft));
  const items = open && plan.valid ? plan.entries : s.queue.slice(current + 1);
  const changedByRandom = !s.rotation && s.randomDurations;
  const estimate = !s.paused && rest > 0 && !changedByRandom && (!s.running || s.rotation);
  const finish = new Date(Date.now() + rest * 1000);
  const clockLabel = finish.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const endLabel =
    finish.toDateString() === new Date().toDateString()
      ? clockLabel
      : finish.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ' + clockLabel;
  if (!s.queue.length) return null;
  return (
    <section className="budget">
      <div className="budget-head">
        <div>
          <span className="overline">{s.rotation ? 'Left in this cycle' : 'Queue duration'}</span>
          <strong>
            {span(rest)}
            {estimate && (
              <small>
                {s.rotation ? ' · Cycle ends ' : ' · If started now, ends '}
                {endLabel}
              </small>
            )}
          </strong>
        </div>
        <Button
          icon="clock"
          disabled={!open && !plan.count}
          title={open ? 'Close planner' : plan.count ? 'Distribute minutes' : 'No unlocked upcoming games'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Close planner' : 'Fit to time'}
        </Button>
      </div>
      {items.length > 0 && (
        <div className="timeline" onMouseLeave={() => setHover(null)}>
          {items.map((item, i) => (
            <i
              key={item.id}
              className={item.locked ? 'fixed' : ''}
              onMouseEnter={() => setHover(i)}
              title={game(item.id).name + ' · ' + item.minutes + ' min'}
              style={{ flexGrow: item.minutes, '--tone': (i * 37) % 85 }}
            />
          ))}
        </div>
      )}
      <p className="small muted">
        {items[hover]
          ? game(items[hover].id).name + ' · ' + items[hover].minutes + ' min'
          : changedByRandom
            ? 'Start times will change when durations are randomized.'
            : s.rotation
              ? 'Upcoming games only · ' + span(total) + ' full cycle'
              : s.queue.length + ' games · ' + (s.repeat ? 'Repeat on' : 'One cycle')}
      </p>
      {open && (
        <div className="plan-details">
          <p>
            {s.rotation ? 'Split time across upcoming games only.' : 'Split time across this queue.'} Locked durations count
            toward the total.
          </p>
          {changedByRandom ? (
            <Button onClick={() => app.randomConfig(false, s.rerollDurations)}>Turn off randomize on start</Button>
          ) : (
            <>
              <div className="budget-options">
                <input
                  type="number"
                  aria-label="Time budget in minutes"
                  value={draft}
                  min={plan.min}
                  max={plan.max}
                  onChange={(e) => setDraft(e.target.value)}
                />{' '}
                min
                {[60, 120, 180, 240].map((n) => (
                  <button key={n} className={'filter ' + (+draft === n ? 'selected' : '')} onClick={() => setDraft(String(n))}>
                    {n / 60}h
                  </button>
                ))}
              </div>
              <span role="status">
                {!plan.count
                  ? (current + 1 >= s.queue.length ? 'No upcoming games.' : 'Unlock at least one upcoming game.')
                  : plan.valid
                    ? plan.count +
                      ' unlocked · ' +
                      plan.each +
                      (plan.extra ? '–' + (plan.each + 1) : '') +
                      ' min each · ' +
                      plan.fixed +
                      ' min locked'
                    : 'Enter ' + plan.min + '–' + plan.max + ' whole minutes.'}
              </span>
              {plan.valid && (
                <div className="plan-preview">
                  {plan.entries.map((x) => (
                    <div key={x.id}>
                      <span>{game(x.id).name}</span>
                      <b>
                        {x.locked ? 'Locked · ' : ''}
                        {x.minutes} min
                      </b>
                    </div>
                  ))}
                </div>
              )}
              <Button
                kind="primary"
                disabled={!plan.valid || s.queuePending}
                onClick={() => {
                  if (live) {
                    app.setState({ queuePending: true });
                    post('fitQueue', { revision: s.queueRevision, activeId: s.activeQueueId || '', minutes: Number(draft) });
                  } else app.setState({ queue: [...s.queue.slice(0, current + 1), ...plan.entries] });
                  setOpen(false);
                }}
              >
                Apply time budget
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
module.exports = { timerStatus, Transport, pauseText, SessionHero, SessionBar, Weekly, Minutes, Budget };
