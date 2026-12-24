import { finishDownstairs, finishLoft } from './interiors.js';
import * as THREE from 'three';
import { VoxelModel, hash3, mix, shade, toMesh, voxelMaterial } from './voxel.js';
import { plantMesh } from './living-plant.js';

export const WAREHOUSE_PRICE = 520;
export const SEED_PACK = { n: 4, cost: 16 };
export const UNLOCK = { mother: 80, tube: 70, vegWest: 140, vegCenter: 140, bed: 80 };
export { MOTA_PER_G } from './economy.js';

export function buildMotaToken() {
  const m = new VoxelModel();
  const R = 16;
  const rimColor = (ang) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const cyan = 0x2ee6d4;
    const blue = 0x3b8cff;
    const purple = 0x6a28e6;
    const violet = 0xb14bff;
    if (c >= 0) return mix(s >= 0 ? blue : violet, cyan, c);
    return mix(purple, s >= 0 ? blue : violet, Math.abs(s) * 0.85);
  };
  for (let x = -R - 1; x <= R + 1; x++) {
    for (let y = -R - 1; y <= R + 1; y++) {
      const d = Math.hypot(x, y);
      if (d > R + 0.4 || d < R - 2.7) continue;
      const col = rimColor(Math.atan2(x, y));
      m.set(x, y, -1, mix(col, 0x24105a, 0.4), 0.02);
      m.set(x, y, 0, col, 0.015);
    }
  }
  const glyphs = [
    [0b101, 0b111, 0b101],
    [0b111, 0b101, 0b101],
    [0b111, 0b010, 0b010],
    [0b010, 0b111, 0b101],
    [0b111, 0b101, 0b111],
    [0b110, 0b101, 0b011],
    [0b111, 0b100, 0b111],
    [0b101, 0b111, 0b010],
    [0b011, 0b101, 0b110],
    [0b111, 0b001, 0b111],
  ];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const rad = R - 1.25;
    const cx = Math.sin(ang) * rad;
    const cy = Math.cos(ang) * rad;
    const tx = Math.cos(ang);
    const ty = -Math.sin(ang);
    const rx = Math.sin(ang);
    const ry = Math.cos(ang);
    const glyph = glyphs[i % glyphs.length];
    const ink = mix(0x7af6ea, rimColor(ang), 0.22);
    glyph.forEach((bits, row) => {
      for (let col = 0; col < 3; col++) {
        if (!(bits & (1 << (2 - col)))) continue;
        const along = (col - 1) * 1.15;
        const out = (1 - row) * 1.15;
        const x = Math.round(cx + tx * along + rx * out);
        const y = Math.round(cy + ty * along + ry * out);
        if (Math.hypot(x, y) < R - 3.1) continue;
        m.set(x, y, 1, ink, 0);
      }
    });
  }
  const leafAt = (x, y, col) => {
    for (let z = 0; z <= 2; z++) m.set(x, y, z, z === 2 ? col : mix(col, 0x0d6b28, 0.5), 0.012);
  };
  const leaflet = (ang, len, girth) => {
    const dx = Math.sin(ang);
    const dy = Math.cos(ang);
    const px = Math.cos(ang);
    const py = -Math.sin(ang);
    for (let t = 0; t <= len; t += 0.25) {
      const u = t / len;
      if (t < 1.8) {
        leafAt(Math.round(dx * t), Math.round(dy * t) - 2, 0x2fbf45);
        continue;
      }
      const env = Math.sin(Math.PI * Math.pow((t - 1.2) / (len - 1.2), 0.85)) * girth;
      const tooth = Math.floor(t * 1.6) % 2 === 0 ? 0.45 : 1;
      const w = env * tooth;
      for (let s = -Math.ceil(w); s <= Math.ceil(w); s++) {
        if (Math.abs(s) > w + 0.05) continue;
        const x = Math.round(dx * t + px * s);
        const y = Math.round(dy * t + py * s) - 2;
        const vein = s === 0;
        const edge = Math.abs(s) >= w - 0.45;
        const tip = u > 0.86;
        const col = vein ? 0xb6f06a : tip ? 0x7ee85c : edge ? 0x157a30 : 0x2fbf48;
        leafAt(x, y, col);
      }
    }
  };
  [
    [0, 11.4, 1.55],
    [0.72, 9.4, 1.35],
    [-0.72, 9.4, 1.35],
    [1.28, 7.3, 1.15],
    [-1.28, 7.3, 1.15],
    [1.9, 5.1, 0.95],
    [-1.9, 5.1, 0.95],
  ].forEach(([ang, len, girth]) => leaflet(ang, len, girth));
  for (let y = -8; y <= 0; y++) leafAt(0, y, y < -5 ? 0x46d255 : 0x3dcf4c);
  return m;
}
export const WH = { x: 30, z: 0, hx: 7, hz: 5.5 };
export const HOUSE = {
  half: 16.45,
  back: -23.2,
  front: -14.4,
  walkX: 15.6,
  walkZ: -22.45,
};
export const LOFT = {
  y: 3.62,
  x0: -16.15,
  x1: 16.15,
  zFront: -14.5,
  zBack: -23.05,
};
export const STAIR = {
  x0: -16.02,
  x1: -14.22,
  z0: -19.15,
  z1: -15.05,
  y0: 0.75,
  y1: LOFT.y,
};
export const SUPPLIES = [
  { id: 'bd', name: 'BLUE DREAM', detail: '4 SEEDS · HYBRID · 9 WK', cost: 12, kind: 'seed', strain: 'bd', n: 4 },
  { id: 'gdp', name: 'GRANDDADDY PURPLE', detail: '4 SEEDS · INDICA · 9 WK', cost: 12, kind: 'seed', strain: 'gdp', n: 4 },
  { id: 'gc', name: 'GREEN CRACK', detail: '4 SEEDS · SATIVA · 8 WK', cost: 12, kind: 'seed', strain: 'gc', n: 4 },
  { id: 'gg', name: 'GORILLA GLUE #4', detail: '4 SEEDS · INDICA · 9.5 WK', cost: 14, kind: 'seed', strain: 'gg', n: 4 },
  { id: 'lis', name: 'LONG ISLAND SKUNK', detail: '4 SEEDS · HYBRID · 9 WK', cost: 12, kind: 'seed', strain: 'lis', n: 4 },
  { id: 'uw', name: 'UW PURPLE', detail: '4 SEEDS · INDICA · 8 WK', cost: 12, kind: 'seed', strain: 'uw', n: 4 },
  { id: 'bb', name: 'DJ SHORT BLUEBERRY', detail: '4 SEEDS · INDICA · 7.5 WK', cost: 14, kind: 'seed', strain: 'bb', n: 4 },
  { id: 'feed', name: 'NUTRIENTS', detail: 'FEEDS MOTHERS AND VEG', cost: 8, kind: 'nutrient', n: 1 },
  { id: 'cubes', name: 'ROOT CUBES', detail: '2 CUBES, SPEEDS TUBES', cost: 10, kind: 'cube', n: 2 },
];

export function stairHeightAt(z) {
  const t = (z - STAIR.z0) / (STAIR.z1 - STAIR.z0);
  const c = Math.min(1, Math.max(0, t));
  return STAIR.y0 + (STAIR.y1 - STAIR.y0) * c;
}

export function footOnStair(x, z, y = null) {
  if (!(x > STAIR.x0 + 0.14 && x < STAIR.x1 - 0.14 && z >= STAIR.z0 - 0.08 && z <= STAIR.z1 + 0.06)) return false;
  if (y == null) return true;
  return Math.abs(y - stairHeightAt(z)) < 0.9;
}

