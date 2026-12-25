import * as THREE from 'three';
import { hash3, mix, mulberry, shade, VoxelModel, voxelMaterial, toMesh } from './voxel.js';

// Only scenery opts into this palette. Crop health, genetic colours, timers,
// inventory previews and other objects sharing voxelMaterial stay untouched.
const palettes = { spring: 0, summer: 1, autumn: 2, winter: 3 };

export function seasonalLandscape() {
  const phase = { value: 0 };
  const rain = { value: 0 };
  function surface(foliage) {
    const mat = voxelMaterial.clone();
    mat.onBeforeCompile = shader => {
      shader.uniforms.seasonPhase = phase;
      shader.uniforms.rainLevel = rain;
      shader.uniforms.isLandscape = { value: foliage };
      shader.vertexShader = `
        uniform float seasonPhase;
        uniform float rainLevel;
        uniform bool isLandscape;
      ` + shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 c = vColor.rgb;
        float green = float(isLandscape && c.g > max(c.r * 1.13, c.b * 1.12));
        float crown = smoothstep(1.5, 3.8, p.y);
        float seasonNoise = 0.5 + 0.25 * sin(p.x * 1.6 + p.z * 0.8) + 0.25 * sin(p.z * 2.3 - p.y);
        if (seasonPhase < 0.5 && crown * green > 0.0) {
          float petals = smoothstep(0.73, 0.89, seasonNoise) * crown * green;
          c = mix(c, vec3(1.7, 0.66, 0.98) * c.g, petals);
        } else if (seasonPhase == 1.0) {
          c *= mix(vec3(1.0), mix(vec3(1.33,1.06,0.9), vec3(0.64,0.81,1.04), crown), green);
        } else if (seasonPhase == 2.0) {
          vec3 leaves = mix(vec3(1.65,0.19,0.042), vec3(2.1,1.19,0.118), seasonNoise);
          vec3 field = mix(vec3(0.82,0.84,0.28), vec3(1.39,0.93,0.21), seasonNoise);
          c = mix(c, c.g * mix(field, leaves, crown), green);
        } else if (seasonPhase == 3.0) {
          float snow = clamp(normal.y,0.0,1.0) * (isLandscape ? green : 1.0);
          c = mix(c, vec3(0.19,0.36,0.44) * c.g, green);
          vec3 ice = vec3(0.70,0.84,1.0) * (0.58 + 0.28*seasonNoise + c.g);
          c = mix(c, ice, snow * 0.95);
        }
        vColor.rgb = c * (1.0 - 0.23 * rainLevel);
      `);
    };
    return mat;
  }
  const land = surface(true);
  const roof = surface(false);
  return {
    land, roof, phase, rain,
    update(season, wet) {
      phase.value = palettes[season] ?? 0;
      rain.value = wet ? 1 : 0;
    },
  };
}

// Shared world-space footprint for riverbed, water, rushes and tree exclusion.
export function creekAt(x) {
  return 20.8 + 1.42 * Math.sin(0.27*x) + 0.77 * Math.sin(0.46*x + 1.3);
}

export function creekWidth(x) {
  return 2.13 + 0.36 * Math.cos(0.55*x);
}

export function creekBank(model, vx, vz, x, z) {
  if (z < 15.5 || z > 26.5) return false;
  const distance = Math.abs(z - creekAt(x)) - creekWidth(x);
  const seed = hash3(vx, 3, vz, 209);
  if (distance > 0.75 + seed * 0.45) return false;
  const stone = mix(0x536570, 0xbbb3a1, seed);
  const h = distance < 0 ? -3 : distance < 0.42 ? -2 : -1;
  model.box(vx, -4, vz, vx+1, h+1, vz+1, distance < 0.5 ? stone : 0x687c43, 0.07);
  if (distance > 0.2 && seed > 0.85) {
    model.box(vx,h+1,vz,vx+1,h+3,vz+1,stone,0.04);
  } else if (distance > 0.15 && distance < 0.73 && seed < 0.14 && Math.abs(x) > 2) {
    const tip = h + 2 + Math.round(hash3(vx, 2, vz, 309) * 3);
    model.box(vx,h+1,vz,vx+1,tip,vz+1,0x849733);
    model.set(vx,tip,vz,0xb87b36);
  }
  return true;
}

function creekSurface(phase, clock) {
  const geometry = new THREE.PlaneGeometry(88, 1, 352, 8);
  const pos = geometry.attributes.position;
  const colors = [], tint = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const edge = -pos.getY(i) * 2;
    const offset = edge * (creekWidth(x) + 0.32);
    pos.setXYZ(i, x, -0.39, creekAt(x) + offset);
    tint.setHex(mix(0x156f8c, 0x6ad0b8, edge * edge));
    colors.push(tint.r,tint.g,tint.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true, specular: 0x78999e, shininess: 24,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.flowTime = clock;
    shader.uniforms.seasonPhase = phase;
    shader.vertexShader = 'varying vec2 channel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n channel = uv;');
    shader.fragmentShader = 'varying vec2 channel; uniform float flowTime, seasonPhase;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float x = channel.x * 88.0;
        float edge = abs(channel.y * 2.0 - 1.0);
        float ripple = channel.y * 87.0 + sin(x * 3.9 - flowTime) + 0.45 * sin(x * 8.0);
        float glint = smoothstep(0.91, 1.0, sin(ripple)) * smoothstep(0.5,0.96,sin(x*4.2 - flowTime*2.1 + ripple));
        float foam = smoothstep(0.75, 1.0, edge + 0.055*sin(ripple));
        diffuseColor.rgb += vec3(0.47,0.70,0.73) * (glint * 0.55 + foam * 0.72);
        if (seasonPhase == 3.0) diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.56,0.83,0.94),0.58);
      `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function bridge() {
  const m = new VoxelModel();
  for (let z = -40; z < 40; z++) {
    const y = Math.round(2 + 3 * Math.cos(z * Math.PI / 80));
    m.box(-14,y-2,z,14,y,z+1, (x) => z % 4 ? shade(0xb27b45, 0.88 + hash3(x>>3,0,z>>2)*0.22) : 0x704323);
    for (const x of [-14,12]) {
      m.box(x,y-4,z,x+2,y+1,z+1,0x663a26);
      m.box(x,y+6,z,x+2,y+7,z+1,0xbe8959);
      if (z % 10 === 0 || z === 39) {
        m.box(x-1,-5,z-1,x+3,y+8,z+2,0x704839);
        m.box(x-1,y+8,z-1,x+3,y+9,z+2,0xd4a75e);
      }
    }
  }
  return m;
}

// Instancing keeps the distant tree line cheap. Leave the yard's camera
// corridor clear, with smaller conifers nearer the banks.
function pineBelt(group, land) {
  const random = mulberry(917);
  const trees = [];
  for (let i = 0; i < 145; i++) {
    const a = i * 2.4;
    const radius = 41 + 18 * random();
    trees.push([8 + Math.sin(a) * (radius + 6), Math.cos(a) * radius, 5 + 11 * random()]);
  }
  for (let x = -42; x <= 42; x += 3) {
    if (Math.abs(x) > 3) trees.push([x + random(), 28 + random()*5, 3.2 + 4.4*random()]);
  }
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,8),land.clone(),trees.length*4);
  // Instance colours supply the palette directly, without a vertex colour attribute.
  crowns.material.vertexColors = false;
  crowns.material.onBeforeCompile = land.onBeforeCompile;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14,0.25,1,6),
    new THREE.MeshLambertMaterial({ color: 0x684736 }), trees.length);
  const obj = new THREE.Object3D(), tint = new THREE.Color();
  trees.forEach(([x,z,height],i) => {
    obj.position.set(x,height*0.18-0.6,z);
    obj.scale.set(1,height*0.42+0.6,1);
    obj.updateMatrix();
    trunks.setMatrixAt(i,obj.matrix);
    const green = mix(0x17443d,0x428048, random());
    for (let j = 0; j < 4; j++) {
      const width = height*(0.29 - j*0.043);
      obj.position.set(x,height*(0.31+j*0.165),z);
      obj.rotation.y = random()*Math.PI;
      obj.scale.set(width,height*(0.49-j*0.035),width);
      obj.updateMatrix();
      crowns.setMatrixAt(4*i+j,obj.matrix);
      crowns.setColorAt(4*i+j,tint.setHex(shade(green,0.75+j*0.17)));
    }
  });
  group.add(trunks,crowns);
}

