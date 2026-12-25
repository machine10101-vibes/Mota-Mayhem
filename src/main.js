import * as THREE from 'three';
import { tintSoil } from './garden.js';
import { renderScale } from './display.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import '@fontsource/press-start-2p';
import './style.css';
import './field.css';
import './workshop.css';
import './market.css';
import { makeMeter, drawMeter } from './batch-meter.js';
import { DRY_TIME, CURE_TIME, HANG_GRACE, VENT_START, VENT_END, PERFECT_END, batchClock, shedFocus, supplyQuote, jarDue } from './workshop.js';
import { chooseTarget, nextWaypoint, bearing, needsWater } from './waypoints.js';
import { createPlayer, LOOK_KEYS, LOOK_OPTIONS, normalizeLook } from './character.js';
import { BED_NAMES, BEDS, buildWorld, SLOT_OFFSETS } from './world.js';
import { buildCannabisSeed, PVS } from './plants.js';
import { harvestGeometry, plantGeometry, plantMaterial, plantMesh } from './living-plant.js';
import { VoxelModel, toMesh, voxelMaterial } from './voxel.js';
import { buildMotaToken, buildNutrientBottle, buildRootCube, HOUSE, LOFT, SEED_PACK, SUPPLIES, UNLOCK, WAREHOUSE_PRICE } from './estate.js';
import { Particles, Butterflies, Fireflies } from './fx.js';
import { nightIntensity } from './ambience.js';
import { STRAIN_IDS, STRAINS, seedTotal, starterSeeds, strainOf, strainPace, createHybridStrain, registerHybridStrain, hybridDefinitions, clearHybridStrains } from './strains.js';
import { loadSave, writeSave, adoptAddress, unbindAddress } from './save.js';
import { saleableJars, burpJar, orderQuote, saleQuote, jarPrice, tradeJars, gramsFor } from './economy.js';
import { soundEnabled, setSoundEnabled, playSfx } from './audio.js';
import { seasonForDay, weatherForDay, weatherForecast, seasonalMarketMultiplier } from './seasons.js';
import { precipitation } from './countryside.js';
import { weatherEffect } from './weather-fx.js';
import { clearKleverLogin, clearSession, inKleverHandoff, isMobile, launchKleverApp, markPrompt, promptIsCooling, shortAddress, showWalletHelp, signIn } from './wallet/klever.js';
import { accountLabel, accountProblem, clearAccountSession, createAccount, freshAccessToken, readAccountSession, rememberWallet, signInAccount } from './wallet/account.js';
import { clearCloudToken, flushCloud, schedulePush, syncGarden } from './wallet/cloud.js';
import { loadEnterpriseDashboard, saveEnterpriseApplication, saveEnterpriseBrand, saveEnterpriseStrain, saveEnterpriseCampaign, loadPublicCatalog, isAdultAttested, setAdultAttested, safeHttpsUrl, slugifyBrand } from './enterprise.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;

function readPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writePreference(key, value) {
  try { localStorage.setItem(key, String(value)); return true; } catch { return false; }
}

/* ---------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
$('stage').appendChild(renderer.domElement);

let pixelScale = Number(params.get('px')) || Number(readPreference('mm-pixel')) || 0;

const bufSize = new THREE.Vector2();
let rt = null;
const post = new THREE.ShaderMaterial({
  defines: { SHADING_DETAIL: coarse ? 0 : 1 },
  uniforms: {
    tColor: { value: null },
    tDepth: { value: null },
    res: { value: new THREE.Vector2(1, 1) },
    near: { value: 1 },
    far: { value: 280 },
    horizon: { value: new THREE.Color(0xb7e4c8) },
    zenith: { value: new THREE.Color(0x7eb8e4) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res; uniform float near; uniform float far;
    uniform vec3 horizon; uniform vec3 zenith;
    varying vec2 vUv;
    float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
    float L(vec2 o){ return lin(texture2D(tDepth, vUv + o / res).x); }
    // Compare opposing samples so the slope of a flat floor cancels out.
    // Fade out depth discontinuities to avoid projecting distant silhouettes.
    float crease(vec2 axis, float d) {
      vec2 delta = vec2(d - L(axis), d - L(-axis));
      float range = max(abs(delta.x), abs(delta.y));
      return smoothstep(0.018, 0.19, delta.x + delta.y) * (1.0 - smoothstep(0.28, 0.62, range));
    }
    void main(){
      vec4 c = texture2D(tColor, vUv);
      float d = L(vec2(0.0));
      float e = max(max(d - L(vec2(-1.0, 0.0)), d - L(vec2(1.0, 0.0))), max(d - L(vec2(0.0, 1.0)), d - L(vec2(0.0, -1.0))));
      float edge = smoothstep(0.03 * d + 0.45, 0.03 * d + 1.35, e);
      // Shape the midtones without subtracting a constant from dark colours.
      // Keep detail in the shaded side of a face and in moonlit foliage.
      vec3 col = c.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 1.045);
      col = max(col, vec3(0.0));
      col = col * (1.16 + 0.08 * col) / (1.0 + 0.24 * col);
      col *= 1.0 - edge * 0.22;
      #if SHADING_DETAIL
        float radius = clamp(0.055 * res.y / d, 1.0, 7.0);
        float occlusion = crease(vec2(radius, 0.0), d) + crease(vec2(0.0, radius), d);
        col *= 1.0 - 0.095 * occlusion;
      #endif
      vec3 skyCol = mix(horizon, zenith, clamp(vUv.y * 1.2, 0.0, 1.0));
      col = mix(col, skyCol, smoothstep(far * 0.84, far * 0.995, d));
      vec2 q = vUv - 0.5;
      col *= 1.0 - dot(q, q) * 0.26;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }
  `,
  depthTest: false,
  depthWrite: false,
});
const quad = new FullScreenQuad(post);

function viewSize() {
  const vv = window.visualViewport;
  return { w: Math.max(1, Math.floor(vv?.width || window.innerWidth)), h: Math.max(1, Math.floor(vv?.height || window.innerHeight)) };
}

function resize() {
  const vs = viewSize();
  const chunky = pixelScale > 1;
  const dpr = renderScale(vs.w, vs.h, window.devicePixelRatio, coarse, pixelScale);
  const ps = chunky ? pixelScale : 1;
  const w = Math.max(64, Math.floor(vs.w / ps));
  const h = Math.max(64, Math.floor(vs.h / ps));
  renderer.setDrawingBufferSize(w, h, dpr);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.imageRendering = chunky ? 'pixelated' : 'auto';
  renderer.getDrawingBufferSize(bufSize);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const filter = chunky ? THREE.NearestFilter : THREE.LinearFilter;
  const lightAA = coarse || dpr > 1.5 || bufSize.x * bufSize.y > 3_700_000;
  const samples = chunky ? 0 : Math.min(renderer.capabilities.maxSamples, lightAA ? 2 : 4);
  if (rt?.width === bufSize.x && rt.height === bufSize.y && rt.samples === samples && rt.texture.minFilter === filter) return;
  if (rt) rt.dispose();
  rt = new THREE.WebGLRenderTarget(bufSize.x, bufSize.y, {
    colorSpace: THREE.SRGBColorSpace,
    minFilter: filter,
    magFilter: filter,
    samples,
    depthTexture: new THREE.DepthTexture(bufSize.x, bufSize.y),
  });
  post.uniforms.res.value.copy(bufSize);
}

/* ------------------------------------------------------------------- scene */
const scene = new THREE.Scene();
const SKY = 0xb7e4c8;
scene.background = new THREE.Color(0x7eb8e4);
scene.fog = new THREE.Fog(SKY, 96, 190);
const camera = new THREE.PerspectiveCamera(33, 16 / 9, 1, 280);

const hemi = new THREE.HemisphereLight(0xe7f4ff, 0x7d9a52, 1.43);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0cf, 2.35);
sun.position.set(-18, 34, 14);
sun.target.position.set(6, 1, -4);
sun.castShadow = true;
sun.shadow.mapSize.set(coarse ? 1536 : 2048, coarse ? 1536 : 2048);
sun.shadow.radius = coarse ? 1.45 : 1.9;
const sc = sun.shadow.camera;
sc.left = -40;
sc.right = 40;
sc.top = 36;
sc.bottom = -36;
sc.near = 5;
sc.far = 110;
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.024;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xc9e2ff, 0.72);
fill.position.set(6, 9, 28);
scene.add(fill);

/* ------------------------------------------------------------------- state */
const state = {
  mode: 'loading',
  seeds: starterSeeds(),
  clones: [],
  genetics: [],
  hybrids: [],
  nutrients: 0,
  cubes: 0,
  mota: 0,
  jars: { AAAA: 0, AAA: 0, AA: 0, A: 0 },
  grams: 0,
  harvested: 0,
  reputation: 0,
  leagueWeek: 1,
  leagueScore: 0,
  leaguePaidWeek: 0,
  wet: [],
  buyerOrder: null,
  look: null,
  strainPick: 'bd',
  returnMode: 'title',
};

let world;
let player;
let particles;
let butterflies;
let fireflies;
const slotsData = [];
const plantMeshes = [];
const whData = [];
const whMeshes = [];
const marker = new THREE.Group();

const GROW = 6;
const DUR = [7, 11, 15, 15].map((n) => n * GROW);
const RIPE_TIME = 20 * GROW;
const THIRST = 110;
const ROOT_TIME = 12 * GROW;
const VEG_TIME = 16 * GROW;
const MOTHER_DUR = [8, 10].map((n) => n * GROW);
const STAGE_NAMES = ['SPROUT', 'SEEDLING', 'VEGETATIVE', 'FLOWERING', 'READY'];

function trichomeBand(ripe) {
  if (ripe < 0.34) return { id: 'clear', label: 'TRICHOMES CLEAR', pick: false };
  if (ripe < 0.72) return { id: 'cloudy', label: 'TRICHOMES CLOUDY', pick: true };
  if (ripe < 0.88) return { id: 'milky', label: 'CLOUDY + AMBER', pick: true };
  return { id: 'amber', label: 'TRICHOMES AMBER', pick: false };
}

function paintLights(W = world?.warehouse) {
  if (!W?.bulbMat) return;
  const flower = W.lights === 'flower';
  const hex = flower ? 0xffc56a : 0xb48cff;
  W.bulbMat.color.setHex(hex);
  for (const mat of W.barMats || []) mat.color.setHex(hex);
  if (W.vegScreen) W.vegScreen.visible = !flower;
  if (W.flowerScreen) W.flowerScreen.visible = flower;
  const wh = world?.scenery?.lamps?.wh;
  if (wh) wh.color.setHex(hex);
}

let saveDirty = false;
let saveWait = 0;
let saveClock = 0;
let canSave = false;
function markDirty() {
  saveDirty = true;
  canSave = true;
}

function seedChoice() {
  const id = STRAINS[state.strainPick] ? state.strainPick : 'bd';
  const spec = strainOf(id);
  if ((state.seeds[id] | 0) > 0) return { id, text: `PLANT ${spec.name}`, ok: true };
  if (seedTotal(state.seeds) > 0) return { id, text: `NO ${spec.short} SEEDS`, ok: false };
  return { id, text: 'NO SEEDS', ok: false };
}

function buildMarker() {
  const m = new VoxelModel();
  const r = 22;
  const L = 8;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x0 = sx < 0 ? -r : r - 1;
      const z0 = sz < 0 ? -r : r - 1;
      for (let i = 0; i < L; i++) {
        const col = i < 2 ? 0xfffcda : 0xffca56;
        m.set(x0-sx*i, 0, z0, col, 0);
        m.set(x0, 0, z0-sz*i, col, 0);
        m.set(x0-sx*i, 0, z0-sz, col, 0);
        m.set(x0-sx, 0, z0-sz*i, col, 0);
        m.set(x0-sx*i, 0, z0+sz, 0x653d19, 0);
        m.set(x0+sx, 0, z0-sz*i, 0x653d19, 0);
      }
    }
  const mesh = toMesh(m, PVS, [0, 0, 0], new THREE.MeshBasicMaterial({ vertexColors: true }), false);
  marker.add(mesh);
  marker.visible = false;
  scene.add(marker);
}

const tokens = [];
function spawnTokens() {
  const src = toMesh(buildMotaToken(), 0.052, [0, 0, 0], new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), false);
  const geo = src.geometry;
  const mat = src.material;
  const add = (x, y, z, parent, show, scale) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    mesh.name = 'mota-token';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    tokens.push({ mesh, y, phase: tokens.length * 0.7, show });
  };
  for (const mom of world.house.mothers) {
    if (!mom.locked) continue;
    add(mom.x, 2.85, mom.z, scene, () => !motherOpen(mom), 0.58);
  }
  const lockedTrays = world.house.trays.filter((t) => t.locked);
  if (lockedTrays.length) {
    const x = lockedTrays.reduce((n, t) => n + t.x, 0) / lockedTrays.length;
    add(x + 2.1, 2.32, lockedTrays[0].z, scene, () => !trayOpen(lockedTrays[0]), 0.51);
  }
  const westPots = world.house.veg.filter((v) => v.room === 'west');
  if (westPots.length) {
    const x = westPots.reduce((n, p) => n + p.x, 0) / westPots.length;
    const z = westPots.reduce((n, p) => n + p.z, 0) / westPots.length;
    add(x, westPots[0].y + 1.65, z, world.house.upper, () => !vegOpen(westPots[0]), 0.58);
  }
  const breedPots = world.house.veg.filter((v) => v.room === 'center');
  if (breedPots.length) add(0, breedPots[0].y + 1.65, -20.1, world.house.upper, () => !world.house.vegCenter, 0.58);
  BEDS.forEach((b, bed) => add(b.x, 1.73, b.z, scene, () => !!slotsData[bed * 4]?.locked, 0.84));
}

function updateTokens(time) {
  for (const tok of tokens) {
    const show = tok.show();
    tok.mesh.visible = show;
    if (!show) continue;
    tok.mesh.position.y = tok.y + Math.sin(time * 2.2 + tok.phase) * 0.12;
    tok.mesh.lookAt(camera.position.x, tok.mesh.position.y, camera.position.z);
    tok.mesh.rotateZ(Math.sin(time * 1.3 + tok.phase) * 0.16);
  }
}

/* ------------------------------------------------------------------- input */
const keys = new Set();
const pressed = new Set();
const stick = { x: 0, y: 0, run: false, cam: 0 };
let touchUI = coarse;
let ignoreCam = false;
const pointers = new Map();
let camDrag = null;
let pinch0 = 0;

function shouldTouch() {
  return matchMedia('(pointer: coarse)').matches || matchMedia('(max-width: 820px)').matches;
}

function setTouchUI(on) {
  touchUI = on;
  document.body.classList.toggle('touch-ui', on);
  if (on && state.mode === 'play') $('touch').classList.remove('hidden');
  else $('touch').classList.add('hidden');
  if (!on) { stick.x = 0; stick.y = 0; stick.run = false; stick.cam = 0; }
}

let walletSession = null;
let walletBusy = false;
let walletNote = '';
let cloudState = 'off';
let cloudSyncing = false;
let cloudPush = false;

function walletReady() {
  return !!walletSession?.address && !walletBusy && !cloudSyncing;
}

addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('weather-forecast')?.classList.contains('hidden')) {
    $('weather-forecast').classList.add('hidden');
    $('weather')?.setAttribute('aria-expanded', 'false');
    $('weather')?.focus({ preventScroll: true });
    e.preventDefault();
    return;
  }
  if (e.code === 'Escape' && tasksOpen) {
    setTasksOpen(false);
    $('tasks-toggle')?.focus({ preventScroll: true });
    e.preventDefault();
    return;
  }
  if ((e.code === 'Space' || e.code === 'Enter') && e.target?.closest?.('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) return;
  if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  if ((e.code === 'Space' || e.code === 'Enter') && (state.mode === 'play' || state.mode === 'shop' || state.mode === 'dress' || state.mode === 'settings')) enterFullscreen();
  if ((e.code === 'Space' || e.code === 'Enter') && state.mode === 'title') onTitleConfirm();
  if (e.code === 'KeyI' && !e.repeat && state.mode === 'play') {
    setInv($('inv').classList.contains('hidden'));
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  pressed.clear();
  stick.x = 0;
  stick.y = 0;
  stick.run = false;
  stick.cam = 0;
});
addEventListener('contextmenu', (e) => e.preventDefault());

const cam = { yaw: 0, yawT: 0, pitch: 0.85, dist: 30, distT: 28, target: new THREE.Vector3(0, 0.8, -3), t: 0 };
addEventListener(
  'wheel',
  (e) => {
    if (state.mode !== 'play' || uiTarget(e.target)) return;
    cam.distT = THREE.MathUtils.clamp(cam.distT + Math.sign(e.deltaY) * 2.2, 12, 72);
  },
  { passive: true }
);

function pinchDist() {
  const pts = [...pointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

function swallow(e) {
  if (e.cancelable) e.preventDefault();
  e.stopPropagation();
}

let lastTouchAt = 0;
addEventListener('touchstart', () => { lastTouchAt = performance.now(); }, { passive: true });
function isGhostMouse(e) {
  if (e.touches || e.changedTouches || e.pointerType === 'touch') return false;
  return performance.now() - lastTouchAt < 800;
}

function forChanged(e, fn) {
  if (e.changedTouches) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      fn({ id: 't' + t.identifier, x: t.clientX, y: t.clientY, touch: true });
    }
    return;
  }
  if (e.pointerType === 'touch') return;
  fn({ id: 'p' + (e.pointerId ?? 1), x: e.clientX, y: e.clientY, touch: false });
}

function uiTarget(el) {
  return !!el?.closest?.('#touch, #hud, #inv, #welcome, #weather-forecast, #dress, #shop, #enterprise, #settings, #strains, .title-actions, .wallet-box, button, .tbtn');
}

function onCamDown(e) {
  if (e.button && e.button !== 0) return;
  if (isGhostMouse(e)) return;
  if (uiTarget(e.target)) return;
  if (state.mode === 'title') {
    if (e.touches || e.pointerType === 'touch') setTouchUI(true);
    onTitleConfirm();
    ignoreCam = true;
    return;
  }
  if (ignoreCam || state.mode !== 'play') return;
  forChanged(e, (p) => {
    if (p.touch) setTouchUI(true);
    pointers.set(p.id, { x: p.x, y: p.y });
    if (pointers.size === 1) camDrag = { id: p.id, x: p.x, y: p.y, moved: false };
    if (pointers.size === 2) {
      camDrag = null;
      pinch0 = pinchDist();
    }
  });
}

function onCamMove(e) {
  forChanged(e, (p) => {
    const cur = pointers.get(p.id);
    if (!cur) return;
    cur.x = p.x;
    cur.y = p.y;
    if (pointers.size >= 2 && pinch0) {
      const d = pinchDist();
      cam.distT = THREE.MathUtils.clamp(cam.distT + (pinch0 - d) * 0.055, 12, 72);
      pinch0 = d;
      return;
    }
    if (!camDrag || camDrag.id !== p.id) return;
    const dx = p.x - camDrag.x;
    if (!camDrag.moved && Math.abs(dx) < 8) return;
    camDrag.moved = true;
    cam.yawT -= dx * 0.006;
    camDrag.x = p.x;
    camDrag.y = p.y;
  });
}

function onCamUp(e) {
  forChanged(e, (p) => {
    const drag = camDrag && camDrag.id === p.id ? camDrag : null;
    pointers.delete(p.id);
    if (!drag) return;
    camDrag = null;
    if (!drag.moved) tryPlotTap(p.x, p.y);
  });
  if (pointers.size < 2) pinch0 = 0;
  ignoreCam = false;
}

function bindStart() {
  const go = (e) => {
    if (state.mode !== 'title') return;
    if (uiTarget(e.target) || e.target.closest?.('#help')) return;
    if (e.touches || e.pointerType === 'touch') setTouchUI(true);
    onTitleConfirm();
    ignoreCam = true;
  };
  $('title').addEventListener('touchstart', go, { passive: true });
  $('title').addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || isGhostMouse(e)) return;
    go(e);
  });
}

function bindPress(el, { down, up, move }) {
  el.addEventListener(
    'touchstart',
    (e) => {
      swallow(e);
      forChanged(e, down);
    },
    { passive: false }
  );
  if (move) {
    addEventListener(
      'touchmove',
      (e) => {
        let hit = false;
        forChanged(e, (p) => {
          if (move(p, e)) hit = true;
        });
        if (hit && e.cancelable) e.preventDefault();
      },
      { passive: false }
    );
  }
  const touchUp = (e) => forChanged(e, up);
  addEventListener('touchend', touchUp);
  addEventListener('touchcancel', touchUp);
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || isGhostMouse(e)) return;
    swallow(e);
    forChanged(e, down);
  });
  if (move) {
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || isGhostMouse(e)) return;
      forChanged(e, (p) => move(p, e));
    });
  }
  const pUp = (e) => {
    if (e.pointerType === 'touch' || isGhostMouse(e)) return;
    forChanged(e, up);
  };
  addEventListener('pointerup', pUp);
  addEventListener('pointercancel', pUp);
}

$('title').addEventListener('touchstart', () => setTouchUI(true), { passive: true });
renderer.domElement.addEventListener('pointerdown', onCamDown);
renderer.domElement.addEventListener('touchstart', onCamDown, { passive: true });
addEventListener('pointermove', onCamMove);
addEventListener('touchmove', onCamMove, { passive: true });
addEventListener('pointerup', onCamUp);
addEventListener('pointercancel', onCamUp);
addEventListener('touchend', onCamUp);
addEventListener('touchcancel', onCamUp);

function bindHold(el, on, off) {
  let heldId = null;
  let keyboardHeld = false;
  el.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    e.preventDefault();
    if (keyboardHeld || e.repeat) return;
    keyboardHeld = true;
    el.classList.add('held');
    on();
  });
  const releaseKeyboard = () => {
    if (!keyboardHeld) return;
    keyboardHeld = false;
    el.classList.remove('held');
    off?.();
  };
  el.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') releaseKeyboard();
  });
  el.addEventListener('blur', releaseKeyboard);
  bindPress(el, {
    down: (p) => {
      if (heldId != null) return;
      heldId = p.id;
      el.classList.add('held');
      on();
    },
    up: (p) => {
      if (heldId !== p.id) return;
      heldId = null;
      el.classList.remove('held');
      off?.();
    },
  });
}

function bindStick() {
  const pad = $('stick');
  const knob = $('stick-knob');
  let active = null;
  const setFrom = (p) => {
    const r = pad.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = p.x - cx;
    let dy = p.y - cy;
    const max = Math.max(16, pad.clientWidth * 0.5 - 8);
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) {
      dx *= max / len;
      dy *= max / len;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stick.x = dx / max;
    stick.y = dy / max;
  };
  const clear = () => {
    active = null;
    stick.x = 0;
    stick.y = 0;
    knob.style.transform = 'translate(0,0)';
  };
  bindPress(pad, {
    down: (p) => {
      active = p.id;
      setFrom(p);
    },
    move: (p) => {
      if (p.id !== active) return false;
      setFrom(p);
      return true;
    },
    up: (p) => {
      if (p.id === active) clear();
    },
  });
}

function bindTap(el, fn) {
  el.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
  bindPress(el, {
    down: () => fn(),
    up: () => {},
  });
}

function bindTouch() {
  bindStart();
  bindStick();
  bindHold($('btn-run'), () => (stick.run = true), () => (stick.run = false));
  bindHold($('btn-cam-l'), () => (stick.cam = -1), () => (stick.cam = 0));
  bindHold($('btn-cam-r'), () => (stick.cam = 1), () => (stick.cam = 0));
  bindTap($('btn-act'), () => {
    if (state.mode === 'play') act();
  });
  bindTap($('btn-help'), () => toggleHelp());
  bindPrompt();
}

function bindPrompt() {
  const el = $('prompt');
  const go = (e) => {
    if (state.mode !== 'play' || el.style.display === 'none') return;
    swallow(e);
    act();
  };
  el.addEventListener('touchstart', go, { passive: false });
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || isGhostMouse(e)) return;
    go(e);
  });
  el.addEventListener('click', (e) => { if (e.detail === 0) go(e); });
  el.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) go(e);
  });
}

/* ------------------------------------------------------------------ player */
const P = { x: 0, z: -6.3, y: 0, facing: 0, speed: 0, cool: 0, dust: 0 };
const PR = 0.42;

function playLimits() {
  const H = world.house;
  const W = world.warehouse;
  const insideH = H.contains(P.x, P.z);
  const crossH = H.open && Math.abs(P.x) < 1.65 && P.z < -12.4 && P.z > -15.2;
  if (insideH || crossH) {
    const lim = { x0: -19.1, x1: 19.1, z0: HOUSE.walkZ, z1: 13.3 };
    if (P.z < -14.05) {
      lim.x0 = -HOUSE.walkX;
      lim.x1 = HOUSE.walkX;
    }
    return lim;
  }
  const insideG = world.greenhouse.owned && world.greenhouse.contains(P.x, P.z);
  if (insideG) return { x0: -18.65, x1: -13.35, z0: -11.55, z1: -6.25 };
  const insideW = W.contains(P.x, P.z);
  const inGap = Math.abs(P.z) < 1.35 && P.x > 20.8 && P.x < 24.6;
  if (insideW || (W.owned && W.open && inGap)) {
    const lim = { x0: 23.72, x1: 36.32, z0: -4.82, z1: 4.82 };
    if (W.open && Math.abs(P.z) < 1.35 && P.x < 24.4) {
      lim.x0 = 20.4;
      lim.z0 = -1.35;
      lim.z1 = 1.35;
    }
    return lim;
  }
  if (W.gateOpen && P.x > 16.2 && P.x < 23.3 && Math.abs(P.z) < 1.8) return { x0: -19.1, x1: 22.95, z0: -1.3, z1: 1.3 };
  return { x0: -19.1, x1: 19.1, z0: -13.4, z1: 13.3 };
}

function resolveCollisions() {
  const lim = playLimits();
  P.x = THREE.MathUtils.clamp(P.x, lim.x0, lim.x1);
  P.z = THREE.MathUtils.clamp(P.z, lim.z0, lim.z1);
  const blocks = world.colliders.slice();
  if (!world.shed.open) blocks.push(...world.shed.doorBlocks);
  if (!world.house.open) blocks.push(world.house.doorBlock);
  if (!world.warehouse.gateOpen) blocks.push(world.warehouse.gateBlock);
  if (world.warehouse.owned && !world.warehouse.open) blocks.push(world.warehouse.doorBlock);
  if (!world.greenhouse.owned) blocks.push(world.greenhouse.block);
  else blocks.push(...world.greenhouse.walls);
  const upstairs = P.y > 1.85;
  for (let it = 0; it < 3; it++)
    for (const r of blocks) {
      if (r.floor === 1 && !upstairs) continue;
      if (r.floor === 0 && upstairs) continue;
      const nx = THREE.MathUtils.clamp(P.x, r.x0, r.x1);
      const nz = THREE.MathUtils.clamp(P.z, r.z0, r.z1);
      let dx = P.x - nx;
      let dz = P.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= PR * PR) continue;
      if (d2 < 1e-6) {
        const l = P.x - r.x0;
        const rr = r.x1 - P.x;
        const t = P.z - r.z0;
        const b = r.z1 - P.z;
        const m = Math.min(l, rr, t, b);
        if (m === l) P.x = r.x0 - PR;
        else if (m === rr) P.x = r.x1 + PR;
        else if (m === t) P.z = r.z0 - PR;
        else P.z = r.z1 + PR;
        continue;
      }
      const d = Math.sqrt(d2);
      dx /= d;
      dz /= d;
      P.x = nx + dx * PR;
      P.z = nz + dz * PR;
    }
}

function updatePlayer(dt) {
  let ix = 0;
  let iz = 0;
  if (state.mode === 'play') {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
    if (Math.abs(stick.x) > 0.12 || Math.abs(stick.y) > 0.12) {
      ix += stick.x;
      iz += stick.y;
    }
  }
  const len = Math.hypot(ix, iz);
  let moving = false;
  if (len > 0 && P.cool <= 0.35) {
    ix /= len;
    iz /= len;
    const sy = Math.sin(cam.yaw);
    const cy = Math.cos(cam.yaw);
    const wx = ix * cy + iz * sy;
    const wz = -ix * sy + iz * cy;
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.run;
    const sp = run ? 8 : 5;
    P.x += wx * sp * dt;
    P.z += wz * sp * dt;
    const target = Math.atan2(wx, wz);
    let da = target - P.facing;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    P.facing += da * Math.min(1, dt * 16);
    moving = true;
    P.speed += ((run ? 1.5 : 1) - P.speed) * Math.min(1, dt * 10);
    P.dust -= dt;
    if (P.dust <= 0) {
      P.dust = run ? 0.07 : 0.11;
      const dirt = Math.abs(P.x) < 1.4 && P.z > -9;
      particles.emit({ x: P.x - wx * 0.2, y: P.y + 0.05, z: P.z - wz * 0.2, vx: -wx * 0.6 + (Math.random() - 0.5) * 0.6, vy: 0.9 + Math.random() * 0.6, vz: -wz * 0.6 + (Math.random() - 0.5) * 0.6, life: 0.45, size: 0.07, color: dirt ? 0xb8b2a2 : 0x78b64a, g: -7 });
    }
  } else {
    P.speed += (0 - P.speed) * Math.min(1, dt * 10);
  }
  resolveCollisions();
  const gy = world.groundHeight(P.x, P.z, P.y);
  const climbed = P.y > 2.2;
  P.y += (gy - P.y) * Math.min(1, dt * 18);
  if (world.house) {
    const up = P.y > 1.45 || world.house.onStair(P.x, P.z, P.y);
    world.house.upper.visible = up;
    if (up && !climbed && P.y > 2.2) cam.distT = Math.min(Math.max(cam.distT, 16), 22);
    if (!up && climbed) cam.distT = Math.max(cam.distT, 24);
  }
  P.cool = Math.max(0, P.cool - dt);
  player.root.position.set(P.x, P.y, P.z);
  player.root.rotation.y = P.facing;
  player.update(dt, moving ? P.speed : 0);
}

