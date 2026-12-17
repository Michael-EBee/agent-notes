// Run with node --test tests/race.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { milestones, examine, Training, spawn, drive, course, fitness } = require('../assets/race-engine.js');

test('fixed seed reproduces evolution and the elite can replay its finish', () => {
  const a = new Training(48);
  const b = new Training(48);
  for (const sim of [a, b]) {
    for (let t = 0; t < 24000 && sim.history.length < 30; t++) sim.tick(.15, .12);
    assert.equal(sim.history.length, 30);
  }
  assert.deepEqual(a.history, b.history);
  assert.ok(a.history[9][0] < 1);
  assert.ok(a.history[9][0] > a.history[0][0]);
  assert.ok(a.history.at(-1)[0] > 1);
  assert.equal(a.champions.length, 5);
  for (const [i, genes] of a.champions.entries()) {
    const car = spawn(genes, course);
    while (car.active) drive(car, course);
    assert.equal(fitness(car), a.history[milestones[i] - 1][0]);
  }
  const before = a.record.genes.slice();
  const runs = examine(a.record.genes, course, 2026);
  assert.equal(runs.length, 5);
  assert.deepEqual(runs, examine(a.record.genes, course, 2026));
  const next = examine(a.record.genes, course, 2027);
  assert.deepEqual(runs.slice(0, 4), next.slice(0, 4));
  assert.ok(runs[4].road.some((y, i) => Math.abs(y - next[4].road[i]) > 50));
  assert.deepEqual(before, a.record.genes);
  assert.equal(fitness(runs[0].car), fitness(a.record));
  assert.ok(runs[1].car.crashed);
  const champion = spawn(a.record.genes, course);
  while (champion.active) drive(champion, course);
  assert.equal(fitness(champion), a.history.at(-1)[0]);
});

test('driving straight crashes on the curves but finishes on a flat road', () => {
  for (const track of [course, course.map(() => 200)]) {
    const car = spawn(null, track);
    while (car.active) drive(car, track, [0, 1]);
    assert.equal(car.crashed, track === course);
    assert.equal(fitness(car) >= 1, !car.crashed);
  }
});
