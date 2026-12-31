import { createGame } from './core.js';
import { campaign } from './levels.js';
import { buildChallenge, challengeQuery, readChallenge } from './challenge.js';
import { createWorld } from './world.js';
import { drawPlan, drawCompass } from './map.js';
import { createSound } from './sound.js';

const $ = id => document.getElementById(id);
const classic = window.GridWorldRL.PRESETS.maze.grid;
const challenge = new URLSearchParams(location.search).has('gen')
  ? buildChallenge(classic, readChallenge(location.search)) : null;
const levels = campaign(challenge?.grid ?? classic);
if (challenge) {
  const { seed, gen, hunt, steps } = challenge;
  levels[0].challenge = challenge;
  $('switch-mode').href = 'maze.html';
  $('switch-mode').textContent = '返回经典三章';
  $('configure').href = $('lab').href = document.querySelector('.back').href =
    'ai-game.html' + challengeQuery(challenge) + '#workshop';
  const layout = gen ? '第 ' + gen + ' 代' : '原图';
  $('premise').replaceChildren('种子 ' + seed + '　·　' + layout + '　·　寻印开门最短 ' + steps + ' 步',
    document.createElement('br'), hunt ? '守钟人训练 ' + hunt + ' 轮。被追上将回到入口，保留铜印。' : '守钟人已关闭。寻回三枚铜印，开启北门。');
}
const sound = createSound(), canvas = $('world');
let index = 0, level = levels[0], game = createGame(level);
const keys = new Set(), touch = matchMedia('(pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { PI, sin, cos } = Math;
const stick = { x: 0, y: 0, id: null };
let world, mode = 'title', audioOn = true, drag, yaw, pitch, seconds, stride, startTime;
let last = 0, time = 0, lastTitle = 0, lastHeading, lastRegion, actionTarget, noticeUntil = 0;
let previousMapMode, openingTime, completedTime = 0, completedDistance = 0;
let lastQuest, stepLength, landing;
let captures = 0;

function notice(message, duration = 3) {
  $('notice').textContent = message;
  noticeUntil = seconds+duration;
}
function clearInput() {
  keys.clear(); drag = null;
  stick.id = null; stick.x = stick.y = 0;
  $('stick').firstElementChild.style.transform = '';
}
function show(next) {
  mode = document.body.dataset.mode = next;
  clearInput();
  if (mode === 'play') {
    sound.setPaused(false);
    canvas.focus({preventScroll:true});
    // The keyboard and drag controls remain available when pointer lock is declined.
    if (!touch.matches && canvas.requestPointerLock && !document.pointerLockElement) {
      try { canvas.requestPointerLock()?.catch(() => {}); } catch { /* embedded page */ }
    }
  } else {
    if (document.pointerLockElement) document.exitPointerLock();
    if (mode !== 'opening') sound.setPaused(true);
    if (mode === 'map') drawPlan($('plan'),game,yaw);
    const focus = { paused:'resume',map:'closeMap',won:'next' }[mode];
    if (focus) $(focus).focus({preventScroll:true});
  }
  last = performance.now();
}
function start(chapter) {
  if (!world) return;
  index = chapter;
  if (!index) completedTime = completedDistance = captures = 0;
  level = levels[index];
  world.load(level);
  game = createGame(level);
  yaw = level.yaw; pitch = level.pitch; seconds = stride = landing = 0;
  stepLength = 1.58;
  lastHeading = lastRegion = lastQuest = actionTarget = undefined;
  $('mapTitle').textContent = level.name + (level.challenge ? ' · ' + challenge.seed : '');
  $('mapKey').textContent = ['◇ 未取铜印','═ 起跳处','◇ 未响的钟'][index];
  $('mapHunter').hidden = $('threat').hidden = !game.hunter;
  $('takeoff').hidden = true;
  sound.setEnabled(audioOn);
  show('play');
  notice([
    game.hunter ? '地图红点是守钟人　·　贴边绕开它' :
      touch.matches ? '滑动环视　·　右上角可查看地图' : '沿回廊前进，在铁栏前左转',
    touch.matches ? '推满摇杆向前，看到提示时点跳跃' : '按住 W 前进，看到起跳提示时按空格',
    '依次鸣钟　·　月落，星隐，日升',
  ][index],6);
  update(0);
}
function toggleMap() {
  if (mode === 'map') show(previousMapMode);
  else if (mode === 'play' || mode === 'paused') {
    previousMapMode = mode;
    show('map');
  }
}
function interact() {
  if (mode !== 'play') return;
  const result = game.interact(time);
  if (result === 'won') {
    sound.unlock();
    const next = levels[index+1];
    const elapsed = next ? seconds : completedTime+seconds;
    const distance = next ? game.distance : completedDistance+game.distance;
    $('chapter').textContent = '第' + '一二三'[index] + '章　·　' + level.name;
    $('ending').textContent = level.ending;
    $('story').textContent = level.story;
    if (game.hunter) captures = game.captures;
    $('results').textContent = (next ? '本章 ' : '三章共 ') + Math.floor(elapsed/60) + ' 分 ' + Math.floor(elapsed%60) + ' 秒　·　' + Math.round(distance) + ' 米'
      + (challenge?.hunt && (game.hunter || !next) ? '　·　被追上 ' + captures + ' 次' : '');
    $('next').textContent = next ? '前往' + next.name : '从第一章再出发';
    $('lab').hidden = !!next;
    openingTime = 0;
    show('opening');
  } else if (result === 'locked') {
    if (level.id === 'abbey') notice('还缺少' + level.items.filter(item => !game.found.has(item.id)).map(item => item.name).join('、') + '铜印');
    else notice(level.id === 'bridge' ? '先越过两座断桥' : '门上刻着　·　月落，星隐，日升');
  } else if (result && level.id === 'belfry') {
    sound.bell(game.strike.id);
    if (result === 'wrong') notice('钟声不合　·　下一口是' + level.items[game.found.size].name);
    else notice(game.ready ? '三钟齐鸣，晨曦门已解锁' : '敲响了' + level.items[game.found.size-1].name);
  } else if (result) {
    sound.collect();
    notice(game.ready ? '三印已齐，前往东北角的北门' : '已获得「' + level.items.find(item => item.id === result).name + '」铜印');
  }
}
$('start').onclick = () => start(0);
$('retry').onclick = () => start(index);
$('next').onclick = () => {
  completedTime += seconds;
  completedDistance += game.distance;
  start((index+1) % levels.length);
};
$('resume').onclick = () => show('play');
$('pauseBtn').onclick = () => show('paused');
$('mapBtn').onclick = $('pauseMap').onclick = $('closeMap').onclick = toggleMap;
$('action').onclick = interact;
$('jump').onpointerdown = e => {
  e.preventDefault();
  if (mode === 'play') game.jump();
};
$('audio').onclick = () => {
  audioOn = !audioOn;
  $('audio').querySelector('use').setAttribute('href',audioOn ? '#volume' : '#mute');
  $('audio').setAttribute('aria-pressed', audioOn);
  $('audio').setAttribute('aria-label',audioOn ? '关闭声音' : '开启声音');
  $('audio').title = $('audio').getAttribute('aria-label') + ' (V)';
  if (mode !== 'title') sound.setEnabled(audioOn);
};
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('full').hidden = true; }
};
document.addEventListener('fullscreenchange',() => {
  const label = document.fullscreenElement ? '退出全屏' : '全屏';
  $('full').title = label+' (F)';
  $('full').setAttribute('aria-label',label);
});
document.addEventListener('keydown',e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode === 'play') {
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.code === 'Space' && !e.repeat) game.jump();
  }
  if (e.repeat) return;
  if (e.code === 'KeyF') $('full').click();
  if (e.code === 'KeyV') $('audio').click();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyE') interact();
  if (e.code === 'Escape') {
    if (mode === 'map') toggleMap();
    else if (mode === 'play') show('paused');
    else if (mode === 'paused') show('play');
  }
});
document.addEventListener('keyup',e => keys.delete(e.code));
function suspend() { if (mode === 'play') show('paused'); }
window.addEventListener('blur',suspend);
document.addEventListener('visibilitychange',() => { if (document.hidden) suspend(); });
document.addEventListener('pointerlockchange',() => {
  document.body.classList.toggle('locked',document.pointerLockElement === canvas);
  if (document.pointerLockElement !== canvas) suspend();
  else if (mode !== 'play') document.exitPointerLock();
});

