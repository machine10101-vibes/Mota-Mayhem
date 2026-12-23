import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderScale } from '../src/display.js';
import { VoxelModel } from '../src/voxel.js';
import { createPlayer } from '../src/character.js';
import { buildPlant, PLANT_VS } from '../src/plants.js';

test('automatic detail supersamples the desktop and respects touch and 4K limits', () => {
  assert.equal(renderScale(1600, 900, 1, false, 0), 1.25);
  assert.equal(renderScale(3840, 2160, 1, false, 1), 1);
  assert.equal(renderScale(860, 390, 3, true, 0), 2.25);
  const tablet = renderScale(1280, 800, 3, true, 0);
  assert.ok(tablet > 1 && tablet ** 2 * 1280 * 800 <= 1_800_001);
  assert.equal(renderScale(800, 1280, 3, true, 0), tablet);
  for (let scale = 2; scale <= 5; scale++) assert.equal(renderScale(860, 390, 3, true, scale), 1);
});

test('packed voxel attributes retain unit normals, linear colours and hidden-face removal', () => {
  const model = new VoxelModel();
  model.box(0, 0, 0, 2, 1, 1, 0x80ff00, 0);
  const geo = model.build(0.5);
  const { normal, color } = geo.attributes;
  assert.equal(geo.index.count, 60);
  for (let i = 0; i < normal.count; i++) {
    assert.equal(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)), 1);
    assert.ok(Math.abs(color.getX(i) - 0.21586) < 0.00001);
    assert.equal(color.getY(i), 1);
    assert.equal(color.getZ(i), 0);
  }
  geo.dispose();
});

test('all growth stages produce finite bounds and valid geometry indices', () => {
  for (let stage = 0; stage <= 4; stage++) {
    const geo = buildPlant(stage, 'gdp').build(PLANT_VS);
    assert.ok(Number.isFinite(geo.boundingSphere.radius) && geo.boundingSphere.radius > 0);
    assert.ok(geo.index.array.every(i => i < geo.attributes.position.count));
    geo.dispose();
  }
});

test('farmer details stay attached across outfit changes and watering', () => {
  const player = createPlayer();
  const count = player.head.children.length;
  player.setLook({ hat: 'green' });
  player.playAction('water');
  player.update(0.16, 0);
  assert.equal(player.head.children.length, count);
  player.root.updateMatrixWorld();
  player.root.traverse(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite)));
});
