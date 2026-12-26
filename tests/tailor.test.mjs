import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { assembleUniform, cutPanel, recolorUniform } from '../src/entities/tailor.js';

test('elliptic panels shade outward, close at the seam and darken recessed fabric', () => {
  const g = cutPanel([
    [-0.18, 0.15, 0.12, 0, 0.6],
    [0, 0.22, 0.16],
    [0.09, 0.2, 0.15],
  ]);
  const { normal, position, shade } = g.attributes;
  const p = new T.Vector3(),
    n = new T.Vector3();
  for (let j = 0; j < normal.count; j++) {
    p.fromBufferAttribute(position, j).setY(0);
    n.fromBufferAttribute(normal, j);
    assert.ok(n.dot(p) > 0);
    assert.ok(Math.abs(n.length() - 1) < 1e-5);
    assert.ok(shade.getX(j) > 0.5 && shade.getX(j) <= 1);
  }
  assert.ok(p.fromBufferAttribute(normal, 0).distanceTo(n.fromBufferAttribute(normal, 20)) < 1e-6);
});

function outfit() {
  const root = new T.Group(),
    pelvis = new T.Group(),
    wrist = new T.Group(),
    prop = new T.Group();
  root.add(pelvis);
  pelvis.add(wrist);
  root.position.set(8, 6, 4);
  pelvis.position.set(0, 0.1, 0);
  wrist.position.set(0.35, 0.4, 0);
  wrist.rotation.z = 1.14;
  const leather = new T.MeshStandardMaterial({ color: 0x664129, roughness: 0.74 });
  const brass = new T.MeshStandardMaterial({ color: 0xeec170, roughness: 0.24, metalness: 0.83 });
  const belt = new T.Mesh(new T.BoxGeometry(0.3, 0.047, 0.25), leather);
  const cuff = new T.Mesh(new T.CylinderGeometry(0.052, 0.043, 0.092, 10), brass);
  const gun = new T.Mesh(new T.BoxGeometry(0.1, 0.15, 0.12), brass);
  pelvis.add(belt);
  wrist.add(cuff);
  cuff.add(gun);
  wrist.add(prop);
  cuff.position.set(0, -0.09, 0.02);
  gun.position.set(0.057, 0.04, 0.08);
  const model = { root, pelvis, ownedGeos: [belt.geometry, cuff.geometry, gun.geometry], ownedMats: [] };
  root.updateMatrixWorld();
  const pistol = gun.getWorldPosition(new T.Vector3());
  const uniform = assembleUniform(model, new Set([gun, prop]));
  recolorUniform(uniform);
  return { model, uniform, gun, leather, wrist, pistol };
}

test('one skinned mesh follows independent joints without applying the root twice', () => {
  const { model, uniform, gun, wrist, pistol } = outfit();
  const { mesh } = uniform;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  model.root.updateMatrixWorld(true);
  assert.equal(mesh.skeleton.bones.length, 2);
  assert.equal(mesh.parent, model.pelvis);
  assert.equal(gun.parent, wrist);
  assert.ok(gun.getWorldPosition(new T.Vector3()).distanceTo(pistol) < 1e-6);
  assert.equal(model.ownedGeos.length, 2);
  for (let k = 0; k < 3; k++) {
    wrist.rotation.y += 0.73;
    model.root.rotation.y += 0.3;
    model.root.position.x -= 2.2;
    model.root.updateMatrixWorld(true);
    for (let i = 0; i < position.count; i++) {
      const joint = mesh.skeleton.bones[skinIndex.getX(i)];
      const point = mesh.getVertexPosition(i, new T.Vector3()).applyMatrix4(mesh.matrixWorld);
      const expected = new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(joint.matrixWorld);
      assert.ok(point.distanceTo(expected) < 1e-5);
      assert.equal(skinWeight.getX(i), 1);
    }
  }
});

test('tint edits preserve material response and the existing GPU buffers', () => {
  const { uniform, leather } = outfit();
  const { color, surface } = uniform.mesh.geometry.attributes;
  const buffer = color.array,
    old = buffer.slice();
  const weights = surface.array.slice(),
    version = color.version;
  leather.color.set(0xffffff);
  recolorUniform(uniform);
  assert.ok(color.version > version);
  assert.equal(color.array, buffer);
  assert.notDeepEqual(buffer, old);
  assert.deepEqual(surface.array, weights);
  for (const { start, end, mat } of uniform.tints) {
    for (let i = start; i < end; i++) {
      assert.ok(Math.abs(surface.getX(i) - mat.roughness) < 0.003);
      assert.ok(Math.abs(surface.getY(i) - mat.metalness) < 0.003);
      assert.ok(Math.abs(color.getX(i) - mat.color.r) < 0.003);
    }
  }
});
