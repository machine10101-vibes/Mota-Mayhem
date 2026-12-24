import * as THREE from 'three';
import { VoxelModel, hash3, toMesh, voxelMaterial } from './voxel.js';
import { LOFT, WH } from './estate.js';

const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const S = 16;

function put(group, model, vs, x, y, z, rotY = 0, mat = voxelMaterial, shadows = true) {
  const mesh = toMesh(model, vs, [0, 0, 0], mat, shadows);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  if (!shadows) mesh.castShadow = false;
  group.add(mesh);
  return mesh;
}

function block(colliders, x, z, hx, hz) {
  colliders.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz });
}

const FONT = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  F: ['111', '100', '110', '100', '100'],
  H: ['101', '101', '111', '101', '101'],
  V: ['101', '101', '101', '101', '010'],
  E: ['111', '100', '110', '100', '111'],
  G: ['111', '100', '101', '101', '111'],
  B: ['110', '101', '110', '101', '110'],
  U: ['101', '101', '101', '101', '111'],
  D: ['110', '101', '101', '101', '110'],
  O: ['111', '101', '101', '101', '111'],
  P: ['110', '101', '110', '100', '100'],
  N: ['101', '111', '111', '101', '101'],
  '/': ['001', '001', '010', '100', '100'],
  ' ': ['0', '0', '0', '0', '0'],
};

function stamp(m, text, x, y, z, col, s = 2) {
  let cx = x;
  for (const ch of text) {
    const g = FONT[ch] || FONT[' '];
    const gw = g[0].length;
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < gw; c++) {
        if (g[r][c] !== '1') continue;
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) m.set(cx + c * s + dx, y - r * s - dy, z, col, 0);
      }
    }
    cx += (gw + 1) * s;
  }
}

function makeReadout(line1, line2, accent) {
  const g = new THREE.Group();
  const body = new VoxelModel();
  body.box(-2, -2, -1, 34, 28, 1, 0x1c241c, 0.03);
  body.box(-1, -1, 0, 33, 27, 1, 0x121812, 0.02);
  const screen = new VoxelModel();
  screen.box(0, 0, 1, 32, 24, 2, 0x07140c, 0);
  stamp(screen, line1, 2, 20, 2, accent, 2);
  stamp(screen, line2, 2, 9, 2, 0xe7ffd8, 2);
  screen.box(2, 0, 2, 12, 1, 3, accent, 0);
  screen.box(14, 0, 2, 22, 1, 3, 0x355c40, 0);
  g.add(toMesh(body, 1 / S));
  g.add(toMesh(screen, 1 / S, [0, 0, 0], glowMat, false));
  return g;
}

function makePanel(halfX, halfZ, hex) {
  const g = new THREE.Group();
  const rim = new VoxelModel();
  rim.box(-halfX - 2, 0, -halfZ - 2, halfX + 2, 2, halfZ + 2, 0x241c14, 0.02);
  rim.delBox(-halfX, 0, -halfZ, halfX, 2, halfZ);
  g.add(toMesh(rim, 1 / S));
  const glow = new VoxelModel();
  glow.box(-halfX, 0, -halfZ, halfX, 1, halfZ,
    (x, y, z) => (x + halfX) % 6 === 0 || (z + halfZ) % 4 === 0 ? 0x9aa7b3 : 0xfff6e4, 0);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: hex });
  g.add(toMesh(glow, 1 / S, [0, 0, 0], mat, false));
  return g;
}

function placePanel(parent, x, y, z, halfX, halfZ, hex) {
  const panel = makePanel(halfX, halfZ, hex);
  panel.position.set(x, y, z);
  parent.add(panel);
  return panel;
}

function makeFan() {
  const g = new THREE.Group();
  const stand = new VoxelModel();
  stand.box(-2, 0, -2, 2, 3, 2, 0x3a4046, 0.03);
  stand.box(-1, 3, -1, 1, 16, 1, 0x4a5450, 0.03);
  stand.box(-7, 14, -1, 7, 17, 2, 0x232826, 0.02);
  g.add(toMesh(stand, 1 / S));
  const blades = new VoxelModel();
  blades.box(-1, -1, 0, 2, 2, 2, 0xe8e2d4, 0);
  blades.box(-9, -1, 1, -1, 1, 2, 0xd5dbd6, 0);
  blades.box(2, -1, 1, 10, 1, 2, 0xd5dbd6, 0);
  blades.box(-1, -9, 1, 1, -1, 2, 0xd5dbd6, 0);
  blades.box(-1, 2, 1, 1, 10, 2, 0xd5dbd6, 0);
  const bm = toMesh(blades, 1 / S, [0, 0, 0], voxelMaterial, false);
  bm.position.set(0, 15.5 / S, 0);
  g.add(bm);
  g.userData.blades = bm;
  return g;
}

function addFan(parent, fans, x, y, z, rotY) {
  const fan = makeFan();
  fan.position.set(x, y, z);
  fan.rotation.y = rotY;
  parent.add(fan);
  fans.push(fan.userData.blades);
}

function runner(group, x, z, w, d, voxelY, c0, c1) {
  const m = new VoxelModel();
  const x0 = Math.round((x - w / 2) * S);
  const x1 = Math.round((x + w / 2) * S);
  const z0 = Math.round((z - d / 2) * S);
  const z1 = Math.round((z + d / 2) * S);
  for (let px = x0; px < x1; px++) {
    for (let pz = z0; pz < z1; pz++) {
      const edge = px === x0 || pz === z0 || px === x1 - 1 || pz === z1 - 1;
      const stripe = Math.floor((pz - z0) / 3) % 2;
      m.set(px, voxelY, pz, edge ? 0x2a2418 : stripe ? c0 : c1, 0.02);
    }
  }
  put(group, m, 1 / S, 0, 0, 0, 0, voxelMaterial, false);
}

