export const CELL = 6;
export const SPRINT_SPEED = 5.9;
const cell = value => Math.floor(value / CELL + .5);
const open = (grid,r,c) => grid[r]?.[c] != null && grid[r][c] !== 1;

// Walk each crossed tile boundary exactly. A ray through two touching corners
// must clear both sides, so neither the warden nor the relic can see through it.
export function hasSight(grid,x,z,targetX,targetZ) {
  let c = cell(x), r = cell(z);
  const endC = cell(targetX), endR = cell(targetZ);
  if (!open(grid,r,c) || !open(grid,endR,endC)) return false;
  const dx = targetX-x, dz = targetZ-z, sx = Math.sign(dx), sz = Math.sign(dz);
  let tx = dx ? ((c+sx*.5)*CELL-x)/dx : Infinity;
  let tz = dz ? ((r+sz*.5)*CELL-z)/dz : Infinity;
  while (c !== endC || r !== endR) {
    const crossX = c !== endC && (r === endR || tx <= tz+1e-10);
    const crossZ = r !== endR && (c === endC || tz <= tx+1e-10);
    if (crossX && !open(grid,r,c+sx)) return false;
    if (crossZ && !open(grid,r+sz,c)) return false;
    if (crossX) { c += sx; tx += CELL/Math.abs(dx); }
    if (crossZ) { r += sz; tz += CELL/Math.abs(dz); }
    if (!open(grid,r,c)) return false;
  }
  return true;
}

function passages(grid) {
  const w = grid[0].length;
  return grid.flat().map((tile,i) => {
    if (tile === 1) return [];
    const r = Math.floor(i/w), c = i%w;
    return [[r-1,c],[r,c+1],[r+1,c],[r,c-1]].filter(([y,x]) => open(grid,y,x))
      .map(([y,x]) => y*w+x);
  });
}

function distances(paths, goal) {
  const d = new Int16Array(paths.length).fill(-1), queue = [goal];
  d[goal] = 0;
  for (const at of queue) for (const next of paths[at]) {
    if (d[next] >= 0) continue;
    d[next] = d[at]+1;
    queue.push(next);
  }
  return d;
}

export function createHunter(level) {
  if (level.challenge?.hunt === 0) return;
  const tier = ['abbey','bridge','belfry','sanctum'].indexOf(level.id);
  const paths = passages(level.grid), w = level.grid[0].length;
  const entrance = level.grid.flat().indexOf(2);
  const d = distances(paths, entrance);
  const spawn = (tier === 0 ? level.challenge?.spawn : null) ?? level.spawn ??
    d.indexOf(Math.min(9-tier, Math.max(...d)));
  return {
    tier, paths, x: (spawn%w)*CELL, z: Math.floor(spawn/w)*CELL,
    yaw: Math.PI, headYaw: Math.PI, visible: false, mode: 'search', delay: 5,
    destination: spawn, goal: level.patrol ?? entrance, tried: new Set(), visits: new Uint32Array(paths.length),
    turns: 0, stride: 0, memory: 0, cooldown: 0, recovery: 0, found: 0,
    patrolTime: 0, pursuitTime: 0, lostTime: 0, reappear: 0, phaseCheck: 0,
  };
}

export function enterShadow(h, repelled = false) {
  h.nearPlayer = !repelled && !h.pursuitTime;
  h.mode = 'shadow';
  h.repelled = repelled;
  h.shadowTime = 0;
  h.visible = h.summon = false;
  h.goal = h.intercept = h.cue = h.lamp = h.bell = null;
  h.patrolTime = h.pursuitTime = h.lostTime = h.memory = h.stride = h.recovery = 0;
  h.tried.clear();
}

