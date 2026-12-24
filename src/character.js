import { createHandTools } from './hand-tools.js';
import * as THREE from 'three';
import { VoxelModel, hash3, toMesh, shade } from './voxel.js';

export const CVS = 0.058;

const C = {
  skin: 0xe8a76b,
  skinD: 0xd08b55,
  skinL: 0xf2b87c,
  blush: 0xea9a70,
  hair: 0x4b2b18,
  hair2: 0x623b21,
  brow: 0x3a1f10,
  green: [0x4a6b30, 0x56783a, 0x425f2b],
  greenD: 0x37501f,
  cuff: 0x6b8f45,
  hat: [0x4f6d30, 0x5a7a37, 0x445f29],
  hatBand: 0x2f4420,
  hatBrim: [0x6a8a3a, 0x628236, 0x73943f],
  pocket: 0x34491f,
  leaf: 0x93c85a,
  leafD: 0x6fa23f,
  boot: [0x7c4b27, 0x6e411f, 0x8a5730],
  bootD: 0x4d2e17,
  sole: 0x362213,
  lace: 0xc9a46a,
  gold: 0xe9ba3e,
  teeth: 0xf8f4ea,
  mouth: 0x7a2a2a,
  tongue: 0xd9686a,
};

const pick = (arr, x, y, z, s = 0) => arr[Math.floor(hash3(x, y, z, s) * arr.length)];
const greenFn = (x, y, z) => pick(C.green, x, y, z, 3);

export const LOOK_KEYS = [
  { key: 'skin', label: 'SKIN' },
  { key: 'hair', label: 'HAIR' },
  { key: 'hat', label: 'HAT' },
  { key: 'shirt', label: 'SHIRT' },
  { key: 'overalls', label: 'OVERALLS' },
  { key: 'boots', label: 'BOOTS' },
];

export const DEFAULT_LOOK = { skin: 'tan', hair: 'brown', hat: 'green', shirt: 'red', overalls: 'green', boots: 'brown' };