function hangSheets(group, spots) {
  const m = new VoxelModel();
  for (const [x, y, z, w, h, d] of spots) {
    m.box(
      Math.round(x * S),
      Math.round(y * S),
      Math.round(z * S),
      Math.round((x + w) * S),
      Math.round((y + h) * S),
      Math.round((z + d) * S),
      (px, py, pz) => (hash3(px, py, pz, 4) > 0.45 ? 0xf7fafc : 0xc5d0d8),
      0.03,
    );
  }
  put(group, m, 1 / S, 0, 0, 0, 0, voxelMaterial, false);
}

function buildLantern() {
  const post = new VoxelModel();
  post.box(-2, 0, -2, 2, 22, 2, 0x5c4030, 0.04);
  post.box(-4, 21, -4, 4, 23, 4, 0x2c2418, 0.02);
  post.box(-4, 28, -4, 4, 30, 4, 0x2c2418, 0.02);
  // Brass collars and a finial carry the light string above the lantern roof.
  for (const y of [2,5,19,29]) post.box(-3,y,-3,3,y+1,3,0xcc954f);
  for (const x of [-4,3]) for (const z of [-4,3]) post.box(x,23,z,x+1,28,z+1,0x61422b);
  post.box(-3,30,-3,3,32,3,0x336054);
  post.box(-1,32,-1,1,67,1,0x734e34);
  post.box(-2,64,-2,2,66,2,0xc0914e);
  const glow = new VoxelModel();
  glow.box(-3, 23, -3, 3, 28, 3, 0xfff3c4, 0);
  return { post, glow };
}

function buildSconce() {
  const wood = new VoxelModel(), glow = new VoxelModel();
  wood.box(-2, 0, -2, 2, 12, 2, 0x55372b);
  wood.box(-1, 4, 2, 1, 7, 6, 0xb17a40);
  for (const y of [1, 10]) {
    wood.box(-5, y, 2, 5, y+1, 11, 0x24433d);
    wood.box(-4, y+1, 3, 4, y+2, 10, 0xcb883b);
  }
  for (const x of [-4, 3]) for (const z of [3, 9]) wood.box(x, 3, z, x+1, 10, z+1, 0x56412c);
  wood.box(-3, 12, 4, 3, 13, 9, 0x35685a);
  wood.box(-1, 13, 5, 1, 15, 8, 0xe6a647);
  glow.box(-3, 3, 4, 3, 10, 9, (x,y) => y > 4 && y < 9 ? 0xfff4c9 : 0xffb451, 0);
  return { wood, glow };
}

function buildBulb() {
  const m = new VoxelModel();
  m.box(0, 3, 0, 1, 6, 1, 0x2c261c, 0);
  m.box(-1, 0, -1, 2, 3, 2, 0xfff6c8, 0);
  m.set(0, -1, 0, 0xffd56a, 0);
  return m;
}

function buildChair() {
  const m = new VoxelModel();
  const ivory = 0xffefcb;
  for (const x of [-7, 5]) {
    m.box(x, 0, -7, x+2, 20, -5, ivory);
    m.box(x, 0, 4, x+2, 12, 6, ivory);
    m.box(x, 12, -6, x+2, 13, 7, 0xc78644);
  }
  for (let x = -5; x < 5; x += 2) m.box(x, 7, -7, x+1, 19, -6, ivory);
  m.box(-7, 18, -7, 7, 20, -5, ivory);
  m.box(-7, 6, -6, 7, 8, 6, 0xb5723b);
  m.box(-6, 8, -5, 6, 10, 6, (x,y,z) => (x+z)%4 ? 0x257762 : 0x4ca486);
  return m;
}

// The tabby rests on the chair cushion. The face pivots at the collar,
// keeping the markings, ears and whiskers aligned as it looks around.
export function porchCat() {
  const body = new VoxelModel(), face = new VoxelModel(), tail = new VoxelModel();
  const ginger = 0xf49642, cream = 0xffebc4, stripe = 0xb04f22;
  body.box(-8, 0, -7, 8, 7, 5, (x,y,z) => z % 4 === 0 && y > 2 ? stripe : ginger);
  body.box(-5, 1, 4, 5, 7, 8, cream);
  body.box(-6, 6, -3, 6, 8, 8, 0x247269);
  body.box(-1, 5, 8, 1, 7, 9, 0xffbe3a);
  face.box(-7, 0, -5, 7, 10, 5, ginger);
  face.box(-6, 10, -4, 6, 11, 4, ginger);
  face.box(-4, 0, 4, 4, 4, 6, cream);
  face.box(-1, 3, 6, 1, 4, 7, 0xa8443e);
  for (const side of [-1, 1]) {
    const x = side === -1 ? -6 : 2;
    body.box(x, 0, 5, x+4, 3, 10, cream);
    face.box(x, 4, 5, x+4, 8, 6, 0x76ae72);
    face.box(x+1, 4, 6, x+3, 8, 7, 0x2c211f);
    face.set(x+1, 7, 7, 0xfffefa);
    face.box(x, 9, 4, x+2, 11, 5, stripe);
    for (let i = 0; i < 5; i++) {
      const left = side < 0 ? -7 : 2+i;
      face.box(left, 10+i, -2, left+5-i, 11+i, 3, i < 3 ? 0xf88d74 : stripe);
    }
    for (const y of [1, 3]) face.box(side < 0 ? -9 : 4, y, 5, side < 0 ? -4 : 9, y+1, 6, cream);
  }
  face.box(-1, 8, 4, 1, 11, 6, stripe);
  tail.box(-2, -10, -2, 2, 2, 2, (x,y) => y < -7 ? cream : y % 3 ? ginger : stripe);
  tail.box(-2, -11, 0, 2, -8, 4, cream);
  // The tail curls over the front edge of the seat.
  body.box(6, 1, -4, 10, 5, 14, (x,y,z) => z % 4 ? ginger : stripe);
  const root = toMesh(body, 1/32), head = toMesh(face, 1/32), tip = toMesh(tail, 1/32);
  head.position.set(0, 8/32, 3/32);
  root.add(head, tip);
  tip.position.set(8/32, 3/32, 15/32);
  function update(time) {
    head.rotation.y = -0.18 + Math.sin(time * 0.91) * 0.25;
    head.rotation.z = Math.sin(time * 0.7) * 0.06;
    tip.rotation.z = Math.sin(time * 2.4) * 0.44;
  }
  return { root, update };
}

