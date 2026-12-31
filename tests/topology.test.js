const test = require('node:test');
const assert = require('node:assert/strict');
let levels;
test.before(async () => {
  const { campaign } = await import('../assets/maze/levels.js');
  levels = campaign();
});

const open = (grid, r, c) => grid[r]?.[c] != null && grid[r][c] !== 1;
function start(grid) {
  const r = grid.findIndex(row => row.includes(2));
  return { r, c: grid[r].indexOf(2) };
}

function flood(grid, source = start(grid)) {
  const steps = grid.map(row => row.map(() => Infinity));
  const queue = [source];
  steps[source.r][source.c] = 0;
  for (const { r, c } of queue) {
    for (const [y, x] of [[r-1,c],[r+1,c],[r,c-1],[r,c+1]]) {
      if (!open(grid,y,x) || steps[y][x] !== Infinity) continue;
      steps[y][x] = steps[r][c] + 1;
      queue.push({ r: y, c: x });
    }
  }
  return ({ r, c }) => steps[r][c];
}

test('every chapter has one connected floor, several real loops and reachable landmarks', () => {
  assert.deepEqual(levels.map(level => level.id), ['abbey','bridge','belfry','sanctum']);
  for (const { grid, items, exit, id } of levels) {
    const distance = flood(grid);
    assert.equal(grid.flat().filter(cell => cell === 2).length, 1);
    assert.equal(grid.flat().filter(cell => cell === 3).length, 1);
    assert.equal(grid[exit.r][exit.c], 3);
    let cells = 0, edges = 0, squares = 0;
    grid.forEach((row,r) => row.forEach((tile,c) => {
      assert.equal(row.length, grid[0].length);
      if (tile === 1) return;
      assert.ok(Number.isFinite(distance({r,c})), id);
      cells++;
      const east = open(grid,r,c+1), south = open(grid,r+1,c);
      edges += Number(east) + Number(south);
      if (east && south && open(grid,r+1,c+1)) squares++;
    }));
    // Discount cycles formed entirely within a wide room.
    assert.ok(edges - cells + 1 - squares >= 6, id);
    for (const item of items) {
      assert.ok(distance(item) >= 10 && distance(item) < Infinity, id);
      const offset = Math.hypot(item.x - item.c*6, item.z - item.r*6);
      assert.ok(offset > 1.12 && offset <= 2.45, item.id);
    }
  }
});

test('the story abbey reproduces the selected generation and its trained hunter', async () => {
  const { evolveMaze } = await import('../assets/maze/evolve.js');
  const [abbey] = levels;
  const courtyard = [
    '0001000001300',
    '0101011101010',
    '0100000100010',
    '0111010111010',
    '0001010001040',
    '1101011101010',
    '0001040100010',
    '0101110101100',
    '0100000100001',
    '0111010101101',
    '0000012100001',
  ].map(row => Array.from(row, Number));
  const result = evolveMaze(courtyard, 10, 12, abbey);
  assert.deepEqual(result.grid, abbey.grid);
  assert.equal(result.baseSteps, 58);
  assert.equal(result.steps, 66);
  assert.equal(result.loops, 12);
  assert.ok(abbey.policy.accuracy >= .999);
});

test('the shortest collection order still crosses three distinct wings of the abbey', () => {
  const [{ grid, items, exit }] = levels;
  const fromStart = flood(grid), from = items.map(p => flood(grid,p));
  const lengths = [];
  for (const [i,a] of items.entries()) for (const [j,b] of items.entries()) {
    if (i === j) continue;
    const k = 3-i-j;
    assert.ok(from[i](b) >= 12);
    lengths.push(fromStart(a) + from[i](b) + from[j](items[k]) + from[k](exit));
  }
  assert.equal(Math.min(...lengths), 66);
});

