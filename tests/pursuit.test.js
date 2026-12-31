const test = require('node:test');
const assert = require('node:assert/strict');
let createHunter, updateHunter, hasSight;
test.before(async () => {
  ({ createHunter, updateHunter, hasSight } = await import('../assets/maze/pursuit.js'));
});

function setup(id, rows, spawn, challenge) {
  const grid = rows.map(row => Array.from(row, Number));
  const level = { id, grid, spawn, challenge };
  const start = grid.flat().indexOf(2);
  const game = {
    level, x: (start % grid[0].length) * 6, z: Math.floor(start / grid[0].length) * 6,
    grounded: true, surface: 'stone', yaw: 0, hunter: createHunter(level),
  };
  if (game.hunter) game.hunter.delay = 0;
  return game;
}

function tick(game, seconds, speed = 0) {
  for (let i = 0; i < Math.round(seconds * 100); i++) {
    game.x += speed / 100;
    if (updateHunter(game, .01, Math.abs(speed) / 100)) return true;
  }
  return false;
}

test('patrol and fresh chase match a sprint, then only the first three chapters tire', () => {
  for (const id of ['abbey','bridge','belfry','sanctum']) {
    const game = setup(id, ['002'+'0'.repeat(30)], 0);
    const h = game.hunter, speed = id === 'sanctum' ? 6.4 : 5.9;
    h.yaw = -Math.PI/2;
    tick(game,.01);
    assert.equal(h.mode,'search');
    assert.ok(Math.abs(h.x - speed*.01) < .001, id);
    tick(game,.99,5.9);
    assert.equal(h.mode,'chase');
    assert.ok(Math.abs(h.x-speed) < .03, id);
    tick(game,5,5.9);
    const start = h.x;
    tick(game,1,5.9);
    assert.ok(id === 'sanctum' ? h.x-start > 6.3 : h.x-start < 5, id);
  }
});

test('sneaking across stone conceals footsteps but does not break line of sight', () => {
  const game = setup('sanctum', ['00000','11110','02000'], 1);
  game.sneaking = true;
  tick(game,1,2.35);
  assert.equal(game.hunter.mode,'search');
  game.x = 24; game.z = 0;
  tick(game,.01);
  assert.equal(game.hunter.mode,'chase');
});

test('the first patrol relocates behind cover near a player it did not find', async t => {
  const { campaign } = await import('../assets/maze/levels.js');
  const { createGame } = await import('../assets/maze/core.js');
  const level = campaign()[0], landings = new Set();
  for (const random of [0,.5,.999]) {
    t.mock.method(Math,'random',()=>random);
    const game = createGame(level), h = game.hunter;
    game.x = 0; game.z = 12;
    for (let i=0; i<300 && h.mode!=='shadow'; i++) game.move(0,0,.1);
    assert.equal(h.mode,'shadow');
    assert.equal(h.repelled,false);
    const old = [h.x,h.z];
    for (let i=0; i<50 && !h.reappear; i++) game.move(0,0,.1);
    assert.ok(h.reappear > 1);
    assert.notDeepEqual([h.x,h.z],old);
    assert.ok(!hasSight(level.grid,h.x,h.z,game.x,game.z));
    assert.ok(Math.hypot(h.x-game.x,h.z-game.z) <= 36);
    landings.add(h.x+','+h.z);
    assert.equal(game.captures,0);
    t.mock.restoreAll();
  }
  assert.ok(landings.size > 1);
});