function buildPlanter() {
  const m = new VoxelModel();
  for (let y = 0; y < 13; y++) {
    const r = y >= 10 ? 8 : 5 + y*0.23;
    for (let x = -8; x < 8; x++) for (let z = -8; z < 8; z++) {
      const d = Math.hypot(x+0.5, z+0.5);
      if (d >= r || (y === 12 && d < 6.6)) continue;
      const motif = Math.abs((x+z+24)%6 - 3) === y-4;
      const terracotta = y === 10 || y === 3 || y === 8 ? 0xffb35c : y === 12 ? 0xe67c45 : 0xbf5631;
      m.set(x,y,z,y === 11 && d < 6.6 ? 0x58311f : motif ? 0xffebaa : terracotta);
    }
  }
  return m;
}

function buildMat() {
  const m = new VoxelModel();
  m.box(-20, 0, -10, 20, 1, 10, (x, _y, z) => {
    const edge = Math.min(19.5-Math.abs(x+0.5), 9.5-Math.abs(z+0.5));
    if (edge === 0 || edge === 3) return 0x662f25;
    if (edge < 3) return (x+z)&1 ? 0xf6ad56 : 0xc76a36;
    const diamond = Math.abs((x+25)%10-4.5) + Math.abs(z+0.5);
    return diamond === 4 ? 0xffcf71 : diamond < 3 ? 0xe87535 : 0x276150;
  }, 0.04);
  for (let z = -9; z < 10; z+=2) for (const x of [-22, 20]) m.box(x,0,z,x+2,1,z+1,0xe2b061);
  return m;
}

function buildArch() {
  const m = new VoxelModel();
  const wood = 0x21463f, gold = 0xe2a34e, ivory = 0xffe8ba;
  for (const side of [-1,1]) {
    const x = side * 34;
    m.box(x-2,0,-3,x+3,40,4,wood);
    m.box(x-1,6,-4,x+2,32,5,0x447563);
    for (const y of [0,4,32,37]) {
      m.box(x-3,y,-4,x+4,y+2,5,y === 0 ? 0x685b4c : gold);
      m.box(x-3,y+2,-4,x+4,y+3,5,ivory);
    }
    for (let y = 5; y < 37; y++) {
      const v = x + Math.round(Math.sin(y * 0.39) * 3);
      m.set(v,y,5,0x3f732e);
      if (y % 4 === 0) m.box(v-1,y,5,v+2,y+2,7,0x75aa38);
    }
  }
  for (let x = -36; x <= 36; x++) {
    const y = 36 + Math.round(12 * Math.sqrt(1 - (x / 36) ** 2));
    m.box(x,y-1,-3,x+1,y+5,4,wood);
    m.box(x,y,-4,x+1,y+2,5,ivory);
    m.box(x,y+3,-4,x+1,y+4,5,gold);
    const drop = Math.floor(hash3(x,2,8,7) * 6);
    m.box(x,y+4-drop,-4,x+1,y+6,5,0x406f33);
    m.box(x,y+5,-3,x+1,y+6+(drop%2)+1,4,0x75a842);
    if ((x+35)%5 === 0) {
      const tint = [0xff7b76,0xffd3b0,0xffebdd,0xe54979][(x+35)/5%4];
      const h = y+5-drop;
      for (const z of [-5,5]) {
        m.box(x-1,h-1,z,x+2,h+2,z+1,tint);
        m.set(x,h,z+Math.sign(z),0xffc53c);
      }
      m.box(x-1,y+7,-1,x+2,y+8,2,tint);
    }
  }
  return m;
}

function buildFirePit() {
  const ring = new VoxelModel();
  const ember = new VoxelModel();
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      const d = Math.hypot(x, z);
      const a = Math.atan2(z,x) * 6 / Math.PI;
      if (d < 9.6 && d > 5.4) {
        const high = Math.abs(a-Math.round(a)) > 0.11;
        const stone = [0xb69d82,0x9e948b,0xc3b5a5,0xaea798][Math.floor(a+8)%4];
        ring.box(x,0,z,x+1,3,z+1,high ? 0x796b62 : 0x504441);
        if (high) ring.set(x,d < 9 ? 3 : 2,z,stone);
      } else if (d <= 5.4) {
        ring.set(x,0,z,0x34231c);
        ember.set(x,1,z,hash3(x,1,z,3) > 0.72 ? 0xffe08a : 0xff6a2a,0);
      }
    }
  }
  for (const s of [-1,1]) {
    for (let i = -6; i <= 6; i++) {
      const bark = Math.abs(i) === 6 ? 0xb06b36 : 0x482a1c;
      ring.box(i,3,s*3-1,i+1,5,s*3+2,bark);
      ring.box(s*2-1,5,i,s*2+2,7,i+1,bark);
    }
  }
  return { ring, ember };
}