export function footOnLoft(x, z) {
  if (x <= LOFT.x0 + 0.12 || x >= LOFT.x1 - 0.12) return false;
  if (z >= LOFT.zFront - 0.05 || z <= LOFT.zBack + 0.08) return false;
  return !footOnStair(x, z);
}

const GLYPH = {
  M: ['10001', '11011', '10101', '10001', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  V: ['10001', '10001', '10001', '10001', '01010', '01010', '00100'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  W: ['10001', '10001', '10001', '10101', '10101', '01010', '01010'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function place(group, model, vs, x, y, z, rotY = 0, mat, shadows = true) {
  const mesh = toMesh(model, vs, [0, 0, 0], mat, shadows);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  group.add(mesh);
  return mesh;
}

function textSize(text, scale) {
  let w = 0;
  for (const ch of text) w += ((GLYPH[ch] || GLYPH[' '])[0].length + 1) * scale;
  return { w: w - scale, h: 7 * scale };
}

function paintFlat(m, text, cx, cz, y, scale, col) {
  const { w, h } = textSize(text, scale);
  let x = Math.round(cx - w / 2);
  const far = Math.round(cz - h / 2);
  for (const ch of text) {
    const g = GLYPH[ch] || GLYPH[' '];
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[0].length; c++) {
        if (g[r][c] !== '1') continue;
        for (let dz = 0; dz < scale; dz++)
          for (let dx = 0; dx < scale; dx++) m.set(x + c * scale + dx, y, far + r * scale + dz, col, 0.02);
      }
    }
    x += (g[0].length + 1) * scale;
  }
}

function paintWall(m, text, cx, cy, z, scale, col) {
  const { w, h } = textSize(text, scale);
  let x = Math.round(cx - w / 2);
  const top = Math.round(cy + h / 2);
  for (const ch of text) {
    const g = GLYPH[ch] || GLYPH[' '];
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[0].length; c++) {
        if (g[r][c] !== '1') continue;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) m.set(x + c * scale + dx, top - r * scale - dy, z, col, 0.02);
      }
    }
    x += (g[0].length + 1) * scale;
  }
}

// Keep the hinge at x=0 and the original 18 x 26 opening. Use a finer
// grid here so both the leading and the panes swing with the door.
export function buildHouseDoor() {
  const m = new VoxelModel();
  const oak = (x, y) => shade(0x874a2b, 0.87 + hash3(x, y >> 3, 0) * 0.28);
  m.box(0, 0, -2, 36, 52, 2, oak, 0.03);
  for (const x of [3, 19]) {
    m.box(x, 4, 2, x+14, 21, 3, 0x4c2e21);
    m.box(x+1, 5, 3, x+13, 20, 4, 0xc48446);
    m.box(x+2, 6, 3, x+12, 19, 4, 0x61371e);
    m.box(x+3, 7, 3, x+11, 18, 5, oak);
  }
  // A fanlight of amber glass over layered green hills.
  m.box(3, 24, 2, 33, 49, 3, 0x4a2c20);
  m.box(4, 25, 3, 32, 48, 4, 0xe2aa5a);
  m.box(5, 26, -2, 31, 47, 4, (x,y) => {
    const u = x - 17.5, v = y - 32;
    const r = Math.hypot(u, v);
    const hill = Math.round(1 + 2.5 * Math.sin(u * 0.25) - v);
    const lead = 0x233c43;
    if (hill >= 0) return hill === 0 || hill === 4 ? lead : hill < 4 ? 0x46b38c : 0x207568;
    if (r < 5.4) return r > 4.5 ? lead : 0xffdc72;
    const ray = Math.atan2(v, u) * 8 / Math.PI;
    if (Math.abs(ray - Math.round(ray)) * r < 1.12) return lead;
    return Math.floor(ray) % 2 ? mix(0xffbc5a, 0xec7249, r/19) : mix(0xffef95, 0xf39849, r/19);
  }, 0.025);
  m.box(1, 1, 2, 35, 3, 3, 0xc98c3e);
  m.box(29, 18, 4, 33, 25, 5, 0x4e3526);
  m.box(30, 19, 5, 32, 24, 6, 0xeeb64c);
  m.box(27, 22, 6, 32, 24, 7, 0xffd970);
  return m;
}

function buildPot(big) {
  const m = new VoxelModel();
  const r = big ? 7 : 5;
  const h = big ? 9 : 7;
  for (let y = 0; y < h + 3; y++) {
    const radius = y < 2 ? r + 2.5 : y < h ? r - 1 + y / h * 1.4 : r + 1.5;
    for (let x = -r - 3; x < r + 3; x++) for (let z = -r - 3; z < r + 3; z++) {
      const d = Math.hypot(x + 0.5,z + 0.5);
      if (d > radius) continue;
      const rim = y >= h;
      let col = y < 2 ? 0x61352b : rim ? 0xe99659 : y === h-2 ? 0x8c4636 : 0xb85e39;
      if (rim && d < r) col = hash3(x,y,z) > 0.84 ? 0x886340 : 0x412b21;
      if (y === 1 && d > r + 1) col = 0xb97746;
      m.set(x, y, z, col, 0.05);
    }
  }
  return m;
}

function buildLightStand() {
  const m = new VoxelModel();
  m.box(-2, 0, -2, 2, 4, 2, 0x3a4046, 0.03);
  m.box(-1, 4, -1, 1, 30, 1, 0x4a5450, 0.03);
  m.box(-12, 28, -3, 12, 32, 3, 0x241c14, 0.02);
  m.box(-10, 29, 2, 10, 31, 5, 0xfff6d0, 0.01);
  return m;
}

function buildChair() {
  const m = new VoxelModel();
  m.box(-3, 0, -3, -1, 6, -1, 0x5c4030, 0.03);
  m.box(1, 0, -3, 3, 6, -1, 0x5c4030, 0.03);
  m.box(-3, 0, 1, -1, 6, 3, 0x5c4030, 0.03);
  m.box(1, 0, 1, 3, 6, 3, 0x5c4030, 0.03);
  m.box(-5, 6, -5, 5, 9, 5, 0x7f4624, 0.02);
  m.box(-4,9,-4,4,11,4,0x297165);
  m.box(-5,9,-5,5,20,-3,0x784124);
  m.box(-4,11,-3,4,19,-2,0x389985);
  for (const x of [-3,2]) m.set(x,16,-2,0xeeb450);

  return m;
}

function buildShelf() {
  const m = new VoxelModel();
  m.box(-12, 0, -3, 12, 2, 3, 0x6b4428, 0.03);
  m.box(-12, 10, -3, 12, 12, 3, 0x6b4428, 0.03);
  m.box(-12, 20, -3, 12, 22, 3, 0x6b4428, 0.03);
  for (const x of [-12,10]) m.box(x,2,-3,x+2,20,3,0x513523);
  m.box(-11,2,-3,11,20,-2,0x374f47);
  for (let x=-10;x<10;x+=3) {
    m.box(x,22,-2,x+2,27+(x+10)%4,2,x%2 ? 0xbf5d3e : 0x5484a1);
    m.set(x,24,1,0xffdfa0);
  }
  addNutrientBottle(m, -10, 2, -2);
  m.box(-3, 2, -2, 3, 7, 2, 0xe9ba3e, 0.02);
  m.box(4, 2, -2, 10, 8, 2, 0x3a6ea8, 0.02);
  m.box(-8, 12, -2, -1, 18, 2, 0xc6f56a, 0.02);
  m.box(1, 12, -2, 8, 17, 2, 0xb33a32, 0.02);
  return m;
}