test('a lost chase ends in darkness and a concealed landing close to the remaining gate', async () => {
  const { campaign } = await import('../assets/maze/levels.js');
  const { createGame } = await import('../assets/maze/core.js');
  for (const level of campaign().slice(0,3)) {
    const game = createGame(level), h = game.hunter;
    game.found = new Set(level.items.map(item=>item.id));
    game.crossed = new Set(level.bridges);
    h.delay = 0;
    const [x,z] = [game.x,game.z];
    game.x = h.x; game.z = h.z+2;
    tick(game,.01);
    assert.equal(h.mode,'chase',level.id);
    game.x = x; game.z = z;
    tick(game,4);
    assert.equal(h.mode,'shadow',level.id);
    tick(game,2.2);
    assert.ok(h.reappear>0);
    assert.ok(!hasSight(level.grid,h.x,h.z,x,z));
    const distance = Math.hypot(h.x-level.exit.c*6,h.z-level.exit.r*6);
    assert.ok(distance>=6 && distance <=24,level.id);
    game.x=h.x; game.z=h.z;
    assert.equal(tick(game,.1),false);
  }
});

test('walls, grazing corners and map boundaries block sight in either direction', () => {
  const grid = [[0,1,0],[0,0,0],[0,4,0]];
  assert.ok(hasSight(grid, 0, 12, 12, 12));
  assert.ok(hasSight(grid, 1, 4, 6, 4));
  for (const [x,z,X,Z] of [[0,0,12,0],[0,0,6,6],[0,0,6.1,6],[-4,0,0,0],[0,6,18,6]]) {
    assert.ok(!hasSight(grid, x, z, X, Z));
    assert.ok(!hasSight(grid, X, Z, x, z));
  }
});

test('vision respects angle and range; head tracks the actual player, not the path node', () => {
  const game = setup('abbey', ['2000000'], 4);
  const h = game.hunter;
  h.yaw = -Math.PI/2;
  tick(game, .01);
  assert.equal(h.visible, false);
  game.x = 12; game.z = 2;
  h.yaw = Math.PI/2;
  tick(game, .01);
  assert.equal(h.visible, false);
  h.yaw = -Math.PI/2;
  tick(game, .01);
  assert.equal(h.visible, true);
  assert.equal(h.mode, 'chase');
  assert.ok(Math.abs(h.headYaw - Math.atan2(game.x-h.x, h.z-game.z)) < .01);
  assert.notEqual(h.headYaw, h.yaw);
  assert.ok(tick(game, 4));
});

test('after losing sight the first chapter investigates the last sighting, not hidden movement', () => {
  const make = () => setup('abbey', ['000200','111011','000000'], 0);
  const a = make(), b = make();
  for (const game of [a,b]) {
    game.hunter.yaw = Math.PI/2;
    tick(game, .2);
    assert.ok(game.hunter.visible);
    game.z = 12;
    tick(game, .01);
    assert.equal(game.hunter.mode, 'investigate');
  }
  tick(a, 1.2, 4); tick(b, 1.2, -4);
  assert.deepEqual(a.hunter, b.hunter);
  assert.equal(a.hunter.visible, false);
});

test('later chapters hear real footfalls through a bend, not silent or airborne travel', () => {
  for (const id of ['abbey','bridge','belfry','sanctum']) {
    const game = setup(id, ['0000000','1111110','0200000'], 0);
    tick(game, .6);
    assert.equal(game.hunter.mode, 'search');
    game.grounded = false;
    tick(game, .5, 4);
    assert.equal(game.hunter.mode, 'search');
    game.grounded = true;
    tick(game, .48, 4);
    assert.equal(game.hunter.mode, id === 'abbey' ? 'search' : 'listen');
    assert.equal(game.hunter.visible, false);
  }
});

test('the final ambush commits to a warned point, crosses a wall and cannot hit on arrival', t => {
  t.mock.method(Math,'random',()=>.6);
  const game = setup('sanctum', ['0000000','1111110','0200000'], 1);
  game.yaw = Math.PI/2;
  const h = game.hunter;
  for (let i = 0; i < 140 && h.mode !== 'warn'; i++) tick(game, .01, 5.9);
  assert.equal(h.mode, 'warn');
  assert.ok(h.intercept.x > game.x);
  const {x,z} = h.intercept;
  const origin = [h.x,h.z];
  tick(game, 1, -3);
  assert.equal(h.mode, 'warn');
  assert.deepEqual([h.x,h.z], origin);
  assert.deepEqual(h.intercept, {x,z});
  game.x = x; game.z = z;
  let inWall = false;
  for (let i = 0; i < 300 && ['warn', 'phase'].includes(h.mode); i++) {
    assert.equal(tick(game, .01), false);
    if (Math.round(h.z / 6) === 1) inWall = true;
  }
  assert.ok(inWall);
  assert.deepEqual([h.x,h.z], [x,z]);
  assert.equal(tick(game, .4), false);
  assert.equal(tick(game, .7), true);
});