export const LOOK_OPTIONS = {
  skin: [
    { id: 'fair', name: 'FAIR', skin: 0xf3c7a0, skinD: 0xe0b08a, skinL: 0xffd8b8, blush: 0xf0a090 },
    { id: 'tan', name: 'TAN', skin: 0xe8a76b, skinD: 0xd08b55, skinL: 0xf2b87c, blush: 0xea9a70 },
    { id: 'olive', name: 'OLIVE', skin: 0xc49262, skinD: 0xa87648, skinL: 0xd4a574, blush: 0xc47a68 },
    { id: 'brown', name: 'BROWN', skin: 0x8d5a3c, skinD: 0x734830, skinL: 0xa06a4a, blush: 0xa06050 },
    { id: 'deep', name: 'DEEP', skin: 0x5c3a2a, skinD: 0x4a2e22, skinL: 0x6e4834, blush: 0x7a4038 },
  ],
  hair: [
    { id: 'brown', name: 'BROWN', hair: 0x4b2b18, hair2: 0x623b21, brow: 0x3a1f10 },
    { id: 'black', name: 'BLACK', hair: 0x1c140f, hair2: 0x2a1d16, brow: 0x120e0c },
    { id: 'blonde', name: 'BLONDE', hair: 0xe6c56a, hair2: 0xf0d48a, brow: 0x8a6a30 },
    { id: 'auburn', name: 'AUBURN', hair: 0x8a3a22, hair2: 0xa84830, brow: 0x5c2414 },
    { id: 'purple', name: 'PURPLE', hair: 0x5a3a78, hair2: 0x6e4c90, brow: 0x3a2458 },
  ],
  hat: [
    { id: 'green', name: 'GREEN', hat: [0x4f6d30, 0x5a7a37, 0x445f29], band: 0x2f4420, brim: [0x6a8a3a, 0x628236, 0x73943f] },
    { id: 'black', name: 'BLACK', hat: [0x2a2e28, 0x343832, 0x22261f], band: 0x1a1c18, brim: [0x3a3e38, 0x2e322c, 0x484c46] },
    { id: 'tan', name: 'TAN', hat: [0xc4a36a, 0xb08c52, 0xd4b47a], band: 0x6e5030, brim: [0xd4b47a, 0xc4a36a, 0xe0c48a] },
    { id: 'purple', name: 'PURPLE', hat: [0x5a3d78, 0x6a4c8a, 0x4a3068], band: 0x2e1e40, brim: [0x7a5c9a, 0x6a4c8a, 0x8a6caa] },
    { id: 'red', name: 'RED', hat: [0x8e2e2e, 0xa33a38, 0x742424], band: 0x3a1414, brim: [0xb24a44, 0x8e2e2e, 0xc45a52] },
  ],
  shirt: [
    { id: 'red', name: 'RED', a: 0xb22e2e, b: 0x7f1f22, c: 0x36482b, cuff: 0x9a2428, cuffD: 0x6a1a1c },
    { id: 'blue', name: 'BLUE', a: 0x2e4e8a, b: 0x1e345f, c: 0x2a3a28, cuff: 0x3a62a4, cuffD: 0x1e345f },
    { id: 'gold', name: 'GOLD', a: 0xc4922e, b: 0x8a6818, c: 0x3a3a24, cuff: 0xd4a84a, cuffD: 0x8a6818 },
    { id: 'purple', name: 'PURPLE', a: 0x6a3a8a, b: 0x4a2864, c: 0x2a2438, cuff: 0x7a4a9a, cuffD: 0x4a2864 },
    { id: 'forest', name: 'FOREST', a: 0x2f6a3a, b: 0x1e4a28, c: 0x24301c, cuff: 0x3a7a48, cuffD: 0x1e4a28 },
  ],
  overalls: [
    { id: 'green', name: 'GREEN', green: [0x4a6b30, 0x56783a, 0x425f2b], greenD: 0x37501f, cuff: 0x6b8f45, pocket: 0x34491f },
    { id: 'denim', name: 'DENIM', green: [0x3a5278, 0x466088, 0x2e4468], greenD: 0x243450, cuff: 0x5a7090, pocket: 0x243450 },
    { id: 'brown', name: 'BROWN', green: [0x6e4a30, 0x7c5838, 0x5c3e28], greenD: 0x3e2a1c, cuff: 0x8a6848, pocket: 0x4a3424 },
    { id: 'black', name: 'BLACK', green: [0x2c3030, 0x383c3c, 0x222626], greenD: 0x161818, cuff: 0x4a5050, pocket: 0x1c2020 },
  ],
  boots: [
    { id: 'brown', name: 'BROWN', boot: [0x7c4b27, 0x6e411f, 0x8a5730], bootD: 0x4d2e17, sole: 0x362213, lace: 0xc9a46a },
    { id: 'black', name: 'BLACK', boot: [0x2a2a2a, 0x222222, 0x343434], bootD: 0x141414, sole: 0x101010, lace: 0xc9c2b0 },
    { id: 'red', name: 'RED', boot: [0x8a2e2e, 0x742424, 0x9a3a38], bootD: 0x4a1616, sole: 0x2a1010, lace: 0xf0e0c0 },
  ],
};

let shirtA = 0xb22e2e;
let shirtB = 0x7f1f22;
let shirtC = 0x36482b;
let cuffA = 0x9a2428;
let cuffD = 0x6a1a1c;


function plaid(x, y, z) {
  const h = x + z;
  const a = (((Math.floor(h / 2) % 3) + 3) % 3);
  const b = (((Math.floor(y / 2) % 3) + 3) % 3);
  if (a === 0 && b === 0) return shirtC;
  if (a === 0 || b === 0) return shirtB;
  return shirtA;
}

function lookOption(key, id) {
  return LOOK_OPTIONS[key].find((o) => o.id === id) || LOOK_OPTIONS[key][0];
}

export function normalizeLook(look) {
  const out = { ...DEFAULT_LOOK };
  if (!look) return out;
  for (const { key } of LOOK_KEYS) {
    if (LOOK_OPTIONS[key].some((o) => o.id === look[key])) out[key] = look[key];
  }
  return out;
}