const TUBE_CUPS = 4;
const TUBE_SP = 22;

export function addRootCube(m, ox, oy, oz) {
  m.box(ox - 2, oy, oz - 2, ox + 3, oy + 3, oz + 3, 0x6a8f45, 0.02);
  m.delBox(ox - 1, oy + 1, oz - 1, ox + 2, oy + 3, oz + 2);
}

export function buildRootCube() {
  const m = new VoxelModel();
  addRootCube(m, 0, 0, 0);
  return m;
}

export function addNutrientBottle(m, ox, oy, oz) {
  m.box(ox, oy, oz, ox + 6, oy + 6, oz + 4, 0x3d8f6a, 0.02);
  m.box(ox + 2, oy + 6, oz + 1, ox + 4, oy + 8, oz + 3, 0x2f7f4a, 0.02);
}

export function buildNutrientBottle() {
  const m = new VoxelModel();
  addNutrientBottle(m, 0, 0, 0);
  return m;
}

function buildReservoir() {
  const m = new VoxelModel();
  m.box(-8, 0, -7, 8, 2, 7, 0x3a4046, 0.03);
  m.box(-9, 2, -8, 9, 12, 8, 0x2a3136, 0.03);
  m.box(-7, 8, -6, 7, 11, 6, 0x3ec6c0, 0.01);
  m.box(-8, 12, -7, 8, 14, 7, 0x1c2428, 0.02);
  m.delBox(-6, 12, -5, 6, 14, 5);
  m.box(-6, 11, -5, 6, 12, 5, 0x7ee8df, 0.01);
  m.box(3, 14, -3, 8, 20, 3, 0x4d565e, 0.03);
  m.box(4, 17, -1, 7, 19, 2, 0x93c85a, 0.01);
  m.box(8, 9, -2, 16, 12, 2, 0xd5dbd6, 0.02);
  return m;
}

function buildNftTube() {
  const m = new VoxelModel();
  const x0 = -((TUBE_CUPS * TUBE_SP) / 2);
  const x1 = -x0;
  const R = 4;
  const centers = [];
  for (let i = 0; i < TUBE_CUPS; i++) centers.push(Math.round(x0 + TUBE_SP / 2 + i * TUBE_SP));
  for (let x = x0; x < x1; x++) {
    for (let y = 0; y <= R * 2; y++) {
      for (let z = -R; z <= R; z++) {
        const dy = y - R;
        const d = Math.hypot(dy, z);
        if (d > R + 0.15 || d < R - 1.45) continue;
        const nearest = centers.reduce((n, cx) => Math.min(n, Math.abs(x - cx)), 99);
        if (dy > 1.4 && Math.abs(z) <= 1 && nearest < 3) continue;
        m.set(x, y, z, z > 1 ? 0xf7faf7 : 0xd0d6d1, 0.02);
      }
    }
    m.set(x, R - 2, 0, 0x3ec6c0, 0);
    m.set(x, R - 2, 1, 0x218f8a, 0);
  }
  m.box(x0 - 1, 1, -3, x0 + 2, R * 2 - 1, 4, 0xc5cbc6, 0.02);
  m.box(x1 - 2, 1, -3, x1 + 1, R * 2 - 1, 4, 0xc5cbc6, 0.02);
  for (const x of [x0 + 2, x1 - 4]) {
    m.box(x, 1, -4, x + 2, 8, 5, 0x308083, 0.02);
    m.box(x, 3, 5, x + 2, 6, 6, 0xe1ad57);
  }
  for (const cx of centers) {
    m.box(cx - 3, R * 2 - 1, -3, cx + 4, R * 2 + 2, 4, 0x1c2918, 0.03);
    addRootCube(m, cx, R * 2 + 1, 0);
    m.box(cx-4,4,4,cx+4,7,5,0x235266);
    m.box(cx-3,5,5,cx+2,6,6,0x5ef4d8);
    m.set(cx+3,5,5,0xffad50);
    for (const side of [-4,4]) m.box(cx+side,6,-3,cx+side+1,10,4,0x3d797d);
  }
  for (const lx of [x0 + 8, -2, x1 - 10]) m.box(lx, -5, -1, lx + 2, 1, 2, 0x8d9398, 0.03);
  return { model: m, centers };
}

function buildComputer() {
  const m = new VoxelModel();
  // Drawer pedestals, brass pulls and a green writing surface.
  for (const x of [-16, 8]) {
    m.box(x,0,-7,x+8,13,7,0x512b20);
    for (const y of [1,5,9]) {
      m.box(x,y,7,x+8,y+3,8,0xa65d30);
      m.box(x+3,y+1,8,x+5,y+2,9,0xf8c561);
    }
  }
  m.box(-18,13,-9,18,15,9,0xdd9353);
  m.box(-17,14,-8,17,15,8,0x245452);
  m.box(-4,15,-6,4,16,-1,0x1d2732);
  m.box(-1,16,-5,1,20,-3,0x71929a);
  m.box(-10,18,-6,10,30,-3,0x142532);
  m.box(-9,19,-3,9,29,-2,0x194159);
  m.box(-8,27,-2,8,28,-1,0x7be3d4);
  for (let i=0;i<5;i++) {
    const x=i*2-8;
    m.box(x,20,-2,x+1,21+[1,3,2,4,5][i],-1,0x69e6aa);
    m.box(3,20+i,-2,6+i%3,21+i,-1,i===4?0xffbe56:0x64a6b3);
  }
  m.box(-8,15,1,6,16,6,0x1c2726);
  for (let i=-7;i<6;i+=2) for (let j=2;j<6;j+=2) m.set(i,16,j,0xabc7bc);
  m.box(8,15,2,11,17,6,0xe7dac2);
  m.box(12,15,-7,16,25,-1,0x172b36);
  for (const y of [17,19,21,23]) m.box(13,y,-1,15,y+1,0,y===23?0xafff71:0x437075);
  m.box(-16,15,-7,-11,16,-2,0x965824);
  m.box(-14,16,-5,-13,27,-4,0xf0bb63);
  m.box(-17,25,-7,-10,28,-1,0x318366);
  m.box(-16,24,-6,-11,25,-2,0xffe280);
  m.box(-15,15,2,-11,19,6,0xffe3bc);
  m.box(-14,18,3,-12,19,5,0x612e20);
  m.box(-16,16,3,-15,18,5,0xffe3bc);
  return m;
}

function buildStairs() {
  const m = new VoxelModel();
  const vx = (n) => Math.round(n * 16);
  const x0 = vx(STAIR.x0);
  const x1 = vx(STAIR.x1);
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const zA = vx(STAIR.z0 + (STAIR.z1 - STAIR.z0) * t0);
    const zB = vx(STAIR.z0 + (STAIR.z1 - STAIR.z0) * t1);
    const top = vx(STAIR.y0 + (STAIR.y1 - STAIR.y0) * t1);
    const bot = Math.max(vx(0.7), top - 4);
    m.box(x0 + 2, bot, zA, x1 - 2, top, zB, i % 2 ? 0xd2b07a : 0xb88958, 0.03);
  }
  // Sloping rail, turned spindles and a brass strip at each tread.
  for (let i = 0; i < steps; i++) {
    const z = vx(STAIR.z0 + (STAIR.z1-STAIR.z0)*i/steps);
    const end = vx(STAIR.z0 + (STAIR.z1-STAIR.z0)*(i+1)/steps);
    const y = vx(STAIR.y0 + (STAIR.y1-STAIR.y0)*(i+1)/steps);
    m.box(x0+3,y-1,z,x1-3,y,z+1,0xe8b456);
    for (const x of [x0,x1-3]) {
      if (x !== x0 && z >= vx(-16.25)) continue;
      m.box(x,y-6,z,x+3,y+1,end,0x6a3a25);
      m.box(x,y,z,x+3,y+15,z+2,0xeed5ac);
      m.box(x,y+11,z,x+3,y+13,z+2,0xcd8a38);
      for (let j=z;j<end;j++) {
        const h = vx(stairHeightAt(j/16))+15;
        m.box(x,h-2,j,x+3,h+2,j+1,0x853e20);
      }
    }
  }
  return m;
}