/* ------------------------------------------------------------------ plants */
function initSlots() {
  world.slots.forEach((s, i) => {
    const d = { state: 'empty', stage: 0, prog: 0, water: 0, waterVis: 0, stress: 0, age: 0, strain: 'bd', pop: 1, rot: ((i * 2654435761) % 628) / 100, fromClone: false, locked: (i / 4 | 0) !== 0 };
    slotsData.push(d);
    const mesh = plantMesh(0, d.strain);
    mesh.position.set(s.x, s.y + 0.1, s.z);
    mesh.rotation.y = d.rot;
    mesh.visible = false;
    scene.add(mesh);
    rigPlant(mesh);
    plantMeshes.push(mesh);
  });
}

function initWarehouse() {
  world.warehouse.slots.forEach((s, i) => {
    const d = { state: 'empty', stage: 0, prog: 0, water: 0, stress: 0, age: 0, strain: 'bd', pop: 1, fromClone: false };
    whData.push(d);
    const mesh = plantMesh(0, d.strain);
    mesh.position.set(s.x, s.y, s.z);
    mesh.visible = false;
    scene.add(mesh);
    rigPlant(mesh);
    whMeshes.push(mesh);
  });
}

function setStage(i, stage) {
  const d = slotsData[i];
  d.stage = stage;
  d.prog = 0;
  d.pop = 0;
  d.holdVeg = false;
  plantMeshes[i].geometry = plantGeometry(stage, d.strain, d);
  if (stage >= 4) {
    d.state = 'ripening';
    d.ripe = 0;
  }
}

function finishStage(d, mesh, indoor) {
  const next = d.stage + 1;
  if (indoor && next === 3 && world.warehouse.lights !== 'flower') {
    d.holdVeg = true;
    d.prog = 0;
    d.pop = 0;
    return;
  }
  d.stage = next;
  d.prog = 0;
  d.pop = 0;
  d.holdVeg = false;
  if (next >= 4) {
    d.state = 'ripening';
    d.ripe = 0;
  }
  mesh.geometry = plantGeometry(d.stage, d.strain, d);
}

function gradeOf(d) {
  const q = Math.max(0, 1 - (d.stress / Math.max(1, d.age)) * 1.6);
  if (q >= 0.94) return 'AAAA';
  if (q >= 0.8) return 'AAA';
  if (q >= 0.55) return 'AA';
  return 'A';
}

const GREENHOUSE_PRICE = 520;
const MOON_GARDEN_PRICE = 360;
const plantBits = {
  empty: new THREE.BufferGeometry(),
  ringGeo: new THREE.RingGeometry(0.18, 0.36, 6),
  ringMat: new THREE.MeshBasicMaterial({ color: 0xe7c27a, side: THREE.DoubleSide }),
  postGeo: new THREE.BoxGeometry(0.07, 0.58, 0.07),
  woodMat: new THREE.MeshBasicMaterial({ color: 0x8d5a32 }),
};

function rigPlant(mesh) {
  mesh.material = plantMaterial.clone();
  const frostMat = new THREE.PointsMaterial({ color: 0xf7fbee, size: 0.012, depthWrite: false });
  const frost = new THREE.Points(plantBits.empty, frostMat);
  frost.visible = false;
  mesh.add(frost);
  const ring = new THREE.Mesh(plantBits.ringGeo, plantBits.ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  const posts = [-0.5, 0.5].map((x) => {
    const post = new THREE.Mesh(plantBits.postGeo, plantBits.woodMat);
    post.visible = false;
    post.userData.ox = x;
    scene.add(post);
    return post;
  });
  mesh.userData.rig = { frost, frostMat, ring, posts };
}

function hideRig(mesh) {
  const rig = mesh.userData.rig;
  if (!rig) return;
  rig.frost.visible = false;
  rig.ring.visible = false;
  for (const post of rig.posts) post.visible = false;
}

function plantTint(d) {
  const dry = d.water <= 0;
  const thirst = d.water <= 0.7;
  const stressQ = d.stress / Math.max(1, d.age);
  if (dry) return 0xb08958;
  if (thirst) return 0xe7d3a2;
  if (d.state === 'ripening') {
    const band = trichomeBand(d.ripe || 0);
    if (band.id === 'clear') return 0xf4fff8;
    if (band.id === 'cloudy') return 0xf7f4ea;
    if (band.id === 'milky') return 0xffefc2;
    return 0xffc07a;
  }
  if (stressQ > 0.45) return 0xf0d48a;
  return 0xffffff;
}

function presentPlant(mesh, d, i, time, dt, anchor) {
  d.pop = Math.min(1, d.pop + dt * 2.4);
  const back = 1 + 1.70158;
  const e = 1 + back * Math.pow(d.pop - 1, 3) + 1.70158 * Math.pow(d.pop - 1, 2);
  // Only a newly planted sprout emerges from the soil. Older stages maintain
  // their stature through the transition and expand gradually between swaps.
  const emergence = d.stage === 0 ? 0.2 + 0.8 * e : 0.86 + 0.14 * e;
  const progress = d.holdVeg ? 1 : d.stage === 4 ? 0 : Math.min(1, d.prog);
  const sc = emergence * (1 + 0.09 * progress) * (strainOf(d.strain).stature || 1);
  mesh.geometry = plantGeometry(d.stage, d.strain, d);
  // Saved hybrids can be much taller than the base strains. Fit the canopy
  // under the greenhouse eaves without changing the profile or growth clock.
  const ceiling = anchor.where === 'gh' ? world.greenhouse.eaves - mesh.position.y - 0.05 : Infinity;
  mesh.scale.setScalar(Math.min(sc, ceiling / mesh.geometry.boundingBox.max.y));
  const sway = Math.sin(time * 1.4 + i * 1.7) * 0.022 * (0.4 + d.stage * 0.3);
  const dry = d.water <= 0;
  const thirst = d.water <= 0.7;
  mesh.rotation.z = sway;
  mesh.rotation.x = Math.cos(time * 1.1 + i) * 0.015 * (0.4 + d.stage * 0.3) + (dry ? 0.24 : thirst ? 0.09 : 0);
  mesh.material.color.setHex(plantTint(d));
  const rig = mesh.userData.rig;
  if (!rig) return;
  const ripe = d.state === 'ripening' && !!mesh.geometry.userData.frost;
  rig.frost.visible = ripe;
  if (ripe) {
    const band = trichomeBand(d.ripe || 0);
    const frostCol = band.id === 'clear' ? 0xe8fff4 : band.id === 'cloudy' ? 0xf7fbee : band.id === 'milky' ? 0xffe08a : 0xe07020;
    rig.frostMat.color.setHex(frostCol);
    rig.frost.geometry = mesh.geometry.userData.frost;
    rig.frostMat.size = 0.012 + Math.sin(time * 3 + i) * 0.001;
  }
  rig.ring.visible = !!d.lollipop;
  rig.ring.position.set(anchor.x, anchor.y + 0.08, anchor.z);
  const trained = !!d.trained;
  for (const post of rig.posts) {
    post.visible = trained;
    if (trained) post.position.set(anchor.x + post.userData.ox * 0.7, anchor.y + 0.29, anchor.z);
  }
}

function growTick(d, dt, speed, waterUse = 1) {
  if (d.stage >= 4) return false;
  d.water = Math.max(0, d.water - (dt / THIRST) * waterUse);
  const dry = d.water <= 0;
  d.age += dt;
  if (dry) d.stress += dt * (d.fromClone ? 0.7 : 1);
  d.prog += (dt * (dry ? 0.35 : 1) * speed) / (DUR[d.stage] * strainPace(d.strain, d.stage));
  return d.prog >= 1;
}

function updatePlants(dt, time) {
  const conditions = weatherForDay(Math.floor(dayClock) + 1);
  const outdoorWaterUse = conditions.waterUse;
  const outdoorGrowth = conditions.growth;
  slotsData.forEach((d, i) => {
    const mesh = plantMeshes[i];
    const s = world.slots[i];
    if (s.where === 'gh' && !world.greenhouse.owned) { mesh.visible = false; return; }
    if (d.state === 'empty') {
      mesh.visible = false;
      hideRig(mesh);
    } else {
      mesh.visible = true;
      if (d.state === 'ripening') {
        d.water = Math.max(0, d.water - (dt / THIRST) * (s.where === 'gh' ? (world.moonGarden.owned ? 0.68 : 0.74) : outdoorWaterUse));
        d.age += dt;
        if (d.water <= 0) d.stress += dt * (d.fromClone ? 0.7 : 1);
        d.ripe = Math.min(1.25, (d.ripe || 0) + (dt * (s.where === 'gh' ? (world.moonGarden.owned ? 1.15 : 1.05) : outdoorGrowth)) / (RIPE_TIME * strainPace(d.strain, 4)));
      } else if (d.state === 'growing' && growTick(d, dt, s.where === 'gh' ? (world.moonGarden.owned ? 1.15 : 1.05) : outdoorGrowth, s.where === 'gh' ? (world.moonGarden.owned ? 0.68 : 0.74) : outdoorWaterUse)) {
        finishStage(d, mesh, false);
        burst(s, d.state === 'ripening' ? 0xfff3a0 : 0xbfe88a);
      }
      presentPlant(mesh, d, i, time, dt, s);
    }
    d.waterVis = tintSoil(s.patchMat.color, d.state, d.water, d.waterVis, dt);
  });
  if (!world.warehouse.owned) return;
  whData.forEach((d, i) => {
    const mesh = whMeshes[i];
    const s = world.warehouse.slots[i];
    if (d.state === 'empty') {
      mesh.visible = false;
      hideRig(mesh);
    } else {
      mesh.visible = true;
      const flower = world.warehouse.lights === 'flower';
      if (d.holdVeg) {
        d.water = Math.max(0, d.water - dt / THIRST);
        d.age += dt;
        if (d.water <= 0) d.stress += dt * (d.fromClone ? 0.7 : 1);
        if (flower) {
          d.holdVeg = false;
          d.stage = 3;
          d.prog = 0;
          d.pop = 0;
          mesh.geometry = plantGeometry(3, d.strain, d);
          burst(s, 0xd7b4ff);
        }
      } else if (d.state === 'ripening') {
        if (flower) {
          d.water = Math.max(0, d.water - dt / THIRST);
          d.age += dt;
          if (d.water <= 0) d.stress += dt * (d.fromClone ? 0.7 : 1);
          d.ripe = Math.min(1.25, (d.ripe || 0) + dt / ((RIPE_TIME / 1.15) * strainPace(d.strain, 4)));
        }
      } else if (d.state === 'growing' && d.stage >= 3 && !flower) {
        d.water = Math.max(0, d.water - dt / THIRST);
        d.age += dt;
        if (d.water <= 0) d.stress += dt * (d.fromClone ? 0.7 : 1);
      } else if (d.state === 'growing' && growTick(d, dt, 1.35)) {
        finishStage(d, mesh, true);
        burst(s, d.state === 'ripening' ? 0xfff3a0 : 0xd7b4ff);
      }
      presentPlant(mesh, d, i + 40, time, dt, s);
    }
  });
}

function burst(s, col) {
  for (let k = 0; k < 14; k++) particles.emit({ x: s.x, y: s.y + 0.4, z: s.z, vx: (Math.random() - 0.5) * 2.4, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 2.4, life: 0.8, size: 0.07, color: col, g: -6 });
}

function nearestPlot() {
  const fx = P.x + Math.sin(P.facing) * 0.95;
  const fz = P.z + Math.cos(P.facing) * 0.95;
  let best = null;
  let bd = 1.9 * 1.9;
  const scan = (slots, data, where, offset = 0) => {
    if (where === 'wh' && (!world.warehouse.owned || (!world.warehouse.open && !world.warehouse.contains(P.x, P.z)))) return;
    if (where === 'gh' && (!world.greenhouse.owned || !world.greenhouse.contains(P.x, P.z))) return;
    slots.forEach((s, i) => {
      const d2 = (s.x - fx) ** 2 + (s.z - fz) ** 2;
      if (d2 < bd) {
        bd = d2;
        best = { where, i: i + offset, s, d: data[i], d2: (s.x - P.x) ** 2 + (s.z - P.z) ** 2 };
      }
    });
  };
  const yardSlots = world.slots.filter((s) => s.where !== 'gh');
  scan(yardSlots, slotsData.slice(0, yardSlots.length), 'yard');
  scan(world.greenhouse.slots, slotsData.slice(yardSlots.length), 'gh', yardSlots.length);
  scan(world.warehouse.slots, whData, 'wh');
  return best;
}

const delayed = [];
function later(t, fn) {
  delayed.push({ t, fn });
}

function toast(msg, cls = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function plotMesh(plot) {
  return plot.where === 'wh' ? whMeshes[plot.i] : plantMeshes[plot.i];
}

function beginGrow(plot, stage, fromClone, strain) {
  const { d, i, where } = plot;
  d.state = 'growing';
  d.fromClone = fromClone;
  d.strain = strainOf(strain).id;
  d.water = fromClone ? 0.9 : 0.6;
  d.stress = 0;
  d.age = 0;
  d.ripe = 0;
  d.holdVeg = false;
  d.topped = false;
  d.trained = false;
  d.lollipop = false;
  if (where === 'yard') setStage(i, stage);
  else {
    d.stage = stage;
    d.prog = 0;
    d.pop = 0;
    const mesh = plotMesh(plot);
    mesh.geometry = plantGeometry(stage, d.strain, d);
    mesh.visible = true;
  }
  markDirty();
}

function nextTrain(d) {
  if (d.stage === 2 && !d.topped) return 'top';
  if ((d.stage === 2 || d.stage === 3) && d.topped && !d.trained) return 'train';
  if (d.stage === 3 && !d.lollipop) return 'lolli';
  return '';
}

function canopyDone(d) {
  return !!(d.topped && d.trained && d.lollipop);
}

function liftGrade(g) {
  const i = GRADES.indexOf(g);
  return GRADES[Math.min(GRADES.length - 1, Math.max(0, i) + 1)] || g;
}

function actPlot(plot) {
  const { d, s } = plot;
  const mesh = plotMesh(plot);
  if (plot.where === 'yard' && d.locked) return tryUnlockBed(s.bed);
  if (plot.where === 'gh' && d.locked) return toast('UNLOCK THE GLASSHOUSE FIRST');
  if (Math.hypot(s.x - P.x, s.z - P.z) > 0.3) P.facing = Math.atan2(s.x - P.x, s.z - P.z);
  if (d.state === 'empty') {
    if (state.clones.length) {
      const clone = state.clones.shift();
      beginGrow(plot, 2, true, clone.strain);
      toast(`${strainOf(clone.strain).name} CLONE PLANTED`, 'good');
      playSfx('plant');
    } else {
      const pick = seedChoice();
      if (!pick.ok) return toast(seedTotal(state.seeds) ? pick.text : 'NO SEEDS OR CLONES');
      state.seeds[pick.id]--;
      beginGrow(plot, 0, false, pick.id);
      toast(`${strainOf(pick.id).name} PLANTED`, 'good');
      playSfx('plant');
    }
    P.cool = 0.6;
    player.playAction('plant');
    later(0.25, () => {
      for (let k = 0; k < 12; k++) particles.emit({ x: s.x, y: s.y + 0.15, z: s.z, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 2, life: 0.55, size: 0.08, color: 0x6e5034, g: -9 });
    });
    updateHud();
  } else if (needsWater(d)) {
    d.water = 1;
    P.cool = 0.75;
    splashSoil(s, 0.32);
    player.playAction('water', s);
    playSfx('water');
    toast(d.state === 'ripening' ? 'FLOWER WATERED — RIPENING CONTINUES' : 'PLANT WATERED', 'good');
    markDirty();
    return;
  } else if (d.state === 'growing') {
    if (d.holdVeg && !nextTrain(d)) return toast('FLIP THE WAREHOUSE TO 12/12');
    const step = nextTrain(d);
    if (step === 'top') {
      d.topped = true;
      d.pop = 0.3;
      P.cool = 0.45;
      player.playAction('harvest');
      toast('TOPPED — THE CANOPY BUSHES OUT', 'good');
      markDirty();
      return;
    }
    if (step === 'train') {
      d.trained = true;
      d.pop = 0.3;
      P.cool = 0.45;
      player.playAction('reach');
      toast('TRAINED — BRANCHES TIED OUT', 'good');
      markDirty();
      return;
    }
    if (step === 'lolli') {
      d.lollipop = true;
      d.pop = 0.3;
      P.cool = 0.45;
      player.playAction('harvest');
      toast('LOLLIPOPPED — LOW GROWTH CLEARED', 'good');
      markDirty();
      return;
    }
    if (d.stage >= 3 && state.nutrients > 0) {
      state.nutrients--;
      d.water = 1;
      d.stress = Math.max(0, d.stress - Math.max(1, d.age) * 0.15);
      P.cool = 0.45;
      player.playAction('water', s);
      toast('BLOOM FEED — FLOWER STRESS EASED', 'good');
      updateHud();
      markDirty();
      return;
    }
    return toast(canopyDone(d) ? 'CANOPY SET' : 'PLANT IS WELL WATERED');
  } else if (d.state === 'ready' || d.state === 'ripening') {
    let grade = gradeOf(d);
    const notes = [];
    if (canopyDone(d)) {
      const up = liftGrade(grade);
      if (up !== grade) grade = up;
      notes.push('CANOPY');
    }
    if (d.state === 'ripening') {
      const band = trichomeBand(d.ripe || 0);
      const next = band.pick ? grade : dropGrade(grade);
      notes.push(band.label);
      if (next !== grade) {
        grade = next;
        notes.push('GRADE DROPPED');
      }
    }
    const grams = gramsFor(grade);
    if (state.wet.length >= 12) return toast('HANDS ARE FULL — HANG IT IN THE SHED');
    const id = strainOf(d.strain).id;
    state.wet.push({ grade, grams, strain: id, trimmed: false });
    state.harvested++;
    addLeaguePoints(grade);
    const repByGrade = { A: 8, AA: 12, AAA: 18, AAAA: 26 };
    addReputation(repByGrade[grade] || 8, `${grade} HARVEST`);
    state.seeds[id] = (state.seeds[id] | 0) + 1;
    if (!state.genetics.includes(id)) {
      state.genetics.push(id);
      later(0.42, () => toast(`GENETICS READ: ${strainOf(id).name}`, 'good'));
    }
    markDirty();
    P.cool = 0.7;
    player.playAction('harvest');
    playSfx('harvest');
    d.state = 'empty';
    d.water = 0;
    d.ripe = 0;
    d.holdVeg = false;
    d.fromClone = false;
    d.topped = false;
    d.trained = false;
    d.lollipop = false;
    mesh.visible = false;
    later(0.3, () => {
      for (let k = 0; k < 34; k++) particles.emit({ x: s.x, y: s.y + 0.7, z: s.z, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 1, size: 0.08, color: k % 3 === 0 ? 0xf08a2e : 0xf4fbe6, g: -5 });
      const note = notes.length ? ` — ${notes.join(' — ')}` : '';
      toast(`${strainOf(id).short} ${grade} WET FLOWER${note} — TRIM IT IN THE SHED`, notes.includes('GRADE DROPPED') ? '' : 'good');
    });
    updateHud();
  }
}

function act(slotIndex = -1) {
  if (state.mode !== 'play' || P.cool > 0) return;
  let forced = null;
  if (slotIndex && typeof slotIndex === 'object') forced = slotIndex;
  else if (slotIndex >= 0) {
    const s = world.slots[slotIndex];
    forced = { where: 'yard', i: slotIndex, s, d: slotsData[slotIndex], d2: 0 };
  }
  if (!forced) {
    const st = stationFocus();
    const plot = nearestPlot();
    if (st && (!plot || st.d2 + 0.12 < plot.d2)) return actStation(st);
    forced = plot;
  }
  if (!forced) {
    if (world.house.contains(P.x, P.z)) return toast(P.y > 2.2 ? 'WALK TO A VEG POT, GENETICS LAB, OR COMPUTER' : 'WALK TO A MOTHER, HYDRO TUBE, OR VEG POT');
    if (world.warehouse.contains(P.x, P.z)) return toast('WALK TO A GROW POT');
    return toast('WALK TO A GARDEN BED');
  }
  actPlot(forced);
}

const GRADES = ['A', 'AA', 'AAA', 'AAAA'];
function dropGrade(g) {
  const i = GRADES.indexOf(g);
  return GRADES[Math.max(0, i - 1)] || g;
}

function applyGradeDrop(it) {
  const next = dropGrade(it.grade);
  if (!next || next === it.grade) return false;
  it.grade = next;
  it.grams = gramsFor(next);
  return true;
}

function syncCuredGrams() {
  state.grams = GRADES.reduce((n, g) => n + (state.jars[g] | 0) * gramsFor(g), 0);
}

function stationFocus() {
  if (!world?.shed) return null;
  let best = null;
  const consider = (x, z, kind, ref, reach = 1.55, y = 0.08, priority = 0) => {
    const d2 = (x - P.x) ** 2 + (z - P.z) ** 2;
    if (d2 > reach * reach) return;
    if (!best || priority > best.priority || (priority === best.priority && d2 < best.d2)) best = { kind, ref, x, z, d2, y, priority };
  };
  const shed = world.shed;
  consider(shed.door.x, shed.door.z, 'shed-door', null, 1.9);
  const focus = shedFocus(shed, P, state.wet.length > 0, trackedPoint);
  if (focus) consider(focus.x, focus.z, focus.kind, focus.ref, 2.4, 0.08, focus.rank);
  const house = world.house;
  consider(0, -13.15, 'house-door', null, 1.7);
  if (house.open || house.contains(P.x, P.z)) {
    if (P.y > 2.2) {
      consider(house.computer.x, house.computer.z, 'computer', house.computer, 1.45, LOFT.y + 0.08);
      consider(house.breeder.x, house.breeder.z, 'breeder', house.breeder, 1.55, LOFT.y + 0.08, 1);
      for (const veg of house.veg) if (veg.up) {
        if (veg.room === 'center') consider(veg.x, veg.z + 0.75, 'breed-pot', veg, 1.05, LOFT.y + 0.08);
        else consider(veg.x, veg.z + 0.75, 'veg', veg, 1.05, LOFT.y + 0.08);
      }
    } else {
      for (const mom of house.mothers) consider(mom.x, mom.z + 0.85, 'mother', mom, 1.25);
      for (const tray of house.trays) consider(tray.x, tray.z + 0.55, 'tray', tray, 1.05);
      for (const veg of house.veg) if (!veg.up) consider(veg.x, veg.z + 0.75, 'veg', veg, 1.05);
    }
  }
  consider(world.stand.x, world.stand.z, 'stand', null, 1.55);
  for (const tap of world.scenery?.spigots || []) consider(tap.x, tap.z, 'spigot', tap, 1.35);
  consider(world.greenhouse.door.x, world.greenhouse.door.z, 'greenhouse', null, 1.9, 0.08, 1);
  consider(world.moonGarden.station.x, world.moonGarden.station.z, 'moon-garden', null, 1.9, 0.08, 2);
  if (!world.warehouse.owned) consider(world.lot.x, world.lot.z, 'lot', null, 1.7);
  else {
    consider(23.05, 0, 'wh-door', null, 1.85, 0.08, 2);
    if (world.warehouse.open || world.warehouse.contains(P.x, P.z)) consider(world.warehouse.lightSwitch.x, world.warehouse.lightSwitch.z, 'wh-lights', null, 1.55, 1.15, 1);
  }
  return best;
}

function actStation(f) {
  P.facing = Math.atan2(f.x - P.x, f.z - P.z);
  const shed = world.shed;
  const house = world.house;
  if (f.kind === 'shed-door') {
    shed.open = !shed.open;
    P.cool = 0.3;
    toast(shed.open ? 'SHED DOOR OPEN' : 'SHED DOOR CLOSED');
    return true;
  }
  if (f.kind === 'house-door') {
    house.open = !house.open;
    P.cool = 0.3;
    toast(house.open ? 'HOUSE OPEN — MOTHERS, CLONES, VEG' : 'HOUSE DOOR CLOSED');
    return true;
  }
  if (f.kind === 'wh-door') {
    if (!world.warehouse.owned) return toast('BUY THE WAREHOUSE FIRST');
    world.warehouse.open = !world.warehouse.open;
    P.cool = 0.3;
    toast(world.warehouse.open ? 'WAREHOUSE OPEN' : 'WAREHOUSE CLOSED');
    return true;
  }
  if (f.kind === 'mother') return actMother(f.ref);
  if (f.kind === 'tray') return actTray(f.ref);
  if (f.kind === 'veg') return actVeg(f.ref);
  if (f.kind === 'breed-pot') return actBreedPot(f.ref);
  if (f.kind === 'breeder') return world.house.vegCenter ? openBreeding() : tryUnlock('vegCenter', UNLOCK.vegCenter, 'BREEDING LAB');

  if (f.kind === 'computer') return openShop();
  if (f.kind === 'stand') return actStand();
  if (f.kind === 'spigot') return actSpigot(f.ref);
  if (f.kind === 'lot') return actBuyWarehouse();
  if (f.kind === 'greenhouse') return actBuyGreenhouse();
  if (f.kind === 'moon-garden') return actBuyMoonGarden();
  if (f.kind === 'wh-lights') {
    const W = world.warehouse;
    W.lights = W.lights === 'flower' ? 'veg' : 'flower';
    paintLights(W);
    P.cool = 0.35;
    const waiting = whData.some((d) => d.holdVeg);
    toast(W.lights === 'flower' ? (waiting ? '12/12 — FLOWER STARTED' : '12/12 — FLOWERING LIGHTS') : '18/6 — VEG LIGHTS', 'good');
    markDirty();
    return true;
  }
  if (f.kind === 'hook') {
    const h = f.ref;
    if (!h.item) {
      if (!state.wet.length) {
        toast('HARVEST A PLANT FIRST');
        return true;
      }
      const bud = state.wet[0];
      if (!bud.trimmed) {
        bud.trimmed = true;
        P.cool = 0.35;
        player.playAction('harvest');
        toast('HAND TRIMMED — TRICHOMES KEPT', 'good');
        markDirty();
        return true;
      }
      state.wet.shift();
      h.item = { ...bud, t: 0, dry: 0, hold: 0, dropped: false };
      h.mesh.geometry = harvestGeometry(bud.strain);
      h.mesh.visible = true;
      h.mesh.scale.setScalar(1);
      P.cool = 0.4;
      player.playAction('reach');
      toast(`${bud.grade} HUNG TO DRY`);
      updateHud();
      markDirty();
      return true;
    }
    if (h.item.dry < 1) {
      toast(`DRYING ${Math.round(h.item.dry * 100)}% — NOT READY YET`);
      return true;
    }
    const slot = shed.cureJars.find((j) => !j.item);
    if (!slot) {
      toast('CURE JARS FULL — WAIT FOR A BATCH TO FINISH');
      return true;
    }
    slot.item = { grade: h.item.grade, grams: gramsFor(h.item.grade), strain: h.item.strain || 'bd', t: 0, cure: 0, burped: false, missed: false, needsBurp: false, sealed: false };
    slot.mesh.visible = true;
    player.playAction('reach');
    stationSpark(slot,0xffcb6a);
    h.item = null;
    h.mesh.visible = false;
    P.cool = 0.4;
    toast(`${slot.item.grade} JARRED — WATCH FOR BURP PROMPT`, 'good');
    updateHud();
    markDirty();
    return true;
  }
  const it = f.ref.item;
  if (jarDue(it)) {
    const result = burpJar(it);
    if (!result) return toast('WAIT FOR THE BURP WINDOW');
    player.playAction('reach');
    stationSpark(f.ref,result.perfect ? 0xffcf5f : 0xa9f6cc);
    if (result.upgraded) it.grams = gramsFor(it.grade);
    P.cool = 0.3;
    toast(result.perfect
      ? (result.upgraded ? `PERFECT BURP — GRADE BOOSTED TO ${it.grade}` : 'PERFECT BURP — TOP GRADE LOCKED')
      : 'BURPED — CURE STAYS ON TRACK', 'good');
    markDirty();
    return true;
  }
  if (it?.missed) return toast('BURP MISSED — LET IT FINISH');
  toast(it?.burped ? 'CURING' : 'WAIT TO BURP');
  return true;
}

let enterpriseSnapshot = null;

function enterpriseField(id) {
  return $(id)?.value?.trim() || '';
}

function enterpriseMessage(text, kind = '') {
  const el = $('enterprise-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.kind = kind;
}

function setEnterpriseField(id, value) {
  const el = $(id);
  if (el) el.value = value || '';
}

function renderEnterpriseSubmissions(root, rows, titleField) {
  root.replaceChildren();
  if (!rows.length) return;
  const heading = document.createElement('h3');
  heading.textContent = 'SUBMISSION STATUS';
  root.append(heading);
  for (const row of rows) {
    const item = document.createElement('p');
    item.className = 'enterprise-submission';
    const name = document.createElement('b');
    name.textContent = row[titleField] || 'Submission';
    const status = document.createElement('span');
    status.textContent = String(row.status || 'pending').toUpperCase();
    status.dataset.status = row.status || 'pending';
    item.append(name, status);
    root.append(item);
  }
}

async function refreshEnterprisePanel() {
  const applicationForm = $('enterprise-application-form');
  const dashboard = $('enterprise-dashboard');
  const signed = walletSession?.provider === 'email' && !!walletSession.address;
  enterpriseSnapshot = null;
  $('enterprise-adult-check').checked = isAdultAttested();
  $('btn-enterprise-adult').textContent = isAdultAttested() ? 'DISABLE' : 'ENABLE';
  if (!signed) {
    applicationForm.hidden = true;
    dashboard.hidden = true;
    enterpriseMessage('Sign in with an email account on the title screen to apply. Wallet-only accounts can add an email login first.');
    return;
  }
  enterpriseMessage('Loading your Enterprise account…');
  try {
    const snapshot = await loadEnterpriseDashboard(walletSession);
    enterpriseSnapshot = snapshot;
    const app = snapshot.application;
    if (!app || app.status === 'rejected') {
      applicationForm.hidden = false;
      dashboard.hidden = true;
      enterpriseMessage(app ? 'Your application was declined. Update the details and submit it again.' : 'Apply to join the Mota Mayhem genetics company network.');
      if (app) {
        setEnterpriseField('enterprise-company', app.company_name);
        setEnterpriseField('enterprise-legal', app.legal_name);
        setEnterpriseField('enterprise-contact', app.contact_name);
        setEnterpriseField('enterprise-email', app.business_email);
        setEnterpriseField('enterprise-website', app.website);
        setEnterpriseField('enterprise-jurisdiction', app.jurisdiction);
        setEnterpriseField('enterprise-license', app.license_reference);
        $('enterprise-age-attest').checked = !!app.age_attested;
        $('enterprise-rights-attest').checked = !!app.rights_attested;
        $('enterprise-compliance-attest').checked = !!app.compliance_attested;
      }
      return;
    }
    applicationForm.hidden = true;
    dashboard.hidden = false;
    $('enterprise-application-status').textContent = app.status === 'pending'
      ? 'APPLICATION PENDING — your company details are private while they are reviewed.'
      : 'ENTERPRISE ACCOUNT APPROVED — continue building your public brand presence.';
    if (app.status === 'pending') {
      $('enterprise-brand-form').hidden = true;
      $('enterprise-brand-status').textContent = 'Your public company profile unlocks after the application is approved.';
      $('enterprise-strain-form').hidden = true;
      $('enterprise-campaign-form').hidden = true;
      $('enterprise-strain-list').replaceChildren();
      $('enterprise-campaign-list').replaceChildren();
      return;
    }
    const brand = snapshot.brands[0] || null;
    const approvedBrand = snapshot.brands.find((item) => item.status === 'approved') || null;
    const brandForm = $('enterprise-brand-form');
    brandForm.hidden = !app || app.status !== 'approved' || (!!brand && brand.status === 'approved');
    if (brand && brand.status !== 'approved') {
      brandForm.hidden = false;
      setEnterpriseField('enterprise-brand-name', brand.display_name);
      setEnterpriseField('enterprise-brand-slug', brand.slug);
      setEnterpriseField('enterprise-brand-tagline', brand.tagline);
      setEnterpriseField('enterprise-brand-about', brand.about);
      setEnterpriseField('enterprise-brand-website', brand.website);
      setEnterpriseField('enterprise-brand-logo', brand.logo_url);
      setEnterpriseField('enterprise-brand-jurisdiction', brand.jurisdiction);
    }
    $('enterprise-brand-status').textContent = brand
      ? `BRAND PROFILE: ${String(brand.status).toUpperCase()}`
      : 'Create the public company profile that will appear in the real-world brand directory.';
    const canSubmitStrains = !!approvedBrand;
    $('enterprise-strain-form').hidden = !canSubmitStrains;
    $('enterprise-campaign-form').hidden = !canSubmitStrains || !snapshot.strains.some((item) => item.status === 'approved');
    const strainList = $('enterprise-strain-list');
    renderEnterpriseSubmissions(strainList, snapshot.strains, 'name');
    const campaignSelect = $('enterprise-campaign-strain');
    campaignSelect.replaceChildren();
    for (const strain of snapshot.strains.filter((item) => item.status === 'approved')) {
      const option = document.createElement('option');
      option.value = strain.id;
      option.textContent = strain.name;
      campaignSelect.append(option);
    }
    renderEnterpriseSubmissions($('enterprise-campaign-list'), snapshot.campaigns, 'headline');
    if (brand && brand.status === 'pending') $('enterprise-brand-status').textContent = 'BRAND PROFILE PENDING REVIEW — you can still update this submission; strain submissions unlock after approval.';
    if (brand && brand.status === 'rejected') $('enterprise-brand-status').textContent = 'BRAND PROFILE DECLINED — update it and submit again.';
  } catch (error) {
    applicationForm.hidden = true;
    dashboard.hidden = true;
    enterpriseMessage(error.message || 'Could not load your Enterprise account.');
  }
}

function openEnterprise() {
  if (state.mode !== 'shop' || market.open) return false;
  state.mode = 'enterprise';
  $('shop').classList.add('hidden');
  $('enterprise').classList.remove('hidden');
  $('touch').classList.add('hidden');
  prompt.style.display = 'none';
  void refreshEnterprisePanel();
  return true;
}

function closeEnterprise() {
  if (state.mode !== 'enterprise') return;
  $('enterprise').classList.add('hidden');
  state.mode = 'shop';
  $('shop').classList.remove('hidden');
  renderShop();
}

async function loadSponsoredCampaign() {
  const slot = $('enterprise-ad');
  if (!slot || !isAdultAttested()) {
    slot?.classList.add('hidden');
    return;
  }
  try {
    const catalog = await loadPublicCatalog();
    if (!catalog.campaigns.length) {
      slot.classList.add('hidden');
      return;
    }
    const day = Math.floor(Date.now() / 86400000);
    const campaign = catalog.campaigns[day % catalog.campaigns.length];
    const brand = campaign.brand;
    const strain = campaign.strain;
    $('enterprise-ad-brand').textContent = brand.display_name;
    $('enterprise-ad-headline').textContent = campaign.headline;
    $('enterprise-ad-message').textContent = campaign.message;
    $('enterprise-ad-strain').textContent = strain.name;
    const link = $('enterprise-ad-link');
    link.href = safeHttpsUrl(campaign.destination_url) || safeHttpsUrl(brand.website) || './brands.html';
    slot.classList.remove('hidden');
  } catch {
    slot.classList.add('hidden');
  }
}

function bindEnterprise() {
  $('btn-enterprise-open').addEventListener('click', (e) => {
    swallow(e);
    openEnterprise();
  });
  $('btn-enterprise-close').addEventListener('click', (e) => {
    swallow(e);
    closeEnterprise();
  });
  $('btn-enterprise-adult').addEventListener('click', (e) => {
    swallow(e);
    const enabled = $('enterprise-adult-check').checked;
    if (!setAdultAttested(enabled)) return enterpriseMessage('Browser storage is unavailable. Enable site storage before changing this preference.');
    $('btn-enterprise-adult').textContent = enabled ? 'DISABLE' : 'ENABLE';
    if (enabled) void loadSponsoredCampaign();
    else $('enterprise-ad').classList.add('hidden');
    enterpriseMessage(enabled ? '21+ self-attestation saved. Approved sponsored placements may now appear.' : 'Sponsored brand content disabled.');
  });
  $('enterprise-application-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!walletSession || !enterpriseSnapshot) return enterpriseMessage('Sign in again before submitting.');
    const website = safeHttpsUrl(enterpriseField('enterprise-website'));
    if (!website) return enterpriseMessage('Company website must be a valid HTTPS URL.');
    const data = {
      company_name: enterpriseField('enterprise-company'),
      legal_name: enterpriseField('enterprise-legal'),
      contact_name: enterpriseField('enterprise-contact'),
      business_email: enterpriseField('enterprise-email').toLowerCase(),
      website,
      jurisdiction: enterpriseField('enterprise-jurisdiction'),
      license_reference: enterpriseField('enterprise-license'),
      age_attested: $('enterprise-age-attest').checked,
      rights_attested: $('enterprise-rights-attest').checked,
      compliance_attested: $('enterprise-compliance-attest').checked,
    };
    if (!data.age_attested || !data.rights_attested || !data.compliance_attested) return enterpriseMessage('Confirm all three statements before submitting.');
    const button = e.submitter;
    if (button) button.disabled = true;
    enterpriseMessage('Submitting your application…');
    try {
      await saveEnterpriseApplication(walletSession, enterpriseSnapshot.application, data);
      await refreshEnterprisePanel();
      enterpriseMessage('APPLICATION SUBMITTED — status is pending manual review.');
    } catch (error) {
      enterpriseMessage(error.message || 'Application submission failed.');
    } finally { if (button) button.disabled = false; }
  });
  $('enterprise-brand-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const app = enterpriseSnapshot?.application;
    if (!app || app.status !== 'approved') return enterpriseMessage('Your Enterprise application must be approved first.');
    const website = safeHttpsUrl(enterpriseField('enterprise-brand-website'));
    const logo = safeHttpsUrl(enterpriseField('enterprise-brand-logo'), true);
    const slug = slugifyBrand(enterpriseField('enterprise-brand-slug') || enterpriseField('enterprise-brand-name'));
    if (!website || slug.length < 3 || !enterpriseField('enterprise-brand-about')) return enterpriseMessage('Enter a valid HTTPS website, a 3+ character profile slug, and company details.');
    const current = enterpriseSnapshot.brands[0] || null;
    const data = {
      slug, display_name: enterpriseField('enterprise-brand-name'),
      tagline: enterpriseField('enterprise-brand-tagline'),
      about: enterpriseField('enterprise-brand-about'),
      website, logo_url: logo,
      jurisdiction: enterpriseField('enterprise-brand-jurisdiction'),
    };
    const button = e.submitter;
    if (button) button.disabled = true;
    try {
      await saveEnterpriseBrand(walletSession, app, current, data);
      await refreshEnterprisePanel();
      enterpriseMessage('BRAND PROFILE SUBMITTED — pending review.');
    } catch (error) { enterpriseMessage(error.message || 'Brand profile submission failed.'); }
    finally { if (button) button.disabled = false; }
  });
  $('enterprise-strain-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const brand = enterpriseSnapshot?.brands.find((item) => item.status === 'approved');
    if (!brand) return enterpriseMessage('Your public brand profile must be approved first.');
    const image = safeHttpsUrl(enterpriseField('enterprise-strain-image'), true);
    const official = safeHttpsUrl(enterpriseField('enterprise-strain-url'), true);
    if (enterpriseField('enterprise-strain-image') && !image || enterpriseField('enterprise-strain-url') && !official) return enterpriseMessage('Optional strain links must be valid HTTPS URLs.');
    const data = {
      name: enterpriseField('enterprise-strain-name'),
      lineage: enterpriseField('enterprise-strain-lineage'),
      description: enterpriseField('enterprise-strain-description'),
      image_url: image, official_url: official,
    };
    const button = e.submitter;
    if (button) button.disabled = true;
    try {
      await saveEnterpriseStrain(walletSession, brand, data);
      e.target.reset();
      await refreshEnterprisePanel();
      enterpriseMessage('STRAIN SUBMITTED — it will appear in-game and in the public directory only after approval.');
    } catch (error) { enterpriseMessage(error.message || 'Strain submission failed.'); }
    finally { if (button) button.disabled = false; }
  });
  $('enterprise-campaign-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const brand = enterpriseSnapshot?.brands.find((item) => item.status === 'approved');
    const strain = enterpriseSnapshot?.strains.find((item) => item.id === $('enterprise-campaign-strain').value && item.status === 'approved');
    const destination = safeHttpsUrl(enterpriseField('enterprise-campaign-url'));
    if (!brand || !strain) return enterpriseMessage('Choose an approved company strain first.');
    if (!destination) return enterpriseMessage('Campaign destination must be an HTTPS company information page.');
    const data = {
      headline: enterpriseField('enterprise-campaign-headline'),
      message: enterpriseField('enterprise-campaign-message'),
      destination_url: destination,
    };
    const button = e.submitter;
    if (button) button.disabled = true;
    try {
      await saveEnterpriseCampaign(walletSession, brand, strain, data);
      e.target.reset();
      await refreshEnterprisePanel();
      enterpriseMessage('CAMPAIGN SUBMITTED — pending manual advertising and compliance review.');
    } catch (error) { enterpriseMessage(error.message || 'Campaign submission failed.'); }
    finally { if (button) button.disabled = false; }
  });
  $('enterprise-ad-close').addEventListener('click', () => $('enterprise-ad').classList.add('hidden'));
}


