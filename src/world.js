import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shedFloor, workshop, SHED_LANTERNS } from './interiors.js';
import { seasonalLandscape, addCountryside, creekBank, creekAt } from './countryside.js';
import { gardenFlowers } from './garden.js';
import * as THREE from 'three';
import { VoxelModel, hash3, mulberry, noise2, shade, mix, toMesh, toChunkedMeshes, voxelMaterial } from './voxel.js';
import { PVS } from './plants.js';
import { attachEstate, HOUSE, LOFT } from './estate.js';
import { attachDressing } from './dressing.js';
import { harvestGeometry, plantMaterial } from './living-plant.js';

export const YARD = { x: 20, z: 14 };
export const BED_SIZE = { w: 5.6, d: 4.9 };
export const BEDS = [];
for (const bx of [-7.5, 7.5]) for (const bz of [-6.5, -0.5, 5.5]) BEDS.push({ x: bx, z: bz });
export const SLOT_OFFSETS = [
  [-1.4, -1.2],
  [1.4, -1.2],
  [-1.4, 1.2],
  [1.4, 1.2],
];
export const SOIL_TOP = 7 / 16;

const WOOD = [0xb68a58, 0xad8150, 0xbf9362, 0xa87b4a];
const pick = (arr, x, y, z, s = 0) => arr[Math.floor(hash3(x, y, z, s) * arr.length)];

function place(group, model, vs, x, y, z, rotY = 0, origin = [0, 0, 0], mat, shadows = true) {
  const mesh = toMesh(model, vs, origin, mat, shadows);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  group.add(mesh);
  return mesh;
}

function placeChunked(group, model, vs, shadows = true, chunk = 64, material = voxelMaterial) {
  const g = new THREE.Group();
  for (const mesh of toChunkedMeshes(model, vs, [0, 0, 0], material, shadows, chunk)) g.add(mesh);
  group.add(g);
  return g;
}

function line3(m, x0, y0, z0, x1, y1, z1, col, w = 1, j = 0.04) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))) + 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    const z = Math.round(z0 + (z1 - z0) * t);
    m.box(x, y, z, x + w, y + w, z + w, col, j);
  }
}

/* ------------------------------------------------------------------ ground */

const G = 8;

function stonePave(vx, vz) {
  const row = Math.floor((vz + 4000) / 6);
  const off = (row % 2) * 6;
  const col = Math.floor((vx + off + 4000) / 12);
  const cx = (vx + off + 4000) % 12;
  const cz = (vz + 4000) % 6;
  const tone = hash3(col, row, 0, 77);
  const base = tone < 0.33 ? 0xb4a791 : tone < 0.66 ? 0x998d7c : 0xc8b89b;
  const bevel = cx === 1 || cz === 1 ? 1.12 : cx === 11 || cz === 5 ? 0.83 : 1;
  return { grout: cx === 0 || cz === 0, color: shade(base, bevel) };
}

function inRect(x, z, r, pad = 0) {
  return x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
}

function buildGround(flowers, tufts) {
  const m = new VoxelModel();
  const bedRects = BEDS.map((b) => ({ x0: b.x - BED_SIZE.w / 2, x1: b.x + BED_SIZE.w / 2, z0: b.z - BED_SIZE.d / 2, z1: b.z + BED_SIZE.d / 2 }));
  const flowerCols = [0xf6f3ea, 0xf5d547, 0xf08ab0, 0xb48be8, 0xff7f5f, 0x8fc8f2];
  for (let vx = -YARD.x * G - 8; vx < YARD.x * G + 8; vx++)
    for (let vz = -(YARD.z + 1) * G; vz < (YARD.z + 1) * G; vz++) {
      const wx = (vx + 0.5) / G;
      const wz = (vz + 0.5) / G;
      const dirt = bedRects.some((r) => inRect(wx, wz, r, 0.3 + noise2(wx * 3, wz * 3, 5) * 0.2));
      const pathHalf = 1.375;
      const onPath = Math.abs(wx) < pathHalf && wz > -9.8 && wz < YARD.z + 0.5;
      const plaza = wz > -9.9 && wz < -7.6 && Math.abs(wx) < 4.2 - (wz > -8.4 ? (wz + 8.4) * -0.0 : 0);
      const eastLane = wx > 14.2 && wx < YARD.x + 0.8 && Math.abs(wz) < 1.55;
      const underShed = wx > 12.95 && wx < 19.15 && wz < -2.25 && wz > -12.3;
      if (underShed) {
        m.set(vx, -1, vz, 0x3a2a1c, 0.04);
        continue;
      }
      if (onPath || plaza || eastLane) {
        // Brick soldier course with a brass stud at the end of each stone.
        if (onPath && !plaza && Math.abs(wx) > 1.1) {
          const seam = (vz + 120) % 6;
          const tint = seam === 0 ? 0x594a39 : seam === 1 ? 0xe9ad68 : seam === 5 ? 0x874833 : 0xb66b47;
          m.set(vx, 0, vz, tint, 0.03);
          m.set(vx, -1, vz, 0x624938, 0.04);
          continue;
        }
        // Repeat the brass rosette at the six-unit spacing of the beds.
        const u = Math.abs(vx+0.5);
        const v = Math.abs(wz - (2.5 + 6*Math.round((wz-2.5)/6))) * G;
        if (onPath && u+v <= 9) {
          const d = u+v;
          const petal = Math.min(u,v) < 1 || Math.abs(u-v) < 1;
          const tile = d === 9 ? 0x70462d : d === 8 || d < 2 ? 0xf1b55e :
            d === 7 ? 0x24473e : petal ? 0xffdfa2 : 0x357166;
          m.set(vx, -1, vz, 0x544438);
          m.set(vx, 0, vz, tile, 0.035);
          continue;
        }
        const s = stonePave(vx, vz);
        if (s.grout) m.set(vx, -1, vz, 0x74674f, 0.06);
        else {
          m.set(vx, -1, vz, 0x5a4a3a, 0);
          m.set(vx, 0, vz, s.color, 0.05);
        }
        continue;
      }
      if (dirt) {
        m.set(vx, -1, vz, pick([0x7a5a3c, 0x6e5034, 0x856442], vx, 0, vz, 3), 0.08);
        if (hash3(vx, 1, vz, 4) > 0.9) m.set(vx, 0, vz, 0x6a4c32, 0.1);
        continue;
      }
      if (Math.hypot(wx - 6.55,wz - 10.45) < 1.05 + hash3(vx,2,vz,4)*0.21) {
        m.set(vx,-1,vz,pick([0x997956,0xab8963,0x8f7154],vx,0,vz,3),0.06);
        continue;
      }
      // Keep the stair treads and decking clear of grass and petals.
      if ((wz < -10.75 && Math.abs(wx) < 5.24) || (wz < -9.6 && Math.abs(wx) < 4.24)) {
        m.set(vx, -1, vz, 0x64472f);
        continue;
      }
      const stripe = Math.floor((wx + 20) / 2.5) & 1;
      const patch = (noise2(wx * 0.4, wz * 0.4, 2) - 0.5) * 0.14;
      let base = stripe ? 0x69a052 : 0x609348;
      const grass = noise2(wx * 0.62, wz * 0.62, 24);
      base = mix(base, grass < 0.5 ? 0x31725b : 0xb8c654, Math.abs(grass - 0.5) * 0.88);
      base = shade(base, 1 + patch);
      m.set(vx, -1, vz, base, 0.07);
      const h = hash3(vx, 2, vz, 8);
      const edge = Math.min(YARD.x - Math.abs(wx), YARD.z - Math.abs(wz));
      const nearPath = Math.abs(wx) < pathHalf + 0.5 && wz > -9.8;
      if (wx < -13.4 && (Math.abs(wz - 6.5) < 2.96 || wz < -5.9)) continue;
      if ((Math.abs(wx-16.5) < 1.73 && Math.abs(wz-11) < 1.49) ||
          (Math.abs(wx+11.5) < 0.68 && Math.abs(wz-9.5) < 0.65) ||
          (Math.abs(wx-12) < 0.85 && Math.abs(wz+6.2) < 0.85)) continue;
      if (h > 0.954 - (edge < 2.5 ? 0.036 : 0)) {
        if (edge > 0.2 && !nearPath) tufts.push({ x: wx, z: wz, size: 0.12 + hash3(vx,3,vz,9)*0.2 });
      } else if (h < 0.012 + (edge < 3 ? 0.024 : 0) && !nearPath && edge > 0.6) {
        const tint = pick(flowerCols, Math.floor(vx / 9), 0, Math.floor(vz / 9), 14);
        flowers.push({ x: wx, y: 0, z: wz, tint, size: 0.088 + hash3(vx, 5, vz, 15) * 0.09 });
      }
    }
  // Border flowers and meadow flowers share the lawn's draw call.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 54; i++) {
      const z = -7.1 + i * 0.35;
      if (Math.abs(z) < 1 || Math.abs(z - 5.5) < 1.1) continue;
      flowers.push({ x: side * (1.58 + hash3(i, side, 0) * 0.42), y: 0, z,
        tint: [0xffcb41, 0xffe7ab, 0xb69aff][Math.floor(i / 5) % 3], size: 0.13 + hash3(i, 7, side) * 0.07 });
    }
  }
  // Terracotta pots share the meadow mesh and its winter visibility.
  for (const side of [-1, 1]) {
    const x = side * 6.55;
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 12) * 0.32;
      flowers.push({ x: x + Math.cos(a)*r, y: 0.75, z: -12.85 + Math.sin(a)*r,
        tint: [0xff7150, 0xffce54, 0xffebe1, 0xe84371][i%4], size: 0.27 - r*0.38 });
    }
  }

  return m;
}

function bush(m, cx, cz, r, flowerCol) {
  const greens = [0x3f8a32, 0x4a9a38, 0x357a2c, 0x56a840];
  m.sphereShell(cx, Math.round(r * 0.35), cz, r, 2.2, (x, y, z, t) => {
    if (y < 0) return null;
    if (flowerCol && hash3(x, y, z, 41) > 0.9) return flowerCol;
    return shade(pick(greens, x, y, z, 42), 0.85 + t * 0.3);
  }, 0.06, 0.8);
}

function buildOuterGround() {
  const m = new VoxelModel();
  const S = 4;
  for (let vx = -44 * S; vx < 44 * S; vx++)
    for (let vz = -38 * S; vz < 34 * S; vz++) {
      const wx = (vx + 0.5) / S;
      const wz = (vz + 0.5) / S;
      if (wx > -YARD.x - 1 && wx < YARD.x + 1 && wz > -YARD.z - 1 && wz < YARD.z + 1) continue;
      if (creekBank(m, vx, vz, wx, wz)) continue;
      if (wz > 15 && Math.abs(wx - Math.max(0, wz - 28) * 0.66) < 1.45) {
        m.set(vx,-1,vz,hash3(vx,0,vz) > 0.55 ? 0xa68359 : 0xb59467,0.06);
        continue;
      }
      const lot = (wx > 20.2 && wx < 39.2 && wz > -7.6 && wz < 7.6) || (wx > 18.4 && wx < 24 && Math.abs(wz) < 1.8);
      if (wx > 23 && wx < 37 && Math.abs(wz) < 5.5) {
        // Keep yard gravel below the warehouse slab.
        m.set(vx, -1, vz, 0x545c61, 0.03);
        continue;
      }
      if (lot) {
        const tone = hash3(vx, 0, vz, 81);
        const gravel = tone < 0.5 ? 0x8d8880 : 0x9a948c;
        m.set(vx, -1, vz, 0x5c574f, 0.04);
        if ((vx + vz) % 5 !== 0) m.set(vx, 0, vz, gravel, 0.05);
        continue;
      }
      const patch = (noise2(wx * 0.18, wz * 0.18, 4) - 0.5) * 0.3;
      m.set(vx, -1, vz, shade(0x4d8f35, 1 + patch), 0.09);
      const h = hash3(vx, 2, vz, 8);
      if (h > 0.9) m.set(vx, 0, vz, shade(pick([0x3f7f2c, 0x5a9f3c, 0x356f26], vx, 0, vz, 6), 1), 0.06);
      else if (h < 0.015) {
        const col = pick([0xf6f3ea, 0xf5d547, 0xf08ab0, 0xb48be8], Math.floor(vx / 4), 0, Math.floor(vz / 4), 3);
        m.set(vx, 0, vz, col, 0.03);
      }
    }
  return { m, S };
}

