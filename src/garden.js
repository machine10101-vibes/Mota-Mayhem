import * as THREE from 'three';
import { mulberry, mix, shade } from './voxel.js';

// Collect flowers into a single coloured mesh. Each folded blade is shaded
// along the vein, with a gentle bend at the tip.
export function gardenFlowers(spots, tufts = [], rain = { value: 0 }) {
  const positions = [], colors = [], indices = [];
  const bases = [];
  let baseHeight = 0;
  const color = new THREE.Color();
  const random = mulberry(87634);
  function vertex(x, y, z, tint) {
    positions.push(x, y, z);
    bases.push(baseHeight);
    color.setHex(tint);
    colors.push(color.r, color.g, color.b);
  }
  function blade(x, y, z, angle, length, width, rise, bend, base, tip) {
    const a = positions.length / 3;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const h = y + rise * 0.62 + bend;
    const px = x + dx * length * 0.62, pz = z + dz * length * 0.62;
    vertex(x, y, z, base);
    vertex(px - dz * width, h, pz + dx * width, tip);
    vertex(px, h + width * 0.42, pz, mix(base, tip, 0.68));
    vertex(px + dz * width, h, pz - dx * width, shade(tip, 0.92));
    vertex(x + dx * length, y + rise, z + dz * length, tip);
    indices.push(a,a+1,a+2, a,a+2,a+3, a+1,a+4,a+2, a+2,a+4,a+3);
  }
  for (const { x, y, z, tint, size } of spots) {
    baseHeight = y;
    const angle = random() * 6.28;
    const height = size * (1.7 + random() * 1.6);
    const petals = random() > 0.48 ? 8 : 5;
    for (let i = 0; i < 5; i++) {
      const length = size * (0.72 + random() * 0.86);
      blade(x, y, z, angle + i * 2.4, length, size * 0.29,
        height * (0.15 + random() * 0.36), length * 0.28, 0x22523c, i % 2 ? 0x77ab37 : 0x498d44);
    }
    for (let k = 0; k < 2; k++) {
      const a = positions.length / 3;
      const w = size * 0.068;
      for (const h of [0, height]) for (const side of [-w, w])
        vertex(x + (k ? side : 0), y + h, z + (k ? 0 : side), h ? 0x93ae42 : 0x284f27);
      indices.push(a,a+1,a+2, a+1,a+3,a+2);
    }
    const top = y + height;
    for (let i = 0; i < petals; i++) {
      const spin = angle + i * Math.PI * 2 / petals;
      blade(x, top, z, spin, size * (0.86 + random() * 0.26), size * (petals === 8 ? 0.27 : 0.39),
        size * (random() * 0.4 - 0.1), size * 0.12, shade(tint, 0.63), mix(tint, 0xfff9dc, random() * 0.38));
    }
    const hub = positions.length / 3;
    vertex(x, top + size * 0.42, z, 0xffeb74);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      vertex(x + Math.sin(a) * size * 0.35, top + size * 0.1, z + Math.cos(a) * size * 0.35, 0xe48826);
      indices.push(hub, hub + i + 1, hub + (i + 1) % 6 + 1);
    }
  }
  // Add grass after the flower pass to preserve the deterministic petal layout.
  baseHeight = 0;
  for (const { x, z, size } of tufts) {
    const spin = random()*Math.PI;
    for (let i=0; i<5; i++) {
      const length = size * (0.45 + random()*0.62);
      blade(x,0,z,spin + i*2.4,length*0.67,0.032,length,0.056,
        0x254f34, i%2 ? 0x95bf49 : 0x5a953e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('rootHeight', new THREE.Float32BufferAttribute(bases, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true }));
  // Bend around each root, including the elevated porch flower pots.
  const windTime = { value: 0 };
  mesh.userData.windTime = windTime;
  mesh.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { windTime, gardenRain: rain });
    shader.vertexShader = 'uniform float windTime, gardenRain;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        float height = max(0.0, position.y - rootHeight);
        float gust = sin(windTime*1.7 + position.z*0.85 + position.x*0.38);
        transformed.x += (0.08 + 0.12*gardenRain) * gust * height;
        transformed.z += 0.035 * cos(windTime + position.x) * height;
      `);
    shader.vertexShader = 'attribute float rootHeight;\n' + shader.vertexShader;
  };
  mesh.receiveShadow = true;
  return mesh;
}

// Return the interpolated moisture for the next frame. The material changes
// independently of the saved water level and the gameplay growth clock.
export function tintSoil(color, state, water, previous, dt) {
  if (state === 'empty') {
    color.setRGB(1,1,1);
    return 0;
  }
  const target = THREE.MathUtils.clamp(water, 0, 1);
  const current = THREE.MathUtils.lerp(previous, target, Math.min(1, dt * 5));
  const t = Math.sqrt(current);
  color.setRGB(1.92 - 1.69*t, 1.68 - 1.34*t, 1.12 - 0.63*t);
  return current;
}