function motherOpen(mom) {
  return !mom.locked || world.house.mother2;
}
function trayOpen(tray) {
  return !tray.locked || world.house.tube2;
}
function vegOpen(pot) {
  if (!pot.up) return true;
  return pot.room === 'west' ? world.house.vegWest : world.house.vegCenter;
}
function tryUnlockBed(bed) {
  if (!slotsData.some((d, i) => (i / 4 | 0) === bed && d.locked)) return false;
  if (state.mota < UNLOCK.bed) {
    toast(`NEED ${UNLOCK.bed} MOTA — GROW BOX`);
    return true;
  }
  state.mota -= UNLOCK.bed;
  slotsData.forEach((d, i) => {
    if ((i / 4 | 0) === bed) d.locked = false;
  });
  P.cool = 0.4;
  toast('GROW BOX UNLOCKED', 'good');
  updateHud();
  markDirty();
  return true;
}

function tryUnlock(flag, cost, label) {
  if (world.house[flag]) return false;
  if (state.mota < cost) {
    toast(`NEED ${cost} MOTA — ${label}`);
    return true;
  }
  state.mota -= cost;
  world.house[flag] = true;
  P.cool = 0.4;
  toast(`${label} UNLOCKED`, 'good');
  updateHud();
  markDirty();
  return true;
}

function actMother(mom) {
  if (!motherOpen(mom)) return tryUnlock('mother2', UNLOCK.mother, '2ND MOTHER');
  if (!mom.state || mom.state === 'empty') {
    const pick = seedChoice();
    if (!pick.ok) return toast(pick.text);
    state.seeds[pick.id]--;
    mom.state = 'growing';
    mom.strain = pick.id;
    mom.stage = 0;
    mom.prog = 0;
    mom.water = 0.9;
    mom.cool = 0;
    mom.plant.visible = true;
    mom.plant.geometry = plantGeometry(0, pick.id);
    mom.plant.scale.setScalar(0.5);
    P.cool = 0.55;
    player.playAction('plant');
    toast(`${strainOf(pick.id).name} PLANTED AS A MOTHER`, 'good');
    updateHud();
    markDirty();
    return true;
  }
  if (mom.state === 'growing') {
    if (mom.water < 0.45) {
      mom.water = 1;
      P.cool = 0.55;
      player.playAction('water', mom.plant.position);
      toast('MOTHER WATERED');
      markDirty();
      return true;
    }
    if (state.nutrients > 0) return feedMother(mom);
    const pct = Math.round((((mom.stage || 0) + (mom.prog || 0)) / 2) * 100);
    return toast(`${strainOf(mom.strain).short} MOTHER ${pct}%`);
  }
  if (mom.water < 0.4) {
    mom.water = 1;
    P.cool = 0.55;
    player.playAction('water', mom.plant.position);
    toast('MOTHER WATERED');
    markDirty();
    return true;
  }
  if (mom.cool > 0) {
    if (state.nutrients > 0) return feedMother(mom);
    return toast('MOTHER IS RESTING');
  }
  const tray = world.house.trays.find((t) => t.state === 'empty' && trayOpen(t));
  if (!tray) return toast(world.house.tube2 ? 'HYDRO TUBES ARE FULL' : 'TUBES ARE FULL — UNLOCK THE BACK ROW');
  mom.cool = 8;
  mom.water = Math.max(0, mom.water - 0.22);
  tray.state = 'rooting';
  tray.t = 0;
  tray.strain = mom.strain || 'bd';
  tray.plant.geometry = plantGeometry(0, tray.strain);
  tray.plant.visible = true;
  tray.plant.scale.setScalar(0.48);
  P.cool = 0.45;
  player.playAction('harvest');
  toast(`${strainOf(tray.strain).short} CUTTING IS IN THE TUBE`);
  markDirty();
  return true;
}

function feedMother(mom) {
  if (state.nutrients <= 0) return toast('BUY NUTRIENTS UPSTAIRS');
  state.nutrients--;
  mom.water = 1;
  mom.cool = 0;
  if (mom.state === 'growing') mom.prog = Math.min(0.92, (mom.prog || 0) + 0.4);
  P.cool = 0.4;
  player.playAction('water', mom.plant.position);
  toast('MOTHER FED', 'good');
  updateHud();
  markDirty();
  return true;
}

function actTray(tray) {
  if (!trayOpen(tray)) return tryUnlock('tube2', UNLOCK.tube, 'BACK TUBE ROW');
  if (tray.state === 'empty') return toast('TAKE A CUTTING FROM A MOTHER');
  if (tray.state === 'rooting') {
    if (state.cubes > 0) {
      state.cubes--;
      tray.t += ROOT_TIME * 0.65;
      P.cool = 0.35;
      toast('ROOT CUBE IN THE TUBE', 'good');
      updateHud();
      markDirty();
      return true;
    }
    if (state.nutrients > 0) {
      state.nutrients--;
      tray.t += ROOT_TIME * 0.45;
      P.cool = 0.35;
      toast('TUBE FED', 'good');
      updateHud();
      markDirty();
      return true;
    }
    return toast('STILL ROOTING');
  }
  if (tray.state !== 'ready') return toast('STILL ROOTING');
  const pot = world.house.veg.find((v) => v.room !== 'center' && v.state === 'empty' && vegOpen(v));
  if (!pot) return toast(world.house.vegWest ? 'VEG POTS ARE FULL — THE CENTER ROOM IS NOW THE BREEDING LAB' : 'DOWNSTAIRS VEG IS FULL — UNLOCK WEST VEG UPSTAIRS');
  pot.state = 'veg';
  pot.t = 0;
  pot.strain = tray.strain || 'bd';
  pot.plant.geometry = plantGeometry(2, pot.strain);
  pot.plant.visible = true;
  tray.state = 'empty';
  tray.t = 0;
  tray.strain = null;
  tray.plant.visible = false;
  P.cool = 0.4;
  toast(`${strainOf(pot.strain).short} MOVED INTO A VEG ROOM`);
  markDirty();
  return true;
}

function actBreedPot(pot) {
  if (!vegOpen(pot)) {
    const short = state.mota < UNLOCK.vegCenter;
    return short ? toast(`NEED ${UNLOCK.vegCenter} MOTA — BREEDING LAB`) : tryUnlock('vegCenter', UNLOCK.vegCenter, 'BREEDING LAB');
  }
  if (pot.state === 'empty') {
    const pick = seedChoice();
    if (!pick.ok) return toast(pick.text);
    if (!strainOf(pick.id).hybrid) return toast('CROSS TWO GENETICS FIRST — THE LAB GROWS HYBRIDS');
    state.seeds[pick.id] = Math.max(0, (state.seeds[pick.id] | 0) - 1);
    pot.state = 'growing'; pot.t = 0; pot.strain = pick.id;
    pot.plant.geometry = plantGeometry(2, pick.id); pot.plant.visible = true; pot.plant.scale.setScalar(0.72);
    P.cool = 0.45; player.playAction('plant');
    toast(`${strainOf(pick.id).short} SEED CROP STARTED`, 'good');
    updateHud(); markDirty(); return true;
  }
  if (pot.state === 'growing') {
    if (state.nutrients > 0) {
      state.nutrients--; pot.t = Math.min(VEG_TIME, pot.t + VEG_TIME * 0.5);
      if (pot.t >= VEG_TIME) { pot.state = 'ready'; pot.plant.scale.setScalar(0.9 * (strainOf(pot.strain).stature || 1)); toast('SEED CROP READY — COLLECT THE SEEDS', 'good'); }
      else toast('SEED CROP FED', 'good');
      updateHud(); markDirty(); return true;
    }
    return toast(`${strainOf(pot.strain).short} SEED CROP ${Math.round(Math.min(1, pot.t / VEG_TIME) * 100)}%`);
  }
  const id = strainOf(pot.strain).id;
  state.seeds[id] = (state.seeds[id] | 0) + 4;
  if (!state.genetics.includes(id)) state.genetics.push(id);
  pot.state = 'empty'; pot.t = 0; pot.strain = null; pot.plant.visible = false;
  P.cool = 0.4; player.playAction('harvest');
  toast(`+4 ${strainOf(id).short} SEEDS — GENETICS BANKED`, 'good');
  addReputation(16, 'HYBRID SEED CROP');
  state.strainPick = id; updateHud(); markDirty(); return true;
}

function actVeg(pot) {
  if (pot.room === 'center') return actBreedPot(pot);
  if (!vegOpen(pot)) {
    const west = pot.room === 'west';
    return tryUnlock(west ? 'vegWest' : 'vegCenter', west ? UNLOCK.vegWest : UNLOCK.vegCenter, west ? 'WEST VEG ROOM' : 'CENTER VEG ROOM');
  }
  if (pot.state === 'empty') return toast('BRING A ROOTED CLONE');
  if (pot.state === 'veg' && state.nutrients > 0) {
    state.nutrients--;
    pot.t += VEG_TIME * 0.5;
    P.cool = 0.35;
    player.playAction('water', pot.plant.position);
    toast('VEG POT FED', 'good');
    updateHud();
    markDirty();
    return true;
  }
  if (pot.state !== 'ready') return toast('STILL VEGETATING');
  if (state.clones.length >= 8) return toast('HANDS ARE FULL OF CLONES');
  const strain = pot.strain || 'bd';
  state.clones.push({ strain });
  pot.state = 'empty';
  pot.strain = null;
  pot.plant.visible = false;
  P.cool = 0.35;
  toast(`${strainOf(strain).name} CLONE READY TO PLANT`, 'good');
  updateHud();
  markDirty();
  return true;
}

const market = $('market');
const selected = {};
let marketDay = 0;
let marketStock = '';

function marketInventory() {
  return GRADES.map(g => state.jars[g] || 0).join('/');
}

function clearSelection() {
  for (const grade of GRADES) selected[grade] = 0;
}

function actStand() {
  ensureBuyerOrder();
  P.cool = 0.35;
  setInv(false);
  setTasksOpen(false);
  state.mode = 'shop';
  $('touch').classList.add('hidden');
  prompt.style.display = 'none';
  clearSelection();
  marketDay = state.buyerOrder.day;
  renderMarket();
  market.showModal();
  return true;
}

function renderMarket(note = '') {
  const order = state.buyerOrder;
  const rate = seasonalMarketMultiplier(order.day);
  const calendar = seasonForDay(order.day);
  const quote = orderQuote(state.jars,order,rate);
  const sale = saleQuote(state.jars,order,rate,selected);
  marketStock = marketInventory();
  $('market-wallet').textContent = state.mota+' MOTA';
  $('market-day').textContent = 'Day '+order.day+' · '+calendar.event.name+' · '+Math.round(rate*100)+'%';
  $('trade-buyer').textContent = order.customer || buyerClient().name;
  $('order-progress').textContent = order.claimed ? 'Delivered · Next order at dawn' :
    quote.held+' / '+order.count+' grade '+order.grade+' reserved';
  $('order-fill').style.width = (order.claimed ? 100 : quote.held/order.count*100)+'%';
  $('order-value').textContent = order.claimed ? 'Earned '+quote.payout+' MOTA · +35 REP' :
    quote.base+' MOTA + '+order.bonus+' bonus · +35 REP';
  $('deliver').disabled = !quote.ready;
  $('deliver').textContent = order.claimed ? 'Order complete' : quote.ready ? 'Deliver · +'+quote.payout+' MOTA' :
    'Need '+(order.count-quote.held)+' more '+order.grade;
  const low = seedTotal(state.seeds) < 4;
  $('resupply').disabled = !low || state.mota < SEED_PACK.cost;
  $('resupply').querySelector('span').textContent = !low ? 'Available below 4 seeds' :
    state.mota < SEED_PACK.cost ? 'Need '+(SEED_PACK.cost-state.mota)+' more MOTA' : 'Buy '+SEED_PACK.n+' · '+SEED_PACK.cost+' MOTA';
  for (const grade of GRADES) {
    const row = $('grade-'+grade);
    const free = sale.free[grade];
    const count = selected[grade];
    row.querySelector('small').textContent = free+' available · '+(count ? jarPrice(grade,count,rate)+' total' : jarPrice(grade,1,rate)+' for 1');
    row.querySelector('output').textContent = count;
    row.querySelector('[data-step="-1"]').disabled = !count;
    row.querySelector('[data-step="1"]').disabled = count >= free;
  }
  const all = GRADES.every(g => selected[g] === sale.free[g]);
  $('trade-all').disabled = !sale.n && all;
  $('trade-all').textContent = all && sale.n ? 'Clear' : 'Select all';
  $('trade-count').textContent = sale.n+' jar'+(sale.n === 1 ? '' : 's')+' selected';
  $('trade-value').textContent = '+'+sale.mota+' MOTA';
  $('sell-jars').disabled = !sale.n;
  $('trade-note').textContent = note || (quote.held ? 'Reserved jars stay in your bag until you deliver.' : 'Select a quantity to see the exact sale price.');
}

function refreshMarket() {
  if (!market.open) return false;
  if (marketDay !== state.buyerOrder.day) {
    marketDay = state.buyerOrder.day;
    clearSelection();
    renderMarket('New day · Check the new order and prices before selling.');
    return true;
  }
  if (marketStock !== marketInventory()) renderMarket('A new jar finished curing. Stock updated.');
  return false;
}

function marketAction(action) {
  if (state.mode !== 'shop' || !market.open || refreshMarket()) return;
  if (action === 'seeds') {
    if (seedTotal(state.seeds) >= 4 || state.mota < SEED_PACK.cost) return;
    const pack = STRAIN_IDS.slice().sort((a,b) => (state.seeds[a] || 0) - (state.seeds[b] || 0)).slice(0, SEED_PACK.n);
    state.mota -= SEED_PACK.cost;
    for (const id of pack) state.seeds[id] = (state.seeds[id] || 0) + 1;
    renderMarket('Seeds added · '+pack.map(id => strainOf(id).short).join(' / '));
  } else {
    const result = tradeJars(state,marketDay,seasonalMarketMultiplier(marketDay),action);
    if (!result) return;
    syncCuredGrams();
    const balance = state.mota;
    if (result.reputation) addReputation(result.reputation,'BUYER ORDER');
    else clearSelection();
    const bonus = state.mota-balance;
    const message = result.reputation ? 'Order delivered · +35 REP' : 'Sold '+result.n+' jar'+(result.n === 1 ? '' : 's');
    renderMarket(message+' · +'+result.mota+' MOTA'+(bonus ? ' · Rank bonus +'+bonus : ''));
  }
  updateHud();
  markDirty();
}

function bindMarket() {
  for (const grade of GRADES) {
    const row = document.createElement('div');
    row.id = 'grade-'+grade;
    row.className = 'grade-row';
    row.innerHTML = `<i class="trade-jar" aria-hidden="true"></i>
      <div><strong>${grade}</strong><small></small></div>
      <button type="button" data-step="-1" aria-label="Remove one ${grade} jar">−</button>
      <output aria-label="${grade} jars selected">0</output>
      <button type="button" data-step="1" aria-label="Add one ${grade} jar">+</button>`;
    row.addEventListener('click',e => {
      const step = Number(e.target.dataset.step);
      if (!step || refreshMarket()) return;
      const free = saleableJars(state.jars,state.buyerOrder)[grade];
      selected[grade] = Math.max(0,Math.min(free,selected[grade]+step));
      renderMarket();
    });
    $('trade-rows').append(row);
  }
  $('trade-all').addEventListener('click',() => {
    if (refreshMarket()) return;
    const free = saleableJars(state.jars,state.buyerOrder);
    if (GRADES.every(g => selected[g] === free[g])) clearSelection();
    else Object.assign(selected,free);
    renderMarket();
  });
  $('deliver').addEventListener('click',() => marketAction('order'));
  $('sell-jars').addEventListener('click',() => marketAction(selected));
  $('resupply').addEventListener('click',() => marketAction('seeds'));
  $('market-close').addEventListener('click',closeShop);
  market.addEventListener('cancel',e => { e.preventDefault(); closeShop(); });
}


// Stagger the bursts so each plant reached by a tap is visible from above.
function splashSoil(slot, delay) {
  later(delay, () => {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const speed = i % 2 ? 0.72 : 1.15;
      particles.emit({
        x: slot.x + Math.cos(angle) * 0.32, y: slot.y + 0.12, z: slot.z + Math.sin(angle) * 0.32,
        vx: speed * Math.cos(angle), vy: 2.2 + (i % 3) * 0.5, vz: speed * Math.sin(angle),
        life: 0.56, size: i % 2 ? 0.09 : 0.13, color: i % 2 ? 0x4ecaff : 0xdbffff,
        color2: 0x308bcc, g: -10,
      });
    }
  });
}

function actSpigot(tap) {
  const bed = tap.bed;
  if (slotsData[bed * 4]?.locked) return tryUnlockBed(bed);
  let growing = 0;
  let n = 0;
  for (let k = 0; k < 4; k++) {
    const d = slotsData[bed * 4 + k];
    if (d.state !== 'growing' && d.state !== 'ready' && d.state !== 'ripening') continue;
    if (d.state === 'growing' || d.state === 'ripening') growing++;
    if (needsWater(d)) {
      d.water = 1;
      splashSoil(world.slots[bed * 4 + k], 0.18 + n * 0.1);
      n++;
    }
  }
  P.cool = 0.45;
  if (!n) return toast(growing ? 'BED IS WATERED' : 'NOTHING TO WATER');
  player.playAction('tap');
  playSfx('water');
  const dx = Math.sign(BEDS[bed].x - tap.x) || 1;
  for (let k = 0; k < 18; k++) {
    later(k * 0.028, () =>
      particles.emit({
        x: tap.outlet.x,
        y: tap.outlet.y,
        z: tap.outlet.z,
        vx: dx * (1.1 + Math.random() * 0.8),
        vy: 1.3 + Math.random() * 0.7,
        vz: (Math.random() - 0.5) * 0.9,
        life: 0.55,
        size: 0.07,
        color: 0x7ec8f2,
        color2: 0x3f86c8,
        g: -9,
      }),
    );
  }
  toast(n > 1 ? `WATERED ${n}` : 'PLANT WATERED', 'good');
  markDirty();
  updateHud();
  return true;
}

function actBuyGreenhouse() {
  const gh = world.greenhouse;
  if (gh.owned) return toast('GLASSHOUSE OPEN · FOUR EXTRA GROW POTS');
  if (state.mota < GREENHOUSE_PRICE) return toast(`NEED ${GREENHOUSE_PRICE} MOTA — GLASSHOUSE`);
  state.mota -= GREENHOUSE_PRICE; gh.owned = true; gh.forSale.visible = false;
  const offset = world.slots.length - gh.slots.length;
  for (let i = 0; i < gh.slots.length; i++) slotsData[offset + i].locked = false;
  P.cool = 0.4; toast('GLASSHOUSE UNLOCKED — FOUR NEW GROW POTS', 'good'); updateHud(); markDirty(); return true;
}