function paintLook(look) {
  const currentLook = normalizeLook(look);
  const skin = lookOption('skin', currentLook.skin);
  const hair = lookOption('hair', currentLook.hair);
  const hat = lookOption('hat', currentLook.hat);
  const shirt = lookOption('shirt', currentLook.shirt);
  const overalls = lookOption('overalls', currentLook.overalls);
  const boots = lookOption('boots', currentLook.boots);
  C.skin = skin.skin;
  C.skinD = skin.skinD;
  C.skinL = skin.skinL;
  C.blush = skin.blush;
  C.hair = hair.hair;
  C.hair2 = hair.hair2;
  C.brow = hair.brow;
  C.greenD = overalls.greenD;
  C.cuff = overalls.cuff;
  C.pocket = overalls.pocket;
  C.hatBand = hat.band;
  C.bootD = boots.bootD;
  C.sole = boots.sole;
  C.lace = boots.lace;
  C.green.splice(0, C.green.length, ...overalls.green);
  C.hat.splice(0, C.hat.length, ...hat.hat);
  C.hatBrim.splice(0, C.hatBrim.length, ...hat.brim);
  C.boot.splice(0, C.boot.length, ...boots.boot);
  shirtA = shirt.a;
  shirtB = shirt.b;
  shirtC = shirt.c;
  cuffA = shirt.cuff;
  cuffD = shirt.cuffD;
  return { ...currentLook };
}

const LEAF_BIG = ['...XX...', 'X..XX..X', 'XX.XX.XX', '.XXXXXX.', 'X.XXXX.X', '..XXXX..', '...XX...'];
const LEAF_POCKET = ['..XX..', 'X.XX.X', 'XXXXXX', '.XXXX.', '..XX..'];

function buildLeg(side, part) {
  const x0 = side < 0 ? -6 : 1;
  const x1 = x0 + 5;
  const m = new VoxelModel();
  if (part === 'thigh') {
    m.box(x0, 7, -2, x1, 14, 3, greenFn, 0.02);
    return m;
  }
  const cx0 = side < 0 ? x0 - 1 : x0;
  const cx1 = side < 0 ? x1 : x1 + 1;
  if (part === 'knee') {
    m.box(cx0, 6, -3, cx1, 9, 4, (x, y) => y === 8 ? shade(C.cuff, 0.85) : C.cuff, 0.035);
    m.box(x0, 3, -2, x1, 6, 3, C.bootD, 0.02);
    m.box(x0, 5, 3, x1, 6, 4, C.lace, 0.02);
    return m;
  }
  const boot = (x, y, z) => pick(C.boot, x, y, z, 5);

  m.box(cx0, 1, -3, cx1, 5, 6, boot, 0.03);
  m.delBox(cx0, 4, 5, cx1, 5, 6);
  m.box(cx0, 1, 4, cx1, 4, 6, (x, y, z) => shade(pick(C.boot, x, y, z, 6), 1.14), 0.03);
  m.box(cx0, 0, -3, cx1, 1, 6, C.sole, 0.03);
  m.box(cx0, 1, -3, cx1, 2, -2, C.bootD, 0.02);
  m.box(cx0, 1, 3, cx1, 2, 6, C.bootD, 0.02);
  for (let z = 1; z < 5; z += 2) m.box(cx0 + 1, 4, z, cx1 - 1, 5, z + 1, C.lace, 0.02);
  // Contrasting welt, metal eyelets, and a reinforced leather toe.
  for (const x of [cx0, cx1 - 1]) {
    m.set(x, 4, 3, C.gold, 0);
    m.set(x, 4, 1, C.gold, 0);
  }
  for (let x = cx0 + 1; x < cx1 - 1; x++) {
    m.set(x, 3, 5, shade(C.boot[0], 1.27), 0.02);
    m.set(x, 1, 5, shade(C.boot[0], 0.85), 0.015);
  }
  return m;
}

