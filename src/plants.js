import { VoxelModel, hash3, mix, mulberry } from './voxel.js';
import { strainOf } from './strains.js';

export const PVS = 0.05;

// Voxel inventory seeds and harvested flowers. Live growth uses living-plant.js.
const PISTIL_CREAM = 0xf4efe0;
const PISTIL_ORANGE = 0xe37820;
const PISTIL_AMBER = 0xc45614;
const FROST = 0xf7fbee;

function plot(m, x, y, z, col, j = 0.02) {
  const yi = Math.round(y);
  if (yi < 0 || yi > 96) return;
  const xi = Math.round(x);
  const zi = Math.round(z);
  if (Math.abs(xi) > 64 || Math.abs(zi) > 64) return;
  m.set(xi, yi, zi, col, j);
}

function spearProfile(t) {
  let p;
  if (t < 0.18) p = 0.55 + (t / 0.18) * 0.45;
  else if (t < 0.5) p = 1;
  else p = Math.pow(1 - (t - 0.5) / 0.5, 0.8);
  return Math.max(0.28, p);
}

function hair(m, x, y, z, ang, late, short, hairCol) {
  const cream = hairCol?.cream ?? PISTIL_CREAM;
  const orange = hairCol?.orange ?? PISTIL_ORANGE;
  const amber = hairCol?.amber ?? PISTIL_AMBER;
  const col = late > 0.72 ? orange : late > 0.32 ? mix(cream, orange, (late - 0.32) / 0.4) : cream;
  const n = short ? 2 : 3;
  const step = short ? 1.0 : late > 0.55 ? 1.15 : 1.45;
  const count = n;
  let a = ang;
  for (let i = 1; i <= count; i++) {
    const u = (i / count) * n;
    a += (short ? 0.22 : late > 0.65 ? 0.4 : 0.12);
    const lift = short ? 0.4 : late > 0.7 ? 0.28 : 0.48;
    const tip = i === count && late > 0.78;
    const c = tip ? amber : i > count * 0.5 ? col : mix(cream, col, 0.5);
    plot(m, x + Math.cos(a) * u * step, y + u * lift, z + Math.sin(a) * u * step, c, 0);
  }
}

function calyx(m, x, y, z, ang, pal, frostChance, R) {
  const dx = Math.cos(ang);
  const dz = Math.sin(ang);
  const px = -dz;
  const pz = dx;
  const frosty = R() < frostChance;
  plot(m, x, y, z, pal[0], 0.03);
  plot(m, x + px, y + 0.4, z + pz, pal[1], 0.03);
  plot(m, x - px, y + 0.35, z - pz, pal[1], 0.03);
  plot(m, x + dx, y + 0.8, z + dz, pal[0], 0.03);
  plot(m, x + dx * 1.5 + px * 0.65, y + 1.2, z + dz * 1.5 + pz * 0.65, pal[2], 0.02);
  plot(m, x + dx * 1.5 - px * 0.65, y + 1.1, z + dz * 1.5 - pz * 0.65, pal[0], 0.02);
  plot(m, x + dx * 1.7, y + 1.45, z + dz * 1.7, pal[0], 0.02);
  const tipX = x + dx * 2.35;
  const tipY = y + 2.05;
  const tipZ = z + dz * 2.35;
  plot(m, tipX, tipY, tipZ, frosty ? mix(pal[2], FROST, 0.88) : pal[2], 0.02);
  return { x: tipX, y: tipY, z: tipZ };
}