function buildTrees() {
  const m = new VoxelModel();
  const R = mulberry(2024);
  const spots = [];
  for (let z = -30; z <= 20; z += 5.2) {
    spots.push([-25 - R() * 7, z + R() * 2]);
    spots.push([25 + R() * 7, z + R() * 2]);
  }
  for (let x = -32; x <= 32; x += 7) spots.push([x + R() * 2, -30 - R() * 6]);
  for (const [wx, wz] of spots) {
    if (wx > 17.5 && wx < 48 && wz > -12 && wz < 12) continue;
    if (Math.abs(wz - creekAt(wx)) < 3.1) continue;
    const cx = Math.round(wx * 4);
    const cz = Math.round(wz * 4);
    const th = 14 + Math.floor(R() * 8);
    const trunk = [0x6b4528, 0x5c3b21, 0x79502e];
    for (let y = 0; y < th; y++) {
      const w = y < 3 ? 3 : 2;
      for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < w; dz++) m.set(cx + dx - (w === 3 ? 1 : 0), y, cz + dz - (w === 3 ? 1 : 0), pick(trunk, dx, y, dz, 4), 0.05);
    }
    const tint = R();
    const greens = tint > 0.75 ? [0x7ab540, 0x8cc84c, 0x6aa238] : [0x3f8a32, 0x4f9e3a, 0x347a2b, 0x5aaa42];
    const blobs = 4 + Math.floor(R() * 2);
    for (let i = 0; i < blobs; i++) {
      const a = (i / blobs) * Math.PI * 2 + R();
      const off = i === 0 ? 0 : 5 + R() * 4;
      const r = 8 + R() * 4;
      const bx = cx + Math.round(Math.cos(a) * off);
      const bz = cz + Math.round(Math.sin(a) * off);
      const by = th + 4 + Math.round(R() * 5) + (i === 0 ? 3 : 0);
      m.sphereShell(bx, by, bz, r, 2.4, (x, y, z, t) => {
        const hgt = (y - (th - 2)) / 22;
        return shade(pick(greens, x, y, z, 51), 0.78 + hgt * 0.35 + t * 0.08);
      }, 0.07, 0.85);
    }
  }
  return m;
}


/* ---------------------------------------------------------- garden accents */
// Small, hand-placed voxel clusters break up the long fence lines and make
// the yard feel tended without cluttering the walkable routes or grow beds.
function buildGardenAccents() {
  const m = new VoxelModel();
  const clusters = [
    [-15.2, 13.55], [-11.6, 13.45], [-4.2, 13.6], [4.1, 13.55], [11.5, 13.5], [15.1, 13.55],
    [-19.25, -7.2], [-19.35, -4.4], [-19.25, 4.2], [-19.25, 7.1],
    [19.25, -7.1], [19.3, -4.1], [19.25, 4.1], [19.2, 7.0],
  ];
  const flowers = [0xf6f3ea, 0xf5d547, 0xf08ab0, 0xb48be8, 0xff9870];
  clusters.forEach(([wx, wz], i) => {
    const cx = Math.round(wx * G);
    const cz = Math.round(wz * G);
    // A few irregular pebbles anchor each clump to the ground.
    for (let p = 0; p < 4; p++) {
      const ox = Math.round((hash3(i, p, 1, 311) - 0.5) * 10);
      const oz = Math.round((hash3(i, p, 2, 312) - 0.5) * 10);
      const col = pick([0x9a9b8c, 0xb1aa91, 0x777f70], i, p, 0, 313);
      m.box(cx + ox, 0, cz + oz, cx + ox + 2, 1, cz + oz + 2, col, 0.035);
    }
    // Three varied grass blades and one tiny flower give each patch a silhouette.
    for (let b = 0; b < 3; b++) {
      const ox = Math.round((hash3(i, b, 3, 314) - 0.5) * 13);
      const oz = Math.round((hash3(i, b, 4, 315) - 0.5) * 12);
      const green = pick([0x3f8a32, 0x59a33b, 0x79bd48], i, b, 0, 316);
      m.set(cx + ox, 0, cz + oz, green, 0.04);
      m.set(cx + ox + (b - 1), 1 + (b === 1 ? 1 : 0), cz + oz, shade(green, 1.12), 0.03);
    }
    const fx = cx + Math.round((hash3(i, 0, 5, 317) - 0.5) * 8);
    const fz = cz + Math.round((hash3(i, 0, 6, 318) - 0.5) * 8);
    const bloom = flowers[i % flowers.length];
    m.set(fx, 0, fz, 0x3f8a32, 0.03);
    m.set(fx, 1, fz, 0x59a33b, 0.03);
    m.set(fx, 2, fz, bloom, 0.015);
    if (i % 3 === 0) {
      m.set(fx + 1, 2, fz, bloom, 0.015);
      m.set(fx, 2, fz + 1, bloom, 0.015);
    }
  });
  return m;
}

/* ------------------------------------------------------------------- fence */

function fenceRun(lenUnits, gateEnds = false) {
  const L = Math.round(lenUnits * 16);
  const m = new VoxelModel();
  const xs = -L / 2;
  const n = Math.floor(L / 6);
  const used = n * 6;
  const start = Math.round(xs + (L - used) / 2);
  for (const ry of [4, 14]) m.box(Math.round(xs), ry, -2, Math.round(xs) + L, ry + 3, 0, (x, y, z) => pick([0x8a5f37, 0x7e5530, 0x94683d], x, y, z, 61), 0.04);
  for (let i = 0; i < n; i++) {
    const x0 = start + i * 6;
    const tone = 0.9 + hash3(i, 0, 0, 62) * 0.2;
    const hOff = hash3(i, 1, 0, 63) < 0.12 ? -1 : 0;
    const base = pick(WOOD, i, 0, 0, 64);
    for (let y = 0; y < 22 + hOff; y++) {
      const top = y >= 21 + hOff;
      const moss = y === 0 && hash3(i, 5, 0, 65) < 0.4;
      for (let dx = top ? 1 : 0; dx < (top ? 3 : 4); dx++) {
        let col = shade(base, tone * (dx % 2 ? 0.96 : 1.02) * (y > 18 ? 1.06 : 1));
        if (moss) col = mix(col, 0x5a8a3a, 0.55);
        m.set(x0 + dx, y, 0, col, 0.035);
        m.set(x0 + dx, y, 1, shade(col, 0.95), 0.035);
      }
    }
  }
  const posts = [];
  const step = 64;
  const count = Math.max(1, Math.round(L / step));
  for (let i = 0; i <= count; i++) posts.push(Math.round(xs + (L * i) / count));
  for (const px of posts) {
    const tall = gateEnds && (px === posts[0] || px === posts[posts.length - 1]);
    const H = tall ? 34 : 27;
    m.box(px - 3, 0, -3, px + 3, H, 3, (x, y, z) => pick([0x7a5230, 0x6f4a2b, 0x835a35], x, y, z, 66), 0.04);
    m.box(px - 4, H, -4, px + 4, H + 2, 4, 0xc89a62, 0.04);
    m.box(px - 2, H + 2, -2, px + 2, H + 3, 2, 0xd8aa70, 0.03);
    if (tall) {
      m.box(px - 2, H + 3, -2, px + 2, H + 8, 2, 0xffd36a, 0.02);
      m.box(px - 3, H + 8, -3, px + 3, H + 9, 3, 0x3a3a3a, 0.02);
      m.box(px - 1, H + 9, -1, px + 1, H + 10, 1, 0x3a3a3a, 0.02);
    }
  }
  return m;
}

function buildFence(group) {
  const add = (len, cx, cz, rot, gate) => place(group, fenceRun(len, gate), 1 / 16, cx, 0, cz, rot);
  const gx = 2.4;
  add(YARD.x - gx, -(YARD.x + gx) / 2, YARD.z, 0, true);
  add(YARD.x - gx, (YARD.x + gx) / 2, YARD.z, 0, true);
  const houseGap = HOUSE.half + 0.7;
  add(YARD.x - houseGap, -(YARD.x + houseGap) / 2, -YARD.z, Math.PI);
  add(YARD.x - houseGap, (YARD.x + houseGap) / 2, -YARD.z, Math.PI);
  const gap = 1.25;
  const seg = YARD.z - gap;
  add(seg, YARD.x, -(YARD.z + gap) / 2, Math.PI / 2);
  add(seg, YARD.x, (YARD.z + gap) / 2, Math.PI / 2);
  add(YARD.z * 2, -YARD.x, 0, -Math.PI / 2);
}

/* ------------------------------------------------------------------- house */

function windowCut(m, cx, y0, w, h, z) {
  const hw = w / 2;
  m.delBox(cx - hw, y0, z - 2, cx + hw, y0 + h, z);
  m.box(cx - hw, y0, z - 1, cx + hw, y0 + h, z, (x, y) => {
    const diag = (x - cx + y + 22) % 14 < 2;
    const g = (y - y0) / h;
    return diag ? 0xbde2e6 : mix(0x366584, 0x85c8df, g);
  }, 0.02);
  const f = 0xf3ecdc;
  m.box(cx - hw - 1, y0 - 1, z - 1, cx + hw + 1, y0 + 1, z + 1, f, 0.02);
  m.box(cx - hw - 1, y0 + h - 1, z - 1, cx + hw + 1, y0 + h + 1, z + 1, f, 0.02);
  m.box(cx - hw - 1, y0, z - 1, cx - hw + 1, y0 + h, z + 1, f, 0.02);
  m.box(cx + hw - 1, y0, z - 1, cx + hw + 1, y0 + h, z + 1, f, 0.02);
  m.box(cx - 1, y0, z - 1, cx + 1, y0 + h, z + 1, f, 0.02);
  m.box(cx - hw, y0 + h / 2 - 1, z - 1, cx + hw, y0 + h / 2 + 1, z + 1, f, 0.02);
  m.box(cx - hw - 3, y0 - 3, z, cx + hw + 3, y0 - 1, z + 3, 0xcfc6b0, 0.03);
  m.box(cx - hw - 2, y0 + h + 1, z, cx + hw + 2, y0 + h + 3, z + 1, f, 0.02);
  for (const s of [-1, 1]) {
    const sx0 = s < 0 ? cx - hw - 7 : cx + hw + 1;
    m.box(sx0, y0 - 1, z, sx0 + 6, y0 + h + 1, z + 1, (x, y) => (y % 3 === 0 ? 0x2f5f3a : 0x3f7a4a), 0.03);
  }
  if (y0 < 40) {
    // Sill planter, bracketed below the casement. It disappears with the wall.
    m.box(cx - hw, y0 - 6, z, cx + hw, y0 - 3, z + 5, 0x8e4d34, 0.04);
    m.box(cx - hw - 1, y0 - 4, z + 4, cx + hw + 1, y0 - 3, z + 6, 0xe29052, 0.03);
    for (let x = cx - hw; x < cx + hw; x++) {
      const top = y0 - 1 + Math.floor(hash3(x, 2, z) * 3);
      m.box(x, y0 - 3, z + 3, x + 1, top, z + 5, pick([0x438146, 0x599942, 0x84b749], x, top, z), 0.04);
      if (x % 2) m.set(x, top, z + 4, pick([0xf25762, 0xff9b7e, 0xffc944, 0xffefd4], x, top, z), 0.02);
      if (x % 5 === 0) m.box(x, y0 - 6, z + 6, x + 1, y0 - 2, z + 7, 0x529457);
    }
  }
}

const FRONT_WINDOWS = [
  ...[-112, -78, -42, 42, 78, 112].map(x => [x, 24, 18, 26]),
  ...[-112, -70, 70, 112].map(x => [x, 68, 16, 18]),
];