function actBuyMoonGarden() {
  const garden = world.moonGarden;
  if (garden.owned) return toast(world.greenhouse.owned ? 'MOON GARDEN BONUS ACTIVE' : 'MOON GARDEN BONUS READY WHEN GLASSHOUSE IS UNLOCKED');
  if (state.mota < MOON_GARDEN_PRICE) return toast(`NEED ${MOON_GARDEN_PRICE} MOTA — MOON GARDEN`);
  state.mota -= MOON_GARDEN_PRICE;
  garden.owned = true;
  garden.forSale.visible = false;
  P.cool = 0.4;
  toast(world.greenhouse.owned ? 'MOON GARDEN UNLOCKED — GLASSHOUSE +10% GROWTH' : 'MOON GARDEN UNLOCKED — GLASSHOUSE BONUS READY', 'good');
  updateHud();
  markDirty();
  return true;
}

function actBuyWarehouse() {
  if (world.warehouse.owned) return true;
  if (state.mota < WAREHOUSE_PRICE) return toast(`NEED ${WAREHOUSE_PRICE} MOTA`);
  state.mota -= WAREHOUSE_PRICE;
  world.warehouse.owned = true;
  world.warehouse.gateOpen = true;
  world.lot.mesh.visible = false;
  world.warehouse.forSale.visible = false;
  P.cool = 0.4;
  toast('WAREHOUSE IS YOURS — EAST GATE IS OPEN', 'good');
  updateHud();
  markDirty();
  return true;
}

function stationSpark(jar,color) {
  for (let i=0;i<14;i++) {
    const a = Math.PI*i/7;
    particles.emit({x:jar.x, y:1.45, z:jar.z, vx:Math.sin(a)*0.6, vz:Math.cos(a)*0.6,
      vy:0.9+(i%4)*0.4, g:-2, life:0.5, size:0.06, color, color2:0xffffdb});
  }
}

function processingMeter(station, progress, status, visible) {
  if (!visible) {
    if (station.meter) station.meter.group.visible = false;
    return;
  }
  const meter = station.meter ??= makeMeter(station.mesh.parent);
  const face = meter.group;
  face.visible = true;
  face.position.copy(station.mesh.position);
  face.position.y += station.mesh.geometry.boundingBox.max.y * station.mesh.scale.y + (station.nug ? 0.46 : 0.26);
  const active = station === currentBatch;
  const size = station.nug ? 0.39 : 0.31;
  face.scale.setScalar(size * (active ? 1.36 : 1) * (status === 2 ? 1 + 0.06*Math.sin(cam.t*5) : 1));
  drawMeter(meter,progress,status,active);
}

// Keep a compact shed summary in view without covering the walking lane.
let currentBatch = null;
function updateBench(shed, inside) {
  const panel = $('bench-status');
  panel.hidden = !inside || state.mode !== 'play';
  if (panel.hidden) return;
  const hooks = shed.hooks.filter(h => h.item);
  const jars = shed.cureJars.filter(j => j.item);
  const ready = hooks.filter(h => h.item.dry >= 1).length;
  const due = jars.filter(j => jarDue(j.item)).length;
  const update = (id,count,verb,actions,passive) => {
    const btn = $(id);
    const text = actions ? verb+' '+actions : passive;
    const number = (verb === 'JAR' ? 'Rack ' : 'Shelf ')+count+'/12';
    if (btn.firstElementChild.textContent !== number) btn.firstElementChild.textContent = number;
    if (btn.lastElementChild.textContent !== text) btn.lastElementChild.textContent = text;
    if (btn.disabled !== !actions) btn.disabled = !actions;
    const pressed = String(trackedVerb === verb);
    if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed',pressed);
  };
  update('rack-pin',hooks.length,'JAR',jars.length<12 ? ready : 0,ready ? 'JARS FULL' : 'DRYING');
  update('shelf-pin',jars.length,'BURP',due,'CURING');
}
function showBatch(st) {
  const it = st?.ref?.item;
  currentBatch = it && (st.kind === 'hook' || st.kind === 'jar') ? st.ref : null;
  const panel = $('batch-info');
  panel.hidden = !currentBatch;
  if (!currentBatch) return;
  const hook = st.kind === 'hook';
  const clock = batchClock(it,hook);
  const label = strainOf(it.strain).name+' · '+it.grade;
  const info = clock.label + (clock.seconds == null ? '' : ' '+clock.seconds+'s');
  if (panel.firstElementChild.textContent !== label) panel.firstElementChild.textContent = label;
  if (panel.lastElementChild.textContent !== info) panel.lastElementChild.textContent = info;
  if (panel.dataset.tone !== clock.tone) panel.dataset.tone = clock.tone;
}

function updateShed(dt) {
  const shed = world?.shed;
  if (!shed) return;
  const swing = shed.open ? 1.35 : 0;
  const k = 1 - Math.exp(-dt * 14);
  shed.doorL.rotation.y += (swing - shed.doorL.rotation.y) * k;
  shed.doorR.rotation.y += (-swing - shed.doorR.rotation.y) * k;
  const nearDoor = (shed.door.x - P.x) ** 2 + (shed.door.z - P.z) ** 2 < 2.8 * 2.8;
  const insideShed = shed.contains(P.x, P.z);
  currentBatch = insideShed ? shedFocus(shed,P,state.wet.length>0,trackedPoint)?.ref : null;
  shed.roof.visible = !(insideShed || (shed.open && nearDoor));
  shed.glow.visible = !shed.roof.visible;
  shed.front.visible = shed.doorL.visible = shed.doorR.visible = !insideShed;
  for (const h of shed.hooks) {
    const it = h.item;
    if (!it) { processingMeter(h, 0, 0, false); continue; }
    if (it.dry < 1) {
      const wasDry = it.dry;
      it.t += dt;
      it.dry = Math.min(1, it.t / DRY_TIME);
      if (wasDry < 1 && it.dry >= 1) { toast('DRYING COMPLETE — READY TO JAR', 'good'); markDirty(); }
    } else {
      it.hold += dt;
      if (it.hold > HANG_GRACE && !it.dropped) {
        it.dropped = true;
        if (applyGradeDrop(it)) toast('OVERDRIED — GRADE DROPPED');
        markDirty();
      }
    }
    const sway = Math.sin(cam.t * 1.6 + h.x) * 0.04;
    h.mesh.rotation.z = sway;
    h.mesh.material.color.setHex(it.dropped ? 0xcb885e : it.dry >= 1 ? 0xffdd98 : 0xffffff);
    h.mesh.material.emissive.setHex(h === currentBatch ? 0x39260d : 0x000000);
    h.mesh.scale.setScalar(0.9 + 0.18 * (1 - it.dry));
    processingMeter(h, it.dry, it.dropped ? 3 : it.dry >= 1 ? 1 : 0, !shed.roof.visible);
  }
  for (const j of shed.cureJars) {
    const it = j.item;
    if (!it || it.sealed) { processingMeter(j, 0, 0, false); continue; }
    it.t += dt;
    it.cure = Math.min(1, it.t / CURE_TIME);
    if (it.cure >= VENT_START && it.cure < VENT_END && !it.burped && !it.missed) it.needsBurp = true;
    if (it.cure >= VENT_END && it.needsBurp && !it.burped) {
      it.missed = true;
      it.needsBurp = false;
      if (applyGradeDrop(it)) toast('MISSED THE BURP — GRADE DROPPED');
      markDirty();
    }
    const urgent = it.needsBurp && !it.burped && !it.missed;
    j.mesh.material.emissive.setHex(urgent ? 0xb24c05 : it.burped ? 0x0a442a : 0x0b0e26);
    j.mesh.material.emissiveIntensity = urgent ? 0.56 + 0.22*Math.sin(cam.t*6) : 0.35;
    j.mesh.scale.setScalar(1.4);
    processingMeter(j, it.cure, it.missed ? 3 : urgent ? 2 : it.burped ? 1 : 4, !shed.roof.visible);
    if (it.cure >= 1) {
      processingMeter(j, 0, 0, false);
      it.sealed = true;
      const grade = it.grade;
      state.jars[grade] = (state.jars[grade] | 0) + 1;
      syncCuredGrams();
      toast(`+${gramsFor(grade)}G ${grade} CURED — READY TO SELL`, 'good');
      j.mesh.visible = false;
      j.item = null;
      updateHud();
      markDirty();
    }
  }
  updateBench(shed,insideShed);
  const house = world.house;
  const W = world.warehouse;
  const swingK = 1 - Math.exp(-dt * 10);
  house.door.rotation.y += ((house.open ? -1.15 : 0) - house.door.rotation.y) * swingK;
  const nearHouse = house.open && Math.abs(P.x) < 4 && P.z < -11.4 && P.z > -15.4;
  const showHouseShell = !(house.open && (house.contains(P.x, P.z) || nearHouse));
  house.roof.visible = showHouseShell;
  house.facade.visible = showHouseShell;
  for (const mom of house.mothers) {
    if (mom.state === 'growing') {
      mom.water = Math.max(0, mom.water - dt / THIRST);
      const rate = mom.water <= 0 ? 0.35 : 1;
      mom.prog += (dt * rate) / (MOTHER_DUR[Math.min(mom.stage, 1)] * strainPace(mom.strain, 2));
      if (mom.prog >= 1) {
        mom.prog = 0;
        mom.stage += 1;
        if (mom.stage >= 2) {
          mom.state = 'mother';
          mom.stage = 2;
          mom.water = Math.max(mom.water, 0.8);
          toast(`${strainOf(mom.strain).short} MOTHER IS READY`, 'good');
          markDirty();
        }
        mom.plant.geometry = plantGeometry(mom.stage, mom.strain);
      }
      mom.plant.scale.setScalar((mom.state === 'mother' ? 1.2 : 0.5 + mom.stage * 0.28 + mom.prog * 0.1) * (strainOf(mom.strain).stature || 1));
    } else if (mom.state === 'mother') {
      mom.water = Math.max(0, mom.water - dt / (THIRST * 1.25));
      mom.cool = Math.max(0, mom.cool - dt);
    }
    if (mom.plant.visible) mom.plant.rotation.z = Math.sin(cam.t * 1.3 + mom.x) * 0.03;
  }
  for (const tray of house.trays) {
    if (tray.state !== 'rooting') continue;
    tray.t += dt;
    if (tray.t >= ROOT_TIME) {
      tray.state = 'ready';
      tray.plant.geometry = plantGeometry(1, tray.strain || 'bd');
      toast(`${strainOf(tray.strain).short} CLONE ROOTED — MOVE IT TO VEG`, 'good');
      markDirty();
    }
  }
  for (const pot of house.veg) {
    if (pot.room === 'center') {
      if (pot.state !== 'growing') continue;
      pot.t += dt / strainPace(pot.strain, 2);
      pot.plant.scale.setScalar((0.72 + 0.18 * Math.min(1, pot.t / VEG_TIME)) * (strainOf(pot.strain).stature || 1));
      if (pot.t >= VEG_TIME) {
        pot.state = 'ready';
        pot.plant.scale.setScalar(0.9 * (strainOf(pot.strain).stature || 1));
        toast(`${strainOf(pot.strain).short} SEED CROP READY — COLLECT SEEDS`, 'good');
        markDirty();
      }
      continue;
    }
    if (pot.state !== 'veg') continue;
    pot.t += dt / strainPace(pot.strain, 2);
    pot.plant.scale.setScalar((0.72 + 0.18 * Math.min(1, pot.t / VEG_TIME)) * (strainOf(pot.strain).stature || 1));
    if (pot.t >= VEG_TIME) {
      pot.state = 'ready';
      toast(`${strainOf(pot.strain).short} VEG DONE — POT IT UP`, 'good');
      markDirty();
    }
  }
  W.gate.rotation.y += ((W.gateOpen ? 1.15 : 0) - W.gate.rotation.y) * swingK;
  W.door.rotation.y += ((W.open ? 1.25 : 0) - W.door.rotation.y) * swingK;
  const nearWh = W.owned && W.open && Math.abs(P.z) < 2.1 && P.x > 20.4 && P.x < 25.2;
  W.roof.visible = !(W.owned && (W.contains(P.x, P.z) || (W.open && nearWh)));
  W.forSale.visible = !W.owned;
  world.lot.mesh.visible = !W.owned && !insideShed;
  const gh = world.greenhouse;
  gh.canopy.visible = !(gh.owned && gh.contains(P.x, P.z));
  const scenery = world.scenery;
  if (scenery) {
    const inH = house.contains(P.x, P.z);
    // Share the downstairs light with the shed to keep the light count fixed.
    const { down, loft } = scenery.lamps;
    const roomX = THREE.MathUtils.clamp(P.x, -11, 11);
    if (insideShed) down.position.set(16, 3.1, THREE.MathUtils.clamp(P.z-1, -10, -5));
    else down.position.set(roomX, 3.3, -19.45);
    if (down.userData.shed !== insideShed) {
      down.userData.shed = insideShed;
      down.color.setHex(insideShed ? 0xffce8c : 0xffebc4);
    }
    down.intensity = insideShed ? 15 : inH && P.y < 2.15 ? 10 : 0;
    loft.position.set(roomX, LOFT.y+2.25, -19.65);
    loft.intensity = inH && P.y > 1.55 ? 9 : 0;
    scenery.lamps.wh.intensity = W.owned && W.contains(P.x, P.z) ? 7 : 0;
    for (const fan of scenery.fans) fan.rotation.z += dt * 9;
  }
}

/* --------------------------------------------------------------------- HUD */
function budHex(n) {
  return '#' + (n >>> 0).toString(16).padStart(6, '0');
}

const bagIcons = [];
let bagView = null;
const feedGeo = buildNutrientBottle().build(0.08);
const cubeGeo = buildRootCube().build(0.08);
const seedIconGeo = new Map();
feedGeo.computeBoundingBox();
cubeGeo.computeBoundingBox();

function cannabisSeedGeo(id) {
  let geo = seedIconGeo.get(id);
  if (!geo) {
    geo = buildCannabisSeed(id).build(0.05);
    geo.computeBoundingBox();
    seedIconGeo.set(id, geo);
  }
  return geo;
}

const ICON_SIZE = 144;
function ensureBagView() {
  if (bagView) return bagView;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(ICON_SIZE, ICON_SIZE, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6e0, 0x9da1af, 1.65));
  const sun = new THREE.DirectionalLight(0xfff3d2, 2.1);
  sun.position.set(2.4, 4.2, 3.2);
  scene.add(sun);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), voxelMaterial);
  mesh.frustumCulled = false;
  const pivot = new THREE.Group();
  pivot.add(mesh);
  scene.add(pivot);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  bagView = { renderer, scene, mesh, pivot, camera };
  return bagView;
}

function iconFrame(geo, pad = 1.16) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const box = geo.boundingBox;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 0.05) * 0.7;
  const cam = new THREE.Vector3(radius * 0.75, radius * 1.45, radius * 0.9);
  const temp = new THREE.PerspectiveCamera();
  temp.position.copy(cam);
  temp.lookAt(0, 0, 0);
  temp.updateMatrixWorld();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(temp.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(temp.quaternion);
  let half = 0.001;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x - center.x, y - center.y, z - center.z);
        half = Math.max(half, Math.abs(p.dot(right)), Math.abs(p.dot(up)));
      }
    }
  }
  return { center, cam, half: half * pad };
}

let bagFilter = 'all';

function bagSignature(pick) {
  const clones = state.clones.map((c) => c.strain).join(',');
  const wet = state.wet.map((w) => `${w.strain}:${w.grade}`).join(',');
  const seeds = STRAIN_IDS.map((id) => state.seeds[id] | 0).join(',');
  const jars = GRADES.map((g) => state.jars[g] | 0).join(',');
  return [pick, bagFilter, seeds, clones, wet, jars, state.nutrients | 0, state.cubes | 0].join('|');
}

function addBagSlot(grid, item) {
  if (bagFilter !== 'all' && item.category !== bagFilter) return;
  const el = document.createElement(item.select ? 'button' : 'div');
  if (item.select) el.type = 'button';
  if (item.select) {
    el.setAttribute('aria-pressed',String(item.on));
    el.title = strainOf(item.id).name;
    el.style.setProperty('--seed',budHex(strainOf(item.id).bud[0]));
  }
  el.className = 'bag-slot' + (item.on ? ' on' : '');
  const canvas = document.createElement('canvas');
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const name = document.createElement('span');
  name.textContent = item.select ? strainOf(item.id).name : item.label;
  const count = document.createElement('b');
  count.textContent = String(item.count);
  el.append(canvas, name, count);
  if (item.select) {
    el.addEventListener('click', (e) => {
      swallow(e);
      state.strainPick = item.id;
      $('bag-grid').dataset.sig = '';
      markDirty();
      updateHud();
    });
  }
  grid.append(el);
  const frame = iconFrame(item.geo, item.pad);
  bagIcons.push({ canvas, ctx: canvas.getContext('2d'), geo: item.geo, material: item.material || voxelMaterial, frame, phase: bagIcons.length * 0.7, rock: !!item.rock });
}

function paintBag(pick) {
  const grid = $('bag-grid');
  if (!grid) return;
  const sig = bagSignature(pick);
  if (grid.dataset.sig === sig) return;
  grid.dataset.sig = sig;
  grid.replaceChildren();
  bagIcons.length = 0;
  for (const id of STRAIN_IDS) {
    const n = state.seeds[id] | 0;
    if (!n) continue;
    addBagSlot(grid, { category: 'seeds', select: true, id, label: strainOf(id).short, count: n, geo: cannabisSeedGeo(id), on: id === pick, rock: true, pad: 1.04 });
  }
  const clones = new Map();
  for (const c of state.clones) clones.set(c.strain, (clones.get(c.strain) || 0) + 1);
  for (const [id, n] of clones) addBagSlot(grid, { category: 'seeds', label: `${strainOf(id).short} CLONE`, count: n, geo: plantGeometry(2, id), material: plantMaterial });
  const wet = new Map();
  for (const bud of state.wet) {
    const key = `${bud.strain}:${bud.grade}`;
    wet.set(key, (wet.get(key) || 0) + 1);
  }
  for (const [key, n] of wet) {
    const [id, grade] = key.split(':');
    const geo = harvestGeometry(id);
    addBagSlot(grid, { category: 'harvest', label: `${strainOf(id).short} ${grade}`, count: n, geo, material: plantMaterial });
  }
  const jar = world?.shed?.cureJars?.[0]?.mesh;
  if (jar) {
    for (const grade of ['AAAA', 'AAA', 'AA', 'A']) {
      const n = state.jars[grade] | 0;
      if (n) addBagSlot(grid, { category: 'harvest', label: grade, count: n, geo: jar.geometry, material: jar.material });
    }
  }
  if (state.nutrients > 0) addBagSlot(grid, { category: 'supplies', label: 'FEED', count: state.nutrients | 0, geo: feedGeo });
  if (state.cubes > 0) addBagSlot(grid, { category: 'supplies', label: 'CUBE', count: state.cubes | 0, geo: cubeGeo });
  const stacks = grid.childElementCount;
  $('bag-hint').textContent = stacks + (stacks === 1 ? ' ITEM TYPE' : ' ITEM TYPES');
  if (!stacks) {
    const empty = document.createElement('p');
    empty.className = 'bag-empty';
    empty.textContent = bagFilter === 'all' ? 'Your bag is empty' : 'Nothing in this category yet';
    grid.append(empty);
  }
}

function renderBagIcons(time) {
  if (!bagIcons.length || $('inv').classList.contains('hidden')) return;
  const view = ensureBagView();
  for (const icon of bagIcons) {
    renderItem(view, icon, icon.rock ? Math.sin(time * 0.7 + icon.phase) * 0.4 : time * 0.55 + icon.phase);
  }
}

function renderItem(view,icon,yaw) {
  view.mesh.geometry = icon.geo;
  view.mesh.material = icon.material;
  view.mesh.position.copy(icon.frame.center).multiplyScalar(-1);
  view.pivot.rotation.y = yaw;
  view.camera.position.copy(icon.frame.cam);
  const half = icon.frame.half;
  view.camera.left = -half;
  view.camera.right = half;
  view.camera.top = half;
  view.camera.bottom = -half;
  view.camera.lookAt(0, 0, 0);
  view.camera.updateProjectionMatrix();
  view.renderer.render(view.scene, view.camera);
  icon.ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
  icon.ctx.drawImage(view.renderer.domElement, 0, 0);
}

const taskRows = new Map();
let taskSig = '';
let tasksOpen = false;

function addTask(rank, verb, place, n = 1, point, zone = 'YARD', height) {
  let row = taskRows.get(verb);
  if (!row) taskRows.set(verb, (row = { rank, verb, places: new Map(), targets: [] }));
  if (point) row.targets.push({point, zone, height, rank, label: zone === 'YARD' ? BED_NAMES[point.bed] || place : zone});
  row.rank = Math.min(row.rank, rank);
  row.places.set(place, (row.places.get(place) || 0) + n);
}

function taskPlace(places) {
  const bits = [];
  for (const [place, n] of places) bits.push(n > 1 ? `${place} ×${n}` : place);
  return bits.join(' · ');
}

function collectTasks() {
  taskRows.clear();
  const house = world.house;
  const shed = world.shed;
  const eachPlot = (list, place, beds, slots) => {
    for (const [i, d] of list.entries()) {
      if (!d || d.locked || d.state === 'empty') continue;
      const plotTask = (rank, verb) => addTask(rank,verb,place,1,slots[i],place);
      if (needsWater(d)) {
        if (!beds) plotTask(d.water <= 0 ? 0 : 2, 'WATER');
        continue;
      }
      if (d.state === 'ready' || d.state === 'ripening') {
        const band = d.state === 'ripening' ? trichomeBand(d.ripe || 0) : null;
        if (!band || band.pick) plotTask(1, 'HARVEST');
        else plotTask(4, band.id === 'amber' ? 'HARVEST LATE' : 'HARVEST EARLY');
        continue;
      }
      if (d.state !== 'growing') continue;
      const step = nextTrain(d);
      if (step === 'top') plotTask(3, 'TOP');
      else if (step === 'train') plotTask(3, 'TRAIN');
      else if (step === 'lolli') plotTask(3, 'LOLLIPOP');
      else if (d.holdVeg || (place === 'WAREHOUSE' && d.stage >= 3 && world.warehouse.lights !== 'flower')) addTask(3, 'FLIP 12/12', 'WAREHOUSE',1,world.warehouse.lightSwitch,'WAREHOUSE',1.2);
      else if (d.stage >= 3 && state.nutrients > 0) plotTask(6, 'BLOOM FEED');
    }
  };
  const yardCount = slotsData.length - world.greenhouse.slots.length;
  eachPlot(slotsData.slice(0, yardCount), 'YARD', true, world.slots);
  if (world.greenhouse.owned) eachPlot(slotsData.slice(yardCount), 'GLASSHOUSE', false, world.greenhouse.slots);
  if (world.warehouse.owned) eachPlot(whData, 'WAREHOUSE', false, world.warehouse.slots);
  BEDS.forEach((_, bed) => {
    let n = 0;
    let dry = false;
    for (let k = 0; k < 4; k++) {
      const d = slotsData[bed * 4 + k];
      if (!d || !needsWater(d)) continue;
      n++;
      if (d.water <= 0) dry = true;
    }
    if (n) addTask(dry ? 0 : 2, 'WATER BED', BED_NAMES[bed], n, world.scenery.spigots[bed], 'YARD', 1.15);
  });

  for (const mom of house.mothers) {
    if (!motherOpen(mom) || !mom.state || mom.state === 'empty') continue;
    const thirsty = mom.state === 'growing' ? mom.water < 0.45 : mom.water < 0.4;
    const name = strainOf(mom.strain).short;
    if (thirsty) {
      addTask(mom.water <= 0 ? 0 : 2, 'WATER', 'MOTHER',1,mom,'HOUSE',1.7);
      continue;
    }
    if (state.nutrients > 0 && (mom.state === 'growing' || mom.cool > 0)) {
      addTask(6, 'FEED', 'MOTHER',1,mom,'HOUSE',1.7);
      continue;
    }
    if (mom.state === 'mother' && mom.cool <= 0) {
      if (house.trays.some((t) => t.state === 'empty' && trayOpen(t))) addTask(5, 'TAKE CUTTING', name,1,mom,'HOUSE',1.7);
      else if (!house.tube2 && state.mota >= UNLOCK.tube) addTask(7, 'UNLOCK TUBES', `${UNLOCK.tube} MOTA`);
    }
  }

  const rooted = [];
  for (const tray of house.trays) {
    if (!trayOpen(tray)) continue;
    const name = strainOf(tray.strain).short;
    if (tray.state === 'ready') rooted.push(tray);
    else if (tray.state === 'rooting' && state.cubes > 0) addTask(5, 'ROOT CUBE', name,1,tray,'HOUSE',1.8);
    else if (tray.state === 'rooting' && state.nutrients > 0) addTask(6, 'FEED', 'TUBE',1,tray,'HOUSE',1.8);
  }
  if (rooted.length) {
    const openPot = house.veg.some((v) => v.room !== 'center' && vegOpen(v) && v.state === 'empty');
    if (openPot) for (const tray of rooted) addTask(4, 'MOVE TO VEG', 'HOUSE',1,tray,'HOUSE',1.8);
    else if (!house.vegWest && state.mota >= UNLOCK.vegWest) addTask(4, 'UNLOCK VEG', 'WEST');
    else addTask(4, 'MOVE TO VEG', 'POTS FULL', rooted.length);
  }

  for (const pot of house.veg) {
    if (!vegOpen(pot)) continue;
    const potTask = (rank, verb, place) => addTask(rank,verb,place,1,pot,pot.up?'LOFT':'HOUSE',pot.y+0.8);
    if (pot.room === 'center') {
      if (pot.state === 'ready') potTask(1, 'COLLECT SEEDS', strainOf(pot.strain).short);
      else if (pot.state === 'growing' && state.nutrients > 0) potTask(6, 'FEED SEED CROP', strainOf(pot.strain).short);
      else if (pot.state === 'empty' && STRAIN_IDS.some((id) => STRAINS[id]?.hybrid && (state.seeds[id] | 0) > 0)) potTask(4, 'PLANT HYBRID', 'BREEDING LAB');
      continue;
    }
    if (pot.state === 'ready' && state.clones.length < 8) potTask(4, 'TAKE CLONE', strainOf(pot.strain).short);
    else if (pot.state === 'veg' && state.nutrients > 0) potTask(6, 'FEED', 'VEG');
  }
  if (house.vegCenter && state.genetics.length >= 2) addTask(5, 'CROSS GENETICS', 'BREEDING LAB');

  const order = state.buyerOrder;
  if (order && !order.claimed) {
    const stocked = state.jars[order.grade] | 0;
    addTask(stocked >= order.count ? 1 : 5, 'FILL BUYER ORDER', `${Math.min(stocked, order.count)}/${order.count} ${order.grade} · STAND`);
  }

  let trim = 0;
  let hang = 0;
  for (const bud of state.wet) {
    if (!bud.trimmed) trim++;
    else hang++;
  }
  if (trim) addTask(3, 'TRIM', 'SHED', trim);
  if (hang) addTask(3, shed.hooks.some((h) => !h.item) ? 'HANG' : 'FREE A HOOK', 'SHED', hang);
  const readyJars = shed.hooks.filter((h) => h.item && h.item.dry >= 1).length;
  if (readyJars) addTask(1, 'JAR', 'SHED', readyJars);
  const burps = shed.cureJars.filter(j => jarDue(j.item)).length;
  if (burps) addTask(0, 'BURP', 'SHED', burps);

  const offer = saleQuote(state.jars,order,seasonalMarketMultiplier(Math.floor(dayClock) + 1));
  if (offer.n > 0) addTask(5, 'SELL', 'STAND', offer.n);

  let emptyYard = 0;
  let emptyGh = 0;
  let emptyWh = 0;
  const emptyYardCount = slotsData.length - world.greenhouse.slots.length;
  for (const d of slotsData.slice(0, emptyYardCount)) if (!d.locked && d.state === 'empty') emptyYard++;
  if (world.greenhouse.owned) for (const d of slotsData.slice(emptyYardCount)) if (d.state === 'empty') emptyGh++;
  if (world.warehouse.owned) for (const d of whData) if (d.state === 'empty') emptyWh++;
  if (emptyYard || emptyGh || emptyWh) {
    if (state.clones.length) addTask(5, 'PLANT', 'CLONE', Math.min(state.clones.length, emptyYard + emptyGh + emptyWh));
    else if (seedTotal(state.seeds) > 0) {
      if (emptyYard) addTask(8, 'PLANT', 'YARD', emptyYard);
      if (emptyGh) addTask(8, 'PLANT', 'GLASSHOUSE', emptyGh);
      if (emptyWh) addTask(8, 'PLANT', 'WAREHOUSE', emptyWh);
    } else if (state.mota >= SEED_PACK.cost) addTask(8, 'BUY SEEDS', 'STAND');
  }

  if (slotsData.slice(0, -world.greenhouse.slots.length).some((d) => d.locked) && state.mota >= UNLOCK.bed) addTask(7, 'UNLOCK BOX', `${UNLOCK.bed} MOTA`);
  if (!world.greenhouse.owned && state.mota >= GREENHOUSE_PRICE) addTask(7, 'UNLOCK GLASSHOUSE', `${GREENHOUSE_PRICE} MOTA`);
  if (!house.mother2 && state.mota >= UNLOCK.mother) addTask(7, 'UNLOCK MOTHER', `${UNLOCK.mother} MOTA`);
  if (!house.tube2 && state.mota >= UNLOCK.tube && !taskRows.has('UNLOCK TUBES')) addTask(7, 'UNLOCK TUBES', `${UNLOCK.tube} MOTA`);
  if (!house.vegWest && state.mota >= UNLOCK.vegWest && !taskRows.has('UNLOCK VEG')) addTask(7, 'UNLOCK VEG', 'WEST');
  if (!house.vegCenter && state.mota >= UNLOCK.vegCenter) addTask(7, 'UNLOCK BREEDING LAB', `${UNLOCK.vegCenter} MOTA`);
  if (!world.warehouse.owned && state.mota >= WAREHOUSE_PRICE) addTask(7, 'BUY WAREHOUSE', `${WAREHOUSE_PRICE} MOTA`);

  // Grouped tasks retain every eligible location so the pin can advance.
  for (const row of taskRows.values()) {
    const point = (p, zone, label, height) => {
      if (p) row.targets.push({point:p, zone, label, height, rank:row.rank});
    };
    switch (row.verb) {
      case 'PLANT':
        for (const [i, d] of slotsData.entries()) {
          if (d.locked || d.state !== 'empty') continue;
          const s = world.slots[i];
          if (s.where === 'gh') {
            if (world.greenhouse.owned) point(s,'GLASSHOUSE','Glasshouse');
          } else point(s,'YARD',BED_NAMES[s.bed]);
        }
        if (world.warehouse.owned) whData.forEach((d,i) => {
          if (!d.locked && d.state === 'empty') point(world.warehouse.slots[i],'WAREHOUSE','Warehouse');
        });
        break;
      case 'JAR': case 'FREE A HOOK': case 'TRIM': case 'HANG': {
        const empty = row.verb === 'TRIM' || row.verb === 'HANG';
        if (empty && !!state.wet[0]?.trimmed !== (row.verb === 'HANG')) break;
        if (!empty && !shed.cureJars.some(j => !j.item)) break;
        for (const h of shed.hooks) if (empty ? !h.item : h.item?.dry >= 1) point(h,'SHED','Drying rack',1.9);
        break;
      }
      case 'BURP':
        for (const j of shed.cureJars) if (jarDue(j.item)) point(j,'SHED','Jar shelf',1.7);
        break;
      case 'FILL BUYER ORDER':
        if (row.rank !== 1) break;
        // Stock is ready for the same stand as regular sales.
      case 'SELL': case 'BUY SEEDS': point(world.stand,'YARD','Farm stand',1.8); break;
      case 'UNLOCK BOX':
        world.scenery.spigots.forEach(tap => {
          if (slotsData[tap.bed*4]?.locked) point(tap,'YARD',BED_NAMES[tap.bed],1.15);
        });
        break;
      case 'UNLOCK MOTHER': point(house.mothers.find(m => m.locked),'HOUSE','Mother room',1.6); break;
      case 'UNLOCK TUBES': point(house.trays.find(t => t.locked),'HOUSE','Clone room',1.8); break;
      case 'UNLOCK VEG': point(house.veg.find(v => v.room === 'west'),'LOFT','West loft',4.3); break;
      case 'CROSS GENETICS': case 'UNLOCK BREEDING LAB': point(house.breeder,'LOFT','Genetics lab',5.2); break;
      case 'UNLOCK GLASSHOUSE': point(world.greenhouse.door,'YARD','Glasshouse'); break;
      case 'BUY WAREHOUSE': point(world.lot,'YARD','Sale sign',1.4); break;
    }
  }
  return [...taskRows.values()].sort((a, b) => a.rank - b.rank || a.verb.localeCompare(b.verb));
}

