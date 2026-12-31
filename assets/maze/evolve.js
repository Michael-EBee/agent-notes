import { RELICS } from './levels.js?v=5';

// The workshop evolves its teaching grid live. The larger campaign plan is bred
// offline by the same algorithm and checked against the shipped layout in tests.
export function evolveMaze(classicGrid, seed, generations, storyAbbey) {
  const width = classicGrid[0].length, original = classicGrid.flat();
  const start = original.indexOf(2), index = ({ r, c }) => r * width + c;
  const seals = (storyAbbey?.items ?? RELICS).map(index), gate = original.indexOf(3);
  // Protect the first sightline and its junction in both entrance orientations.
  const fixed = new Set(seals);
  if (!storyAbbey) {
    for (const i of [1, 2, 3, -width, 1-width, 2-width]) fixed.add(start + i);
  } else {
    for (let i = 0; i <= 4; i++) for (const dc of [-1,0,1]) fixed.add(start - i*width + dc);
  }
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

  function score(tiles, minimumLoops = 0) {
    // Keep two ways out of each altar and enough junctions on both sides of the abbey.
    if (seals.some(i => neighbours[i].filter(j => tiles[j] !== 1).length < 2)) return 0;
    let cells = 0, edges = 0, squares = 0, deadEnds = 0, west = 0, east = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === 1) continue;
      cells++;
      let exits = 0;
      for (const j of neighbours[i]) if (tiles[j] !== 1) exits++;
      if (exits === 1) deadEnds++;
      if (exits >= 3) {
        if (i % width < width / 2) west++;
        else east++;
      }
      const right = (i + 1) % width !== 0 && tiles[i + 1] !== 1;
      const down = i + width < tiles.length && tiles[i + width] !== 1;
      if (right) edges++;
      if (down) edges++;
      if (right && down && tiles[i + width + 1] !== 1) squares++;
    }
    // Each open 2 × 2 square is a graph cycle but offers no route around a wall.
    const loops = edges - cells + 1 - squares;
    if (loops < minimumLoops || deadEnds > (storyAbbey ? 1 : 2) || Math.min(west, east) < 3 || squares > 5) return 0;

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
    const separation = Math.min(distances[0][seals[1]], distances[0][seals[2]], distances[1][seals[2]]);
    return { steps: best, loops, quality: 2 * loops + separation - deadEnds - squares };
  }

  const base = score(original);
  const baseSteps = base.steps, history = [baseSteps];
  let parents = [{ tiles: original, ...base }];
  const rounds = Math.min(40, Math.floor(generations));
  for (let round = 0; round < rounds; round++) {
    const pool = parents.slice();
    const seen = new Set(parents.map(p => p.tiles.join('')));
    for (let trial = 0; trial < 144; trial++) {
      const left = pick(parents).tiles, right = pick(parents).tiles;
      const cut = pick(mutable);
      const tiles = left.slice(0, cut).concat(right.slice(cut));
      for (let mutation = 0; mutation <= trial % 2; mutation++) {
        const i = pick(mutable);
        tiles[i] = 1 - tiles[i];
      }
      const result = score(tiles, base.loops);
      if (!result) continue;
      const key = tiles.join('');
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push({ tiles, ...result });
    }
    // For equally long routes, favour separate objectives and room to evade pursuit.
    parents = pool.sort((a, b) => b.steps - a.steps || b.quality - a.quality).slice(0, 8);
    history.push(parents[0].steps);
  }
  const { tiles, steps, loops } = parents[0];
  const grid = classicGrid.map((_, r) => tiles.slice(r * width, (r + 1) * width));
  return { grid, steps, loops, baseSteps, history };
}
