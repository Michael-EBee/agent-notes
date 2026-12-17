(() => {
  const $ = id => document.getElementById(id);
  const { Training, course, width, spawn, drive, fitness, clamp } = Race;
  const mint = '#70efd1', blue = '#8dbafa', gold = '#ffbe72', violet = '#bc9afa';
  const board = $('track');
  const keys = new Set();
  let sim = new Training(48), running = false, target = 0, duel, editing = false;
  let visible = false, last = 0, ticks = 0;
  const info = text => { $('race-info').textContent = text; };
  const best = cars => cars.reduce((a, b) => fitness(a) >= fitness(b) ? a : b);
  const progress = c => Math.min(c.crashed ? 99 : 100, Math.floor((c.x - 40) / 7.2)) + '%';

  function context(id) {
    const ctx = $(id).getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width / 2, ctx.canvas.height / 2);
    return ctx;
  }
  function line(ctx, points, color, width = 1) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Cache the road until the next edit.
  const road = document.createElement('canvas');
  road.width = board.width;
  road.height = board.height;
  function paintRoad() {
    const ctx = road.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = '#081720';
    ctx.fillRect(0, 0, 800, 400);
    ctx.fillStyle = '#294251';
    for (let x = 0; x < 800; x += 20)
      for (let y = 0; y < 400; y += 20) ctx.fillRect(x, y, 1.6, 1.6);
    const path = offset => sim.track.map((y, x) => [x, y + offset * width[x]]);
    ctx.beginPath();
    for (const [x,y] of [...path(-1), ...path(1).reverse()]) ctx.lineTo(x,y);
    ctx.fillStyle = '#24384b';
    ctx.fill();
    for (const side of [-1, 1]) {
      line(ctx, path(side), '#65999f', 5);
      ctx.setLineDash([12, 16]);
      line(ctx, path(side), '#bce1df', 4);
      ctx.setLineDash([]);
    }
    ctx.setLineDash([16, 12]);
    line(ctx, path(0), '#597182', 2);
    ctx.setLineDash([]);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = '#e0edf7';
      ctx.fillRect(755 + i % 2 * 6, sim.track[760] - 48 + i * 8, 6, 8);
    }
    ctx.font = 'bold 14px monospace';
    if (sim.track === course) {
      ctx.fillStyle = '#a4bbcb';
      ctx.fillText('01 / S', 142, 40);
      ctx.fillText('02 / Z', 374, 80);
      ctx.fillText('03 / V', 610, 23);
      ctx.fillStyle = '#e0edf7';
    }
    ctx.fillText('START', 16, sim.track[40] - 68);
    ctx.fillText('FINISH', 732, sim.track[760] - 68);
  }

  function vehicle(ctx, car, color) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-11, -6, 22, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#0c2234';
    ctx.fillRect(-4, -5, 8, 10);
    ctx.fillStyle = '#fff';
    for (const y of [-5, 3]) ctx.fillRect(8, y, 2, 2);
    ctx.restore();
  }

  function telemetry(car) {
    const ctx = context('brain');
    const layers = [car.inputs, car.hidden, car.outputs];
    const point = (l, i) => [49 + l * 100, l === 2 ? 46 + 46 * i : 14 + i * 22];
    let k = 0;
    layers.slice(1).forEach((layer, l) => layer.forEach((_, i) => {
      k++;
      layers[l].forEach((v, j) => {
        const signal = v * car.genes[k++];
        line(ctx, [point(l, j), point(l + 1, i)], signal > 0 ? '#70efd177' : '#bc9afa77', .4 + Math.abs(signal));
      });
    }));
    ctx.font = '13px system-ui';
    layers.forEach((layer, l) => layer.forEach((v, i) => {
      const [x,y] = point(l, i);
      ctx.fillStyle = '#d2e3ee';
      if (l === 0) ctx.fillText(['左','左前','前','右前','右','速度'][i], 3, y + 4);
      if (l === 2) ctx.fillText(i ? '油门' : '转向', 264, y + 4);
      ctx.beginPath();
      ctx.arc(x, y, 3 + 6 * Math.abs(v), 0, Math.PI * 2);
      ctx.fillStyle = v >= 0 ? mint : violet;
      ctx.fill();
    }));
    const [turn, gas] = car.outputs;
    $('decision').textContent = (turn < 0 ? '左转 ' : '右转 ') + Math.abs(turn).toFixed(2) + '　油门 ' + Math.round((gas + 1) * 50) + '%';
    const hist = sim.history.slice(-60);
    const chart = context('trend');
    line(chart, [[0,45],[300,45]], '#8499a9');
    if (hist.length) [mint, blue].forEach((color, j) => {
      const pts = hist.map((h, i) => [2 + i * 296 / Math.max(1, hist.length - 1), 88 - h[j] * 43]);
      line(chart, pts, color, 2);
      chart.fillStyle = color;
      const [x,y] = pts.at(-1);
      chart.fillRect(x-2,y-2,4,4);
    });
    $('score').textContent = hist.length ? '上代 ' + hist.at(-1).map(v => v.toFixed(2)).join(' / ') + '　横线 = 完赛' : '跑完首代后显示成绩';
    const bars = context('weights');
    const bins = Array(24).fill(0);
    for (const v of car.genes) bins[Math.min(23, Math.floor((v + 3) * 4))]++;
    bins.forEach((n,i) => {
      bars.fillStyle = i < 12 ? violet : mint;
      bars.fillRect(i * 12.5, 44, 10, -42 * n / Math.max(...bins));
    });
  }

  function render() {
    const ctx = context('track');
    ctx.drawImage(road, 0, 0, 800, 400);
    if (sim.record && !duel) {
      line(ctx, sim.record.trail, '#ffcc80ce', 3);
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.arc(sim.record.x, sim.record.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    const live = sim.cars.filter(c => c.active);
    const leader = duel ? duel.ai : best(live);
    if (!duel) for (const c of sim.cars) {
      if (c.active) vehicle(ctx, c, '#87bfff66');
      else {
        ctx.fillStyle = c.crashed ? '#fa9079aa' : mint;
        ctx.fillRect(c.x-2, c.y-2, 4, 4);
      }
    }
    for (const ray of leader.rays) {
      line(ctx, [[leader.x, leader.y], ray], '#70efd1ba', 1.7);
      ctx.fillStyle = mint;
      ctx.fillRect(ray[0]-2,ray[1]-2,4,4);
    }
    vehicle(ctx, leader, mint);
    if (duel) {
      vehicle(ctx, duel.player, gold);
      $('race-stats').textContent = '玩家 ' + progress(duel.player) + '　AI ' + progress(leader) + '　' + (duel.player.time / 60).toFixed(2) + ' s';
    } else {
      $('race-stats').textContent = '第 ' + (sim.history.length + 1) + ' 代　存活 ' + live.length + '/' + sim.cars.length + '　本代 ' + progress(best(sim.cars))
        + (sim.record ? '　纪录 ' + progress(sim.record) : '');
    }
    telemetry(leader);
  }

  function mode(run, message, draw = false) {
    running = run;
    ticks = 0;
    target = 0;
    duel = null;
    editing = draw;
    keys.clear();
    $('steer').hidden = true;
    board.classList.toggle('editing', draw);
    $('edit-road').textContent = draw ? '完成绘制' : '手绘赛道';
    $('duel').textContent = '挑战冠军';
    $('run').textContent = run ? '暂停训练' : '开始训练';
    info(message);
    render();
  }
  $('run').onclick = () => mode(!running, running ? '训练已暂停。' : '保留精英，按当前变异率生成下一代。');
  $('skip').onclick = () => {
    mode(true, '快进中，可随时暂停。');
    target = sim.history.length + 10;
  };
  $('fleet').onchange = $('restart').onclick = () => {
    sim = new Training(+$('fleet').value, sim.track);
    mode(false, '已重置车队，保留当前赛道和参数。');
  };
  for (const id of ['mutation', 'elite']) {
    $(id).oninput = () => { $(id + '-val').value = $(id).value + '%'; };
    $(id).oninput();
  }

  function changeTrack(track) {
    sim.track = track;
    sim.history = [];
    sim.record = null;
    sim.cars = sim.cars.map(c => spawn(c.genes, track));
    paintRoad();
  }
  $('restore-road').onclick = () => {
    changeTrack(course);
    mode(false, '已恢复原赛道，保留当前车队。');
  };
  $('edit-road').onclick = () => mode(false, editing ? '保留车队，开始训练可测试新路线。' :
    '按住并拖动路面调整弯道。改道会清空成绩，保留车队。', !editing);
  function bend(e) {
    if (!editing || !board.hasPointerCapture(e.pointerId)) return;
    const box = board.getBoundingClientRect();
    const x = clamp(Math.round(800 * (e.clientX - box.left) / box.width), 140, 660);
    const y = clamp(400 * (e.clientY - box.top) / box.height, 70, 330);
    const delta = y - sim.track[x];
    changeTrack(sim.track.map((v,i) => {
      const distance = Math.min(1, Math.abs(i-x)/100);
      return clamp(v + delta * (1 + Math.cos(Math.PI * distance)) / 2, 70, 330);
    }));
    render();
  }
  board.onpointerdown = e => {
    if (!editing) return;
    board.setPointerCapture(e.pointerId);
    bend(e);
  };
  board.onpointermove = bend;

  $('duel').onclick = () => {
    if (duel) return mode(false, '已返回训练，原车队进度保留。');
    mode(false, '橙色是你。按方向键或下方按钮发车，左右转向，上下加减速，松开回正。');
    const champion = sim.record || best(sim.cars);
    duel = { player: spawn(null, sim.track), ai: spawn(champion.genes, sim.track), started: false };
    $('duel').textContent = '退出竞速';
    $('steer').hidden = false;
    if (!sim.history.length) info('尚未跑完首代，先与当前最佳车对战。橙色是你，按方向键或下方按钮发车。');
    render();
  };
  function press(key) {
    if (!duel || duel.done) return;
    keys.add(key);
    duel.started = true;
  }
  window.addEventListener('keydown', e => {
    if (!duel || duel.done || !visible || !e.key.startsWith('Arrow') || e.target.matches('input,select')) return;
    e.preventDefault();
    press(e.key);
  });
  window.addEventListener('keyup', e => keys.delete(e.key));
  window.addEventListener('blur', () => keys.clear());
  for (const button of $('steer').children) {
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId);
      press(button.dataset.key);
    };
    button.onlostpointercapture = () => keys.delete(button.dataset.key);
  }
  function compete() {
    const { player, ai } = duel;
    const axis = (a,b) => Number(keys.has(a)) - Number(keys.has(b));
    drive(player, sim.track, [axis('ArrowRight','ArrowLeft'), axis('ArrowUp','ArrowDown')]);
    drive(ai, sim.track);
    if (!player.active && !ai.active) {
      duel.done = true;
      const result = c => c.crashed ? '撞墙' : c.x >= 760 ? (c.time/60).toFixed(2) + ' 秒完赛' : '超时';
      const diff = fitness(player) - fitness(ai);
      info((diff > 0 ? '你赢了！' : diff < 0 ? 'AI 获胜。' : '平局。') + '你' + result(player) + '，AI ' + result(ai) + '。未完赛时比较进度。');
    }
  }

  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    if (visible && (running || (duel?.started && !duel.done))) {
      ticks += dt * .06 * (duel ? 1 : +$('pace').value);
      const budget = performance.now() + 10;
      while (target || ticks >= 1) {
        if (target && performance.now() >= budget) break;
        ticks = target ? 0 : ticks - 1;
        if (duel) {
          compete();
          if (duel.done) break;
        } else {
          sim.tick($('mutation').value / 100, $('elite').value / 100);
          if (target && sim.history.length === target) {
            mode(false, '已完成 10 代训练。点击「挑战冠军」与历史最佳车竞速。');
            break;
          }
        }
      }
      render();
    }
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }).observe(board);
  paintRoad();
  mode(false, '种子 2026 · 点击「开始训练」，或直接快进 10 代。');
  requestAnimationFrame(frame);
})();