function buildHouseInterior(group, colliders, cutaway) {
  const S = 16;
  const m = new VoxelModel();
  const vx = (n) => Math.round(n * S);
  const plaster = 0xe7dcc4;
  const trim = 0x2f4420;
  const plasterAt = (x, y, z) => {
    if (y < 16) return 0x6e5438;
    if (y > 46 && y < 50) return 0xcbb892;
    return hash3(x, y, z, 2) > 0.9 ? shade(plaster, 0.93) : plaster;
  };
  const zBack = HOUSE.back - 0.05;
  const zFront = -14.2;
  const xWest = -HOUSE.half + 0.1;
  const xEast = HOUSE.half - 0.1;
  const splitL = -5.48;
  const splitR = 5.32;
  const floor = (x0, x1, col) => {
    m.box(vx(x0), 8, vx(zBack), vx(x1), 12, vx(zFront), (x, y, z) => {
      if (x0 === splitL) {
        if (x % 16 === 0 || z % 16 === 0) return 0x829d9e;
        if (Math.abs(x) === 67 || z === -285) return 0x378787;
        return (Math.floor(x / 16) + Math.floor(z / 16)) & 1 ? col : 0xbad1ce;
      }
      if (z % 6 === 0 || (x + (Math.floor(z / 6) & 1) * 16) % 32 === 0) return shade(col, 0.72);
      return shade(col, 0.92 + hash3(x >> 5, 1, Math.floor(z / 6)) * 0.13);
    }, 0.025);
  };
  floor(xWest, splitL, 0x3f5c34);
  floor(splitL, splitR, 0xd5ddd4);
  floor(splitR, xEast, 0xc49a62);
  const wall = (x0, z0, x1, z1) => m.box(vx(x0), 12, vx(z0), vx(x1), vx(3.34), vx(z1), plasterAt, 0.03);
  wall(xWest, HOUSE.back - 0.2, xEast, zBack);
  wall(-HOUSE.half - 0.05, HOUSE.back - 0.2, xWest, -14.25);
  wall(xEast, HOUSE.back - 0.2, HOUSE.half + 0.05, -14.25);
  const divider = (x) => {
    wall(x, zBack, x + 0.28, -19.7);
    wall(x, -17.3, x + 0.28, -14.4);
    m.box(vx(x), vx(2.7), vx(zBack), vx(x + 0.28), vx(2.95), vx(-14.4), trim, 0.02);
    m.box(vx(x) - 2, 12, vx(-19.78), vx(x + 0.28) + 2, vx(2.5), vx(-19.52), 0x8d6844, 0.02);
    m.box(vx(x) - 2, 12, vx(-17.48), vx(x + 0.28) + 2, vx(2.5), vx(-17.22), 0x8d6844, 0.02);
  };
  divider(splitL);
  divider(splitR);
  for (const cx of [-11, 0, 11]) {
    const x = vx(cx);
    const z = vx(zBack);
    const accent = cx === 0 ? 0x31888e : 0x477159;
    m.box(x - 80, 14, z, x + 80, 17, z + 1, accent);
    m.box(x - 80, 47, z, x + 80, 49, z + 1, accent);
    for (const offset of [-74, 72]) m.box(x + offset, 15, z, x + offset + 3, 48, z + 2, 0x80624c);
  }
  // Recess the hydroponic trays into two dark service strips.
  for (const z of [-342, -306]) {
    m.box(-42, 11, z-8, 54, 12, z+8, 0x304854);
    for (const edge of [-8,7]) m.box(-42, 11, z+edge, 54, 12, z+edge+1, 0x45d5bd);
    for (let x = -40; x < 54; x += 4) m.box(x, 11, z-6, x+1, 12, z+6, 0x53707b);
  }
  // Equipment housings flank the rear sign. The viewing side stays open.
  for (const x of [-41, 27]) {
    m.box(x, 16, -372, x+14, 45, -369, 0x2e4d5c);
    m.box(x+1, 22, -369, x+13, 43, -368, 0x163342);
    for (let j = 0; j < 5; j++) {
      m.box(x+2, 24+3*j, -368, x+5+(j*7)%8, 25+3*j, -367, j===3 ? 0xecc771 : 0x72e5d4);
    }
    m.box(x+2, 17, -369, x+12, 19, -368, 0x7bbdc0);
  }
  // Feed pipes terminate at the ends of the two existing tube rows.
  m.box(-54, 15, -342, -52, 17, -306, 0x2c677a);
  for (const z of [-342, -307]) {
    m.box(-54, 15, z, -38, 17, z + 2, 0x388997);
    m.box(-47, 14, z - 1, -44, 19, z + 3, 0xc88849);
  }
  finishDownstairs(m, paintWall);
  place(group, m, 1 / S, 0, 0, 0);
  place(group, buildLightStand(), 1 / S, 6.35, 0.75, -16.35);

  const push = (r) => colliders.push(r);
  push({ x0: xWest, x1: xEast, z0: HOUSE.back - 0.25, z1: zBack });
  push({ x0: -HOUSE.half - 0.1, x1: xWest, z0: HOUSE.back - 0.2, z1: -14.3 });
  push({ x0: xEast, x1: HOUSE.half + 0.1, z0: HOUSE.back - 0.2, z1: -14.3 });
  push({ x0: xWest, x1: -1.2, z0: -14.48, z1: -13.92 });
  push({ x0: 1.2, x1: xEast, z0: -14.48, z1: -13.92 });
  for (const x0 of [splitL, splitR]) {
    push({ x0, x1: x0 + 0.28, z0: zBack, z1: -19.7, floor: 0 });
    push({ x0, x1: x0 + 0.28, z0: -17.3, z1: -14.4, floor: 0 });
  }

  const door = new THREE.Group();
  door.add(toMesh(buildHouseDoor(), 1 / 16));
  door.position.set(-9 / 8, 0.75, -13.9);
  group.add(door);

  const potBig = buildPot(true);
  const potSm = buildPot(false);
  place(group, buildReservoir(), 1 / 16, -3.85, 0.75, -20.2);
  push({ x0: -4.45, x1: -3.15, z0: -20.75, z1: -19.6 });

  const mothers = [
    { x: -13.7, z: -21.55 },
    { x: -8.15, z: -21.55 },
  ].map((mom, i) => {
    place(group, potBig, 1 / 14, mom.x, 0.75, mom.z);
    const plant = plantMesh(0, 'bd');
    plant.position.set(mom.x, 0.75 + 0.78, mom.z);
    plant.scale.setScalar(0.55);
    plant.visible = false;
    plant.castShadow = true;
    group.add(plant);
    return { ...mom, state: 'empty', strain: null, stage: 0, prog: 0, water: 1, cool: 0, plant, locked: i === 0 };
  });

  const tube = buildNftTube();
  const tubeGeo = tube.model.build(1 / 16);
  const tubeY = 0.75 + 5 / 16;
  const trays = [-21.35, -19.15].flatMap((z, row) => {
    const mesh = new THREE.Mesh(tubeGeo, voxelMaterial);
    mesh.position.set(0.35, tubeY, z);
    mesh.castShadow = true;
    group.add(mesh);
    return tube.centers.map((cx) => {
      const x = 0.35 + cx / 16;
      const plant = plantMesh(0, 'bd');
      plant.position.set(x, tubeY + 0.72, z);
      plant.scale.setScalar(0.48);
      plant.visible = false;
      plant.castShadow = true;
      group.add(plant);
      return { x, z, state: 'empty', t: 0, strain: null, plant, locked: row === 0 };
    });
  });

  const vegSpots = [
    [8.15, -21.55],
    [13.7, -21.55],
    [8.15, -18.85],
    [13.7, -18.85],
  ].map(([x, z]) => addVegPot(group, potSm, x, z, 0.75));

  place(group, buildStairs(), 1 / S, 0, 0, 0);
  push({ x0: STAIR.x0 - 0.02, x1: STAIR.x0 + 0.18, z0: STAIR.z0, z1: STAIR.z1 });
  push({ x0: STAIR.x1 - 0.18, x1: STAIR.x1 + 0.02, z0: STAIR.z0, z1: -16.25 });
  push({ x0: STAIR.x0 + 0.18, x1: STAIR.x1 - 0.18, z0: -16.9, z1: STAIR.z1, floor: 0 });
  const loft = buildLoft(group, push);
  vegSpots.push(...loft.veg);

  return {
    roof: cutaway.roof,
    facade: cutaway.facade,
    door,
    open: false,
    doorBlock: { x0: -1.15, x1: 1.2, z0: -14.25, z1: -13.72 },
    mothers,
    trays,
    veg: vegSpots,
    upper: loft.upper,
    computer: loft.computer,
    breeder: loft.breeder,
    loftY: LOFT.y,
    mother2: false,
    tube2: false,
    vegWest: false,
    vegCenter: false,
    onStair: footOnStair,
    onLoft: footOnLoft,
    stairHeight: stairHeightAt,
    contains(x, z) {
      return x > -HOUSE.half + 0.4 && x < HOUSE.half - 0.4 && z < -14.25 && z > HOUSE.back + 0.32;
    },
  };
}

