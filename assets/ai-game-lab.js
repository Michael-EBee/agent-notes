(() => {
  if (typeof GridWorldRL === 'undefined') return;
  const { ROWS, COLS, TILE, ACTIONS } = GridWorldRL;
  const byId = id => document.getElementById(id);

  const bench = byId('rl-bench');
  if (!bench) return;
  bench.hidden = false;

  const env = GridWorldRL.create({ preset: 'maze', seed: 42 });
  let selectedCell = { r: 6, c: 0 };
  let activeTool = 'inspect';
  let isPainting = false;
  let playTimer = null;

  // Initial warm-up so visitors immediately see a meaningful value field and trajectory
  env.runEpisodes(120);

  const gridEl = byId('rl-cells');
  const overlayEl = byId('rl-overlay');
  const curveEl = byId('rl-curve');

  function formatNum(v, digits = 2) {
    return (v < 0 ? '−' : '+') + Math.abs(v).toFixed(digits);
  }

  function heatBackground(maxQ, tile) {
    if (tile === TILE.WALL || tile === TILE.GOAL || tile === TILE.TRAP || tile === TILE.COIN) return '';
    const clamped = Math.max(-10, Math.min(10, maxQ));
    if (clamped > 0.02) {
      const alpha = Math.min(0.42, 0.05 + (clamped / 10) * 0.37);
      return `rgba(94, 234, 212, ${alpha.toFixed(3)})`;
    }
    if (clamped < -0.02) {
      const alpha = Math.min(0.38, 0.05 + (Math.abs(clamped) / 10) * 0.33);
      return `rgba(248, 113, 113, ${alpha.toFixed(3)})`;
    }
    return 'rgba(255, 255, 255, 0.015)';
  }

  function buildGridDOM() {
    gridEl.innerHTML = '';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'rl-cell';
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        cell.setAttribute('aria-label', `第 ${r + 1} 行第 ${c + 1} 列`);
        cell.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          isPainting = true;
          handleCellInteraction(r, c);
        });
        cell.addEventListener('pointerenter', () => {
          if (isPainting && activeTool !== 'inspect' && activeTool !== 'start' && activeTool !== 'goal') {
            handleCellInteraction(r, c);
          }
        });
        gridEl.appendChild(cell);
      }
    }
    window.addEventListener('pointerup', () => { isPainting = false; });
  }

  function handleCellInteraction(r, c) {
    selectedCell = { r, c };
    if (activeTool === 'inspect') {
      renderCompass();
      renderGrid();
      return;
    }
    const map = {
      wall: TILE.WALL,
      trap: TILE.TRAP,
      coin: TILE.COIN,
      empty: TILE.EMPTY,
      start: TILE.START,
      goal: TILE.GOAL,
    };
    if (map[activeTool] !== undefined) {
      env.setTile(r, c, map[activeTool]);
      renderAll();
    }
  }

  function renderGrid() {
    const grid = env.grid;
    const cells = gridEl.children;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const el = cells[idx];
        const tile = grid[r][c];
        const stats = env.cellStats(r, c);

        el.className = 'rl-cell';
        if (tile === TILE.WALL) el.classList.add('tile-wall');
        if (tile === TILE.START) el.classList.add('tile-start');
        if (tile === TILE.GOAL) el.classList.add('tile-goal');
        if (tile === TILE.TRAP) el.classList.add('tile-trap');
        if (tile === TILE.COIN) el.classList.add('tile-coin');
        if (selectedCell.r === r && selectedCell.c === c) el.classList.add('is-selected');

        el.style.background = heatBackground(stats.maxQ, tile);

        if (tile === TILE.WALL) {
          el.innerHTML = '';
        } else if (tile === TILE.GOAL) {
          el.innerHTML = '<span class="cell-badge">GOAL</span><span class="cell-icon" aria-hidden="true">★</span><span class="cell-q">+10.0</span>';
        } else if (tile === TILE.TRAP) {
          el.innerHTML = '<span class="cell-badge">TRAP</span><span class="cell-icon" aria-hidden="true">✕</span><span class="cell-q">−10</span>';
        } else if (tile === TILE.COIN) {
          const arrow = stats.hasLearned ? ACTIONS[stats.bestAction].symbol : '◆';
          el.innerHTML = `<span class="cell-badge">COIN</span><span class="cell-arrow">${arrow}</span><span class="cell-q">${stats.hasLearned ? stats.maxQ.toFixed(1) : '+1.2'}</span>`;
        } else {
          const badge = tile === TILE.START ? '<span class="cell-badge">START</span>' : '';
          const arrow = stats.hasLearned ? ACTIONS[stats.bestAction].symbol : '·';
          const qText = stats.hasLearned ? stats.maxQ.toFixed(1) : '0.0';
          el.innerHTML = `${badge}<span class="cell-arrow">${arrow}</span><span class="cell-q">${qText}</span>`;
        }
      }
    }

    // Draw greedy trajectory + live agent orb on SVG overlay (viewBox 0 0 1000 700)
    const greedy = env.greedyPath();
    const pts = greedy.cells.map(({ r, c }) => `${c * 100 + 50},${r * 100 + 50}`).join(' ');
    const live = env.liveEpisode;
    const ax = live.c * 100 + 50;
    const ay = live.r * 100 + 50;
    overlayEl.innerHTML =
      `<polyline class="greedy-line" points="${pts}" />` +
      `<circle class="agent-orb" cx="${ax}" cy="${ay}" r="16" />`;
  }

  function renderBellman() {
    const step = env.lastStep;
    const eqEl = byId('bellman-eq');
    if (!step) {
      eqEl.innerHTML = '点击「单步 +1」或「开始演示」，观察每次状态转移后 Q(s, a) 的真实更新数值。';
      return;
    }
    const act = ACTIONS[step.action].symbol;
    const targetName = step.algo === 'sarsa'
      ? `Q(s', ${step.nextAction !== null ? ACTIONS[step.nextAction].symbol : '·'})`
      : 'max Q(s\')';
    const tdClass = step.tdError >= 0 ? 'val-pos' : 'val-neg';
    eqEl.innerHTML =
      `[${step.algo.toUpperCase()} · 回合 ${step.episode} 第 ${step.step} 步] ` +
      `(${step.r0 + 1},${step.c0 + 1}) ${act} → (${step.r1 + 1},${step.c1 + 1})：` +
      `Q_new = <span class="val-hi">${step.oldQ.toFixed(2)}</span> + ${step.alpha.toFixed(2)} × ` +
      `[ <span class="val-hi">${formatNum(step.reward, 2)}</span> + ${step.gamma.toFixed(2)}×(${targetName}=${step.nextEstimate.toFixed(2)}) − ${step.oldQ.toFixed(2)} ] ` +
      `→ <span class="${tdClass}">TD=${formatNum(step.tdError, 2)}</span> → <strong>${step.newQ.toFixed(2)}</strong>`;
  }

  function renderCompass() {
    const { r, c } = selectedCell;
    const tile = env.grid[r][c];
    const stats = env.cellStats(r, c);
    byId('compass-coord').textContent = `(${r + 1}, ${c + 1})`;
    const tileNames = {
      [TILE.EMPTY]: '空地',
      [TILE.WALL]: '墙壁',
      [TILE.START]: '起点',
      [TILE.GOAL]: '终点',
      [TILE.TRAP]: '陷阱',
      [TILE.COIN]: '金币',
    };
    byId('compass-tile').textContent = tileNames[tile] || '空地';

    const ids = ['q-up', 'q-right', 'q-down', 'q-left'];
    const slots = ['slot-up', 'slot-right', 'slot-down', 'slot-left'];
    for (let a = 0; a < 4; a++) {
      byId(ids[a]).textContent = tile === TILE.WALL ? '—' : formatNum(stats.q[a], 2);
      byId(slots[a]).classList.toggle('is-best', tile !== TILE.WALL && stats.hasLearned && stats.bestAction === a);
    }
  }

  function renderMetricsAndCurve() {
    const m = env.summaryMetrics(20);
    byId('kpi-episodes').textContent = String(m.episodes);
    byId('kpi-goal-rate').textContent = m.windowCount ? `${Math.round(m.goalRate * 100)}%` : '—';
    byId('kpi-avg-reward').textContent = m.windowCount ? m.avgReward.toFixed(2) : '—';

    const greedyMap = {
      goal: `可达终点 (${m.greedy.steps} 步)`,
      trap: '落入陷阱',
      loop: '陷入循环',
      max: '未达终点',
      unlearned: '尚未收敛',
    };
    byId('kpi-greedy').textContent = greedyMap[m.greedy.outcome] || '探索中';

    // Render SVG learning curve (last 200 episodes)
    const hist = env.history.slice(-200);
    const minY = -18;
    const maxY = 35;
    const toX = (i, len) => len <= 1 ? 30 : 30 + (i / (len - 1)) * 298;
    const toY = (val) => {
      const clamped = Math.max(minY, Math.min(maxY, val));
      return 92 - ((clamped - minY) / (maxY - minY)) * 80;
    };

    const rawPath = byId('rl-curve-raw');
    const avgPath = byId('rl-curve-avg');
    if (!hist.length) {
      rawPath.setAttribute('d', '');
      avgPath.setAttribute('d', '');
      return;
    }

    const rawPts = hist.map((item, i) => `${i === 0 ? 'M' : 'L'}${toX(i, hist.length).toFixed(1)} ${toY(item.reward).toFixed(1)}`);
    rawPath.setAttribute('d', rawPts.join(' '));

    const avgPts = hist.map((_, i) => {
      const slice = hist.slice(Math.max(0, i - 9), i + 1);
      const avg = slice.reduce((s, d) => s + d.reward, 0) / slice.length;
      return `${i === 0 ? 'M' : 'L'}${toX(i, hist.length).toFixed(1)} ${toY(avg).toFixed(1)}`;
    });
    avgPath.setAttribute('d', avgPts.join(' '));
  }

  function syncControlsFromConfig() {
    const cfg = env.config;
    document.querySelectorAll('.preset-tab').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === cfg.presetId));
    });
    document.querySelectorAll('.algo-btn').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.algo === cfg.algo));
    });
    byId('param-alpha').value = String(cfg.alpha);
    byId('val-alpha').textContent = cfg.alpha.toFixed(2);
    byId('param-gamma').value = String(cfg.gamma);
    byId('val-gamma').textContent = cfg.gamma.toFixed(2);
    byId('param-epsilon').value = String(cfg.epsilon);
    byId('val-epsilon').textContent = cfg.epsilon.toFixed(2);
    byId('param-decay').checked = Boolean(cfg.epsilonDecay);
    byId('param-repeatable').checked = Boolean(cfg.repeatableCoin);
    byId('param-seed').value = String(cfg.seed);
  }

  function renderAll() {
    syncControlsFromConfig();
    renderGrid();
    renderBellman();
    renderCompass();
    renderMetricsAndCurve();
  }

  function stopPlayback() {
    if (playTimer !== null) {
      clearInterval(playTimer);
      playTimer = null;
    }
    byId('btn-play').textContent = '开始演示';
  }

  function togglePlayback() {
    if (playTimer !== null) {
      stopPlayback();
      return;
    }
    byId('btn-play').textContent = '暂停演示';
    playTimer = setInterval(() => {
      env.stepOnce();
      renderGrid();
      renderBellman();
      renderCompass();
      renderMetricsAndCurve();
    }, 90);
  }

  // Bind preset tabs
  document.querySelectorAll('.preset-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      stopPlayback();
      env.loadPreset(btn.dataset.preset);
      env.runEpisodes(120);
      byId('exp-result').hidden = true;
      renderAll();
    });
  });

  // Bind map editor tools
  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTool = btn.dataset.tool;
      document.querySelectorAll('.tool-btn[data-tool]').forEach(b => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
    });
  });
  byId('btn-reset-map').addEventListener('click', () => {
    stopPlayback();
    env.loadPreset(env.config.presetId);
    renderAll();
  });

  // Bind algorithm switch
  document.querySelectorAll('.algo-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stopPlayback();
      env.updateConfig({ algo: btn.dataset.algo });
      env.reset();
      env.runEpisodes(120);
      renderAll();
    });
  });

  // Bind sliders and toggles
  byId('param-alpha').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    env.updateConfig({ alpha: val });
    byId('val-alpha').textContent = val.toFixed(2);
  });
  byId('param-gamma').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    env.updateConfig({ gamma: val });
    byId('val-gamma').textContent = val.toFixed(2);
  });
  byId('param-epsilon').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    env.updateConfig({ epsilon: val });
    byId('val-epsilon').textContent = val.toFixed(2);
  });
  byId('param-decay').addEventListener('change', (e) => {
    env.updateConfig({ epsilonDecay: e.target.checked });
  });
  byId('param-repeatable').addEventListener('change', (e) => {
    env.updateConfig({ repeatableCoin: e.target.checked });
  });
  byId('param-seed').addEventListener('change', (e) => {
    stopPlayback();
    env.reset(Number(e.target.value));
    env.runEpisodes(120);
    renderAll();
  });

  // Bind transport controls
  byId('btn-play').addEventListener('click', togglePlayback);
  byId('btn-step').addEventListener('click', () => {
    stopPlayback();
    env.stepOnce();
    renderGrid();
    renderBellman();
    renderCompass();
    renderMetricsAndCurve();
  });
  byId('btn-run50').addEventListener('click', () => {
    stopPlayback();
    env.runEpisodes(50);
    renderAll();
  });
  byId('btn-run200').addEventListener('click', () => {
    stopPlayback();
    env.runEpisodes(200);
    renderAll();
  });
  byId('btn-reset').addEventListener('click', () => {
    stopPlayback();
    env.reset();
    renderAll();
  });

  // Bind 3 one-click comparison experiments
  function showExpResult(text) {
    const box = byId('exp-result');
    box.hidden = false;
    box.innerHTML = text;
  }

  byId('exp-maze').addEventListener('click', () => {
    stopPlayback();
    env.loadPreset('maze');
    env.runEpisodes(250);
    selectedCell = { r: 1, c: 8 };
    renderAll();
    const m = env.summaryMetrics(20);
    showExpResult(`<strong>迷宫收敛实测（250 回合）：</strong>近 20 局到达率 <strong>${Math.round(m.goalRate * 100)}%</strong>，平均回报 <strong>${m.avgReward.toFixed(2)}</strong>，贪心路径仅需 <strong>${m.greedy.steps} 步</strong>。观察热力图可以看到价值从右上角终点一路顺着通路扩散回左下角起点。`);
  });

  byId('exp-cliff-q').addEventListener('click', () => {
    stopPlayback();
    env.loadPreset('cliff');
    env.updateConfig({ algo: 'qlearning' });
    env.reset();
    env.runEpisodes(400);
    selectedCell = { r: 5, c: 4 };
    renderAll();
    const m = env.summaryMetrics(20);
    const avgRow = (m.greedy.cells.reduce((s, d) => s + d.r, 0) / m.greedy.cells.length).toFixed(2);
    showExpResult(`<strong>悬崖行走 · Q-Learning（400 回合）：</strong>贪心路径共 <strong>${m.greedy.steps} 步</strong>，平均行号 <strong>${avgRow}</strong>——它学出贴着第 6 行悬崖边缘走的最短路径；但由于存在 18% 随机探索，近 20 局实际平均回报为 <strong>${m.avgReward.toFixed(2)}</strong>。`);
  });

  byId('exp-cliff-sarsa').addEventListener('click', () => {
    stopPlayback();
    env.loadPreset('cliff');
    env.updateConfig({ algo: 'sarsa' });
    env.reset();
    env.runEpisodes(400);
    selectedCell = { r: 3, c: 4 };
    renderAll();
    const m = env.summaryMetrics(20);
    const avgRow = (m.greedy.cells.reduce((s, d) => s + d.r, 0) / m.greedy.cells.length).toFixed(2);
    showExpResult(`<strong>悬崖行走 · SARSA（400 回合）：</strong>贪心路径共 <strong>${m.greedy.steps} 步</strong>，平均行号 <strong>${avgRow}</strong>——同策略把探索跌落风险计入价值，主动向第 3～4 行绕行，近 20 局平均回报提升至 <strong>${m.avgReward.toFixed(2)}</strong>。`);
  });

  byId('exp-hack-on').addEventListener('click', () => {
    stopPlayback();
    env.loadPreset('hack');
    env.updateConfig({ repeatableCoin: true });
    env.reset();
    env.runEpisodes(250);
    selectedCell = { r: 3, c: 3 };
    renderAll();
    const m = env.summaryMetrics(20);
    showExpResult(`<strong>Reward Hacking 触发（金币可重复拾取，250 回合）：</strong>近 20 局终点到达率 <strong>${Math.round(m.goalRate * 100)}%</strong>，平均回报却高达 <strong>${m.avgReward.toFixed(2)}</strong>——智能体发现反复在金币格横跳比通关更赚钱，贪心策略直接陷入循环。`);
  });

  byId('exp-hack-off').addEventListener('click', () => {
    stopPlayback();
    env.loadPreset('hack');
    env.updateConfig({ repeatableCoin: false });
    env.reset();
    env.runEpisodes(250);
    selectedCell = { r: 3, c: 3 };
    renderAll();
    const m = env.summaryMetrics(20);
    showExpResult(`<strong>漏洞修复（每回合每枚金币限领一次，250 回合）：</strong>近 20 局到达率恢复到 <strong>${Math.round(m.goalRate * 100)}%</strong>，平均回报 <strong>${m.avgReward.toFixed(2)}</strong>，贪心路径顺畅穿过通道抵达终点。`);
  });

  buildGridDOM();
  renderAll();
})();
