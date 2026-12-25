import * as THREE from 'three';
import { VoxelModel, toMesh } from './voxel.js';

const brass = 0xe6a448, highlight = 0xffdb84;
const enamel = 0x168084, rim = 0x65dbcb, shadow = 0x124d59;

// All three tools share a grip at the centre of the farmer's fist, facing +Z.
function wateringCan() {
  const m = new VoxelModel();
  for (let x = -4; x < 4; x++) for (let z = -4; z < 4; z++) {
    const r = Math.hypot(x + 0.5, z + 0.5);
    if (r > 4.2) continue;
    for (let y = -10; y < -3; y++) {
      const col = y === -10 ? shadow : y === -9 ? brass : y === -4 ? (r < 3 ? shadow : rim)
        : y === -6 ? 0x28aaa4 : enamel;
      m.set(x, y, z, col, 0.02);
    }
  }
  for (const z of [-4, 3]) m.box(-1, -5, z, 1, 1, z+1, brass);
  m.box(-1, -1, -4, 1, 1, 4, 0x864223);
  for (const x of [-4, 3]) {
    m.set(x, -7, -1, highlight);
    m.set(x, -7, 0, brass);
  }
  for (let i = 0; i < 7; i++) {
    const h = -9 + Math.floor(i * 0.85);
    m.box(-1, h, 3+i, 1, h+3, 4+i, i === 6 ? rim : enamel);
  }
  m.box(-2, -4, 10, 2, 0, 11, brass);
  m.box(-2, -1, 10, 2, 0, 11, highlight);
  for (const x of [-2, 0]) for (const y of [-4, -2]) m.set(x, y, 10, 0x95612b);
  return m;
}

function trowel() {
  const m = new VoxelModel();
  m.box(-1, -1, -4, 1, 1, 5, 0x9c4820);
  for (const z of [-4, 3]) m.box(-1, -1, z, 1, 1, z+1, brass);
  m.box(-1, -1, 5, 1, 1, 10, 0x708697);
  [2, 3, 3, 3, 2, 1].forEach((w, i) => {
    m.box(-w, -1, 7+i, w, 0, 8+i, i > 3 ? 0xc7d7d9 : 0x92b0bd);
    for (const x of [-w, w-1]) m.set(x, 0, 7+i, 0xe3f6f4);
  });
  return m;
}

function shearHalf(side) {
  const m = new VoxelModel();
  // Opposing blades pass one another on separate planes at the brass pin.
  const x = side < 0 ? -1 : 0;
  m.box(x, -1, -5, x+1, 1, 7, 0x556874);
  m.box(x, -1, -8, x+1, 1, -1, side < 0 ? 0xc4311a : 0xff6a2a);
  m.box(x, 0, 1, x+1, 1, 6, 0xf2fcff);
  m.box(x*2, -1, -1, x*2+2, 1, 1, brass);
  return m;
}

function makeStream(root, tip) {
  const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 36);
  drops.name = 'Water spray';
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix = new THREE.Matrix4(), start = new THREE.Vector3(), end = new THREE.Vector3();
  for (let i = 0; i < 36; i++)
    drops.setColorAt(i, new THREE.Color([0x91e3ff, 0x57beef, 0xd7faff][i % 3]));
  root.add(drops);
  drops.visible = false;

  return (t, target) => {
    drops.visible = t > 0.24 && t < 0.81;
    if (!drops.visible) return;
    root.worldToLocal(tip.getWorldPosition(start));
    if (target) root.worldToLocal(end.set(target.x, (target.y ?? 0) + 0.1, target.z));
    else end.set(0.32, 0.08, 1.68);
    // Never stretch the spray across the map if the player leaves during a pour.
    if (end.distanceToSquared(start) > 16) end.set(start.x, 0.08, start.z + 0.35);
    const front = (t - 0.24) / 0.23, tail = (t - 0.58) / 0.23;
    let n = 0;
    for (let i = 0; i < 36; i++) {
      const u = (i / 36 + front) % 1;
      if (u > front || u < tail) continue;
      const r = 0.035 + 0.11*u*u, size = 0.025 + 0.009*(i%3);
      matrix.makeScale(size, size*(1+u), size);
      matrix.setPosition(
        start.x + (end.x-start.x)*u + r*Math.sin(i*2.4),
        start.y + (end.y-start.y)*u*u + 0.09*u*(1-u),
        start.z + (end.z-start.z)*u + r*Math.cos(i*2.4)
      );
      drops.setMatrixAt(n++, matrix);
    }
    drops.count = n;
    drops.instanceMatrix.needsUpdate = true;
  };
}

export function createHandTools(root, forearm, scale) {
  const grip = new THREE.Group();
  grip.position.set(0, -6*scale, scale);
  forearm.add(grip);
  const water = toMesh(wateringCan(), scale), plant = toMesh(trowel(), scale);
  const harvest = new THREE.Group();
  const blades = [-1, 1].map(side => toMesh(shearHalf(side), scale));
  for (const blade of blades) blade.position.z = 5*scale;
  harvest.add(...blades);
  const tip = new THREE.Object3D();
  tip.position.set(0, -2*scale, 11*scale);
  water.add(tip);
  const spray = makeStream(root, tip);
  const tools = { water, plant, harvest };
  for (const [name, model] of Object.entries(tools)) {
    model.name = name;
    grip.add(model);
    model.visible = false;
  }
  return (kind, t, effort, armPitch, target) => {
    water.visible = kind === 'water' && effort > 0;
    plant.visible = kind === 'plant' && effort > 0;
    harvest.visible = kind === 'harvest' && effort > 0;
    const close = THREE.MathUtils.smoothstep(t, 0.40, 0.62);
    const angle = 0.36 - close*0.35;
    blades[0].rotation.x = angle;
    blades[1].rotation.x = -angle;
    grip.scale.setScalar(Math.min(1, effort*2));
    const pitch = water.visible ? 0.52 : plant.visible ? 0.62 : 0.14;
    grip.rotation.x = pitch * effort - armPitch;
    spray(water.visible ? t : 0, target);
  };
}