// Low-poly tongues and drifting sparks share a single dynamic instance buffer.
export function campfire() {
  const shape = new THREE.ConeGeometry(1,1,5);
  shape.translate(0,0.5,0);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.9) p.setX(i,0.44);
  const mesh = new THREE.InstancedMesh(shape,new THREE.MeshBasicMaterial(),26);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,0.7,0),1);
  const temp = new THREE.Object3D();
  for (let i = 0; i < mesh.count; i++) {
    mesh.setColorAt(i,new THREE.Color([0xff5920,0xffaa21,0xffed87][i%3]));
  }
  function update(time, wet) {
    mesh.visible = !wet;
    if (wet) return;
    for (let i = 0; i < mesh.count; i++) {
      const a = i * 2.4;
      const pulse = Math.sin(7*time+a) * 0.5 + Math.cos(13*time-i) * 0.5;
      if (i < 15) {
        const r = Math.sqrt(i/15) * 0.21;
        const w = 0.136 - i*0.004;
        temp.position.set(r*Math.cos(a),0.32,r*Math.sin(a));
        temp.scale.set(w,0.85-r*2.65+0.18*pulse,w);
      } else {
        const t = (i*0.47 + time*(0.53 + i*0.009))%1;
        temp.position.set(0.18*Math.cos(a+t*4)+t*t*0.16,0.45+t,0.16*Math.sin(a+2*t));
        temp.scale.set(0.021,0.06,0.021).multiplyScalar(1-t);
      }
      temp.rotation.set(0,a + pulse,0.16*pulse);
      temp.updateMatrix();
      mesh.setMatrixAt(i,temp.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0,false);
  return { mesh, update };
}

function buildBath() {
  const m = new VoxelModel();
  for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) {
    const r = Math.hypot(x,z);
    if (r <= 6) m.box(x,0,z,x+1,2,z+1,0x858989);
    if (r <= 4) m.box(x,2,z,x+1,4,z+1,0xc6bba2);
    if (r <= 2.6) m.box(x,4,z,x+1,11,z+1,0xe3d6bf);
    if (r <= 4) m.box(x,10,z,x+1,12,z+1,0xb1a893);
    if (r < 7) m.box(x,12,z,x+1,14,z+1,0x988c7e);
    if (r <= 9.5) {
      m.box(x,14,z,x+1,16,z+1,0xdbd2bd);
      if (r > 7.7) m.set(x,16,z,0xffefd5);
      else m.set(x,15,z,Math.abs(Math.hypot(x-2,z)-3) < 0.4 ? 0xaeedff : 0x50afce);
    }
  }
  for (const s of [-1,1]) {
    const x = s*8, z = s*2;
    const back = s < 0 ? 0x327bb0 : 0x574334;
    m.box(x-2,17,z-1,x+3,20,z+2,0xe88438);
    m.box(x-2,20,z-1,x+3,21,z+2,back);
    m.box(x+(s<0?-5:2),19,z-1,x+(s<0?-1:6),20,z+1,back);
    m.box(x-1,18,z-2,x+2,20,z+3,back);
    m.box(x-s*2-1,20,z-1,x-s*2+2,23,z+2,back);
    m.set(x-s*3,21,z+1,0x131a22);
    m.set(x-s*3,21,z-1,0x131a22);
    m.set(x-s*4,20,z,0xffbc33);
  }
  return m;
}

function buildMailbox() {
  const m = new VoxelModel();
  m.box(-2,0,-2,2,17,2,0x754b30);
  m.box(-3,0,-3,3,3,3,0x495047);
  m.box(-7,14,-4,7,16,4,0xd29b55);
  for (let z = -4; z < 4; z++) {
    const h = 20 + Math.round(Math.sqrt(16-(z+0.5)**2));
    m.box(-7,16,z,7,h,z+1,0x295474);
    m.box(-7,h,z,7,h+1,z+1,0x739aab);
    m.box(6,16,z,7,h,z+1,0x457a94);
    m.set(6,h,z,0xfde5aa);
  }
  m.box(7,20,-2,8,21,2,0x352e2a);
  m.box(-4,19,4,-3,28,5,0xb23426);
  m.box(-4,25,4,1,28,5,0xe14a29);
  m.set(-4,19,5,0xffc052);
  return m;
}

function buildBench() {
  const m = new VoxelModel();
  m.box(-18, 8, -6, 18, 11, 6, 0x8a5e36, 0.03);
  for (const x of [-16, 12]) for (const z of [-4, 3]) m.box(x, 0, z, x + 3, 8, z + 3, 0x5c4030, 0.03);
  m.box(-14, 11, -3, -6, 16, 2, 0xc9a24a, 0.02);
  m.box(-4, 11, -2, 2, 14, 2, 0x3d8f6a, 0.02);
  m.box(5, 11, -4, 14, 13, 3, 0x6e5030, 0.03);
  return m;
}

function buildTools() {
  const m = new VoxelModel();
  m.box(-10, 0, 0, 10, 14, 1, 0x6b4428, 0.03);
  m.box(-7, 2, 1, -5, 12, 2, 0xb7bcc2, 0.02);
  m.box(2, 3, 1, 4, 12, 2, 0x8a5a30, 0.03);
  m.box(1, 10, 1, 7, 12, 2, 0xd5dbd6, 0.02);
  return m;
}

function buildBasket() {
  const m = new VoxelModel();
  m.box(-1, 4, 0, 1, 10, 1, 0x5c4030, 0.02);
  m.box(-3, 0, -3, 3, 3, 3, 0x8a5a30, 0.03);
  m.box(-2, 3, -2, 2, 8, 2, 0x3f8a2a, 0.05);
  m.set(-3, 2, 1, 0xf08ab0, 0);
  m.set(2, 4, 0, 0xf6f3ea, 0);
  return m;
}

function buildHose() {
  const m = new VoxelModel();
  for (let a = 0; a < 20; a++) {
    const r = 3 + (a % 3);
    const x = Math.round(Math.cos(a * 0.85) * r);
    const z = Math.round(Math.sin(a * 0.85) * r);
    m.set(x, 0, z, a % 2 ? 0x2f7f4a : 0x3d8f6a, 0.02);
    m.set(x, 1, z, 0x245c36, 0.02);
  }
  return m;
}

function buildCan() {
  const m = new VoxelModel();
  const rim = 0xf5ad4c, enamel = 0x258478;
  for (let y=0; y<10; y++) {
    for (let x=-6; x<6; x++) for (let z=-5; z<5; z++) {
      const r = Math.hypot((x+0.5)*0.82,z+0.5);
      if (r > 5 || (y > 0 && r < 3.8)) continue;
      m.set(x,y,z,y===0 || y===9 ? rim : enamel);
    }
  }
  for (let i=0; i<10; i++) {
    const y = 2+Math.round(i*0.85);
    m.box(4+i,y,-1,6+i,y+3,1,enamel);
    const arc = Math.round(Math.sin(i*Math.PI/9)*5);
    m.box(-5+i,9+arc,-1,-4+i,11+arc,1,0x214f43);
  }
  m.box(13,10,-2,16,14,2,rim);
  for (const z of [-2,0]) for (const y of [10,12]) m.set(15,y,z,0x735231);
  m.box(-10,2,-1,-5,4,1,enamel);
  m.box(-10,7,-1,-5,9,1,enamel);
  m.box(-10,3,-1,-8,8,1,enamel);
  return m;
}

