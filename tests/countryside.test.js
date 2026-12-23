import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { voxelMaterial } from '../src/voxel.js';
import { seasonalLandscape, addCountryside, creekAt, creekWidth, precipitation } from '../src/countryside.js';
import { weatherEffect } from '../src/weather-fx.js';
import { campfire } from '../src/dressing.js';
import { buildStandModel } from '../src/estate.js';
import { buildWheelbarrow, YARD } from '../src/world.js';

test('season changes affect the land and roof without recolouring shared assets', () => {
  const before = voxelMaterial.onBeforeCompile;
  const palette = seasonalLandscape();
  const bind = material => {
    const shader = { vertexShader: '#include <color_vertex>', uniforms: {} };
    material.onBeforeCompile(shader);
    return shader.uniforms;
  };
  const land = bind(palette.land), roof = bind(palette.roof);
  assert.equal(land.isLandscape.value, true);
  assert.equal(roof.isLandscape.value, false);
  for (const [index, season] of ['spring','summer','autumn','winter','spring'].entries()) {
    palette.update(season, index === 2);
    assert.equal(land.seasonPhase.value, index%4);
    assert.equal(roof.seasonPhase.value, index%4);
    assert.equal(land.rainLevel.value, index === 2 ? 1 : 0);
  }
  assert.equal(voxelMaterial.onBeforeCompile, before);
});

test('creek stays outside the playable yard and the deck spans both banks', () => {
  const group = new Group();
  const palette = seasonalLandscape();
  const animate = addCountryside(group, palette);
  const deck = group.children.find(mesh => mesh.material === palette.roof);
  deck.geometry.computeBoundingBox();
  const bounds = deck.geometry.boundingBox.clone().translate(deck.position);
  for (let x = -44; x <= 44; x += 0.125) {
    const near = creekAt(x) - creekWidth(x) - 0.32;
    const far = creekAt(x) + creekWidth(x) + 0.32;
    assert.ok(near > YARD.z);
    if (x >= bounds.min.x && x <= bounds.max.x) {
      assert.ok(bounds.min.z < near && bounds.max.z > far);
    }
  }
  const count = group.children.length;
  animate(123);
  assert.equal(group.children.length, count);
});

test('weather reuses one bounded mesh, with a smaller touch budget and no interior drops', () => {
  const desktop = precipitation(), touch = precipitation(true);
  for (const layer of [desktop,touch]) {
    const { mesh, update } = layer;
    assert.equal(mesh.visible, false);
    update(0, weatherEffect({ id: 'showers' }));
    const drizzle = mesh.count;
    update(1, weatherEffect({ id: 'snow' }));
    assert.ok(mesh.visible && mesh.count > 0);
    update(2, weatherEffect({ id: 'storm' }));
    assert.ok(mesh.count > drizzle && mesh.count <= mesh.instanceMatrix.count);
    for (let i = 0; i < mesh.count; i++) {
      const x = mesh.instanceMatrix.array[16*i+12], z = mesh.instanceMatrix.array[16*i+14];
      assert.ok(z >= -11 && (x < 12 || z > -2) && (x > -12 || z > -6));
    }
    update(3,weatherEffect({ id: 'clear' }));
    assert.equal(mesh.visible,false);
  }
  assert.ok(touch.mesh.count < desktop.mesh.count);
});

test('flames and sparks animate, go out in rain and relight in dry weather', () => {
  const { mesh, update } = campfire();
  const positions = mesh.instanceMatrix.array.slice();
  update(4,false);
  assert.notDeepEqual(mesh.instanceMatrix.array, positions);
  update(5,true);
  assert.equal(mesh.visible,false);
  update(6,false);
  assert.ok(mesh.visible && mesh.instanceMatrix.array.every(Number.isFinite));
});

test('wheelbarrow has both side walls and an axle, and the stand has a clear counter opening', () => {
  const wheel = buildWheelbarrow();
  for (const side of [-1,1]) {
    assert.ok(wheel.has(side*10,14,0));
    assert.ok(wheel.has(side*4,6,15));
  }
  const market = buildStandModel();
  assert.ok(market.has(0,15,1) && market.has(0,32,1));
  assert.equal(market.has(0,26,1),false);
});