export function addCountryside(group, palette) {
  const clock = { value: 0 };
  const water = creekSurface(palette.phase, clock);
  const crossing = toMesh(bridge(), 1/8, [0,0,0], palette.roof);
  crossing.position.z = creekAt(0);
  group.add(water, crossing);
  pineBelt(group, palette.land);
  return time => { clock.value = time; };
}

// One draw call for the whole yard. Each drop has a permanent starting
// position, so changing the camera or resuming a day never starts a new burst.
export function precipitation(compact = false) {
  const capacity = compact ? 480 : 960;
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), material, capacity);
  const random = mulberry(827);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < capacity; i++) {
    const x = (random()-0.5)*40;
    // Start on the garden side of each roof, allowing for lateral drift.
    const minZ = x > 12 ? -1.5 : x < -12 ? -5.5 : -11;
    const z = minZ + random()*(15-minZ);
    mesh.setMatrixAt(i,matrix.makeTranslation(x,random()*10,z));
  }
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,5,2),26);
  const clock = { value: 0 }, speed = { value: 0 }, wind = { value: 0 };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { weatherTime: clock, fallSpeed: speed, windSpeed: wind });
    shader.vertexShader = 'uniform float weatherTime, fallSpeed, windSpeed;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        vec3 origin = instanceMatrix[3].xyz;
        float seed = fract(origin.x*37.8 + origin.z*12.4);
        float y = mod(origin.y - weatherTime*fallSpeed*(0.8+seed*0.4),10.0);
        bool snow = fallSpeed < 2.0;
        vec3 size = snow ? vec3(0.042) : vec3(0.012,0.19,0.012);
        vec3 transformed = position * size * (0.74+seed*0.55);
        transformed.x += snow ? sin(weatherTime+origin.x+y)*windSpeed :
          (5.0-y-transformed.y)*windSpeed*0.12;
        transformed.y += y-origin.y;
      `);
  };
  mesh.visible = false;
  function update(time, fx) {
    mesh.visible = fx.type !== 'none';
    if (!mesh.visible) return;
    const snow = fx.type === 'snow';
    clock.value = time;
    speed.value = snow ? 0.85 : 11;
    wind.value = fx.wind;
    mesh.count = Math.floor(capacity * (fx.burst === 4 ? 1 : snow ? 0.7 : 0.64));
    material.color.setHex(fx.color);
    material.opacity = snow ? 0.9 : 0.48;
  }
  return { mesh, update };
}
