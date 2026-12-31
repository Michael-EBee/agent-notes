// Each plan fits the original 7 × 10 chart. Only the abbey shares the training grid.
const plan = rows => rows.map(row => Array.from(row, Number));
const gate = (name, c) => ({ id: 'exit', name, r: 0, c, x: c * 6, z: -2.75, yaw: 0 });
export const RELICS = [
  { id: 'sun', name: '日轮', r: 2, c: 4, x: 21.9, z: 9.9, yaw: Math.PI / 4 },
  { id: 'moon', name: '月牙', r: 0, c: 0, x: 0, z: -1.95, yaw: 0 },
  { id: 'star', name: '星芒', r: 6, c: 7, x: 42, z: 37.95, yaw: Math.PI },
];
export const EXIT = gate('北门', 9);

export function campaign(classicGrid) {
  return [
    {
      id: 'abbey', name: '雾钟修道院', grid: classicGrid, yaw: Math.PI / 2, pitch: .05,
      items: RELICS, exit: EXIT, bridges: [],
      ending: '北门已开', story: '石门外，山谷的风吹动了断桥上的旗帜。',
    },
    {
      id: 'bridge', name: '悬雾断桥', yaw: 0, pitch: -.2,
      grid: plan([
        '1111111311',
        '1111111011',
        '1111111011',
        '1110000011',
        '1110111111',
        '1110111111',
        '1112111111',
      ]),
      // Both the planks and the physical breaks use these same limits, in metres.
      bridges: [
        { x: 18, z: 27, gap: 1.45 },
        { x: 42, z: 9, gap: 1.85 },
      ],
      items: [], exit: gate('钟楼门', 7),
      ending: '抵达钟楼', story: '门楣上刻着一行字。月落，星隐，日升。',
    },
    {
      id: 'belfry', name: '回声钟楼', yaw: 0, pitch: .1,
      grid: plan([
        '1111311111',
        '1100000111',
        '1101010111',
        '1000000011',
        '1011011011',
        '1000000011',
        '1111211111',
      ]),
      // The order carved into the lintel is also the order of the bells.
      items: [
        { id: 'moon', name: '月钟', r: 3, c: 1, x: 6, z: 16.5, yaw: 0 },
        { id: 'star', name: '星钟', r: 2, c: 4, x: 24, z: 10.5, yaw: 0 },
        { id: 'sun', name: '日钟', r: 3, c: 7, x: 42, z: 16.5, yaw: 0 },
      ],
      bridges: [], exit: gate('晨曦门', 4),
      ending: '晨钟再鸣', story: '三声钟响越过山谷，修道院的雾终于散了。',
    },
  ];
}