function buildTrimTable() {
  const m = new VoxelModel();
  m.box(0, 10, 0, 22, 12, 12, 0xc4a06a, 0.03);
  for (const x of [1, 18]) for (const z of [1, 9]) m.box(x, 0, z, x + 2, 10, z + 2, 0x8a9094, 0.03);
  m.box(2, 12, 2, 8, 14, 7, 0x6e5030, 0.03);
  m.box(10, 12, 3, 15, 15, 7, 0xd7a24a, 0.03);
  m.box(16, 12, 2, 20, 16, 5, 0xd5dbd6, 0.02);
  return m;
}

function buildDuct() {
  const m = new VoxelModel();
  for (let z = -36; z <= 36; z++) {
    for (let x = -3; x <= 3; x++) {
      for (let y = -3; y <= 3; y++) {
        const d = Math.hypot(x, y);
        if (d > 3.1 || d < 1.8) continue;
        m.set(x, y, z, (z & 7) === 0 ? 0x7d868e : 0xb7c0c8, 0.02);
      }
    }
  }
  return m;
}

function buildStripes() {
  const m = new VoxelModel();
  for (let i = 0; i < 8; i++) m.box(i * 2, 0, 0, i * 2 + 2, 1, 14, i % 2 ? 0xf5d547 : 0x1a1a1a, 0);
  return m;
}

function buildCrate(body, tape) {
  const m = new VoxelModel();
  m.box(0, 0, 0, 8, 6, 6, body, 0.04);
  m.box(3, 0, 0, 5, 6, 6, tape, 0);
  return m;
}

function buildPoster() {
  const m = new VoxelModel();
  m.box(0, 0, 0, 14, 18, 1, 0xf4efe2, 0.02);
  m.box(2, 2, 1, 12, 16, 2, 0x21401c, 0.02);
  m.box(6, 4, 2, 8, 14, 3, 0x93c85a, 0);
  m.box(3, 8, 2, 11, 11, 3, 0x6fa23f, 0);
  m.box(4, 6, 2, 6, 9, 3, 0x8ed15a, 0);
  m.box(8, 6, 2, 10, 9, 3, 0x8ed15a, 0);
  return m;
}

const SPOUT = { y: 17, z: 11 };

function buildSpigot() {
  const m = new VoxelModel();
  const brass = 0xe1a443, iron = 0x30484c, copper = 0xb76035;
  // A flanged riser with a blue handwheel and a brass spray nozzle.
  m.box(-4, 0, -4, 4, 2, 4, 0x766456);
  m.box(-3, 2, -3, 3, 4, 3, iron);
  for (const x of [-3, 2]) for (const z of [-3, 2]) m.set(x, 4, z, 0xeac786);
  m.box(-2, 4, -2, 2, 19, 2, x => x === 1 ? 0xd77f42 : copper);
  for (const y of [5, 12, 15]) m.box(-3, y, -3, 3, y+1, 3, brass);
  m.box(-3, 15, -3, 3, 20, 3, iron);
  m.box(-2, 20, -2, 2, 22, 2, brass);
  m.box(-1, 22, -1, 1, 26, 1, iron);
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
    const r = Math.hypot(x,z);
    if (r > 5.5 || (r < 4 && x !== 0 && z !== 0)) continue;
    m.set(x, 23, z, 0x195089);
    m.set(x, 24, z, 0x429fda);
  }
  m.box(-1, 25, -1, 2, 26, 2, 0xffc44c);
  m.box(-2, SPOUT.y-2, 3, 2, SPOUT.y+2, SPOUT.z, copper);
  for (const z of [3, 7, 9]) m.box(-3, SPOUT.y-3, z, 3, SPOUT.y+3, z+1, brass);
  m.box(-2, SPOUT.y-2, SPOUT.z-1, 2, SPOUT.y+2, SPOUT.z, iron);
  m.box(-1, SPOUT.y-1, SPOUT.z-1, 1, SPOUT.y+1, SPOUT.z, 0x65bad8);
  return m.build(1/S);
}