function buildTorso() {
  const m = new VoxelModel();
  m.box(-6, 13, -3, 6, 25, 3, plaid, 0);
  m.box(-6, 13, -3, 6, 17, 3, greenFn, 0.02);
  m.box(-4, 17, 2, 4, 24, 4, greenFn, 0.02);
  m.box(-4, 17, -3, 4, 20, -2, greenFn, 0.02);
  for (const sx of [-4, 2]) {
    m.box(sx, 24, -3, sx + 2, 25, 4, C.green[1], 0.03);
    m.box(sx, 20, -3, sx + 2, 24, -2, C.green[1], 0.03);
    m.box(sx, 24, 3, sx + 2, 25, 4, C.green[1], 0.03);
  }
  // A stitched utility belt wraps around the bib and carries the tool pouch.
  m.box(-6, 14, -4, 6, 16, 4, C.bootD, 0.025);
  m.box(-2, 14, 4, 2, 16, 5, C.gold, 0.01);
  m.box(-1, 14, 5, 1, 15, 6, C.bootD, 0.01);
  m.box(3, 12, 3, 6, 16, 5, C.boot[0], 0.025);
  m.box(3, 15, 5, 6, 16, 6, C.lace, 0);
  m.set(4, 14, 5, C.gold, 0);
  for (const x of [-5, 4]) {
    m.box(x, 13, -5, x + 1, 17, -4, C.cuff, 0.02);
    m.set(x, 15, -5, C.gold, 0);
  }
  m.box(-3, 17, 4, 3, 22, 5, C.pocket, 0.03);
  for (let r = 0; r < LEAF_POCKET.length; r++)
    for (let c = 0; c < 6; c++)
      if (LEAF_POCKET[r][c] === 'X') m.set(c - 3, 21 - r, 4, r === 0 || c === 0 || c === 5 ? 0x86bf4e : 0xa8dc6a, 0.03);
  m.box(-4, 22, 4, -2, 24, 5, C.gold, 0.03);
  m.box(2, 22, 4, 4, 24, 5, C.gold, 0.03);
  m.set(-3, 23, 5, shade(C.gold, 1.2), 0);
  m.set(2, 23, 5, shade(C.gold, 1.2), 0);
  m.box(-3, 25, -3, 3, 26, 3, (x, y, z) => shade(plaid(x, y, z), 1.0), 0);
  m.delBox(-2, 25, -2, 2, 26, 2);
  m.delBox(-1, 25, 2, 1, 26, 3);
  m.box(-1, 24, 2, 1, 25, 3, C.skinD, 0.02);
  // Saddle leather field pack, double straps and a rolled canvas blanket.
  m.box(-5, 15, -8, 5, 23, -3, 0x713818, 0.04);
  m.box(-4, 14, -8, 4, 15, -4, 0x492217, 0.02);
  m.box(-5, 19, -9, 5, 22, -7, 0xb25b29, 0.04);
  m.box(-4, 18, -9, 4, 19, -8, 0xda8741, 0.02);
  m.box(-2, 15, -9, 2, 18, -8, 0x984623, 0.02);
  m.box(-1, 17, -10, 1, 18, -9, C.gold);
  for (const x of [-4, 3]) {
    m.box(x, 15, -10, x+1, 22, -8, 0x512317);
    m.box(x, 17, -11, x+1, 19, -9, 0xffbb4e);
    m.box(x, 22, -4, x+1, 25, -3, 0x85401f);
    m.set(x, 24, -4, C.gold);
  }
  for (let y = 21; y < 25; y++) for (let z = -9; z < -5; z++) {
    const r = Math.hypot(y-22.5, z+7.5);
    if (r > 2) continue;
    m.box(-6, y, z, 6, y+1, z+1, x =>
      x === -4 || x === 3 ? 0x663019 : r < 1 ? 0x795531 : y === 24 ? 0xffdc90 : 0xdca45b, 0.025);
  }
  return m;
}