function buildHouse() {
  const m = new VoxelModel();
  const facade = new VoxelModel();
  const roof = new VoxelModel();
  const X0 = -Math.round(HOUSE.half * 8);
  const X1 = Math.round(HOUSE.half * 8);
  const WZ = -112;
  const BACK = Math.round(HOUSE.back * 8) - 8;
  const WALL_H = 96;
  const siding = 0xe6d8b0;
  facade.box(X0, 6, WZ - 2, X1, WALL_H, WZ, (x, y, z) => (y % 4 === 3 ? shade(siding, 0.86) : shade(siding, 1 + ((x >> 4) % 2) * 0.0)), 0.025);
  facade.box(X0, 0, WZ - 2, X1, 6, WZ, (x, y, z) => pick([0x8c8e90, 0x7c7e80, 0x9a9c9c], x >> 2, y >> 1, z, 91), 0.05);
  facade.box(X0 - 1, WALL_H - 2, WZ - 2, X1 + 1, WALL_H, WZ + 1, 0xf3ecdc, 0.02);
  for (const window of FRONT_WINDOWS) windowCut(facade, ...window, WZ);
  facade.box(X0 - 1, 58, WZ - 2, X1 + 1, 62, WZ + 1, 0xf3ecdc, 0.02);
  facade.delBox(-9, 6, WZ - 2, 9, 42, WZ);
  facade.box(-9, 32, WZ - 1, 9, 42, WZ, (x, y) => {
    if (y === 32 || y >= 40 || x === -9 || x === 8 || x === -1 || x === 0) return 0x315b49;
    const diamond = Math.abs(Math.abs(x + 0.5) - 4.5) + Math.abs(y - 36);
    return diamond === 3 ? 0x254343 : diamond < 3 ? 0xffca63 : 0x62b3ac;
  }, 0.02);
  facade.box(-9, 30, WZ - 1, 9, 32, WZ + 1, 0xf3ecdc, 0.02);
  const df = 0xf3ecdc;
  facade.box(-11, 6, WZ - 1, -9, 44, WZ + 1, df, 0.02);
  facade.box(9, 6, WZ - 1, 11, 44, WZ + 1, df, 0.02);
  facade.box(-11, 42, WZ - 1, 11, 44, WZ + 1, df, 0.02);

  const OLD_BACK = -153;
  const yt = (z) => {
    const steep = WALL_H + 3 + Math.round((WZ - Math.max(z, OLD_BACK)) * 0.62);
    if (z >= OLD_BACK) return steep;
    return steep + Math.round((OLD_BACK - z) * 0.28);
  };
  for (let z = BACK; z <= -100; z++) {
    const top = yt(z);
    const row = Math.floor((-100 - z) / 3);
    for (let x = X0 - 6; x <= X1 + 6; x++) {
      const tile = Math.floor((x + (row % 2) * 4) / 8);
      const tone = hash3(tile, row, 0, 95);
      let col = tone < 0.33 ? 0x7d3f35 : tone < 0.66 ? 0x8f4a3b : 0x6f372f;
      if ((x + (row % 2) * 4) % 8 === 0) col = shade(col, 0.82);
      if ((-100 - z) % 3 === 0) col = shade(col, 0.86);
      for (let y = top - 3; y <= top; y++) roof.set(x, y, z, y === top ? col : shade(col, 0.7), 0.02);
    }
    if (z >= BACK && z < BACK + 3) for (let x = X0 - 6; x <= X1 + 6; x++) roof.set(x, top + 1, z, 0xb15a46, 0.03);
  }
  for (let z = BACK + 1; z < WZ; z++) {
    const top = yt(z) - 4;
    for (const x of [X0 - 3, X1 + 2]) for (let y = WALL_H; y <= top; y++) roof.set(x, y, z, siding, 0.03);
  }
  roof.box(56, 92, -146, 72, 136, -130, (x, y, z) => (y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 3) % 6 === 0 ? 0xcbbfa8 : pick([0xa04d3c, 0x934332, 0xb05a45], x, y, z, 97)), 0.03);
  roof.box(54, 136, -148, 74, 140, -128, 0x8a8a8a, 0.04);
  roof.delBox(58, 137, -146, 70, 140, -132);
  roof.box(58, 137, -146, 70, 138, -132, 0x2e2e2e, 0.02);

  m.box(-40, 0, WZ, 40, 6, -88, (x, y, z) => {
    if (y < 5) return 0x8d6a42;
    const board = Math.floor((z + 200) / 4);
    return (z + 200) % 4 === 0 ? 0x6e5030 : shade(pick([0xb98e5e, 0xc59a68, 0xae8454], board, 0, 0, 98), 1);
  }, 0.03);
  m.box(-32, 0, -88, 32, 4, -83, (x, y, z) => ((z + 200) % 5 === 0 ? 0x6e5030 : 0xb48957), 0.03);
  m.box(-32, 0, -83, 32, 2, -78, (x, y, z) => ((z + 200) % 5 === 0 ? 0x6e5030 : 0xae8454), 0.03);
  const rail = 0xf1ead8;
  const post = (x, z) => {
    m.box(x - 1, 6, z - 1, x + 2, 26, z + 2, rail, 0.02);
    m.box(x - 2, 26, z - 2, x + 3, 27, z + 3, 0xfff8e8, 0.02);
  };
  const runZ = (x) => {
    post(x, WZ + 1);
    post(x, -89);
    m.box(x, 21, WZ + 3, x + 1, 23, -89, rail, 0.02);
    m.box(x, 8, WZ + 3, x + 1, 10, -89, rail, 0.02);
    for (let z = WZ + 6; z < -91; z += 6) m.box(x, 10, z, x + 1, 21, z + 1, rail, 0.02);
  };
  runZ(-40);
  runZ(39);
  for (const [a, b] of [
    [-40, -33],
    [33, 40],
  ]) {
    post(a === -40 ? -40 : 38, -89);
    m.box(a, 21, -90, b, 23, -89, rail, 0.02);
    m.box(a, 8, -90, b, 10, -89, rail, 0.02);
    for (let x = a + 2; x < b; x += 6) m.box(x, 10, -90, x + 1, 21, -89, rail, 0.02);
  }
  post(-33, -89);
  post(32, -89);

  for (const x of [-46, -30, 28, 44]) m.box(x, 34, -108, x + 3, 36, -90, 0xf3ecdc, 0.02);
  m.box(-48, 34, -108, -16, 37, -105, 0x6e5030, 0.02);
  m.box(16, 34, -108, 48, 37, -105, 0x6e5030, 0.02);
  m.box(-48, 34, -93, -16, 37, -90, 0x6e5030, 0.02);
  m.box(16, 34, -93, 48, 37, -90, 0x6e5030, 0.02);
  for (const x of [-46, 42]) m.box(x, 6, -92, x + 4, 36, -88, 0xf3ecdc, 0.02);

  // Two trellises flank the doorway. Leave the approach and centre sightline open.
  for (const start of [-48, 16]) {
    for (let x = start; x < start + 32; x += 5) {
      m.box(x, 37, -111, x + 2, 39, -88, 0xb47744, 0.035);
    }
    for (let i = 0; i < 32; i++) {
      const x = start + i;
      const z = -91 + Math.round(Math.sin(i * 0.4) * 1.4);
      const color = pick([0x33744a, 0x62983b, 0x8fb84d], x, 2, z);
      m.box(x, 37, z - 2, x + 1, 40, z + 2, color);
      const hang = 2 + Math.floor(hash3(x, 2, z, 3) * 8);
      m.box(x, 38 - hang, -89, x + 1, 39, -87, color);
      if (hang > 3) {
        const tint = i % 3 ? 0xad75cc : 0xe4ade8;
        for (let j = 0; j < 6; j++) {
          const depth = j < 3 ? 3 : j < 5 ? 2 : 1;
          m.box(x, 40 - hang - j, -88, x + 1, 41 - hang - j, -88 + depth, mix(tint, 0xffedde, j * 0.12));
        }
      }
    }
  }

  // Deep green door canopy with brass trim and a pair of pilasters.
  facade.box(-14, 41, -112, 14, 44, -106, 0x315b49);
  facade.box(-15, 44, -112, 15, 45, -105, 0xd6a357);
  for (let x = -13; x <= 13; x++) {
    const top = 45 + Math.floor((13 - Math.abs(x)) * 0.55);
    facade.box(x, 45, -112, x + 1, top + 1, -107, 0x275044);
    facade.box(x, top, -112, x + 1, top + 2, -105, 0x638362);
    facade.set(x, top, -105, 0xf1bd6f);
  }
  for (const x of [-12, 10]) {
    facade.box(x, 6, -112, x + 2, 42, -109, 0x355c4c);
    for (const y of [7, 11, 36, 40]) facade.box(x-1, y, -112, x+3, y+1, -108, 0xd4a365);
  }
  for (const x of [-44, 44]) {
    m.box(x-3, 0, -93, x+3, 12, -87, 0x446648);
    m.box(x-4, 0, -94, x+4, 2, -86, 0x997862);
    for (const y of [12, 28, 33]) m.box(x-3, y, -93, x+3, y+1, -87, 0xd5a25e);
  }
  const clap = (x, y, z) => {
    if (y < 7) return pick([0x8c8e90, 0x7c7e80, 0x9a9c9c], x >> 2, y, z >> 2, 91);
    if (y % 5 === 4) return shade(siding, 0.74);
    const board = (Math.floor(x / 10) + Math.floor(z / 10)) & 1;
    return shade(siding, board ? 1 : 0.9);
  };
  const skin = (x0, z0, x1, z1) => {
    facade.box(x0, 0, z0, x1, 140, z1, (x, y, z) => {
      const top = yt(z) - 4;
      if (y >= top) return null;
      if (y > 56 && y < 60) return 0xf3ecdc;
      if (y > top - 3) return 0xf3ecdc;
      return clap(x, y, z);
    }, 0.02);
  };
  skin(-133, -188, -132, -111);
  skin(132, -188, 133, -111);
  skin(-132, -188, 132, -187);
  const flowerCols = [0xf6f3ea, 0xf5d547, 0xf08ab0, 0xb48be8, 0xff7f5f];
  const punch = (x, z0, z1, y0, h, fx) => {
    for (let z = z0; z < z1; z++) {
      for (let y = y0; y < y0 + h; y++) {
        facade.del(x, y, z);
        const pane = (z + y) % 8 < 2 ? 0xd7eef8 : mix(0x6fa6c8, 0xc5e4f4, (y - y0) / h);
        facade.set(x, y, z, pane, 0.01);
      }
    }
    const f = 0xf3ecdc;
    facade.box(fx, y0 - 1, z0 - 1, fx + 1, y0 + 1, z1 + 1, f, 0.02);
    facade.box(fx, y0 + h - 1, z0 - 1, fx + 1, y0 + h + 1, z1 + 1, f, 0.02);
    facade.box(fx, y0, z0 - 1, fx + 1, y0 + h, z0 + 1, f, 0.02);
    facade.box(fx, y0, z1 - 1, fx + 1, y0 + h, z1 + 1, f, 0.02);
    facade.box(fx, y0 - 3, z0, fx + 1, y0 - 1, z1, 0xcfc6b0, 0.02);
  };
  const sideWin = (x, zc, y0, h, w, outward) => {
    const z0 = zc - (w >> 1);
    const z1 = zc + (w >> 1);
    const fx = outward < 0 ? x - 1 : x + 1;
    punch(x, z0, z1, y0, h, fx);
    facade.box(fx, y0, z0 - 4, fx + 1, y0 + h, z0 - 1, 0x2f5f3a, 0.03);
    facade.box(fx, y0, z1 + 1, fx + 1, y0 + h, z1 + 4, 0x3f7a4a, 0.03);
    if (y0 < 40) {
      for (let z = z0; z < z1; z += 2) {
        facade.set(fx, y0 - 2, z, 0x3f8a2a, 0.04);
        facade.set(fx, y0 - 1, z, pick(flowerCols, z, y0, x, 7), 0.02);
      }
    }
  };
  for (const [x, outward] of [[-133, -1], [132, 1]]) {
    sideWin(x, -164, 26, 22, 14, outward);
    sideWin(x, -136, 26, 22, 14, outward);
    sideWin(x, -150, 68, 16, 12, outward);
  }
  const backWin = (xc) => {
    const x0 = xc - 7;
    const x1 = xc + 7;
    const y0 = 28;
    const h = 20;
    const z = -188;
    for (let x = x0; x < x1; x++) {
      for (let y = y0; y < y0 + h; y++) {
        facade.del(x, y, z);
        facade.set(x, y, z, (x + y) % 8 < 2 ? 0xd7eef8 : 0x8fbfdc, 0.01);
      }
    }
    facade.box(x0 - 1, y0 - 1, z - 1, x1 + 1, y0 + 1, z, 0xf3ecdc, 0.02);
    facade.box(x0 - 1, y0 + h - 1, z - 1, x1 + 1, y0 + h + 1, z, 0xf3ecdc, 0.02);
    facade.box(x0 - 1, y0, z - 1, x0 + 1, y0 + h, z, 0xf3ecdc, 0.02);
    facade.box(x1 - 1, y0, z - 1, x1 + 1, y0 + h, z, 0xf3ecdc, 0.02);
  };
  backWin(-48);
  backWin(48);
  for (let y = 8; y < 78; y++) {
    const z = -158 + Math.round(Math.sin(y * 0.35) * 2);
    facade.set(-134, y, z, y % 4 === 0 ? 0x4a9a38 : 0x2f6a28, 0.05);
    facade.set(134, y, z + 6, y % 4 === 0 ? 0x4a9a38 : 0x2f6a28, 0.05);
  }
  return { shell: m, roof, facade };
}

/* -------------------------------------------------------------------- beds */

// Enamel nameplates share the exact wording of the field task destinations.
// Five bits per row keeps the lettering crisp at the same scale as the rivets.
export const BED_NAMES = ['W HOUSE', 'W MID', 'W GATE', 'E HOUSE', 'E MID', 'E GATE'];
const LETTERS = {
  W:[17,17,17,21,21,21,10], E:[31,16,16,30,16,16,31],
  H:[17,17,17,31,17,17,17], O:[14,17,17,17,17,17,14],
  U:[17,17,17,17,17,17,14], S:[15,16,16,14,1,1,30],
  M:[17,27,21,21,17,17,17], I:[31,4,4,4,4,4,31],
  D:[30,17,17,17,17,17,30], G:[15,16,16,23,17,17,14],
  A:[14,17,17,31,17,17,17], T:[31,4,4,4,4,4,4],
};

