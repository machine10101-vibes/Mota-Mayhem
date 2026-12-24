import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VoxelModel } from '../src/voxel.js';
import { finishDownstairs, finishLoft } from '../src/interiors.js';
import { buildShed, buildShedInterior } from '../src/world.js';

test('shed front lifts away with no permanent wall across the entrance', () => {
  const { shell, front } = buildShed();
  assert.ok(front.has(3, 30, 115));
  assert.ok(front.has(-22, 44, 115));
  for (let y=3; y<44; y++) {
    for (let x=-36; x<-7; x++) {
      assert.ok(!front.has(x, y, 115));
      assert.ok(!shell.has(x, y, 115));
    }
    assert.ok(!shell.has(3, y, 115));
  }
  for (let z=-35; z<115; z++) {
    assert.ok(shell.has(0, 2, z));
    assert.ok(!shell.has(0, 3, z));
  }
});

test('all twelve jars have counter support and all twelve hooks have clear hanging space', () => {
  const { furniture, lit, beams, pegs } = buildShedInterior();
  for (const x of [-33,32]) for (const z of [54,63,72,80,89,98]) {
    for (let dx=-3; dx<=3; dx++) {
      assert.ok(furniture.has(x+dx, 9, z));
      for (let y=10; y<=29; y++) {
        assert.ok(!furniture.has(x+dx,y,z));
        assert.ok(!lit.has(x+dx,y,z));
      }
    }
  }
  assert.equal(beams.length*pegs.length, 12);
  for (const x of pegs) for (const z of beams) {
    assert.ok(furniture.has(x,22,z));
    for (let y=3;y<20;y++) for (let dz=-6;dz<=6;dz++) {
      assert.ok(!furniture.has(x,y,z+dz));
      assert.ok(!lit.has(x,y,z+dz));
    }
  }
});

test('house inlays stay flush with both floors and clear of the loft stairwell', () => {
  const down = new VoxelModel(), up = new VoxelModel();
  finishDownstairs(down, () => {});
  finishLoft(up, () => {});
  for (const [m,y,x] of [[down,12,-176],[down,12,176],[up,58,-173],[up,58,178]]) {
    for (let z=-329;z<-262;z++) {
      assert.ok(m.has(x,y-1,z));
      assert.ok(!m.has(x,y,z));
    }
  }
  for (let x=-256; x<-228; x++) for (let z=-306; z<-241; z++) assert.ok(!up.has(x,57,z));
});
