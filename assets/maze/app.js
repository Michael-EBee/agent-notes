import { createGame, LAMP_RANGE, HITS_REQUIRED } from './core.js?v=5';
import { SPRINT_SPEED } from './pursuit.js?v=5';
import { campaign } from './levels.js?v=5';
import { createWorld } from './world.js?v=5';
import { drawPlan, drawCompass } from './map.js?v=5';
import { createSound } from './sound.js?v=4';
import { EPILOGUE_SECONDS } from './finale.js?v=5';

const $ = id => document.getElementById(id);
const levels = campaign();
const completionKey = 'ebee.abbey.completed';
const story = [
  ['铜印上的笔迹', '三枚铜印嵌入北门，拼出了父亲的字迹。「七年前，我把雾锁进了自己的影子。过桥时，别让它听见你的脚步。」'],
  ['风中的残页', '桥头的旧旗里缝着半页钟谱。月落，星隐，日升。你认得这三个记号，小时候父亲用它们教你报时。'],
  ['最后的嘱托', '三声钟响，父亲的声音从铜壁里传来。「守钟人是我的影子。轻些走，别惊动它。用破晓灯照它三次，我就自由了。」'],
  ['山谷的第一个清晨', '你带着破晓灯走出晨曦门。远处，村庄的窗户一扇接一扇亮了起来。'],
];
const hints = [
  '拾齐三枚铜印。守钟人会换位巡查，追累后会减速，趁机绕过墙角甩开它。',
  '在石地上轻步避开追踪。往西找断桥，到桥头再冲刺起跳。',
  '按月、星、日鸣钟。钟声会引来守钟人，借近道脱身。',
  '轻步穿过石廊，去东北角取破晓灯。守钟人会穿墙截到前方，看到红圈就转向。',
];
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
let captures = 0, lastThreat, filmTime = 0;
let firstChapter = 0, unlocked = false, chapterOrigin;