function taskCount(rows) {
  let n = 0;
  for (const row of rows) for (const count of row.places.values()) n += count;
  return n;
}

function setTasksOpen(open) {
  tasksOpen = open;
  $('tasks').classList.toggle('open', open);
  $('tasks-menu').classList.toggle('hidden', !open);
  $('tasks-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
}

let trackedVerb = '';
let trackedPoint = null;
const pinPosition = new THREE.Vector3();
const pinRing = new THREE.Mesh(new THREE.RingGeometry(0.67,0.74,40),
  new THREE.MeshBasicMaterial({color:0xffdf77, side:THREE.DoubleSide, depthWrite:false}));
pinRing.rotation.x = -Math.PI/2;
pinRing.visible = false;
scene.add(pinRing);

function trackTask(verb) {
  trackedVerb = verb;
  trackedPoint = null;
  taskSig = '';
  setTasksOpen(false);
  if (!verb) {
    $('route').classList.add('hidden');
    $('waypoint').hidden = true;
    pinRing.visible = false;
  }
}

function guidePlayer() {
  if (!trackedVerb) return;
  const row = taskRows.get(trackedVerb);
  let candidates = row?.targets.filter(t => t.rank === row.rank);
  if (candidates?.length && (trackedVerb === 'BURP' || trackedVerb === 'JAR')) {
    const score = ({point:{item}}) => trackedVerb === 'BURP' ? item.cure : item.dropped ? -1 : item.hold;
    const soonest = Math.max(...candidates.map(score));
    candidates = candidates.filter(t => score(t) === soonest);
  }
  const next = candidates && chooseTarget(candidates, P, trackedPoint);
  if (!next) {
    trackTask('');
    return;
  }
  trackedPoint = next.point;
  const goal = nextWaypoint(next,P,world);
  const dx = goal.x-P.x, dz = goal.z-P.z, dist = Math.hypot(dx,dz);
  const route = $('route'), pin = $('waypoint');
  route.classList.remove('hidden');
  const label = trackedVerb + ' · ' + goal.label;
  if ($('route-label').textContent !== label) $('route-label').textContent = label;
  const meters = dist < 1.1 ? 'NEAR' : Math.ceil(dist)+' m';
  if ($('route-distance').textContent !== meters) $('route-distance').textContent = meters;
  $('route-arrow').style.transform = 'rotate('+bearing(dx,dz,cam.yaw)+'rad)';
  const visible = state.mode === 'play' && dist > 1.1;
  pinRing.visible = visible;
  pinRing.position.set(goal.x,world.groundHeight(goal.x,goal.z,goal.y)+0.09,goal.z);
  if (next.point.patch) pinRing.position.y = Math.max(pinRing.position.y,goal.y+0.06);
  pinRing.scale.setScalar(1+Math.sin(cam.t*4)*0.07);
  pinPosition.set(goal.x,goal.y+0.48,goal.z).project(camera);
  pin.hidden = !visible || pinPosition.z > 1 || Math.abs(pinPosition.x) > 0.96 || Math.abs(pinPosition.y) > 0.9;
  if (!pin.hidden) {
    pin.style.left = (50+50*pinPosition.x)+'%';
    pin.style.top = (50-50*pinPosition.y)+'%';
  }
}

function updateTasks() {
  if (trackedVerb && state.mode !== 'play') {
    pinRing.visible = false;
    $('waypoint').hidden = true;
    $('route').classList.add('hidden');
  }
  if (!world || (state.mode !== 'play' && state.mode !== 'shop' && state.mode !== 'dress')) return;
  const rows = collectTasks();
  if (state.mode === 'play') guidePlayer();
  const sig = rows.map((row) => `${row.targets.length}|${row.rank}|${row.verb}|${taskPlace(row.places)}`).join('\n');
  if (sig === taskSig) return;
  taskSig = sig;
  const list = $('tasks-list');
  list.replaceChildren();
  const count = taskCount(rows);
  $('tasks-count').textContent = String(count);
  $('tasks-lead').textContent = rows.length ? rows[0].verb : 'CLEAR';
  $('tasks-toggle').classList.toggle('hot', rows.some((row) => row.rank <= 1));
  if (!rows.length) {
    const li = document.createElement('li');
    li.className = 'idle';
    li.textContent = 'ALL CAUGHT UP — EXPLORE OR CHECK YOUR HARVEST GOAL';
    list.appendChild(li);
    return;
  }
  for (const row of rows) {
    const li = document.createElement('li');
    if (row.rank <= 1) li.className = 'hot';
    const verb = document.createElement('b');
    verb.textContent = `${row === rows[0] ? 'NEXT: ' : ''}${row.verb}`;
    const detail = document.createElement('span');
    detail.textContent = taskPlace(row.places);
    if (row.targets.length) {
      const action = document.createElement('button');
      action.type = 'button';
      action.dataset.verb = row.verb;
      action.setAttribute('aria-pressed', String(trackedVerb === row.verb));
      action.setAttribute('aria-label', (trackedVerb === row.verb ? 'Stop tracking ' : 'Track ')+row.verb+' '+detail.textContent);
      action.append(verb,detail);
      action.addEventListener('click', () => {
        trackTask(trackedVerb === row.verb ? '' : row.verb);
        action.blur();
      });
      li.append(action);
    } else li.append(verb,detail);
    list.appendChild(li);
  }
}

function updateHud() {
  updateBuyerOrderHud();
  updateWeatherHud();
  renderReputationHud();
  renderGrowerLeague();
  const pick = STRAINS[state.strainPick] ? state.strainPick : 'bd';
  const held = strainOf(pick);
  $('mota').textContent = state.mota;
  $('strain-label').textContent = held.short;
  $('strain-count').textContent = state.seeds[pick] | 0;
  $('strain-swatch').style.background = budHex(held.bud[0]);
  $('clones').textContent = state.clones.length;
  $('nuts').textContent = state.nutrients | 0;
  $('grams').textContent = state.grams;
  $('wet').textContent = state.wet.length;
  paintBag(pick);
}

const tip = $('tip');
const prompt = $('prompt');
const v3 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const soilPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(7 / 16));
const soilHit = new THREE.Vector3();

function setActLabel(text) {
  const btn = $('btn-act');
  if (btn && btn.textContent !== text) btn.textContent = text;
}

function setPrompt(text) {
  const key = text.startsWith('SPACE  ') ? 'SPACE' : text.startsWith('TAP  ') ? 'TAP' : '';
  $('prompt-key').textContent = key;
  $('prompt-label').textContent = key ? text.slice(key.length).trim() : text;
  prompt.style.display = 'flex';
}

function showQuickStart() {
  const panel = $('welcome');
  if (!panel || state.mode !== 'play') return;
  panel.classList.remove('hidden');
  $('welcome-close')?.focus({ preventScroll: true });
}

function closeQuickStart() {
  const panel = $('welcome');
  if (!panel) return;
  panel.classList.add('hidden');
  try { localStorage.setItem('mm-guide-v1', 'seen'); } catch { /* storage may be unavailable */ }
  $('btn-help-hud')?.focus({ preventScroll: true });
}

function showWelcomeIfNeeded() {
  let seen = false;
  try { seen = localStorage.getItem('mm-guide-v1') === 'seen'; } catch { /* show the guide if storage is unavailable */ }
  if (!seen) showQuickStart();
}

function toggleHelp(force) {
  const help = $('help');
  const open = typeof force === 'boolean' ? force : help.classList.contains('hidden');
  help.classList.toggle('hidden', !open);
  setIcon($('btn-help-hud'), open);
}

function slotAtScreen(x, y) {
  if (!world) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const useWh = world.warehouse.owned && (world.warehouse.contains(P.x, P.z) || P.x > 22);
  const useGh = world.greenhouse.owned && world.greenhouse.contains(P.x, P.z);
  soilPlane.constant = useWh ? -0.55 : -(7 / 16);
  if (!raycaster.ray.intersectPlane(soilPlane, soilHit)) return null;
  const yardSlots = world.slots.filter((s) => s.where !== 'gh');
  const slots = useWh ? world.warehouse.slots : useGh ? world.greenhouse.slots : yardSlots;
  const data = useWh ? whData : useGh ? slotsData.slice(yardSlots.length) : slotsData.slice(0, yardSlots.length);
  let best = -1;
  let bd = 1.25 * 1.25;
  slots.forEach((s, i) => {
    const d2 = (s.x - soilHit.x) ** 2 + (s.z - soilHit.z) ** 2;
    if (d2 < bd) {
      bd = d2;
      best = i;
    }
  });
  if (best < 0) return null;
  const s = slots[best];
  return { where: useWh ? 'wh' : useGh ? 'gh' : 'yard', i: useGh ? best + yardSlots.length : best, s, d: data[best], d2: 0 };
}

function tryPlotTap(x, y) {
  if (state.mode !== 'play') return;
  const plot = slotAtScreen(x, y);
  if (!plot) return;
  if (Math.hypot(plot.s.x - P.x, plot.s.z - P.z) > 3.1) return toast('WALK CLOSER');
  act(plot);
}

const badges = [];
let badgeFocus = '';

function growAmount(d) {
  if (d.state === 'ready') return 1;
  if (d.state === 'ripening') return Math.min(1, (d.ripe || 0) / 0.88);
  if (d.holdVeg) return 0.5;
  return Math.min(1, (d.stage + d.prog) / 4);
}

function statusWord(d, indoor) {
  const step = nextTrain(d);
  const paused = indoor && d.state === 'ripening' && world.warehouse.lights !== 'flower';
  let label = '';
  let kind = '';
  if (d.water <= 0) {
    label = 'DRY';
    kind = 'dry';
  } else if (d.state === 'ripening') {
    const band = trichomeBand(d.ripe || 0);
    label = band.id === 'clear' ? 'CLEAR' : band.id === 'cloudy' ? 'CLOUDY' : band.id === 'milky' ? 'PEAK' : 'LATE';
    kind = band.id;
  } else if (step === 'top') {
    label = 'TOP';
    kind = 'next';
  } else if (step === 'train') {
    label = 'TIE';
    kind = 'next';
  } else if (step === 'lolli') {
    label = 'LOLLI';
    kind = 'next';
  } else if (canopyDone(d)) {
    label = 'SET';
    kind = 'set';
  }
  const extra = paused ? 'HOLD' : d.holdVeg ? '18/6' : '';
  const extraKind = paused || d.holdVeg ? 'hold' : '';
  return { label, kind, extra, extraKind, step };
}

function paintMarks(root, d) {
  const row = root.querySelector('.badge-row');
  if (row) row.classList.toggle('hide-marks', d.stage < 2);
  const step = nextTrain(d);
  for (const key of ['top', 'train', 'lolli']) {
    const el = root.querySelector('.mark.' + key);
    if (!el) continue;
    const done = key === 'top' ? !!d.topped : key === 'train' ? !!d.trained : !!d.lollipop;
    el.classList.toggle('on', done);
    el.classList.toggle('next', !done && step === key);
  }
}

function paintBadge(entry, d, indoor) {
  const { el } = entry;
  const word = statusWord(d, indoor);
  el.classList.toggle('thirsty', needsWater(d));
  el.classList.toggle('ripe', d.state === 'ready' || d.state === 'ripening');
  el.querySelector('.h2o i').style.width = Math.round(Math.max(0, d.water) * 100) + '%';
  el.querySelector('.h2o').classList.toggle('dry', d.water <= 0);
  el.querySelector('.h2o').classList.toggle('thirst', d.water > 0 && d.water <= 0.7);
  const grow = el.querySelector('.grow');
  grow.querySelector('i').style.width = Math.round(growAmount(d) * 100) + '%';
  const band = d.state === 'ripening' ? trichomeBand(d.ripe || 0).id : '';
  grow.className = 'grow ' + band;
  const grade = el.querySelector('.grade');
  const showGrade = d.stage >= 3 || d.state === 'ripening' || d.state === 'ready';
  grade.textContent = showGrade ? gradeOf(d) : '';
  grade.className = 'grade ' + (showGrade ? gradeOf(d) : '');
  paintMarks(el, d);
  const tag = el.querySelector('.tag');
  tag.textContent = needsWater(d) ? 'WATER' : word.label;
  tag.className = 'tag ' + word.kind;
  const extra = el.querySelector('.extra');
  extra.textContent = word.extra && word.extra !== word.label ? word.extra : '';
  extra.className = 'tag extra ' + word.extraKind;
}

function makeBadge() {
  const el = document.createElement('div');
  el.className = 'plant-badge';
  el.innerHTML = '<div class="badge-top"><span class="h2o"><i></i></span><span class="grow"><i></i></span><b class="grade"></b></div><div class="badge-row"><span class="pair"><b>T</b><i class="mark top"></i></span><span class="pair"><b>R</b><i class="mark train"></i></span><span class="pair"><b>L</b><i class="mark lolli"></i></span><span class="tag"></span><span class="tag extra"></span></div>';
  el.style.display = 'none';
  $('badges').appendChild(el);
  return el;
}

function buildBadges() {
  world.slots.forEach((s, i) => {
    const where = s.where === 'gh' ? 'gh' : 'yard';
    const el = makeBadge();
    if (where === 'gh') el.dataset.zone = 'gh';
    badges.push({ el, where, i, s, data: slotsData });
  });
  world.warehouse.slots.forEach((s, i) => badges.push({ el: makeBadge(), where: 'wh', i, s, data: whData }));
}

