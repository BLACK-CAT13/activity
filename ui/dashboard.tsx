const R = window.React;
const { Trace } = require('./insights.tsx');
const { useState, useEffect, useRef } = R;
const { finite, fmt, percent, secondary, gauge, layoutSpan } = require('./visual-system.js');
const names = {
  activity: 'Current activity',
  queue: 'Rotation queue',
  stats: 'Session statistics',
  resources: 'System resources',
  recent: 'Recent sessions',
  quickPlay: 'Quick launch',
  cpu: 'CPU monitor',
  ram: 'RAM monitor',
  gpu: 'GPU monitor',
  vram: 'VRAM monitor',
  temperature: 'GPU temperature',
  power: 'GPU power',
  app: 'Application resources',
};
const defaultLayout = [
  { id: 'activity', w: 7, h: 352 },
  { id: 'queue', w: 5, h: 352 },
  { id: 'stats', w: 7, h: 298 },
  { id: 'resources', w: 5, h: 298 },
];
function read(k, f) {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? f;
  } catch {
    return f;
  }
}
function write(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}
function clean(v) {
  if (!Array.isArray(v)) return defaultLayout;
  const seen = new Set();
  return v
    .filter((x) => x && Object.prototype.hasOwnProperty.call(names, x.id) && !seen.has(x.id) && seen.add(x.id))
    .map((x) => ({ id: x.id, w: layoutSpan(x.w), h: Math.max(200, Math.min(900, Math.round(Number(x.h) || 310))) }));
}
function Dashboard({ widgets, edit }) {
  const [layout, setLayout] = useState(() => clean(read('activity-dashboard-v53', defaultLayout)));
  const [add, setAdd] = useState('cpu'),
    [saved, setSaved] = useState(() => read('activity-layouts-v53', {})),
    [name, setName] = useState(''),
    [choice, setChoice] = useState(''),
    [undo, setUndo] = useState([]);
  const grid = useRef(null),
    drag = useRef(null),
    resize = useRef(null);
  useEffect(() => write('activity-dashboard-v53', layout), [layout]);
  useEffect(() => write('activity-layouts-v53', saved), [saved]);
  const change = (next) => {
    setUndo((u) => [...u.slice(-19), layout]);
    setLayout(clean(next));
  };
  const move = (id, to) => {
    const a = layout.slice(),
      i = a.findIndex((x) => x.id === id);
    if (i < 0 || to < 0 || to >= a.length || i === to) return;
    const item = a.splice(i, 1)[0];
    a.splice(to, 0, item);
    change(a);
  };
  const startResize = (e, item) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    resize.current = {
      id: item.id,
      x: e.clientX,
      y: e.clientY,
      w: item.w,
      h: item.h,
      unit: (grid.current.clientWidth + parseFloat(getComputedStyle(grid.current).columnGap || 0)) / 12,
      old: layout,
    };
  };
  const resizing = (e) => {
    const r = resize.current;
    if (!r) return;
    setLayout((v) =>
      v.map((x) =>
        x.id === r.id
          ? {
              ...x,
              w: Math.max(3, Math.min(12, r.w + Math.round((e.clientX - r.x) / r.unit))),
              h: Math.max(200, Math.min(900, r.h + Math.round(e.clientY - r.y))),
            }
          : x,
      ),
    );
  };
  const endResize = () => {
    const r = resize.current;
    if (!r) return;
    setUndo((u) => [...u.slice(-19), r.old]);
    resize.current = null;
  };
  const avail = Object.keys(names).filter((x) => !layout.some((y) => y.id === x));
  return (
    <>
      <div className="dashboard-toolbar">
        {edit && (
          <>
            <button
              className="btn"
              disabled={!undo.length}
              onClick={() => {
                setLayout(undo[undo.length - 1]);
                setUndo(undo.slice(0, -1));
              }}
            >
              Undo
            </button>
            <button className="btn" onClick={() => change(defaultLayout)}>
              Reset layout
            </button>
            <select
              aria-label="Add widget"
              value={avail.includes(add) ? add : avail[0] || ''}
              onChange={(e) => setAdd(e.target.value)}
            >
              {avail.map((x) => (
                <option key={x} value={x}>
                  {names[x]}
                </option>
              ))}
            </select>
            <button
              className="btn"
              disabled={!avail.length}
              onClick={() => change([...layout, { id: avail.includes(add) ? add : avail[0], w: 6, h: 310 }])}
            >
              Add widget
            </button>
            <input
              aria-label="Layout name"
              placeholder="Layout name"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button className="btn" disabled={!name.trim()} onClick={() => setSaved((v) => ({ ...v, [name.trim()]: layout }))}>
              Save layout
            </button>
            <select aria-label="Saved dashboard layout" value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">Saved layouts</option>
              {Object.keys(saved).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button className="btn" disabled={!choice || !saved[choice]} onClick={() => change(saved[choice])}>
              Load
            </button>
            <button
              className="btn"
              disabled={!choice || !saved[choice]}
              onClick={() => {
                setSaved((v) => {
                  const n = { ...v };
                  delete n[choice];
                  return n;
                });
                setChoice('');
              }}
            >
              Delete
            </button>
          </>
        )}
      </div>
      <div ref={grid} className={'dashboard activity-dashboard ' + (edit ? 'dashboard-edit' : '')}>
        {layout.map((item, i) => (
          <div
            key={item.id}
            className="widget-frame"
            data-widget={item.id}
            data-wide={item.w > 6 ? 'true' : 'false'}
            style={{ '--widget-width': item.w, '--widget-height': item.h + 'px' }}
            onDragOver={(e) => {
              if (edit && drag.current) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }
            }}
            onDrop={(e) => {
              if (!edit || !drag.current) return;
              e.preventDefault();
              move(drag.current, i);
              drag.current = null;
            }}
          >
            {edit && (
              <div className="widget-tools">
                <span
                  draggable
                  onDragStart={(e) => {
                    drag.current = item.id;
                    e.dataTransfer.setData('text/plain', item.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => (drag.current = null)}
                  className="widget-drag"
                >
                  ⋮⋮ {names[item.id]}
                </span>
                <button
                  className="icon-btn"
                  aria-label={'Move ' + names[item.id] + ' earlier'}
                  disabled={i === 0}
                  onClick={() => move(item.id, i - 1)}
                >
                  ←
                </button>
                <button
                  className="icon-btn"
                  aria-label={'Move ' + names[item.id] + ' later'}
                  disabled={i === layout.length - 1}
                  onClick={() => move(item.id, i + 1)}
                >
                  →
                </button>
                <button
                  className="icon-btn"
                  aria-label={'Remove ' + names[item.id]}
                  onClick={() => change(layout.filter((x) => x.id !== item.id))}
                >
                  ×
                </button>
              </div>
            )}
            {widgets[item.id]}
            {edit && (
              <button
                className="widget-resize"
                aria-label={'Resize ' + names[item.id]}
                onPointerDown={(e) => startResize(e, item)}
                onPointerMove={resizing}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onKeyDown={(e) => {
                  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
                  e.preventDefault();
                  change(
                    layout.map((x) =>
                      x.id === item.id
                        ? {
                            ...x,
                            w: x.w + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0),
                            h: x.h + (e.key === 'ArrowDown' ? 20 : e.key === 'ArrowUp' ? -20 : 0),
                          }
                        : x,
                    ),
                  );
                }}
              >
                ↘
              </button>
            )}
          </div>
        ))}
      </div>
      {!layout.length && <p className="section-copy">Dashboard is empty. Use Customize dashboard to add widgets.</p>}
    </>
  );
}