export function bedPlates() {
  const parts = BEDS.map(({x,z},i) => {
    const label = BED_NAMES[i];
    const faces = [];
    const add = (g, color, u, v, depth) => {
      const tint = new THREE.Color(color);
      const rgb = new Float32Array(g.attributes.position.count * 3);
      for (let k=0; k<rgb.length; k+=3) tint.toArray(rgb,k);
      g.setAttribute('color', new THREE.BufferAttribute(rgb,3));
      faces.push(g.translate(u,v,depth));
    };
    const enamel = x < 0 ? 0x13514d : 0x334369;
    const brass = 0xf6bc60;
    add(new THREE.BoxGeometry(50,13,3), brass, 0,6.5,-0.5);
    add(new THREE.PlaneGeometry(48,11), enamel, 0,6.5,1.05);
    for (const end of [-22.5,22.5]) add(new THREE.BoxGeometry(1.5,1.5,1),brass,end,6.5,1.5);
    let left = 1 - label.length*3;
    for (const ch of label) {
      if (ch === ' ') { left += 4; continue; }
      LETTERS[ch].forEach((bits,row) => {
        for (let col=0; col<5; col++) {
          if (bits & (16 >> col)) add(new THREE.PlaneGeometry(1,1),0xfff4cd,left+col+0.5,9.5-row,1.12);
        }
      });
      left += 6;
    }
    // Tilt towards the raised camera. The lower edge is seated in the cedar rail.
    const plate = mergeGeometries(faces);
    for (const face of faces) face.dispose();
    return plate.scale(1/22,1/22,1/22).rotateX(-0.68).translate(x,0.6,z+2.44);
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

export function buildBed() {
  const m = new VoxelModel();
  const iron = 0x254743, brass = 0xd5984e;
  // Shallow furrows, flakes of bark and a loose straw collar at each plot.
  m.box(-42, 0, -36, 42, 7, 36, (x,y,z) => {
    const row = Math.cos(z*1.2 + Math.sin(x*0.25)*0.5);
    return shade(0x503423, 0.94 + row*0.14 + hash3(x,1,z,101)*0.18);
  });
  for (let x=-41; x<42; x++) for (let z=-35; z<36; z++) {
    const r = Math.hypot(Math.abs(x+0.5)-22.4, Math.abs(z+0.5)-19.2);
    const grain = hash3(x,0,z,16);
    if (r < 11 || Math.abs(x) > 37) continue;
    if (r < 14.8 && grain > 0.57) {
      m.set(x, 7, z, pick([0xc68a48,0x86572f,0xdda75b,0xad6b35],x,1,z,18));
    } else if (grain > 0.97) {
      m.box(x,7,z,x+2,8,z+1,grain > 0.991 ? 0x946039 : 0x6c482d);
    }
  }
  // Paired supply rails and four inward facing emitters.
  for (const side of [-1,1]) {
    const x = side*36;
    m.box(x-1,7,-35,x+1,9,35,iron);
    for (const z of [-19,19]) {
      m.box(x-2,7,z-2,x+2,10,z+2,brass);
      m.box(x-1,10,z-1,x+1,11,z+1,0x55acb1);
      m.box(Math.min(x,side*32),8,z-1,Math.max(x,side*32),10,z+1,iron);
    }
    for (const z of [-34,0,34]) m.box(x-2,7,z-1,x+2,10,z+1,brass);
  }
  m.box(-35,7,-35,35,9,-33,iron);
  // Cedar boards have darker joints, a painted sill and metal straps.
  const plank = (xa,za,xb,zb) => {
    const alongX = xb-xa > zb-za;
    m.box(xa,0,za,xb,10,zb,(x,y,z) => {
      const u = alongX ? x : z;
      const v = alongX ? z : x;
      if (y < 2 || y === 8) return iron;
      if (y === 4) return 0x643622;
      if (y === 9) return Math.abs(v+0.5) === (alongX ? 36.5 : 42.5) ? 0xf1b760 : 0xc0783c;
      return shade(0xa95931, 0.9 + hash3(u >> 3,y,v,103)*0.25);
    },0.025);
  };
  for (const z of [-39,36]) plank(-45,z,45,z+3);
  for (const x of [-45,42]) plank(x,-36,x+3,36);
  for (const side of [-1,1]) {
    for (const u of [-21,21]) {
      const z = side*38, x = side*44;
      m.box(u-2,0,z-2,u+2,11,z+2,iron);
      m.box(x-2,0,u-2,x+2,11,u+2,iron);
      m.box(u-1,11,z-1,u+1,12,z+1,brass);
      m.box(x-1,11,u-1,x+1,12,u+1,brass);
    }
    for (const x of [-43,43]) {
      const z = side*37;
      m.box(x-3,0,z-3,x+3,12,z+3,iron);
      for (const y of [2,10]) m.box(x-3,y,z-3,x+3,y+1,z+3,brass);
      m.box(x-4,12,z-4,x+4,13,z+4,0x183834);
      m.box(x-3,13,z-3,x+3,14,z+3,0xe9b763);
      m.box(x-2,14,z-2,x+2,15,z+2,0x317a70);
      m.box(x-1,15,z-1,x+1,16,z+1,0xffcc72);
    }
  }
  return m;
}

export function buildSoilPatch() {
  const m = new VoxelModel();
  for (let x=-14; x<14; x++) for (let z=-14; z<14; z++) {
    const d = Math.hypot(x+0.5,z+0.5);
    if (d > 13.2 + hash3(x,0,z,10)*0.8) continue;
    const grain = hash3(x,0,z,14);
    // A shallow planting hollow keeps even the first sprout above the soil.
    const h = d < 2.7 ? 2 : Math.max(1,Math.round(3.2 - 2.5*d/14 + grain));
    const tone = grain > 0.97 ? 0xc29e73 : grain < 0.08 ? 0x422a20 : 0x835639;
    m.box(x,0,z,x+1,h,z+1,shade(tone, d < 2.7 ? 0.56 : 0.9 + grain*0.22));
  }
  return m;
}

/* ------------------------------------------------------------------- props */

const SHED_AT = { x: 16, z: -9.5 };
const SHED_VX = 16;
const SHED_L = {
  x0: -48,
  x1: 48,
  z0: -40,
  z1: 116,
  door0: -38,
  door1: -6,
  // Preserve the saved row order while leaving room for the workbench.
  beams: [24, -4, -20],
  pegs: [-26, -14, 12, 24],
};
const shedWX = (lx) => SHED_AT.x + lx / SHED_VX;
const shedWZ = (lz) => SHED_AT.z + lz / SHED_VX;

export function buildShed() {
  const front = new VoxelModel();
  const m = new VoxelModel();
  const { x0, x1, z0, z1, door0, door1 } = SHED_L;
  const wallH = 54;
  const siding = (x, y, z) => ((x + z + 100) % 8 === 0 ? 0x6e8c5e : pick([0x86a574, 0x7f9e6e, 0x8caa7a], x >> 3, 0, z, 121));
  const sideSiding = (x, y, z) => ((z + 100) % 8 === 0 ? 0x6e8c5e : 0x86a574);
  m.box(x0 - 1, 0, z0 - 1, x1 + 1, 3, z1 + 1, (x, y, z) => pick([0x8c8e90, 0x7c7e80], x >> 2, 0, z >> 2, 122), 0.05);
  front.box(x0+2, 3, z1 - 2, x1-2, wallH, z1, siding, 0.03);
  m.box(x0, 3, z0, x1, wallH, z0 + 2, siding, 0.03);
  m.box(x0, 3, z0, x0 + 2, wallH, z1, sideSiding, 0.03);
  m.box(x1 - 2, 3, z0, x1, wallH, z1, sideSiding, 0.03);
  front.delBox(door0, 3, z1 - 3, door1, 44, z1 + 1);
  const fr = 0x4d3320;
  front.box(door0 - 1, 3, z1 - 1, door0 + 1, 46, z1 + 1, fr, 0.02);
  front.box(door1 - 1, 3, z1 - 1, door1 + 1, 46, z1 + 1, fr, 0.02);
  front.box(door0 - 1, 44, z1 - 1, door1 + 1, 46, z1 + 1, fr, 0.02);
  const punchWindow = (wx0, wy0, wx1, wy1, wz0, wz1) => {
    front.delBox(wx0, wy0, wz0, wx1, wy1, wz1);
    front.box(wx0, wy0, wz0, wx1, wy1, wz1, (x, y) => ((x + y) % 9 < 2 ? 0xd5ecf7 : 0x74a8c6), 0.02);
    const f = 0xf3ecdc;
    front.box(wx0 - 1, wy0 - 1, wz0, wx1 + 1, wy0 + 1, wz1 + 1, f, 0.02);
    front.box(wx0 - 1, wy1 - 1, wz0, wx1 + 1, wy1 + 1, wz1 + 1, f, 0.02);
    front.box(wx0 - 1, wy0, wz0, wx0 + 1, wy1, wz1 + 1, f, 0.02);
    front.box(wx1 - 1, wy0, wz0, wx1 + 1, wy1, wz1 + 1, f, 0.02);
    front.box(wx0 + (wx1 - wx0) / 2 - 1, wy0, wz0, wx0 + (wx1 - wx0) / 2 + 1, wy1, wz1 + 1, f, 0.02);
    front.box(wx0, wy0 + (wy1 - wy0) / 2 - 1, wz0, wx1, wy0 + (wy1 - wy0) / 2 + 1, wz1 + 1, f, 0.02);
  };
  punchWindow(22, 20, 42, 38, z1 - 2, z1);
  // A side window needs its mullions in the Z plane.
  for (const z of [36, -22]) {
    m.box(x1-2,18,z,x1,36,z+18,(x,y,k) => (y+k+64)%9<2 ? 0xe2faf7 : 0x7db2bc);
    for (const y of [17,26,35]) m.box(x1-3,y,z-1,x1+1,y+2,z+19,0xffeac1);
    for (const k of [z-1,z+8,z+17]) m.box(x1-3,17,k,x1+1,37,k+2,0xffeac1);
    m.box(x1-5,15,z-2,x1,17,z+20,0x945631);
  }
  front.box(20, 14, z1, 44, 19, z1 + 3, 0x8a5a30, 0.04);
  front.box(21, 17, z1 + 1, 43, 19, z1 + 2, 0x4b3424, 0.05);
  const fc = [0xf08ab0, 0xf5d547, 0xf6f3ea, 0xb48be8];
  for (let x = 22; x < 43; x += 2) {
    front.set(x, 19, z1 + 2, 0x3f8a2a, 0.05);
    front.set(x, 20, z1 + 2, pick(fc, x, 0, 0, 124), 0.03);
    front.set(x, 19, z1 + 3, 0x4a9a30, 0.05);
  }
  m.box(x0 + 2, 0, z0 + 2, x1 - 2, 1, z1 - 2, 0x3a2a1c, 0.05);
  // Staggered pine floorboards above the masonry slab.
  m.box(x0 + 2, 2, z0 + 2, x1 - 2, 3, z1 - 2, (x, y, z) => {
    const plank = Math.floor(x / 6);
    const end = (z + 160 + (plank & 1) * 17) % 34;
    if (x % 6 === 0 || end === 0) return 0x644536;
    return shade(0x9c7251, 0.88 + 0.25 * hash3(plank, 0, Math.floor((z + (plank & 1) * 17) / 34)));
  }, 0.035);
  for (const x of [x0 + 2, x1 - 4]) {
    m.box(x, 3, z0, x + 2, 7, z1, 0x573f31);
    m.box(x, 40, z0, x + 2, 43, z1, 0xdec29b);
    for (let z = z0 + 3; z < z1; z += 36) m.box(x, 6, z, x + 2, wallH, z + 3, 0x926237);
  }
  const roof = new VoxelModel();
  const peak = (x) => wallH + Math.round((1 - Math.min(1, Math.abs(x) / 48)) * 22);
  for (let z = z0 - 6; z <= z1 + 6; z++) {
    const row = Math.floor((z - z0) / 3);
    for (let x = -54; x <= 54; x++) {
      const top = peak(x);
      const tile = Math.floor((z + (row % 2) * 4) / 8);
      let col = hash3(tile, row, x < 0 ? 1 : 0, 125) < 0.5 ? 0x9b4a3a : 0x8a3e31;
      if ((z + (row % 2) * 4) % 8 === 0) col = shade(col, 0.82);
      if (Math.abs(x) % 3 === 0) col = shade(col, 0.9);
      for (let y = top - 2; y <= top; y++) roof.set(x, y, z, y === top ? col : shade(col, 0.7), 0.02);
    }
    if (Math.abs(z % 28) <= 1) for (let x = -54; x <= 54; x++) roof.set(x, peak(x) + 1, z, 0xb85a48, 0.03);
  }
  for (const gz of [z0, z1 - 2]) {
    for (let x = x0; x < x1; x++) {
      const top = peak(x);
      for (let y = wallH - 2; y <= top; y++) roof.set(x, y, gz, 0x86a574, 0.03);
      roof.set(x, top, gz + 1, 0x6e8c5e, 0.03);
    }
  }
  shedFloor(m, SHED_L.beams);
  return { shell: m, front, roof };
}

function buildDoorLeaf(dir) {
  const m = new VoxelModel();
  const x0 = dir > 0 ? 1 : -16;
  const x1 = dir > 0 ? 16 : -1;
  m.box(x0, 3, -1, x1, 44, 1, (x, y) => (Math.abs(x) % 6 === 0 ? 0x5a3d25 : pick([0x7a5636, 0x6d4c30], x, y, 0, 123)), 0.03);
  line3(m, dir > 0 ? 2 : -2, 8, 0, dir > 0 ? 13 : -13, 40, 0, 0x4d3320, 2);
  const hx = dir > 0 ? 12 : -14;
  m.box(hx, 20, 1, hx + 2, 27, 2, 0xe9ba3e, 0.02);
  return m;
}

// Profile turned around the Y axis. Tinted glass, leaf seal and knurled brass
// lid share one opaque surface so two rows sort correctly from every angle.
export function cureJarGeometry() {
  const rings = [
    [0,0], [0.122,0], [0.152,0.024], [0.16,0.04], [0.16,0.054],
    [0.156,0.06], [0.156,0.14], [0.157,0.155], [0.157,0.168],
    [0.157,0.208], [0.157,0.251], [0.157,0.29], [0.157,0.303],
    [0.156,0.317], [0.156,0.398], [0.155,0.424], [0.14,0.462],
    [0.116,0.478], [0.116,0.51], [0.136,0.514], [0.14,0.525],
    [0.14,0.56], [0.135,0.572], [0.11,0.574], [0.104,0.568],
    [0.079,0.568], [0,0.568],
  ];
  const segments = 48;
  const geo = new THREE.LatheGeometry(rings.map(([x,y]) => new THREE.Vector2(x,y)), segments);
  const colors = [], color = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    const col = i % segments;
    const a = Math.min(col, segments - col);
    for (let j = 0; j < rings.length; j++) {
      let tint = mix(0x386040, 0x8eba5d, hash3(col, j, 0));
      if (j < 5 || j >= 15) tint = [0x285052, 0xa8ece5, 0x518e83][j % 3];
      if (col === 6 || col === 32 || col === 41) tint = 0xd9fbf9;
      if (j >= 7 && j <= 12 && a < 8) {
        tint = j === 7 || j === 12 || a === 7 ? 0xcca563 : 0xf5e4bd;
        if ((a === 0 || (a === 2 && j === 10) || (a === 1 && j === 9)) && j > 7 && j < 12) tint = 0x146247;
      }
      if (j >= 19) tint = [0x754124, 0xeab757, col % 2 ? 0xb57538 : 0xf3cb68,
        0xffdd80, 0xb87841, 0x194339, 0x397450, 0xffdc69][j - 19];
      color.setHex(tint);
      colors.push(color.r, color.g, color.b);
    }
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  return geo;
}

export function buildShedInterior() {
  const m = new VoxelModel();
  const wood = 0x8a5e36;
  for (const z of SHED_L.beams) {
    m.box(-34, 22, z - 1, 34, 24, z + 1, wood, 0.03);
    m.box(-34,23,z,34,24,z+1,0xc48747);
    for (const side of [-1,1]) {
      const a=side*35;
      m.box(a-2,3,z-2,a+2,7,z+2,0x203f3e);
      m.box(a-2,7,z-2,a+2,8,z+2,0xe9aa45);
      for (let i=0;i<6;i++) m.box(a-side*i-1,16+i,z-1,a-side*i+2,18+i,z+1,wood);
    }
    // Enamel rail, brass collars and inset bolts at both ends.
    m.box(-34,23,z-2,34,25,z+2,0x184745);
    m.box(-34,24,z-1,34,25,z+1,0x3d8472);
    for (const x of [-32,-7,6,31]) {
      m.box(x-1,22,z-2,x+1,26,z+2,0xe6a33f);
      m.set(x,26,z,0xffe7a4);
    }
    for (const x of SHED_L.pegs) {
      m.box(x-1, 21, z-1, x+2, 25, z+2, 0x4b413c);
      m.box(x, 20, z, x+1, 26, z+2, 0xe4aa54);
    }
    for (const x of [-37, 34]) {
      m.box(x, 8, z-2, x+3, 25, z+2, 0x68442b);
      m.box(x-1, 20, z-2, x+4, 23, z+2, 0xb17343);
    }
  }
  // Brass hygrometer set into the nearest rail, angled face visible from above.
  const front = SHED_L.beams[0];
  for (let a=-5;a<=5;a++) for (let b=-5;b<=5;b++) {
    const r = Math.hypot(a,b);
    if (r > 5.4) continue;
    const y = 25 - Math.floor(b * 0.5);
    m.box(a,21,front+b,a+1,y+1,front+b+1,0x1e4243);
    m.set(a,y,front+b,r>4.3 ? 0xf8bb58 : r>3.3 ? 0x227464 : 0xffedae);
    if (a===-b && a>=0 && a<4) m.set(a,y+1,front+b,0xbe4125);
  }
  // Both jar counters are level with the item anchors at 10/16.
  for (const x of [-43,28]) {
    m.box(x,3,50,x+15,9,104,0x163731);
    m.box(x,8,49,x+15,10,105,0xb5783c);
    m.box(x+1,9,50,x+14,10,104,0x285b51);
    const face=x<0 ? x+15 : x-1;
    for (let z=50;z<104;z+=9) {
      m.box(face,4,z,face+1,8,z+8,0x428475);
      m.box(face,6,z+3,face+1,7,z+5,0xffc672);
      m.box(x,9,z,x+15,10,z+1,0xe6b465);
    }
  }
  // Round cork coasters and brass corner inlays set flush with the counter.
  for (const cx of [-33,32]) for (const cz of [54,63,72,80,89,98]) {
    for (let x=-4;x<=4;x++) for (let z=-4;z<=4;z++) {
      const r = Math.hypot(x,z);
      if (r<4.25) m.set(cx+x,9,cz+z,r>3.35 ? 0xe9bd72 : r>2.6 ? 0x603720 : 0xab6a3a);
    }
    m.set(cx+Math.sign(cx)*6,9,cz,0xfee4a4);
  }
  const lit = new VoxelModel();
  workshop(m, lit);
  return { furniture: m, lit, beams: SHED_L.beams, pegs: SHED_L.pegs };
}


const EAVES = 3.75;

function buildGreenhouse() {
  const frame = new VoxelModel();
  const roof = new VoxelModel();
  const hx = 48;
  const hz = 48;
  const WH = 36;
  const white = 0xe0ede3;
  frame.box(-hx, 0, -hz, hx, 8, hz, (x, y, z) => pick([0x9a6a3c, 0x8e6035, 0xa4743f], x >> 3, y >> 2, z >> 3, 131), 0.04);
  frame.delBox(-hx + 2, 6, -hz + 2, hx - 2, 8, hz - 2);
  frame.box(-hx + 2, 0, -hz + 2, hx - 2, 6, hz - 2, 0x4b3424, 0.05);
  for (const px of [-hx, hx - 3]) for (const pz of [-hz, hz - 3]) frame.box(px, 8, pz, px + 3, WH + 1, pz + 3, white, 0.01);
  const rt = (z) => EAVES * 16 + Math.round((hz - Math.abs(z)) * 0.5);
  for (const z of [-hz, hz - 3]) {
    frame.box(-hx, WH - 1, z, hx, WH + 1, z + 3, white, 0.01);
    frame.box(-hx, 8, z, hx, 10, z + 3, white, 0.01);
    for (let x = -hx + 24; x < hx - 2; x += 24) frame.box(x - 1, 8, z, x + 1, WH, z + 3, white, 0.01);
  }
  for (const x of [-hx, hx - 3]) {
    frame.box(x, WH - 1, -hz, x + 3, WH + 1, hz, white, 0.01);
    frame.box(x, 8, -hz, x + 3, 10, hz, white, 0.01);
    for (let z = -hz + 24; z < hz - 2; z += 24) frame.box(x, 8, z - 1, x + 3, WH, z + 1, white, 0.01);
  }
  // Hide the upper glazing bars together with the roof during cutaway.
  const eaves = EAVES * 16;
  for (const z of [-hz, hz-3]) {
    roof.box(-hx, eaves-2, z, hx, eaves+1, z+3, 0x397878);
    roof.box(-hx, eaves, z, hx, eaves+1, z+3, 0xd1985f);
    for (let x = -46; x <= 46; x += 23) roof.box(x-1, WH, z, x+1, eaves, z+3, 0xd2e1ce);
  }
  for (const x of [-hx,hx-3]) {
    for (const z of [-24,0,24]) roof.box(x,WH,z-1,x+3,eaves,z+1,0xd2e1ce);
    roof.box(x,eaves-2,-hz,x+3,eaves,hz,0x397878);
  }
  for (let x = -hx; x < hx; x += 16) {
    for (let z = -hz; z < hz; z++) {
      const t = rt(z);
      roof.box(x, t, z, x + 2, t + 2, z + 1, white, 0.01);
    }
  }
  roof.box(-hx, EAVES * 16 + 24, -2, hx, EAVES * 16 + 26, 2, white, 0.01);
  for (let z = -hz; z <= hz; z++) {
    const t = rt(z);
    for (const x of [-hx, hx - 3]) roof.box(x, EAVES * 16, z, x + 3, t, z + 1, (xx, yy, zz) => (yy === t - 1 ? white : null), 0.01);
  }
  frame.delBox(-10, 8, hz - 3, 10, WH, hz);
  frame.box(-11, 8, hz - 3, -9, WH, hz, white, 0.01);
  frame.box(9, 8, hz - 3, 11, WH, hz, white, 0.01);
  frame.box(-11, WH - 3, hz - 3, 11, WH - 1, hz, white, 0.01);
  // Copper ridge vent and sill flashing. Leave the walkable doorway clear.
  roof.box(-hx - 1, eaves + 26, -3, hx + 1, eaves + 28, 3, 0xb16f40, 0.025);
  for (const z of [-hz, hz - 3]) {
    frame.box(-hx, WH, z, hx, WH + 2, z + 3, 0x38827e, 0.025);
    for (const x of [-hx, hx - 4]) frame.box(x, 0, z, x + 4, WH + 2, z + 3, 0x397274, 0.02);
  }
  frame.delBox(-10, 0, hz - 3, 10, 10, hz);
  for (const x of [-12, 9]) frame.box(x, 0, hz - 3, x + 3, WH - 2, hz + 1, 0x45897e);
  frame.box(-13, WH - 4, hz, 13, WH - 1, hz + 2, 0xd89350);
  for (const z of [-24, 24]) roof.box(-hx, rt(z), z, hx, rt(z) + 1, z + 1, 0x87bbaf);
  for (const h of [12, 24]) frame.box(-44, h, -46, 44, h+1, -44, 0x397572);
  for (const side of [-1, 1]) {
    const x = side * 45;
    frame.box(x - 2, 0, 48, x + 2, 37, 50, 0x925933);
    for (const y of [3, 16, 29, 36]) frame.box(x-3, y, 48, x+3, y+2, 51, 0xeaa657);
    for (const h of [15, 28]) frame.box(x-1, h, -45, x+1, h+1, 45, 0x488d81);
    // Capillary lines on the rear wall, clear of the four growing positions.
    frame.box(side*40 - 2, 9, -46, side*40 + 2, 30, -43, 0x357374);
  }
  frame.box(-11, 6, -45, 11, 7, 48, (x, y, z) => z % 7 ? 0xb28b59 : 0x674c34);
  frame.box(-36, 12, -44, 36, 14, -39, 0x9a6a3c, 0.04);
  for (let x = -33; x <= 33; x += 6) {
    frame.box(x-2, 14, -44, x+2, 19, -40, x % 4 === 1 ? 0x55a794 : 0xd38851);
    frame.box(x-1, 19, -43, x+1, 21, -41, 0xe4d9ae);
  }
  return { frame, roof };
}

// Continuous sloped panes eliminate double reflections on stepped voxel faces.
// The front panes stop at the jambs. A single transparent draw covers both gables.
export function greenhousePanes() {
  const pos = [], colors = [], indices = [];
  const tint = new THREE.Color();
  function pane(a, b, c, d) {
    const i = pos.length / 3;
    for (const [x, y, z] of [a, b, c, d]) {
      pos.push(x, y, z);
      tint.setHex(mix(0x317e88, 0xa8e9fa, y / (EAVES + 1.5)));
      colors.push(tint.r, tint.g, tint.b);
    }
    indices.push(i, i+1, i+2);
    if (c !== d) indices.push(i, i+2, i+3);
  }
  for (const side of [-1, 1]) {
    const w = side * 2.91, jamb = side * 0.65;
    pane([w,0.55,-2.91], [w,0.55,2.91], [w,EAVES,2.91], [w,EAVES,-2.91]);
    const peak = [w,EAVES + 1.5,0];
    pane([w,EAVES,-2.91], [w,EAVES,2.91], peak, peak);
    pane([-2.91,EAVES,w], [2.91,EAVES,w], [2.91,EAVES + 1.5,0], [-2.91,EAVES + 1.5,0]);
    pane([jamb,0.55,2.91], [w,0.55,2.91], [w,EAVES,2.91], [jamb,EAVES,2.91]);
  }
  pane([-2.91,0.55,-2.91], [2.91,0.55,-2.91], [2.91,EAVES,-2.91], [-2.91,EAVES,-2.91]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const glass = new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({
    vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    opacity: 0.24, emissive: 0x123638, specular: 0xf5feff, shininess: 32, forceSinglePass: true,
  }));
  glass.renderOrder = 2;
  return glass;
}

function buildPicnic() {
  const m = new VoxelModel();
  const w = (x, y, z) => pick([0xb08050, 0xa57648, 0xbb8a58], x >> 2, y, z >> 2, 141);
  for (let i = 0; i < 4; i++) m.box(-22, 18, -13 + i * 7, 22, 21, -7 + i * 7, w, 0.03);
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? -31 : 19;
    m.box(-22, 9, z0, 22, 12, z0 + 12, w, 0.03);
    for (const x of [-15, 12]) {
      line3(m, x, 18, s * 8, x, 0, s * 26, 0x8a5e36, 3);
    }
  }
  m.box(-22, 9, -2, 22, 12, 2, 0x9a6a3c, 0.03);
  m.box(-4, 21, -3, 4, 22, 3, 0xe8e2d0, 0.02);
  m.box(-2, 22, -1, 2, 26, 1, 0xf4f0e0, 0.02);
  return m;
}

export function buildBarrel() {
  const m = new VoxelModel();
  const dark = 0x294341, brass = 0xe4a953;
  for (let y=0; y<28; y++) {
    const hoop = [2,3,12,13,22,23,27].includes(y);
    const radius = 9.4 + Math.sin(y*Math.PI/28)*1.15 + (hoop ? 0.7 : 0);
    for (let x=-12; x<12; x++) for (let z=-12; z<12; z++) {
      const d = Math.hypot(x+0.5,z+0.5);
      if (d > radius || (y > 0 && d < radius-2.1)) continue;
      const angle = Math.atan2(z+0.5,x+0.5);
      const stave = Math.floor(angle*9/Math.PI);
      const wood = shade(0x985329,0.76 + hash3(stave,0,1)*0.55);
      const rivet = y%10===3 && Math.abs(Math.cos(6*angle)) < 0.24;
      m.set(x,y,z,hoop ? (rivet || y===27 ? brass : dark) : wood,0.04);
    }
  }
  // Brass tap with a cross handle on the garden side.
  m.box(-3,6,9,3,11,12,dark);
  m.box(-2,7,12,2,10,17,brass);
  m.box(-1,5,15,1,8,17,brass);
  m.box(-1,10,12,1,13,14,0x966341);
  m.box(-4,12,12,4,14,14,0x338482);
  m.box(-1,14,12,1,15,14,brass);
  return m;
}

// The surface uses local coordinates so the rain rings stay in the barrel
// when the view moves. The material shares the landscape rain uniform.
export function barrelSurface(rain) {
  const clock = { value: 0 };
  const material = new THREE.MeshPhongMaterial({color:0x409ca5, shininess:34, specular:0x499a9f});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { poolTime:clock, drops:rain });
    shader.vertexShader = 'varying vec2 pool;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n pool = uv * 2.0 - 1.0;');
    shader.fragmentShader = `
      varying vec2 pool;
      uniform float poolTime, drops;
      float ring(vec2 p, float offset) {
        float t = fract(poolTime * 1.3 + offset);
        float front = abs(length(p) - t * 0.78);
        return (1.0 - smoothstep(0.009, 0.044, front)) * (1.0 - t);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float wave = sin(pool.y*26.0 + sin(pool.x*7.0 + poolTime) + poolTime*1.3);
      float light = smoothstep(0.81,1.0,wave)*smoothstep(0.15,0.8,sin(pool.x*8.0 + wave));
      float circles = ring(pool-vec2(0.24,0.33),0.0) + ring(pool+vec2(0.47,0.16),0.36)
                    + ring(pool-vec2(0.36,-0.35),0.67);
      diffuseColor.rgb *= 1.0 - smoothstep(0.58,1.0,length(pool)) * 0.74;
      diffuseColor.rgb += vec3(0.52,0.83,0.91) * (0.33*light + circles*drops);
    `);
  };
  const surface = new THREE.Mesh(new THREE.CircleGeometry(8.8/16,32),material);
  surface.rotation.x = -Math.PI/2;
  surface.position.y = 25.25/16;
  surface.receiveShadow = true;
  return { surface, clock };
}

