const test = require('node:test');
const assert = require('node:assert/strict');
const {create, TILE} = require('../assets/ai-game-rl');

test('edits preserve both endpoints and a safe path', () => {
  const env = create({preset: 'cliff'});
  for (const [r,c,tile] of [[6,0,TILE.WALL],[6,9,TILE.START],[5,0,TILE.TRAP]]) {
    assert.ok(env.setTile(r,c,tile));
    assert.equal(env.grid[6][0], TILE.START);
    assert.equal(env.grid[6][9], TILE.GOAL);
    assert.equal(env.grid[5][0], TILE.EMPTY);
  }
  assert.equal(env.setTile(4,1,TILE.START), '');
  assert.equal(env.grid[6][0], TILE.EMPTY);
});

test('a collected coin changes the policy even at a previously visited cell', () => {
  const env = create({preset:'hack', repeatableCoin:false, epsilon:0, epsilonDecay:false});
  env.qTable[(3*10)*4+1] = 5;
  env.qTable[(3*10+1)*4+1] = 5;
  env.qTable[(3*10+2)*4+1] = 5;
  for (let i=0;i<3;i++) env.stepOnce();
  assert.equal(env.liveEpisode.coinsCollected, 1);
  assert.equal(env.cellStats(3,2).maxQ, 0);
  env.reset();
  assert.equal(env.cellStats(3,2).maxQ, 0);
});

test('reward experiment measures actual outcomes for each selectable seed', () => {
  for (const seed of [42,7,2026]) for (const repeatableCoin of [true,false]) {
    const env = create({preset:'hack',seed,repeatableCoin});
    env.runEpisodes(250);
    assert.equal(env.greedyPath().outcome, repeatableCoin ? 'loop' : 'goal');
  }
});

test('equal budgets reproduce both directions of the cliff reward comparison', () => {
  for (const seed of [42, 2]) {
    const reports = ['qlearning', 'sarsa'].map(algo => {
      const env = create({preset:'cliff', seed, algo});
      env.runEpisodes(400);
      assert.equal(env.episodeCount, 400);
      return env.summaryMetrics(20);
    });
    assert.equal(reports[1].avgReward > reports[0].avgReward, seed === 42);
  }
});
