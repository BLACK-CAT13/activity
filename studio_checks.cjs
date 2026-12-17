const assert = require('node:assert/strict');
const { clock, span, rotationTime, budgetPlan, historyFor, noteChanged, recoverNote } = require('./ui/studio-model');
let plans = 0;
for (let length = 1; length <= 28; length++) {
  const queue = Array.from({ length }, (_, i) => ({ id: i, minutes: 21 + i, locked: i % 3 === 1 }));
  const original = JSON.stringify(queue);
  for (let current = -1; current < length; current++) {
    const pending = queue.slice(current + 1);
    const locked = pending.filter((x) => x.locked).reduce((a, x) => a + x.minutes, 0);
    const count = pending.filter((x) => !x.locked).length;
    const min = locked + count,
      max = locked + 1440 * count;
    for (const minutes of [0, NaN, 1.5, min - 1, min, min + 1, max - 1, max, max + 1, locked + 15 * count + 3]) {
      const p = budgetPlan(queue, current, minutes);
      assert.equal(p.valid, count > 0 && Number.isInteger(minutes) && minutes >= min && minutes <= max);
      if (p.valid) {
        assert.equal(
          p.entries.reduce((a, x) => a + x.minutes, 0),
          minutes,
        );
        p.entries.forEach((x, i) => {
          assert.equal(x.id, pending[i].id);
          if (x.locked) assert.equal(x.minutes, pending[i].minutes);
          assert(x.minutes >= 1 && x.minutes <= 1440);
        });
      }
      plans++;
    }
    assert.equal(JSON.stringify(queue), original);
  }
}
assert.deepEqual(
  rotationTime({
    queue: [
      { id: 1, minutes: 5 },
      { id: 2, minutes: 3 },
      { id: 3, minutes: 1 },
    ],
    rotation: true,
    remaining: 75,
    activeQueueId: 2,
  }),
  { current: 1, total: 540, rest: 135 },
);
assert.equal(clock(86460), '24:01:00');
assert.equal(span(null), '—');
assert.equal(span(7200), '2h');
const data = [
  { id: '1', name: 'A', start: '2026-03-01 00:00', hours: 1, result: 'Stopped' },
  { id: '1', name: 'A', start: '2026-02-28 23:00', hours: 1.5, result: 'Paused' },
  { id: '2', name: 'B', start: '2026-03-01 14:00', hours: null, result: 'Running' },
];
const day = new Date(2026, 2, 1);
assert.equal(historyFor(data, '', 1, '', day).rows.length, 2);
assert.equal(historyFor(data, '', 1, '', day).complete, 1);
assert.equal(historyFor(data, 'a', 7, '', day).top[0].seconds, 9000);
assert.equal(historyFor(data, '', 0, 'Paused', day).rows.length, 1);
const note = { title: 'A', id: '42', body: 'remember', updatedUtc: 'first', resolved: false, kind: 'Note' };
assert(!noteChanged(note, [note]));
assert.equal(recoverNote(note, [note]), null);
const edit = { ...note, title: 'Edited' };
assert.deepEqual(recoverNote(edit, [note]), edit);
assert.equal(recoverNote(edit, []).id, '');
assert.equal(recoverNote(edit, [{ ...note, updatedUtc: 'later' }]).id, '');
assert.equal(recoverNote({ ...edit, kind: 'Unknown' }, [note]), null);
console.log('PASS ' + plans + ' time budgets plus clock, history and draft recovery checks');

const { estimate, planUntil, wallTime, dropIndex } = require('./ui/schedule');
const startTime = new Date(2026, 11, 17, 23, 50, 15);
const planState = {
  rotation: true,
  activeQueueId: 'b',
  remaining: 10 * 60 + 20,
  queue: [
    { id: 'a', minutes: 60 },
    { id: 'b', minutes: 30 },
    { id: 'c', minutes: 24, locked: true },
    { id: 'd', minutes: 40 },
    { id: 'e', minutes: 60 },
  ],
};
const preview = estimate(planState, startTime);
assert.equal(preview.current, 1);
assert.equal(preview.starts[1], null);
assert.equal(wallTime(preview.starts[2]), '00:00');
assert.equal(preview.starts[2].getDate(), 18);
assert.equal(preview.end - startTime, preview.rest * 1000);
assert.equal(preview.rest, 134 * 60 + 20);
const target = planUntil(planState, '2026-12-18', '01:00', startTime);
assert.equal(target.minutes, 59);
assert.deepEqual(
  target.entries.map((x) => x.minutes),
  [24, 18, 17],
);
assert.equal(planState.queue[3].minutes, 40);
assert(planUntil(planState, '2026-12-17', '01:00', startTime).error);
assert(planUntil(planState, '2026-12-18', '00:26', startTime).error);
assert(planUntil(planState, '2026-12-18', '00:27', startTime).valid);
assert(planUntil(planState, '2026-12-32', '03:15', startTime).error);
assert(planUntil(planState, '2026-12-19', '', startTime).error);
assert(planUntil({ ...planState, activeQueueId: 'e' }, '2026-12-19', '01:00', startTime).error);
assert.equal(dropIndex(0, -1, 0), 0);
assert.equal(dropIndex(5, 1, 1), -1);
assert.equal(dropIndex(5, 1, 2), 2);
assert.equal(dropIndex(5, 1, 5, 2), 4);
assert.equal(dropIndex(5, 1, 2, 4), 2);
assert.equal(dropIndex(5, 1, 3, 2), -1);
assert.equal(dropIndex(5, 1, 4, 1), -1);
assert.equal(dropIndex(5, 1, 6), -1);
console.log('PASS wall-clock planning, protected durations, midnight rollover and queue drop boundaries');