export function buildCompost() {
  const m = new VoxelModel();
  const iron = 0x27554c, gold = 0xde9e4b;
  // Air gaps between the boards and a half-height removable front.
  for (let y=0; y<25; y+=5) {
    const plank = (x,h,z) => shade(0x995635, 0.86 + hash3(x>>4,y,z>>4)*0.32);
    m.box(-23,y,-20,23,y+4,-18,plank);
    if (y<10) m.box(-23,y,18,23,y+4,20,plank);
    for (const x of [-24,22]) m.box(x,y,-20,x+2,y+4,20,plank);
  }
  for (const x of [-22,22]) for (const z of [-18,18]) {
    m.box(x-2,0,z-2,x+2,26,z+2,iron);
    m.box(x-2,23,z-2,x+2,24,z+2,gold);
    m.box(x-2,26,z-2,x+2,27,z+2,0xd6a15a);
    for (let y=2; y<24; y+=5) m.set(x,y,z+Math.sign(z)*2,gold);
  }
  for (let x=-21; x<21; x++) for (let z=-17; z<18; z++) {
    const d = Math.hypot((x+0.5)/22,(z+1)/20);
    const h = Math.round(5 + Math.max(0,1-d)*16 + hash3(x,1,z)*3);
    m.box(x,0,z,x+1,h,z+1,pick([0x533527,0x3a251b,0x694227],x,1,z,14));
    if (hash3(x,2,z)<0.1) {
      const leaf = pick([0x88a044,0xc69b44,0xcb632d,0x9e4930],x,h,z,16);
      m.box(x,h,z,x+3,h+1,z+1,leaf);
      m.set(x+1,h+1,z+1,shade(leaf,1.16));
    }
  }
  // Garden fork planted in the heap, with a D handle and steel tines.
  for (const x of [-16,-14,-12,-10]) line3(m,x,9,-5,x,18,-7,0x7b9093);
  m.box(-16,18,-8,-9,20,-6,0x485760);
  line3(m,-14,19,-8,-14,36,-13,0xd09a56,2);
  for (const side of [-1,1]) line3(m,-14,35,-13,-14+side*3,40,-14,iron,2);
  m.box(-17,40,-14,-9,42,-12,gold);
  return m;
}

