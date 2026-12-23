import React, { useState, useMemo } from 'react';
import { span, dayKey } from './studio-model';
import { percent, validPercent } from './visual-system';
import { Icon } from './elements';

// Bucket by the *local start date*, exactly like the history export.
export function CalendarStrip({ records, day, onDay, range }) {
  const now = new Date();
  const [weeks, setWeeks] = useState(0);
  const count = range || 30;
  const totals = new Map();
  for (const r of records) {
    if (!Number.isFinite(r.hours)) continue;
    const key = r.start?.slice(0, 10);
    totals.set(key, (totals.get(key) || 0) + Math.max(0, r.hours) * 3600);
  }
  const bins = Array.from({ length: count }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - count + 1 + i - weeks * count);
    const key = dayKey(date);
    return { key, date, seconds: totals.get(key) || 0 };
  });
  const format = (date) => date.toLocaleDateString('en', { day: 'numeric', month: 'short' });
  const previous = records.some((r) => r.start?.slice(0, 10) < bins[0].key);
  return <>
    <div className="spread"><b>Daily playtime</b><div className="flex">
      {previous&&<button className="btn flat icon" aria-label="Earlier dates" onClick={()=>{onDay('');setWeeks(weeks+1)}}><Icon name="left" size={16}/></button>}
      {day?<button className="btn flat link" onClick={()=>onDay('')} aria-label="Clear day"><Icon name="close" size={14}/>{day}</button>
          :<small>{format(bins[0].date)} – {format(bins[count-1].date)}</small>}
      {weeks>0&&<button className="btn flat icon" aria-label="Later dates" onClick={()=>{onDay('');setWeeks(weeks-1)}}><Icon name="chevron" size={16}/></button>}
    </div></div>
    <div className={'heat h'+(count===1?7:count)}>{bins.map(({date,key,seconds})=>
      <button key={key} aria-label={'Sessions on '+key} title={format(date)+' · '+span(seconds)}
        className={seconds>2240?'bright':''} aria-pressed={day===key}
        style={{'--level':seconds?Math.min(100,24+seconds/76)+'%':'0%'}} onClick={()=>onDay(day===key?'':key)}>{date.getDate()}</button>
    )}</div>
  </>
}
const metrics = ['cpu', 'ram', 'gpu', 'vram'];
const timestamp = (t) =>
  new Date(t).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
export function Trace({ history, range }) {
  const [hidden, setHidden] = useState([]),
    [at, setAt] = useState(null);
  const { data, paths, first, last } = useMemo(() => {
    const stop = Date.now(),
      start = stop - range * 1000;
    const points = history
      .map((d) => ({ ...d, time: Date.parse(d.timestamp) }))
      .filter((d) => d.time >= start && d.time <= stop);
    const first = points[0]?.time ?? start,
      last = points.at(-1)?.time ?? stop;
    const data = points.map((d) => ({ ...d, x: (1000 * (d.time - first)) / Math.max(1000, last - first) }));
    const paths = {};
    for (const k of metrics) {
      let draw = false;
      paths[k] = data.reduce((path, d) => {
        if (!validPercent(d[k])) {
          draw = false;
          return path;
        }
        const v = path + (draw ? 'L' : 'M') + d.x.toFixed(2) + ' ' + (100 - d[k]).toFixed(2);
        draw = true;
        return v;
      }, '');
    }
    return { data, paths, first, last };
  }, [history, range]);
  const point =
    at === null
      ? data.at(-1)
      : data.reduce((near, d) => (!near || Math.abs(d.time - at) < Math.abs(near.time - at) ? d : near), null);
  const enabled = metrics.filter((m) => !hidden.includes(m));
  return (
    <section className="trace">
      <div className="trace-controls">
        <div>
          <b>Utilization</b>
          <span>{point ? timestamp(point.time) : 'Waiting for readings'}</span>
        </div>
        {metrics.map((k) => (
          <button
            key={k}
            aria-pressed={enabled.includes(k)}
            style={{ '--trace': 'var(--metric-' + k + ')' }}
            aria-label={'Toggle ' + k.toUpperCase() + ' trace'}
            onClick={() =>
              setHidden(hidden.includes(k) ? hidden.filter((x) => x !== k) : enabled.length === 1 ? [] : [...hidden, k])
            }
          >
            <i />
            {k.toUpperCase()} <b>{percent(point?.[k])}</b>
          </button>
        ))}
      </div>
      {!data.length ? (
        <p className="muted">Readings appear as they arrive.</p>
      ) : (
        <>
          <div
            className="trace-plot"
            role="slider"
            aria-label="Inspect resource samples"
            tabIndex={0}
            aria-valuemin={0}
            aria-valuenow={Math.max(0, data.indexOf(point))}
            aria-valuemax={data.length - 1}
            aria-valuetext={
              point ? timestamp(point.time) + ' ' + enabled.map((k) => k + ' ' + percent(point[k])).join(', ') : ''
            }
            onKeyDown={(e) => {
              if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
                e.preventDefault();
                setAt(
                  data[Math.min(data.length - 1, Math.max(0, data.indexOf(point) + (e.key === 'ArrowRight' ? 1 : -1)))].time,
                );
              }
            }}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setAt(first + ((e.clientX - rect.x) * (last - first)) / rect.width);
            }}
            onPointerLeave={() => setAt(null)}
            onBlur={() => setAt(null)}
          >
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
              {enabled.map((k) => (
                <path
                  key={k}
                  d={paths[k]}
                  vectorEffect="non-scaling-stroke"
                  stroke={'var(--metric-' + k + ')'}
                  fill="none"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              ))}
            </svg>
            {[0, 25, 50, 75, 100].map((n) => (
              <span key={n} style={{ top: n + '%' }}>
                {100 - n}%
              </span>
            ))}
            {point && (
              <div style={{ left: point.x / 10 + '%' }}>
                {enabled.map(
                  (k) =>
                    validPercent(point[k]) && (
                      <i key={k} style={{ top: 100 - point[k] + '%', background: 'var(--metric-' + k + ')' }} />
                    ),
                )}
              </div>
            )}
          </div>
          <footer>
            <span>{timestamp(first)}</span>
            <span>Move across the chart to inspect a sample</span>
            <span>{timestamp(last)}</span>
          </footer>
        </>
      )}
    </section>
  );
}
