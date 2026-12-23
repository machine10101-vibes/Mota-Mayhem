import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Raycaster, Vector3 } from 'three';
import { gardenFlowers } from '../src/garden.js';
import { harvestGeometry, plantGeometry } from '../src/living-plant.js';
import { STRAIN_IDS, registerHybridStrain, clearHybridStrains } from '../src/strains.js';
import { greenhousePanes, cureJarGeometry } from '../src/world.js';

test('hanging flowers pivot at the cut stem and clear the floor at full scale', () => {
  for (const id of STRAIN_IDS) {
    const geo = harvestGeometry(id);
    assert.equal(geo, harvestGeometry(id));
    assert.ok(Math.abs(geo.boundingBox.max.y) < 1e-5);
    assert.ok(geo.boundingBox.min.y < -0.8);
    assert.ok(22 / 16 + 1.08 * geo.boundingBox.min.y > 3 / 16);
    assert.ok(geo.index.count / 3 < 7500);
    assert.equal(geo.attributes.uv.count, geo.attributes.position.count);
    assert.notEqual(geo, plantGeometry(4, id));
  }
});

test('new hybrid harvests preserve flower colours when a save reuses an ID', t => {
  t.after(clearHybridStrains);
  registerHybridStrain({ id: 'hyb8', parents: ['gg', 'gc'] });
  const first = harvestGeometry('hyb8');
  registerHybridStrain({ id: 'hyb8', parents: ['gg', 'gc'], bud: [0x631448, 0x632273, 0xd3a4c5] });
  const next = harvestGeometry('hyb8');
  assert.notDeepEqual(first.attributes.color.array, next.attributes.color.array);
  assert.notEqual(next, harvestGeometry('bd'));
});

test('greenhouse panes enclose both gables but leave the door clear', () => {
  const glass = greenhousePanes();
  assert.equal(glass.material.side, DoubleSide);
  assert.equal(glass.material.depthWrite, false);
  const hit = (x, y, z, dx, dy, dz) => new Raycaster(
    new Vector3(x,y,z), new Vector3(dx,dy,dz), 0, 2
  ).intersectObject(glass).length > 0;
  assert.equal(hit(0, 1.5, 4, 0, 0, -1), false);
  assert.ok(hit(1.7, 1.5, 4, 0, 0, -1));
  for (const side of [-1,1]) {
    assert.ok(hit(side * 4, 4.2, 0, -side, 0, 0));
    assert.ok(hit(0, 5.5, side, 0, -1, 0));
  }
});

test('jars fit adjacent shelf positions even at maximum pulse', () => {
  const geo = cureJarGeometry();
  assert.equal(geo.boundingBox.min.y, 0);
  assert.ok(geo.boundingBox.getSize(new Vector3()).z * 1.56 < 0.55);
  assert.equal(geo.attributes.color.count, geo.attributes.position.count);
  assert.ok(geo.attributes.normal.array.every(Number.isFinite));
});

test('garden flower placement is deterministic and batched', () => {
  const spots = [0, 1, 2].map(x => ({ x, y: 0, z: 2, size: 0.16, tint: 0xffad29 }));
  const a = gardenFlowers(spots), b = gardenFlowers(spots);
  assert.ok(a.isMesh && a.children.length === 0 && a.receiveShadow);
  assert.deepEqual(a.geometry.attributes.position.array, b.geometry.attributes.position.array);
  assert.ok(a.geometry.index.array.every(i => i < a.geometry.attributes.position.count));
});