function addVegPot(parent, pot, x, z, y) {
  place(parent, pot, 1 / 15, x, y, z);
  const plant = plantMesh(2, 'bd');
  plant.position.set(x, y + 0.62, z);
  plant.scale.setScalar(0.78);
  plant.visible = false;
  plant.castShadow = true;
  parent.add(plant);
  return { x, z, y, up: y > 2, state: 'empty', t: 0, strain: null, plant };
}

function buildLoft(group, push) {
  const upper = new THREE.Group();
  upper.visible = false;
  group.add(upper);
  const S = 16;
  const m = new VoxelModel();
  const vx = (n) => Math.round(n * S);
  const y0 = vx(3.36);
  const y1 = vx(LOFT.y);
  const x0 = vx(LOFT.x0);
  const x1 = vx(LOFT.x1);
  const z0 = vx(LOFT.zBack);
  const z1 = vx(LOFT.zFront);
  const splitL = vx(-5.48);
  const splitR = vx(5.32);
  m.box(x0, y0, z0, x1, y1, z1, (x, y, z) => {
    if (y === y0) return 0xe4d8c0;
    const tile = (Math.floor(x / 8) + Math.floor(z / 8)) % 2;
    if (x < splitL) return tile ? 0xc49a62 : 0xb58850;
    if (x < splitR) {
      if (x % 16 === 0 || z % 16 === 0) return 0x405763;
      if (Math.abs(x) === 65 || z === -284) return 0x74bfb2;
      return tile ? 0x59737f : 0x607e86;
    }
    const plank = Math.floor(x / 4);
    return plank % 2 ? 0x8d6a45 : 0xa88358;
  }, 0.04);
  m.delBox(vx(STAIR.x0 - 0.04), y0 - 2, vx(STAIR.z0), vx(STAIR.x1 + 0.04), y1 + 2, vx(STAIR.z1 + 0.05));
  const wallTop = y1 + vx(2.2);
  const plasterAt = (x, y, z) => {
    if (y < y1 + 4) return 0x6e5438;
    if (y > wallTop - 6) return 0xcbb892;
    return hash3(x, y, z, 2) > 0.9 ? shade(0xe7dcc4, 0.93) : 0xe7dcc4;
  };
  const door0 = vx(-19.7);
  const door1 = vx(-17.3);
  const divider = (x) => {
    m.box(x, y1, z0, x + 4, wallTop, door0, plasterAt, 0.03);
    m.box(x, y1, door1, x + 4, wallTop, z1, plasterAt, 0.03);
    m.box(x, wallTop - 4, door0, x + 4, wallTop, door1, 0x2f4420, 0.02);
    m.box(x - 2, y1, door0 - 3, x + 6, y1 + vx(1.7), door0, 0x8d6844, 0.02);
    m.box(x - 2, y1, door1, x + 6, y1 + vx(1.7), door1 + 3, 0x8d6844, 0.02);
  };
  divider(splitL);
  divider(splitR);
  const edge = (xa, za, xb, zb) => m.box(xa, y1, za, xb, wallTop, zb, plasterAt, 0.03);
  edge(x0, z0, x1, z0 + 5);
  edge(x0, z0, x0 + 5, z1);
  edge(x1 - 5, z0, x1, z1);
  edge(x0, z1 - 5, x1, z1);
  // Lab supply cabinets and a backlit wall panel, clear of the central bench.
  for (const x of [-72, 40]) {
    m.box(x, y1 + 1, z0 + 5, x + 32, y1 + 15, z0 + 12, 0x233d4b);
    m.box(x - 1, y1 + 15, z0 + 5, x + 33, y1 + 17, z0 + 13, 0xc2e3d8);
    for (let i = 0; i < 3; i++) {
      const left = x + 1 + i * 10;
      m.box(left, y1 + 3, z0 + 12, left + 9, y1 + 14, z0 + 13, 0x527982);
      m.box(left + 3, y1 + 11, z0 + 13, left + 6, y1 + 12, z0 + 14, 0xd1deda);
      m.box(left + 2, y1 + 17, z0 + 7, left + 6, y1 + 22 + i, z0 + 11, [0x69c4a1, 0xb698d8, 0xe3aa64][i]);
      m.box(left + 3, y1 + 22 + i, z0 + 8, left + 5, y1 + 24 + i, z0 + 10, 0xe9e7d1);
    }
  }
  m.box(-37, y1 + 6, z0 + 5, 37, y1 + 30, z0 + 6, 0x172e3b);
  for (let x = -34; x < 34; x++) {
    const h = Math.round(7 * Math.sin(x * 0.19));
    if (x % 3 === 0) m.box(x, y1 + 18 - Math.abs(h), z0 + 6, x + 1, y1 + 19 + Math.abs(h), z0 + 7, 0x639799);
    m.box(x, y1 + 18 + h, z0 + 6, x + 1, y1 + 20 + h, z0 + 7, 0x76f8cc);
    m.box(x, y1 + 18 - h, z0 + 6, x + 1, y1 + 20 - h, z0 + 7, 0xd2a2fc);
  }
  // Lab stations use violet and mint bands matching the helix on the wall.
  for (const side of [-1, 1]) {
    const cx = side * 42;
    const accent = side < 0 ? 0x65dccc : 0xc497ed;
    for (const cz of [-345, -302]) {
      for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
        const radius = Math.max(Math.abs(i), Math.abs(j), (Math.abs(i) + Math.abs(j)) * 0.68);
        if (radius > 14) continue;
        const col = radius < 10 ? 0x20313f : radius < 11 ? 0x9bbac1
          : radius < 13 ? 0x294350 : Math.abs(i*j) > 56 ? accent : 0x3a5b6c;
        m.set(cx+i, y1-1, cz+j, col, 0.01);
      }
      for (const d of [-11,11]) m.box(cx+d-1,y1-1,cz-2,cx+d+1,y1,cz+3,accent);
    }
    for (let z = -355; z < -279; z++) {
      m.set(side*61, y1-1, z, 0x20303a);
      m.set(side*62, y1-1, z, z%12 ? accent : 0x1e3442);
    }
    m.box(cx-2,y1+1,z0+5,cx+2,y1+34,z0+7,0x182e40);
    m.box(cx-1,y1+19,z0+7,cx+1,y1+32,z0+8,accent);
  }
  finishLoft(m, paintWall);
  paintFlat(m, 'BREED', vx(0), vx(-16.15), y1, 2, 0xc6f56a);
  place(upper, m, 1 / S, 0, 0, 0);

  const pot = buildPot(false);
  const veg = [
    [-13.2, -21.7],
    [-8.5, -21.7],
    [-13.2, -20.05],
    [-8.5, -20.05],
    [-2.6, -21.55],
    [2.6, -21.55],
    [-2.6, -18.85],
    [2.6, -18.85],
  ].map(([x, z]) => {
    const spot = addVegPot(upper, pot, x, z, LOFT.y);
    spot.room = x < -5.4 ? 'west' : 'center';
    return spot;
  });
  place(upper, buildLightStand(), 1 / S, -6.3, LOFT.y, -16.45);
  place(upper, buildLightStand(), 1 / S, 4.4, LOFT.y, -16.45);


  const computer = { x: 11.6, z: -20.15, floorY: LOFT.y };
  place(upper, buildComputer(), 1 / S, computer.x, LOFT.y, -21.35);
  const breeder = { x: 0, z: -16.25, floorY: LOFT.y };
  const labBench = new VoxelModel();
  labBench.box(-20, 0, -8, 20, 13, 8, (x, y) => (y % 4 === 0 ? 0x6e5030 : 0x8a5e36), 0.03);
  labBench.box(-22, 13, -10, 22, 16, 10, 0x3b5140, 0.02);
  labBench.box(-12, 16, -7, 12, 25, -5, 0x243b35, 0.02);
  labBench.box(-10, 17, -5, 10, 24, -4, 0x102b41, 0.01);
  for (let u = -9; u <= 9; u++) {
    labBench.set(u, 20+Math.round(2*Math.sin(u*0.5)), -4, 0x6cfae1, 0);
    labBench.set(u, 20-Math.round(2*Math.sin(u*0.5)), -4, 0xe8a7ff, 0);
  }
  for (const side of [-1,1]) {
    const x = side*16;
    labBench.box(x-4,16,-1,x+5,18,5,0x293748);
    labBench.box(x-4,8,9,x+4,10,10,side<0 ? 0x6ef0dc : 0xd59dfa);
  }
  labBench.box(-3, 16, 0, 3, 19, 5, 0xc6f56a, 0.02);
  labBench.box(-21, 4, 8, 21, 14, 9, 0x16363d);
  paintWall(labBench, 'DNA', 0, 8, 9, 1, 0x97f1c4);
  for (const x of [-17, -13, 13, 17]) {
    labBench.box(x, 16, 1, x + 2, 23, 3, x < 0 ? 0x80c7ea : 0xb194de);
    labBench.box(x, 22, 1, x + 2, 24, 3, 0xf9deb2);
  }
  for (const x of [-19,8]) {
    labBench.box(x,1,8,x+11,12,10,0x25435a);
    for (const y of [2,5,8]) {
      labBench.box(x+1,y,10,x+10,y+2,11,0x42617a);
      labBench.box(x+3,y+1,11,x+8,y+2,12,0x9dd5c3);
    }
  }
  labBench.box(-22,14,10,22,15,11,x=>x<0 ? 0x88e5d4 : 0xcb8af4);
  place(upper, labBench, 1 / S, breeder.x, LOFT.y, -16.25);
  place(upper, buildChair(), 1 / S, 13.5, LOFT.y, -19.85);
  place(upper, buildShelf(), 1 / S, 14.55, LOFT.y, -18.15);

  const up = (r) => push({ ...r, floor: 1 });
  up({ x0: STAIR.x0 - 0.05, x1: STAIR.x1 + 0.05, z0: STAIR.z0 - 0.45, z1: STAIR.z0 + 0.08 });
  for (const x of [-5.48, 5.32]) {
    up({ x0: x, x1: x + 0.28, z0: LOFT.zBack, z1: -19.7 });
    up({ x0: x, x1: x + 0.28, z0: -17.3, z1: LOFT.zFront });
  }
  up({ x0: 10.5, x1: 13.4, z0: -22.6, z1: -20.75 });
  up({ x0: 13.7, x1: 15.45, z0: -18.85, z1: -17.45 });
  return { upper, computer, breeder, veg };
}