function look(dx,dy,sensitivity) {
  yaw += dx*sensitivity;
  pitch = Math.max(-1.17,Math.min(1.22,pitch-dy*sensitivity));
}
document.addEventListener('mousemove',e => {
  if (mode === 'play' && document.pointerLockElement === canvas) look(e.movementX,e.movementY,.00225);
});
canvas.onpointerdown = e => {
  if (mode !== 'play') return;
  if (document.pointerLockElement) { if (e.button === 0) interact(); return; }
  canvas.setPointerCapture(e.pointerId);
  drag = { id:e.pointerId, x:e.clientX, y:e.clientY };
};
canvas.onpointermove = e => {
  if (drag?.id !== e.pointerId) return;
  look(e.clientX-drag.x,e.clientY-drag.y,e.pointerType === 'touch' ? .0052 : .0038);
  drag.x = e.clientX; drag.y = e.clientY;
};
canvas.onlostpointercapture = () => { drag = null; };
const joystick = $('stick');
joystick.onpointerdown = e => {
  stick.id = e.pointerId;
  joystick.setPointerCapture(e.pointerId);
  joystick.onpointermove(e);
};
joystick.onpointermove = e => {
  if (stick.id !== e.pointerId) return;
  const box = joystick.getBoundingClientRect(), r = box.width*.31;
  const dx = e.clientX-box.left-box.width/2, dy = e.clientY-box.top-box.height/2;
  const length = Math.max(r,Math.hypot(dx,dy));
  stick.x = dx/length; stick.y = dy/length;
  joystick.firstElementChild.style.transform = 'translate(' + stick.x*r + 'px,' + stick.y*r + 'px)';
};
joystick.onlostpointercapture = () => { stick.id = null; stick.x = stick.y = 0; joystick.firstElementChild.style.transform = ''; };

