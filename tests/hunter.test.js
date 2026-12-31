const test = require('node:test');
const assert = require('node:assert/strict');
const { PRESETS, cloneGrid } = require('../assets/ai-game-rl');
const grid = PRESETS.maze.grid;
const cells = grid.flat().map((tile, i) => tile === 1 ? -1 : i).filter(i => i >= 0);
let trainHunter;
test.before(async () => {
  ({ trainHunter } = await import('../assets/maze/hunter.js'));
});

test('training reproducibly improves pursuit from the same initial policy', () => {
  const original = cloneGrid(grid);
  const novice = trainHunter(grid, 42, 0);
  const partial = trainHunter(grid, 42, 10);
  const replay = trainHunter(grid, 42, 10);
  const trained = trainHunter(grid, 42, 100);
  assert.equal(novice.accuracy, trained.baseline);
  assert.ok(novice.accuracy < partial.accuracy && partial.accuracy < trained.accuracy);
  assert.equal(trained.accuracy, 1);
  for (const target of cells) for (const from of cells) {
    assert.equal(partial.next(from, target), replay.next(from, target));
  }
  assert.deepEqual(grid, original);
});

test('the reported capture rate agrees with rolling out the learned moves', () => {
  const { next, accuracy } = trainHunter(grid, 2026, 15);
  let count = 0;
  for (const target of cells) for (const start of cells) {
    if (start === target) {
      assert.equal(next(start, target), start);
      continue;
    }
    const seen = new Set();
    let at = start;
    while (at !== target && !seen.has(at)) {
      seen.add(at);
      const to = next(at, target);
      assert.ok(cells.includes(to));
      assert.equal(Math.abs(at % 10 - to % 10) + Math.abs(Math.floor(at / 10) - Math.floor(to / 10)), 1);
      at = to;
    }
    if (at === target) count++;
  }
  assert.equal(accuracy, count / (cells.length * (cells.length - 1)));
});

test('discounted capture rewards favor short routes and react to a new target or layout', () => {
  const { next } = trainHunter(grid, 42, 100);
  // The wall at cell 3 blocks a direct route east from cell 2 to cell 4.
  const route = [2];
  for (let i = 0; i < 6; i++) route.push(next(route.at(-1), 4));
  assert.deepEqual(route, [2, 12, 22, 23, 24, 14, 4]);
  assert.equal(next(24, 23), 23);
  assert.equal(next(24, 26), 25); // Flooded cell 26 is walkable in the game.
  const edited = cloneGrid(grid);
  edited[0][3] = 0;
  assert.equal(trainHunter(edited, 42, 100).next(2, 4), 3);
  assert.equal(next(2, 4), 12);
});
