const test = require('node:test');
const assert = require('node:assert/strict');
const { PRESETS } = require('../assets/ai-game-rl');
const classic = PRESETS.maze.grid;
let campaign, createGame, buildChallenge, challengeQuery, readChallenge;
test.before(async () => {
  ({ campaign } = await import('../assets/maze/levels.js'));
  ({ createGame } = await import('../assets/maze/core.js'));
  ({ buildChallenge, challengeQuery, readChallenge } = await import('../assets/maze/challenge.js'));
});

function play(search) {
  const challenge = buildChallenge(classic, readChallenge(search));
  return createGame({ ...campaign(challenge.grid)[0], challenge });
}

test('the lab recipe reproduces the layout and policy, with bounded settings', () => {
  const recipe = { seed: 2026, gen: 4, hunt: 20 };
  const lab = buildChallenge(classic, recipe);
  const game = play(challengeQuery(recipe));
  assert.deepEqual(game.level.grid, lab.grid);
  assert.equal(game.level.challenge.policy.accuracy, lab.policy.accuracy);
  assert.deepEqual(readChallenge('?seed=-1&gen=999999&hunt=Infinity'), readChallenge(''));
  assert.deepEqual(readChallenge('?seed=0&gen=0&hunt=0'), { seed: 0, gen: 0, hunt: 0 });
  assert.equal(play('?hunt=0').hunter, undefined);
  for (const level of campaign(classic)) assert.equal(createGame(level).hunter, undefined);
});

test('the hunter follows its policy while the player stands still, respecting walls and the head start', () => {
  const game = play(''), { policy, spawn, grid } = game.level.challenge;
  const first = { ...game.hunter };
  game.move(0, 0, 4);
  assert.equal(game.hunter.x, first.x);
  assert.equal(game.hunter.z, first.z);
  game.move(0, 0, 2);
  assert.equal(game.hunter.destination, policy.next(spawn, 60));
  let seen = new Set([spawn]);
  for (let frame = 0; frame < 1000 && !game.caught; frame++) {
    game.move(0, 0, .05);
    const { x,z } = game.hunter;
    assert.notEqual(grid[Math.round(z/6)][Math.round(x/6)], 1);
    seen.add(game.hunter.destination);
  }
  assert.ok(seen.size > 10);
  assert.equal(game.captures, 1);
  assert.deepEqual(game.hunter, first);
  game.reset();
  assert.equal(game.captures, 0);
});

// Sprint through the default trained maze at the same speed as Shift + WASD.
function sprint(game, x, z) {
  for (const axis of ['x','z']) {
    const goal = axis === 'x' ? x : z;
    for (let i = 0; i < 500 && Math.abs(game[axis]-goal) > .001; i++) {
      const d = goal-game[axis], dt = Math.min(.025,Math.abs(d)/5.9);
      const delta = Math.sign(d)*dt*5.9;
      game.move(axis === 'x' ? delta : 0, axis === 'z' ? delta : 0, dt);
      if (game.caught) return;
    }
    assert.ok(Math.abs(game[axis]-goal) < .01);
  }
}

test('a head-on encounter sends the player back with seals intact, sidestepping lets them win', () => {
  for (const dodge of [false, true]) {
    const game = play('');
    const run = (...points) => points.forEach(p => sprint(game, ...p));
    run([12,36],[12,24],[0,24],[0,0]);
    assert.equal(game.interact(), 'moon');
    run([0,24],[12,24],[12,12],[24,12],[23,11]);
    assert.equal(game.interact(), 'sun');
    run([24,12],[24,18],[54,18],[54,36],[42,36]);
    assert.equal(game.interact(), 'star');
    const lane = dodge ? 15.8 : 18;
    run([54,36],[54,lane],[24,lane]);
    if (!dodge) {
      assert.equal(game.captures, 1);
      assert.deepEqual([game.x,game.z,game.found.size], [0,36,3]);
      assert.ok(game.ready);
    } else {
      assert.equal(game.captures, 0);
      run([24,0],[54,0],[54,-1]);
      assert.equal(game.interact(), 'won');
      const stopped = { ...game.hunter };
      game.move(0,0,30);
      assert.deepEqual(game.hunter, stopped);
    }
  }
});