function region() {
  if (level.id === 'bridge') {
    if (game.bridge) return game.bridge === level.bridges[0] ? '西侧断桥' : '东侧断桥';
    return game.r === 0 ? '钟楼门前' : game.r === 3 ? '云上石廊' : '悬雾断桥';
  }
  if (level.id === 'belfry') return game.c < 3 ? '西翼月堂' : game.c > 5 ? '东翼日堂' : '回声钟楼';
  return game.wet ? '积水回廊' : game.r === 0 && game.c >= 7 ? '北门庭院' :
    game.c <= 2 ? (game.r >= 4 ? '西侧回廊' : '月影礼拜堂') : game.c >= 6 ? '东侧花园' : '日晷中庭';
}
function quest() {
  if (game.ready) return '前往' + (index === 0 ? '东北角的' : '') + level.exit.name;
  if (level.id === 'bridge') return '跃过断桥　' + game.crossed.size + ' / 2';
  return (level.id === 'abbey' ? '寻回铜印' : '月落 · 星隐 · 日升') + '　' + game.found.size + ' / 3';
}
function update(dt) {
  seconds += dt;
  const held = key => Number(keys.has(key));
  look(held('ArrowRight')-held('ArrowLeft'),held('ArrowDown')-held('ArrowUp'),dt*1.89);
  const forward = held('KeyW')-held('KeyS')-stick.y;
  const right = held('KeyD')-held('KeyA')+stick.x;
  const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const speed = running ? 5.9 : 3.55;
  const travel = dt*speed/Math.max(1,Math.hypot(right,forward));
  const crossed = game.crossed.size;
  const moved = game.move((forward*sin(yaw)+right*cos(yaw))*travel,(right*sin(yaw)-forward*cos(yaw))*travel,dt);
  if (game.hunter) {
    const {x,z,delay} = game.hunter;
    const distance = Math.round(Math.hypot(x-game.x,z-game.z));
    const warning = delay ? '守钟人将在 ' + Math.ceil(delay) + ' 秒后出发' : '守钟人　·　' + distance + ' 米';
    if ($('threat').textContent !== warning) $('threat').textContent = warning;
    $('threat').classList.toggle('near', !delay && distance < 10);
  }
  if (game.caught) {
    clearInput();
    yaw = level.yaw; pitch = level.pitch; stride = landing = 0;
    notice('被追上了！已回到入口，铜印保留', 4);
  } else if (game.respawned) {
    clearInput();
    pitch = -.24;
    notice('已回到断桥前　·　保持前进，等提示再跳',4);
  } else if (game.crossed.size > crossed) {
    notice(game.ready ? '沿木桥直行，前往钟楼门' : '穿过东侧石廊，再向北走',4);
  }
  if (game.landed) {
    sound.land(game.surface,running);
    landing = .21;
    stride = 0;
  } else if (game.grounded && moved) {
    stride += moved / stepLength;
    if (stride >= 1) {
      stride %= 1;
      stepLength = (game.wet ? 1.12 : running ? 1.91 : 1.6) * (.96 + Math.random()*.08);
      sound.step(game.surface,running);
    }
  }
  landing = Math.max(0,landing-dt);
  const bridge = game.bridge;
  const edge = bridge && Math.abs(game.z-bridge.z)-bridge.gap/2;
  const prompt = bridge && game.grounded && (game.z-bridge.z)*cos(yaw) > 0 && edge < speed*.8-bridge.gap-.08;
  $('takeoff').hidden = !prompt;
  if (prompt) {
    $('takeoff').textContent = touch.matches ? '现在跳跃' : '空格 · 起跳';
    $('notice').textContent = '';
  }
  if (seconds > noticeUntil && $('notice').textContent) $('notice').textContent = '';
  const area = region(), goal = quest();
  if (area !== lastRegion) $('region').textContent = lastRegion = area;
  if (goal !== lastQuest) $('quest').textContent = lastQuest = goal;
  const near = game.nearby();
  if (near !== actionTarget) {
    actionTarget = near;
    $('action').hidden = !near;
    if (near) $('action').querySelector('span').textContent = near === level.exit ?
      (game.ready ? '开启' : '检查') + near.name : level.id === 'belfry' ? '敲响' + near.name : '拾取' + near.name + '铜印';
  }
  if (yaw !== lastHeading) { drawCompass($('compass'),yaw); lastHeading = yaw; }
  const bob = reduced || !game.grounded ? 0 : (moved ? .026*sin(stride*PI*2) : 0) - .078*sin(PI*landing/.21);
  world.draw(game,yaw,pitch,time,bob);
}
function revealGate(dt) {
  openingTime += dt;
  const turn = reduced ? 1 : Math.min(1,openingTime/.7);
  const slide = turn*turn*(3-2*turn);
  const opening = Math.max(0,Math.min(1,(openingTime-.45)/1.45));
  const shot = { x:game.x+(level.exit.x-game.x)*slide, z:game.z+(.68-game.z)*slide, found:game.found };
  const angle = Math.atan2(sin(yaw),cos(yaw));
  world.draw(shot,angle*(1-slide),pitch+(.1-pitch)*slide,time+openingTime,0,opening*opening*(3-2*opening));
  if (mode === 'opening' && openingTime >= 2.42) show('won');
}

