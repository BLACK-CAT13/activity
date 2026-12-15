// Deterministic view models shared by the desktop UI and the regression tests.
function clock(value) {
  if (!Number.isFinite(value)) return '—';
  const n = Math.floor(Math.max(0, value));
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((v) => String(v).padStart(2, '0')).join(':');
}
function span(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const n = Math.max(0, Math.round(seconds));
  const h = Math.floor(n / 3600),
    m = Math.floor(n / 60) % 60;
  return h ? h + 'h' + (m ? ' ' + m + 'm' : '') : m ? m + 'm' : n + 's';
}
function budgetPlan(queue, active, total) {
  const pending = queue.slice(active + 1);
  const fixed = pending.reduce((n, x) => n + (x.locked ? x.minutes : 0), 0);
  const count = pending.filter((x) => !x.locked).length;
  const min = fixed + count,
    max = fixed + 1440 * count;
  const valid = count > 0 && Number.isInteger(total) && total >= min && total <= max;
  const each = valid ? Math.floor((total - fixed) / count) : 0;
  const extra = valid ? (total - fixed) % count : 0;
  let left = extra;
  return {
    min,
    max,
    fixed,
    count,
    valid,
    each,
    extra,
    entries: pending.map((x) => (valid && !x.locked ? { ...x, minutes: each + (left-- > 0 ? 1 : 0) } : x)),
  };
}
function rotationTime(state) {
  const { queue, rotation, activeQueueId, remaining } = state;
  const current = rotation ? queue.findIndex((x) => x.id === activeQueueId) : -1;
  const total = queue.reduce((n, x) => n + x.minutes * 60, 0);
  const rest = queue.slice(current + 1).reduce((n, x) => n + x.minutes * 60, 0) + (current >= 0 ? remaining || 0 : 0);
  return { current, total, rest };
}
function dayKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
}
function historyFor(records, query, range, outcome, now = new Date()) {
  const needle = query.trim().toLowerCase();
  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(range) + 1);
  const rows = records.filter(
    (r) =>
      (!needle || (r.name || '').toLowerCase().includes(needle)) &&
      (!range || (r.start || '').slice(0, 10) >= dayKey(since)) &&
      (!outcome || r.result === outcome),
  );
  const totals = new Map();
  let seconds = 0,
    complete = 0;
  for (const r of rows) {
    if (!Number.isFinite(r.hours)) continue;
    const elapsed = Math.max(0, r.hours * 3600);
    complete++;
    seconds += elapsed;
    const id = r.appId || r.id;
    if (!totals.has(id)) totals.set(id, { id, name: r.name, seconds: 0, count: 0 });
    const t = totals.get(id);
    t.seconds += elapsed;
    t.count++;
  }
  return {
    rows,
    seconds,
    complete,
    top: [...totals.values()].sort((a, b) => b.seconds - a.seconds || String(a.name).localeCompare(String(b.name))),
  };
}
function noteChanged(draft, notes) {
  const saved = notes.find((x) => x.id === draft.id);
  return saved
    ? ['title', 'body', 'kind', 'resolved'].some((k) => saved[k] !== draft[k])
    : !!(draft.title || draft.body || draft.kind !== 'Note' || draft.resolved);
}
// A recovered edit becomes a separate draft if the saved note changed or was deleted.
function recoverNote(draft, notes) {
  if (
    !draft ||
    typeof draft.id !== 'string' ||
    typeof draft.title !== 'string' ||
    draft.title.length > 120 ||
    typeof draft.body !== 'string' ||
    draft.body.length > 10000 ||
    !['Note', 'Bug', 'Idea'].includes(draft.kind) ||
    typeof draft.resolved !== 'boolean' ||
    !noteChanged(draft, notes)
  )
    return null;
  const saved = notes.find((x) => x.id === draft.id);
  return saved && saved.updatedUtc === draft.updatedUtc ? { ...draft } : { ...draft, id: '' };
}
module.exports = { clock, span, rotationTime, budgetPlan, historyFor, dayKey, noteChanged, recoverNote };