// A tapered steel bucket sits on two hardwood rails. The wheel turns
// about X so its tread follows the handles instead of facing them.
export function buildWheelbarrow() {
  const m = new VoxelModel();
  for (let z = -14; z <= 13; z++) {
    const end = z === -14 || z === 13;
    const front = Math.max(0, z-6);
    const lip = 17 + Math.round(front * 0.6);
    for (let y = 8; y <= lip; y++) {
      const w = Math.round(7 + (y-8)*0.34 + (z+14)*0.07);
      for (let x = -w; x <= w; x++) {
        if (y === lip && (end || Math.abs(x) >= w-1)) m.set(x,y,z,0x8ac29a);
        else if (end || Math.abs(x) === w || y === 8) {
          const rivet = y === 14 && (z === -11 || z === 8);
          m.set(x,y,z,rivet ? 0xe5c78a : y < 11 ? 0x255c4b : 0x368769);
        } else {
          const height = 17 - 0.038 * (x*x + 0.6*z*z) + hash3(x,0,z)*2;
          if (y < height) m.set(x,y,z,pick([0x4f3623,0x3d2b21,0x664630,0x70533a],x,y,z,171));
        }
      }
    }
  }
  for (const side of [-1,1]) {
    const x = side * 6;
    line3(m,x-1,13,-34,x-1,6,4,0xaa6937,2);
    line3(m,x-1,13,-34,x-1,12,-28,0x383431,2);
    line3(m,x-1,6,4,side*3-1,6,16,0x42525a,2);
    line3(m,x-1,8,-12,x-1,0,-17,0x414c49,2);
    line3(m,x-1,0,-17,x-1,6,-6,0x566159,2);
    m.box(x-1,0,-18,x+1,1,-15,0x292b27);
  }
  for (let y = 0; y < 14; y++) for (let z = 9; z < 23; z++) {
    const d = Math.hypot(y-6.5,z-15.5);
    if (d < 7) {
      const tire = d > 4.6;
      const tint = tire ? (y+z)%2 ? 0x29292e : 0x38393b : d > 3.4 ? 0xbac4bd : 0x455261;
      m.box(-2,y,z,2,y+1,z+1,tint);
    }
  }
  m.box(-5,6,15,5,8,17,0xf3c056);
  // Steel garden trowel and a knurled grip.
  line3(m,1,15,1,7,23,-3,0xb6c5c0,2);
  line3(m,6,22,-3,10,28,-5,0xcf7834,3);
  return m;
}

export function buildDryingRack() {
  const m = new VoxelModel();
  for (const x of [-39,39]) {
    for (const z of [-7,6]) {
      m.box(x-1,0,z-1,x+2,51,z+2,0x8a5e36);
      m.box(x-2,0,z-2,x+3,5,z+3,0x47504d);
      m.box(x-2,49,z-2,x+3,52,z+3,0xe0ac62);
      line3(m,x,24,z,x,40,0,0x704025,2);
    }
    m.box(x-1,46,-8,x+2,49,9,0x8a5e36);
    line3(m,x,28,0,Math.sign(x)*30,38,0,0xb48048,2);
  }
  for (const y of [38,48]) m.box(-40,y,-1,41,y+2,2,0x885731);
  for (let x = -32; x <= 32; x += 8) {
    const high = x%16 === 0;
    const y = high ? 48 : 38;
    m.box(x-1,y-2,-1,x+2,y+3,2,high ? 0xcc9756 : 0x435c53);
    m.set(x,y,2,0xe4c684);
  }
  // Sloped roof and light slats protect the display without hiding the tips.
  for (let z = -10; z <= 10; z++) {
    const y = 56 - Math.floor(Math.abs(z)*0.46);
    m.box(-43,y,z,44,y+2,z+1,(x) => (x+43)%12 === 0 ? 0x25534c : 0x427765);
  }
  m.box(-44,56,-1,45,59,2,0xc1864a);
  for (const z of [-7,5]) m.box(-40,7,z,41,9,z+2,0xb58151);
  for (let x=-38; x<38; x+=5) m.box(x,9,-7,x+4,10,7,0xb98659);
  return m;
}

function outdoorFlowers(group) {
  // Alternating colours on the decorative rack. Reuse the shed's meshes.
  for (const [first, strain, y] of [[-32,'bd',48],[-24,'gdp',38]]) {
    const count = first === -32 ? 5 : 4;
    const bunches = new THREE.InstancedMesh(harvestGeometry(strain), plantMaterial, count);
    const placement = new THREE.Object3D();
    for (let i=0; i<count; i++) {
      placement.position.set(16.5+(first+16*i+0.5)/16,y/16,3.23);
      placement.scale.setScalar(1.13 + 0.13*Math.cos(i*3));
      placement.rotation.y = i*1.94;
      placement.updateMatrix();
      bunches.setMatrixAt(i,placement.matrix);
    }
    bunches.receiveShadow = true;
    group.add(bunches);
  }
}

// A small glazed garden keeper. The lantern glass is separate so its
// colour can follow dusk without adding another point light.
export function buildGnome() {
  const m = new VoxelModel(), glass = new VoxelModel();
  const teal = 0x226875, brass = 0xf1ac45, skin = 0xf0aa7b;
  const ivory = 0xffefcb, leather = 0x542f26, dark = 0x28363d;
  // Boots, tunic, belt and sleeves.
  for (const side of [-1,1]) {
    const x = side*4;
    m.box(x-3,0,-4,x+3,4,7,leather);
    m.box(x-3,0,-4,x+3,1,7,0x281d24);
    m.box(x-1,3,6,x+1,4,7,brass);
    m.box(side*8-2,10,-2,side*8+2,16,3,teal);
    m.box(side*8-2,10,2,side*8+2,14,5,brass);
    m.box(side*8-1,10,5,side*8+2,14,8,skin);
  }
  m.box(-7,4,-5,7,17,5,teal);
  m.box(-7,4,-5,7,5,6,0x58ad98);
  m.box(-7,7,-5,7,9,6,leather);
  m.box(-2,7,6,2,9,7,brass);
  // Tapered beard, turned-up moustache and rosy cheeks.
  m.box(-6,15,-5,6,24,6,skin);
  for (let x=-7; x<7; x++) {
    const edge = Math.abs(x+0.5);
    const bottom = 8 + Math.round(edge*0.8) + (x&1);
    m.box(x,bottom,4,x+1,17,8,edge>5 || x%3===0 ? 0xcbd3d6 : 0xf5ecdc);
    m.box(x,15,8,x+1,17+Math.floor(edge/4),10,ivory);
  }
  for (const x of [-5,2]) {
    m.box(x,18,6,x+3,21,7,0x402831);
    m.set(x+1,20,7,0xfffaf3);
    m.box(x-1,21,6,x+4,22,8,ivory);
    m.box(x,17,6,x+3,18,7,0xe77260);
  }
  m.box(-2,16,7,2,19,11,0xff9664);
  // Bent red cap with a gold pin and a stitched band.
  for (let h=0; h<=18; h++) {
    const radius = 8.6 - h*0.41, shift = Math.floor(h*h*0.031);
    const tint = h===2 ? 0xffa03f : h<2 ? 0x921f30 : h%5===0 ? 0xc63935 : 0xe34c37;
    for (let x=-9; x<9; x++) for (let z=-9; z<9; z++) {
      if (Math.hypot(x+0.5,z+0.5) <= radius) m.set(x+shift,22+h,z,tint,0.04);
    }
  }
  m.box(9,38,-2,13,42,2,brass);
  m.box(-6,23,6,-3,26,9,brass);
  m.set(-5,24,9,0x38867b);
  // A handle through the left hand suspends the lamp above the ground.
  m.box(-12,12,6,-8,13,8,leather);
  m.box(-13,10,6,-11,13,8,leather);
  for (const y of [3,9]) m.box(-15,y,4,-9,y+1,10,dark);
  for (const x of [-15,-10]) for (const z of [4,9]) m.box(x,4,z,x+1,9,z+1,brass);
  glass.box(-14,4,5,-10,9,9,0xffda76,0);
  return { figure:m, glass };
}