function buildHead() {
  const m = new VoxelModel();
  m.box(-2, 24, -2, 2, 26, 2, C.skinD, 0.03);
  m.box(-7, 26, -6, 7, 41, 6, (x, y, z) => (y === 26 ? C.skinD : C.skin), 0.025);
  m.box(-8, 29, -1, -7, 34, 3, C.skinD, 0.02);
  m.box(7, 29, -1, 8, 34, 3, C.skinD, 0.02);
  m.box(-8, 30, 0, -7, 33, 2, shade(C.skinD, 0.85), 0);
  m.box(7, 30, 0, 8, 33, 2, shade(C.skinD, 0.85), 0);
  m.box(-6, 28, 5, -4, 31, 6, C.blush, 0.03);
  m.box(4, 28, 5, 6, 31, 6, C.blush, 0.03);
  m.box(-7, 28, -6, 7, 36, -3, (x, y, z) => pick([C.hair, C.hair2], x, y, z, 7), 0.05);
  m.box(-7, 31, -6, -5, 38, 2, (x, y, z) => pick([C.hair, C.hair2], x, y, z, 8), 0.05);
  m.box(5, 31, -6, 7, 38, 2, (x, y, z) => pick([C.hair, C.hair2], x, y, z, 9), 0.05);
  m.box(-7, 36, -6, 7, 41, 6, (x, y, z) => pick([C.hair, C.hair2], x, y, z, 10), 0.05);
  m.box(-7, 35, 2, 7, 36, 6, (x, y, z) => pick([C.hair, C.hair2], x, y, z, 12), 0.05);
  for (const x of [-7, -4, -3, 0, 3, 6]) m.box(x, 34, 3, x + 1, 35, 6, C.hair, 0.05);
  // Stagger the curls at the nape, temples and fringe.
  for (let x = -7; x < 7; x += 2) {
    const low = 27 + Math.abs(x+1)%3;
    m.box(x, low, -7, x+2, 39, -5, C.hair, 0.045);
    m.box(x, low+1, -7, x+1, 36, -6, C.hair2, 0.03);
  }
  for (const x of [-8, 6]) {
    m.box(x, 33, -4, x+2, 39, 4, C.hair, 0.04);
    m.box(x, 31, 3, x+2, 38, 5, C.hair2, 0.04);
  }
  m.box(-7, 36, 6, 7, 39, 7, C.hair, 0.04);
  m.box(-6, 35, 6, -5, 38, 7, C.hair2, 0.025);
  m.box(0, 34, 6, 1, 37, 7, C.hair2, 0.025);
  m.box(-1, 30, 6, 1, 32, 7, C.skinD, 0.03);
  m.set(-1, 30, 6, shade(C.skinD, 0.9), 0);
  m.set(0, 30, 6, shade(C.skinD, 0.9), 0);
  const eye = (x0) => {
    for (let c = 0; c < 4; c++) {
      m.set(x0 + c, 33, 5, 0x2a2118, 0);
      const white = c === 0 || c === 3;
      m.set(x0 + c, 32, 5, white ? 0xfdfdf8 : c === 1 ? 0x2f8a3a : 0x2a7a35, 0);
      m.set(x0 + c, 31, 5, white ? 0xf0f0e8 : c === 1 ? 0x3d9d47 : 0x359042, 0);
    }
  };
  eye(-5);
  eye(1);
  m.set(-4, 32, 5, 0x14260f, 0);
  m.set(2, 32, 5, 0x14260f, 0);
  for (const x of [-4, 2]) {
    m.set(x, 31, 5, 0x153527, 0);
    m.set(x + 1, 31, 5, 0x63c684, 0);
  }
  for (const x of [-6, 4]) {
    m.set(x, 30, 5, shade(C.blush, 0.82), 0);
    m.set(x + 1, 29, 5, shade(C.blush, 0.85), 0);
  }
  const browY = [34, 35, 35, 35, 34];
  for (let i = 0; i < 5; i++) {
    m.set(-5 + i, browY[i], 6, C.brow, 0.03);
    m.set(1 + i, browY[4 - i], 6, C.brow, 0.03);
    m.set(-5 + i, 34, 6, C.brow, 0.03);
    m.set(1 + i, 34, 6, C.brow, 0.03);
  }
  const mouthCells = [];
  for (let x = -4; x < 4; x++) mouthCells.push([x, 28]);
  for (let x = -3; x < 3; x++) mouthCells.push([x, 27]);
  mouthCells.push([-4, 29], [3, 29]);
  for (const [x, y] of mouthCells) {
    m.del(x, y, 5);
    m.set(x, y, 4, C.skinD, 0);
  }
  const lip = 0x6a2424;
  for (let x = -3; x < 3; x++) m.set(x, 28, 4, C.teeth, 0);
  m.set(-4, 28, 4, lip, 0);
  m.set(3, 28, 4, lip, 0);
  m.set(-4, 29, 4, lip, 0);
  m.set(3, 29, 4, lip, 0);
  m.set(-3, 27, 4, lip, 0);
  m.set(2, 27, 4, lip, 0);
  for (let x = -2; x < 2; x++) m.set(x, 27, 4, C.tongue, 0);
  m.set(-1, 27, 4, shade(C.tongue, 1.1), 0);
  m.set(0, 27, 4, shade(C.tongue, 1.1), 0);
  buildHat(m);
  return m;
}