test('both chasms independently cut the route, with no sideways walk around the gap', () => {
  const { grid, bridges, exit } = levels[1];
  assert.equal(flood(grid)(exit), 34);
  assert.equal(bridges.length, 2);
  for (const { x,z } of bridges) {
    const c = x / 6, r = Math.floor(z / 6);
    for (const row of [r,r+1]) {
      assert.deepEqual(grid[row].slice(c-1,c+2), [1,0,1]);
    }
    const closed = grid.map(row => row.slice());
    closed[r][c] = 1;
    assert.equal(flood(closed)(exit), Infinity);
  }
});

test('each bell opens a useful alternative to the next chapel without skipping it', () => {
  const { items, shortcuts, exit } = levels[2];
  const grid = levels[2].grid.map(row => row.slice());
  const legs = [flood(grid)(items[0])];
  for (const [i, {key,r,c}] of shortcuts.entries()) {
    assert.equal(items[i].id, key);
    assert.deepEqual(grid[r].slice(c-1,c+2), [0,1,0]);
    assert.equal(grid[r-1][c], 1);
    assert.equal(grid[r+1][c], 1);
    const before = flood(grid,items[i])(items[i+1]);
    grid[r][c] = 0;
    const after = flood(grid,items[i])(items[i+1]);
    assert.ok(after < before && before < Infinity);
    legs.push(after);
  }
  legs.push(flood(grid,items.at(-1))(exit));
  assert.deepEqual(legs, [15,18,12,24]);
});

// A reproducible input trace at sprint speed. Each string ends at an interaction.
// Use the live hunter, movement, jumps and lamp range throughout, with no warps.
const runs = {
  abbey: [['NNNNWWWWNNWWNN','moon'], ['SSEESSEENNEENNWWNNEE','sun'],
    ['EESSEEEESSSSSWSSSW','star'], ['ENNNENNNNNNNWW','won']],
  bridge: [['WWNNWWNNNENEEENNEEEENNNNWWSWWNWWWW','won']],
  // The first ring draws the warden into the shortcut. Use the long southern arcade.
  belfry: [['NNWNNNNWWNNWWNN','moon'], ['SSEESSEESSSSESSEEEEEEENNNNNWNW','star'],
    ['WWNNWWNNENNW','sun'], ['ESSWSSWWSSWWNNWWNNEENNWW','won']],
  sanctum: [['NNEENNENNEEENNEEE','relic'], ['WWWSSWWNNWWNNWW','won']],
};

for (const [id, route] of Object.entries(runs)) test(`sprinting through ${id} with the warden active`, async () => {
  const { createGame, CELL } = await import('../assets/maze/core.js');
  const game = createGame(levels.find(level => level.id === id));
  assert.ok(game.hunter);
  const dt = 1/30, speed = 5.9;
  const step = d => Math.sign(d) * Math.min(Math.abs(d), speed * dt);
  let time = 0;
  function frame(dx,dz) {
    game.move(dx,dz,dt);
    time += dt;
    assert.ok(!game.caught && !game.respawned, `interrupted at ${time.toFixed(2)} s`);
    if (game.nearby()?.id === 'cast') {
      assert.ok(game.found.has('relic') && !game.ready);
      assert.equal(game.interact(time), 'banished');
      assert.ok(game.ready);
    }
  }
  for (const [path, action] of route) {
    for (const direction of path) {
      const [dr,dc] = { N:[-1,0], E:[0,1], S:[1,0], W:[0,-1] }[direction];
      const x = (game.c+dc)*CELL, z = (game.r+dr)*CELL;
      for (let i = 0; Math.hypot(game.x-x,game.z-z) > .01; i++) {
        assert.ok(i < 100, `blocked approaching ${x},${z}`);
        if (game.bridge && game.grounded && game.z > game.bridge.z && game.z-game.bridge.z <= 1.6) {
          assert.ok(game.jump());
        }
        frame(step(x-game.x),step(z-game.z));
      }
    }
    if (action === 'won') for (let i = 0; i < 5; i++) frame(0,-.16);
    assert.equal(game.interact(time), action);
  }
  if (id === 'sanctum') assert.ok(game.banishedAt > 0);
  assert.equal(game.captures, 0);
  assert.ok(game.won);
});