const FONT = {
  M: ['10001', '11011', '10101', '10001', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function buildSign() {
  const m = new VoxelModel();
  const text = 'MOTA MAYHEM';
  let width = 0;
  for (const ch of text) width += FONT[ch][0].length + 1;
  width -= 1;
  const bw = width + 8;
  const x0 = -Math.floor(bw / 2);
  for (const px of [x0 + 3, x0 + bw - 6]) m.box(px, 0, -2, px + 3, 17, 1, 0x7a5230, 0.04);
  m.box(x0, 7, 1, x0 + bw, 18, 4, (x, y) => (y === 7 || y === 17 || x === x0 || x === x0 + bw - 1 ? 0x5d3f24 : pick([0xb68a58, 0xad8150, 0xbf9362], x >> 3, y >> 1, 0, 201)), 0.03);
  m.box(x0 + 1, 8, 4, x0 + bw - 1, 17, 5, 0x2f4420, 0.02);
  let cx = x0 + 4;
  for (const ch of text) {
    const g = FONT[ch];
    const gw = g[0].length;
    for (let r = 0; r < 7; r++) for (let c = 0; c < gw; c++) if (g[r][c] === '1') m.set(cx + c, 15 - r, 5, 0xf3e7b0, 0.03);
    cx += gw + 1;
  }
  m.box(x0-1,18,0,x0+bw+1,20,6,0x73482c);
  m.box(x0,19,5,x0+bw,20,6,0xe6af59);
  for (const x of [x0+4,x0+bw-5]) {
    m.box(x-2,-8,-2,x+2,7,2,0x46675a);
    m.box(x-2,20,1,x+2,21,5,0x304238);
    m.box(x-1,21,2,x+1,24,4,0xffdd8e);
    m.box(x-2,24,1,x+2,25,5,0x35574e);
    m.set(x,25,3,0xe3a24a);
  }
  for (let x=x0+3; x<x0+bw-3; x+=4) {
    const h = 1+Math.floor(hash3(x,1,2)*2);
    m.box(x,4,4,x+2,7,7,0x3b733e);
    m.box(x-1,3,3,x+3,5,7,0xb16d40);
    m.box(x,6,6,x+1,6+h,7,0x658c4c);
    m.set(x,5+h,7,x%3 ? 0xe58da5 : 0xffedab);
  }
  return m;
}


const MOON_POSTS = [[-34, -24], [34, -24], [-34, 24], [34, 24]];

function buildMoonGlass() {
  const m = new VoxelModel();
  // Two offset discs carve the crescent. Each exposed edge gets a silver lining.
  for (let x = -20; x <= 20; x++) for (let y = -20; y <= 20; y++) {
    const r = Math.hypot(x, y);
    const cut = Math.hypot(x - 7, y - 5);
    if (r > 20 || cut < 17.5) continue;
    const color = r > 18.7 || cut < 19 ? 0xd4ffff : mix(0x547adb, 0x83f7f2, (y + 20) / 40);
    m.box(x, y + 32, -32, x + 1, y + 33, -28, color, 0.012);
  }
  for (const [x, y, size] of [[7, 36, 5], [15, 28, 2], [0, 43, 2]]) {
    for (let i = -size; i <= size; i++) {
      const w = Math.floor(size / (2 + Math.abs(i) * 2));
      m.box(x - w, y + i, -30, x + w + 1, y + i + 1, -28, 0xffe9a1, 0);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const x = Math.round(28.5*Math.cos(a)), z = Math.round(28.5*Math.sin(a));
    m.box(x-1,3,z-1,x+1,4,z+1,i%2 ? 0x98f6f5 : 0xffdb8e,0);
  }
  for (const [x, z] of MOON_POSTS) m.box(x - 3, 18, z - 3, x + 3, 23, z + 3, 0x7cf6ff, 0.02);
  return m;
}

function buildMoonGarden() {
  const m = new VoxelModel();
  // A quiet moonwell courtyard: midnight stone, a crescent arch, and cool lanterns.
  m.box(-46, 0, -42, 46, 1, 42, 0x34445b, 0.03);
  m.box(-40, 1, -36, 40, 2, 36, 0x52617a, 0.025);
  for (let x = -34; x <= 34; x += 17) {
    for (let z = -28; z <= 28; z += 14) {
      m.box(x - 5, 2, z - 4, x + 5, 3, z + 4, 0x28374d, 0.03);
      m.box(x - 3, 3, z - 2, x + 3, 4, z + 2, 0x71829a, 0.02);
    }
  }
  // A compass rose radiates from the well. The inlay stays flush with
  // the existing courtyard slabs and clear of the stone lantern bases.
  for (let x = -32; x <= 32; x++) for (let z = -32; z <= 32; z++) {
    const a = Math.atan2(z,x);
    const r = Math.hypot(x,z);
    if (r < 15 || r > 32) continue;
    const ray = Math.abs(Math.cos(a*4));
    const tip = 16 + (Math.cos(a*4) > 0 ? 14 : 9) * Math.pow(ray, 4);
    const line = Math.abs(r-30) < 0.5 || Math.abs(r-27) < 0.5;
    const tint = line ? 0xcb9a53 : r < tip ? mix(0x427e99,0xb0ebef, ray**9) : 0x253553;
    m.del(x,3,z);
    m.set(x,2,z,tint,0.025);
  }
  // Octagonal moonwell with a brass lip, inlaid compass and recessed water.
  for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) {
    const r = Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * 0.72);
    if (r > 15) continue;
    m.box(x, 2, z, x + 1, 6, z + 1, 0x293951);
    if (r > 12) m.set(x, 6, z, r > 14 ? 0xaf8651 : 0x657697);
    else if (r > 9) m.box(x, 6, z, x + 1, 10, z + 1, (i, y) => y === 9 ? 0xe3bd72 : 0x394969);
    else m.set(x, 6, z, mix(0x348bb4, 0xc8fcff, hash3(x, 1, z) * 0.32 + (9 - r) * 0.07));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * (16 - i * 2);
      m.box(x - 2, 3 + i * 4, -33, x + 2, 8 + i * 4, -27, i === 1 ? 0xb59466 : 0x425574);
    }
    for (let i = 0; i < 12; i++) m.set(side * (15 + i), 3, 0, 0xdeb568);
  }
  for (const [x, z] of MOON_POSTS) {
    m.box(x - 4, 2, z - 4, x + 4, 5, z + 4, 0x32425a);
    m.box(x - 2, 5, z - 2, x + 2, 18, z + 2, 0x53668c);
    for (const y of [6, 16, 23]) m.box(x - 3, y, z - 3, x + 3, y + 1, z + 3, 0xd5a761);
    m.box(x - 4, 17, z - 4, x + 4, 18, z + 4, 0x27304d);
    m.box(x - 4, 24, z - 4, x + 4, 25, z + 4, 0x283756);
    m.box(x - 2, 25, z - 2, x + 2, 27, z + 2, 0x728dab);
    m.set(x, 27, z, 0xffd884);
  }
  const flowers = [0x9b8fe8, 0x82c9e0, 0xd7d8ff, 0x75b9a4];
  for (let i = 0; i < 18; i++) {
    const x = Math.round((hash3(i, 1, 2, 744) - 0.5) * 72);
    const z = Math.round((hash3(i, 3, 4, 745) - 0.5) * 58);
    if (Math.abs(x) < 15 && Math.abs(z) < 15) continue;
    m.box(x - 2, 2, z - 2, x + 2, 4, z + 2, 0x365d55, 0.03);
    m.set(x, 5, z, flowers[i % flowers.length], 0.015);
    m.set(x + 1, 5, z, flowers[(i + 1) % flowers.length], 0.015);
  }
  return m;
}

/* ------------------------------------------------------------------- world */