function spear(m, cx, cy, cz, len, girth, pal, R, opt) {
  const L = Math.max(4, Math.round(len));
  for (let y = 0; y < L; y++) {
    const t = y / (L - 1);
    const r = Math.max(0.75, girth * spearProfile(t));
    const ox = cx + (opt.leanX || 0) * t * 3;
    const oy = cy + y;
    const oz = cz + (opt.leanZ || 0) * t * 3;
    const cr = Math.ceil(r);
    for (let dx = -cr; dx <= cr; dx++) {
      for (let dz = -cr; dz <= cr; dz++) {
        const d = Math.hypot(dx, dz);
        if (d > r) continue;
        const rim = d > r - 0.95;
        let col = rim ? pal[2] : (dx + y + dz) % 4 === 0 ? pal[1] : pal[0];
        if (rim && R() < opt.frost) col = mix(pal[2], FROST, 0.8);
        plot(m, ox + dx, oy, oz + dz, col, 0.03);
      }
    }
  }
  const bumps = Math.max(5, Math.round(L * 0.7));
  for (let i = 0; i < bumps; i++) {
    const t = (i + 0.35) / bumps;
    const y = cy + t * (L - 1);
    const a = i * 2.513 + (opt.spin || 0);
    const rad = Math.max(1.1, girth * spearProfile(t) * 0.85);
    const ox = cx + (opt.leanX || 0) * t * 3 + Math.cos(a) * rad;
    const oz = cz + (opt.leanZ || 0) * t * 3 + Math.sin(a) * rad;
    const tip = calyx(m, ox, y, oz, a, pal, opt.frost || 0, R);
    const density = opt.pistil ?? 1;
    if (density > 0.2) hair(m, tip.x, tip.y, tip.z, a + 0.5, opt.late, !!opt.shortHair, opt.hair);
    if (density > 0.45) hair(m, tip.x, tip.y, tip.z, a - 0.5, opt.late, !!opt.shortHair, opt.hair);
  }
  if (opt.crown !== false) {
    for (let k = 0; k < 5; k++) {
      hair(m, cx, cy + L - 1, cz, k * 1.256 + (opt.spin || 0), opt.late, !!opt.shortHair, opt.hair);
    }
  }
}

export function buildCannabisSeed(strain) {
  const spec = strainOf(strain);
  const m = new VoxelModel();
  const x0 = -8;
  const x1 = 8;
  const span = x1 - x0;
  const phase = spec.seed * 0.85;
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / span;
    let s;
    if (t < 0.28) s = Math.sqrt(Math.max(0, 1 - Math.pow((0.28 - t) / 0.28, 2)));
    else s = Math.pow(Math.cos((((t - 0.28) / 0.72) * Math.PI) / 2), 0.62);
    const wz = 5.4 * s;
    const hy = 3.15 * s;
    for (let z = Math.floor(-wz - 0.2); z <= Math.ceil(wz + 0.2); z++) {
      for (let y = Math.floor(-hy - 0.2); y <= Math.ceil(hy + 0.2); y++) {
        if (wz < 0.45 || hy < 0.45) continue;
        const nz = z / wz;
        const ny = y / hy;
        if (nz * nz + ny * ny > 1) continue;
        const top = y >= hy * 0.35;
        const wave = Math.sin(x * 0.72 + phase);
        const stripe = wave > 0.38;
        const soft = !stripe && wave > 0.12;
        let col = top ? 0xdcc4a2 : 0xa67c52;
        if (soft) col = top ? 0x8d6844 : 0x6a4a32;
        if (stripe) col = 0x3a291f;
        if (!stripe && hash3(x, y, z, spec.seed + 5) > 0.93) col = 0x241812;
        if (top && !stripe && y > hy * 0.55 && z < 0) col = 0xf0e2c6;
        m.set(x, y, z, col, 0.03);
      }
    }
    if (t > 0.14 && t < 0.9 && wz > 1.2) {
      const z = Math.round(wz);
      m.set(x, 1, z, 0x241812, 0.02);
      m.set(x, 2, z + 1, 0xc4a078, 0.02);
    }
  }
  m.set(x1 + 1, 0, 0, 0x2a1c14, 0.02);
  m.set(x0, -1, 0, 0x4a3828, 0.02);
  m.set(x0 + 1, -1, 0, 0x5c4636, 0.02);
  return m;
}

export function buildHangNug(strain) {
  const spec = strainOf(strain);
  const m = new VoxelModel();
  const R = mulberry(99 + spec.seed * 17);
  spear(m, 0, 0, 0, 7, 2.15, spec.bud, R, {
    stem: mix(0x6a8f32, spec.stem, 0.45),
    late: 0.92,
    pistil: 0.85,
    frost: 0.34 * (spec.frost || 1),
    sugars: 0,
    sugarLen: 2,
    fade: false,
    shortHair: true,
    leafD: spec.leafDark,
    leafL: spec.leafLight,
    hair: spec.hair || null,
    spin: 0.5,
  });
  for (let y = 8; y <= 12; y++) plot(m, 0, y, 0, 0xc9b98a, 0.02);
  return m;
}
