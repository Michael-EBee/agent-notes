import { RELICS, EXIT } from './levels.js';

// Breed wall layouts. The same seed and generation reproduce the same floor plan
// in the lab and in the first-person game, without modifying the teaching preset.
export function evolveMaze(classicGrid, seed, generations) {
  const width = classicGrid[0].length, original = classicGrid.flat();
  const start = original.indexOf(2), index = ({ r, c }) => r * width + c;
  const seals = RELICS.map(index), gate = index(EXIT);
  // Leave the entrance corridor and its first north turn intact.
  const fixed = new Set([...seals, start + 1, start + 2, start + 3,
    start - width, start - width + 1, start - width + 2]);
  const mutable = original.map((_, i) => i).filter(i => original[i] <= 1 && !fixed.has(i));
  const neighbours = original.map((_, i) => [i - width, i + width, i - 1, i + 1]
    .filter(j => original[j] !== undefined && Math.abs(i % width - j % width) <= 1));
  let state = (seed >>> 0) % 2147483646 + 1;
  function pick(list) {
    state = state * 16807 % 2147483647;
    return list[Math.floor(state / 2147483647 * list.length)];
  }
  const distances = seals.map(() => new Int16Array(original.length));
  const queue = new Int16Array(original.length);

  function score(tiles) {
    // Keep two ways out of each altar and at least two loops around actual walls.
    if (seals.some(i => neighbours[i].filter(j => tiles[j] !== 1).length < 2)) return 0;
    let cells = 0, edges = 0, squares = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === 1) continue;
      cells++;
      const right = (i + 1) % width !== 0 && tiles[i + 1] !== 1;
      const down = i + width < tiles.length && tiles[i + width] !== 1;
      if (right) edges++;
      if (down) edges++;
      if (right && down && tiles[i + width + 1] !== 1) squares++;
    }
    // Each open 2 × 2 square is a graph cycle but offers no route around a wall.
    if (edges - cells + 1 - squares < 2) return 0;

    // On the undirected grid, three floods give every leg of all six seal orders.
    for (const [k, origin] of seals.entries()) {
      const d = distances[k];
      d.fill(-1);
      d[origin] = 0;
      queue[0] = origin;
      let count = 1;
      for (let head = 0; head < count; head++) {
        const here = queue[head];
        for (const next of neighbours[here]) {
          if (tiles[next] === 1 || d[next] !== -1) continue;
          d[next] = d[here] + 1;
          queue[count++] = next;
        }
      }
      if (count !== cells) return 0;
    }
    let best = Infinity;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      if (a === b) continue;
      const c = 3 - a - b;
      best = Math.min(best, distances[a][start] + distances[a][seals[b]] +
        distances[b][seals[c]] + distances[c][gate]);
    }
    return best;
  }

  const baseSteps = score(original), history = [baseSteps];
  let parents = [{ tiles: original, steps: baseSteps, changes: 0 }];
  const rounds = Math.min(40, Math.floor(generations));
  for (let round = 0; round < rounds; round++) {
    const pool = parents.slice();
    const seen = new Set(parents.map(p => p.tiles.join('')));
    for (let trial = 0; trial < 96; trial++) {
      const left = pick(parents).tiles, right = pick(parents).tiles;
      const cut = pick(mutable);
      const tiles = left.slice(0, cut).concat(right.slice(cut));
      for (let mutation = 0; mutation <= trial % 2; mutation++) {
        const i = pick(mutable);
        tiles[i] = 1 - tiles[i];
      }
      const steps = score(tiles);
      if (!steps) continue;
      const key = tiles.join('');
      if (seen.has(key)) continue;
      seen.add(key);
      const changes = mutable.reduce((sum, j) => sum + (tiles[j] !== original[j]), 0);
      pool.push({ tiles, steps, changes });
    }
    // Break ties in favour of new routes, so equal scores don't stall evolution.
    parents = pool.sort((a, b) => b.steps - a.steps || b.changes - a.changes).slice(0, 8);
    history.push(parents[0].steps);
  }
  const { tiles, steps } = parents[0];
  const grid = classicGrid.map((_, r) => tiles.slice(r * width, (r + 1) * width));
  return { grid, steps, baseSteps, history };
}