function buildHat(m) {
  const brimTop = (x, z) => pick(C.hatBrim, x, 0, z, 21);
  for (let x = -12; x <= 11; x++)
    for (let z = -12; z <= 11; z++) {
      const r = Math.hypot(x + 0.5, z + 0.5);
      const R = z >= 0 ? 11.5 : 12;
      if (r > R) continue;
      if (r > R - 2.5) {
        m.set(x, 39, z, shade(brimTop(x, z), 0.62), 0.03);
        m.set(x, 40, z, r > R - 0.85 ? shade(C.hatBrim[1], 0.72) : brimTop(x, z), 0.025);
      } else {
        m.set(x, 40, z, shade(brimTop(x, z), 0.8), 0.03);
        m.set(x, 41, z, brimTop(x, z), 0.03);
      }
    }
  const hf = [8.3, 8.3, 8.3, 8.1, 7.7, 7.1, 6.1, 4.8];
  const inCrown = (x, y, z) => {
    const h = hf[y - 41];
    return Math.pow(Math.abs(x + 0.5), 3) + Math.pow(Math.abs(z + 0.5), 3) <= Math.pow(h, 3);
  };
  for (let y = 41; y <= 48; y++)
    for (let x = -9; x <= 8; x++)
      for (let z = -9; z <= 8; z++) {
        if (!inCrown(x, y, z)) continue;
        const outer = !inCrown(x + 1, y, z) || !inCrown(x - 1, y, z) || !inCrown(x, y, z + 1) || !inCrown(x, y, z - 1) || y === 48;
        let col;
        if (y <= 42) col = shade(C.hatBand, 0.92 + hash3(x, y, z, 2) * 0.2);
        else if (y === 43) col = ((x+z)&1) ? 0xa75825 : 0xce7831;
        else col = shade(C.hat[0], 1 + (hash3(x,y,z,31)-0.5)*0.12);
        if (y >= 47 && outer) col = shade(col, 1.12);
        m.set(x, y, z, col, 0.03);
      }
  // Top button, radial seams and a pair of brass ventilation eyelets.
  m.box(-1, 49, -1, 1, 50, 1, C.hatBand, 0.02);
  for (let x = -8; x <= 7; x++) for (let z = -8; z <= 7; z++) {
    if (Math.abs(x + 0.5) !== Math.abs(z + 0.5)) continue;
    for (let y = 48; y >= 43; y--) {
      if (!inCrown(x, y, z)) continue;
      m.set(x, y, z, shade(C.hat[1], 0.8), 0.02);
      break;
    }
  }
  for (const x of [-8, 7]) for (const z of [-3, 2]) m.set(x, 44, z, C.gold, 0.01);
  // A tucked daisy and two leaves break up the crown silhouette.
  m.box(-9, 42, 3, -7, 47, 4, 0x49782f);
  m.box(-11, 44, 3, -9, 46, 4, 0x85b633);
  m.set(-11, 46, 3, 0xb5df51);
  m.box(-10, 45, 4, -8, 51, 5, 0xfff4cc);
  m.box(-12, 47, 4, -6, 49, 5, 0xfff4cc);
  m.box(-10, 47, 3, -8, 49, 6, 0xffb21e);
  m.set(-10, 48, 5, 0xffdc55);
  const LEAF6 = ['...XX...', 'X..XX..X', 'XX.XX.XX', '.XXXXXX.', '..XXXX..', '...XX...'];
  for (let r = 0; r < LEAF6.length; r++) {
    const y = 47 - r;
    for (let c = 0; c < 8; c++) {
      if (LEAF6[r][c] !== 'X') continue;
      const x = c - 4;
      let zf = 9;
      while (zf > -9 && !inCrown(x, y, zf)) zf--;
      m.set(x, y, zf + 1, r === 5 ? C.leafD : c === 0 || c === 7 || r === 0 ? 0xa4d56a : 0xb8e67c, 0.03);
    }
  }
}

