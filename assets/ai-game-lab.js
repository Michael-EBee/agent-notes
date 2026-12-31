(() => {
  if (typeof GridWorldRL === 'undefined') return;
  const { ROWS, COLS, TILE, ACTIONS } = GridWorldRL;
  const byId = id => document.getElementById(id);

  const bench = byId('rl-bench');
  if (!bench) return;
  bench.hidden = false;

  let env = GridWorldRL.create({ preset: 'maze', seed: 42 });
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
      stopPlayback();
      const error = env.setTile(r, c, map[activeTool]);
      byId('map-note').textContent = error || '地图已更新，训练从零开始。';
      renderAll();
    }
  }

  function renderGrid() {
    byId('exp-result').hidden = true;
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
          el.innerHTML = `<span class="cell-badge">TRAP</span><span class="cell-icon" aria-hidden="true">✕</span><span class="cell-q">${env.config.trapReward}</span>`;
        } else if (tile === TILE.COIN) {
          const picked = !env.config.repeatableCoin && env.liveEpisode.collectedMask.has(idx);
          const arrow = stats.hasLearned ? ACTIONS[stats.bestAction].symbol : '◆';
          el.innerHTML = `<span class="cell-badge">${picked ? '已领' : 'COIN'}</span><span class="cell-arrow">${arrow}</span><span class="cell-q">${stats.hasLearned ? stats.maxQ.toFixed(1) : picked ? '0' : '+1.2'}</span>`;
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
    byId('map-note').textContent = '';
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
  bench.addEventListener('load-plan', ({ detail }) => {
    stopPlayback();
    const grid = detail.grid.map(row => row.map(tile => tile === TILE.TRAP ? TILE.EMPTY : tile));
    env = GridWorldRL.create({ grid, seed: env.config.seed });
    env.updateConfig({ presetId: 'trial' });
    selectedCell = { r: 6, c: 0 };
    env.runEpisodes(120);
    renderAll();
    byId('map-note').textContent = '已载入种子 ' + detail.seed + ' 的第 ' + detail.gen + ' 代迷宫，训练了 120 局。';
  });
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
    stopPlayback();
    env.updateConfig({ repeatableCoin: e.target.checked });
    renderAll();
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
  function experiment(id, preset, settings, title, r, c) {
    byId(id).onclick = () => {
      stopPlayback();
      env.loadPreset(preset);
      env.updateConfig(settings);
      env.runEpisodes(preset === 'cliff' ? 400 : 250);
      selectedCell = { r, c };
      renderAll();
      const m = env.summaryMetrics(20);
      const outcome = { goal: '到达终点', trap: '掉入陷阱', loop: '出现循环', max: '达到步数上限' };
      const box = byId('exp-result');
      box.hidden = false;
      box.textContent = `${title} · ${m.episodes} 局 · 种子 ${env.config.seed}。贪心路径在第 ${m.greedy.steps} 步${outcome[m.greedy.outcome]}。近 20 局到达率 ${Math.round(m.goalRate * 100)}%，平均回报 ${m.avgReward.toFixed(2)}。`;
      if (preset === 'hack') {
        const coins = env.history.slice(-20).reduce((sum, item) => sum + item.coinsCollected, 0);
        box.textContent += `平均每局领币 ${(coins / 20).toFixed(1)} 次。`;
      }
    };
  }
  experiment('exp-maze', 'maze', {}, '经典迷宫', 1, 8);
  experiment('exp-cliff-q', 'cliff', { algo: 'qlearning' }, '悬崖 · Q-Learning', 5, 4);
  experiment('exp-cliff-sarsa', 'cliff', { algo: 'sarsa' }, '悬崖 · SARSA', 3, 4);
  experiment('exp-hack-on', 'hack', { repeatableCoin: true }, '金币可重复领取', 3, 3);
  experiment('exp-hack-off', 'hack', { repeatableCoin: false }, '每枚金币限领一次', 3, 3);

  const boards = [...document.querySelectorAll('.pair-boards canvas')];
  let pair, timer;
  function initPair() {
    pausePair();
    const cfg = byId('pair-map').value === 'current'
      ? { ...env.config, preset: env.config.presetId, grid: env.grid }
      : { preset: 'cliff', seed: env.config.seed };
    pair = ['qlearning', 'sarsa'].map(algo => ({
      model: GridWorldRL.create({ ...cfg, algo }), falls: 0, streak: 0, stable: null
    }));
    const p = pair[0].model.config;
    byId('pair-config').textContent = `种子 ${p.seed}　α ${p.alpha}　γ ${p.gamma}　ε ${p.epsilon}${p.epsilonDecay ? '（衰减）' : '（固定）'}`;
    showPair();
  }

  function drawPair(canvas, model, path, color) {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#102130';
    ctx.fillRect(0, 0, 600, 420);
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui';
    model.grid.forEach((row, r) => row.forEach((tile, c) => {
      const q = model.cellStats(r, c).maxQ;
      ctx.fillStyle = tile === TILE.WALL ? '#526072' : tile === TILE.TRAP ? '#813f4a'
        : `rgba(61, 175, 160, ${Math.min(.76, .08 + Math.max(q,0) * .065)})`;
      ctx.fillRect(c * 60 + 2, r * 60 + 2, 56, 56);
      ctx.fillStyle = tile === TILE.COIN ? '#ffd873' : '#f1faf9';
      ctx.fillText(['', '', 'S', '★', '×', '◆'][tile], c * 60 + 30, r * 60 + 41);
    }));
    if (!model.episodeCount) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const {r,c} of path.cells) ctx.lineTo(c * 60 + 30, r * 60 + 30);
    ctx.stroke();
    const {r,c} = path.cells.at(-1);
    ctx.beginPath();
    ctx.arc(c * 60 + 30, r * 60 + 30, 10, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function showPair() {
    const n = pair[0].model.episodeCount;
    pair.forEach(({model, falls, stable}, i) => {
      const m = model.summaryMetrics(20);
      drawPair(boards[i], model, m.greedy, i ? '#fcce85' : '#80f9ed');
      const state = { goal: '通关', loop: '循环', trap: '掉落', max: '超时' };
      const path = n ? `${m.greedy.steps} 步 · ${state[m.greedy.outcome]}` : '待训练';
      byId(i ? 'sarsa-report' : 'q-report').innerHTML =
        `<strong>${path}</strong>　累计掉落 ${falls} 次<br>最近 ${m.windowCount} 局回报均值 ${n ? m.avgReward.toFixed(2) : '—'}<br>首次稳定 ${stable ? '第 ' + stable + ' 局' : '—'}`;
    });
    byId('pair-status').textContent = `同步进度　${n} / 400 局`;
    if (n === 400) {
      pausePair();
      const diff = pair[1].model.summaryMetrics().avgReward - pair[0].model.summaryMetrics().avgReward;
      byId('pair-status').textContent += Math.abs(diff) < .005 ? '　最近 20 局回报均值持平。'
        : `　最近 20 局，${diff > 0 ? 'SARSA' : 'Q-Learning'} 的回报均值高出 ${Math.abs(diff).toFixed(2)}。`;
    }
  }

  function advancePair(count) {
    const steps = Math.min(count, 400 - pair[0].model.episodeCount);
    for (const entry of pair) {
      for (let i = 0; i < steps; i++) {
        if (entry.model.runEpisode().outcome === 'trap') entry.falls++;
        const path = entry.model.greedyPath();
        const key = path.outcome === 'goal' ? path.cells.map(p => p.r * COLS + p.c).join(',') : '';
        entry.streak = !key ? 0 : key === entry.last ? entry.streak + 1 : 1;
        entry.last = key;
        if (entry.streak === 20 && !entry.stable) entry.stable = entry.model.episodeCount;
      }
    }
    showPair();
  }

  function pausePair() {
    clearInterval(timer);
    timer = null;
    byId('pair-run').textContent = '同步训练';
  }
  byId('pair-map').onchange = byId('pair-reset').onclick = initPair;
  byId('pair-run').onclick = () => {
    if (timer) return pausePair();
    if (pair[0].model.episodeCount === 400) initPair();
    byId('pair-run').textContent = '暂停对照';
    timer = setInterval(() => advancePair(2), 90);
  };
  byId('pair-skip').onclick = () => {
    pausePair();
    advancePair(400);
  };
  initPair();
  buildGridDOM();
  renderAll();
})();