function placeBadge(el, x, y, z) {
  v3.set(x, y, z).project(camera);
  if (v3.z > 1) {
    el.style.display = 'none';
    return;
  }
  const w = viewSize().w;
  const h = viewSize().h;
  const sx = (v3.x * 0.5 + 0.5) * w;
  const sy = (-v3.y * 0.5 + 0.5) * h;
  if (sx < 35 || sy < 48 || sx > w - 35 || sy > h - 8) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'flex';
  el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -120%)`;
}

function updateBadges() {
  const playing = state.mode === 'play';
  const inWh = world.warehouse.contains(P.x, P.z);
  const inGh = world.greenhouse.owned && world.greenhouse.contains(P.x, P.z);
  const indoors = inWh || inGh || world.house.contains(P.x, P.z) || world.shed.contains(P.x, P.z);
  for (const entry of badges) {
    const d = entry.data[entry.i];
    const show = playing && d && d.state !== 'empty' && badgeFocus !== entry.where + ':' + entry.i && (entry.where === 'wh' ? inWh : entry.where === 'gh' ? inGh : !indoors);
    if (!show) {
      entry.el.style.display = 'none';
      continue;
    }
    const far = Math.hypot(P.x-entry.s.x,P.z-entry.s.z) > 5.5;
    if (far && !needsWater(d) && d.state !== 'ripening' && d.state !== 'ready' && !nextTrain(d)) {
      entry.el.style.display = 'none';
      continue;
    }
    entry.el.classList.toggle('compact',far || cam.dist>26);
    paintBadge(entry, d, entry.where === 'wh');
    const mesh = entry.where === 'wh' ? whMeshes[entry.i] : plantMeshes[entry.i];
    const top = mesh.geometry.boundingBox.max.y * mesh.scale.y;
    placeBadge(entry.el, entry.s.x, mesh.position.y + top + 0.28, entry.s.z);
  }
}

function updateTarget() {
  badgeFocus = '';
  if (state.mode !== 'play') {
    marker.visible = false;
    tip.style.display = 'none';
    prompt.style.display = 'none';
    setStrainBar(false);
    return -1;
  }
  const st = stationFocus();
  const plot = nearestPlot();
  const gardenD = plot ? plot.d2 : Infinity;
  const atStation = st && st.d2 + 0.12 < gardenD;
  const plantingSeed = atStation
    ? st.kind === 'mother' && motherOpen(st.ref) && (!st.ref.state || st.ref.state === 'empty')
    : !!(plot && plot.d.state === 'empty' && !plot.d.locked && state.clones.length === 0);
  setStrainBar(plantingSeed);
  showBatch(atStation ? st : null);
  if (atStation) {
    showStation(st);
    return -1;
  }
  if (!plot) {
    marker.visible = false;
    tip.style.display = 'none';
    prompt.style.display = 'none';
    setActLabel('ACT');
    return -1;
  }
  const s = plot.s;
  const d = plot.d;
  marker.visible = true;
  marker.position.set(s.x, s.y + 0.06 + Math.sin(cam.t * 5) * 0.02, s.z);
  const scale = 1 + Math.sin(cam.t * 5) * 0.03;
  marker.scale.set(scale, 1, scale);
  const actLbl = touchUI ? 'TAP' : 'SPACE';
  let text;
  let btn = 'ACT';
  if (plot.where === 'yard' && d.locked) {
    const short = state.mota < UNLOCK.bed;
    text = short ? `GROW BOX  ${state.mota}/${UNLOCK.bed} MOTA` : `${actLbl}  UNLOCK GROW BOX  ${UNLOCK.bed} MOTA`;
    btn = short ? 'ACT' : 'BUY';
  } else if (d.state === 'empty') {
    if (state.clones.length) {
      const clone = state.clones[0];
      text = `${actLbl}  PLANT ${strainOf(clone.strain).short} CLONE`;
      btn = 'CLONE';
    } else {
      const pick = seedChoice();
      text = pick.ok ? `${actLbl}  ${pick.text}` : pick.text;
      btn = pick.ok ? 'PLANT' : 'ACT';
    }
  } else if (d.state === 'ripening' && d.water <= 0.7) {
    text = `${actLbl}  WATER — KEEP FLOWER HEALTHY`;
    btn = 'WATER';
  } else if (d.state === 'ripening') {
    const band = trichomeBand(d.ripe || 0);
    text = `${actLbl}  HARVEST — ${band.label} · ${gradeOf(d)}`;
    btn = band.pick ? 'PICK' : band.id === 'amber' ? 'LATE' : 'EARLY';
  } else if (d.state === 'ready') {
    text = `${actLbl}  HARVEST · ${gradeOf(d)}`;
    btn = 'PICK';
  } else if (d.water <= 0.7) {
    text = `${actLbl}  WATER · ${Math.round(Math.max(0, d.water) * 100)}%`;
    btn = 'WATER';
  } else if (nextTrain(d) === 'top') {
    text = `${actLbl}  TOP`;
    btn = 'TOP';
  } else if (nextTrain(d) === 'train') {
    text = `${actLbl}  TRAIN BRANCHES`;
    btn = 'TRAIN';
  } else if (nextTrain(d) === 'lolli') {
    text = `${actLbl}  LOLLIPOP`;
    btn = 'LOLLI';
  } else if (d.holdVeg) {
    text = 'WAITING FOR 12/12';
    btn = 'ACT';
  } else if (d.stage >= 3 && state.nutrients > 0) {
    text = `${actLbl}  BLOOM FEED`;
    btn = 'FEED';
    } else {
    text = `${canopyDone(d) ? 'CANOPY SET' : 'WELL WATERED'} · ${Math.round(growAmount(d) * 100)}% GROWN`;
  }
  setActLabel(btn);
  setPrompt(text);
  if (d.state === 'empty' || d.locked) {
    tip.style.display = 'none';
  } else {
    v3.set(s.x, s.y + 0.4 + d.stage * 0.35 + 0.8, s.z).project(camera);
    tip.style.display = 'block';
    tip.style.left = 'clamp(100px,' + ((v3.x * 0.5 + 0.5) * 100).toFixed(2) + '%,100% - 100px)';
    tip.style.top = 'clamp(var(--tip-min),' + ((-v3.y * 0.5 + 0.5) * 100).toFixed(2) + '%,88%)';
    const band = d.state === 'ripening' ? trichomeBand(d.ripe || 0) : null;
    const spec = strainOf(d.strain);
    const word = statusWord(d, plot.where === 'wh');
    $('tip-name').textContent = `${spec.short} ${d.holdVeg ? 'VEGETATIVE' : STAGE_NAMES[d.stage]}`;
    $('tip-water').style.width = Math.round(d.water * 100) + '%';
    $('tip-water').style.background = d.water > 0 ? '#58b4ee' : '#d9534f';
    $('tip-grow').style.width = Math.round(growAmount(d) * 100) + '%';
    const gradeLine = band ? band.label : d.holdVeg && !nextTrain(d) ? '18/6' : d.state === 'ready' ? gradeOf(d) : nextTrain(d) === 'top' ? 'TOP THE VEG' : nextTrain(d) === 'train' ? 'TRAIN THE VEG' : nextTrain(d) === 'lolli' ? 'LOLLIPOP' : canopyDone(d) ? 'CANOPY SET' : `${spec.kind} ${spec.weeks}WK`;
    $('tip-grade').textContent = word.extra && !gradeLine.includes(word.extra) ? `${gradeLine} · ${word.extra}` : gradeLine;
    paintMarks($('tip-marks'), d);
    $('tip-marks').style.display = d.stage >= 2 ? 'flex' : 'none';
    badgeFocus = plot.where + ':' + plot.i;
  }
  return plot.i;
}

function showStation(st) {
  marker.visible = !currentBatch;
  marker.position.set(st.x, Math.max(st.y || 0.08, world.groundHeight(st.x,st.z,P.y)+0.06) + Math.sin(cam.t * 5) * 0.02, st.z);
  const scale = 1 + Math.sin(cam.t * 5) * 0.03;
  marker.scale.set(scale, 1, scale);
  const actLbl = touchUI ? 'TAP' : 'SPACE';
  const ui = stationUi(st, actLbl);
  setActLabel(ui.btn);
  setPrompt(ui.text);
  $('tip-marks').style.display = 'none';
  if (!ui.tip) {
    tip.style.display = 'none';
    return;
  }
  v3.set(st.x, (st.y || 0.08) + 1.5, st.z).project(camera);
  tip.style.display = 'block';
  tip.style.left = 'clamp(100px,' + ((v3.x * 0.5 + 0.5) * 100).toFixed(2) + '%,100% - 100px)';
  tip.style.top = 'clamp(var(--tip-min),' + ((-v3.y * 0.5 + 0.5) * 100).toFixed(2) + '%,88%)';
  $('tip-name').textContent = ui.tip.name;
  $('tip-water').style.width = ui.tip.water;
  $('tip-water').style.background = ui.tip.wet ? '#58b4ee' : '#d9534f';
  $('tip-grow').style.width = ui.tip.grow;
  $('tip-grade').textContent = ui.tip.grade || '';
}

function stationUi(st, actLbl) {
  if (st.kind === 'greenhouse') return world.greenhouse.owned
    ? { text: 'GLASSHOUSE OPEN · FOUR GROW POTS', btn: 'ENTER' }
    : { text: state.mota < GREENHOUSE_PRICE ? `GLASSHOUSE  ${state.mota}/${GREENHOUSE_PRICE} MOTA` : `${actLbl}  UNLOCK GLASSHOUSE  ${GREENHOUSE_PRICE} MOTA`, btn: state.mota < GREENHOUSE_PRICE ? 'LOCKED' : 'BUY' };
  if (st.kind === 'moon-garden') return world.moonGarden.owned
    ? { text: world.greenhouse.owned ? 'MOON GARDEN OWNED · GLASSHOUSE +10% GROWTH' : 'MOON GARDEN OWNED · BONUS WHEN GLASSHOUSE UNLOCKED', btn: 'OWNED' }
    : { text: state.mota < MOON_GARDEN_PRICE ? `MOON GARDEN  ${state.mota}/${MOON_GARDEN_PRICE} MOTA` : `${actLbl}  UNLOCK MOON GARDEN  ${MOON_GARDEN_PRICE} MOTA`, btn: state.mota < MOON_GARDEN_PRICE ? 'LOCKED' : 'BUY' };
  if (st.kind === 'shed-door') {
    const open = world.shed.open;
    return { text: open ? `${actLbl}  CLOSE SHED` : `${actLbl}  OPEN SHED`, btn: open ? 'CLOSE' : 'OPEN' };
  }
  if (st.kind === 'house-door') {
    const open = world.house.open;
    return { text: open ? `${actLbl}  CLOSE HOUSE` : `${actLbl}  OPEN HOUSE`, btn: open ? 'CLOSE' : 'OPEN' };
  }
  if (st.kind === 'wh-door') {
    const open = world.warehouse.open;
    return { text: open ? `${actLbl}  CLOSE WAREHOUSE` : `${actLbl}  OPEN WAREHOUSE`, btn: open ? 'CLOSE' : 'OPEN' };
  }
  if (st.kind === 'spigot') {
    const bed = st.ref.bed;
    if (slotsData[bed * 4]?.locked) {
      const short = state.mota < UNLOCK.bed;
      return { text: short ? `GROW BOX  ${state.mota}/${UNLOCK.bed} MOTA` : `${actLbl}  UNLOCK GROW BOX  ${UNLOCK.bed} MOTA`, btn: short ? 'ACT' : 'BUY' };
    }
    let growing = 0;
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const d = slotsData[bed * 4 + k];
      if (d.state === 'growing' || d.state === 'ripening') growing++;
      if (needsWater(d)) n++;
    }
    if (!growing) return { text: 'NOTHING TO WATER', btn: 'ACT' };
    if (!n) return { text: 'BED IS WATERED', btn: 'ACT' };
    return { text: `${actLbl}  WATER BED  ${n}`, btn: 'WATER' };
  }
  if (st.kind === 'wh-lights') {
    const flower = world.warehouse.lights === 'flower';
    return { text: flower ? `${actLbl}  FLIP TO 18/6` : `${actLbl}  FLIP TO 12/12`, btn: flower ? '18/6' : '12/12' };
  }
  if (st.kind === 'hook') {
    const it = st.ref.item;
    const bud = state.wet[0];
    if (!it && bud && !bud.trimmed) return { text: `${actLbl}  HAND TRIM ${bud.grade}`, btn: 'TRIM' };
    if (!it) return { text: bud ? `${actLbl}  HANG ${bud.grade}` : 'HARVEST FIRST', btn: bud ? 'HANG' : 'ACT' };
    if (it.dry < 1) return { text: `DRYING ${Math.round(it.dry * 100)}% · ${it.grade}`, btn: 'ACT' };
    if (!world.shed.cureJars.some((j) => !j.item)) return { text: `DRY · ${it.grade} · JARS FULL`, btn: 'ACT' };
    return { text: `${actLbl}  MOVE TO JAR`, btn: 'JAR' };
  }
  if (st.kind === 'jar') {
    const it = st.ref.item;
    const pct = Math.round((it?.cure || 0) * 100);
    if (jarDue(it)) return { text: (it?.cure || 0) <= PERFECT_END ? `${actLbl}  BURP FOR BONUS` : `${actLbl}  BURP JAR`, btn: 'BURP' };
    if (it?.missed) return { text: `BURP MISSED · CURING ${pct}%`, btn: 'ACT' };
    if (!it?.burped && (it?.cure || 0) >= 0.2) return { text: `CURING ${pct}% · BURP SOON`, btn: 'ACT' };
    return { text: `CURING ${pct}% · ${it?.grade || ''}${it?.burped ? ' · BURPED' : ''}`, btn: 'ACT' };
  }
  if (st.kind === 'mother') {
    const mom = st.ref;
    if (!motherOpen(mom)) {
      const short = state.mota < UNLOCK.mother;
      return { text: short ? `2ND MOTHER  ${state.mota}/${UNLOCK.mother} MOTA` : `${actLbl}  UNLOCK 2ND MOTHER  ${UNLOCK.mother} MOTA`, btn: short ? 'ACT' : 'BUY' };
    }
    if (!mom.state || mom.state === 'empty') {
      const pick = seedChoice();
      return { text: pick.ok ? `${actLbl}  ${pick.text}` : pick.text, btn: pick.ok ? 'PLANT' : 'ACT' };
    }
    if (mom.state === 'growing') {
      const thirsty = mom.water < 0.45;
      const pct = Math.round((((mom.stage || 0) + (mom.prog || 0)) / 2) * 100);
      const name = strainOf(mom.strain).short;
      const feed = !thirsty && state.nutrients > 0;
      return {
        text: thirsty ? `${actLbl}  WATER MOTHER` : feed ? `${actLbl}  FEED MOTHER` : `${name} MOTHER ${pct}%`,
        btn: thirsty ? 'WATER' : feed ? 'FEED' : 'ACT',
        tip: { name, water: Math.round(mom.water * 100) + '%', grow: pct + '%', wet: mom.water > 0.15, grade: 'GROWING' },
      };
    }
    const thirsty = mom.water < 0.4;
    const name = strainOf(mom.strain).name;
    return {
      text: thirsty ? `${actLbl}  WATER MOTHER` : mom.cool > 0 ? (state.nutrients > 0 ? `${actLbl}  FEED MOTHER` : 'MOTHER IS RESTING') : `${actLbl}  TAKE ${strainOf(mom.strain).short} CLONE`,
      btn: thirsty ? 'WATER' : mom.cool > 0 ? (state.nutrients > 0 ? 'FEED' : 'ACT') : 'CLONE',
      tip: { name, water: Math.round(mom.water * 100) + '%', grow: mom.cool > 0 ? Math.round((1 - mom.cool / 8) * 100) + '%' : '100%', wet: mom.water > 0.15, grade: thirsty ? 'THIRSTY' : 'MOTHER' },
    };
  }
  if (st.kind === 'tray') {
    const tray = st.ref;
    if (!trayOpen(tray)) {
      const short = state.mota < UNLOCK.tube;
      return { text: short ? `BACK TUBE ROW  ${state.mota}/${UNLOCK.tube} MOTA` : `${actLbl}  UNLOCK BACK TUBE  ${UNLOCK.tube} MOTA`, btn: short ? 'ACT' : 'BUY' };
    }
    const name = strainOf(tray.strain).short;
    if (tray.state === 'empty') return { text: 'EMPTY TUBE', btn: 'ACT' };
    if (tray.state === 'rooting') {
      const pct = Math.round(Math.min(1, tray.t / ROOT_TIME) * 100);
      const boost = state.cubes > 0 ? `${actLbl}  ADD ROOT CUBE` : state.nutrients > 0 ? `${actLbl}  FEED TUBE` : `${name} ROOTING ${pct}%`;
      return { text: boost, btn: state.cubes > 0 ? 'CUBE' : state.nutrients > 0 ? 'FEED' : 'ACT', tip: { name, water: '100%', grow: pct + '%', wet: true, grade: 'HYDRO' } };
    }
    return { text: `${actLbl}  MOVE ${name} TO VEG`, btn: 'VEG', tip: { name, water: '100%', grow: '100%', wet: true, grade: 'READY' } };
  }
  if (st.kind === 'veg') {
    const pot = st.ref;
    if (!vegOpen(pot)) {
      const west = pot.room === 'west';
      const cost = west ? UNLOCK.vegWest : UNLOCK.vegCenter;
      const name = west ? 'WEST VEG ROOM' : 'CENTER VEG ROOM';
      const short = state.mota < cost;
      return { text: short ? `${name}  ${state.mota}/${cost} MOTA` : `${actLbl}  UNLOCK ${name}  ${cost} MOTA`, btn: short ? 'ACT' : 'BUY' };
    }
    const name = strainOf(pot.strain).short;
    if (pot.state === 'empty') return { text: 'EMPTY VEG POT', btn: 'ACT' };
    if (pot.state === 'veg') {
      const pct = Math.round(Math.min(1, pot.t / VEG_TIME) * 100);
      return {
        text: state.nutrients > 0 ? `${actLbl}  FEED VEG` : `${name} VEG ${pct}%`,
        btn: state.nutrients > 0 ? 'FEED' : 'ACT',
        tip: { name, water: '100%', grow: pct + '%', wet: true, grade: '' },
      };
    }
    return { text: `${actLbl}  TAKE ${name} CLONE`, btn: 'TAKE', tip: { name, water: '100%', grow: '100%', wet: true, grade: 'PLANT IT' } };
  }
  if (st.kind === 'stand') {
    const order = state.buyerOrder;
    if (order && !order.claimed) {
      const quote = orderQuote(state.jars,order,seasonalMarketMultiplier(order.day));
      if (quote.ready) return { text: `${actLbl}  FARM STAND · ORDER +${quote.payout} MOTA`, btn:'TRADE' };
    }
    return { text: `${actLbl}  OPEN FARM STAND`, btn:'TRADE' };
  }
  if (st.kind === 'computer') return { text: `${actLbl}  USE COMPUTER`, btn: 'SHOP' };
  if (st.kind === 'breeder') {
    if (!world.house.vegCenter) {
      const short = state.mota < UNLOCK.vegCenter;
      return { text: short ? `BREEDING LAB  ${state.mota}/${UNLOCK.vegCenter} MOTA` : `${actLbl}  UNLOCK BREEDING LAB  ${UNLOCK.vegCenter} MOTA`, btn: short ? 'ACT' : 'UNLOCK' };
    }
    return { text: `${actLbl}  OPEN GENETICS LAB`, btn: 'BREED' };
  }
  if (st.kind === 'breed-pot') {
    const pot = st.ref;
    const name = strainOf(pot.strain).short;
    if (!vegOpen(pot)) {
      const short = state.mota < UNLOCK.vegCenter;
      return { text: short ? `BREEDING LAB  ${state.mota}/${UNLOCK.vegCenter} MOTA` : `${actLbl}  UNLOCK BREEDING LAB  ${UNLOCK.vegCenter} MOTA`, btn: short ? 'ACT' : 'BUY' };
    }
    if (pot.state === 'empty') {
      const pick = seedChoice();
      return { text: pick.ok ? `${actLbl}  PLANT ${pick.text} FOR SEEDS` : 'SELECT A SEED IN YOUR BAG', btn: pick.ok ? 'PLANT' : 'ACT' };
    }
    if (pot.state === 'growing') {
      const pct = Math.round(Math.min(1, pot.t / VEG_TIME) * 100);
      return { text: state.nutrients > 0 ? `${actLbl}  FEED SEED CROP` : `${name} SEED CROP ${pct}%`, btn: state.nutrients > 0 ? 'FEED' : 'ACT', tip: { name, water: '100%', grow: pct + '%', wet: true, grade: 'SEED CROP' } };
    }
    return { text: `${actLbl}  COLLECT 4 ${name} SEEDS`, btn: 'COLLECT', tip: { name, water: '100%', grow: '100%', wet: true, grade: 'SEEDS READY' } };
  }
  const short = state.mota < WAREHOUSE_PRICE;
  return {
    text: short ? `WAREHOUSE  ${state.mota}/${WAREHOUSE_PRICE} MOTA` : `${actLbl}  BUY WAREHOUSE  ${WAREHOUSE_PRICE} MOTA`,
    btn: short ? 'ACT' : 'BUY',
  };
}

/* ------------------------------------------------------------------ camera */
function updateCamera(dt) {
  cam.t += dt;
  const k = 1 - Math.exp(-dt * 5);
  if (state.mode === 'title') {
    cam.yawT = Math.sin(cam.t * 0.22) * 0.55;
    cam.distT = 25;
    cam.pitch = 0.74;
    cam.target.lerp(v3.set(0, 1.2, -4.2), k);
  } else if (state.mode === 'dress') {
    const narrow = viewSize().w < 820;
    cam.pitch += ((narrow ? 0.72 : 0.46) - cam.pitch) * k;
    cam.yawT = 0.62;
    cam.distT = narrow ? 6.6 : 8.8;
    cam.target.lerp(v3.set(P.x, P.y + (narrow ? 0.35 : 0.95), P.z), k);
  } else if (state.mode === 'play') {
    const W = world.warehouse;
    const inWh = W.contains(P.x, P.z) || (W.owned && W.open && Math.abs(P.z) < 1.35 && P.x > 22.2 && P.x < 24.8);
    const indoor = P.z < -13.8 || inWh || world.shed.contains(P.x, P.z);
    cam.pitch += ((indoor ? 1.08 : 0.85) - cam.pitch) * k;
    let xLo = -11;
    let xHi = P.x > 10 ? 18 : 11;
    let zLo = P.z < -8 ? -12 : -9;
    let zHi = 7;
    if (P.z < -13.6) {
      xLo = -HOUSE.half;
      xHi = HOUSE.half;
      zLo = HOUSE.back - 0.4;
    }
    if (P.x > 18) {
      xLo = 16;
      xHi = 36;
      zLo = -7;
      zHi = 7;
    }
    const tx = THREE.MathUtils.clamp(P.x, xLo, xHi);
    const tz = THREE.MathUtils.clamp(P.z, zLo, zHi);
    const tgt = v3.set(tx * 0.85 + P.x * 0.15, 0.9 + P.y, tz * 0.85 + P.z * 0.15);
    if (!cam.free) cam.target.lerp(tgt, 1 - Math.exp(-dt * 4));
    if (keys.has('KeyQ') || stick.cam < 0) cam.yawT += dt * 1.6;
    if (keys.has('KeyE') || stick.cam > 0) cam.yawT -= dt * 1.6;
    cam.yawT = THREE.MathUtils.clamp(cam.yawT, -1.3, 1.3);
  }
  cam.yaw += (cam.yawT - cam.yaw) * (1 - Math.exp(-dt * 8));
  cam.dist += (cam.distT - cam.dist) * (1 - Math.exp(-dt * 6));
  const cp = Math.cos(cam.pitch);
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * cp * cam.dist);
  camera.lookAt(cam.target);
  camera.updateMatrixWorld();
}

let dayClock = 0.32;
const DAY_LEN = 240;

const GROWER_RANKS = [
  { name: 'SEEDLING', at: 0 },
  { name: 'CULTIVATOR', at: 100 },
  { name: 'CRAFT GROWER', at: 260 },
  { name: 'MASTER GROWER', at: 460 },
  { name: 'MOTA LEGEND', at: 720 },
];

function growerRank(rep = state.reputation | 0) {
  let index = 0;
  for (let i = 1; i < GROWER_RANKS.length; i++) if (rep >= GROWER_RANKS[i].at) index = i;
  return { ...GROWER_RANKS[index], index, next: GROWER_RANKS[index + 1] || null };
}

function renderReputationHud() {
  const rank = growerRank();
  const total = Math.max(0, state.reputation | 0);
  const start = rank.at;
  const end = rank.next?.at ?? rank.at;
  const pct = rank.next ? Math.max(0, Math.min(100, ((total - start) / (end - start)) * 100)) : 100;
  const label = $('reputation-rank');
  const copy = $('reputation-copy');
  const fill = $('reputation-fill');
  const root = $('reputation');
  if (!root || !label || !copy || !fill) return;
  label.textContent = rank.name;
  copy.textContent = rank.next ? `${total} REP · ${Math.max(0, rank.next.at - total)} TO NEXT` : `${total} REP · MAX RANK`;
  fill.style.width = `${pct}%`;
  root.setAttribute('aria-valuenow', String(total));
  root.setAttribute('aria-valuemax', String(rank.next?.at ?? rank.at));
  root.setAttribute('aria-label', `${rank.name}, ${total} reputation${rank.next ? `, ${rank.next.at - total} to ${rank.next.name}` : ', maximum rank'}`);
  root.classList.toggle('max-rank', !rank.next);
}

function addReputation(points, reason = 'GROWER PROGRESS') {
  const before = growerRank().index;
  state.reputation = Math.max(0, (state.reputation | 0) + Math.max(0, points | 0));
  const after = growerRank().index;
  if (after > before) {
    let bonus = 0;
    for (let i = before + 1; i <= after; i++) bonus += 35 + i * 25;
    state.mota += bonus;
    const rank = growerRank();
    toast(`RANK UP — ${rank.name} · +${bonus} MOTA`, 'good');
    $('reputation')?.classList.add('rank-up');
    setTimeout(() => $('reputation')?.classList.remove('rank-up'), 1200);
  } else {
    toast(`+${points} REP · ${reason}`, 'good');
  }
  renderReputationHud();
  markDirty();
}

const BUYER_CLIENTS = [
  { at: 0, name: 'LOCAL SHOP', short: 'LOCAL', multiplier: 1, color: '#c9d6b5' },
  { at: 100, name: 'GREENHOUSE CO-OP', short: 'CO-OP', multiplier: 1.15, color: '#a9db86' },
  { at: 260, name: 'CRAFT COLLECTIVE', short: 'CRAFT', multiplier: 1.3, color: '#8ed8d0' },
  { at: 460, name: 'NIGHT MARKET', short: 'NIGHT', multiplier: 1.5, color: '#c4a6ff' },
  { at: 720, name: 'ROYAL RESERVE', short: 'ROYAL', multiplier: 1.75, color: '#ffe66a' },
];

function buyerClient(rep = state.reputation | 0) {
  let client = BUYER_CLIENTS[0];
  for (const candidate of BUYER_CLIENTS) if (rep >= candidate.at) client = candidate;
  return client;
}

function makeBuyerOrder(day, rep = state.reputation | 0) {
  const grades = ['A', 'AA', 'AAA', 'AAAA'];
  const grade = grades[(Math.max(1, day) - 1) % grades.length];
  const count = day % 3 === 0 ? 2 : 1;
  const client = buyerClient(rep);
  const baseBonus = Math.min(180, 30 + day * 12);
  return { day, grade, count, customer: client.name, customerTier: client.short, customerColor: client.color, bonus: Math.round(baseBonus * client.multiplier * seasonalMarketMultiplier(day)), claimed: false };
}

function updateBuyerOrderHud() {
  const el = $('buyer-order-copy');
  const root = $('buyer-order');
  if (!el || !root) return;
  const order = state.buyerOrder;
  if (!order) {
    el.textContent = 'BUYER ORDER LOADING';
    root.classList.remove('complete', 'ready');
    return;
  }
  const tier = $('buyer-tier');
  if (tier) {
    tier.textContent = order.customerTier || buyerClient().short;
    tier.style.color = order.customerColor || buyerClient().color;
    tier.title = order.customer || 'Daily buyer';
  }
  if (order.claimed) {
    el.textContent = `D${order.day} COMPLETE · NEXT ORDER AT DAWN`;
    root.classList.add('complete');
    root.classList.remove('ready');
    return;
  }
  const stocked = state.jars[order.grade] | 0;
  const ready = stocked >= order.count;
  el.textContent = ready
    ? `${order.grade} ×${order.count} · READY · +${orderQuote(state.jars,order,seasonalMarketMultiplier(order.day)).payout} MOTA`
    : `D${order.day} · ${order.grade} · ${Math.min(stocked,order.count)}/${order.count} · +${order.bonus} BONUS`;
  root.classList.toggle('ready', ready);
  root.classList.remove('complete');
}


const LEAGUE_GOAL = 120;

const LEAGUE_RIVALS = [
  { name: 'MOSSY MILES', style: 'STEADY HAND', base: 54 },
  { name: 'JUNEBUG', style: 'QUALITY FIRST', base: 68 },
  { name: 'THE NIGHT OWL', style: 'LATE BLOOMER', base: 82 },
];

function rivalLeagueScore(rival, week) {
  // Stable week-to-week variation keeps the field competitive without random save drift.
  const wave = ((week * (rival.base + 17) + rival.name.length * 13) % 31) - 15;
  return Math.max(24, rival.base + wave);
}

function leagueRows(week = state.leagueWeek || 1) {
  return [
    { name: 'YOU', style: 'YOUR GARDEN', score: state.leagueScore | 0, player: true },
    ...LEAGUE_RIVALS.map((rival) => ({ name: rival.name, style: rival.style, score: rivalLeagueScore(rival, week), player: false })),
  ].sort((a, b) => b.score - a.score);
}

function addLeaguePoints(grade) {
  const points = { A: 12, AA: 20, AAA: 30, AAAA: 42 }[grade] || 12;
  state.leagueScore = Math.max(0, (state.leagueScore | 0) + points);
  markDirty();
  renderGrowerLeague();
}

function advanceGrowerLeague(nextWeek) {
  const previousWeek = state.leagueWeek || 1;
  if (previousWeek > (state.leaguePaidWeek | 0)) {
    const rows = leagueRows(previousWeek);
    const place = rows.findIndex((row) => row.player) + 1;
    const podiumReward = place === 1 ? 180 : place === 2 ? 90 : place === 3 ? 35 : 0;
    const goalReward = (state.leagueScore | 0) >= LEAGUE_GOAL ? 60 : 0;
    const reward = podiumReward + goalReward;
    state.mota += reward;
    state.leaguePaidWeek = previousWeek;
    if (state.mode === 'play') {
      const goalNote = goalReward ? ' · HARVEST GOAL +60' : '';
      toast(reward ? `WEEK ${previousWeek} LEAGUE · PLACE #${place} · +${reward} MOTA${goalNote}` : `WEEK ${previousWeek} LEAGUE · PLACE #${place} · OUTSIDE THE PODIUM`, reward ? 'good' : '');
    }
  }
  state.leagueWeek = nextWeek;
  state.leagueScore = 0;
  markDirty();
  renderGrowerLeague();
}

function renderGrowerLeague() {
  const root = $('league-panel');
  const list = $('league-standings');
  if (!root || !list) return;
  const week = state.leagueWeek || 1;
  const day = Math.floor(dayClock) + 1;
  const dayInWeek = ((day - 1) % 7) + 1;
  $('league-week').textContent = `WEEK ${week}`;
  $('league-day').textContent = `DAY ${dayInWeek}/7`;
  const score = state.leagueScore | 0;
  $('league-score').textContent = String(score);
  const goalFill = $('league-goal-fill');
  const goalScore = $('league-goal-score');
  const goalCopy = $('league-goal-copy');
  if (goalFill) goalFill.style.width = `${Math.min(100, (score / LEAGUE_GOAL) * 100)}%`;
  if (goalScore) goalScore.textContent = `${Math.min(score, LEAGUE_GOAL)}/${LEAGUE_GOAL}`;
  if (goalCopy) goalCopy.textContent = score >= LEAGUE_GOAL ? 'HARVEST GOAL COMPLETE · +60 MOTA' : 'WEEKLY HARVEST GOAL · +60 MOTA';
  if (goalFill) {
    goalFill.parentElement?.setAttribute('aria-label', `Weekly harvest goal: ${score} of ${LEAGUE_GOAL} points`);
    goalFill.parentElement?.setAttribute('aria-valuenow', String(Math.min(score, LEAGUE_GOAL)));
  }
  const rows = leagueRows(week);
  list.replaceChildren();
  rows.forEach((row, index) => {
    const item = document.createElement('li');
    if (row.player) item.className = 'you';
    const rank = document.createElement('b');
    rank.textContent = String(index + 1).padStart(2, '0');
    const name = document.createElement('span');
    name.textContent = row.name;
    const score = document.createElement('i');
    score.textContent = String(row.score);
    item.append(rank, name, score);
    list.appendChild(item);
  });
  const place = rows.findIndex((row) => row.player) + 1;
  const podiumPrize = place === 1 ? 180 : place === 2 ? 90 : place === 3 ? 35 : 0;
  const goalPrize = score >= LEAGUE_GOAL ? 60 : 0;
  $('league-prize').textContent = `${place === 1 ? '1ST' : place === 2 ? '2ND' : place === 3 ? '3RD' : 'OUTSIDE TOP 3'} · ${podiumPrize + goalPrize} MOTA TOTAL${goalPrize ? ' (GOAL BONUS)' : ''}`;
  $('league-panel').setAttribute('aria-label', `Weekly league standings, you are in place ${place}`);
}

function renderWeatherForecast(day = Math.floor(dayClock) + 1) {
  const root = $('weather-forecast-days');
  if (!root) return;
  root.replaceChildren();
  for (const forecast of weatherForecast(day, 3)) {
    const row = document.createElement('article');
    row.className = 'forecast-day';
    const head = document.createElement('div');
    head.className = 'forecast-day-head';
    const date = document.createElement('b');
    date.textContent = `DAY ${forecast.day} · ${forecast.season}`;
    row.dataset.weather = forecast.weather.id;
    const condition = document.createElement('strong');
    condition.textContent = forecast.weather.label;
    head.append(date, condition);
    const detail = document.createElement('p');
    detail.textContent = forecast.weather.detail;
    const stats = document.createElement('small');
    stats.textContent = `OUTDOOR GROWTH ${Math.round(forecast.weather.growth * 100)}% · WATER USE ${Math.round(forecast.weather.waterUse * 100)}% · MARKET ${Math.round(forecast.market * 100)}%`;
    const event = document.createElement('small');
    event.className = 'forecast-event';
    event.textContent = `${forecast.event} — ${forecast.eventDetail}`;
    row.append(head, detail, stats, event);
    root.append(row);
  }
}

function updateWeatherHud(day = Math.floor(dayClock) + 1) {
  const el = $('weather');
  if (!el) return;
  const calendar = seasonForDay(day);
  const weather = weatherForDay(day);
  const dayEl = $('clock-day');
  if (dayEl) {
    dayEl.textContent = `D${day} · ${calendar.name}`;
    dayEl.title = `${calendar.name} · YEAR ${calendar.year} · DAY ${calendar.dayInSeason}/28 · WEEK ${calendar.week}/4\n${calendar.event.name}: ${calendar.event.detail}\nOutdoor growth ${Math.round(weather.growth * 100)}% · outdoor water use ${Math.round(weather.waterUse * 100)}% · market ${Math.round(seasonalMarketMultiplier(day) * 100)}%`;
    dayEl.setAttribute('aria-label', `Day ${day}, ${calendar.name}, year ${calendar.year}. ${calendar.event.name}: ${calendar.event.detail}`);
  }
  el.textContent = `${weather.label} · ${weather.detail}`;
  if (!$('weather-forecast')?.classList.contains('hidden')) renderWeatherForecast(day);
  el.dataset.weather = weather.id;
  el.dataset.label = weather.label;
  el.title = `${weather.detail}. ${calendar.event.name}: ${calendar.event.detail} Outdoor growth multiplier ${weather.growth.toFixed(2)}; outdoor water use multiplier ${weather.waterUse.toFixed(2)}. Greenhouse and warehouse growing conditions are climate controlled.`;
  el.setAttribute('aria-label', `Day ${day} weather: ${weather.label}. ${weather.detail}. ${calendar.name}, ${calendar.event.name}.`);
}
function ensureBuyerOrder() {
  const day = Math.floor(dayClock) + 1;
  const week = Math.floor((day - 1) / 7) + 1;
  if (week > (state.leagueWeek | 0)) advanceGrowerLeague(week);
  if (state.buyerOrder?.day === day) return false;
  state.buyerOrder = makeBuyerOrder(day);
  taskSig = '';
  const weather = weatherForDay(day);
  if (weather.rain && day > 1) {
    let watered = 0;
    for (let i = 0; i < slotsData.length; i++) {
      const d = slotsData[i];
      if (!d || world.slots[i]?.where === 'gh' || d.locked || (d.state !== 'growing' && d.state !== 'ripening')) continue;
      if (d.water < 1) watered++;
      d.water = 1;
    }
    toast(watered
      ? `MORNING SHOWERS — ${watered} OUTDOOR PLANT${watered === 1 ? '' : 'S'} WATERED`
      : 'MORNING SHOWERS — THE YARD IS FRESH', 'good');
  }
  markDirty();
  updateBuyerOrderHud();
  updateWeatherHud(day);
  updateTasks();
  if (state.mode === 'play') {
    const calendar = seasonForDay(day);
    if (calendar.dayInSeason === 1) toast(`NEW SEASON — ${calendar.name} · YEAR ${calendar.year}`, 'good');
    else if (calendar.dayInSeason % 7 === 1) toast(`${calendar.event.name} — ${calendar.event.detail}`, 'good');
    else if (day > 1) toast(`NEW DAY ${day} — BUYER WANTS ${state.buyerOrder.count} ${state.buyerOrder.grade} JAR${state.buyerOrder.count > 1 ? 'S' : ''}`, 'good');
  }
  return true;
}
let clockLabel = '';
const COL_DAY_Z = new THREE.Color(0x7eb8e4);
const COL_NIGHT_Z = new THREE.Color(0x10182c);
const COL_DAY_H = new THREE.Color(0xb7e4c8);
const COL_DUSK_H = new THREE.Color(0xf0a36a);
const COL_NIGHT_H = new THREE.Color(0x1a2038);
const SEASON_SKY = {
  spring: new THREE.Color(0xd9efdc),
  summer: new THREE.Color(0xffdfb2),
  autumn: new THREE.Color(0xe8c0a3),
  winter: new THREE.Color(0xc4d8ef),
};
const SEASON_HORIZON = {
  spring: new THREE.Color(0xc9e4b8),
  summer: new THREE.Color(0xf1c18e),
  autumn: new THREE.Color(0xd69a78),
  winter: new THREE.Color(0xa8c1de),
};
const SEASON_GROUND = {
  spring: new THREE.Color(0x88a85e),
  summer: new THREE.Color(0xa7a45d),
  autumn: new THREE.Color(0x9a7950),
  winter: new THREE.Color(0x74899a),
};

const SUN_DAY = new THREE.Color(0xfff1d6);
const SUN_LOW = new THREE.Color(0xffa059);
const MOON = new THREE.Color(0x97baff);
const SKY_DAY = new THREE.Color(0xe2f2ff);
const SKY_NIGHT = new THREE.Color(0x899fdf);
const BOUNCE_DAY = new THREE.Color(0xffdca8);
const BOUNCE_NIGHT = new THREE.Color(0x776598);

function updateDay(dt, time) {
  if (!world || state.mode === 'loading') return;
  dayClock += dt / DAY_LEN;
  ensureBuyerOrder();
  refreshMarket();
  const calendar = seasonForDay(Math.floor(dayClock) + 1);
  const weather = weatherForDay(Math.floor(dayClock) + 1);
  const fx = weatherEffect(weather);
  weatherLayer.update(time, fx);
  insectsActive = calendar.id !== 'winter' && fx.type === 'none';
  const t = dayClock % 1;
  const elev = Math.sin(t * Math.PI * 2);
  const az = t * Math.PI * 2 + Math.PI;
  const night = nightIntensity(t);
  world.updateLandscape(time, calendar.id, !!weather.rain, night);
  const rising = Math.cos(t * Math.PI * 2) > 0;
  const warm = Math.max(0, 1 - Math.abs(elev) / 0.4) * (1 - night);
  // A low, cool moon keeps silhouettes and shadows legible after sunset.
  sun.position.set(6 + Math.cos(az) * 46, 14 + Math.max(elev, 0) * 33 + night * 16, 13 + Math.sin(az) * 16);
  const overcast = weather.rain || weather.id === 'snow' ? 0.48 : weather.id === 'cloudy' ? 0.72 : 1;
  sun.intensity = THREE.MathUtils.lerp(2.25 * overcast, 0.61, night);
  sun.color.copy(SUN_DAY).lerp(SUN_LOW, warm).lerp(MOON, night);
  hemi.intensity = THREE.MathUtils.lerp(1.27, 0.77, night);
  hemi.color.copy(SKY_DAY).lerp(SKY_NIGHT, night);
  hemi.groundColor.copy(BOUNCE_DAY).lerp(SEASON_GROUND[calendar.id], 0.34).lerp(BOUNCE_NIGHT, night);
  fill.intensity = THREE.MathUtils.lerp(0.65, 0.18, night);
  post.uniforms.zenith.value.copy(COL_DAY_Z).lerp(COL_NIGHT_Z, night).lerp(SEASON_SKY[calendar.id], 0.12);
  post.uniforms.horizon.value.copy(COL_DAY_H).lerp(COL_DUSK_H, warm * 0.85).lerp(COL_NIGHT_H, night).lerp(SEASON_HORIZON[calendar.id], 0.12);
  const mist = weather.id === 'fog' ? 1 : weather.id === 'haze' ? 0.45 : fx.type !== 'none' ? 0.6 : 0;
  scene.fog.near = 96 - 71 * mist;
  scene.fog.far = 190 - 103 * mist;
  scene.background.copy(post.uniforms.zenith.value);
  scene.fog.color.copy(post.uniforms.horizon.value);
  const glow = THREE.MathUtils.smoothstep(night, 0.2, 0.75);
  world.windowLight.opacity = glow * 0.84;
  world.windowLight.visible = glow > 0.01;
  world.scenery.updateHalos(glow, time);
  for (const halo of world.stand.halos) {
    halo.visible = glow > 0.03;
    halo.scale.setScalar(1.65 * glow);
  }
  for (const lamp of world.scenery?.night || []) lamp.intensity = glow * 5.8;
  if (world.moonGarden?.glow) world.moonGarden.glow.intensity = glow * 1.45;
  let phase = 'DAY';
  if (elev < -0.02) phase = 'NIGHT';
  else if (elev < 0.45 && rising) phase = 'DAWN';
  else if (elev < 0.45) phase = 'DUSK';
  const label = `${phase}|${1 + Math.floor(dayClock)}`;
  if (label === clockLabel) return;
  clockLabel = label;
  const el = $('clock');
  if (!el) return;
  $('clock-phase').textContent = phase;
  $('clock-day').textContent = `D${1 + Math.floor(dayClock)}`;
  updateWeatherHud(1 + Math.floor(dayClock));
  el.classList.toggle('night', phase === 'NIGHT');
  el.classList.toggle('dusk', phase === 'DAWN' || phase === 'DUSK');
}