// The nozzle is modelled along local +Z. Transform its tip with the same
// rotation used to face the bed so water always leaves the opening.
export function placeSpigots(group, colliders, spigots) {
  const geometry = buildSpigot();
  spigots.forEach((tap, bed) => {
    const toward = Math.sign(tap.x);
    tap.x -= toward * 3.25;
    tap.bed = bed;
    const mesh = new THREE.Mesh(geometry, voxelMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(tap.x, 0, tap.z);
    mesh.rotation.y = toward * Math.PI / 2;
    mesh.updateMatrix();
    tap.outlet = new THREE.Vector3(0, SPOUT.y/S, SPOUT.z/S).applyMatrix4(mesh.matrix);
    group.add(mesh);
    block(colliders, tap.x, tap.z, 0.22, 0.22);
  });
}

function yardLight(group, lights, x, y, z) {
  const light = new THREE.PointLight(0xffc56a, 0, 7, 2);
  light.position.set(x, y, z);
  group.add(light);
  lights.push(light);
}

function dressYard(group, colliders, bulbs, night, spigots) {
  const lantern = buildLantern();
  const posts = [
    [-2.55, -8.7],
    [2.55, -8.7],
    [-2.55, 0.4],
    [2.55, 0.4],
    [-2.55, 12.3],
    [2.55, 12.3],
  ];
  for (const [x, z] of posts) {
    put(group, lantern.post, 1 / S, x, 0, z);
    put(group, lantern.glow, 1 / S, x, 0, z, 0, glowMat, false);
    yardLight(group, night, x, 1.72, z);
    block(colliders, x, z, 0.18, 0.18);
  }

  const spans = [
    [-2.55, -8.7, -2.55, 0.4],
    [-2.55, 0.4, -2.55, 12.3],
    [2.55, -8.7, 2.55, 0.4],
    [2.55, 0.4, 2.55, 12.3],
    [-2.55, -8.7, 2.55, -8.7],
    [-2.55, 12.3, 2.55, 12.3],
  ];
  // Sample bulbs from the same curve as their cable. One indexed mesh
  // joins the spans without drawing cables between disconnected endpoints.
  // Keep the lowest bulbs above the farmer’s hat at mid-span.
  const wireHeight = 65 / S;
  const bulb = buildBulb().build(1 / 16);
  const vertices = [], indices = [];
  for (const [x0, z0, x1, z1] of spans) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x0, wireHeight, z0),
      new THREE.Vector3((x0+x1)/2, wireHeight - 0.62, (z0+z1)/2),
      new THREE.Vector3(x1, wireHeight, z1));
    const tube = new THREE.TubeGeometry(curve, 32, 0.021, 5);
    const offset = vertices.length / 3;
    vertices.push(...tube.attributes.position.array);
    for (const i of tube.index.array) indices.push(offset + i);
    tube.dispose();
    const count = Math.ceil(curve.getLength() / 2.25);
    for (let i = 0; i < count; i++) {
      const light = new THREE.Mesh(bulb, glowMat);
      light.position.copy(curve.getPoint((i+0.5) / count));
      light.position.y -= 0.336;
      group.add(light);
      bulbs.push(light);
    }
  }
  const cable = new THREE.BufferGeometry();
  cable.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  cable.setIndex(indices);
  group.add(new THREE.Mesh(cable, new THREE.MeshBasicMaterial({color: 0x3b3429})));

  const sconce = buildSconce();
  for (const x of [-2.35, 2.35]) {
    put(group, sconce.wood, 1 / S, x, 1.55, -13.92);
    put(group, sconce.glow, 1 / S, x, 1.55, -13.92, 0, glowMat, false);
    yardLight(group, night, x, 1.85, -13.55);
  }

  placeSpigots(group, colliders, spigots);

  const chair = buildChair();
  const seat = put(group, chair, 1 / S, 3.55, 0.75, -12.55, -0.2);
  const cat = porchCat();
  cat.root.position.y = 10/S;
  seat.add(cat.root);
  block(colliders, -3.55, -12.55, 0.38, 0.38);
  block(colliders, 3.55, -12.55, 0.38, 0.38);
  put(group, buildMat(), 1 / S, 0, 0.75, -12.95, 0, voxelMaterial, false);
  const planter = buildPlanter();
  put(group, planter, 1 / S, -6.55, 0, -12.85);
  put(group, planter, 1 / S, 6.55, 0, -12.85);
  block(colliders, -6.55, -12.85, 0.42, 0.42);
  block(colliders, 6.55, -12.85, 0.42, 0.42);

  put(group, buildArch(), 1 / S, 0, 0, 9.15);
  block(colliders, -2.15, 9.15, 0.18, 0.2);
  block(colliders, 2.15, 9.15, 0.18, 0.2);

  const pit = buildFirePit();
  put(group, pit.ring, 1 / S, 6.55, 0, 10.45);
  const coals = put(group, pit.ember, 1 / S, 6.55, 0.02, 10.45, 0, glowMat, false);
  const flames = campfire();
  flames.mesh.position.set(6.55, 0, 10.45);
  group.add(flames.mesh);
  block(colliders, 6.55, 10.45, 0.7, 0.7);

  put(group, buildBath(), 1 / S, -8.7, 0, 9.35);
  block(colliders, -8.7, 9.35, 0.42, 0.42);
  put(group, buildMailbox(), 1 / S, 4.85, 0, 12.15);
  block(colliders, 4.85, 12.15, 0.32, 0.28);
  put(group, buildCan(), 1 / S, 10.85, 0, -5.35, -0.92);
  block(colliders, 10.85, -5.35, 0.28, 0.24);

  const flowers = new VoxelModel();
  const blooms = [0xf6f3ea, 0xf5d547, 0xf08ab0, 0xb48be8, 0xff7f5f];
  const plant = (wx, wz) => {
    const x = Math.round(wx * 8);
    const z = Math.round(wz * 8);
    flowers.set(x, 0, z, 0x3f8a2a, 0.04);
    flowers.set(x, 1, z, 0x4a9a30, 0.04);
    flowers.set(x, 2, z, blooms[Math.abs(x + z) % blooms.length], 0.02);
  };
  for (let z = -7.1; z <= 12.2; z += 0.85) {
    plant(-1.75, z);
    plant(1.75, z);
  }
  for (let x = 6.6; x <= 14.6; x += 0.7) {
    plant(x, -13.15);
    plant(-x, -13.15);
  }
  const border = put(group, flowers, 1 / 8, 0, 0, 0, 0, voxelMaterial, false);
  function update(time, season, wet) {
    cat.update(time);
    border.visible = season !== 'winter';
    coals.visible = !wet;
    flames.update(time, wet);
  }
  return { update, fire: flames.mesh };
}

