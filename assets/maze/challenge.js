import { evolveMaze } from './evolve.js?v=4';
import { trainHunter } from './hunter.js';

// The workshop query reproduces its teaching grid and Q table independently of the game.
export const generations = [0, 4, 12, 24];
export const rounds = [0, 10, 20, 100];

export function readChallenge(search) {
  const params = new URLSearchParams(search);
  const pick = (key, choices, fallback) => choices.find(n => String(n) === params.get(key)) ?? fallback;
  return {
    seed: /^\d{1,6}$/.test(params.get('seed')) ? Number(params.get('seed')) : 42,
    gen: pick('gen', generations, 12),
    hunt: pick('hunt', rounds, 100),
  };
}

export function challengeQuery({ seed, gen, hunt }) {
  return '?seed=' + seed + '&gen=' + gen + '&hunt=' + hunt;
}

export function buildChallenge(classic, settings) {
  const { seed, gen, hunt } = settings;
  const maze = evolveMaze(classic, seed, gen);
  const policy = hunt ? trainHunter(maze.grid, seed, hunt) : null;
  // The gate in the north-east corner must have at least one open neighbour.
  const spawn = maze.grid[0][8] !== 1 ? 8 : 19;
  return { ...settings, ...maze, policy, spawn };
}