// Pick at the end of the fade: a player can change corridors while the
// warden is gone. Rank by walking distance, not proximity through walls.
function reappear(game) {
  const { hunter:h, level:{grid,items=[],bridges=[],exit}, x,z } = game;
  const w = grid[0].length, at = cell(z)*w + cell(x);
  if (!open(grid,cell(z),cell(x))) return false;
  const player = distances(h.paths,at);
  const anchors = [];
  if (!h.nearPlayer) {
    if (exit) anchors.push(exit.r*w+exit.c);
    for (const item of items) {
      if (!game.found?.has(item.id) || h.repelled) anchors.push(item.r*w+item.c);
    }
    for (const b of bridges) if (!game.crossed?.has(b)) anchors.push(cell(b.z)*w+cell(b.x));
  }
  const routes = anchors.map(i => distances(h.paths,i));
  const candidates = [];
  for (let i=0; i<player.length; i++) {
    const r = Math.floor(i/w), c = i%w, X = c*CELL, Z = r*CELL;
    if (player[i] < 3 || grid[r][c] !== 0 || Math.hypot(X-x,Z-z) < 10 ||
        Math.hypot(X-h.x,Z-h.z) < CELL*1.5 || hasSight(grid,X,Z,x,z) ||
        items.some(item => item.r===r && item.c===c) ||
        bridges.some(b => b.x===X && Math.abs(b.z-Z)<=9)) continue;
    const steps = routes.length ? Math.min(...routes.map(d=>d[i])) : player[i];
    candidates.push({ i, steps });
  }
  if (!candidates.length) return false;
  const limit = Math.max(routes.length ? 4 : 5, Math.min(...candidates.map(p=>p.steps)));
  const pool = candidates.filter(p=>p.steps <= limit);
  const {i} = pool[Math.floor(Math.random()*pool.length)];
  h.destination = i;
  h.x = (i%w)*CELL;
  h.z = Math.floor(i/w)*CELL;
  h.mode = 'search';
  h.reappear = 1.2;
  h.goal = h.echo ?? null;
  h.echo = null;
  return true;
}

// After checking the initial lead, patrol by taking
// the least recently searched branch; never consult an unseen player's cell.
function chooseStep(game, here) {
  const h = game.hunter, choices = h.paths[here];
  h.visits[here] = ++h.turns;
  if (h.goal === here) {
    h.goal = null;
    h.mode = 'search';
    h.summon = false;
  }
  if (!choices.length) return here;
  if (h.goal == null && choices.every(i => h.visits[i])) {
    // At the end of an explored loop, route to the closest unsearched branch.
    const d = distances(h.paths,here);
    for (let i = 0; i < d.length; i++) {
      if (!h.visits[i] && d[i] > 0 && (h.goal == null || d[i] < d[h.goal])) h.goal = i;
    }
    h.tried.clear();
  }
  const policy = game.level.policy ?? game.level.challenge?.policy;
  if (h.tier === 0 && policy && h.goal != null && !h.tried.has(here)) {
    h.tried.add(here);
    return policy.next(here, h.goal);
  }
  // A partially trained policy may cycle. Recover only if a cell repeats.
  const d = h.goal == null ? null : distances(h.paths,h.goal);
  return choices.reduce((a,b) => d && d[a] !== d[b] ? (d[a] < d[b] ? a : b) :
    (h.visits[a] <= h.visits[b] ? a : b));
}

function remember(h, goal, memory = 7) {
  if (goal !== h.goal) h.tried.clear();
  h.goal = goal;
  h.memory = memory;
  h.summon = false;
}

function intercept(h,grid,at) {
  const w = grid[0].length, x = (at%w)*CELL, z = Math.floor(at/w)*CELL;
  if (hasSight(grid,h.x,h.z,x,z)) return;
  h.mode = 'warn';
  h.visible = false;
  h.intercept = { x,z };
  h.windup = 1.6;
  h.yaw = h.headYaw = Math.atan2(x-h.x, h.z-z);
}

function ambush(game, sprint) {
  const { hunter:h, level:{grid}, x,z,yaw } = game;
  const w = grid[0].length, options = [];
  // The player can strafe or retreat. Aim along the camera, independent
  // of the direction of their last footstep, and show a reachable warning.
  const forwardX = Math.sin(yaw), forwardZ = -Math.cos(yaw);
  for (let i=0; i<h.paths.length; i++) {
    if (!h.paths[i].length) continue;
    const X = (i%w)*CELL, Z = Math.floor(i/w)*CELL;
    const dx = X-x, dz = Z-z, d = Math.hypot(dx,dz);
    if (d < (sprint ? 15 : 8) || d > (sprint ? 23 : 18) ||
        dx*forwardX+dz*forwardZ < .82*d || !hasSight(grid,x,z,X,Z) ||
        hasSight(grid,h.x,h.z,X,Z)) continue;
    options.push(i);
  }
  // Roll once per opportunity, never once per physics substep.
  if (options.length && Math.random() < .75) {
    intercept(h,grid,options[Math.floor(Math.random()*options.length)]);
  }
  h.phaseCheck = .7 + Math.random()*.8;
}

