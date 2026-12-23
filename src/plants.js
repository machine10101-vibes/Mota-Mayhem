import { VoxelModel, hash3 } from './voxel.js';
import { strainOf } from './strains.js';

export const PVS = 0.05;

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