function buildArm(side, lower) {
  const m = new VoxelModel();
  const x0 = side < 0 ? -10 : 6;
  const x1 = x0 + 4;
  const ox0 = side < 0 ? x0 - 1 : x0;
  const ox1 = side < 0 ? x1 : x1 + 1;
  if (!lower) {
    m.box(x0, 20, -2, x1, 25, 2, plaid, 0);
    m.box(ox0, 17, -3, ox1, 20, 3, (x, y, z) => (y === 17 ? cuffD : cuffA), 0.05);
    m.set(side < 0 ? ox0 : ox1-1, 18, 1, C.gold);
    return m;
  }
  m.box(x0, 13, -2, x1, 18, 2, C.skin, 0.025);
  m.box(ox0, 13, -2, ox1, 14, 3, C.bootD);
  m.set(side < 0 ? ox0 : ox1-1, 13, 1, C.gold);
  m.box(ox0, 9, -2, ox1, 13, 3, C.skin, 0.025);
  m.box(ox0, 9, 2, ox1, 13, 3, (x, y) => (y % 2 === 0 ? C.skinD : C.skin), 0.02);
  m.box(ox0, 9, -2, ox1, 10, 3, C.skinD, 0.02);
  const tx = side < 0 ? ox1 - 1 : ox0;
  m.box(tx, 11, 3, tx + 1, 13, 4, C.skinL, 0.02);
  return m;
}