export function buildStandModel() {
  const m = new VoxelModel();
  const pine = 0x16443e, mint = 0x328772, dark = 0x49271e, brass = 0xe7aa4d, ivory = 0xffefc2;
  // Raised panels, brass trim and a stepped hardwood counter.
  m.box(-19,0,-9,19,14,8,(x,y) => y%4 ? (x%6 ? 0x975030 : 0x6b3823) : dark);
  m.box(-20,0,-9,20,2,9,pine);
  m.box(-20,13,-10,20,15,10,dark);
  m.box(-20,15,-10,20,16,10,0xebad63);
  m.box(-20,14,9,20,15,10,brass);
  for (const side of [-1,1]) {
    const x=17*side;
    for (const z of [-8,6]) {
      m.box(x-1,0,z-1,x+2,35,z+2,pine);
      for (const y of [2,11,16,27,30]) m.box(x-2,y,z-2,x+3,y+1,z+3,brass);
    }
    for (let i=0;i<5;i++) m.box(x-side*i,26+i,6,x-side*i+1,28+i,8,0xb46935);
    // Display jars with lid rims, paper labels and a vertical glass highlight.
    for (let j=0;j<2;j++) {
      const cx = side*(7+j*5);
      const h = 22 + j*2;
      m.box(cx-2,16,1,cx+2,h,6,[0x497958,0x764185,0x319596,0xb05a30][j+(side>0?2:0)]);
      m.box(cx-2,18,6,cx+2,20,7,ivory);
      m.box(cx-1,16,6,cx,18,7,0x96dacf);
      m.box(cx-2,h,1,cx+2,h+1,6,brass);
      m.box(cx-1,h+1,2,cx+1,h+2,5,0x915132);
    }
    // Corner baskets with trailing vines.
    const bx=side*16;
    m.box(bx-3,4,9,bx+3,10,13,0xa1522f);
    m.box(bx-3,9,9,bx+3,11,14,0xe09a50);
    for (let j=-2;j<=2;j++) {
      m.box(bx+j,7+(j&1)*3,13,bx+j+1,13,15,j%2 ? 0x306444 : 0x86aa43);
      m.set(bx+j,12+(j&1),14,j%2 ? 0xff8860 : 0xffdd79);
    }
  }
  m.box(-13,2,8,13,13,10,brass);
  m.box(-12,3,10,12,12,11,pine);
  paintWall(m,'MOTA',0,7,11,1,ivory);
  // Scale with a polished dish.
  m.box(-4,16,1,4,18,7,pine);
  m.box(-1,18,3,1,21,5,brass);
  m.box(-4,21,1,4,22,7,brass);
  m.box(-3,22,2,3,23,6,0xffda7a);
  // A deeply scalloped canvas roof. Its raised sign faces high cameras too.
  for (let x=-22;x<22;x++) {
    const fold = (x+25)%6;
    const cloth = Math.floor((x+25)/6)%2 ? ivory : mint;
    for (let z=-13;z<12;z++) {
      const y = 37-Math.round((z+13)*0.25);
      m.box(x,y,z,x+1,y+2,z+1,fold===0 ? shade(cloth,.81) : cloth,0.018);
    }
    const edge = 26+Math.floor(Math.abs(fold-2.5)*.85);
    m.box(x,edge,11,x+1,33,12,cloth);
    m.set(x,edge,12,brass);
  }
  m.box(-18,32,0,18,34,2,pine);
  m.box(-22,32,12,22,33,13,dark);
  m.box(-21,33,12,21,34,13,brass);
  m.box(-16,33,5,16,36,8,pine);
  // The fascia slopes back over the canvas to stay readable from above.
  for (let i=0;i<12;i++) {
    const z=10-i;
    m.box(-15,34+i,z-2,15,35+i,z+1,brass);
    if(i>0 && i<11) m.box(-14,34+i,z,14,35+i,z+1,pine);
  }
  let x=-11;
  for (const ch of 'MOTA') {
    GLYPH[ch].forEach((row,r) => {
      for (let u=0;u<row.length;u++) if(row[u]==='1') m.set(x+u,43-r,2+r,ivory,0);
    });
    x+=GLYPH[ch][0].length+1;
  }
  for (const x of [-19,19]) {
    m.box(x-1,25,12,x+1,30,14,dark);
    m.box(x-2,23,11,x+2,25,15,pine);
    m.box(x-2,18,11,x+2,19,15,brass);
    for (const u of [-2,1]) m.box(x+u,19,11,x+u+1,23,15,dark);
  }
  return m;
}

