// Where things stand. Shared by the road builder and the drawing.
(function (root) {
  const P = 3;                                  // one block is 3 steps wide
  const X = (c) => (c - 35.5) * P, Z = (r) => (r - 23.5) * P;
  // the three big blocks, in blocks: left edge, top edge, size of one cell
  const rom = { x: 0.5, z: 0.5, dx: 21 / 32, dz: 13 / 16 }, ram = { x: 49.5, z: 0.5, dx: 21 / 16, dz: 13 / 16 };
  const screen = { pitch: 1.24, base: 4.2, z: Z(1) };
  const plan = {
    P, X, Z, rom, ram, screen,
    // middle of a library tower, by line number
    tower: (i) => [X(rom.x + ((i & 31) + 0.5) * rom.dx) + 0.12, Z(rom.z + ((i >> 5) + 0.5) * rom.dz) - 0.18],
    // middle of a memory house: number i, bit b
    house: (i, b) => [X(ram.x + ((i & 15) + 0.5) * ram.dx) + ((b & 3) - 1.5) * 0.86 + 0.16, Z(ram.z + ((i >> 4) + 0.5) * ram.dz) + ((b >> 2) - 0.5) * 0.92 - 0.16],
    // middle of a lamp on the big screen
    lamp: (i) => [((i & 31) - 15.5) * screen.pitch, screen.base + (31.5 - (i >> 5)) * screen.pitch, screen.z],
    // the island
    west: X(-1.6), east: X(72.6), north: Z(-1.6), south: Z(48.8),
    blocked: [[1, 1, 21, 13], [50, 1, 21, 13], [28, 0, 16, 2], [33, 18, 5, 5]],
  };
  // the districts people see: rect is left, top, width, height in blocks. pole is where its name stands, rank says who may stay when it gets crowded
  const areas = [
    { id: 'library', rect: [1, 1, 21, 13], pole: [11, 7, 7], rank: 1 },
    { id: 'memory', rect: [50, 1, 21, 13], pole: [60, 7, 5], rank: 1 },
    { id: 'screen', rect: [27, 1, 18, 14], pole: [35.5, 1, 47], rank: 0, sign: null },
    { id: 'shelves', rect: [1, 15, 21, 3], quiet: true }, { id: 'floors', rect: [22, 1, 2, 13], quiet: true },
    { id: 'address', rect: [50, 15, 18, 4], quiet: true }, { id: 'streets', rect: [47, 1, 2, 13], quiet: true },
    { id: 'counter', rect: [2, 19, 8, 10], pole: [5.5, 24, 5], rank: 3 },
    { id: 'translator', rect: [13, 20, 8, 8], pole: [16.5, 23.5, 5], rank: 3 },
    { id: 'keys', rect: [24, 19, 7, 8], pole: [27, 22.5, 5], rank: 5 },
    { id: 'heart', rect: [33, 18, 5, 5], pole: [35.5, 20, 20], rank: 2 },
    { id: 'bell', rect: [41, 17, 6, 6], pole: [43.5, 19.5, 5], rank: 6 },
    { id: 'dice', rect: [41, 24, 5, 4], pole: [43, 25.5, 5], rank: 6 },
    { id: 'horn', rect: [41, 30, 4, 4], pole: [43, 31.5, 5], rank: 7 },
    { id: 'pockets', rect: [1, 33, 22, 11], pole: [12, 39, 5], rank: 2 },
    { id: 'calculator', rect: [26, 32, 14, 12], pole: [32.5, 39, 5], rank: 2 },
    { id: 'sorting', rect: [42, 36, 4, 8], pole: [43.5, 40, 5], rank: 5 },
    { id: 'multiplier', rect: [46, 30, 25, 18], pole: [59, 39, 5], rank: 3 },
  ];
  root.TC = root.TC || {};
  root.TC.areas = areas;
  root.TC.plan = plan;
})(typeof self !== 'undefined' ? self : globalThis);
