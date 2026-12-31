import { trainHunter } from './hunter.js';

const plan = rows => rows.map(row => Array.from(row, Number));
const gate = (name, c) => ({ id: 'exit', name, r: 0, c, x: c * 6, z: -2.75, yaw: 0 });

// The teaching grid and its evolved variants share these fixed landmarks.
export const RELICS = [
  { id: 'sun', name: '日轮', r: 2, c: 4, x: 21.9, z: 9.9, yaw: Math.PI / 4 },
  { id: 'moon', name: '月牙', r: 0, c: 0, x: 0, z: -1.95, yaw: 0 },
  { id: 'star', name: '星芒', r: 6, c: 7, x: 42, z: 37.95, yaw: Math.PI },
];
export const EXIT = gate('北门', 9);

export function campaign(trainingGrid) {
  const levels = [
    {
      id: 'abbey', name: '雾钟修道院', yaw: trainingGrid ? Math.PI / 2 : 0, pitch: .05,
      // Evolved from the courtyard in topology.test.js with seed 10, generation 12.
      grid: trainingGrid ?? plan([
        '0001000001300',
        '0101011101010',
        '0101000100000',
        '0101110111010',
        '0001000000040',
        '0101010111010',
        '0000040100010',
        '0101010101100',
        '0100000100001',
        '0101010101101',
        '0000012100001',
      ]),
      items: trainingGrid ? RELICS : [
        { id: 'sun', name: '日轮', r: 0, c: 6, x: 36, z: -1.95, yaw: 0 },
        { id: 'moon', name: '月牙', r: 2, c: 0, x: -1.95, z: 12, yaw: Math.PI / 2 },
        { id: 'star', name: '星芒', r: 10, c: 10, x: 60, z: 61.95, yaw: Math.PI },
      ],
      exit: trainingGrid ? EXIT : gate('北门', 10), bridges: [],
    },
    {
      id: 'bridge', name: '悬雾断桥', yaw: 0, pitch: -.14,
      // Approach from the east arcade, leaving the first landing clear.
      spawn: 7 * 13 + 10,
      grid: plan([
        '1130000100011',
        '1101110001011',
        '1100000111011',
        '1111111111011',
        '1000010000011',
        '1011010111000',
        '1010000100010',
        '1000110001000',
        '1101111111111',
        '1101111111111',
        '1100010000011',
        '1101010111011',
        '1100002000011',
      ]),
      // The planks and the physical breaks use these same limits, in metres.
      bridges: [
        { x: 12, z: 51, gap: 1.45 },
        { x: 60, z: 15, gap: 1.85 },
      ],
      items: [], exit: gate('钟楼门', 2),
    },
    {
      id: 'belfry', name: '回声钟楼', yaw: 0, pitch: .1,
      spawn: 13,
      grid: plan([
        '003001000010000',
        '011101011010110',
        '000001000010010',
        '110111110111010',
        '000001000100010',
        '011101011101100',
        '000100010000001',
        '010111010111000',
        '010000010001010',
        '010111011101010',
        '010001000000010',
        '011101101111110',
        '000001120000000',
      ]),
      items: [
        { id: 'moon', name: '月钟', r: 2, c: 2, x: 12, z: 10.5, yaw: 0 },
        { id: 'star', name: '星钟', r: 6, c: 12, x: 72, z: 34.5, yaw: 0 },
        { id: 'sun', name: '日钟', r: 0, c: 8, x: 48, z: -1.5, yaw: 0 },
      ],
      shortcuts: [{ r: 8, c: 7, key: 'moon' }, { r: 4, c: 9, key: 'star' }],
      bridges: [], exit: gate('圣堂门', 2),
    },
    {
      id: 'sanctum', name: '破晓圣堂', yaw: 0, pitch: 0,
      // Sweep the central cloister first. Quiet feet can slip by to the east.
      spawn: 4*13, patrol: 4*13+8,
      grid: plan([
        '0030010000000',
        '0111010111110',
        '0001000100000',
        '1101110101110',
        '0001100001000',
        '0101100011010',
        '0100040001010',
        '0111011101010',
        '0000010001000',
        '0101110111010',
        '0021110000000',
      ]),
      items: [{ id: 'relic', name: '破晓灯', r: 2, c: 11, x: 66, z: 10.2, yaw: 0 }],
      bridges: [], exit: gate('晨曦门', 2),
    },
  ];
  if (!trainingGrid) {
    const abbey = levels[0];
    abbey.spawn = 6;
    abbey.policy = trainHunter(abbey.grid, 42, 100);
  }
  return levels;
}
