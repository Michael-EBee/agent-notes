const test = require('node:test');
const assert = require('node:assert/strict');
const { PRESETS, TILE, cloneGrid } = require('../assets/ai-game-rl');
const classic = PRESETS.maze.grid;
let evolveMaze, RELICS, EXIT, createGame, CELL;
test.before(async () => {
  ({ evolveMaze } = await import('../assets/maze/evolve.js'));
  ({ RELICS, EXIT, createGame, CELL } = await import('../assets/maze/core.js'));
});

// Independent shortest path over (cell, collected seals), including backtracking.
function solve(grid) {
  const queue = [[6, 0, 0, []]], seen = new Set(), reached = new Set();
  let solution;
  for (const [r, c, mask, route] of queue) {
    const key = [r, c, mask].join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    reached.add(r * 10 + c);
    if (mask === 7 && r === EXIT.r && c === EXIT.c) solution ??= route;
    for (const [y, x] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      if (grid[y]?.[x] == null || grid[y][x] === TILE.WALL) continue;
      const seal = RELICS.findIndex(item => item.r === y && item.c === x);
      queue.push([y, x, seal < 0 ? mask : mask | (1 << seal), [...route, [y, x]]]);
    }
  }
  assert.equal(reached.size, grid.flat().filter(tile => tile !== TILE.WALL).length);
  return solution;
}

test('generation zero is the unchanged abbey, and the same lineage can be replayed', () => {
  const original = cloneGrid(classic);
  const baseline = evolveMaze(classic, 42, 0);
  assert.deepEqual(baseline.grid, original);
  assert.deepEqual(baseline.history, [31]);
  const trained = evolveMaze(classic, 42, 12);
  assert.deepEqual(evolveMaze(classic, 42, 12), trained);
  assert.notDeepEqual(evolveMaze(classic, 2026, 12).grid, trained.grid);
  assert.deepEqual(evolveMaze(classic, 42, 6).history, trained.history.slice(0, 7));
  assert.equal(evolveMaze(classic, 42, 1000).history.length, 41);
  assert.deepEqual(classic, original);
});

test('evolution improves the exact three-seal route and keeps every floor tile connected', () => {
  for (const seed of [0, 1, 7, 42, 2026, 98765]) {
    const { grid, steps, baseSteps, history, loops } = evolveMaze(classic, seed, 12);
    assert.equal(baseSteps, 31);
    assert.ok(steps >= baseSteps + 6);
    assert.equal(history.length, 13);
    assert.equal(history.at(-1), steps);
    assert.ok(history.every((n, i) => !i || n >= history[i - 1]));
    assert.equal(solve(grid).length, steps);
    assert.ok(loops >= 3);
    const forks = [0, 0];
    let deadEnds = 0;
    grid.forEach((row, r) => row.forEach((tile, c) => {
      if (tile === TILE.WALL) return;
      const degree = [grid[r-1]?.[c], grid[r+1]?.[c], row[c-1], row[c+1]]
        .filter(t => t != null && t !== TILE.WALL).length;
      if (degree === 1) deadEnds++;
      if (degree >= 3) forks[Number(c >= row.length / 2)]++;
    }));
    assert.ok(deadEnds <= 2);
    assert.ok(Math.min(...forks) >= 3);
    assert.deepEqual(grid[6].slice(0, 4), [2, 0, 0, 1]);
    assert.equal(grid[5][2], TILE.EMPTY);
    for (const [r, row] of classic.entries()) for (const [c, tile] of row.entries()) {
      if (tile > 1) assert.equal(grid[r][c], tile);
    }
    for (const { r, c } of RELICS) {
      assert.equal(grid[r][c], TILE.EMPTY);
      const exits = [grid[r - 1]?.[c], grid[r + 1]?.[c], grid[r][c - 1], grid[r][c + 1]];
      assert.ok(exits.filter(t => t != null && t !== TILE.WALL).length >= 2);
    }
  }
});

test('the actual first-person movement and interactions can complete an evolved layout', () => {
  const { grid } = evolveMaze(classic, 2026, 12);
  const game = createGame(grid);
  for (const [r, c] of solve(grid)) {
    // Reapply the remaining movement on water, where a stride covers less ground.
    for (let i = 0; i < 16; i++) game.move(c * CELL - game.x, r * CELL - game.z);
    assert.deepEqual([game.r, game.c], [r, c]);
    const item = RELICS.find(item => item.r === r && item.c === c);
    if (!item || game.found.has(item.id)) continue;
    if (item.id === 'sun') game.move(-1, -1);
    assert.equal(game.interact(), item.id);
    if (item.id === 'sun') game.move(1, 1);
  }
  game.move(0, -1);
  assert.equal(game.interact(), 'won');
});