export function buildWorld() {
  const group = new THREE.Group();
  const colliders = [];

  const flowers = [];
  const palette = seasonalLandscape();
  const tufts = [];
  const ground = buildGround(flowers, tufts);
  const meadow = gardenFlowers(flowers, tufts, palette.rain);
  group.add(meadow);
  placeChunked(group, ground, 1 / G, false, 64, palette.land);

  const bushes = new VoxelModel();
  const bushSpots = [
    [-15, -13.2, 1.5, 0xf08ab0],
    [-17.5, -12.8, 1.2, 0xf6f3ea],
    [15.5, -13.2, 1.6, 0xb48be8],
    [18, -12.6, 1.2, 0xf6f3ea],
    [-12.2, -13.4, 1.3, 0xf5d547],
    [12.2, -13.4, 1.3, 0xf08ab0],
    [-19, 2, 1.4, 0xf6f3ea],
    [19, 0, 1.3, 0xf08ab0],
    [-19, 9, 1.5, 0xb48be8],
    [19, 9, 1.4, 0xf5d547],
    [-9, 13, 1.2, 0xf6f3ea],
    [9.5, 13, 1.3, 0xf08ab0],
    [-17, 12.5, 1.5, 0xf5d547],
    [18.6, 13.1, 0.85, 0xf6f3ea],
  ];
  for (const [x, z, r, c] of bushSpots) bush(bushes, Math.round(x * G), Math.round(z * G), Math.round(r * G), c);
  bushes.delBox(13*G, 0, -12*G, 19*G, 32, -2*G);
  bushes.delBox(-19*G, 0, -12*G, -13*G, 32, -6*G);
  placeChunked(group, bushes, 1 / G, true, 64, palette.land);
  placeChunked(group, buildGardenAccents(), 1 / G, true, 48, palette.land);

  const outer = buildOuterGround();
  placeChunked(group, outer.m, 1 / outer.S, false, 48, palette.land);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: new THREE.Color(0x4a8a33) }));
  far.rotation.x = -Math.PI / 2;
  far.position.y = -1.03;
  far.receiveShadow = true;
  group.add(far);

  placeChunked(group, buildTrees(), 0.25, true, 40, palette.land);
  buildFence(group);
  const flow = addCountryside(group, palette);
  let lastSeason;
  function updateLandscape(time, season, wet, night = 0) {
    lantern.color.setScalar(0.66 + night * (1.46 + 0.12 * Math.sin(time * 3.2)));
    flow(time);
    pool.clock.value = time;
    meadow.userData.windTime.value = time;
    scenery.updateYard(time, season, wet);
    palette.update(season, wet);
    if (lastSeason === season) return;
    lastSeason = season;
    meadow.visible = season !== 'winter';
    far.material.color.setHex({ spring: 0x548945, summer: 0x547f38, autumn: 0x96783d, winter: 0xb7cbde }[season]);
  }
  const houseParts = buildHouse();
  placeChunked(group, houseParts.shell, 1 / 8, true, 64);
  const houseRoof = placeChunked(group, houseParts.roof, 1 / 8, true, 64, palette.roof);
  const houseFacade = placeChunked(group, houseParts.facade, 1 / 8, true, 64);
  const windows = new VoxelModel();
  for (const [cx, base, width, height] of FRONT_WINDOWS) {
    const half = width / 2;
    windows.box(cx - half + 1, base + 1, -112, cx + half - 1, base + height - 1, -111, (x, y) => {
      if (x === cx || x === cx - 1 || y === base + height / 2 || y === base + height / 2 - 1) return null;
      return mix(0xff9939, 0xffebb0, (y - base) / height);
    }, 0);
  }
  const windowLight = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  place(houseFacade, windows, 1 / 8, 0, 0, -0.12, 0, [0, 0, 0], windowLight, false);

  const plates = new THREE.Mesh(bedPlates(), voxelMaterial);
  plates.receiveShadow = true;
  group.add(plates);
  const bedGeometry = buildBed().buildGrounded(1 / 16);
  const patchGeometry = buildSoilPatch().buildGrounded(PVS);
  const slots = [];
  BEDS.forEach((b, bi) => {
    const bed = new THREE.Mesh(bedGeometry, voxelMaterial);
    bed.position.set(b.x, 0, b.z);
    bed.castShadow = bed.receiveShadow = true;
    group.add(bed);
    colliders.push({ x0: b.x - BED_SIZE.w / 2 + 0.05, x1: b.x + BED_SIZE.w / 2 - 0.05, z0: b.z - BED_SIZE.d / 2 + 0.05, z1: b.z + BED_SIZE.d / 2 - 0.05 });
    SLOT_OFFSETS.forEach(([ox, oz], si) => {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const patch = new THREE.Mesh(patchGeometry, mat);
      patch.position.set(b.x + ox, SOIL_TOP, b.z + oz);
      patch.receiveShadow = true;
      group.add(patch);
      patch.castShadow = false;
      slots.push({ x: b.x + ox, z: b.z + oz, y: SOIL_TOP, bed: bi, index: slots.length, patch, patchMat: mat });
    });
  });

  const shedParts = buildShed();
  const SHED_S = 1 / SHED_VX;
  place(group, shedParts.shell, SHED_S, SHED_AT.x, 0, SHED_AT.z);
  const shedRoof = place(group, shedParts.roof, SHED_S, SHED_AT.x, 0, SHED_AT.z);
  shedRoof.material = palette.roof;
  const doorZ = shedWZ(SHED_L.z1) + 0.06;
  const doorL = new THREE.Group();
  doorL.add(toMesh(buildDoorLeaf(1), SHED_S));
  doorL.position.set(shedWX(SHED_L.door0), 0, doorZ);
  group.add(doorL);
  const doorR = new THREE.Group();
  doorR.add(toMesh(buildDoorLeaf(-1), SHED_S));
  doorR.position.set(shedWX(SHED_L.door1), 0, doorZ);
  group.add(doorR);
  const shedFront = place(group, shedParts.front, SHED_S, SHED_AT.x, 0, SHED_AT.z);
  const interior = buildShedInterior();
  place(group, interior.furniture, SHED_S, SHED_AT.x, 0, SHED_AT.z);
  place(group, interior.lit, SHED_S, SHED_AT.x, 0, SHED_AT.z, 0, [0,0,0],
    new THREE.MeshBasicMaterial({ vertexColors: true }), false);
  const budGeo = harvestGeometry('bd');
  const jarGeo = cureJarGeometry();
  const jarMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 52, specular: 0x66777a });
  const hookAt = [];
  for (const lz of SHED_L.beams) for (const lx of SHED_L.pegs) hookAt.push([shedWX(lx + 0.5), shedWZ(lz)]);
  const hooks = hookAt.map(([x, z]) => {
    const mesh = new THREE.Mesh(budGeo, plantMaterial.clone());
    mesh.position.set(x, 22 * SHED_S, z);
    mesh.rotation.y = x * 4 + z;
    mesh.castShadow = true;
    mesh.visible = false;
    group.add(mesh);
    return { x, z, y: 0, mesh, item: null, nug: true };
  });
  const jarZ = [-3.35, -3.9, -4.45, -5.0, -5.55, -6.1];
  const cureJars = [13.95, 18.05].flatMap((x) => jarZ.map((z) => [x, z])).map(([x, z]) => {
    const mesh = new THREE.Mesh(jarGeo, jarMat.clone());
    mesh.position.set(x, 0.625, z);
    mesh.rotation.y = x < SHED_AT.x ? 1.32 : -1.32;
    mesh.scale.setScalar(1.4);
    mesh.castShadow = true;
    mesh.visible = false;
    group.add(mesh);
    return { x, z, y: 0.62, mesh, item: null };
  });
  colliders.push(
    { x0: 12.85, x1: 19.2, z0: -12.35, z1: -11.55 },
    { x0: 12.85, x1: 13.42, z0: -12.2, z1: -2.15 },
    { x0: 18.62, x1: 19.2, z0: -12.2, z1: -2.15 },
    { x0: 12.85, x1: 13.55, z0: -2.55, z1: -2.15 },
    { x0: 15.72, x1: 19.2, z0: -2.55, z1: -2.15 },
  );
  const shed = {
    roof: shedRoof,
    front: shedFront,
    doorL,
    doorR,
    open: false,
    door: { x: 14.62, z: -1.62 },
    doorBlocks: [{ x0: 13.68, x1: 15.68, z0: -2.7, z1: -1.9 }],
    hooks,
    cureJars,
    contains(x, z) {
      return x > 13.5 && x < 18.5 && z < -2.6 && z > -11.5;
    },
  };

  const gh = buildGreenhouse();
  place(group, gh.frame, 1 / 16, -16, 0, -9);
  const canopy = new THREE.Group();
  group.add(canopy);
  place(canopy, gh.roof, 1 / 16, -16, 0, -9);
  const glassMesh = greenhousePanes();
  glassMesh.position.set(-16, 0, -9);
  canopy.add(glassMesh);
  const greenhouseBlock = { x0: -19.1, x1: -12.9, z0: -12.1, z1: -5.9 };
  const greenhouseWalls = [
    { x0: -19.1, x1: -18.45, z0: -12.1, z1: -5.9 }, { x0: -13.55, x1: -12.9, z0: -12.1, z1: -5.9 },
    { x0: -18.45, x1: -13.55, z0: -12.1, z1: -11.5 }, { x0: -18.45, x1: -16.7, z0: -6.55, z1: -5.9 },
    { x0: -15.3, x1: -13.55, z0: -6.55, z1: -5.9 },
  ];
  const greenhouseSlots = [];
  const potModel = new VoxelModel();
  potModel.box(-11, 5, -11, 11, 8, 11, 0x885332, 0.05);
  potModel.box(-12, 8, -12, 12, 10, 12, 0xc18a50, 0.04);
  potModel.box(-11, 9, -11, 11, 10, 11, 0x4b3424, 0.04);

  for (const [x, z] of [[-17.55, -10], [-14.45, -10], [-17.55, -7.85], [-14.45, -7.85]]) {
    place(group, potModel, 1 / 16, x, 0, z);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const patch = new THREE.Mesh(patchGeometry, mat);
    patch.position.set(x, 10 / 16, z);
    patch.receiveShadow = true;
    group.add(patch);
    patch.castShadow = false;
    greenhouseSlots.push({ x, z, y: 10 / 16, bed: -1, index: slots.length + greenhouseSlots.length, patch, patchMat: mat, where: 'gh' });
  }
  slots.push(...greenhouseSlots);
  const signModel = new VoxelModel();
  signModel.box(-12, 0, -2, 12, 28, 2, 0x704522, 0.04);
  signModel.box(-15, 24, -3, 15, 34, 3, 0xffdf72, 0.04);
  for (let x = -10; x <= 10; x++) {
    signModel.set(x, 25, 2, 0x6e482b);
    signModel.set(x, 32, 2, 0x6e482b);
    const y = 31 - Math.floor(Math.abs(x) * 0.42);
    signModel.set(x, y, 3, 0x235340);
    if (x % 5 === 0) signModel.box(x, 26, 3, x + 1, y, 4, 0x235340);
  }
  const greenhouseForSale = place(group, signModel, 1 / 16, -13.75, 0, -5.15);
  const greenhouse = { canopy, eaves: EAVES, forSale: greenhouseForSale, owned: false, block: greenhouseBlock, walls: greenhouseWalls, slots: greenhouseSlots, door: { x: -16, z: -5.65 }, contains(x, z) { return x > -18.65 && x < -13.35 && z > -11.55 && z < -6.25; } };

  place(group, buildMoonGarden(), 1 / 16, -16.5, 0, 6.5);
  place(group, buildMoonGlass(), 1 / 16, -16.5, 0, 6.5, 0, [0, 0, 0],
    new THREE.MeshBasicMaterial({ vertexColors: true }), false);
  const moonGlow = new THREE.PointLight(0x8fd7df, 0, 8, 2);
  moonGlow.position.set(-16.5, 1.25, 6.5);
  group.add(moonGlow);
  // The Moon Garden is an open courtyard. Only its raised well and lantern plinths block movement.
  colliders.push(
    { x0: -17.4, x1: -15.6, z0: 5.6, z1: 7.4 },
    { x0: -17.9, x1: -17.3, z0: 4.45, z1: 4.85 },
    { x0: -16.7, x1: -16.3, z0: 4.45, z1: 4.85 },
    { x0: -15.7, x1: -15.1, z0: 4.45, z1: 4.85 },
    { x0: -18.85, x1: -18.35, z0: 4.75, z1: 5.25 },
    { x0: -14.65, x1: -14.15, z0: 4.75, z1: 5.25 },
    { x0: -18.85, x1: -18.35, z0: 7.75, z1: 8.25 },
    { x0: -14.65, x1: -14.15, z0: 7.75, z1: 8.25 },
  );
  const moonSignModel = new VoxelModel();
  moonSignModel.box(-12, 0, -2, 12, 28, 2, 0x35445c, 0.03);
  moonSignModel.box(-17, 24, -3, 17, 35, 3, 0x9adbe5, 0.02);
  for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) {
    if (Math.hypot(x, y) < 5.6 && Math.hypot(x - 2, y - 1) > 4.5) moonSignModel.set(x, 29 + y, 3, 0x28374d, 0);
  }
  const moonForSale = place(group, moonSignModel, 1 / 16, -13.15, 0, 6.5);

  const barrel = place(group, buildBarrel(), 1 / 16, 12, 0, -6.2);
  const pool = barrelSurface(palette.rain);
  barrel.add(pool.surface);
  colliders.push({ x0: 11.4, x1: 12.6, z0: -6.8, z1: -5.6 });

  place(group, buildCompost(), 1 / 16, 16.5, 0, 11);
  colliders.push({ x0: 15, x1: 18, z0: 9.7, z1: 12.4 });

  place(group, buildWheelbarrow(), 1 / 16, -12.6, 0, 3.8, -0.5);
  colliders.push({ x0: -13.6, x1: -11.6, z0: 2.4, z1: 5.4 });

  place(group, buildDryingRack(), 1 / 16, 16.5, 0, 3.2);
  outdoorFlowers(group);
  colliders.push({ x0: 13.8, x1: 19.2, z0: 2.4, z1: 3.9 });

  const gnome = buildGnome();
  const keeper = place(group, gnome.figure, 1/24, -11.5, 0, 9.5, 0.4);
  const lantern = new THREE.MeshBasicMaterial({ vertexColors: true });
  const lamp = place(keeper, gnome.glass, 1/24, 0, 0, 0, 0, [0,0,0], lantern, false);
  lamp.receiveShadow = false;
  colliders.push({ x0: -11.8, x1: -11.2, z0: 9.2, z1: 9.8 });

  place(group, buildSign(), 3 / 32, -6.5, 0.66, 11.6);
  colliders.push({ x0: -9.2, x1: -3.8, z0: 11.4, z1: 11.8 });

  const estate = attachEstate(group, colliders, { roof: houseRoof, facade: houseFacade });
  const spigots = BEDS.map((b) => ({ x: b.x, z: b.z, bed: 0 }));
  const scenery = attachDressing(group, colliders, estate, spigots, canopy);
  const shedGlow = new THREE.Group();
  for (const side of [-1,1]) for (const cz of SHED_LANTERNS) {
    const lamp = new THREE.Sprite(scenery.lanternHalo);
    lamp.position.set(shedWX(side*39),33/16,shedWZ(cz));
    lamp.scale.setScalar(1.68);
    shedGlow.add(lamp);
  }
  shed.glow = shedGlow;
  group.add(shedGlow);
  const glow = new THREE.Sprite(scenery.lanternHalo);
  glow.position.set(-12/24,6.5/24,7/24);
  glow.scale.setScalar(0.72);
  glow.position.z += 0.08;
  lamp.add(glow);
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(1.42,1.42), scenery.lanternPool);
  reflection.rotation.x = -Math.PI/2;
  reflection.position.set(-12/24,0.01,7/24);
  keeper.add(reflection);
  const smokeAt = new THREE.Vector3(66 / 8, 140 / 8, -139 / 8);

  function groundHeight(x, z, y = 0) {
    if (x >= shedWX(SHED_L.x0) && x <= shedWX(SHED_L.x1)
        && z >= shedWZ(SHED_L.z0) && z <= shedWZ(SHED_L.z1)) return 3 / SHED_VX;
    const house = estate.house;
    if (house.onStair(x, z, y)) return house.stairHeight(z);
    if (y > 2.2 && house.onLoft(x, z)) return LOFT.y;
    const warehouse = estate.warehouse;
    if (warehouse.contains(x, z) || (warehouse.owned && warehouse.open && Math.abs(z) < 1.35 && x > 22.2 && x < 24.4)) return 2 / 12;
    if (Math.abs(x) < HOUSE.half - 0.25 && z <= -14.15 && z > HOUSE.back - 0.15) return 6 / 8;
    if (Math.abs(x) < 5 && z < -11 && z > -14.2) return 6 / 8;
    if (Math.abs(x) < 4) {
      if (z >= -11 && z < -10.375) return 4 / 8;
      if (z >= -10.375 && z < -9.75) return 2 / 8;
    }
    return 0;
  }

  return { group, updateLandscape, windowLight, colliders, slots, groundHeight, smokeAt, shed, scenery, greenhouse, moonGarden: { owned: false, forSale: moonForSale, glow: moonGlow, station: { x: -13.1, z: 6.5 } }, ...estate };
}
