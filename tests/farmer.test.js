import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPlayer } from '../src/character.js';

test('farmer boots land flat and clear the ground through walking, running and stopping', () => {
  const p = createPlayer();
  const boots = ['Left boot', 'Right boot'].map(name => p.root.getObjectByName(name));
  const box = new THREE.Box3();
  for (const speed of [1, 1.5, 0]) {
    let maxLift = 0;
    for (let frame = 0; frame < 90; frame++) {
      p.update(1/60, speed);
      p.root.updateMatrixWorld();
      const feet = boots.map(boot => box.setFromObject(boot, true).min.y);
      assert.ok(Math.abs(Math.min(...feet)) < 1e-6);
      maxLift = Math.max(maxLift, ...feet);
    }
    if (speed) assert.ok(maxLift > 0.08);
    else for (const boot of boots) assert.ok(Math.abs(box.setFromObject(boot, true).min.y) < 1e-6);
  }
});

test('water travels from the raised can to the world-space plot on a rotated, elevated floor', () => {
  const p = createPlayer();
  p.root.position.set(-2, 3, 9);
  p.root.rotation.y = Math.PI/2;
  const target = new THREE.Vector3(0, 3.25, 9);
  p.playAction('water', target);
  p.update(0.375, 0);
  const spray = p.root.getObjectByName('Water spray');
  assert.ok(spray.visible && spray.count === 36);
  const nozzle = p.root.getObjectByName('water').children[0].getWorldPosition(new THREE.Vector3());
  const points = Array.from({length: spray.count}, (_, i) => {
    const mat = new THREE.Matrix4();
    spray.getMatrixAt(i, mat);
    return spray.localToWorld(new THREE.Vector3().setFromMatrixPosition(mat));
  });
  assert.ok(points.some(pt => pt.distanceTo(nozzle) < 0.08));
  assert.ok(points.some(pt => pt.distanceTo(target) < 0.24));
  p.playAction('tap');
  p.update(0.375, 0);
  assert.equal(spray.visible, false);
  assert.equal(p.root.getObjectByName('water').visible, false);
});

test('tools swap without lingering, enter the soil at the blade tip and close at the cut', () => {
  const p = createPlayer();
  const tool = name => p.root.getObjectByName(name);
  const names = ['plant', 'water', 'harvest'];
  for (const kind of [...names, 'reach']) {
    p.playAction(kind);
    p.update(0.28, 0);
    p.root.updateMatrixWorld();
    for (const name of names) assert.equal(tool(name).visible, kind === name);
    if (kind === 'plant') {
      const y = new THREE.Box3().setFromObject(tool(kind), true).min.y;
      assert.ok(y > -0.04 && y < 0.04);
    }
    if (kind === 'harvest') {
      const blade = tool(kind).children[0];
      assert.ok(blade.rotation.x > 0.3);
      p.update(0.2, 0);
      assert.ok(blade.rotation.x < 0.02);
    }
  }
  p.update(1, 0);
  for (const name of names) assert.equal(tool(name).visible, false);
});

test('changing the preview outfit leaves the playing farmer and its rig intact', () => {
  const a = createPlayer({ skin: 'deep', hat: 'red' });
  const b = createPlayer();
  b.setLook({ skin: 'olive', hat: 'purple' });
  assert.equal(a.getLook().hat, 'red');
  assert.equal(b.getLook().skin, 'olive');
  a.playAction('water');
  a.setLook({ skin: 'fair', boots: 'black' });
  a.update(0.37, 0);
  assert.ok(a.root.getObjectByName('Water spray').visible);
});