function buildLotSign() {
  const m = new VoxelModel();
  m.box(-3, 0, -2, 1, 20, 2, 0x7a5230, 0.04);
  m.box(18, 0, -2, 22, 20, 2, 0x7a5230, 0.04);
  m.box(-6, 16, -1, 26, 46, 3, (x, y) => (y < 18 || y > 44 || x < -4 || x > 24 ? 0x5d3f24 : 0x2f4420), 0.02);
  paintWall(m, 'WAREHOUSE', 10, 38, 3, 1, 0xf3e7b0);
  paintWall(m, '520 MOTA', 10, 26, 3, 1, 0xffe66a);
  return m;
}

function buildGate() {
  const m = new VoxelModel();
  const wood = (x, y, z) => (y % 5 === 0 ? 0x6e5030 : hash3(x, y, z, 4) > 0.5 ? 0x8a5e36 : 0x7b552f);
  m.box(-1, 0, 1, 2, 24, 38, wood, 0.04);
  m.box(-2, 4, 2, 3, 7, 36, 0xc9a06a, 0.03);
  m.box(-2, 14, 2, 3, 17, 36, 0xc9a06a, 0.03);
  m.box(0, 9, 30, 3, 13, 34, 0xe9ba3e, 0.02);
  return m;
}

function buildRollDoor() {
  const m = new VoxelModel();
  m.box(-1, 0, 1, 2, 32, 32, (x, y) => (y % 3 === 0 ? 0xc5ccd3 : 0x8e99a3), 0.03);
  m.box(-2, 14, 14, 3, 20, 20, 0xe9ba3e, 0.02);
  return m;
}

function buildWarehouseParts() {
  const shell = new VoxelModel();
  const roof = new VoxelModel();
  const glass = new VoxelModel();
  const U = 12;
  const hx = WH.hx * U;
  const hz = WH.hz * U;
  const H = 48;
  const metal = (x, y, z) => {
    if (y % 5 === 0) return 0x66707a;
    return (Math.floor(x / 6) + Math.floor(z / 6)) % 2 === 0 ? 0x8b949e : 0x7a848e;
  };
  shell.box(-hx + 2, 0, -hz + 2, hx - 2, 2, hz - 2, (x, y, z) => {
    if (x % 12 === 0 || z % 12 === 0) return 0x46545d;
    if (Math.abs(z) === 14 || Math.abs(z) === 24) return 0xe8b558;
    return 0x71808b;
  }, 0.03);
  // Recessed aisle grates, alternating safety stripes, and perimeter conduits.
  for (const sign of [-1, 1]) {
    for (let x = -56; x < 52; x++) {
      for (const z of [15,16,22,23]) shell.set(x, 1, sign*z, (x+sign*z+120)%8 < 4 ? 0xf4b547 : 0x273746);
      for (let z = 17; z < 22; z++) shell.set(x, 1, sign*z, x%3 ? 0x3f525f : 0x91a5aa);
    }
  }
  const stripe = (x, y, z) => (y > 6 && y < 10 ? 0x2f7f4a : metal(x, y, z));
  shell.box(-hx, 0, -hz, -hx + 3, H, hz, stripe, 0.03);
  shell.box(hx - 3, 0, -hz, hx, H, hz, stripe, 0.03);
  shell.box(-hx, 0, -hz, hx, H, -hz + 3, stripe, 0.03);
  shell.box(-hx, 0, hz - 3, hx, H, hz, stripe, 0.03);
  shell.delBox(-hx - 1, 0, -16, -hx + 4, 32, 16);
  shell.delBox(-hx - 1, 18, 24, -hx + 4, 34, 46);
  shell.delBox(-hx - 1, 18, -46, -hx + 4, 34, -24);
  shell.delBox(-20, 18, hz - 4, 20, 34, hz + 1);
  glass.box(-hx + 1, 18, 24, -hx + 2, 34, 46, 0xc5e7f6, 0.01);
  glass.box(-hx + 1, 18, -46, -hx + 2, 34, -24, 0xc5e7f6, 0.01);
  glass.box(-20, 18, hz - 2, 20, 34, hz - 1, 0xc5e7f6, 0.01);
  for (const lz of [-38, 0, 38]) {
    shell.box(-50, 2, lz - 9, 44, 6, lz + 9, 0x33434b, 0.03);
    for (const edge of [-9, 8]) shell.box(-50, 5, lz + edge, 44, 7, lz + edge + 1, 0x98b1b9);
    for (const cx of [-42, -4, 35]) {
      shell.box(cx - 6, 6, lz - 6, cx + 6, 8, lz + 6, 0x748b88);
      shell.box(cx - 5, 7, lz - 5, cx + 5, 9, lz + 5, 0x493527);
      shell.box(cx - 2, 6, lz + 8, cx + 2, 7, lz + 9, 0x63edd8);
    }
    for (let x = -48; x < 43; x += 6) {
      shell.box(x, 3, lz+9, x+3, 5, lz+10, 0x192e39);
      shell.box(x, 6, lz-8, x+3, 7, lz-7, 0x53707b);
    }
    for (const x of [-48, 41]) {
      shell.box(x, 6, lz - 9, x + 2, 43, lz - 6, 0x394a55);
      shell.box(x - 1, 33, lz - 10, x + 3, 35, lz - 5, 0xc78c3a);
    }
    shell.box(-48, 41, lz - 9, 43, 43, lz - 5, 0x243749);
    for (const x of [-42, -4, 35]) {
      shell.box(x-6, 39, lz-9, x+6, 42, lz-5, 0x536976);
      shell.box(x-4, 42, lz-9, x+4, 44, lz-5, 0x233743);
      for (let i = -3; i <= 3; i += 2) shell.box(x+i,44,lz-9,x+i+1,45,lz-5,0xaac5c9);
    }
    for (let x = -44; x < 40; x += 9) shell.box(x, 42, lz - 9, x + 6, 43, lz - 5, 0x89959d);
  }
  for (let x = -75; x < hx; x += 24) {
    shell.box(x, 3, -hz + 3, x + 3, H, -hz + 6, 0x384b56);
    shell.box(x, 4, -hz + 5, x + 3, 13, -hz + 7, 0xf6b941);
  }
  shell.box(-hx, 27, -hz + 5, hx, 29, -hz + 7, 0xca8444);
  paintWall(shell, 'WAREHOUSE', 0, 30, hz, 2, 0xf3e7b0);
  roof.box(-hx - 3, H - 1, -hz - 3, hx + 3, H + 2, hz + 3, 0x3a4450, 0.03);
  roof.box(-hx - 1, H + 2, -3, hx + 1, H + 5, 3, 0x2f7f4a, 0.02);
  for (let x = -hx; x <= hx; x += 18) roof.box(x, H - 4, -hz, x + 2, H, hz, 0x2c3540, 0.02);
  // Two photovoltaic arrays, cable raceways and paired rooftop exhaust units.
  for (let x = -hx; x < hx; x += 8) roof.box(x,H+2,-hz,x+1,H+3,hz,0x566675);
  for (const z of [-56,9]) {
    for (let x = -69; x < 42; x += 28) {
      roof.box(x,H+3,z,x+26,H+5,z+48,0x91a6b0);
      roof.box(x+1,H+4,z+1,x+25,H+5,z+47,(i,y,k) => {
        if ((i-x)%6 === 1 || (k-z)%8 === 0) return 0x537294;
        return mix(0x122844, 0x295788, (k-z) / 48);
      },0.025);
      roof.box(x,H+2,z+3,x+26,H+3,z+5,0x26323e);
      roof.box(x,H+2,z+43,x+26,H+3,z+45,0x26323e);
    }
  }
  for (const cz of [-32,32]) {
    roof.box(49,H+3,cz-15,79,H+11,cz+15,0x829398);
    roof.box(48,H+11,cz-16,80,H+12,cz+16,0xc6d3cd);
    for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) {
      const r = Math.hypot(x,z);
      if (r > 13) continue;
      const blade = Math.sin(Math.atan2(z,x)*6+r*0.28) > 0;
      roof.set(64+x,H+12,cz+z,r>11 || r<3 ? 0x566673 : blade ? 0x324455 : 0x192839);
      if (x%4 === 0 || z%4 === 0) roof.set(64+x,H+13,cz+z,0x83949c);
    }
  }
  const bulbs = new VoxelModel();
  for (const lz of [-38, 0, 38]) {
    bulbs.box(-46, 39, lz-6, 40, 41, lz-4, 0xffffff, 0);
    for (const x of [-42, -4, 35]) {
      bulbs.box(x-5, 38, lz-8, x+5, 39, lz-4, 0xffffff, 0);
      bulbs.box(x-3, 4, lz+9, x+3, 5, lz+10, 0xffffff, 0);
    }
  }
  const sw = new VoxelModel();
  sw.box(-80, 14, 22, -77, 24, 28, 0x2c322c, 0.02);
  sw.box(-77, 17, 24, -76, 21, 26, 0xe7e2d4, 0.01);
  return { shell, roof, glass, bulbs, sw };
}

