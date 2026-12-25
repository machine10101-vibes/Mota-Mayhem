import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderScale } from '../src/display.js';
import { VoxelModel } from '../src/voxel.js';
import { createPlayer } from '../src/character.js';
import { STRAIN_IDS, registerHybridStrain, clearHybridStrains } from '../src/strains.js';
import { plantGeometry, plantMesh } from '../src/living-plant.js';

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

test('every strain grows through five grounded, progressively taller meshes', () => {
  for (const id of STRAIN_IDS) {
    let height = 0;
    for (let stage = 0; stage <= 4; stage++) {
      const geo = plantGeometry(stage, id);
      assert.ok(geo.boundingBox.max.y > height);
      height = geo.boundingBox.max.y;
      assert.ok(Math.abs(geo.boundingBox.min.y) < 0.01);
      assert.ok(Number.isFinite(geo.boundingSphere.radius) && geo.boundingSphere.radius > 0);
      const { position, color, normal, uv } = geo.attributes;
      assert.ok(geo.index.array.every(i => i < position.count));
      for (const attribute of [color, normal, uv]) {
        assert.equal(attribute.count, position.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      assert.equal(!!geo.userData.frost, stage === 4);
      assert.ok(geo.index.count / 3 < 65000);
    }
  }
});

test('mature frost stays attached to vertices of its own flower clusters', () => {
  const geo = plantGeometry(4, 'gg');
  const keys = (attr) => Array.from({ length: attr.count }, (_, i) =>
    [attr.getX(i), attr.getY(i), attr.getZ(i)].join(','));
  const surface = new Set(keys(geo.attributes.position));
  const frost = keys(geo.userData.frost.attributes.position);
  assert.ok(frost.length > 0);
  assert.ok(frost.every(p => surface.has(p)));
});

test('identical plants share geometry and each canopy change alters its shape', () => {
  const full = plantMesh(4, 'bd');
  const topped = plantGeometry(4, 'bd', { topped: true });
  const spread = plantGeometry(4, 'bd', { topped: true, trained: true });
  const trimmed = plantGeometry(4, 'bd', { topped: true, trained: true, lollipop: true });
  assert.equal(plantGeometry(4, 'bd', { water: 0.2 }), full.geometry);
  assert.ok(topped.boundingBox.max.y < full.geometry.boundingBox.max.y);
  const width = g => g.boundingBox.max.x - g.boundingBox.min.x;
  assert.ok(width(spread) > width(topped));
  assert.ok(trimmed.index.count < spread.index.count);
  assert.equal(trimmed.boundingBox.max.y, spread.boundingBox.max.y);
  assert.ok(full.castShadow && full.receiveShadow && full.material.map.generateMipmaps);
});

test('restoring a hybrid under a reused save ID refreshes its flower palette', (t) => {
  t.after(clearHybridStrains);
  registerHybridStrain({ id: 'hyb1', parents: ['bd', 'gg'] });
  const first = plantGeometry(4, 'hyb1');
  registerHybridStrain({ id: 'hyb1', parents: ['bd', 'gg'], bud: [0x9112a3, 0x632561, 0xef84de] });
  const restored = plantGeometry(4, 'hyb1');
  assert.notEqual(first, restored);
  assert.deepEqual(first.attributes.position.array, restored.attributes.position.array);
  assert.notDeepEqual(first.attributes.color.array, restored.attributes.color.array);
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