const metrics = {
  cpu: ['CPU', '%'],
  ram: ['RAM', '%'],
  gpu: ['GPU', '%'],
  vram: ['VRAM', '%'],
  gpuTemp: ['GPU temperature', '°C'],
  gpuPower: ['GPU power', ' W'],
  appMemory: ['Activity private memory', ' MiB'],
};
const quick = ['cpu', 'ram', 'gpu', 'vram'];
const styles = ['compact', 'rings', 'details', 'history'];
const color = (k) => (quick.includes(k) ? 'var(--metric-' + k + ')' : 'var(--accent)');
const validStyle = (s) =>
  styles.includes(s) ? s : s === 'line' || s === 'bar' ? 'history' : s === 'gauge' ? 'rings' : 'compact';
function Ring({ value, label, metric }) {
  const ok = finite(value) && value >= 0 && value <= 100;
  return (
    <div
      className="monitor-ring"
      style={{ '--metric-color': color(metric) }}
      role="img"
      aria-label={label + ' ' + percent(value)}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" className="ring-track" />
        {ok && value > 0 && (
          <circle
            cx="50"
            cy="50"
            r="42"
            pathLength="100"
            strokeDasharray={gauge(value) + ' 100'}
            className="ring-value"
            transform="rotate(-90 50 50)"
          />
        )}
      </svg>
      <b>{percent(value)}</b>
    </div>
  );
}
function Meter({ value, metric, label }) {
  return (
    <div
      className="monitor-meter"
      style={{ '--metric-color': color(metric) }}
      role="img"
      aria-label={label + ' ' + percent(value)}
    >
      <div style={{ width: gauge(value) + '%' }} />
    </div>
  );
}
function Trend({ history = [], metric, range = 60, chart = 'line' }) {
  const limit = Date.now() - range * 1000,
    points = history.filter((x) => Date.parse(x.timestamp) >= limit),
    unit = metrics[metric]?.[1] || '',
    max = unit === '%' ? 100 : Math.max(1, ...points.map((x) => x[metric]).filter(finite)),
    stride = Math.max(1, Math.ceil(points.length / 180));
  const values = points
    .filter((_, i) => i % stride === 0 || i === points.length - 1)
    .map((x) => ({ x: Math.max(0, Math.min(240, (240 * (Date.parse(x.timestamp) - limit)) / (range * 1000))), v: x[metric] }));
  if (!values.some((x) => finite(x.v))) return <div className="resource-empty">No history yet</div>;
  const pos = (p) => [p.x, 46 - 40 * Math.max(0, Math.min(1, p.v / max))],
    path = values.reduce(
      (a, p, i) => (!finite(p.v) ? a : a + (i === 0 || !finite(values[i - 1].v) ? 'M' : 'L') + pos(p).join(' ')),
      '',
    );
  return (
    <svg
      className="monitor-trend"
      viewBox="0 0 240 50"
      preserveAspectRatio="none"
      aria-label={metric + ' history'}
      role="img"
      style={{ '--metric-color': color(metric) }}
    >
      <path d="M0 6H240 M0 26H240 M0 46H240" className="trend-grid" />
      {chart === 'bar' ? (
        values
          .filter((p) => finite(p.v))
          .map((p, i) => {
            const [x, y] = pos(p);
            return (
              <rect
                key={i}
                x={Math.min(238, x)}
                y={y}
                width={Math.max(1, Math.min(6, 220 / values.length))}
                height={46 - y}
                fill="var(--metric-color)"
                opacity=".8"
              />
            );
          })
      ) : (
        <>
          <path d={path} className="trend-line" />
          {values
            .filter((p, i) => finite(p.v) && !finite(values[i - 1]?.v) && !finite(values[i + 1]?.v))
            .map((p, i) => (
              <circle key={i} cx={pos(p)[0]} cy={pos(p)[1]} r="2" fill="var(--metric-color)" />
            ))}
        </>
      )}
    </svg>
  );
}
function QuickCard({ metric, sample, style, history, range, chart }) {
  const label = metrics[metric][0],
    unit = metrics[metric][1],
    value = sample?.[metric],
    isPct = unit === '%',
    aux = secondary(metric, sample);
  return (
    <article
      className={'monitor-card monitor-' + style + (isPct ? '' : ' monitor-scalar')}
      data-metric={metric}
      style={{ '--metric-color': color(metric) }}
    >
      {isPct && style !== 'history' ? (
        <Ring value={value} metric={metric} label={label} />
      ) : (
        <strong className="monitor-number">{isPct ? percent(value) : fmt(value, unit)}</strong>
      )}
      <div className="monitor-label">
        <strong>{label}</strong>
        {aux && (
          <span
            className="monitor-secondary"
            title={metric === 'cpu' || metric === 'gpu' ? 'Temperature' : 'Used / total memory'}
          >
            {(metric === 'cpu' || metric === 'gpu') && aux === 'N/A' ? 'Temp N/A' : aux}
          </span>
        )}
      </div>
      {style === 'details' && isPct && <Meter value={value} metric={metric} label={label} />}{' '}
      {(style === 'history' || style === 'details' || !isPct) && (
        <Trend history={history} metric={metric} range={range} chart={chart} />
      )}
    </article>
  );
}
function ResourcePanel({ sample, history = [], metric, live, onDetails, full = false, extended, onExtended }) {
  const key = full ? 'full' : metric || 'all';
  const [style, setStyle] = useState(() => validStyle(read('activity-resource-style-' + key, 'compact'))),
    [range, setRange] = useState(() => read('activity-resource-range-' + key, 60)),
    [chart, setChart] = useState(() => read('activity-resource-chart-' + key, 'line'));
  useEffect(() => write('activity-resource-style-' + key, style), [style]);
  useEffect(() => write('activity-resource-range-' + key, range), [range]);
  useEffect(() => write('activity-resource-chart-' + key, chart), [chart]);
  const keys = metric ? [metric] : quick;
  const stale = sample && Date.now() - Date.parse(sample.timestamp) > 15000;
  return (
    <section className="panel resource-panel monitor-panel">
      <div className="monitor-heading">
        <h2>{metric ? metrics[metric][0] : 'System resources'}</h2>
        <div className="monitor-heading-actions">
          {live && sample && <span className="monitor-live">{window.activityDemo ? 'Demo' : stale ? 'Last sample' : 'Live'}</span>}
          {onDetails && (
            <button className="text-button" onClick={onDetails}>
              Full monitor →
            </button>
          )}
        </div>
      </div>
      <div className="monitor-options">
        <label>
          {full && <span>Style</span>}
          <select aria-label="Monitor style" value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="compact">Compact</option>
            <option value="rings">Rings</option>
            <option value="details">Detailed</option>
            <option value="history">History</option>
          </select>
        </label>
        {(style === 'history' || style === 'details' || (metric && !quick.includes(metric))) && (
          <>
            <select aria-label="Graph history range" value={range} onChange={(e) => setRange(Number(e.target.value))}>
              <option value={60}>1 min</option>
              <option value={300}>5 min</option>
              <option value={900}>15 min</option>
              <option value={3600}>1 hour</option>
            </select>
            <select aria-label="Graph style" value={chart} onChange={(e) => setChart(e.target.value)}>
              <option value="line">Line</option>
              <option value="bar">Bars</option>
            </select>
          </>
        )}
      </div>
      <div className={'monitor-grid style-' + style + (metric ? ' monitor-single' : '')}>
        {keys.map((k) => (
          <QuickCard key={k} metric={k} sample={sample} style={style} history={history} range={range} chart={chart} />
        ))}
      </div>
      {!live ? (
        <p className="monitor-foot">Design preview · No live measurements</p>
      ) : !sample ? (
        <p className="monitor-foot">Waiting for native readings</p>
      ) : !finite(sample.cpuTemp) && (!metric || metric === 'cpu') ? (
        <div className="monitor-foot">
          {extended === false && onExtended ? (
            <button className="text-button" onClick={() => onExtended(true)}>
              Enable CPU temperature sensors
            </button>
          ) : sample.sensorStatus === 'Extended sensors disabled' ? (
            'Enable extended sensors in Resources for CPU temperature.'
          ) : (
            'CPU temperature unavailable or initializing.'
          )}
        </div>
      ) : null}
    </section>
  );
}
function DetailValue({ label, value }) {
  return (
    <div className="detail-value">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
function DetailPanel({ kind, sample, history, range, chart }) {
  const cpu = kind === 'cpu',
    m = cpu ? 'cpu' : 'gpu',
    memory = cpu ? 'ram' : 'vram',
    device = cpu ? sample?.cpuName : sample?.gpuName;
  return (
    <section className="panel monitor-detail" data-detail={m}>
      <div className="monitor-heading">
        <h2>{cpu ? 'CPU details' : 'GPU details'}</h2>
        <span className="device-name">{device || 'Device name unavailable'}</span>
      </div>
      <div className="detail-body">
        <div className="detail-ring">
          <Ring value={sample?.[m]} metric={m} label={m.toUpperCase()} />
          <span>{m.toUpperCase()} utilization</span>
        </div>
        <div className="detail-content">
          <div className="detail-memory">
            <div>
              <span>{cpu ? 'Physical memory' : 'Dedicated memory'}</span>
              <strong>{secondary(memory, sample)}</strong>
            </div>
            <Meter metric={memory} value={sample?.[memory]} label={cpu ? 'RAM' : 'VRAM'} />
          </div>
          <div className="detail-values">
            <DetailValue label="Temperature" value={fmt(sample?.[m + 'Temp'], '°C', 0)} />
            {cpu ? (
              <>
                <DetailValue label="Average core clock" value={fmt(sample?.cpuClock, ' MHz', 0)} />
                <DetailValue label="Available logical processors" value={fmt(sample?.logicalProcessors, '', 0)} />
                <DetailValue label="Package power" value={fmt(sample?.cpuPower, ' W', 1)} />
              </>
            ) : (
              <>
                <DetailValue label="Power draw" value={fmt(sample?.gpuPower, ' W', 1)} />
                <DetailValue label="GPU clock" value={fmt(sample?.gpuClock, ' MHz', 0)} />
                <DetailValue
                  label="Fan speed"
                  value={finite(sample?.gpuFanRpm) ? fmt(sample.gpuFanRpm, ' RPM', 0) : fmt(sample?.gpuFan, '%', 0)}
                />
              </>
            )}
          </div>
          <div className="detail-history">
            <span>Utilization history</span>
            <Trend history={history} metric={m} range={range} chart={chart} />
          </div>
        </div>
      </div>
      {cpu && (
        <div className="detail-cores">
          <h3>Per-core utilization</h3>
          {sample?.cores?.length ? (
            <div className="core-grid">
              {sample.cores.map((core, i) => (
                <div className="core-item" key={i} title={core.name}>
                  <span>{core.name.split(' / ').pop()}</span>
                  <b>{percent(core.load)}</b>
                  <Meter value={core.load} metric="cpu" label={core.name} />
                </div>
              ))}
            </div>
          ) : (
            <p className="monitor-foot">Enable extended sensors below. Unavailable readings remain N/A.</p>
          )}
        </div>
      )}
    </section>
  );
}
function Comparison({ sample, history, range }) {
  const [baseline, setBaseline] = useState(null);
  const since = Date.now() - range * 1000;
  const data = history.filter((x) => Date.parse(x.timestamp) >= since);
  const isFresh = sample && Date.now() - Date.parse(sample.timestamp) < 15000;
  const baselineTime = baseline ? new Date(baseline.timestamp).toLocaleTimeString() : '';
  return (
    <section className="panel monitor-detail compare-panel">
      <div className="monitor-heading">
        <h2>Usage over {range === 3600 ? '1 hour' : range / 60 + ' min'}</h2>
        <div className="monitor-heading-actions">
          {baseline && (
            <button className="text-button" onClick={() => setBaseline(null)}>
              Clear baseline
            </button>
          )}
          <button className="btn" disabled={!isFresh} onClick={() => setBaseline(sample)}>
            {baseline ? 'Replace baseline' : 'Mark baseline'}
          </button>
        </div>
      </div>
      <div className="comparison-grid">
        {quick.map((key) => {
          const values = data.map((s) => s[key]).filter((x) => finite(x) && x >= 0 && x <= 100);
          const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
          const diff = baseline && isFresh && finite(sample[key]) && finite(baseline[key]) ? sample[key] - baseline[key] : null;
          return (
            <div key={key} style={{ '--metric-color': color(key) }}>
              <strong>{metrics[key][0]}</strong>
              <div className="comparison-values">
                <span>
                  Avg <b>{percent(average)}</b>
                </span>
                <span>
                  Peak <b>{percent(values.length ? Math.max(...values) : null)}</b>
                </span>
              </div>
              {baseline && (
                <span className="baseline-change">
                  {finite(diff) ? (diff > 0 ? '+' : '') + fmt(diff, ' pp', 1) : 'N/A'} since {percent(baseline[key])}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="monitor-foot">
        {baseline ? 'Changes in percentage points since ' + baselineTime + '. ' : ''}Based on available samples. Missing
        readings are excluded.
      </p>
    </section>
  );
}
function FullResources({ sample, history = [], live, seconds, onInterval, extended, onExtended }) {
  const [range, setRange] = useState(() => read('activity-detail-range', 300)),
    [chart, setChart] = useState(() => read('activity-detail-chart', 'line'));
  useEffect(() => write('activity-detail-range', range), [range]);
  useEffect(() => write('activity-detail-chart', chart), [chart]);
  return (
    <div className="resource-page">
      <div className="page-header">
        <div>
          <h1>Resources</h1>
          <p>Live system and application performance</p>
        </div>
        <div className="monitor-options page-monitor-options">
          <label>
            Refresh{' '}
            <select aria-label="Resource refresh interval" value={seconds} onChange={(e) => onInterval(Number(e.target.value))}>
              <option value={1}>1 second</option>
              <option value={2}>2 seconds</option>
              <option value={5}>5 seconds</option>
            </select>
          </label>
          <label>
            History{' '}
            <select aria-label="Detail history range" value={range} onChange={(e) => setRange(Number(e.target.value))}>
              <option value={60}>1 min</option>
              <option value={300}>5 min</option>
              <option value={900}>15 min</option>
              <option value={3600}>1 hour</option>
            </select>
          </label>
          <select aria-label="Detail chart style" value={chart} onChange={(e) => setChart(e.target.value)}>
            <option value="line">Line</option>
            <option value="bar">Bars</option>
          </select>
        </div>
      </div>
      <Trace history={history} range={range} />
      <ResourcePanel sample={sample} history={history} live={live} full />
      <Comparison sample={sample} history={history} range={range} />
      <DetailPanel kind="cpu" sample={sample} history={history} range={range} chart={chart} />
      <DetailPanel kind="gpu" sample={sample} history={history} range={range} chart={chart} />
      <section className="panel monitor-detail">
        <h2>Application process breakdown</h2>
        <div className="process-grid">
          {[
            ['Host', 'host'],
            ['WebView2', 'web'],
            ['Activity worker', 'worker'],
          ].map(([label, k]) => (
            <div key={k} className="process-cell">
              <span>{label}</span>
              <strong>{fmt(sample?.[k + 'Memory'], ' MiB')}</strong>
              <small>CPU {fmt(sample?.[k + 'Cpu'], '%')}</small>
            </div>
          ))}
        </div>
        <p className="monitor-foot">Memory values use private bytes. Missing processes display N/A.</p>
      </section>
      <section className="panel monitor-detail">
        <div className="monitor-heading">
          <h2>Extended sensors</h2>
          <label className="sensor-toggle">
            <input type="checkbox" checked={!!extended} onChange={(e) => onExtended(e.target.checked)} /> Enable extended
            hardware sensors
          </label>
        </div>
        <p className="section-copy">
          {sample?.sensorStatus || 'Waiting for sample'}. CPU package temperature, clocks, core load and extra GPU readings
          depend on hardware and drivers. No automatic administrator elevation. History is kept in memory while Activity runs.
        </p>
      </section>
    </div>
  );
}
module.exports = { Dashboard, ResourcePanel, FullResources, defaultLayout };