/* -------------------------------------------------------------------- loop */
let last = performance.now();
let smokeT = 0;
let pollenT = 0;
const weatherLayer = precipitation(coarse);
scene.add(weatherLayer.mesh);
let insectsActive = true;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!world) return;
  const time = now / 1000;

  if (state.mode === 'title' && (pressed.has('Space') || pressed.has('Enter'))) onTitleConfirm();
  if (pressed.has('Escape') && state.mode === 'dress') closeDress();
  if (pressed.has('Escape') && state.mode === 'shop') closeShop();
  if (pressed.has('Escape') && state.mode === 'breeding') closeBreeding();
  if (pressed.has('Escape') && state.mode === 'settings') closeSettings();
  if (pressed.has('KeyT') && state.mode !== 'dress' && state.mode !== 'shop' && state.mode !== 'breeding' && state.mode !== 'loading') {
    if (state.mode === 'settings') closeSettings();
    else openSettings();
  }
  if (pressed.has('KeyC') && state.mode !== 'dress' && state.mode !== 'shop' && state.mode !== 'breeding' && state.mode !== 'settings' && state.mode !== 'loading') openDress();
  if (state.mode === 'play' && (pressed.has('Digit1') || pressed.has('Numpad1') || pressed.has('Digit2') || pressed.has('Numpad2'))) {
    const dir = pressed.has('Digit2') || pressed.has('Numpad2') ? 1 : -1;
    const i = Math.max(0, STRAIN_IDS.indexOf(state.strainPick));
    state.strainPick = STRAIN_IDS[(i + dir + STRAIN_IDS.length) % STRAIN_IDS.length];
    markDirty();
    updateHud();
  }
  if (pressed.has('KeyH') && state.mode === 'play') toggleHelp();
  if (pressed.has('BracketLeft') || pressed.has('BracketRight')) {
    const cur = pixelScale || 1;
    pixelScale = THREE.MathUtils.clamp(cur + (pressed.has('BracketRight') ? 1 : -1), 1, 5);
    writePreference('mm-pixel', pixelScale);
    resize();
  }
  if (state.mode === 'play' && (pressed.has('Space') || pressed.has('KeyF'))) act();
  pressed.clear();

  for (let i = delayed.length - 1; i >= 0; i--) {
    delayed[i].t -= dt;
    if (delayed[i].t <= 0) {
      const f = delayed[i].fn;
      delayed.splice(i, 1);
      f();
    }
  }

  updatePlayer(dt);
  updatePlants(dt, time);
  updateShed(dt);
  updateDay(dt, time);
  const nightLevel = nightIntensity(dayClock % 1);
  butterflies.update(time, insectsActive && nightLevel < 0.5);
  fireflies.update(time, insectsActive ? nightLevel : 0);
  smokeT -= dt;
  if (smokeT <= 0 && world.house.roof.visible) {
    smokeT = 0.32;
    const a = world.smokeAt;
    particles.emit({ x: a.x + (Math.random() - 0.5) * 0.5, y: a.y, z: a.z + (Math.random() - 0.5) * 0.5, vx: 0.45 + Math.random() * 0.2, vy: 0.9 + Math.random() * 0.3, vz: 0.25, life: 4, size: 0.34, grow: 1.6, color: 0xe9eef2, color2: 0xb9d3e6, g: 0 });
  }
  // Slow, sparse pollen motes catch the changing light and add scale to the yard.
  pollenT -= dt;
  if (insectsActive && pollenT <= 0 && state.mode !== 'loading') {
    pollenT = 0.28;
    const night = $('clock')?.classList.contains('night');
    particles.emit({
      x: (Math.random() - 0.5) * 34,
      y: 0.55 + Math.random() * 2.35,
      z: -8.5 + Math.random() * 21,
      vx: (Math.random() - 0.5) * 0.12,
      vy: 0.025 + Math.random() * 0.035,
      vz: (Math.random() - 0.5) * 0.1,
      life: 4.8 + Math.random() * 2,
      size: 0.025 + Math.random() * 0.018,
      color: night ? 0xc9ef9b : 0xfff0b0,
      color2: night ? 0x8fdc91 : 0xffffff,
      g: 0,
      drag: 0.02,
    });
  }
  particles.update(dt);
  updateCamera(dt);
  if (!world.shed.roof.visible) {
    for (const station of world.shed.hooks) station.meter?.group.quaternion.copy(camera.quaternion);
    for (const station of world.shed.cureJars) station.meter?.group.quaternion.copy(camera.quaternion);
  }
  updateTokens(time);
  updateTarget();
  updateBadges();
  updateTasks();
  renderBagIcons(time);
  saveClock += dt;
  if ((state.mode === 'play' || state.mode === 'dress' || state.mode === 'shop' || state.mode === 'breeding' || (state.mode === 'settings' && state.returnMode === 'play')) && saveClock > 4) {
    saveClock = 0;
    saveDirty = true;
  }
  if (saveDirty) {
    saveWait += dt;
    if (saveWait > 0.25) flushSave();
  }

  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  post.uniforms.tColor.value = rt.texture;
  post.uniforms.tDepth.value = rt.depthTexture;
  quad.render(renderer);
}

function inFullscreen() {
  try {
    const doc = window.top && window.top.document;
    if (doc && (doc.fullscreenElement || doc.webkitFullscreenElement)) return true;
  } catch {
    /* the page is embedded on another site */
  }
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);
}

let fsAskedAt = 0;
function enterFullscreen() {
  if (inFullscreen()) return;
  if (performance.now() - fsAskedAt < 900) return;
  fsAskedAt = performance.now();
  const roots = [];
  try {
    if (window.top && window.top.document && window.top.document.documentElement) roots.push(window.top.document.documentElement);
  } catch {
    /* cross-origin frame */
  }
  roots.push(document.documentElement, document.body, renderer.domElement);
  const seen = new Set();
  for (const el of roots) {
    if (!el || seen.has(el)) continue;
    seen.add(el);
    const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if (typeof fn !== 'function') continue;
    try {
      const out = fn.call(el);
      if (out && typeof out.catch === 'function') out.catch(() => {});
      return;
    } catch {
      /* this browser wants a different element or a bare call */
    }
  }
}

function startGame() {
  if (state.mode === 'play' || state.mode === 'dress' || state.mode === 'loading') return;
  if (!params.has('autostart') && !walletSession?.address) return;
  enterFullscreen();
  state.mode = 'play';
  $('title').classList.add('gone');
  $('title').classList.remove('dressing');
  $('dress').classList.add('hidden');
  $('hud').classList.remove('hidden');
  setInv(false);
  setIcon($('btn-you'), false);
  if (touchUI) {
    $('touch').classList.remove('hidden');
    toggleHelp(false);
  }
  updateHud();
  cam.yawT = 0;
  cam.distT = 27;
  canSave = true;
  flushSave();
  refreshTitle();
  showWelcomeIfNeeded();
}

function onTitleConfirm() {
  if (state.mode !== 'title' || walletBusy) return;
  if (walletReady()) startGame();
}

function pixelLabel() {
  if (!pixelScale) return 'AUTO';
  return pixelScale <= 1 ? 'FINE' : `X${pixelScale}`;
}

function stepPixels(dir) {
  const cur = pixelScale || 1;
  pixelScale = THREE.MathUtils.clamp(cur + dir, 1, 5);
  writePreference('mm-pixel', pixelScale);
  resize();
  paintSettings();
}

function unlinkWallet() {
  if (!walletSession || walletSession.provider !== 'email' || walletBusy) return;
  rememberWallet(walletSession, '');
  const saved = loadSave();
  const body = writeSave({ ...(saved || { v: 1, ...snapshot() }), wallet: '' });
  if (body && cloudPush) schedulePush(walletSession, body);
  $('set-unlink-ask')?.classList.add('hidden');
  refreshWalletUi();
}

function paintSettings() {
  const signed = walletSession?.provider === 'email' && !!walletSession.address;
  const linked = signed && !!walletSession.wallet;
  if ($('set-account')) $('set-account').textContent = signed ? accountLabel(walletSession) : 'NOT SIGNED IN';
  $('btn-set-out')?.classList.toggle('hidden', !signed);
  const copy = $('set-wallet-copy');
  if (copy) {
    copy.textContent = !signed
      ? 'Sign in with email on the title screen. The wallet connects here.'
      : linked
        ? 'This Klever wallet is linked to the account. The garden stays with the email.'
        : 'Connect the Klever extension or app, then approve the signature. This does not send any coins.';
  }
  const who = $('set-wallet-who');
  if (who && !walletBusy) {
    who.textContent = linked
      ? `Linked ${shortAddress(walletSession.wallet)}`
      : signed
        ? 'No Klever wallet is linked to this account.'
        : '';
  }
  const connect = $('btn-set-wallet');
  if (connect) {
    connect.classList.toggle('hidden', !signed || linked);
    connect.disabled = walletBusy;
  }
  $('btn-set-unlink')?.classList.toggle('hidden', !linked);
  if (!linked) $('set-unlink-ask')?.classList.add('hidden');
  const help = $('set-wallet-help');
  if (help && !walletBusy) help.classList.add('hidden');
  if ($('set-px')) $('set-px').textContent = pixelLabel();
  const sound = $('set-sound');
  if (sound) {
    sound.textContent = soundEnabled() ? 'ON' : 'OFF';
    sound.setAttribute('aria-pressed', String(soundEnabled()));
  }
  if ($('set-fs')) $('set-fs').textContent = inFullscreen() ? 'WINDOW' : 'FULL';
}

function toggleSettings() {
  if (state.mode === 'settings') closeSettings();
  else openSettings();
}

function openSettings() {
  if (!player || state.mode === 'loading' || state.mode === 'settings' || state.mode === 'dress' || state.mode === 'shop' || state.mode === 'breeding') return;
  state.returnMode = state.mode === 'play' ? 'play' : 'title';
  state.mode = 'settings';
  $('settings').classList.remove('hidden');
  if (state.returnMode === 'title') $('title').classList.add('dressing');
  else {
    $('touch').classList.add('hidden');
    toggleHelp(false);
    setInv(false);
  }
  setIcon($('btn-settings'), true);
  setIcon($('btn-settings-title'), true);
  if ($('set-wallet-err')) $('set-wallet-err').textContent = '';
  paintSettings();
}

function closeSettings() {
  if (state.mode !== 'settings') return;
  $('settings').classList.add('hidden');
  $('title').classList.remove('dressing');
  const back = state.returnMode === 'play' ? 'play' : 'title';
  state.mode = back;
  setIcon($('btn-settings'), false);
  setIcon($('btn-settings-title'), false);
  if (back === 'play' && touchUI) $('touch').classList.remove('hidden');
}

function refreshWalletUi() {
  const status = $('wallet-status');
  const form = $('account-form');
  const swap = $('btn-wallet-switch');
  const signed = walletSession?.provider === 'email' && !!walletSession.address;
  form?.classList.toggle('hidden', signed);
  swap?.classList.toggle('hidden', !signed);
  $('press-line')?.classList.toggle('hidden', !signed || cloudSyncing);
  if (!status) return;
  if (!signed) {
    status.textContent = 'Create an account with email and a password. Your garden is saved to that account.';
    const dressNote = document.querySelector('#dress .dress-note');
    if (dressNote) dressNote.textContent = 'SAVED ON THIS DEVICE';
    paintSettings();
    return;
  }
  status.replaceChildren();
  const who = document.createElement('b');
  who.textContent = accountLabel(walletSession);
  const lead = walletNote === 'new'
    ? 'New garden saved to '
    : walletNote === 'claimed'
      ? 'Your garden is now saved to '
      : 'Welcome back. This garden belongs to ';
  const tail = cloudSyncing
    ? '. Opening the garden saved to this account…'
    : cloudState === 'on'
      ? '. It is saved to this account.'
      : cloudState === 'error'
        ? '. Saved on this browser. The garden record could not be reached.'
        : '. It stays on this browser under that account.';
  status.append(lead, who, tail);
  const dressNote = document.querySelector('#dress .dress-note');
  if (dressNote) dressNote.textContent = 'SAVED TO THIS ACCOUNT';
  paintSettings();
}

function handOffToWallet() {
  const sign = $('btn-set-wallet');
  const status = $('set-wallet-who');
  if (sign) sign.disabled = true;
  if (status) status.textContent = 'Opening Klever Wallet…';
  launchKleverApp();
  const finish = () => {
    walletBusy = false;
    if (sign) sign.disabled = false;
    if (walletSession?.wallet) {
      paintSettings();
      return;
    }
    const help = $('set-wallet-help');
    if (help) showWalletHelp(help, 'mobile-app');
    if (status) status.textContent = 'Klever Wallet is open. Tap Connect wallet, then approve the signature.';
  };
  window.setTimeout(() => {
    if (!document.hidden) {
      finish();
      return;
    }
    const onBack = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', onBack);
      finish();
    };
    document.addEventListener('visibilitychange', onBack);
  }, 1500);
}

async function onWallet(automatic = false) {
  if (walletBusy) return;
  if (walletSession?.provider !== 'email') return;
  if (automatic && (walletSession.wallet || promptIsCooling())) return;
  if (state.mode !== 'settings') {
    if (state.mode === 'dress' || state.mode === 'shop' || state.mode === 'loading') return;
    openSettings();
  }
  if (state.mode !== 'settings') return;
  if (isMobile() && !window.kleverWeb && !inKleverHandoff()) {
    markPrompt();
    walletBusy = true;
    handOffToWallet();
    return;
  }
  markPrompt();
  walletBusy = true;
  const sign = $('btn-set-wallet');
  const status = $('set-wallet-who');
  const err = $('set-wallet-err');
  if (sign) sign.disabled = true;
  if (err) err.textContent = '';
  if (status) status.textContent = isMobile()
    ? 'Confirm the signature in the Klever Wallet app…'
    : 'Confirm the signature in the Klever extension…';
  let problem = '';
  let helpKind = '';
  try {
    await freshAccessToken(walletSession);
    const linked = await signIn();
    rememberWallet(walletSession, linked.address);
    clearKleverLogin();
    const body = writeSave({ ...(loadSave() || { v: 1, ...snapshot() }), wallet: walletSession.wallet });
    if (body && cloudPush) schedulePush(walletSession, body);
    refreshWalletUi();
  } catch (err) {
    problem = err.message || 'The wallet could not be connected.';
    if (err.code === 'mobile-app' || err.code === 'extension') helpKind = err.code;
  } finally {
    walletBusy = false;
    paintSettings();
    if (problem && $('set-wallet-err')) $('set-wallet-err').textContent = problem;
    const help = $('set-wallet-help');
    if (help && helpKind) showWalletHelp(help, helpKind);
  }
}

async function applyWallet(session) {
  if (session.provider === 'email') clearKleverLogin();
  else clearAccountSession();
  walletSession = session;
  cloudPush = false;
  const adopted = adoptAddress(session.address);
  walletNote = adopted.note;
  if (adopted.note === 'new') resetWorld();
  else if (adopted.save) applySave(adopted.save);
  cloudSyncing = true;
  cloudState = 'off';
  refreshWalletUi();
  const gate = { open: true };
  const localGarden = loadSave();
  const seed = !localGarden && session.provider === 'email' && world && player
    ? { v: 1, ...snapshot() }
    : null;
  try {
    const result = await Promise.race([
      syncGarden(session, localGarden, gate, seed).catch(() => ({ state: 'error', replaced: false, garden: null })),
      new Promise((_, reject) => setTimeout(() => {
        gate.open = false;
        reject(new Error('timeout'));
      }, 8000)),
    ]);
    cloudState = result.state;
    if (result.replaced && result.garden) {
      walletNote = 'loaded';
      writeSave(result.garden, false);
      const saved = loadSave();
      if (saved) applySave(saved);
    } else if (result.seeded && result.garden) {
      writeSave(result.garden, false);
    }
    cloudPush = result.state === 'on';
    if (session.provider === 'email') {
      const linked = result.replaced ? result.garden?.wallet : (loadSave()?.wallet || session.wallet);
      rememberWallet(session, linked || '');
    }
  } catch {
    cloudState = 'error';
  }
  cloudSyncing = false;
  refreshWalletUi();
  refreshTitle();
  watchAccount();
}

function watchAccount() {
  const hub = window.kleverHub;
  if (watchAccount.bound || !hub || typeof hub.onAccountChanged !== 'function') return;
  watchAccount.bound = true;
  hub.onAccountChanged((event) => {
    const next = event?.address;
    if (!next || walletSession?.provider !== 'email' || !walletSession.wallet || next === walletSession.wallet) return;
    rememberWallet(walletSession, '');
    refreshWalletUi();
  });
}

async function onAccount(kind) {
  if (walletBusy || state.mode === 'play') return;
  const email = $('account-email')?.value || '';
  const password = $('account-password')?.value || '';
  const status = $('wallet-status');
  const problem = accountProblem(email, password);
  if (problem) {
    if (status) status.textContent = problem;
    return;
  }
  walletBusy = true;
  const buttons = [$('btn-email-in'), $('btn-email-new'), $('account-email'), $('account-password')];
  for (const el of buttons) if (el) el.disabled = true;
  if (status) status.textContent = kind === 'new' ? 'Creating the account…' : 'Signing in…';
  try {
    const session = kind === 'new'
      ? await createAccount(email, password)
      : await signInAccount(email, password);
    const pass = $('account-password');
    if (pass) pass.value = '';
    if (!session) {
      if (status) status.textContent = 'Check that email for a confirmation, then sign in.';
      return;
    }
    await applyWallet(session);
    if (walletSession?.provider === 'email' && !walletSession.wallet && params.get('klever') === '1') {
      walletBusy = false;
      await onWallet(true);
    }
  } catch (err) {
    if (status) status.textContent = err.message || 'The account could not be opened.';
  } finally {
    walletBusy = false;
    for (const el of buttons) if (el) el.disabled = false;
  }
}

function signOutAccount() {
  const backToTitle = state.mode === 'play' || state.mode === 'settings' || state.returnMode === 'play';
  if (state.mode === 'settings') closeSettings();
  flushSave();
  flushCloud();
  clearSession();
  clearAccountSession();
  clearCloudToken();
  unbindAddress();
  walletSession = null;
  walletNote = '';
  cloudState = 'off';
  cloudPush = false;
  const pass = $('account-password');
  if (pass) pass.value = '';
  if (backToTitle) {
    state.mode = 'title';
    $('title').classList.remove('gone', 'dressing');
    $('hud').classList.add('hidden');
    $('touch').classList.add('hidden');
  }
  refreshWalletUi();
  refreshTitle();
}

function bindWallet() {
  $('account-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    onAccount('in');
  });
  $('btn-email-new')?.addEventListener('click', () => onAccount('new'));
  $('btn-wallet-switch')?.addEventListener('click', () => signOutAccount());
  $('btn-set-wallet')?.addEventListener('click', () => onWallet());
  $('btn-set-unlink')?.addEventListener('click', () => {
    $('set-unlink-ask')?.classList.remove('hidden');
    $('set-wallet-err') && ($('set-wallet-err').textContent = '');
  });
  $('btn-set-unlink-no')?.addEventListener('click', () => $('set-unlink-ask')?.classList.add('hidden'));
  $('btn-set-unlink-yes')?.addEventListener('click', () => unlinkWallet());
  $('btn-set-out')?.addEventListener('click', () => signOutAccount());
  $('btn-settings')?.addEventListener('click', (e) => {
    swallow(e);
    toggleSettings();
  });
  $('btn-settings-title')?.addEventListener('click', (e) => {
    swallow(e);
    toggleSettings();
  });
  $('btn-settings-close')?.addEventListener('click', (e) => {
    swallow(e);
    closeSettings();
  });
  $('set-sound')?.addEventListener('click', () => {
    const enabled = setSoundEnabled(!soundEnabled());
    paintSettings();
    if (enabled) playSfx('ui');
  });
  $('set-px-down')?.addEventListener('click', () => stepPixels(-1));
  $('set-px-up')?.addEventListener('click', () => stepPixels(1));
  $('set-fs')?.addEventListener('click', () => {
    if (inFullscreen()) document.exitFullscreen?.();
    else enterFullscreen();
    setTimeout(paintSettings, 200);
  });
}

const LEAF = ['...XX...', 'X..XX..X', 'XX.XX.XX', '.XXXXXX.', 'X.XXXX.X', '..XXXX..', '...XX...', '...XX...', '...XX...', '...XX...'];
for (const id of ['leaf-icon', 'leaf-logo']) {
  const c = $(id);
  const g = c.getContext('2d');
  c.width = 8;
  c.height = 10;
  LEAF.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== 'X') return;
    g.fillStyle = y > 6 ? '#6fa23f' : (x + y) % 3 === 0 ? '#7fb44a' : '#93c85a';
    g.fillRect(x, y, 1, 1);
  }));
}

/* --------------------------------------------------------------- save / look */
function plotSnap(d) {
  return {
    state: d.state,
    stage: d.stage,
    prog: d.prog,
    water: d.water,
    stress: d.stress,
    age: d.age,
    strain: d.strain || 'bd',
    fromClone: !!d.fromClone,
    ripe: d.ripe || 0,
    holdVeg: !!d.holdVeg,
    topped: !!d.topped,
    trained: !!d.trained,
    lollipop: !!d.lollipop,
  };
}

function itemSnap(it) {
  if (!it) return null;
  return {
    strain: it.strain || 'bd',
    grade: it.grade,
    grams: it.grams | 0,
    t: it.t || 0,
    dry: it.dry || 0,
    hold: it.hold || 0,
    dropped: !!it.dropped,
    cure: it.cure || 0,
    burped: !!it.burped,
    missed: !!it.missed,
    needsBurp: !!it.needsBurp,
  };
}

function snapshot() {
  return {
    dayClock,
    leagueWeek: state.leagueWeek | 0,
    leagueScore: state.leagueScore | 0,
    leaguePaidWeek: state.leaguePaidWeek | 0,
    buyerOrder: state.buyerOrder ? { ...state.buyerOrder } : null,
    look: state.look || player.getLook(),
    mota: state.mota | 0,
    grams: state.grams | 0,
    harvested: state.harvested | 0,
    reputation: state.reputation | 0,
    jars: { AAAA: state.jars.AAAA | 0, AAA: state.jars.AAA | 0, AA: state.jars.AA | 0, A: state.jars.A | 0 },
    wet: state.wet.slice(0, 12).map((w) => ({ grade: w.grade, grams: w.grams | 0, strain: w.strain || 'bd', trimmed: !!w.trimmed })),
    hybrids: hybridDefinitions(),
    genetics: [...new Set(state.genetics)].filter((id) => !!STRAINS[id]),
    seeds: Object.fromEntries(STRAIN_IDS.map((id) => [id, state.seeds[id] | 0])),
    clones: state.clones.slice(0, 8).map((c) => ({ strain: strainOf(c.strain).id })),
    nutrients: state.nutrients | 0,
    cubes: state.cubes | 0,
    strainPick: STRAINS[state.strainPick] ? state.strainPick : 'bd',
    px: P.x,
    py: P.y,
    pz: P.z,
    facing: P.facing,
    warehouse: !!world.warehouse.owned,
    greenhouse: !!world.greenhouse.owned,
    moonGarden: !!world.moonGarden.owned,
    lights: world.warehouse.lights === 'flower' ? 'flower' : 'veg',
    plots: slotsData.map(plotSnap),
    wh: whData.map(plotSnap),
    mothers: world.house.mothers.map((m) => ({
      state: m.state || 'empty',
      strain: m.strain,
      stage: m.stage | 0,
      prog: m.prog || 0,
      water: m.water,
      cool: m.cool || 0,
    })),
    trays: world.house.trays.map((t) => ({ state: t.state, strain: t.strain, t: t.t || 0 })),
    veg: world.house.veg.filter((v) => v.room !== 'center').map((v) => ({ state: v.state, strain: v.strain, t: v.t || 0 })),
    breed: world.house.veg.filter((v) => v.room === 'center').map((v) => ({ state: v.state, strain: v.strain, t: v.t || 0 })),
    hooks: world.shed.hooks.map((h) => itemSnap(h.item)),
    cure: world.shed.cureJars.map((j) => itemSnap(j.item)),
    unlocks: {
      mother2: !!world.house.mother2,
      tube2: !!world.house.tube2,
      vegWest: !!world.house.vegWest,
      vegCenter: !!world.house.vegCenter,
      beds: BEDS.map((_, bed) => !slotsData[bed * 4]?.locked),
    },
    ...(walletSession?.provider === 'email' && walletSession.email ? { accountEmail: walletSession.email } : {}),
    ...(walletSession?.wallet ? { wallet: walletSession.wallet } : {}),
  };
}

function flushSave() {
  if (!canSave || !world || !player) return;
  saveDirty = false;
  saveWait = 0;
  const body = writeSave(snapshot());
  if (body && cloudPush && walletSession) {
    schedulePush(walletSession, body, (result) => {
      if (result?.conflict) cloudPush = false;
    });
  }
}

function applyPlot(d, mesh, snap) {
  const growing = snap.state === 'growing' || snap.state === 'ready' || snap.state === 'ripening';
  d.state = growing ? snap.state : 'empty';
  d.stage = Math.max(0, Math.min(4, snap.stage | 0));
  d.prog = Number(snap.prog) || 0;
  d.water = Number(snap.water) || 0;
  if ('waterVis' in d) d.waterVis = growing ? THREE.MathUtils.clamp(d.water, 0, 1) : 0;
  d.stress = Number(snap.stress) || 0;
  d.age = Number(snap.age) || 0;
  d.ripe = Number(snap.ripe) || 0;
  d.holdVeg = !!snap.holdVeg && d.state === 'growing';
  d.strain = strainOf(snap.strain).id;
  d.fromClone = !!snap.fromClone;
  d.topped = !!snap.topped;
  d.trained = !!snap.trained;
  d.lollipop = !!snap.lollipop;
  d.pop = 0;
  mesh.geometry = plantGeometry(d.state === 'empty' ? 0 : d.stage, d.strain, d);
  mesh.visible = d.state !== 'empty';
}

function restoreItem(slot, snap) {
  if (!snap || !GRADES.includes(snap.grade)) {
    slot.item = null;
    slot.mesh.visible = false;
    return;
  }
  slot.item = {
    strain: strainOf(snap.strain).id,
    grade: snap.grade,
    grams: snap.grams | 0,
    t: Number(snap.t) || 0,
    dry: Number(snap.dry) || 0,
    hold: Number(snap.hold) || 0,
    dropped: !!snap.dropped,
    cure: Number(snap.cure) || 0,
    burped: !!snap.burped,
    missed: !!snap.missed,
    needsBurp: !!snap.needsBurp,
    sealed: false,
  };
  if (slot.nug) slot.mesh.geometry = harvestGeometry(slot.item.strain);
  slot.mesh.visible = true;
}

function syncStationPlants() {
  for (const mom of world.house.mothers) {
    const alive = mom.state === 'growing' || mom.state === 'mother';
    mom.plant.visible = alive;
    if (!alive) continue;
    const stage = mom.state === 'mother' ? 2 : mom.stage || 0;
    mom.plant.geometry = plantGeometry(stage, mom.strain || 'bd');
    mom.plant.scale.setScalar(mom.state === 'mother' ? 1.2 : 0.5 + stage * 0.3);
  }
  for (const tray of world.house.trays) {
    const on = tray.state === 'rooting' || tray.state === 'ready';
    tray.plant.visible = on;
    if (!on) continue;
    tray.plant.geometry = plantGeometry(tray.state === 'ready' ? 1 : 0, tray.strain || 'bd');
    tray.plant.scale.setScalar(0.48);
  }
  for (const pot of world.house.veg) {
    const on = pot.state === 'veg' || pot.state === 'growing' || pot.state === 'ready';
    pot.plant.visible = on;
    if (!on) continue;
    pot.plant.geometry = plantGeometry(2, pot.strain || 'bd');
    pot.plant.scale.setScalar(pot.state === 'ready' ? 0.9 : 0.72 + 0.18 * Math.min(1, (pot.t || 0) / VEG_TIME));
  }
}

function blankPlots(list, meshes) {
  list.forEach((d, i) => {
    d.state = 'empty';
    d.stage = 0;
    d.prog = 0;
    d.water = 0;
    d.stress = 0;
    d.age = 0;
    d.strain = 'bd';
    d.ripe = 0;
    d.holdVeg = false;
    d.fromClone = false;
    d.topped = false;
    d.trained = false;
    d.lollipop = false;
    d.pop = 0;
    meshes[i].visible = false;
    meshes[i].geometry = plantGeometry(0, 'bd');
  });
}

function resetWorld() {
  trackTask('');
  dayClock = 0.32;
  taskSig = '';
  state.seeds = starterSeeds();
  state.clones = [];
  state.nutrients = 0;
  state.cubes = 0;
  state.mota = 0;
  state.jars = { AAAA: 0, AAA: 0, AA: 0, A: 0 };
  state.grams = 0;
  state.harvested = 0;
  state.reputation = 0;
  state.leagueWeek = 1;
  state.leagueScore = 0;
  state.leaguePaidWeek = 0;
  state.buyerOrder = makeBuyerOrder(1);
  updateWeatherHud(1);
  state.wet = [];
  state.genetics = [];
  state.hybrids = [];
  clearHybridStrains();
  state.strainPick = 'bd';
  P.x = 0;
  P.z = -6.3;
  P.y = 0;
  world.house.upper.visible = false;
  P.facing = state.mode === 'dress' ? 0.62 : 0;
  blankPlots(slotsData, plantMeshes);
  slotsData.forEach((d, i) => { d.locked = i >= world.slots.length - world.greenhouse.slots.length || (i / 4 | 0) !== 0; });
  blankPlots(whData, whMeshes);
  world.greenhouse.owned = false; world.greenhouse.forSale.visible = true;
  world.moonGarden.owned = false; world.moonGarden.forSale.visible = true;
  const ghOffset = world.slots.length - world.greenhouse.slots.length;
  for (let i = 0; i < world.greenhouse.slots.length; i++) slotsData[ghOffset + i].locked = true;
  const W = world.warehouse;
  W.owned = false;
  W.gateOpen = false;
  W.open = false;
  W.lights = 'veg';
  paintLights(W);
  W.forSale.visible = true;
  world.lot.mesh.visible = true;
  world.house.open = false;
  world.shed.open = false;
  world.house.mother2 = false;
  world.house.tube2 = false;
  world.house.vegWest = false;
  world.house.vegCenter = false;
  for (const mom of world.house.mothers) Object.assign(mom, { state: 'empty', strain: null, stage: 0, prog: 0, water: 1, cool: 0 });
  for (const tray of world.house.trays) Object.assign(tray, { state: 'empty', strain: null, t: 0 });
  for (const pot of world.house.veg) Object.assign(pot, { state: 'empty', strain: null, t: 0 });
  for (const h of world.shed.hooks) {
    h.item = null;
    h.mesh.visible = false;
  }
  for (const j of world.shed.cureJars) {
    j.item = null;
    j.mesh.visible = false;
  }
  syncStationPlants();
}