test('sweeps unexplored corridors after a lost lead and never crosses walls in chapters I to III', () => {
  for (const id of ['abbey','bridge','belfry']) {
    const game = setup(id, ['00000','01110','20000'], 4);
    // Simulate a player who left the area, outside all sight and hearing.
    game.x = -60;
    const seen = new Set();
    for (let i = 0; i < 600; i++) {
      tick(game, .05);
      const c = Math.round(game.hunter.x/6), r = Math.round(game.hunter.z/6);
      assert.notEqual(game.level.grid[r][c], 1);
      seen.add(r*5+c);
    }
    assert.equal(seen.size, 12);
  }
});

test('a searched junction sends the patrol toward the nearest unsearched wing', () => {
  const game = setup('abbey', ['2000','0110','0000'], 2);
  game.x = -60;
  const h = game.hunter;
  h.goal = null;
  h.visits.fill(3);
  h.visits[1] = 1;
  h.visits[11] = 0;
  tick(game,.05);
  assert.equal(h.destination, 3);
});

test('the lab policy chooses the actual route to a known clue; disabling pursuit suppresses spawning', () => {
  let calls = 0;
  const policy = { next(from, target) { calls++; assert.equal(target, 0); return 7; } };
  const game = setup('abbey', ['200','010','000'], 8, { policy, hunt: 10, spawn: 8 });
  tick(game, .1);
  assert.equal(calls, 1);
  assert.equal(game.hunter.destination, 7);
  assert.ok(game.hunter.x < 12);
  assert.equal(setup('abbey', ['200'], 2, { hunt: 0 }).hunter, undefined);
});

test('a locked target leaving the room does not make the warden backtrack to its centre', () => {
  const game = setup('belfry', ['0002000'], 1);
  const h = game.hunter;
  h.x = 7.5;
  h.yaw = Math.PI/2;
  game.x = 8.9;
  tick(game, .01);
  assert.ok(h.visible);
  game.x = 9.5;
  const start = h.x;
  tick(game, .03);
  assert.ok(h.x > start && h.visible && h.yaw > 0);
  // A fresh sighting mid-corridor should reverse an obsolete destination.
  h.x = 13; h.destination = 1; h.yaw = Math.PI/2;
  game.x = 23;
  tick(game, .05);
  assert.ok(h.x > 13 && h.visible);
});

test('a bell shortcut becomes a legal route during the same hunt', () => {
  const game = setup('belfry', ['210','000'], 2);
  game.found = new Set();
  assert.ok(!game.hunter.paths[2].includes(1));
  game.level.grid[0][1] = 0;
  game.found.add('moon');
  tick(game, .05);
  assert.ok(game.hunter.paths[2].includes(1));
  assert.equal(game.hunter.destination, 1);
});

test('the lamp summons the warden once to its location, even across a long detour', () => {
  const game = setup('sanctum', ['000000000000','011111111110','000000000020'], 0);
  const h = game.hunter;
  h.lamp = 11;
  game.x = 30;
  tick(game, 8);
  assert.equal(h.mode, 'listen');
  assert.equal(h.goal, 11);
  assert.ok(h.x > 39);
  assert.equal(h.visible, false);
  tick(game, 3);
  assert.equal(h.mode, 'search');
  assert.equal(h.goal, null);
});

