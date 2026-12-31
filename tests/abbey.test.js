const test = require('node:test');
const assert = require('node:assert/strict');
const { PRESETS, TILE, cloneGrid } = require('../assets/ai-game-rl');
const grid = PRESETS.maze.grid;
let createGame, CELL, RELICS, EXIT, bridge, belfry;
test.before(async () => {
  ({ createGame, CELL, RELICS, EXIT } = await import('../assets/maze/core.js'));
  const { campaign } = await import('../assets/maze/levels.js');
  [, bridge, belfry] = campaign(grid);
});

function walk(game, route) {
  const directions = { N: [0,-1], E: [1,0], S: [0,1], W: [-1,0] };
  for (const step of route) {
    const [dx, dz] = directions[step];
    const x = (game.c + dx) * CELL, z = (game.r + dz) * CELL;
    game.move(x - game.x, z - game.z);
    assert.ok(Math.hypot(x - game.x, z - game.z) < 0.01, `blocked on the way to ${x},${z}`);
  }
}

test('a complete walk collects each relic once and opens the original goal', () => {
  const game = createGame(grid);
  assert.equal(grid[EXIT.r][EXIT.c], TILE.GOAL);
  assert.equal(game.interact(), null);
  walk(game, 'EENEENNN');
  assert.equal(game.nearby(), null);
  game.move(-1, -1);
  assert.equal(game.nearby(), RELICS[0]);
  assert.equal(game.interact(), 'sun');
  assert.equal(game.interact(), null);
  walk(game, 'WWNNWW');
  assert.equal(game.interact(), 'moon');
  walk(game, 'EESSEESSSESEE');
  assert.equal(game.interact(), 'star');
  walk(game, 'WWNWNNNNNEEEEE');
  assert.equal(game.won, false);
  game.move(0, -1);
  assert.equal(game.nearby(), EXIT);
  assert.equal(game.interact(), 'won');
  assert.equal(game.won, true);
  assert.equal(game.move(0, 1), 0);
  assert.equal(game.interact(), null);
  game.reset();
  assert.deepEqual([game.x, game.z, game.distance, game.found.size, game.won], [0, 36, 0, 0, false]);
  assert.deepEqual([...game.visited], [60]);
});

test('the north gate stays locked if reached before the treasure hunt', () => {
  const game = createGame(grid);
  walk(game, 'EENEENNNNNEEEEE');
  game.move(0, -1);
  assert.equal(game.interact(), 'locked');
  assert.equal(game.won, false);
  assert.ok(game.move(0, 1) > 0);
});

test('large displacements respect walls, corners, boundaries and altar bases', () => {
  const game = createGame(grid);
  game.move(200, 0);
  assert.deepEqual([...game.visited], [60, 61, 62]);
  assert.ok(game.x < 15);
  game.move(0, 200);
  assert.ok(game.z < 39);
  game.reset();
  walk(game, 'EENEENNNWWNNWW');
  game.move(0, -20);
  assert.ok(game.z - RELICS[1].z >= 1.1);
  const corner = cloneGrid(grid);
  corner[6][1] = TILE.WALL;
  corner[5][1] = TILE.EMPTY;
  const trapped = createGame(corner);
  trapped.move(12, -12);
  assert.deepEqual([...trapped.visited], [60]);
});

test('entering flooded tiles slows movement without changing the training maze', () => {
  const original = cloneGrid(grid);
  const game = createGame(grid);
  walk(game, 'EENEENNNE');
  const metres = game.move(CELL, 0);
  assert.ok(metres > CELL / 2 && metres < CELL);
  assert.equal(game.wet, true);
  assert.ok(Math.abs(game.move(1, 0) - 0.55) < 1e-6);
  assert.deepEqual(grid, original);
});

// Simulate held movement keys. Stop on a fall recovery so it can't be hidden by later frames.
function travel(game, dx, dz, speed = 3.55, fps = 60) {
  const seconds = Math.hypot(dx, dz) / speed;
  const frames = Math.ceil(seconds * fps);
  for (let i = 0; i < frames; i++) {
    game.move(dx / frames, dz / frames, seconds / frames);
    if (game.respawned) break;
  }
}

test('both bridges require a jump and can be cleared walking or running across frame rates', () => {
  for (const [speed, fps] of [[3.55, 60], [3.55, 10], [5.9, 30]]) {
    const game = createGame(bridge);
    const go = (dx, dz) => travel(game, dx, dz, speed, fps);
    assert.equal(game.surface, 'stone');
    for (const [i, span] of bridge.bridges.entries()) {
      if (i) go(24, 0);
      go(0, -14); // Even sprinting through the gap must return us to its near side.
      assert.equal(game.respawned, true);
      assert.equal(game.x, span.x);
      assert.ok(game.z > span.z + span.gap / 2 && game.z < span.z + CELL);
      assert.equal(game.crossed.size, i);
      assert.equal(game.surface, 'wood');
      go(0, span.z + 1.35 - game.z);
      assert.equal(game.jump(), true);
      go(0, -.4 * speed);
      assert.ok(game.height > 1);
      assert.equal(game.jump(), false);
      go(0, span.z - 9 - game.z);
      assert.equal(game.grounded, true);
      assert.equal(game.crossed.size, i + 1);
    }
    go(0, -1);
    assert.equal(game.interact(), 'won');
    game.reset();
    assert.equal(game.crossed.size, 0);
    assert.equal(game.ready, false);
  }
});

test('bridge rails prevent sidestepping the gap and a short jump drops back to takeoff side', () => {
  const game = createGame(bridge);
  travel(game, 0, -6);
  travel(game, 6, 0);
  assert.ok(game.x < 20);
  game.jump();
  travel(game, 0, -3.5);
  assert.ok(game.height < 0);
  assert.equal(game.jump(), false);
  game.move(0, 0, .6);
  assert.equal(game.respawned, true);
  assert.ok(game.z > 27 && game.grounded);
  assert.equal(game.crossed.size, 0);
});

test('the belfry preserves correct strikes after a mistake and opens only in inscription order', () => {
  const game = createGame(belfry);
  const go = (dx, dz) => travel(game, dx, dz);
  go(0, -18);
  go(1.5, 0); // Pass beside the centre bell on the way to the gate.
  go(0, -19);
  assert.equal(game.interact(), 'locked');
  go(0, 19);
  go(-19.5, 0);
  assert.equal(game.interact(), 'moon');
  assert.equal(game.interact(), null);
  go(36, 0);
  assert.equal(game.interact(3), 'wrong');
  assert.deepEqual(game.strike, { id: 'sun', time: 3, correct: false });
  assert.deepEqual([...game.found], ['moon']);
  go(-18, 0);
  go(0, -6);
  assert.equal(game.interact(), 'star');
  go(0, 6);
  go(18, 0);
  assert.equal(game.interact(), 'sun');
  go(-16.5, 0);
  go(0, -19);
  assert.equal(game.interact(), 'won');
  game.reset();
  assert.deepEqual([game.found.size, game.strike, game.won], [0, null, false]);
});
