import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Group, Raycaster, Vector3 } from 'three';
import { gardenFlowers } from '../src/garden.js';
import { harvestGeometry, plantGeometry } from '../src/living-plant.js';
import { STRAIN_IDS, registerHybridStrain, clearHybridStrains } from '../src/strains.js';
import { placeSpigots, porchCat } from '../src/dressing.js';
import { buildHouseDoor } from '../src/estate.js';
import { BEDS, BED_SIZE, greenhousePanes, cureJarGeometry } from '../src/world.js';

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

test('the detailed door keeps the original hinge, opening and moving glass', () => {
  const door = buildHouseDoor();
  const { min, max } = door.build(1/16).boundingBox;
  assert.equal(min.x, 0);
  assert.equal(min.y, 0);
  assert.equal(max.x, 18/8);
  assert.equal(max.y, 26/8);
  for (let x = 5; x < 31; x++) for (let y = 26; y < 47; y++) {
    assert.ok(door.has(x, y, 3));
  }
});

test('the porch cat moves its head and tail while its paws stay on the cushion', () => {
  const { root, update } = porchCat();
  assert.equal(root.geometry.boundingBox.min.y, 0);
  const [head, tail] = root.children;
  const parts = root.children.map(part => part.geometry);
  update(0);
  const look = head.rotation.y, curl = tail.rotation.z;
  update(1);
  assert.notEqual(head.rotation.y, look);
  assert.notEqual(tail.rotation.z, curl);
  assert.equal(root.position.y, 0);
  root.children.forEach((part, i) => assert.equal(part.geometry, parts[i]));
});

test('all six nozzles face their own beds and water originates at the tip', () => {
  const group = new Group(), colliders = [];
  const taps = BEDS.map(({ x, z }) => ({ x, z }));
  placeSpigots(group, colliders, taps);
  assert.equal(colliders.length, 6);
  assert.equal(group.children.length, taps.length);
  taps.forEach(({ x, z, bed, outlet }, i) => {
    const mesh = group.children[i];
    assert.equal(mesh.geometry, group.children[0].geometry);
    assert.equal(bed, i);
    assert.equal(Math.abs(x - BEDS[i].x), 3.25);
    assert.equal(z, BEDS[i].z);
    assert.ok(Math.abs(outlet.z - z) < 1e-6);
    assert.ok(Math.abs(outlet.x - BEDS[i].x) < BED_SIZE.w/2);
    const local = mesh.worldToLocal(outlet.clone());
    assert.ok(Math.abs(local.z - mesh.geometry.boundingBox.max.z) < 1e-6);
    assert.ok(Math.abs(local.x) < 1e-6);
    assert.ok(local.y > 0.75);
  });
});
