import { campaign } from './levels.js';
export { RELICS, EXIT } from './levels.js';
export const CELL = 6;

const WALL = 1, START = 2, WATER = 4;
const CLEARANCE = .6;
const cell = value => Math.floor(value / CELL + .5);

export function createGame(level) {
  if (Array.isArray(level)) level = campaign(level)[0];
  const { grid, items, exit, bridges } = level;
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
    get ready() { return game.found.size === items.length && game.crossed.size === bridges.length; },
    reset, move, jump, nearby, interact,
  };

  function visit() {
    game.visited.add(game.r * grid[0].length + game.c);
  }

  function returnToEntrance() {
    game.x = startCol * CELL;
    game.z = startRow * CELL;
    game.height = velocity = 0;
    fall = null;
    if (level.challenge?.policy) {
      const at = level.challenge.spawn;
      game.hunter = {
        x: (at % grid[0].length) * CELL, z: Math.floor(at / grid[0].length) * CELL,
        yaw: Math.PI, destination: at, delay: 5,
      };
    }
    visit();
  }

  function reset() {
    game.distance = 0;
    game.won = false;
    game.captures = 0;
    game.caught = game.landed = game.respawned = false;
    game.strike = null;
    game.crossed.clear();
    game.found.clear();
    game.visited.clear();
    returnToEntrance();
  }

  function pursue(dt) {
    const hunter = game.hunter;
    if (hunter.delay > 0) {
      hunter.delay = Math.max(0, hunter.delay - dt);
      return;
    }
    const width = grid[0].length, target = game.r * width + game.c;
    let x = (hunter.destination % width) * CELL, z = Math.floor(hunter.destination / width) * CELL;
    if (hunter.destination === target && cell(hunter.x) === game.c && cell(hunter.z) === game.r) {
      // Within a room, close the gap. If the player leaves, return to its centre
      // before choosing the next corridor, so the hunter never cuts a corner.
      x = game.x; z = game.z;
    } else if (hunter.x === x && hunter.z === z) {
      hunter.destination = level.challenge.policy.next(hunter.destination, target);
      x = (hunter.destination % width) * CELL;
      z = Math.floor(hunter.destination / width) * CELL;
    }
    const dx = x - hunter.x, dz = z - hunter.z;
    const distance = Math.hypot(dx, dz), step = 2.35 * dt;
    if (distance > 0) {
      hunter.yaw = Math.atan2(dx, -dz);
      hunter.x = step >= distance ? x : hunter.x + dx * step / distance;
      hunter.z = step >= distance ? z : hunter.z + dz * step / distance;
    }
    if (Math.hypot(hunter.x - game.x, hunter.z - game.z) < 1.18) {
      game.caught = true;
      game.captures++;
      returnToEntrance();
    }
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
      if (game.hunter) pursue(dt/steps);
      if (game.respawned || game.caught) break;
    }
    game.distance += distance;
    return distance;
  }

  function nearby() {
    if (game.won || !game.grounded) return null;
    return targets.find(item =>
      item.r === game.r && item.c === game.c && !game.found.has(item.id) &&
      Math.hypot(game.x - item.x, game.z - item.z) <= 2.45
    ) ?? null;
  }

  function interact(time = 0) {
    const item = nearby();
    if (!item) return null;
    if (item === exit) {
      if (!game.ready) return 'locked';
      game.won = true;
      return 'won';
    }
    if (level.id === 'belfry') {
      const correct = item === items[game.found.size];
      game.strike = { id: item.id, time, correct };
      if (!correct) return 'wrong';
    }
    game.found.add(item.id);
    return item.id;
  }

  reset();
  return game;
}