function unlockChapters() {
  unlocked = true;
  const objectives = ['寻回铜印','跳过断桥','依谱鸣钟','举灯破雾'];
  levels.forEach((chapter,i) => {
    const button = document.createElement('button');
    button.innerHTML = '<span>第' + '一二三四'[i] + '章</span><strong>' + chapter.name +
      '</strong><small>' + objectives[i] + '</small>';
    button.onclick = () => {
      if (mode === 'chapters' && unlocked) start(i,true);
    };
    $('chapterList').append(button);
  });
  for (const id of ['selectTitle','selectPaused','selectWon']) {
    const button = $(id);
    button.hidden = false;
    button.onclick = () => {
      chapterOrigin = mode;
      $('chapterHint').textContent = mode === 'paused' ? '选关会放弃本章当前进度。' : '从所选章节的入口重新出发。';
      show('chapters');
      $('chapterList').children[index].focus({preventScroll:true});
    };
  }
}
function closeChapters() {
  show(chapterOrigin);
  $({ title:'selectTitle', paused:'selectPaused', won:'selectWon' }[chapterOrigin]).focus();
}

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
    sound.setPaused(mode !== 'opening' && mode !== 'film');
    if (mode === 'map') drawPlan($('plan'),game,yaw);
    const focus = { paused:'resume',map:'closeMap',won:'next',film:'skipFilm' }[mode];
    if (focus) $(focus).focus({preventScroll:true});
  }
  last = performance.now();
}
function start(chapter, newRun = false) {
  if (!world) return;
  index = chapter;
  if (!index || newRun) {
    firstChapter = index;
    completedTime = completedDistance = captures = 0;
  }
  level = levels[index];
  world.load(level);
  game = createGame(level);
  yaw = level.yaw; pitch = level.pitch; seconds = stride = landing = 0;
  stepLength = 1.58;
  lastHeading = lastRegion = lastQuest = actionTarget = lastThreat = undefined;
  $('mapTitle').textContent = level.name;
  $('mapKey').textContent = ['◇ 铜印','═ 断桥','◇ 钟　闸门随钟声开启','◇ 破晓灯'][index];
  $('mapHint').textContent = (index === 1 || index === 3 ? (touch.matches ? '轻推摇杆，' : '按住 C，') : '') + hints[index];
  $('mapHunter').hidden = $('threat').hidden = !game.hunter;
  $('takeoff').hidden = true;
  sound.setEnabled(audioOn);
  show('play');
  notice($('mapHint').textContent,6);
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
    const complete = !next && firstChapter === 0;
    const elapsed = complete ? completedTime+seconds : seconds;
    const distance = complete ? completedDistance+game.distance : game.distance;
    $('chapter').textContent = '第' + '一二三四'[index] + '章　·　' + level.name;
    $('ending').textContent = story[index][0];
    $('story').textContent = story[index][1];
    $('results').textContent = (complete ? '四章共 ' : '本章 ') + Math.floor(elapsed/60) + ' 分 ' + Math.floor(elapsed%60) + ' 秒　·　' + Math.round(distance) + ' 米'
      + '　·　被追上 ' + ((complete ? captures : 0)+game.captures) + ' 次';
    if (complete && !unlocked) {
      unlockChapters();
      try {
        localStorage.setItem(completionKey,'1');
        $('selectWon').textContent = '选择章节 · 已解锁';
      } catch {
        $('selectWon').textContent = '选择章节 · 仅本次有效';
      }
    } else $('selectWon').textContent = '选择章节';
    $('replay').hidden = !!next;
    $('next').textContent = next ? '前往' + next.name : '从第一章再出发';
    $('lab').hidden = !!next;
    openingTime = 0;
    show('opening');
  } else if (result === 'locked') {
    if (level.id === 'abbey') notice('还缺少' + level.items.filter(item => !game.found.has(item.id)).map(item => item.name).join('、') + '铜印');
    else if (level.id === 'sanctum') notice(game.found.has('relic') ? '还要用破晓灯击退守钟人 ' + (HITS_REQUIRED-game.hits) + ' 次。' : '门上的凹槽里少了一盏灯。');
    else notice(level.id === 'bridge' ? '先越过两座断桥' : '门上刻着　·　月落，星隐，日升');
  } else if (result === 'relic') {
    sound.bell('sun');
    $('mapHint').textContent = '灯声引来了守钟人。相距 ' + LAMP_RANGE + ' 米内、无遮挡时举灯，击退三次。';
    notice($('mapHint').textContent,6);
  } else if (result === 'repelled') {
    sound.bell(game.hits === 1 ? 'moon' : 'star');
    $('mapHint').textContent = '击退 ' + game.hits + ' / ' + HITS_REQUIRED + '。守钟人会循灯光折返，在 ' + LAMP_RANGE + ' 米内再次举灯。';
    notice(game.hits === 1 ? '第一颗灯石亮了。守钟人会循着灯光回来。' : '第二颗灯石亮了。再举灯一次就能解开诅咒。',4);
  } else if (result === 'banished') {
    yaw = Math.atan2(game.hunter.x-game.x,game.z-game.hunter.z);
    pitch = .03;
    sound.banish();
    $('mapHunter').hidden = $('threat').hidden = true;
    $('mapHint').textContent = '诅咒已解。沿西侧回廊，穿过晨曦门。';
    notice('黑雾散尽。带上破晓灯，去西北角的晨曦门。',5);
  } else if (result && level.id === 'belfry') {
    sound.bell(game.strike.id);
    if (result === 'wrong') notice('钟声不合　·　下一口是' + level.items[game.found.size].name);
    else notice({ moon:'月闸落下，南廊相通。去东翼寻找星钟。', star:'星闸落下，北廊相通。去敲响日钟。', sun:'圣堂门已开。钟声里传来父亲的呼唤。' }[result],5);
  } else if (result) {
    sound.collect();
    const seal = level.items.find(item => item.id === result);
    notice(game.ready ? '三印已齐，前往东北角的北门' : '拾得' + seal.name + '铜印。背面刻着「' + {moon:'月落',star:'星隐',sun:'日升'}[result] + '」。');
  }
}
$('start').onclick = () => start(0);
$('closeChapters').onclick = closeChapters;
$('retry').onclick = () => start(index);
$('next').onclick = () => {
  if (mode !== 'won' || !game.won) return;
  captures += game.captures;
  completedTime += seconds;
  completedDistance += game.distance;
  start((index+1) % levels.length);
};
$('skipFilm').onclick = () => show('won');
$('replay').onclick = startFilm;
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
    if (mode === 'chapters') closeChapters();
    else if (mode === 'film') show('won');
    else if (mode === 'map') toggleMap();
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
  if (game.r === 0 && game.c === level.exit.c) return level.exit.name + '前';
  if (game.wet) return '积水回廊';
  if (game.bridge) return game.bridge === level.bridges[0] ? '西侧断桥' : '东侧断桥';
  const wing = Math.floor(game.c*3/level.grid[0].length);
  return [
    ['月影礼拜堂','日晷中庭','落星花园'],
    ['西侧石垒','云上石廊','东侧栈道'],
    ['西翼月堂','日冕长廊','东翼星堂'],
    ['归途回廊','无影中庭','燃灯祭坛'],
  ][index][wing];
}
function quest() {
  if (game.ready) return '前往' + level.exit.name;
  if (level.id === 'bridge') return '跃过断桥　' + game.crossed.size + ' / 2';
  if (level.id === 'belfry') return '敲响' + level.items[game.found.size].name + '　' + game.found.size + ' / 3';
  if (level.id === 'sanctum') return game.found.has('relic') ? '举灯击退　' + game.hits + ' / ' + HITS_REQUIRED : '轻步寻找破晓灯';
  return '寻回铜印　' + game.found.size + ' / 3';
}
function threat() {
  const h = game.hunter;
  if (!h || game.banishedAt !== null) return;
  const target = h.intercept ?? h;
  const distance = Math.round(Math.hypot(target.x-game.x,target.z-game.z));
  const labels = {
    search:'巡查中', chase:'已锁定你', investigate:'正在搜寻', listen:h.memory === Infinity ? (index === 2 ? '正赶往钟声处' : '听见了灯鸣') : '听见了脚步',
    warn:'即将穿墙 · 红圈距你', phase:'正在穿墙 · 红圈距你',
  };
  const state = h.delay ? 'delay' : h.reappear ? 'reappear' : h.recovery ? 'recovery' : h.mode;
  const text = h.delay ? '守钟人将在 ' + Math.ceil(h.delay) + ' 秒后出发' :
    state === 'shadow' ? (h.repelled ? '守钟人被击退，遁入黑暗' : '守钟人遁入黑暗') :
    state === 'reappear' ? '守钟人正在现身　·　' + distance + ' 米' :
    h.intercept ? labels[state] + ' ' + distance + ' 米' :
    (h.recovery ? '短暂停滞' : h.pursuitTime > 4 && h.visible ? '仍在追击 · 体力下降' : labels[state]) + '　·　' + distance + ' 米';
  if (state !== lastThreat) {
    if (state === 'chase' || state === 'warn') sound.alert(state === 'warn');
    $('threat').dataset.state = lastThreat = state;
  }
  if ($('threat').textContent !== text) $('threat').textContent = text;
  $('threat').classList.toggle('near', !h.delay && state !== 'shadow' && (distance < 10 || h.visible || state === 'warn' || state === 'phase'));
}
function update(dt) {
  seconds += dt;
  const held = key => Number(keys.has(key));
  look(held('ArrowRight')-held('ArrowLeft'),held('ArrowDown')-held('ArrowUp'),dt*1.89);
  const forward = held('KeyW')-held('KeyS')-stick.y;
  const right = held('KeyD')-held('KeyA')+stick.x;
  const push = Math.hypot(stick.x,stick.y);
  game.yaw = yaw;
  game.sneaking = keys.has('KeyC') || (push > 0 && push <= .6);
  const running = !game.sneaking && (keys.has('ShiftLeft') || keys.has('ShiftRight') || push > .9);
  const speed = running ? SPRINT_SPEED : keys.has('KeyC') ? 2.35 : 3.55;
  const travel = dt*speed/Math.max(1,Math.hypot(right,forward));
  const crossed = game.crossed.size;
  const moved = game.move((forward*sin(yaw)+right*cos(yaw))*travel,(right*sin(yaw)-forward*cos(yaw))*travel,dt);
  const quiet = game.sneaking && game.surface === 'stone';
  const pace = !game.sneaking ? '' : quiet ? '轻步 · 无声' : '轻步 · 仍有声响';
  if ($('pace').textContent !== pace) $('pace').textContent = pace;
  threat();
  if (game.caught) {
    clearInput();
    yaw = level.yaw; pitch = level.pitch; stride = landing = 0;
    notice('被追上了。已回到入口，本章进度保留。', 4);
  } else if (game.respawned) {
    clearInput();
    pitch = -.24;
    notice('已回到断桥前　·　保持前进，等提示再跳',4);
  } else if (game.crossed.size > crossed) {
    notice(game.ready ? '越过双桥。向西折返，前往钟楼门。' : '旗上绣着「月落」。穿过石廊，去东侧断桥。',4);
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
      if (!quiet) sound.step(game.surface,running);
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
      (game.ready ? '开启' : '检查') + near.name : near.id === 'cast' ? near.name :
      level.id === 'belfry' ? '敲响' + near.name : '拾取' + near.name + (level.id === 'abbey' ? '铜印' : '');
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
  const shot = { x:game.x+(level.exit.x-game.x)*slide, z:game.z+(.68-game.z)*slide, found:game.found, distance:game.distance };
  const angle = Math.atan2(sin(yaw),cos(yaw));
  world.draw(shot,angle*(1-slide),pitch+(.1-pitch)*slide,time+openingTime,0,opening*opening*(3-2*opening));
  if (mode === 'opening' && openingTime >= 2.42) {
    if (index === levels.length-1) startFilm();
    else show('won');
  }
}
function startFilm() {
  filmTime = 0;
  show('film');
  sound.bell('sun');
  playFilm(0);
}
function playFilm(dt) {
  filmTime = Math.min(EPILOGUE_SECONDS, filmTime+dt);
  world.film(filmTime);
  const caption = filmTime < 5 ? '最后一声钟响，影子松开了钟绳。' :
    filmTime < 11 ? '七年来，山谷的雾第一次散开。' : '「天亮了。回家吧。」';
  if ($('caption').textContent !== caption) $('caption').textContent = caption;
  if (filmTime >= EPILOGUE_SECONDS) show('won');
}

function render(now) {
  if (!world) return;
  const dt = Math.min(.1,Math.max(0,(now-last)/1000));
  last = now;
  if (mode === 'play') { time += dt; update(dt); }
  else if (mode === 'opening') revealGate(dt);
  else if (mode === 'film') playFilm(dt);
  else if (mode === 'title' && (!lastTitle || (!reduced && now-lastTitle > 59))) {
    const t = reduced ? 0 : (now-startTime)/1000;
    const narrow = innerWidth < innerHeight;
    const angle = level.yaw - (narrow ? .06 : .24);
    world.draw({ x:game.x-1.05,z:game.z+.72,found:game.found },angle+.018*sin(t*.28),narrow ? .22 : .105,t,0);
    lastTitle = now;
  }
  requestAnimationFrame(render);
}
function failed() {
  $('failure').hidden = false; $('start').hidden = $('selectTitle').hidden = true;
  if (mode !== 'title') show('title');
  world = null;
}
canvas.addEventListener('webglcontextlost',failed);
window.addEventListener('resize',() => {
  if (!world) return;
  world.resize(); lastTitle = 0;
  const background = mode === 'chapters' ? chapterOrigin : mode;
  if (background === 'film' || (background === 'won' && index === levels.length-1)) world.film(filmTime);
  else if (game.won) revealGate(0);
  else if (background !== 'title') world.draw(game,yaw,pitch,time,0);
});
try {
  world = await createWorld(canvas,level);
  startTime = performance.now();
  render(startTime);
  $('start').textContent = '进入修道院';
  $('start').disabled = false;
  try {
    if (localStorage.getItem(completionKey) === '1') unlockChapters();
  } catch { /* Storage may be blocked. Completing the game still unlocks this tab. */ }
} catch (error) { failed(); console.error(error); }