export function createPlayer(look) {
  let outfit = paintLook(look);
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const S = CVS;

  const mk = (model, pivot, parent, parentPivot = [0, 0, 0], shadows = true) => {
    const g = new THREE.Group();
    g.position.set((pivot[0] - parentPivot[0]) * S, (pivot[1] - parentPivot[1]) * S, (pivot[2] - parentPivot[2]) * S);
    const mesh = toMesh(model, S, pivot, undefined, shadows);
    g.add(mesh);
    g.userData.mesh = mesh;
    g.userData.pivot = pivot;
    parent.add(g);
    return g;
  };

  function refill(group, model) {
    const mesh = group.userData.mesh;
    if (mesh) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    const next = toMesh(model, S, group.userData.pivot);
    group.add(next);
    group.userData.mesh = next;
  }

  const hipP = [0, 13, 0];
  const torso = mk(buildTorso(), hipP, rig);
  const head = mk(buildHead(), [0, 25, 0], torso, hipP);
  // Sub-voxel catchlights preserve the iris colour at character-menu zoom.
  const glints = new VoxelModel();
  for (const x of [-4, 2]) glints.box(x * 4 + 2, 31, 24, x * 4 + 4, 33, 25, 0xffffff, 0);
  const glintMesh = toMesh(glints, S / 4, [0, 0, 0], new THREE.MeshBasicMaterial({ color: 0xfffdf4 }), false);
  head.add(glintMesh);
  const lids = new VoxelModel();
  for (const x of [-5, 1]) {
    lids.box(x, 6, 6, x+4, 9, 7, 0xffffff);
    lids.box(x, 7, 6, x+4, 8, 7, 0x382117);
  }
  const eyelids = toMesh(lids, S, [0, 0, 0], new THREE.MeshLambertMaterial({ vertexColors: true, color: C.skin }), false);
  eyelids.scale.z = 0.89;
  eyelids.visible = false;
  head.add(eyelids);

  function limbs(side) {
    const x = side*3.5, a = side*8;
    const thigh = mk(buildLeg(side, 'thigh'), [x, 13, 0], rig);
    const knee = mk(buildLeg(side, 'knee'), [x, 8, 0], thigh, thigh.userData.pivot);
    const foot = mk(buildLeg(side, 'boot'), [x, 4, 0], knee, knee.userData.pivot);
    const arm = mk(buildArm(side, false), [a, 24, 0], torso, hipP);
    const elbow = mk(buildArm(side, true), [a, 17, 0], arm, arm.userData.pivot);
    foot.name = side < 0 ? 'Left boot' : 'Right boot';
    return { side, thigh, knee, foot, arm, elbow };
  }
  const left = limbs(-1), right = limbs(1);
  const tools = createHandTools(root, right.elbow, S);
  const state = { phase: 0, action: 0, kind: 'none', blend: 0, idle: 0, target: null };

  function playAction(kind, target = null) {
    state.action = 1;
    state.kind = kind;
    state.target = target;
  }

  function setLook(next) {
    outfit = paintLook(next);
    refill(torso, buildTorso());
    refill(head, buildHead());
    eyelids.material.color.setHex(C.skin);
    for (const { side, thigh, knee, foot, arm, elbow } of [left, right]) {
      refill(thigh, buildLeg(side, 'thigh'));
      refill(knee, buildLeg(side, 'knee'));
      refill(foot, buildLeg(side, 'boot'));
      refill(arm, buildArm(side, false));
      refill(elbow, buildArm(side, true));
    }
    return { ...outfit };
  }

  // Solve the two leg segments (5 and 4 voxels) from the desired ankle
  // position. Cancel their pitch at the boot to keep its sole on the path.
  function poseLeg({ thigh, knee, foot }, hip, z, lift) {
    const y = hip - 4 - lift;
    const bend = Math.acos(THREE.MathUtils.clamp((y*y + z*z - 41) / 40, -1, 1));
    thigh.position.y = hip*S;
    thigh.rotation.x = -Math.atan2(z, y) - Math.atan2(4*Math.sin(bend), 5 + 4*Math.cos(bend));
    knee.rotation.x = bend;
    foot.rotation.x = -thigh.rotation.x - bend + lift*0.045;
  }

  function update(dt, speed01 = 0) {
    state.idle += dt;
    state.action = Math.max(0, state.action - dt / 0.75);
    const t = 1 - state.action;
    const ease = THREE.MathUtils.smoothstep;
    const effort = ease(t, 0, 0.3) * (1 - ease(t, 0.62, 1));
    const water = state.kind === 'water', dig = state.kind === 'plant', cut = state.kind === 'harvest';
    const deep = dig || cut;
    const dip = effort * (dig ? 3.25 : cut ? 2.1 : 0.65);
    state.blend += (speed01 - state.blend) * Math.min(1, dt*14);
    const move = Math.min(1, state.blend) * (1 - effort);
    const run = ease(state.blend, 1, 1.5);
    state.phase += dt * (16 + run*4) * move;
    const stride = Math.sin(state.phase) * move;
    const step = stride*(5.2 + 1.35*run);
    const lift = Math.cos(state.phase) * Math.abs(Math.cos(state.phase)) * move * (2.3 + 1.2*run);
    const hip = 4 + Math.sqrt(81 - step*step) - dip - 0.12*move;
    poseLeg(left, hip, step, Math.max(0, lift));
    poseLeg(right, hip, -step, Math.max(0, -lift));

    const rest = (1 - move)*(1 - effort);
    const breath = Math.sin(state.idle*2.2)*rest;
    torso.position.y = hip*S + breath*0.012;
    torso.rotation.x = move*(0.09 + run*0.08) + effort*(dig ? 0.53 : cut ? 0.36 : 0.12);
    torso.rotation.y = -stride*0.12 - effort*(cut ? 0.28 : 0.12);
    torso.rotation.z = Math.cos(state.phase)*0.035*move - 0.035*effort;
    head.rotation.x = -torso.rotation.x*0.52 + breath*0.02 + effort*0.18;
    head.rotation.y = -torso.rotation.y*0.75 + Math.sin(state.idle*1.25)*0.13*rest;
    head.rotation.z = -torso.rotation.z + Math.sin(state.idle*1.6)*0.026*rest;
    const blink = state.idle % 4.65;
    eyelids.visible = (blink > 1.75 && blink < 1.86) || (blink > 4.36 && blink < 4.46);
    glintMesh.visible = !eyelids.visible;

    const swing = stride*(0.58 + 0.22*run);
    const flex = -0.14 - move*(0.2 + 0.42*run) - 0.04*breath;
    left.arm.rotation.x = swing - effort*(water ? -0.25 : deep ? 0.72 : 1.05);
    right.arm.rotation.x = -swing - effort*(water ? 0.91 : dig ? 0.96 : cut ? 0.89 : 1.28);
    left.arm.rotation.z = -0.09 - effort*(water ? 0.32 : 0.02);
    right.arm.rotation.z = 0.09 + effort*(water ? 0.17 : 0.02);
    left.elbow.rotation.x = flex - effort*(deep ? 0.27 : 0.16);
    right.elbow.rotation.x = flex - effort*(water ? 0.49 : dig ? 0.14 : 0.31);
    tools(state.kind, t, effort, torso.rotation.x + right.arm.rotation.x + right.elbow.rotation.x, state.target);
  }

  return { root, rig, update, playAction, head, torso, setLook, getLook: () => ({ ...outfit }) };
}