function dressRooms(group, fans) {
  placePanel(group, -11, 3.05, -19.15, 12, 6, 0xf0d7a4);
  const strips = new VoxelModel();
  for (const z of [-342,-306]) {
    for (const cx of [-27,-5,17,39]) strips.box(cx-4, 14, z+6, cx+4, 15, z+7, 0x8affea, 0);
  }
  put(group, strips, 1/S, 0, 0, 0, 0, glowMat, false);
  placePanel(group, 10.9, 3.08, -20.2, 12, 5, 0xf3e2b0);

  const mother = makeReadout('76F', '60H', 0xfff0c0);
  mother.position.set(-16.15, 1.2, -20.3);
  mother.rotation.y = Math.PI / 2;
  group.add(mother);
  const clone = makeReadout('78F', '75H', 0x9aecff);
  clone.position.set(-4.91, 1.24, -23.05);
  clone.scale.setScalar(0.9);
  group.add(clone);
  const veg = makeReadout('18/6', 'VEG', 0xfff6d4);
  veg.position.set(16.15, 1.2, -21.6);
  veg.rotation.y = -Math.PI / 2;
  group.add(veg);

  hangSheets(group, [
    [-15.2, 1.15, -23.12, 0.22, 1.35, 0.06],
    [-13.4, 1.15, -23.12, 0.22, 1.35, 0.06],
    [-11.5, 1.15, -23.12, 0.22, 1.35, 0.06],
    [-9.4, 1.15, -23.12, 0.22, 1.35, 0.06],
    [7.1, 1.15, -23.12, 0.22, 1.35, 0.06],
    [9.2, 1.15, -23.12, 0.22, 1.35, 0.06],
    [11.4, 1.15, -23.12, 0.22, 1.35, 0.06],
    [13.5, 1.15, -23.12, 0.22, 1.35, 0.06],
  ]);
  runner(group, -11, -19.6, 1.15, 2.6, 12, 0x6e5030, 0xc4a06a);
  runner(group, 10.9, -20.2, 1.2, 1.15, 12, 0x8a6844, 0xc4a06a);

  addFan(group, fans, -15.85, 0.78, -18.4, Math.PI / 2);
  addFan(group, fans, 4.55, 0.78, -16.7, Math.PI);
  addFan(group, fans, 15.55, 0.78, -16.7, -Math.PI / 2);
}

function dressLoft(upper, fans) {
  const y = LOFT.y;
  placePanel(upper, -10.9, y + 1.72, -21.55, 8, 3, 0xf3e2b0);
  // Keep the helix and specimens visible from above.
  const strips = new VoxelModel();
  for (const side of [-1,1]) {
    const tint = side < 0 ? 0x8afffa : 0xe4aaff;
    const x = side * 36;
    strips.box(x-1, 7, -362, x+1, 30, -361, tint, 0);
    strips.box(Math.min(x,0), 31, -362, Math.max(x,0), 32, -361, tint, 0);
    for (const z of [-345,-302]) {
      for (const dx of [-11,11]) strips.box(side*42+dx-1, 0, z-2, side*42+dx+1, 1, z+3, tint, 0);
    }
  }
  put(upper, strips, 1/S, 0, y, 0, 0, glowMat, false);
  const west = makeReadout('18/6', 'VEG', 0xfff6d4);
  west.position.set(-14.8, y + 0.55, -20.6);
  west.rotation.y = Math.PI / 2;
  upper.add(west);
  const mid = makeReadout('18/6', 'VEG', 0xfff6d4);
  mid.position.set(4.96, y + 0.36, -21.6);
  mid.rotation.y = -Math.PI / 2;
  upper.add(mid);

  hangSheets(upper, [
    [-14.6, y + 0.45, -22.85, 0.2, 1.15, 0.06],
    [-12.2, y + 0.45, -22.85, 0.2, 1.15, 0.06],
    [-9.6, y + 0.45, -22.85, 0.2, 1.15, 0.06],
    [-3.5, y + 0.45, -22.85, 0.2, 1.15, 0.06],
    [-1.1, y + 0.45, -22.85, 0.2, 1.15, 0.06],
    [1.3, y + 0.45, -22.85, 0.2, 1.15, 0.06],
  ]);
  runner(upper, -10.9, -20.9, 1.05, 1.5, 58, 0x8a6844, 0xc4a06a);

  runner(upper, 12.2, -17.6, 1.8, 1.15, 58, 0x243428, 0x314434);

  addFan(upper, fans, -15.7, y, -17.2, Math.PI / 2);
  addFan(upper, fans, 4.7, y, -16.8, -Math.PI / 2);

  const board = new VoxelModel();
  board.box(0, 0, 0, 28, 12, 2, 0x141814, 0.02);
  const neon = new VoxelModel();
  stamp(neon, 'OPEN', 2, 9, 3, 0xffffff, 2);
  const sign = new THREE.Group();
  sign.add(toMesh(board, 1 / S));
  sign.add(toMesh(neon, 1 / S, [0, 0, 0], new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xb6ff6a }), false));
  sign.position.set(8.4, y + 1.2, -22.85);
  upper.add(sign);
  put(upper, buildPoster(), 1 / S, 14.15, y + 0.7, -22.9);
  put(upper, buildCrate(0xc4a06a, 0xf3e7b0), 1 / S, 15.15, y, -16.85);
  put(upper, buildCrate(0x8a5e36, 0x3d8f6a), 1 / S, 15.05, y + 0.4, -16.7, 0.2);
}

function dressWarehouse(group, colliders, warehouse, fans) {
  put(group, buildDuct(), 1 / 12, 24.7, 3.55, 0, 0, voxelMaterial, false);
  put(group, buildStripes(), 1 / S, 24.15, 0.22, -0.55, 0, voxelMaterial, false);
  put(group, buildTrimTable(), 1 / S, 34.85, 0, 3.45);
  block(colliders, 35.55, 3.85, 0.72, 0.42);
  addFan(group, fans, 28.2, 0, 4.35, Math.PI);

  hangSheets(group, [
    [36.35, 0.7, -2.6, 0.08, 1.5, 0.35],
    [36.35, 0.7, -0.4, 0.08, 1.5, 0.35],
    [36.35, 0.7, 1.8, 0.08, 1.5, 0.35],
  ]);

  const veg = makeReadout('18/6', 'VEG', 0xd8c8ff);
  const flower = makeReadout('12/12', 'BUD', 0xffc56a);
  for (const screen of [veg, flower]) {
    screen.position.set(23.72, 1.15, 2.55);
    screen.rotation.y = Math.PI / 2;
    group.add(screen);
  }
  flower.visible = warehouse.lights === 'flower';
  veg.visible = warehouse.lights !== 'flower';
  warehouse.vegScreen = veg;
  warehouse.flowerScreen = flower;
}

