// Deterministic GridWorld RL engine supporting Q-Learning, SARSA, and Reward Hacking presets.
// Exposed as window.GridWorldRL in browsers and module.exports in Node.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GridWorldRL = factory();
  }
})(typeof self !== 'undefined' ? self : this, () => {
  const ROWS = 7;
  const COLS = 10;
  const NUM_STATES = ROWS * COLS;

  const TILE = {
    EMPTY: 0,
    WALL: 1,
    START: 2,
    GOAL: 3,
    TRAP: 4,
    COIN: 5,
  };

  const ACTIONS = [
    { id: 0, name: 'UP', symbol: '↑', dr: -1, dc: 0 },
    { id: 1, name: 'RIGHT', symbol: '→', dr: 0, dc: 1 },
    { id: 2, name: 'DOWN', symbol: '↓', dr: 1, dc: 0 },
    { id: 3, name: 'LEFT', symbol: '←', dr: 0, dc: -1 },
  ];

  function createRng(seed) {
    let state = (Number(seed) || 42) >>> 0;
    return function next() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cloneGrid(grid) {
    return grid.map(row => row.slice());
  }

  // 0: EMPTY, 1: WALL, 2: START, 3: GOAL, 4: TRAP, 5: COIN
  const PRESETS = {
    maze: {
      id: 'maze',
      title: '经典迷宫 · 价值反传',
      subtitle: '多路径迷宫与陷阱捷径',
      grid: [
        [0, 0, 0, 1, 0, 0, 0, 0, 0, 3],
        [0, 1, 0, 1, 0, 1, 1, 1, 0, 0],
        [0, 1, 0, 0, 0, 0, 4, 1, 0, 1],
        [0, 1, 1, 1, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 1, 1, 1, 4, 0],
        [1, 1, 0, 0, 0, 0, 0, 1, 0, 0],
        [2, 0, 0, 1, 1, 0, 0, 0, 0, 0],
      ],
      algo: 'qlearning',
      alpha: 0.25,
      gamma: 0.94,
      epsilon: 0.20,
      epsilonDecay: true,
      repeatableCoin: false,
      stepReward: -0.04,
      goalReward: 10.0,
      trapReward: -10.0,
      coinReward: 1.2,
      maxSteps: 80,
    },
    cliff: {
      id: 'cliff',
      title: '悬崖行走 · Q-Learning vs SARSA',
      subtitle: '同策略安全绕行 vs 异策略贴边寻优',
      grid: [
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [2, 4, 4, 4, 4, 4, 4, 4, 4, 3],
      ],
      algo: 'sarsa',
      alpha: 0.3,
      gamma: 0.95,
      epsilon: 0.18,
      epsilonDecay: false,
      repeatableCoin: false,
      stepReward: -0.1,
      goalReward: 10.0,
      trapReward: -15.0,
      coinReward: 1.2,
      maxSteps: 80,
    },
    hack: {
      id: 'hack',
      title: '金币漏洞 · Reward Hacking',
      subtitle: '可重复拾取奖励如何诱发刷分死循环',
      grid: [
        [0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        [2, 0, 0, 5, 0, 0, 0, 0, 0, 3],
        [0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
      ],
      algo: 'qlearning',
      alpha: 0.25,
      gamma: 0.95,
      epsilon: 0.15,
      epsilonDecay: true,
      repeatableCoin: true,
      stepReward: -0.05,
      goalReward: 10.0,
      trapReward: -10.0,
      coinReward: 1.2,
      maxSteps: 60,
    },
  };

  function stateIndex(r, c) {
    return r * COLS + c;
  }

  function findStart(grid) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] === TILE.START) return { r, c };
      }
    }
    return { r: ROWS - 1, c: 0 };
  }

  function create(options = {}) {
    const preset = PRESETS[options.preset] || PRESETS.maze;
    let grid = cloneGrid(options.grid || preset.grid);
    let config = {
      presetId: preset.id,
      algo: options.algo || preset.algo,
      alpha: options.alpha ?? preset.alpha,
      gamma: options.gamma ?? preset.gamma,
      epsilon: options.epsilon ?? preset.epsilon,
      epsilonDecay: options.epsilonDecay ?? preset.epsilonDecay,
      repeatableCoin: options.repeatableCoin ?? preset.repeatableCoin,
      stepReward: options.stepReward ?? preset.stepReward,
      goalReward: options.goalReward ?? preset.goalReward,
      trapReward: options.trapReward ?? preset.trapReward,
      coinReward: options.coinReward ?? preset.coinReward,
      maxSteps: options.maxSteps ?? preset.maxSteps,
      seed: options.seed ?? 42,
    };

    let rng = createRng(config.seed);
    const qTable = new Float64Array(NUM_STATES * 4);
    // Only allocate entries for states actually reached after collecting coins.
    const coinValues = new Map();
    function state(r, c, mask) {
      const index = stateIndex(r, c);
      if (config.repeatableCoin || !mask.size) return index;
      return index + ':' + [...mask].sort().join(',');
    }
    let history = [];
    let episodeCount = 0;
    let lastStep = null;

    // Live episode state
    let ep = {};

    function resetEpisodeState() {
      const start = findStart(grid);
      ep = {
        r: start.r,
        c: start.c,
        step: 0,
        totalReward: 0,
        coinsCollected: 0,
        collectedMask: new Set(),
        pendingAction: null,
        trail: [{ r: start.r, c: start.c }],
      };
    }

    function effectiveEpsilon() {
      if (!config.epsilonDecay) return config.epsilon;
      // Smooth exponential decay down to 0.03 floor
      return Math.max(0.03, config.epsilon * Math.pow(0.992, episodeCount));
    }

    function qAt(s, a) {
      return typeof s === 'number' ? qTable[s * 4 + a] : coinValues.get(s + '/' + a) ?? 0;
    }

    function setQ(s, a, value) {
      if (typeof s === 'number') qTable[s * 4 + a] = value;
      else coinValues.set(s + '/' + a, value);
    }

    function bestActionsForState(s) {
      let maxQ = -Infinity;
      const best = [];
      for (let a = 0; a < 4; a++) {
        const val = qAt(s, a);
        if (val > maxQ + 1e-12) {
          maxQ = val;
          best.length = 0;
          best.push(a);
        } else if (Math.abs(val - maxQ) <= 1e-12) {
          best.push(a);
        }
      }
      return { maxQ, best };
    }

    function chooseAction(s, eps) {
      if (rng() < eps) {
        return Math.floor(rng() * 4);
      }
      const { best } = bestActionsForState(s);
      return best[Math.floor(rng() * best.length)];
    }

    function transition(r, c, actionId, collectedMask) {
      const act = ACTIONS[actionId];
      let nr = r + act.dr;
      let nc = c + act.dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || grid[nr][nc] === TILE.WALL) {
        nr = r;
        nc = c;
      }
      const tile = grid[nr][nc];
      let reward = config.stepReward;
      let done = false;
      let outcome = 'step';
      let coinPicked = false;

      if (tile === TILE.GOAL) {
        reward = config.goalReward;
        done = true;
        outcome = 'goal';
      } else if (tile === TILE.TRAP) {
        reward = config.trapReward;
        done = true;
        outcome = 'trap';
      } else if (tile === TILE.COIN) {
        const key = stateIndex(nr, nc);
        if (config.repeatableCoin || !collectedMask.has(key)) {
          reward += config.coinReward;
          collectedMask.add(key);
          coinPicked = true;
        }
      }

      return { nr, nc, reward, done, outcome, coinPicked };
    }

    function reset(newSeed) {
      if (newSeed !== undefined) {
        config.seed = Number(newSeed) || 42;
      }
      rng = createRng(config.seed);
      qTable.fill(0);
      coinValues.clear();
      history = [];
      episodeCount = 0;
      lastStep = null;
      resetEpisodeState();
    }

    function loadPreset(presetId) {
      const next = PRESETS[presetId] || PRESETS.maze;
      grid = cloneGrid(next.grid);
      config = {
        ...config,
        presetId: next.id,
        algo: next.algo,
        alpha: next.alpha,
        gamma: next.gamma,
        epsilon: next.epsilon,
        epsilonDecay: next.epsilonDecay,
        repeatableCoin: next.repeatableCoin,
        stepReward: next.stepReward,
        goalReward: next.goalReward,
        trapReward: next.trapReward,
        coinReward: next.coinReward,
        maxSteps: next.maxSteps,
      };
      reset();
    }

    function updateConfig(partial) {
      const changed = partial.repeatableCoin !== undefined && partial.repeatableCoin !== config.repeatableCoin;
      Object.assign(config, partial);
      if (changed) reset();
    }

    function hasSafeRoute(map) {
      const start = findStart(map);
      const queue = [{ ...start, distance: 0 }];
      const seen = new Set([stateIndex(start.r, start.c)]);
      for (const { r, c, distance } of queue) {
        if (map[r][c] === TILE.GOAL) return true;
        if (distance >= config.maxSteps) continue;
        for (const { dr, dc } of ACTIONS) {
          const nr = r + dr, nc = c + dc;
          const tile = map[nr]?.[nc];
          const key = stateIndex(nr, nc);
          if (tile === undefined || tile === TILE.WALL || tile === TILE.TRAP || seen.has(key)) continue;
          seen.add(key);
          queue.push({ r: nr, c: nc, distance: distance + 1 });
        }
      }
      return false;
    }

    function setTile(r, c, tile) {
      const prev = grid[r]?.[c];
      if (prev === undefined || !Object.values(TILE).includes(tile)) return '无效的格子。';
      if (prev === tile) return '';
      if (prev === TILE.START || prev === TILE.GOAL) return '请用「设起点」或「设终点」先把端点移到空地。';
      const next = cloneGrid(grid);
      if (tile === TILE.START || tile === TILE.GOAL) {
        for (const row of next) {
          const col = row.indexOf(tile);
          if (col >= 0) row[col] = TILE.EMPTY;
        }
      }
      next[r][c] = tile;
      if (!hasSafeRoute(next)) return '已撤销这步编辑，请保留一条限步内可避开陷阱的通路。';
      grid = next;
      reset();
      return '';
    }

    function stepOnce() {
      const eps = effectiveEpsilon();
      const s0 = state(ep.r, ep.c, ep.collectedMask);
      const action = ep.pendingAction !== null ? ep.pendingAction : chooseAction(s0, eps);

      const { nr, nc, reward, done, outcome, coinPicked } = transition(ep.r, ep.c, action, ep.collectedMask);
      const s1 = state(nr, nc, ep.collectedMask);
      const stepNum = ep.step + 1;
      const reachedMax = !done && stepNum >= config.maxSteps;
      const terminal = done || reachedMax;
      const finalOutcome = reachedMax ? 'timeout' : outcome;

      let nextAction = null;
      let nextEstimate = 0;
      if (!done) {
        if (config.algo === 'sarsa') {
          nextAction = chooseAction(s1, eps);
          nextEstimate = qAt(s1, nextAction);
        } else {
          nextEstimate = bestActionsForState(s1).maxQ;
        }
      }

      const oldQ = qAt(s0, action);
      const target = done ? reward : reward + config.gamma * nextEstimate;
      const tdError = target - oldQ;
      const newQ = oldQ + config.alpha * tdError;
      setQ(s0, action, newQ);

      ep.totalReward += reward;
      if (coinPicked) ep.coinsCollected += 1;

      const r0 = ep.r;
      const c0 = ep.c;
      ep.r = nr;
      ep.c = nc;
      ep.step = stepNum;
      ep.trail.push({ r: nr, c: nc });
      ep.pendingAction = !terminal && config.algo === 'sarsa' ? nextAction : null;

      lastStep = {
        episode: episodeCount + 1,
        step: stepNum,
        r0,
        c0,
        action,
        reward,
        r1: nr,
        c1: nc,
        nextAction,
        oldQ,
        nextEstimate,
        target,
        tdError,
        newQ,
        done: terminal,
        outcome: finalOutcome,
        algo: config.algo,
        alpha: config.alpha,
        gamma: config.gamma,
        epsilonUsed: eps,
      };

      if (terminal) {
        episodeCount += 1;
        const summary = {
          episode: episodeCount,
          reward: ep.totalReward,
          steps: stepNum,
          outcome: finalOutcome,
          coinsCollected: ep.coinsCollected,
        };
        history.push(summary);
        if (history.length > 2000) history.shift();
        resetEpisodeState();
        return { stepInfo: lastStep, episodeDone: summary };
      }

      return { stepInfo: lastStep, episodeDone: null };
    }

    function runEpisode() {
      let guard = 0;
      while (guard < config.maxSteps + 5) {
        const res = stepOnce();
        if (res.episodeDone) return res.episodeDone;
        guard += 1;
      }
      return null;
    }

    function runEpisodes(count) {
      let last = null;
      for (let i = 0; i < count; i++) {
        last = runEpisode();
      }
      return last;
    }

    function greedyPath(maxLen = config.maxSteps) {
      const start = findStart(grid);
      let r = start.r;
      let c = start.c;
      const cells = [{ r, c }];
      const mask = new Set();
      const visited = new Set([state(r, c, mask)]);
      let outcome = 'max';

      for (let step = 0; step < maxLen; step++) {
        const { best } = bestActionsForState(state(r, c, mask));
        const move = transition(r, c, best[0], mask);
        r = move.nr;
        c = move.nc;
        cells.push({ r, c });
        if (move.done) {
          outcome = move.outcome;
          break;
        }
        const key = state(r, c, mask);
        if (visited.has(key)) {
          outcome = 'loop';
          break;
        }
        visited.add(key);
      }

      return { cells, outcome, steps: cells.length - 1 };
    }

    function cellStats(r, c) {
      const s = state(r, c, ep.collectedMask);
      const q = [qAt(s, 0), qAt(s, 1), qAt(s, 2), qAt(s, 3)];
      let maxQ = -Infinity;
      let minQ = Infinity;
      let bestAction = 0;
      let hasLearned = false;
      for (let a = 0; a < 4; a++) {
        if (Math.abs(q[a]) > 1e-9) hasLearned = true;
        if (q[a] > maxQ) {
          maxQ = q[a];
          bestAction = a;
        }
        if (q[a] < minQ) minQ = q[a];
      }
      return { q, maxQ, minQ, bestAction, hasLearned };
    }

    function summaryMetrics(windowSize = 20) {
      const recent = history.slice(-windowSize);
      const n = recent.length;
      let goals = 0;
      let rewardSum = 0;
      let stepSum = 0;
      for (const item of recent) {
        if (item.outcome === 'goal') goals += 1;
        rewardSum += item.reward;
        stepSum += item.steps;
      }
      return {
        episodes: episodeCount,
        windowCount: n,
        goalRate: n ? goals / n : 0,
        avgReward: n ? rewardSum / n : 0,
        avgSteps: n ? stepSum / n : 0,
        greedy: greedyPath(),
        epsilonNow: effectiveEpsilon(),
      };
    }

    reset();

    return {
      ROWS,
      COLS,
      TILE,
      ACTIONS,
      get grid() { return grid; },
      get config() { return { ...config }; },
      get history() { return history; },
      get episodeCount() { return episodeCount; },
      get liveEpisode() { return ep; },
      get lastStep() { return lastStep; },
      get qTable() { return qTable; },
      reset,
      loadPreset,
      updateConfig,
      setTile,
      stepOnce,
      runEpisode,
      runEpisodes,
      greedyPath,
      cellStats,
      summaryMetrics,
    };
  }

  return {
    ROWS,
    COLS,
    TILE,
    ACTIONS,
    PRESETS,
    cloneGrid,
    create,
  };
});