function sense(game,dt,moved) {
  const { hunter:h, level:{grid}, x,z } = game, w = grid[0].length;
  const dx = x-h.x, dz = z-h.z, range = Math.hypot(dx,dz);
  const facing = dx*Math.sin(h.yaw) - dz*Math.cos(h.yaw);
  const wasVisible = h.visible;
  h.visible = range <= 21+3*h.tier && (facing >= range*(wasVisible ? -.18 : .48) ||
    (wasVisible && range < 4)) &&
    hasSight(grid,h.x,h.z,x,z);

  let heard = false;
  if (h.tier && game.grounded && moved > 0 && !(game.sneaking && game.surface === 'stone')) {
    h.stride += moved;
    if (h.stride >= (game.surface === 'water' ? 1.1 : 1.6)) {
      h.stride = 0;
      const loud = moved/dt > 4.2 || game.surface !== 'stone';
      heard = range <= 10+3*h.tier+(loud ? 8 : 0);
    }
  }
  if (h.tier < 3) {
    if (h.visible || h.pursuitTime) {
      h.pursuitTime += dt;
      h.lostTime = h.visible || heard ? 0 : h.lostTime+dt;
      if (h.lostTime >= 3.5) {
        enterShadow(h);
        return;
      }
    } else if (h.tier === 0 && !game.level.challenge && (h.patrolTime += dt) >= 15) {
      enterShadow(h);
      return;
    }
  }
  if (!h.visible && !heard) {
    // The lamp rings once at its plinth. Walk towards it during cooldown;
    // a fresh sighting or footstep always supersedes this fixed lead.
    if (h.summon && !h.cooldown) {
      h.summon = false;
      const here = cell(h.z)*w+cell(h.x);
      if (distances(h.paths,h.goal)[here] >= 6 &&
          !hasSight(grid,h.x,h.z,(h.goal%w)*CELL,Math.floor(h.goal/w)*CELL)) {
        for (const beside of h.paths[h.goal]) {
          intercept(h,grid,beside);
          if (h.mode === 'warn') return;
        }
      }
    }
    if (wasVisible && h.mode === 'chase') h.mode = 'investigate';
    if (h.memory > 0 && (h.memory -= dt) <= 0) {
      if (h.mode !== 'search') h.goal = null;
      h.mode = 'search';
      h.cue = null;
    }
    return;
  }

  const at = cell(z)*w + cell(x);
  let ahead = at;
  if (h.tier >= 2) {
    // Estimate velocity only between observed clues, never from hidden motion.
    h.cue ??= { x,z };
    const vx = x-h.cue.x, vz = z-h.cue.z;
    if (Math.hypot(vx,vz) >= .5) {
      if (!h.visible) {
        const offset = Math.abs(vx) > Math.abs(vz) ? Math.sign(vx) : Math.sign(vz)*w;
        if (h.paths[ahead].includes(ahead+offset)) ahead += offset;
      }
      h.cue = { x,z };
    }
  }
  h.mode = h.visible ? 'chase' : 'listen';
  remember(h,ahead);
  if (h.tier === 3 && !h.cooldown && !h.phaseCheck) ambush(game,moved/dt>4.2);
}

function advance(h,x,z,step) {
  const dx = x-h.x, dz = z-h.z, length = Math.hypot(dx,dz);
  if (length) h.yaw = Math.atan2(dx,-dz);
  h.x = step >= length ? x : h.x + dx*step/length;
  h.z = step >= length ? z : h.z + dz*step/length;
  return step >= length;
}

