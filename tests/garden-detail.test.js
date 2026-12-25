import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color } from 'three';
import { buildBed, buildSoilPatch, buildGnome, barrelSurface, SLOT_OFFSETS } from '../src/world.js';
import { PVS } from '../src/plants.js';
import { gardenFlowers, tintSoil } from '../src/garden.js';
import { seasonalLandscape } from '../src/countryside.js';

test('all four planting hollows meet the original stem height and clear the rails', () => {
  const model = buildBed(), patch = buildSoilPatch();
  const bounds = patch.buildGrounded(PVS).boundingBox;
  for (const [x,z] of SLOT_OFFSETS) {
    const i = Math.floor(x*16), k = Math.floor(z*16);
    assert.ok(model.has(i,6,k) && !model.has(i,7,k));
    assert.ok(Math.abs(x)+bounds.max.x < 35/16);
    assert.ok(Math.abs(z)+bounds.max.z < 33/16);
  }
  for (const x of [-1,0]) for (const z of [-1,0]) {
    assert.ok(patch.has(x,1,z) && !patch.has(x,2,z));
    assert.equal(PVS*2,0.1);
  }
});

test('grounded bed meshes omit only the underside at soil level', () => {
  for (const model of [buildBed(),buildSoilPatch()]) {
    const full = model.build(1), reduced = model.buildGrounded(1);
    const { normal, position } = full.attributes;
    let below = 0;
    for (let i=0; i<normal.count; i++) {
      if (normal.getY(i) === -1 && position.getY(i) === 0) below++;
    }
    assert.ok(below > 0);
    assert.equal(reduced.attributes.position.count, position.count - below);
    assert.ok(reduced.boundingBox.equals(full.boundingBox));
  }
});

test('soil darkens continuously through wet, thirsty and dry states and clears on harvest', () => {
  const color = new Color();
  let last = Infinity;
  for (const value of [0,0.1,0.35,0.5,0.7,0.9,1]) {
    const current = tintSoil(color,'growing',value,0,0.2);
    assert.equal(current,value);
    assert.ok(color.r < last);
    last = color.r;
  }
  const partial = tintSoil(color,'ripening',1,0,0.05);
  assert.ok(partial > 0 && partial < 1);
  assert.equal(tintSoil(color,'empty',1,partial,0.01),0);
  assert.deepEqual(color.toArray(),[1,1,1]);
});

test('rain ripples and meadow sway follow the same weather without moving roots', () => {
  const palette = seasonalLandscape();
  const grass = gardenFlowers([{ x:0,y:0.75,z:0,tint:0xffab82,size:0.22 }],
    [{ x:2,z:0,size:0.19 }],palette.rain);
  const { position,rootHeight } = grass.geometry.attributes;
  assert.equal(rootHeight.count,position.count);
  assert.equal(rootHeight.getX(0),0.75);
  assert.equal(rootHeight.getX(position.count-1),0);
  const { surface,clock } = barrelSurface(palette.rain);
  const bind = mesh => {
    const shader = { vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>',uniforms:{} };
    mesh.material.onBeforeCompile(shader);
    return shader.uniforms;
  };
  const waves = bind(surface), wind = bind(grass);
  assert.equal(waves.drops,wind.gardenRain);
  palette.update('spring',true);
  assert.equal(waves.drops.value,1);
  clock.value = 14;
  assert.equal(waves.poolTime.value,14);
  palette.update('spring',false);
  assert.equal(waves.drops.value,0);
});

test('lantern glass sits inside its frame with no overlapping voxels', () => {
  const { figure,glass } = buildGnome();
  assert.ok(glass.size > 0);
  for (const key of glass.v.keys()) assert.ok(!figure.v.has(key));
  assert.ok(figure.has(-12,3,7) && figure.has(-12,9,7));
});
