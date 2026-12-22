import React, { useState, useMemo } from 'react';
import { span, dayKey } from './studio-model';
import { percent, validPercent } from './visual-system';
import { Icon } from './elements';

// Bucket by the *local start date*, exactly like the history export.
export function CalendarStrip({ records, day, onDay, range }) {
  const now = new Date();
  const [weeks, setWeeks] = useState(0);
  const count = range === 7 || range === 1 ? 7 : 14;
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
  const max = Math.max(1, ...bins.map((b) => b.seconds));
  const format = (date) => date.toLocaleDateString('en', { day: 'numeric', month: 'short' });
  const previous = records.some((r) => r.start?.slice(0, 10) < bins[0].key);
  return (
    <section className="calendar-strip">
      <div className="calendar-caption">
        <Icon name="calendar" size={17} />
        <strong>
          {format(bins[0].date)} – {format(bins[count - 1].date)}
        </strong>
        <span>Session time by start date</span>
        {day && (
          <button className="text-button" onClick={() => onDay('')}>
            Clear {day} <Icon name="close" size={14} />
          </button>
        )}
        <button
          className="icon-btn"
          disabled={!previous}
          aria-label="Earlier dates"
          onClick={() => {
            onDay('');
            setWeeks(weeks + 1);
          }}
        >
          <Icon name="left" size={16} />
        </button>
        <button
          className="icon-btn"
          disabled={!weeks}
          aria-label="Later dates"
          onClick={() => {
            onDay('');
            setWeeks(Math.max(0, weeks - 1));
          }}
        >
          <Icon name="chevron" size={16} />
        </button>
      </div>
      <div className="daily-bars">
        {bins.map((b) => (
          <button
            key={b.key}
            aria-pressed={day === b.key}
            aria-label={'Sessions on ' + b.key}
            title={format(b.date) + ' · ' + span(b.seconds)}
            disabled={!b.seconds && day !== b.key}
            onClick={() => onDay(day === b.key ? '' : b.key)}
          >
            <div style={{ height: Math.max(3, (100 * b.seconds) / max) + '%' }}>
              <span>{span(b.seconds)}</span>
            </div>
            <small>{b.date.getDate()}</small>
          </button>
        ))}
      </div>
    </section>
  );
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
