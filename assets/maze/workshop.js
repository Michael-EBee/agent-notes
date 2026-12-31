import { buildChallenge, challengeQuery, generations, readChallenge, rounds } from './challenge.js?v=4';
import { createGame, CELL } from './core.js?v=5';
import { campaign } from './levels.js?v=5';
import { drawPlan, planCell } from './map.js?v=5';

const $ = id => document.getElementById(id);
const canvas = $('trial-plan'), settings = readChallenge(location.search);
const classic = window.GridWorldRL.PRESETS.maze.grid;
let trial, preview;

function options(id, values, key, unit, off) {
  for (const n of values) {
    const button = document.createElement('button');
    button.textContent = n ? n + ' ' + unit : off;
    button.value = n;
    button.type = 'button';
    button.onclick = () => {
      settings[key] = n;
      train(true);
    };
    $(id).append(button);
  }
}

function probe(r, c) {
  const { grid, policy, spawn } = trial;
  if (grid[r]?.[c] == null || grid[r][c] === 1) return;
  const target = r * grid[0].length + c;
  const trail = [];
  let report = '已暂停追击演示，可以对比不同代数的回路。';
  if (policy) {
    let at = spawn;
    while (at !== target && !trail.includes(at)) {
      trail.push(at);
      at = policy.next(at, target);
    }
    const result = at === target ? trail.length + ' 步追到' : '追击陷入循环';
    report = result + '　·　点选通道，换个位置试试';
    trail.push(at);
  }
  $('trial-report').textContent = report;
  preview.x = c*CELL; preview.z = r*CELL;
  drawPlan(canvas, preview, Math.PI/2, trail);
}

function train(updateURL = false) {
  trial = buildChallenge(classic, settings);
  const { seed, gen, hunt, policy, grid, steps, baseSteps } = trial;
  for (const [id, value] of [['generations', gen], ['hunt-rounds', hunt]]) {
    for (const button of $(id).children) button.setAttribute('aria-pressed', Number(button.value) === value);
  }
  $('plan-seed').textContent = '№ ' + seed;
  $('route-score').textContent = '最短 ' + baseSteps + ' → ' + steps + ' 步 · ' + trial.loops + ' 个回路';
  const percent = value => (value*100).toFixed(1).replace(/\.0$/, '') + '%';
  $('hunt-score').textContent = policy ? '静止目标追到率 ' + percent(policy.baseline) + ' → ' + percent(policy.accuracy) : '自由探索';
  $('trial-key').hidden = !hunt;
  const query = challengeQuery(settings);
  if (updateURL) history.replaceState(null, '', query + location.hash);
  const previous = preview;
  preview = createGame({ ...campaign(grid)[0], challenge: trial });
  canvas.tabIndex = policy ? 0 : -1;
  canvas.setAttribute('aria-label', policy
    ? '点选通道或用方向键移动模拟玩家，查看守钟人的追击路线'
    : '实验地图，菱形是铜印，箭头是入口');
  if (policy && previous && grid[previous.r][previous.c] !== 1) probe(previous.r, previous.c);
  else probe(preview.r, preview.c);
}

options('generations', generations, 'gen', '代', '原图');
options('hunt-rounds', rounds, 'hunt', '轮', '关闭');
$('new-seed').onclick = () => {
  settings.seed = (settings.seed + 1 + Math.floor(Math.random()*999999)) % 1000000;
  train(true);
};
canvas.onclick = event => {
  if (!trial.policy) return;
  const box = canvas.getBoundingClientRect();
  const { r,c } = planCell((event.clientX-box.left)*canvas.width/box.width, (event.clientY-box.top)*canvas.height/box.height, trial.grid);
  probe(r,c);
};
canvas.onkeydown = event => {
  const direction = { ArrowUp:[-1,0], ArrowRight:[0,1], ArrowDown:[1,0], ArrowLeft:[0,-1] }[event.key];
  if (!trial.policy || !direction) return;
  event.preventDefault();
  probe(preview.r + direction[0], preview.c + direction[1]);
};
$('import-plan').onclick = () => {
  $('rl-bench').dispatchEvent(new CustomEvent('load-plan', { detail: trial }));
};
function openExperiment() {
  if (['#rl-bench','#compare'].includes(location.hash)) $('maze-basics').open = true;
}
window.addEventListener('hashchange', openExperiment);
openExperiment();
train();
$('workshop').hidden = false;