function render(now) {
  if (!world) return;
  const dt = Math.min(.1,Math.max(0,(now-last)/1000));
  last = now;
  if (mode === 'play') { time += dt; update(dt); }
  else if (mode === 'opening') revealGate(dt);
  else if (mode === 'title' && (!lastTitle || (!reduced && now-lastTitle > 59))) {
    const t = reduced ? 0 : (now-startTime)/1000;
    const narrow = innerWidth < innerHeight;
    world.draw({ x:-1.4,z:36.6,found:game.found },(narrow ? 1.5 : 1.22)+.018*sin(t*.28),narrow ? .22 : .105,t,0);
    lastTitle = now;
  }
  requestAnimationFrame(render);
}
function failed() {
  $('failure').hidden = false; $('start').hidden = true;
  if (mode !== 'title') show('title');
  world = null;
}
canvas.addEventListener('webglcontextlost',failed);
window.addEventListener('resize',() => {
  if (!world) return;
  world.resize(); lastTitle = 0;
  if (game.won) revealGate(0);
  else if (mode !== 'title') world.draw(game,yaw,pitch,time,0);
});
try {
  world = await createWorld(canvas,level);
  startTime = performance.now();
  render(startTime);
  $('start').textContent = challenge ? '进入训练迷宫' : '进入修道院';
  $('start').disabled = false;
} catch (error) { failed(); console.error(error); }
