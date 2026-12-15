'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rows } = require('./supply-data');
const { samples, run } = require('./supply');

const cutoff = '2013-01-01';
const train = rows.filter(([po,,actual,,,,logged]) =>
  po < '2012-07-01' && actual < cutoff && logged && logged < cutoff);
const test = rows.filter(([po]) => po >= cutoff && po < '2015-01-01');
const trainOrders = new Set(train.map(r => r[7]));
assert.deepEqual([rows.length, train.length, test.length], [4587, 2359, 1621]);
assert.ok(test.every(r => !trainOrders.has(r[7])));
rows.forEach(([po, due, actual, qty, , item, , order], i) => {
  assert.ok(i === 0 || po >= rows[i-1][0]);
  assert.ok(Date.parse(po) <= Date.parse(due) && Date.parse(po) <= Date.parse(actual));
  assert.ok(Number.isFinite(qty) && qty > 0 && item && order);
});

// Same-day lines, even from other orders, must not enter the quantity features.
const fixture = [1,2,3,4,5,6,7,7,8].map((day, i) => [
  '2011-01-0' + day, '2011-01-0'+day, '2011-01-0'+day, i+1, 'Air', 'sku',
  '2011-01-0'+day, i === 8 ? 6 : i
]);
const x = samples(fixture);
assert.equal(x[4].size, null);
assert.deepEqual(x[5].size, [3,3]);
assert.deepEqual(x[6].size, [4,3.5]);
assert.deepEqual(x[7].size, x[6].size);
// Day 8 repeats order 6, so its history skips quantity 7 but includes 8.
assert.deepEqual(x[8].size, [26/5,29/7]);
for (const column of [2,6]) {
  const delayed = fixture.map(r => r.slice());
  delayed[0][column] = delayed[5][0];
  assert.equal(samples(delayed)[5].size, null);
}

const report = run(rows);
assert.equal(report.train, train.length);
assert.equal(report.test, test.length);
assert.equal(report.risk.n, train.length);
assert.equal(report.risk.test.n, test.length);
assert.equal(report.days.n, train.filter(r => r[2] > r[1]).length);
assert.equal(report.days.test.n, test.filter(r => r[2] > r[1]).length);

// Perturb 2014+ quantities and outcomes. No fitted parameter or 2013 score can move.
const changed = run(rows.map(r => r[0] < '2014-01-01' ? r :
  [r[0], r[1], r[2] > r[1] ? r[1] : '2016-01-01', r[3]*2, ...r.slice(4)]));
for (const key of ['risk', 'days', 'size']) {
  const a = report[key], b = changed[key];
  assert.ok(a.history.at(-1) < a.history[0]);
  for (const field of ['w','mu','sd','avg','median','n','history']) assert.deepEqual(a[field], b[field]);
  const targets = input => input.map(r => {
    if (key === 'size') {
      const prior = rows.filter(p => p[0] < r[0] && p[5] === r[5] && p[7] !== r[7]
        && p[6] && p[6] < r[0] && p[2] < r[0]);
      return prior.length >= 5 ? r[3] : null;
    }
    if (key === 'risk') return Number(r[2] > r[1]);
    return r[2] > r[1] ? (Date.parse(r[2]) - Date.parse(r[1])) / 86400000 : null;
  }).filter(y => y !== null);
  const ys = targets(train).sort((u,v) => u-v), heldOut = targets(test);
  assert.equal(a.n, ys.length);
  assert.equal(a.test.n, heldOut.length);
  const mid = Math.floor(ys.length / 2);
  assert.equal(a.median, ys.length % 2 ? ys[mid] : (ys[mid-1] + ys[mid]) / 2);
  const baseline = heldOut.reduce((s,y) => s + Math.abs(y-a.median)**(key==='risk'?2:1),0);
  assert.ok(Math.abs(a.test.medianError - baseline / heldOut.length) < 1e-8);
  assert.deepEqual(a.periods.slice(0,4), b.periods.slice(0,4));
  assert.notDeepEqual(a.test, b.test);
  assert.equal(a.periods.reduce((n,q) => n + q.n, 0), a.test.n);
  a.history = a.history.filter((_,i) => i % 5 === 0);
}

// Check the actual browser payload, including rounded coefficients and loss curves.
const payload = fs.readFileSync(require.resolve('./report.js'), 'utf8').trim();
const saved = JSON.parse(payload.replace(/^const report = /, '').replace(/;$/, ''));
const expected = JSON.stringify(report, (_,v) => typeof v === 'number' ? +v.toFixed(9) : v);
assert.deepEqual(saved, JSON.parse(expected), 'Regenerate report.js with node supply.js');
console.log('Supply data, temporal split, leakage checks and browser report passed.');
