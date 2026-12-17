const { rotationTime, budgetPlan, dayKey } = require('./studio-model');

function wallTime(d) {
  return [d.getHours(), d.getMinutes()].map((x) => String(x).padStart(2, '0')).join(':');
}

function estimate(s, now) {
  const { current, total, rest } = rotationTime(s);
  const starts = [];
  let cursor = now.getTime();
  for (let i = 0; i < s.queue.length; i++) {
    starts.push(i <= current ? null : new Date(cursor));
    if (i >= current) cursor += (i === current ? s.remaining || 0 : s.queue[i].minutes * 60) * 1000;
  }
  return { current, total, rest, starts, end: new Date(cursor) };
}

// The date is explicit. An expired target must never silently turn into a 24-hour rotation.
function planUntil(s, date, time, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: 'Choose a date and time.' };
  const end = new Date(date + 'T' + time + ':00');
  if (!Number.isFinite(end.getTime()) || date !== dayKey(end) || time !== wallTime(end))
    return { error: 'Choose a valid local time.' };
  const { current } = rotationTime(s);
  if (end <= now) return { error: 'Choose a time in the future.' };
  const minutes = Math.floor((end - now - (current >= 0 ? (s.remaining || 0) * 1000 : 0)) / 60000);
  const plan = budgetPlan(s.queue, current, minutes);
  if (!plan.count) return { error: 'Unlock at least one upcoming game.' };
  if (!plan.valid)
    return {
      error:
        minutes < plan.min
          ? 'Allow at least ' + plan.min + ' min after the current game, including locked titles.'
          : 'Allow at most ' + plan.max + ' min for upcoming games.',
    };
  return { ...plan, minutes, end };
}
function dropIndex(length, active, boundary, from) {
  if (!Number.isInteger(boundary) || boundary <= active || boundary > length) return -1;
  if (from === undefined) return boundary;
  if (!Number.isInteger(from) || from <= active || from >= length) return -1;
  const to = boundary - (from < boundary ? 1 : 0);
  return from === to ? -1 : to;
}
module.exports = { estimate, wallTime, planUntil, dropIndex };