function dressShed(group, fans) {
  put(group, buildBench(), 1 / S, 16, 0.22, -11.49);
  put(group, buildTools(), 1 / S, 16.1, 1.23, -11.87);
  const shelf = new VoxelModel();
  const light = new VoxelModel();
  for (const x of [-36,14]) {
    shelf.box(x,22,0,x+22,24,6,0x714727);
    shelf.box(x,36,0,x+22,38,6,0x714727);
    for (let i = 0; i < 4; i++) {
      const start = x+2+i*5;
      const h = 29+i%3;
      shelf.box(start,24,1,start+3,h,4,[0x45716a,0x9e5535,0xd39a47,0x9fbc94][i]);
      shelf.box(start,h,1,start+3,h+1,4,0xe5bb73);
    }
    light.box(x+1,35,3,x+21,36,5,0xffcd82,0);
  }
  put(group,shelf,1/S,16,0,-11.87);
  put(group,light,1/S,16,0,-11.87,0,glowMat,false);
  addFan(group, fans, 18.25, 0, -7.6, -Math.PI / 2);
}

function dressGreenhouse(group, canopy) {
  put(canopy, buildBasket(), 1 / S, -18.48, 1.69, -11.46);
  put(canopy, buildBasket(), 1 / S, -13.52, 1.69, -11.46);
  put(group, buildHose(), 1 / S, -14.35, 0.15, -10.55);
  placePanel(canopy, -16, 3, -9.7, 8, 3, 0xc9e6cf);
}

// Shared soft halos for lanterns and glass. Depth testing keeps them behind walls.
function makeHalos(group, bulbs, lights, fire) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const ramp = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [radius, alpha] of [[0, 1], [0.2, 0.58], [0.5, 0.14], [1, 0]]) {
    ramp.addColorStop(radius, 'rgba(255,255,255,' + alpha + ')');
  }
  ctx.fillStyle = ramp;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  const material = (color) => new THREE.SpriteMaterial({ map, color, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending });
  // The campfire's pool follows its rain visibility without adding a scene light.
  const warmth = new THREE.Mesh(new THREE.PlaneGeometry(3.9,3.9),
    new THREE.MeshBasicMaterial({ map, color: 0xff7828, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending }));
  warmth.rotation.x = -Math.PI/2;
  warmth.position.y = 0.04;
  const haze = new THREE.Sprite(material(0xff7f22));
  haze.position.y = 0.62;
  haze.scale.setScalar(1.95);
  fire.add(warmth, haze);
  const amber = material(0xffac49);
  const ice = material(0x50ddff);
  const halos = new THREE.Group();
  const add = (mat, x, y, z, size) => {
    const halo = new THREE.Sprite(mat);
    halo.position.set(x, y, z);
    halo.scale.setScalar(size);
    halos.add(halo);
  };
  for (const b of bulbs) add(amber, b.position.x, b.position.y + 0.12, b.position.z, b.position.y > 0.5 ? 1.3 : 2);
  for (const lamp of lights) add(amber, lamp.position.x, lamp.position.y, lamp.position.z, 2.35);
  for (const x of [-18.625, -14.375]) for (const z of [5, 8]) add(ice, x, 1.36, z, 2.1);
  add(ice, -16.5, 0.55, 6.5, 3.25);
  add(ice, -16.85, 1.9, 4.85, 4);
  // Soft reflected lamplight sits just above the planks and stone path.
  const poolMat = new THREE.MeshBasicMaterial({ map, color: 0xffb553, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1), poolMat, lights.length);
  const plane = new THREE.Object3D();
  plane.rotation.x = -Math.PI/2;
  lights.forEach((lamp, i) => {
    const {x,z} = lamp.position;
    const porch = z < -12;
    plane.position.set(porch ? x : x * 0.63, porch ? 0.76 : 0.131, porch ? z+0.45 : z);
    plane.scale.set(4.2,3.7,1);
    plane.updateMatrix();
    pools.setMatrixAt(i,plane.matrix);
  });
  halos.add(pools);
  group.add(halos);
  const updateHalos = (glow, time) => {
    const pulse = 0.9 + Math.sin(time * 8.3)*0.1;
    warmth.material.opacity = (0.16 + 0.55*glow) * pulse;
    haze.material.opacity = (0.25 + 0.4*glow) * pulse;
    halos.visible = glow > 0.01;
    poolMat.opacity = glow * 0.24;
    amber.opacity = glow * 0.78;
    ice.opacity = glow * 0.55;
  };
  return { updateHalos, lanternHalo: amber, lanternPool: poolMat };
}

export function attachDressing(group, colliders, estate, spigots, canopy) {
  const bulbs = [];
  const fans = [];
  const night = [];
  const lamps = {
    down: new THREE.PointLight(0xfff0cc, 0, 14, 2),
    loft: new THREE.PointLight(0xfff6e0, 0, 12, 2),
    wh: new THREE.PointLight(0xc9b6ff, 0, 16, 2),
  };
  lamps.down.position.set(-1.5, 2.45, -19.4);
  lamps.loft.position.set(0, LOFT.y + 1.35, -19.6);
  lamps.wh.position.set(WH.x, 2.8, 0);
  group.add(lamps.down, lamps.wh);
  estate.house.upper.add(lamps.loft);

  const yard = dressYard(group, colliders, bulbs, night, spigots);
  dressRooms(group, fans);
  dressLoft(estate.house.upper, fans);
  dressWarehouse(group, colliders, estate.warehouse, fans);
  dressShed(group, fans);
  dressGreenhouse(group, canopy);
  const { updateHalos, lanternHalo, lanternPool } = makeHalos(group, bulbs, night, yard.fire);
  return { lamps, fans, bulbs, night, spigots, updateHalos, lanternHalo, lanternPool, updateYard: yard.update };
}
