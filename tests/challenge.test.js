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

function preview(search) {
  const challenge = buildChallenge(classic, readChallenge(search));
  return createGame({ ...campaign(challenge.grid)[0], challenge });
}

test('the lab recipe reproduces its own layout and policy, independently of story mode', () => {
  const recipe = { seed: 2026, gen: 4, hunt: 20 };
  const lab = buildChallenge(classic, recipe);
  const game = preview(challengeQuery(recipe));
  assert.deepEqual(game.level.grid, lab.grid);
  assert.deepEqual([lab.grid.length, lab.grid[0].length], [7, 10]);
  assert.equal(game.level.challenge.policy.accuracy, lab.policy.accuracy);
  assert.deepEqual(readChallenge('?seed=-1&gen=999999&hunt=Infinity'), readChallenge(''));
  assert.deepEqual(readChallenge('?seed=0&gen=0&hunt=0'), { seed: 0, gen: 0, hunt: 0 });
  assert.equal(preview('?hunt=0').hunter, undefined);
  const levels = campaign();
  assert.equal(levels.length, 4);
  assert.notDeepEqual(levels[0].grid, lab.grid);
  for (const level of levels) assert.ok(createGame(level).hunter);
});

test('the lab warden follows its learned route, respects walls and grants a head start', () => {
  const game = preview(''), { policy, spawn, grid } = game.level.challenge;
  const first = structuredClone(game.hunter);
  game.move(0, 0, 4);
  assert.equal(game.hunter.x, first.x);
  assert.equal(game.hunter.z, first.z);
  game.move(0, 0, 2);
  assert.equal(game.hunter.destination, policy.next(spawn, grid.flat().indexOf(2)));
  const seen = new Set([spawn]);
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

test('the production abbey consults its own Q table and allows a sprint past the warden', () => {
  const level = campaign()[0], { policy } = level;
  const entrance = level.grid.flat().indexOf(2);
  assert.ok(policy.accuracy > policy.baseline);
  for (const dodge of [false,true]) {
    const calls = [];
    const game = createGame({ ...level, policy: {
      next(from, target) {
        calls.push([from,target]);
        return policy.next(from,target);
      },
    } });
    const spawn = game.hunter.destination;
    const start = [game.x,game.z];
    game.found.add('moon');
    // Sidestep late, as the faster warden commits to the entrance corridor.
    for (let i = 0; i < 1200 && (!game.hunter.visible || game.z-game.hunter.z > 8.5); i++) {
      game.move(0,0,.05);
    }
    assert.ok(game.hunter.visible);
    assert.deepEqual(calls[0], [spawn,entrance]);
    assert.ok(calls.length > 1);
    game.move(dodge ? 2.35 : 0, 0, .4);
    game.move(0, -22, 22/5.9);
    assert.equal(game.captures, dodge ? 0 : 1);
    assert.ok(game.found.has('moon'));
    if (dodge) assert.ok(game.z < game.hunter.z);
    else {
      assert.deepEqual([game.x,game.z], start);
      assert.equal(game.hunter.delay, 5);
    }
  }
});