export function updateHunter(game,dt,moved) {
  const { hunter:h, level:{grid} } = game;
  if (!h || !dt) return false;
  if (h.delay > 0) {
    h.delay = Math.max(0,h.delay-dt);
    return false;
  }
  if (h.tier === 2 && game.found && h.found !== game.found.size) {
    h.paths = passages(grid);
    h.found = game.found.size;
  }
  const w = grid[0].length;
  h.cooldown = Math.max(0,h.cooldown-dt);
  h.phaseCheck = Math.max(0,h.phaseCheck-dt);
  if (h.mode === 'shadow') {
    h.shadowTime += dt;
    if (h.shadowTime >= 2.4 && !reappear(game)) {
      // A small test or teaching map may have no concealed cell.
      h.mode = 'search';
      h.reappear = 1.2;
    }
    return false;
  }
  if (h.reappear > 0) {
    h.reappear = Math.max(0,h.reappear-dt);
    return false;
  }
  if (h.recovery > 0) {
    h.recovery = Math.max(0,h.recovery-dt);
    return false;
  }
  // Once telegraphed, the crossing is committed, even if the player doubles back.
  if (h.mode === 'warn') {
    h.windup -= dt;
    if (h.windup <= 0) h.mode = 'phase';
    return false;
  }
  if (h.mode === 'phase') {
    if (advance(h,h.intercept.x,h.intercept.z,19*dt)) {
      h.destination = cell(h.z)*w+cell(h.x);
      h.intercept = h.cue = null;
      h.mode = h.destination === h.goal ? 'search' : 'listen';
      if (h.mode === 'listen') {
        h.yaw = h.headYaw = Math.atan2((h.goal%w)*CELL-h.x, h.z-Math.floor(h.goal/w)*CELL);
      }
      h.recovery = .7;
      h.cooldown = 14;
    }
    return false;
  }

  const priorGoal = h.goal;
  if (h.lamp != null || h.bell != null) {
    // A bell or lamp names the source tile only. Ordinary footsteps and
    // sightings below can immediately override it, even during a chase.
    remember(h,h.lamp ?? h.bell,Infinity);
    h.summon = h.lamp != null;
    h.lamp = h.bell = h.cue = null;
    h.mode = 'listen';
    // Allow a second interaction if the lamp flares at point-blank range.
    if (h.summon && Math.hypot(game.x-h.x,game.z-h.z) <= CELL && hasSight(grid,h.x,h.z,game.x,game.z)) {
      h.visible = false;
      h.recovery = 1;
      return false;
    }
  }
  sense(game,dt,moved);
  if (h.mode === 'warn' || h.mode === 'shadow') return false;
  const here = cell(h.z)*w+cell(h.x);
  const close = h.visible && here === h.goal;
  if (close) h.destination = here;
  else if (h.x === (h.destination%w)*CELL && h.z === Math.floor(h.destination/w)*CELL) {
    h.destination = chooseStep(game, h.destination);
  } else if (h.visible || (h.mode === 'listen' && priorGoal !== h.goal)) {
    // A fresh lead may reverse a chase halfway down a corridor. Going back to
    // the old waypoint first would turn the warden's back on the player.
    const gx = (h.goal%w)*CELL, gz = Math.floor(h.goal/w)*CELL;
    const dx = (h.destination%w)*CELL-h.x, dz = Math.floor(h.destination/w)*CELL-h.z;
    if ((gx-h.x)*dx + (gz-h.z)*dz < 0 && hasSight(grid,h.x,h.z,gx,gz)) {
      if (here === h.goal) h.destination = here;
      else if (cell(h.z) === cell(gz)) h.destination = here + Math.sign(gx-h.x);
      else if (cell(h.x) === cell(gx)) h.destination = here + Math.sign(gz-h.z)*w;
    }
  }
  // Exit a room via its centre, even after closing in on an off-centre player.
  const x = close ? game.x : (h.destination%w)*CELL;
  const z = close ? game.z : Math.floor(h.destination/w)*CELL;
  const fatigue = Math.min(1,Math.max(0,(h.pursuitTime-4)/5));
  const speed = h.tier === 3 ? 6.4 : SPRINT_SPEED - 3.2*fatigue;
  advance(h,x,z,speed*dt);
  h.headYaw = h.visible ? Math.atan2(game.x-h.x,h.z-game.z) :
    h.yaw + (h.mode === 'search' ? .48*Math.sin((h.x+h.z)*.57) : 0);
  return Math.hypot(h.x-game.x,h.z-game.z) < (game.bridge ? .82 : 1.02) &&
    !(game.height < 0) && hasSight(grid,h.x,h.z,game.x,game.z);
}