function buildSaleBanner() {
  const m = new VoxelModel();
  m.box(-28, 0, 0, 28, 12, 2, 0x1d3318, 0.02);
  paintWall(m, 'FOR SALE', 0, 6, 2, 1, 0xffe66a);
  return m;
}

function buildWarehouse(group, colliders) {
  const parts = buildWarehouseParts();
  const U = 12;
  place(group, parts.shell, 1 / U, WH.x, 0, WH.z);
  const roof = place(group, parts.roof, 1 / U, WH.x, 0, WH.z);
  const glassMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false });
  const glass = place(group, parts.glass, 1 / U, WH.x, 0, WH.z, 0, glassMat, false);
  glass.renderOrder = 2;
  const bulbMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xb48cff });
  const bulbs = place(group, parts.bulbs, 1 / U, WH.x, 0, WH.z, 0, bulbMat, false);
  place(group, parts.sw, 1 / U, WH.x, 0, WH.z);
  const forSale = place(group, buildSaleBanner(), 1 / 14, WH.x, 1.15, WH.z + WH.hz + 0.08);

  const door = new THREE.Group();
  door.add(toMesh(buildRollDoor(), 1 / U));
  door.position.set(WH.x - WH.hx + 0.02, 0, -1.28);
  group.add(door);

  const gate = new THREE.Group();
  gate.add(toMesh(buildGate(), 1 / 16));
  gate.position.set(20.02, 0, -1.2);
  group.add(gate);

  const x = WH.x;
  const hz = WH.hz;
  const west = x - WH.hx;
  const east = x + WH.hx;
  colliders.push(
    { x0: west - 0.12, x1: west + 0.32, z0: -hz, z1: -1.4 },
    { x0: west - 0.12, x1: west + 0.32, z0: 1.4, z1: hz },
    { x0: east - 0.32, x1: east + 0.12, z0: -hz, z1: hz },
    { x0: west, x1: east, z0: hz - 0.32, z1: hz + 0.12 },
    { x0: west, x1: east, z0: -hz - 0.12, z1: -hz + 0.32 },
    { x0: 23.38, x1: 23.62, z0: 1.9, z1: 2.35 },
  );

  const slots = [];
  for (const lx of [-3.5, -0.3, 2.9]) {
    for (const lz of [-3.15, 0, 3.15]) slots.push({ x: x + lx, z: lz, y: 0.72 });
  }

  return {
    roof,
    door,
    gate,
    forSale,
    open: false,
    owned: false,
    gateOpen: false,
    lights: 'veg',
    bulbMat,
    bulbs,
    lightSwitch: { x: 24.05, z: 2.1 },
    slots,
    doorBlock: { x0: west - 0.05, x1: west + 0.4, z0: -1.35, z1: 1.35 },
    gateBlock: { x0: 19.7, x1: 20.4, z0: -1.25, z1: 1.25 },
    contains(px, pz) {
      return px > west + 0.45 && px < east - 0.4 && pz > -hz + 0.45 && pz < hz - 0.45;
    },
  };
}

export function attachEstate(group, colliders, cutaway) {
  const house = buildHouseInterior(group, colliders, cutaway);
  const standMesh = place(group, buildStandModel(), 1 / 16, -3.5, 0.75, -12.36);
  colliders.push({ x0: -4.75, x1: -2.25, z0: -12.97, z1: -11.68 });
  const lamps = new VoxelModel();
  for (const x of [-19,19]) lamps.box(x-1,19,11,x+1,23,15,0xffe393,0);
  standMesh.add(toMesh(lamps,1/16,[0,0,0],new THREE.MeshBasicMaterial({vertexColors:true}),false));
  const stand = { x: -3.5, z: -11.27, mesh: standMesh, halos: [] };
  const lotMesh = place(group, buildLotSign(), 1 / 16, 16.15, 0, -1.85);
  colliders.push({ x0: 15.7, x1: 17.7, z0: -2.15, z1: -1.55 });
  const lot = { x: 16.4, z: -1.05, mesh: lotMesh };
  const warehouse = buildWarehouse(group, colliders);
  return { house, stand, lot, warehouse };
}
