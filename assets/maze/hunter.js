// Each state pairs the hunter's cell with a possible location of the player.
// On a moving target we query a different row of the same learned policy.
export function trainHunter(grid, seed, rounds) {
  const width = grid[0].length, size = width * grid.length;
  const cells = [], moves = [];
  grid.forEach((row, r) => row.forEach((tile, c) => {
    if (tile === 1) return;
    const from = r * width + c;
    cells.push(from);
    moves[from] = [];
    for (const [y, x] of [[r-1,c], [r,c+1], [r+1,c], [r,c-1]]) {
      if (grid[y]?.[x] != null && grid[y][x] !== 1) moves[from].push(y * width + x);
    }
  }));

  let state = seed >>> 0;
  function sample(count) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * count);
  }
  const q = new Float32Array(size * size * 4);
  const policy = new Uint8Array(size * size);
  for (const target of cells) for (const from of cells) {
    policy[target * size + from] = sample(moves[from].length);
  }
  function next(from, target) {
    return from === target ? from : moves[from][policy[target * size + from]];
  }
  function evaluate() {
    let caught = 0;
    for (const target of cells) for (const start of cells) {
      if (start === target) continue;
      let at = start;
      // A longer deterministic chase must already have visited a cell twice.
      for (let i = 1; i < cells.length && at !== target; i++) at = next(at, target);
      if (at === target) caught++;
    }
    return caught / (cells.length * (cells.length - 1));
  }
  const baseline = evaluate();
  for (let round = 0; round < rounds; round++) {
    for (const target of cells) {
      const offset = target * size;
      for (const from of cells) {
        if (from === target) continue;
        const s = offset + from;
        const action = sample(moves[from].length);
        const to = moves[from][action], dest = offset + to;
        // Deterministic Q-learning (alpha = 1). Only a capture pays a reward.
        // Starting from zero, Q can only rise, so only this action can overtake the best.
        q[4*s + action] = to === target ? 1 : .95 * q[4*dest + policy[dest]];
        if (q[4*s + action] > q[4*s + policy[s]]) policy[s] = action;
      }
    }
  }
  return { next, accuracy: evaluate(), baseline };
}