function applySave(save) {
  dayClock = Number.isFinite(save.dayClock) ? Math.max(0, save.dayClock) : 0.32;
  const orderDay = Math.floor(dayClock) + 1;
  const savedOrder = save.buyerOrder;
  taskSig = '';
  clearHybridStrains();
  for (const hybrid of Array.isArray(save.hybrids) ? save.hybrids : []) registerHybridStrain(hybrid);
  state.hybrids = hybridDefinitions();
  state.genetics = Array.isArray(save.genetics) ? [...new Set(save.genetics.filter((id) => STRAINS[id]))] : [];
  state.mota = save.mota | 0;
  state.harvested = save.harvested | 0;
  state.reputation = Math.max(0, Math.min(10000000, save.reputation | 0));
  state.leagueWeek = Math.max(1, save.leagueWeek | 0 || Math.floor(dayClock / 7) + 1);
  state.leagueScore = Math.max(0, Math.min(1000000, save.leagueScore | 0));
  state.leaguePaidWeek = Math.max(0, save.leaguePaidWeek | 0);
  if (state.leagueWeek < Math.floor(dayClock / 7) + 1) { state.leagueWeek = Math.floor(dayClock / 7) + 1; state.leagueScore = 0; }
  const generatedOrder = makeBuyerOrder(orderDay);
  state.buyerOrder = savedOrder && savedOrder.day === orderDay && GRADES.includes(savedOrder.grade)
    ? { ...generatedOrder, ...savedOrder, customer: typeof savedOrder.customer === 'string' ? savedOrder.customer : generatedOrder.customer, customerTier: typeof savedOrder.customerTier === 'string' ? savedOrder.customerTier : generatedOrder.customerTier, customerColor: typeof savedOrder.customerColor === 'string' ? savedOrder.customerColor : generatedOrder.customerColor, bonus: Number.isFinite(savedOrder.bonus) ? Math.max(0, savedOrder.bonus | 0) : generatedOrder.bonus, claimed: !!savedOrder.claimed }
    : generatedOrder;
  for (const g of GRADES) state.jars[g] = Math.max(0, save.jars?.[g] | 0);
  syncCuredGrams();
  state.wet = Array.isArray(save.wet) ? save.wet.slice(0, 12).map((w) => ({ grade: GRADES.includes(w.grade) ? w.grade : 'A', grams: w.grams | 0, strain: strainOf(w.strain).id, trimmed: w.trimmed === undefined ? true : !!w.trimmed })) : [];
  state.seeds = Object.fromEntries(STRAIN_IDS.map((id) => [id, Math.max(0, save.seeds?.[id] | 0)]));
  state.clones = Array.isArray(save.clones) ? save.clones.slice(0, 8).map((c) => ({ strain: strainOf(c.strain || c).id })) : [];
  state.nutrients = Math.max(0, save.nutrients | 0);
  state.cubes = Math.max(0, save.cubes | 0);
  state.strainPick = STRAINS[save.strainPick] ? save.strainPick : 'bd';
  state.look = normalizeLook(save.look);
  player.setLook(state.look);
  if (Number.isFinite(save.px)) P.x = save.px;
  if (Number.isFinite(save.py)) P.y = save.py;
  if (Number.isFinite(save.pz)) P.z = save.pz;
  if (Number.isFinite(save.facing)) P.facing = save.facing;
  if (Array.isArray(save.plots)) save.plots.forEach((snap, i) => slotsData[i] && snap && applyPlot(slotsData[i], plantMeshes[i], snap));
  if (Array.isArray(save.wh)) save.wh.forEach((snap, i) => whData[i] && snap && applyPlot(whData[i], whMeshes[i], snap));
  world.house.mothers.forEach((mom, i) => {
    const snap = save.mothers?.[i];
    if (!snap) return;
    const alive = snap.state === 'growing' || snap.state === 'mother';
    mom.state = alive ? snap.state : 'empty';
    mom.strain = alive ? strainOf(snap.strain).id : null;
    mom.stage = alive ? Math.max(0, Math.min(2, snap.stage | 0)) : 0;
    mom.prog = Number(snap.prog) || 0;
    mom.water = Number.isFinite(snap.water) ? snap.water : 1;
    mom.cool = Number(snap.cool) || 0;
  });
  world.house.trays.forEach((tray, i) => {
    const snap = save.trays?.[i];
    if (!snap) return;
    const on = snap.state === 'rooting' || snap.state === 'ready';
    tray.state = on ? snap.state : 'empty';
    tray.strain = on ? strainOf(snap.strain).id : null;
    tray.t = Number(snap.t) || 0;
  });
  const westPots = world.house.veg.filter((pot) => pot.room !== 'center');
  const breedPots = world.house.veg.filter((pot) => pot.room === 'center');
  world.house.veg.forEach((pot, i) => {
    const snap = pot.room === 'center'
      ? (save.breed?.[breedPots.indexOf(pot)] || save.veg?.[i])
      : (save.veg?.[westPots.indexOf(pot)] || save.veg?.[i]);
    if (!snap) return;
    const on = pot.room === 'center'
      ? ['growing', 'veg', 'ready'].includes(snap.state)
      : ['veg', 'ready'].includes(snap.state);
    pot.state = !on ? 'empty' : pot.room === 'center' ? (snap.state === 'ready' ? 'ready' : 'growing') : snap.state;
    pot.strain = on ? strainOf(snap.strain).id : null;
    pot.t = Number(snap.t) || 0;
  });
  const u = save.unlocks;
  const legacy = !u;
  world.house.mother2 = legacy ? true : !!u.mother2;
  world.house.tube2 = legacy ? true : !!u.tube2;
  world.house.vegWest = legacy ? true : !!u.vegWest;
  world.house.vegCenter = legacy ? true : !!u.vegCenter;
  const beds = !legacy && Array.isArray(u.beds) ? u.beds : null;
  slotsData.forEach((d, i) => {
    d.locked = beds ? beds[i / 4 | 0] === false : false;
  });
  world.shed.hooks.forEach((h, i) => restoreItem(h, save.hooks?.[i]));
  world.shed.cureJars.forEach((j, i) => restoreItem(j, save.cure?.[i]));
  const greenhouseOwned = !!save.greenhouse;
  world.greenhouse.owned = greenhouseOwned; world.greenhouse.forSale.visible = !greenhouseOwned;
  world.moonGarden.owned = !!save.moonGarden; world.moonGarden.forSale.visible = !world.moonGarden.owned;
  const ghOffset = world.slots.length - world.greenhouse.slots.length;
  for (let i = 0; i < world.greenhouse.slots.length; i++) slotsData[ghOffset + i].locked = !greenhouseOwned;
  const owned = !!save.warehouse;
  world.warehouse.owned = owned;
  world.warehouse.gateOpen = owned;
  world.warehouse.open = false;
  world.warehouse.forSale.visible = !owned;
  world.warehouse.lights = save.lights === 'flower' ? 'flower' : 'veg';
  paintLights(world.warehouse);
  world.lot.mesh.visible = !owned;
  world.house.open = false;
  world.shed.open = false;
  if (world.shed.contains(P.x, P.z)) world.shed.open = true;
  if (world.house.contains(P.x, P.z)) world.house.open = true;
  world.house.upper.visible = P.y > 1.45 || world.house.onStair(P.x, P.z, P.y);
  if (owned && world.warehouse.contains(P.x, P.z)) world.warehouse.open = true;
  syncStationPlants();
}

function refreshTitle() {
  const signed = !!walletSession?.address;
  const saved = signed && !!loadSave();
  $('press-desk').textContent = saved ? 'CLICK OR SPACE TO CONTINUE' : 'CLICK OR SPACE TO START';
  $('press-touch').textContent = saved ? 'TAP TO CONTINUE' : 'TAP TO START';
  $('btn-new').classList.toggle('hidden', !saved);
  $('press-line')?.classList.toggle('hidden', !signed || cloudSyncing);
  refreshWalletUi();
}

let dressFacing = 0;
let resetArm = 0;

function renderDress() {
  const root = $('dress-rows');
  root.replaceChildren();
  for (const { key, label } of LOOK_KEYS) {
    const opts = LOOK_OPTIONS[key];
    const cur = opts.find((o) => o.id === state.look?.[key]) || opts[0];
    const row = document.createElement('div');
    row.className = 'dress-row';
    const name = document.createElement('span');
    name.textContent = label;
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'tbtn';
    prev.dataset.k = key;
    prev.dataset.d = '-1';
    prev.setAttribute('aria-label', `Previous ${label}`);
    prev.textContent = '<';
    const value = document.createElement('b');
    value.textContent = cur.name;
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'tbtn';
    next.dataset.k = key;
    next.dataset.d = '1';
    next.setAttribute('aria-label', `Next ${label}`);
    next.textContent = '>';
    row.append(name, prev, value, next);
    root.append(row);
  }
}

function setIcon(btn, on) {
  if (!btn) return;
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function setInv(open) {
  if (open) setTasksOpen(false);
  if (open) paintBag(state.strainPick);
  $('inv').classList.toggle('hidden', !open);
  setIcon($('btn-inv'), open);
}

function openDress() {
  if (!player || state.mode === 'loading' || state.mode === 'dress' || state.mode === 'shop' || state.mode === 'settings' || state.mode === 'breeding') return;
  state.returnMode = state.mode === 'play' ? 'play' : 'title';
  state.mode = 'dress';
  dressFacing = P.facing;
  P.facing = 0.62;
  $('dress').classList.remove('hidden');
  $('title').classList.add('dressing');
  toggleHelp(false);
  setInv(false);
  setIcon($('btn-character'), true);
  if (state.returnMode === 'play') {
    $('brand').classList.add('hidden');
    $('btn-inv').classList.add('hidden');
    $('touch').classList.add('hidden');
    setIcon($('btn-you'), true);
  }
  renderDress();
}

function closeDress() {
  if (state.mode !== 'dress') return;
  $('dress').classList.add('hidden');
  $('title').classList.remove('dressing');
  P.facing = dressFacing;
  const back = state.returnMode === 'play' ? 'play' : 'title';
  state.mode = back;
  setIcon($('btn-character'), false);
  setIcon($('btn-you'), false);
  $('brand').classList.remove('hidden');
  $('btn-inv').classList.remove('hidden');
  if (back === 'play') {
    $('hud').classList.remove('hidden');
    if (touchUI) $('touch').classList.remove('hidden');
    cam.distT = 27;
    cam.yawT = 0;
  }
  canSave = true;
  flushSave();
  refreshTitle();
}

function cycleLook(key, dir) {
  const opts = LOOK_OPTIONS[key];
  if (!opts) return;
  const i = Math.max(0, opts.findIndex((o) => o.id === state.look[key]));
  const next = opts[(i + dir + opts.length) % opts.length];
  state.look = { ...state.look, [key]: next.id };
  player.setLook(state.look);
  renderDress();
  markDirty();
}

function newGrow() {
  canSave = true;
  const look = { ...(state.look || player.getLook()) };
  resetWorld();
  state.look = look;
  player.setLook(look);
  if (state.mode === 'dress') P.facing = 0.62;
  flushSave();
  refreshTitle();
  updateHud();
  toast('NEW GROW — ONE MOTHER, ONE TUBE, ONE GROW BOX', 'good');
}

function armReset(btn) {
  if (resetArm > performance.now()) {
    resetArm = 0;
    btn.textContent = 'NEW GROW';
    newGrow();
    return;
  }
  resetArm = performance.now() + 4000;
  btn.textContent = 'CONFIRM';
  setTimeout(() => {
    if (btn.textContent === 'CONFIRM') btn.textContent = 'NEW GROW';
  }, 4000);
}

function fillChip(b, id, on) {
  const spec = strainOf(id);
  b.className = 'chip' + (on ? ' on' : '');
  b.replaceChildren();
  const sw = document.createElement('i');
  sw.style.background = budHex(spec.bud[0]);
  b.append(sw, document.createTextNode(`${spec.short} ${state.seeds[id] | 0}`));
}

function setStrainBar(on) {
  const el = $('strains');
  if (!on) {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');
  const pick = STRAINS[state.strainPick] ? state.strainPick : 'bd';
  if (el.dataset.pick === pick && el.childElementCount === STRAIN_IDS.length) {
    STRAIN_IDS.forEach((id, i) => fillChip(el.children[i], id, id === pick));
    return;
  }
  el.dataset.pick = pick;
  el.replaceChildren();
  for (const id of STRAIN_IDS) {
    const b = document.createElement('button');
    b.type = 'button';
    fillChip(b, id, id === pick);
    b.dataset.strain = id;
    b.addEventListener('pointerdown', (e) => {
      swallow(e);
      state.strainPick = id;
      el.dataset.pick = '';
      setStrainBar(true);
      markDirty();
      updateHud();
    });
    el.append(b);
  }
}

function geneticsTraitLine(id) {
  const spec = strainOf(id);
  return `${spec.short}  FLOWER ${Math.round(spec.flower * 100)}% · VEG ${Math.round(spec.veg * 100)}% · SIZE ${Math.round(spec.stature * 100)}% · FROST ${Math.round(spec.frost * 100)}%`;
}

function renderBreeding() {
  const a = $('breed-parent-a');
  const b = $('breed-parent-b');
  const previousA = a.value;
  const previousB = b.value;
  const library = state.genetics.filter((id) => !!STRAINS[id]);
  for (const select of [a, b]) {
    select.replaceChildren();
    if (!library.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'NO GENETICS READ YET';
      select.append(option);
      continue;
    }
    for (const id of library) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = strainOf(id).name;
      select.append(option);
    }
  }
  if (library.includes(previousA)) a.value = previousA;
  else if (library[0]) a.value = library[0];
  if (library.includes(previousB)) b.value = previousB;
  else if (library[1]) b.value = library[1];
  else if (library[0]) b.value = library[0];
  updateBreedingPreview();
}

function updateBreedingPreview() {
  const a = $('breed-parent-a').value;
  const b = $('breed-parent-b').value;
  const valid = !!a && !!b && a !== b && !!STRAINS[a] && !!STRAINS[b];
  $('breed-parent-a-readout').textContent = a ? geneticsTraitLine(a) : 'HARVEST A PLANT TO READ ITS GENETICS';
  $('breed-parent-b-readout').textContent = b ? geneticsTraitLine(b) : 'A SECOND DISTINCT GENETIC READING IS REQUIRED';
  const preview = $('breed-offspring-readout');
  if (valid) {
    const parentA = strainOf(a);
    const parentB = strainOf(b);
    const pct = (key) => Math.round(((parentA[key] + parentB[key]) / 2) * 100);
    preview.textContent = `OFFSPRING PREVIEW  FLOWER ${pct('flower')}% · VEG ${pct('veg')}% · SIZE ${pct('stature')}% · FROST ${pct('frost')}% · FINISH ${((parentA.weeks + parentB.weeks) / 2).toFixed(1)} WK`;
  } else preview.textContent = 'CHOOSE TWO DISTINCT READINGS TO PREVIEW THEIR BLENDED TRAITS.';
  const button = $('btn-breed-cross');
  button.disabled = !valid;
  $('breed-status').textContent = state.genetics.length < 2
    ? 'HARVEST TWO DIFFERENT CULTIVARS TO BUILD YOUR GENETICS LIBRARY.'
    : valid ? 'READY TO CROSS. OFFSPRING INHERITS BLENDED PARENT TRAITS.' : 'CHOOSE TWO DIFFERENT PARENTS.';
}

function crossGenetics() {
  const a = $('breed-parent-a').value;
  const b = $('breed-parent-b').value;
  if (!a || !b || a === b) return toast('CHOOSE TWO DIFFERENT PARENTS');
  const hybrid = createHybridStrain(a, b);
  if (!hybrid) return toast('COULD NOT CREATE THAT CROSS');
  state.hybrids = hybridDefinitions();
  state.seeds[hybrid.id] = (state.seeds[hybrid.id] | 0) + 1;
  state.strainPick = hybrid.id;
  $('breed-status').textContent = `NEW CROSS: ${hybrid.name}. ONE TRIAL SEED ADDED TO YOUR BAG.`;
  toast(`${hybrid.short} HYBRID CREATED — PLANT THE TRIAL SEED IN A BREEDING POT`, 'good');
  addReputation(24, 'NEW HYBRID');
  updateHud();
  markDirty();
}

function openBreeding() {
  if (state.mode !== 'play') return true;
  if (!world.house.vegCenter) return tryUnlock('vegCenter', UNLOCK.vegCenter, 'BREEDING LAB');
  state.mode = 'breeding';
  P.cool = 0.25;
  $('breeding').classList.remove('hidden');
  $('touch').classList.add('hidden');
  prompt.style.display = 'none';
  renderBreeding();
  $('breed-parent-a')?.focus({ preventScroll: true });
  return true;
}

function closeBreeding() {
  if (state.mode !== 'breeding') return;
  $('breeding').classList.add('hidden');
  state.mode = 'play';
  if (touchUI) $('touch').classList.remove('hidden');
}

function bindBreeding() {
  $('btn-breeding-close').addEventListener('click', (e) => {
    swallow(e);
    closeBreeding();
  });
  $('btn-breed-cross').addEventListener('click', (e) => {
    swallow(e);
    crossGenetics();
  });
  $('breed-parent-a').addEventListener('change', updateBreedingPreview);
  $('breed-parent-b').addEventListener('change', updateBreedingPreview);
}

let supply = SUPPLIES[0];
let packs = 1;
const thumbnails = new Map();

function stockFor(item) {
  if (item.kind === 'seed') return state.seeds[item.strain] || 0;
  return item.kind === 'nutrient' ? state.nutrients : state.cubes;
}

// Render each stock item once with the bag camera. Reuse the result across visits.
function supplyArt(item) {
  if (thumbnails.has(item.id)) return thumbnails.get(item.id);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ICON_SIZE;
  const geo = item.kind === 'seed' ? cannabisSeedGeo(item.strain) : item.kind === 'nutrient' ? feedGeo : cubeGeo;
  renderItem(ensureBagView(), {geo,material:voxelMaterial,ctx:canvas.getContext('2d'),frame:iconFrame(geo,1.02)},0.24);
  thumbnails.set(item.id,canvas);
  return canvas;
}

function updateQuote() {
  const quote = supplyQuote(supply, packs, state.mota);
  const label = supply.kind === 'seed' ? 'seed' : supply.kind === 'cube' ? 'cube' : 'bottle';
  $('shop-mota').textContent = String(state.mota | 0);
  $('shop-selection').firstElementChild.textContent = supply.name;
  $('shop-selection').lastElementChild.textContent = quote.units+' '+label+(quote.units === 1 ? '' : 's')+' · '+quote.cost+' MOTA';
  $('pack-count').textContent = String(packs);
  $('shop-less').disabled = packs <= 1;
  $('shop-more').disabled = packs >= 99 || quote.cost + supply.cost > state.mota;
  const pay = $('shop-pay');
  pay.disabled = quote.shortfall > 0;
  pay.textContent = quote.shortfall ? 'NEED '+quote.shortfall+' MORE MOTA' : 'BUY · '+quote.cost+' MOTA';
  pay.setAttribute('aria-label',pay.textContent+' · '+supply.name+' ×'+quote.units);
  for (const card of $('shop-rows').children) card.setAttribute('aria-pressed',String(card.dataset.item === supply.id));
}

function renderShop() {
  const category = supply.kind === 'seed' ? 'seed' : 'gear';
  for (const tab of $('shop').querySelectorAll('[data-category]')) tab.setAttribute('aria-pressed',String(tab.dataset.category === category));
  const root = $('shop-rows');
  const top = root.scrollTop;
  root.replaceChildren();
  for (const item of SUPPLIES) {
    if ((item.kind === 'seed') !== (category === 'seed')) continue;
    const card = document.createElement('button');
    card.type = 'button';
    card.dataset.item = item.id;
    card.style.setProperty('--tint',item.kind === 'seed' ? budHex(strainOf(item.strain).bud[0]) : '#94dbcc');
    const art = document.createElement('span');
    art.className = 'stock-art';
    art.append(supplyArt(item));
    const copy = document.createElement('span');
    copy.className = 'stock-copy';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const detail = document.createElement('span');
    detail.textContent = item.detail;
    const stock = document.createElement('small');
    stock.textContent = stockFor(item)+' in bag';
    const price = document.createElement('b');
    price.textContent = item.cost+' MOTA';
    stock.append(price);
    copy.append(name,detail,stock);
    card.append(art,copy);
    root.append(card);
  }
  root.scrollTop = top;
  updateQuote();
}

function openShop() {
  if (state.mode !== 'play') return true;
  state.mode = 'shop';
  P.cool = 0.25;
  packs = 1;
  $('receipt').textContent = '';
  $('shop').classList.remove('hidden');
  $('touch').classList.add('hidden');
  prompt.style.display = 'none';
  renderShop();
  $('shop-rows').querySelector('[aria-pressed=true]')?.focus();
  return true;
}

function closeShop() {
  if (state.mode !== 'shop') return;
  if (market.open) market.close();
  $('shop').classList.add('hidden');
  state.mode = 'play';
  if (touchUI) $('touch').classList.remove('hidden');
}

function buySupply(id, quantity = 1) {
  const item = SUPPLIES.find(s => s.id === id);
  if (!item || state.mode !== 'shop' || market.open) return false;
  const quote = supplyQuote(item,quantity,state.mota);
  if (!quote || quote.shortfall) return false;
  state.mota -= quote.cost;
  if (item.kind === 'seed') state.seeds[item.strain] = stockFor(item) + quote.units;
  else if (item.kind === 'nutrient') state.nutrients += quote.units;
  else state.cubes += quote.units;
  $('receipt').textContent = item.name+' ×'+quote.units+' BOUGHT · '+state.mota+' MOTA LEFT';
  packs = 1;
  updateHud();
  renderShop();
  markDirty();
  return true;
}

function bindShop() {
  $('btn-shop-close').addEventListener('click', (e) => {
    swallow(e);
    closeShop();
  });
  $('shop').addEventListener('keydown',e => {
    if (e.key !== 'Tab') return;
    const buttons = [...$('shop').querySelectorAll('button:not(:disabled)')];
    const edge = e.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === edge) {
      e.preventDefault();
      (e.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  });
  $('shop').addEventListener('click',e => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled || state.mode !== 'shop') return;
    if (btn.dataset.category) {
      supply = SUPPLIES.find(s => (s.kind === 'seed') === (btn.dataset.category === 'seed'));
      packs = 1;
      renderShop();
      $('shop-rows').scrollTop = 0;
    } else if (btn.dataset.item) {
      supply = SUPPLIES.find(s => s.id === btn.dataset.item);
      packs = 1;
    } else if (btn.id === 'shop-pay') {
      buySupply(supply.id,packs);
      return;
    } else if (btn.id === 'shop-less') packs--;
    else if (btn.id === 'shop-more') packs++;
    else return;
    $('receipt').textContent = '';
    updateQuote();
  });
}

function bindDress() {
  const open = (e) => {
    swallow(e);
    if (state.mode === 'dress') closeDress();
    else openDress();
  };
  $('btn-character').addEventListener('click', open);
  $('btn-you').addEventListener('click', open);
  $('btn-inv').addEventListener('click', (e) => {
    swallow(e);
    if (state.mode !== 'play') return;
    setInv($('inv').classList.contains('hidden'));
  });
  $('strain-now').addEventListener('click', (e) => {
    swallow(e);
    if (state.mode !== 'play') return;
    const i = Math.max(0, STRAIN_IDS.indexOf(state.strainPick));
    state.strainPick = STRAIN_IDS[(i + 1) % STRAIN_IDS.length];
    markDirty();
    updateHud();
  });
  const helpBtn = (e) => {
    swallow(e);
    if (state.mode !== 'play') return;
    toggleHelp();
  };
  $('bag-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-bag-filter]');
    if (!btn) return;
    const next = btn.dataset.bagFilter;
    if (!['all', 'seeds', 'harvest', 'supplies'].includes(next) || next === bagFilter) return;
    bagFilter = next;
    $('bag-grid').dataset.sig = '';
    for (const filter of $('bag-filters').querySelectorAll('button[data-bag-filter]')) {
      const active = filter === btn;
      filter.setAttribute('aria-pressed', active ? 'true' : 'false');
      filter.classList.toggle('on', active);
    }
    paintBag(state.strainPick);
  });
  $('weather').addEventListener('click', (e) => {
    swallow(e);
    const panel = $('weather-forecast');
    const open = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !open);
    $('weather').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { setInv(false); renderWeatherForecast(); }
  });
  $('weather-forecast-close').addEventListener('click', (e) => {
    swallow(e);
    $('weather-forecast').classList.add('hidden');
    $('weather').setAttribute('aria-expanded', 'false');
    $('weather').focus({ preventScroll: true });
  });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('#weather-forecast, #weather')) {
      $('weather-forecast')?.classList.add('hidden');
      $('weather')?.setAttribute('aria-expanded', 'false');
    }
  });
  for (const [id,verb] of [['rack-pin','JAR'],['shelf-pin','BURP']]) {
    $(id).addEventListener('click',e => {
      swallow(e);
      trackTask(trackedVerb === verb ? '' : verb);
      e.currentTarget.blur();
    });
  }
  $('route').addEventListener('click', () => trackTask(''));
  $('bag-close').addEventListener('click', () => setInv(false));
  $('tasks-toggle').addEventListener('click', () => {
    setInv(false);
    setTasksOpen(!tasksOpen);
  });
  $('btn-league')?.addEventListener('click', () => {
    const panel = $('league-panel');
    const open = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !open);
    $('btn-league').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { setInv(false); renderGrowerLeague(); }
  });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('#league-panel, #btn-league')) {
      $('league-panel')?.classList.add('hidden');
      $('btn-league')?.setAttribute('aria-expanded', 'false');
    }
  });
  addEventListener('pointerdown', (e) => {
    if (tasksOpen && !e.target.closest?.('#tasks')) setTasksOpen(false);
  });
  $('btn-help-hud').addEventListener('click', helpBtn);
  $('btn-help-close').addEventListener('click', helpBtn);
  $('btn-dress-done').addEventListener('click', (e) => {
    swallow(e);
    closeDress();
  });
  $('btn-new').addEventListener('click', (e) => {
    swallow(e);
    armReset($('btn-new'));
  });
  $('btn-dress-new').addEventListener('click', (e) => {
    swallow(e);
    armReset($('btn-dress-new'));
  });
  $('dress-rows').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-k]');
    if (!btn) return;
    swallow(e);
    cycleLook(btn.dataset.k, Number(btn.dataset.d) || 1);
  });
}

/* -------------------------------------------------------------------- boot */
function boot() {
  const save = loadSave();
  canSave = !!save;
  world = buildWorld();
  scene.add(world.group);
  player = createPlayer(save?.look);
  state.look = player.getLook();
  scene.add(player.root);
  particles = new Particles(scene);
  butterflies = new Butterflies(scene);
  fireflies = new Fireflies(scene, coarse ? 8 : 16);
  buildMarker();
  initSlots();
  initWarehouse();
  buildBadges();
  spawnTokens();
  if (save) applySave(save);
  resize();
  addEventListener('resize', resize);
  visualViewport?.addEventListener('resize', resize);
  addEventListener('fullscreenchange', resize);
  addEventListener('webkitfullscreenchange', resize);
  const askFullscreen = (e) => {
    const playing = state.mode === 'play' || state.mode === 'shop' || state.mode === 'dress' || state.mode === 'settings' || state.mode === 'breeding' || state.mode === 'enterprise';
    if (playing) enterFullscreen();
  };
  addEventListener('pointerdown', askFullscreen, true);
  addEventListener('touchend', askFullscreen, true);
  addEventListener('orientationchange', () => setTimeout(resize, 120));
  $('welcome-close')?.addEventListener('click', closeQuickStart);
  $('welcome-help')?.addEventListener('click', () => {
    closeQuickStart();
    toggleHelp(true);
  });
  $('welcome')?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeQuickStart();
      return;
    }
    if (e.key !== 'Tab') return;
    const panel = $('welcome');
    const focusable = [...panel.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  $('btn-guide-open')?.addEventListener('click', showQuickStart);
  bindTouch();
  bindDress();
  bindShop();
  bindMarket();
  bindEnterprise();
  bindBreeding();
  bindWallet();
  setTouchUI(shouldTouch());
  const syncInputLayout = () => setTouchUI(shouldTouch());
  matchMedia('(max-width: 820px)').addEventListener('change', syncInputLayout);
  matchMedia('(pointer: coarse)').addEventListener('change', syncInputLayout);
  state.mode = 'title';
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    flushSave();
    flushCloud();
  });
  addEventListener('pagehide', () => {
    flushSave();
    flushCloud();
  });
  window.__mm = { scene, renderer, state, cam, P, slotsData, whData, world, camera, player, startGame, act, setStage, plantMeshes, whMeshes, stick, openDress, closeDress, openShop, closeShop, openEnterprise, closeEnterprise, loadSponsoredCampaign, buySupply, newGrow, flushSave, loadSave, onWallet, openSettings, closeSettings, get day() { return dayClock; }, set day(v) { dayClock = v; } };
  void openAccount();
}

async function openAccount() {
  const session = readAccountSession();
  if (session) await applyWallet(session);
  else refreshWalletUi();
  refreshTitle();
  updateHud();
  if (isAdultAttested()) void loadSponsoredCampaign();
  $('loading').classList.add('gone');
  if (params.has('autostart')) startGame();
  else if (session?.provider === 'email' && !session.wallet && params.get('klever') === '1' && !promptIsCooling()) {
    // The wallet browser opened this page. Ask once for the connection.
    setTimeout(() => onWallet(true), 600);
  }
}

requestAnimationFrame(() => setTimeout(boot, 30));
requestAnimationFrame(frame);
void SLOT_OFFSETS;
