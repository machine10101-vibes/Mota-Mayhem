// Living plants are one indexed mesh per silhouette, shared by all matching plots.
// Measurements are in world units. The origin stays at the soil through every stage.
import * as THREE from 'three';
import { hash3, mix, mulberry, shade } from './voxel.js';
import { strainOf } from './strains.js';

const PI = Math.PI;
const { sin, cos } = Math;
const point = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const offset = (base, a, length, rise, side = 0) =>
  point(base.x + length * cos(a) - side * sin(a), base.y + rise, base.z + length * sin(a) + side * cos(a));

// A single mipmapped vein pattern follows the curved leaf surface. U spans the
// blade and V follows its midrib. Reserve a stippled band for bracts and a
// white strip for the stems, shell and hairs.
function leafMap() {
  const w = 128, h = 512;
  const pixels = new Uint8Array(w * h * 4).fill(255);
  for (let y = 16; y < 112; y++) {
    for (let x = 0; x < w; x++) {
      const grain = hash3(x, y, 0, 71);
      const patch = hash3(x >> 2, y >> 2, 0, 85);
      const tone = 128 + grain * 82 + patch * 45;
      const i = (y * w + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = tone;
    }
  }
  for (let y = 128; y < h; y++) {
    const t = (y - 128) / (h - 128);
    for (let x = 0; x < w; x++) {
      const u = Math.abs((x + 0.5) / w * 2 - 1);
      const phase = 11 * t - u * (0.55 + t) - u * u * 0.21;
      const vein = Math.exp(-180 * (phase - Math.round(phase)) ** 2);
      const ridge = Math.exp(-520 * u * u);
      const noise = hash3(x, y, 0, 31) * 0.08;
      const tone = 0.69 + noise + 0.12 * vein + ridge * 0.17 + 0.04 * sin(phase * 2 * PI);
      const i = (y * w + x) * 4;
      pixels[i] = Math.min(255, 255 * (tone + ridge * 0.24 + vein * 0.06));
      pixels[i + 1] = Math.min(255, 255 * tone);
      pixels[i + 2] = Math.min(255, 255 * (tone - ridge * 0.15));
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export const plantMaterial = new THREE.MeshLambertMaterial({
  vertexColors: true, side: THREE.DoubleSide, map: leafMap(),
});

class PlantMesh {
  positions = [];
  colors = [];
  uvs = [];
  indices = [];
  frost = [];
  color = new THREE.Color();

  vertex(p, hex, u = 0.5, v = 0) {
    this.positions.push(p.x, p.y, p.z);
    this.color.setHex(hex);
    this.colors.push(this.color.r, this.color.g, this.color.b);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  // Join consecutive cross-sections. Closed rings form stems and bracts,
  // open rows form folded leaf blades.
  join(count, closed) {
    const start = this.positions.length / 3 - 2 * count;
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = start + i, b = start + (i + 1) % count;
      this.indices.push(a, b, a + count, b, b + count, a + count);
    }
  }

  tube(path, radii, colors, sides = 6, bract = false) {
    const axis = path.at(-1).clone().sub(path[0]).normalize();
    const right = point().crossVectors(axis, Math.abs(axis.y) > 0.9 ? point(1, 0, 0) : point(0, 1, 0)).normalize();
    const up = point().crossVectors(axis, right);
    for (let j = 0; j < path.length; j++) {
      for (let i = 0; i < sides; i++) {
        const a = i * 2 * PI / sides;
        const p = path[j].clone().addScaledVector(right, radii[j] * cos(a)).addScaledVector(up, radii[j] * sin(a));
        if (bract) this.vertex(p, colors[j], 0.5 + cos(a) * 0.22, 0.05 + j * 0.044 + sin(a) * 0.015);
        else this.vertex(p, colors[j]);
      }
      if (j) this.join(sides, true);
    }
  }

  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Uint16BufferAttribute(this.colors.map(v => Math.round(65535 * v)), 3, true));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    if (this.frost.length) {
      const glints = new THREE.BufferGeometry();
      glints.setAttribute('position', new THREE.Float32BufferAttribute(this.frost, 3));
      geometry.userData.frost = glints;
      geometry.addEventListener('dispose', () => glints.dispose());
    }
    return geometry;
  }
}

const FAN_LENGTHS = [1, 0.85, 0.63, 0.41, 0.24];

function grow(model, stage, spec, { topped, trained, lollipop: trimmed, harvested }) {
  const mature = stage === 4, bloom = stage >= 3;
  const seed = spec.seed;
  let random = mulberry(90 + Math.floor(seed * 137));
  let flowerRand;
  const start = (stage < 2 ? 0.4 : 0.18) + seed * 0.23;
  const width = spec.kind === 'INDICA' ? 0.143 : spec.kind === 'SATIVA' ? 0.092 : 0.116;
  const stem = mix(0x84ac41, spec.stem, 0.38);
  const bark = mix(0x607234, spec.stemD, 0.5);
  const green = mix(0x579b37, spec.leafLight, bloom ? 0.34 : 0.15);
  const shadeGreen = mix(0x205e31, spec.leafDark, bloom ? 0.41 : 0.21);
  const lime = mix(green, 0xb6e857, 0.55);

  function blade(base, angle, len, halfWidth, lift, arch, tint, round = false, rng = random) {
    const teeth = round ? 14 : Math.max(stage < 2 ? 6 : 4, Math.min(14, Math.round(len * 19)));
    const bend = round ? 0.02 : (rng() - 0.5) * 0.13;
    const twist = (rng() - 0.5) * 0.58;
    for (let i = 0; i <= teeth * 2; i++) {
      const t = i / (teeth * 2);
      const envelope = round ? Math.sqrt(4 * t * (1 - t)) * (0.78 + t * 0.33)
        : Math.pow(sin(PI * Math.pow(t, 0.75)), 0.83);
      const serration = !round && i % 2 && t > 0.1 && t < 0.92;
      const span = halfWidth * Math.max(0.009, envelope) * (serration ? 1.12 : 0.88);
      const height = len * (t * lift + arch * sin(t * PI) - 0.045 * t ** 4);
      const center = offset(base, angle, len * t, height, bend * len * t * t);
      const color = shade(tint, 0.83 + 0.21 * t + 0.08 * envelope);
      for (const side of [-1, 0, 1]) {
        const reach = side && serration ? len * 0.32 / teeth : 0;
        const fold = Math.abs(side) * span * (round ? 0.14 : -0.23) + side * twist * t * span;
        const p = offset(center, angle, reach, fold, side * span);
        const c = side ? shade(color, side === 1 ? 0.84 : 0.94) : mix(color, 0xc7e46b, round ? 0.06 : 0.12);
        model.vertex(p, c, 0.5 + side * 0.5, 0.256 + (round ? 0.316 : 0.738) * t);
      }
      if (i) model.join(3, false);
    }
  }

  function fan(base, angle, size, fingers, lift, tint, juvenile = false) {
    const stalk = size * (juvenile ? 0.18 : 0.42);
    const joint = offset(base, angle, stalk, stalk * (0.32 + lift * 0.25));
    const r = Math.max(0.005, size * 0.019);
    model.tube([base, joint], [r, r * 0.6], [stem, mix(tint, lime, 0.42)], 5);
    const half = (fingers - 1) / 2;
    const spread = fingers === 3 ? 0.62 : fingers === 5 ? 0.53 : 0.46;
    for (let i = -half; i <= half; i++) {
      const n = Math.abs(i);
      const length = size * FAN_LENGTHS[n] * (0.94 + random() * 0.1);
      const w = size * (juvenile ? 0.174 : width) * Math.pow(FAN_LENGTHS[n], 0.8);
      blade(joint, angle + i * spread + (random() - 0.5) * 0.075, length, w,
        lift - 0.055 * n + (random() - 0.5) * 0.12, 0.095 + random() * 0.07, tint);
    }
  }

  if (stage < 2) {
    const seedling = stage === 1;
    const node = point(0.032, seedling ? 0.34 : 0.4, 0);
    const first = point(0.018, seedling ? 0.59 : 0.485, 0.008);
    const stemPath = [point(), point(-0.013, 0.09), point(-0.014, 0.17, 0.012),
      point(0.006, 0.25, 0.01), node, node.clone().lerp(first, 0.5), first];
    model.tube(stemPath, [0.024, 0.022, 0.021, 0.021, 0.022, 0.019, 0.014],
      [0x9e654a, 0xaf974d, 0xb5b256, 0xbeda62, 0xbbdb68, lime, lime], 10);
    if (!seedling) {
      const shell = offset(node, start, 0.307, 0.093, 0.006);
      const path = [-0.035, -0.018, 0.004, 0.023, 0.037].map(d => offset(shell, start, d, d * 0.38));
      model.tube(path, [0.019, 0.029, 0.031, 0.022, 0.001],
        [0xcdac74, 0x573b26, 0x976137, 0x5a3926, 0xaa7749], 10);
      model.tube(path.map(p => offset(p, start, 0, 0.006, 0.021)), [0.002, 0.008, 0.01, 0.005, 0.001],
        [0x9a7144, 0xbe9467, 0xdeb07e, 0xb08754, 0x6f5239], 4);
    }
    for (const side of [0, PI]) {
      const a = start + side;
      const size = side ? 0.287 : 0.32;
      blade(node, a, size, 0.115, seedling ? -0.16 : 0.24, 0.15, seedling ? 0xa1be59 : 0xb3e463, true);
      fan(first, a + PI / 2, seedling ? 0.44 : 0.206, 1, seedling ? -0.08 : 0.42, lime, true);
    }
    if (seedling) {
      const second = point(-0.012, 0.79, 0.018), tip = point(0, 0.88, 0.01);
      model.tube([first, second, tip], [0.017, 0.013, 0.009], [stem, lime, lime]);
      for (const side of [0, PI]) {
        fan(second, start + side, 0.49, 3, 0.16, mix(green, lime, 0.28), true);
        fan(tip, start + PI / 2 + side, 0.215, 3, 0.88, lime, true);
      }
    }
    return;
  }

  // A flowering tip consists of overlapping whorls of pointed bracts. Pistils
  // emerge in pairs. Frost anchors use the surface vertices, never the sky above.
  function flower(origin, scale, angle, primary = false) {
    const count = primary ? (mature ? 14 : 7) : (mature ? 9 : 4);
    const length = scale * (primary ? (mature ? 0.78 : 0.43) : (mature ? 0.48 : 0.24));
    const radius = scale * (mature ? 0.175 : 0.097);
    const pal = spec.bud;
    const end = offset(origin, angle, length * 0.085, length);
    model.tube([origin, origin.clone().lerp(end, 0.55), end], [radius * 0.55, radius * 0.56, 0.008],
      [shadeGreen, pal[1], pal[0]]);
    for (let layer = 0; layer < count; layer++) {
      const t = layer / count;
      const spin = angle + layer * 2.4;
      const axis = offset(origin.clone().lerp(end, t), spin, radius * 0.12, 0);
      const girth = radius * (0.83 + 0.2 * sin(PI * t) - 0.54 * t ** 3);
      // Sugar leaves project from between the small flower clusters.
      const size = girth * (2.25 - t * 0.48 + flowerRand() * 0.85);
      blade(axis, spin, size, size * 0.104, 0.18 + t * 0.59, 0.11, mix(green, pal[0], t * 0.74), false, flowerRand);
      for (let i = 0; i < 6; i++) {
        const a = spin + i * PI / 3 + flowerRand() * 0.46;
        const bract = girth * (0.28 + flowerRand() * 0.22);
        const hue = shade(mix(pal[1], pal[2], flowerRand() * 0.87), 1.08);
        const base = offset(axis, a, girth * 0.23, 0);
        const belly = offset(axis, a, girth * (0.53 + flowerRand() * 0.39), bract * (0.65 + flowerRand()));
        const neck = offset(belly, a, bract * 0.36, bract * 0.68);
        const tip = offset(neck, a, bract * 0.23, bract * (0.42 + flowerRand() * 0.55));
        const sides = 5;
        const ring = model.positions.length + sides * 3;
        model.tube([base, belly, neck, tip], [bract * 0.55, bract, bract * 0.78, bract * 0.09],
          [shade(hue, 0.62), hue, mix(hue, pal[2], 0.43), mix(hue, 0xfff9d5, 0.31)], sides, true);
        if (mature && !harvested) {
          for (let j = 0; j < sides * 2; j++) {
            if (flowerRand() > 0.49 * spec.frost) continue;
            const k = ring + j * 3;
            model.frost.push(model.positions[k], model.positions[k + 1], model.positions[k + 2]);
          }
        }
        const hair = spec.hair;
        const silk = hair?.cream ?? 0xfff5d9;
        const rust = hair?.orange ?? 0xed8933;
        const color = mature && flowerRand() > 0.2 ? rust : silk;
        for (const side of [-1, 1]) {
          const h = scale * (0.061 + flowerRand() * 0.082) * (mature ? 0.88 : 1);
          const spread = side * h * (0.2 + flowerRand() * 0.36);
          const turn = a + side * flowerRand() * 0.42;
          const mid = offset(tip, turn, h * 0.22, h * 0.46, spread * 0.31);
          const bow = offset(tip, turn, h * 0.57, h * 0.78, spread * 0.89);
          const curl = offset(tip, turn, h * (mature ? 0.96 : 0.73),
            h * ((mature ? 0.43 : 0.87) + flowerRand() * 0.48), spread);
          model.tube([tip, mid, bow, curl], [0.0064 * scale, 0.005 * scale, 0.0036 * scale, 0.0006],
            [mix(silk, color, 0.54), color, color, mature ? (hair?.amber ?? 0xb34e1b) : silk], 3);
        }
      }
    }
  }

  if (harvested) {
    // Model in the same local frame as a living tip, then hang from the stem.
    flowerRand = mulberry(381 + Math.floor(seed * 283));
    const cut = point(0, 0.18, 0);
    model.tube([point(), cut], [0.018, 0.03], [0xbd975d, bark]);
    flower(cut, 0.93, start, true);
    return;
  }

  // Branches share the same nodes from vegetative growth through maturity.
  // A topped plant splits into leaders, and a trained canopy spreads outwards.
  const height = [0, 0, 1.65, 2.02, 2.24][stage] * (topped ? 0.76 : 1);
  const radius = [0, 0, 0.041, 0.054, 0.061][stage];
  const nodes = [0, 0.21, 0.36, 0.51, 0.66, 0.8, 0.91, 1];
  const trunk = nodes.map(t => point(0.035 * sin(7 * t), height * t, 0.023 * sin(4 * t)));
  model.tube(trunk, nodes.map(t => radius * (1 - t * 0.72)), nodes.map(t => mix(bark, lime, t * t)), 8);
  for (let n = 1; n < nodes.length; n++) {
    // Stable per-node variation keeps the upper canopy intact after pruning.
    random = mulberry(90 + Math.floor(seed * 137) + n * 183);
    flowerRand = mulberry(381 + Math.floor(seed * 283) + n * 97);
    const base = trunk[n], t = nodes[n];
    const orientation = start + n * (PI / 2 + 0.125);
    const size = [0, 0.54, 0.71, 0.76, 0.68, 0.55, 0.43, 0.27][n] * (bloom ? 1.06 : 1);
    const tint = mix(shadeGreen, green, 0.28 + 0.7 * t);
    if (trimmed && n === 1) continue;
    for (const side of [0, PI]) {
      const a = orientation + side + random() * 0.13;
      const oldLeaf = mature && n <= 2 ? mix(tint, 0xcaac44, 0.32) : tint;
      fan(base, a, size, [0, 5, 7, 7, 7, 5, 5, 3][n], 0.56 * t - 0.42, oldLeaf);
      if (n > 4) continue;
      const reach = (0.89 - n * 0.106) * (bloom ? 1.12 : 0.89) * (trained ? 1.15 : 1);
      const rise = height * (0.34 - 0.028 * n + random() * 0.08) * (trained ? 0.65 : 1);
      const branchAngle = a + 0.56;
      const mid = offset(base, branchAngle, reach * 0.63, rise * 0.36);
      const end = offset(base, branchAngle, reach, rise);
      model.tube([base, mid, end], [radius * 0.62, radius * 0.43, 0.012], [bark, stem, green]);
      fan(mid, branchAngle + 0.96, 0.43, 5, -0.16, tint);
      fan(mid, branchAngle - 1.16, 0.37, 5, -0.08, tint);
      const node = mid.clone().lerp(end, 0.56);
      fan(node, branchAngle + 0.21, 0.34, 5, -0.12, tint);
      fan(node, branchAngle - 1.84, 0.27, 3, 0.38, green);
      fan(end, branchAngle - 0.52, 0.42 - n * 0.026, 5, 0.08, green);
      fan(end, branchAngle + 1.62, 0.29, 3, 0.28, green);
      if (bloom) flower(end, 0.76 + n * 0.064, branchAngle);
      else fan(end, branchAngle + 3.3, 0.23, 3, 0.76, lime);
    }
  }
  const apex = trunk.at(-1);
  if (topped) {
    for (const a of [start, start + PI]) {
      const end = offset(apex, a, trained ? 0.55 : 0.36, 0.19);
      model.tube([apex, end], [0.021, 0.013], [stem, green]);
      fan(end, a, 0.35, 5, 0.18, green);
      if (bloom) flower(end, 0.84, a, true);
      else fan(end, a + 1.4, 0.28, 3, 0.63, lime);
    }
  } else if (bloom) flower(apex, 1, start, true);
  else for (const a of [start, start + PI]) fan(apex, a, 0.31, 5, 0.76, lime);
}

const harvests = new WeakMap();

// Key by the profile, since reloading a different garden can reuse a hybrid ID.
export function harvestGeometry(strain) {
  const spec = strainOf(strain);
  if (!harvests.has(spec)) {
    const model = new PlantMesh();
    grow(model, 4, spec, { harvested: true });
    const geo = model.finish().rotateX(PI);
    harvests.set(spec, geo);
  }
  return harvests.get(spec);
}

const shapes = new WeakMap();

export function plantGeometry(stage, strain, look = {}) {
  const spec = strainOf(strain);
  if (!shapes.has(spec)) shapes.set(spec, new Map());
  const cache = shapes.get(spec);
  const { topped, trained, lollipop } = look;
  const key = stage * 8 + (topped ? 4 : 0) + (trained ? 2 : 0) + (lollipop ? 1 : 0);
  if (!cache.has(key)) {
    const model = new PlantMesh();
    grow(model, stage, spec, { topped, trained, lollipop });
    cache.set(key, model.finish());
  }
  return cache.get(key);
}

export function plantMesh(stage, strain) {
  const plant = new THREE.Mesh(plantGeometry(stage, strain), plantMaterial);
  plant.castShadow = plant.receiveShadow = true;
  return plant;
}
