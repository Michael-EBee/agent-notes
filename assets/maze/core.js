import { campaign } from './levels.js?v=5';
export { RELICS, EXIT } from './levels.js?v=5';
import { CELL, createHunter, updateHunter, hasSight, enterShadow } from './pursuit.js?v=5';
export { CELL };
export const LAMP_RANGE = 12;
export const HITS_REQUIRED = 3;

const WALL = 1, START = 2, WATER = 4;
const CLEARANCE = .6;
const cell = value => Math.floor(value / CELL + .5);

export function createGame(level) {
  if (Array.isArray(level)) level = campaign(level)[0];
  // Each run owns its gates. Restarting the chapter restores the masonry.
  const doors = level.shortcuts ?? [];
  if (doors.length) level = { ...level, grid: level.grid.map(row => row.slice()) };
  const { grid, items, exit, bridges } = level;
  const cast = { id: 'cast', name: '举灯击退守钟人' };
  const targets = [...items, exit];
  const startRow = grid.findIndex(row => row.includes(START));
  const startCol = grid[startRow].indexOf(START);
  let velocity, fall, takeoffZ;
  const game = {
    level, visited: new Set(), found: new Set(), crossed: new Set(),
    get r() { return cell(this.z); },
    get c() { return cell(this.x); },
    get wet() { return grid[this.r][this.c] === WATER; },
    get bridge() { return bridges.find(b => Math.abs(this.x-b.x) < 3 && Math.abs(this.z-b.z) < CELL); },
    get surface() { return this.bridge ? 'wood' : this.wet ? 'water' : 'stone'; },
    get grounded() { return !fall && this.height === 0 && velocity === 0; },
    get ready() {
      return this.found.size === items.length && this.crossed.size === bridges.length &&
        (level.id !== 'sanctum' || this.banishedAt !== null);
    },
    reset, move, jump, nearby, interact,
  };

  function visit() {
    game.visited.add(game.r * grid[0].length + game.c);
  }

  function returnToEntrance() {
    game.x = startCol * CELL;
    game.z = startRow * CELL;
    game.yaw = level.yaw;
    game.sneaking = false;
    game.height = velocity = 0;
    fall = null;
    game.hunter = createHunter(level);
    visit();
  }

  function reset() {
    game.distance = 0;
    game.won = false;
    game.captures = 0;
    game.hits = 0;
    game.caught = game.landed = game.respawned = false;
    game.strike = game.banishedAt = null;
    for (const { r,c } of doors) grid[r][c] = WALL;
    game.crossed.clear();
    game.found.clear();
    game.visited.clear();
    returnToEntrance();
  }

  function blocked(x, z) {
    for (let r = cell(z - CLEARANCE); r <= cell(z + CLEARANCE); r++) {
      for (let c = cell(x - CLEARANCE); c <= cell(x + CLEARANCE); c++) {
        if (grid[r]?.[c] == null || grid[r][c] === WALL) return true;
      }
    }
    for (const b of bridges) {
      if (Math.abs(z-b.z) < CELL && Math.abs(x-b.x) < 3 && Math.abs(x-b.x) > 1.74) return true;
    }
    return items.some(item => Math.hypot(x - item.x, z - item.z) < 1.12);
  }

  function jump() {
    // Allow a late press just as a foot leaves the planks, but no double jump.
    if (game.won || (!game.grounded && !(fall?.walked && fall.time < .09))) return false;
    takeoffZ = game.z;
    velocity = 6;
    game.height = 0;
    fall = null;
    return true;
  }

  function vertical(dt, fromZ) {
    if (!fall) {
      const bridge = game.bridge;
      if (velocity || game.height) {
        game.height += velocity*dt - 7.5*dt*dt;
        velocity -= 15*dt;
        if (game.height > 0) return;
      }
      if (!bridge || Math.abs(game.z-bridge.z) >= bridge.gap/2) {
        if (bridge && game.z < bridge.z) game.crossed.add(bridge);
        game.landed ||= velocity < 0;
        game.height = velocity = 0;
        return;
      }
      const side = Math.sign((velocity ? takeoffZ : fromZ)-bridge.z) || 1;
      fall = { bridge, side, time: 0, walked: velocity === 0 };
    }
    fall.time += dt;
    game.height = -8*fall.time**2;
    if (fall.time >= .55) {
      game.x = fall.bridge.x;
      game.z = fall.bridge.z + fall.side*4.6;
      game.respawned = true;
      game.height = velocity = 0;
      fall = null;
      visit();
    }
  }

  // Substeps keep long frames from skipping walls, plinths, water or gaps.
  function move(dx, dz, dt = 0) {
    game.caught = game.landed = game.respawned = false;
    if (game.won || (!dx && !dz && game.grounded && !game.hunter)) return 0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .15), Math.ceil(dt*90));
    let distance = 0;
    for (let i = 0; i < steps; i++) {
      const scale = (game.wet && game.grounded ? .55 : 1) / steps;
      const { x, z } = game;
      if (!fall) {
        if (dx && !blocked(x + dx * scale, z)) game.x += dx * scale;
        if (dz && !blocked(game.x, z + dz * scale)) game.z += dz * scale;
        distance += Math.hypot(game.x - x, game.z - z);
        visit();
      }
      vertical(dt/steps,z);
      if (game.hunter && game.banishedAt === null && dt > 0 &&
          updateHunter(game, dt/steps, Math.hypot(game.x-x, game.z-z))) {
        game.caught = true;
        game.captures++;
        returnToEntrance();
      }
      if (game.respawned || game.caught) break;
    }
    game.distance += distance;
    return distance;
  }

  function nearby() {
    if (game.won || !game.grounded) return null;
    // The lamp can strike a solid target on either side of the player, never through stone.
    const h = game.hunter;
    if (h && game.banishedAt === null && game.found.has('relic') &&
        !h.delay && !h.reappear && h.mode !== 'shadow' && h.mode !== 'phase' &&
        Math.hypot(h.x-game.x,h.z-game.z) <= LAMP_RANGE && hasSight(grid,game.x,game.z,h.x,h.z)) return cast;
    return targets.find(item =>
      item.r === game.r && item.c === game.c && !game.found.has(item.id) &&
      Math.hypot(game.x - item.x, game.z - item.z) <= 2.45
    ) ?? null;
  }

  function interact(time = 0) {
    const item = nearby();
    if (!item) return null;
    if (item === cast) {
      game.hits++;
      if (game.hits < HITS_REQUIRED) {
        enterShadow(game.hunter, true);
        game.hunter.echo = game.r * grid[0].length + game.c;
        return 'repelled';
      }
      game.banishedAt = time;
      return 'banished';
    }
    if (item === exit) {
      if (!game.ready) return 'locked';
      game.won = true;
      return 'won';
    }
    if (level.id === 'belfry') {
      const correct = item === items[game.found.size];
      game.strike = { id: item.id, time, correct };
      if (game.hunter) game.hunter.bell = item.r * grid[0].length + item.c;
      if (!correct) return 'wrong';
      for (const { r,c, key } of doors) if (item.id === key) grid[r][c] = 0;
    }
    if (item.id === 'relic' && game.hunter) game.hunter.lamp = item.r * grid[0].length + item.c;
    game.found.add(item.id);
    return item.id;
  }

  reset();
  return game;
}