test('a distant lamp calls a warned interception next to the plinth and respects phase cooldown', () => {
  for (const cooldown of [0, 4]) {
    const game = setup('sanctum', ['0000000','1111110','2000000'], 0);
    const h = game.hunter;
    h.cooldown = cooldown;
    h.lamp = 14;
    tick(game, .05);
    if (cooldown) {
      assert.equal(h.mode, 'listen');
      tick(game, 3.5);
      assert.equal(h.mode, 'listen');
      tick(game, .6);
    }
    assert.equal(h.mode, 'warn');
    assert.deepEqual(h.intercept, { x:6, z:12 });
    tick(game, 3.1);
    assert.ok(Math.hypot(h.x-game.x,h.z-game.z) <= 6);
    assert.ok(h.cooldown > 0);
  }
});

test('the final interception leads a sprint far enough to cut off the runner', t => {
  t.mock.method(Math,'random',()=>.6);
  const game = setup('sanctum', ['0000000000','1111111110','0200000000'], 1);
  game.yaw = Math.PI/2;
  const h = game.hunter;
  for (let i = 0; i < 130 && h.mode !== 'warn'; i++) tick(game, .01, 5.9);
  assert.equal(h.mode, 'warn');
  assert.ok(h.intercept.x - game.x > 15);
  assert.ok(tick(game, 4.2, 5.9));
});

test('a possible crossing is random and follows the camera even while backing away', t => {
  for (const roll of [.1,.65,.95]) {
    t.mock.method(Math,'random',()=>roll);
    const game = setup('sanctum', ['00000000000','11111111110','00000200000'], 5);
    game.yaw = -Math.PI/2;
    tick(game,.3,5.9);
    const h = game.hunter;
    if (roll > .75) {
      assert.equal(h.mode,'listen');
      assert.ok(!h.intercept);
    } else {
      assert.equal(h.mode,'warn');
      assert.ok(h.intercept.x < game.x);
      assert.equal(h.intercept.z,game.z);
      assert.ok(!hasSight(game.level.grid,h.x,h.z,h.intercept.x,h.intercept.z));
      assert.ok(hasSight(game.level.grid,game.x,game.z,h.intercept.x,h.intercept.z));
    }
    t.mock.restoreAll();
  }
});

test('every sanctum starting tile gives time to cast after lighting the lamp', async () => {
  const { campaign } = await import('../assets/maze/levels.js');
  const { createGame, CELL } = await import('../assets/maze/core.js');
  const level = campaign().find(l => l.id === 'sanctum');
  const lamp = level.items.find(item => item.id === 'relic');
  for (const [spawn,tile] of level.grid.flat().entries()) {
    if (tile === 1) continue;
    const game = createGame({ ...level,spawn });
    game.hunter.delay = 0;
    game.x = lamp.c*CELL; game.z = lamp.r*CELL;
    assert.equal(game.interact(), 'relic');
    for (let i = 0; i < 8*30 && game.nearby()?.id !== 'cast'; i++) game.move(0,0,1/30);
    assert.equal(game.nearby()?.id, 'cast', 'spawn ' + spawn);
    game.move(0,0,.8);
    assert.equal(game.captures, 0, 'spawn ' + spawn);
    assert.equal(game.interact(), 'repelled', 'spawn ' + spawn);
    assert.equal(game.hits, 1);
  }
});

test('a bell attracts the warden through open corridors unless a closer clue supersedes it', () => {
  const game = setup('belfry', ['0000000000','0111111110','0002000000'], 0);
  const h = game.hunter;
  h.bell = 9;
  tick(game, 8);
  assert.equal(h.mode, 'listen');
  assert.equal(h.goal, 9);
  assert.ok(h.x > 37 && h.z === 0);
  assert.equal(h.visible, false);
  game.x = h.x;
  tick(game,.5,4);
  assert.notEqual(h.goal, 9);
  assert.equal(h.bell, null);
  assert.equal(h.mode, 'listen');
  game.x = h.x - 8; game.z = h.z; h.yaw = -Math.PI/2;
  h.bell = 0;
  tick(game,.01);
  assert.equal(h.mode, 'chase');
  assert.equal(h.goal, Math.round(game.x/6));
});
