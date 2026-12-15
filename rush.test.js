'use strict';
const assert = require('node:assert/strict');
const { generate, fit, cost, choose } = require('./rush.js');

const rows = generate();
assert.equal(rows.length, 1200);
assert.deepEqual(rows, generate(42));
assert.notDeepEqual(rows, generate(43));
rows.forEach((r, i) => {
  assert.equal(r.id, i + 1);
  for (const key of ['inquiry', 'peak', 'y', 'late']) assert.ok([0, 1].includes(r[key]));
  assert.ok([0, 100, 200].includes(r.capacity));
});

const train = rows.slice(0, 900);
const model = fit(train);
assert.ok(model.weights.every(Number.isFinite));
assert.ok(model.history.every(Number.isFinite));
assert.ok(model.history.at(-1) < model.history[0]);
// Outcomes and supplier realizations must not affect a pre-order forecast.
const masked = fit(train.map(r => ({ ...r, late: 0, capacity: 0 })));
for (const inquiry of [0, 1]) {
  for (const peak of [0, 1]) {
    const x = { inquiry, peak };
    const p = model.predict(x);
    assert.ok(p > 0 && p < 1);
    assert.equal(masked.predict(x), p);
    assert.equal(model.predict({ ...x, y: 1, capacity: 200, late: 1 }), p);
    assert.equal(model.predict({ ...x, y: 0, capacity: 0, late: 0 }), p);
  }
}

// Hand-calculated pairs [cost, on-time B units]. A's stock stays reserved.
for (const [capacity, late, wait, buy] of [
  [0,   0, [3200, 0],   [2600, 100]],
  [0,   1, [3200, 0],   [2600, 100]],
  [100, 0, [2900, 100], [2300, 200]],
  [100, 1, [3500, 0],   [2900, 100]],
  [200, 0, [2600, 200], [2300, 200]],
  [200, 1, [3800, 0],   [2900, 100]]
]) {
  for (const pre of [false, true]) {
    const result = cost({ y: 1, capacity, late }, pre);
    assert.deepEqual([result.cost, result.onTime], pre ? buy : wait);
    assert.equal(cost({ y: 0, capacity, late }, pre).cost, pre ? 100 : 0);
  }
}

// Saving if B orders: 0.5 × 600 + 0.5 × (0.85 × 300 + 0.15 × 900) = 495.
// Loss otherwise: 100. Both actions have the same cost at the boundary.
const threshold = 100 / (100 + 495);
assert.equal(choose(0), false);
assert.equal(choose(threshold - 1e-6), false);
assert.equal(choose(threshold + 1e-6), true);
assert.equal(choose(1), true);
console.log('Rush order tests passed.');
