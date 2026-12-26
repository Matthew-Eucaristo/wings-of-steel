import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { batchRigidSurfaces } from '../src/entities/articulation.js';
import { engineer, animateEngineer } from '../src/entities/crew.js';
const part = (parent, geometry, material) => {
  const m = new T.Mesh(geometry, material);
  m.position.set(2, -1, 0.5);
  m.rotation.x = 1.28;
  m.scale.set(0.8, 0.79, 0.5);
  parent.add(m);
  return m;
};
test('joint batching preserves deformed vertex positions, original UVs and independent attachment visibility', () => {
  const body = new T.Group(),
    arm = new T.Group(),
    hand = new T.Group(),
    chest = new T.Group();
  const material = new T.MeshStandardMaterial();
  body.add(chest);
  chest.add(arm);
  arm.add(hand);
  const a = part(chest, new T.BoxGeometry(), material);
  const b = part(arm, new T.SphereGeometry(0.7, 9, 8), material);
  const knife = part(hand, new T.ConeGeometry(), material);
  const eye = part(chest, new T.CircleGeometry(), material);
  const shared = new T.CylinderGeometry();
  const belt = part(chest, shared, material);
  const helm = part(chest, shared, material);
  const uv = b.geometry.attributes.uv.array.slice();
  const bLocal = b.geometry.attributes.position.array.slice();
  b.updateMatrix();
  const mat = b.matrix.clone();
  const startOfArm = (g) =>
    g.geometry.attributes.skinIndex.array.findIndex((v, i) => i % 4 === 0 && g.skeleton.bones[v] === arm) / 4;
  const [group] = batchRigidSurfaces(body, new Set([eye]), new Set([hand]), new T.Sphere(new T.Vector3(), 10));
  assert.ok(group?.isSkinnedMesh && a.parent === null && b.parent === null);
  assert.equal(knife.parent, hand);
  assert.equal(eye.parent, chest);
  assert.equal(belt.parent, chest);
  assert.equal(helm.parent, chest);
  const offset = startOfArm(group);
  assert.ok(offset >= 0);
  assert.deepEqual(group.geometry.attributes.uv.array.slice(offset * 2, offset * 2 + uv.length), uv);
  body.position.set(-110, 17, 48);
  body.scale.setScalar(1.24);
  for (let i = 0; i < 6; i++) {
    arm.rotation.y = i * 0.76;
    arm.position.set(0.21, 1, i * 0.4);
    chest.rotation.z = -0.6 * i;
    body.updateMatrixWorld(true);
    for (let j = 0; j < bLocal.length; j += 9) {
      const a = new T.Vector3().fromArray(bLocal, j).applyMatrix4(mat).applyMatrix4(arm.matrixWorld);
      const rendered = group.getVertexPosition(offset + j / 3, new T.Vector3()).applyMatrix4(group.matrixWorld);
      assert.ok(a.distanceTo(rendered) < 0.00001);
    }
  }
});
test('sappers react to a pinned escort and line up at separate gate stations', () => {
  for (const hz of [24, 60, 144]) {
    const crew = Array.from({ length: 4 }, (_, i) =>
      Object.assign(engineer(i), { ox: i % 2 ? 2 : -2, oz: i > 1 ? 2 : -2 }),
    );
    for (let i = 0; i < hz * 3; i++)
      for (const fig of crew) {
        animateEngineer(fig, 1 / hz, i / hz, (10 * i) / hz, i >= hz && i < 2 * hz, i >= 2 * hz);
        if (i === hz - 1) assert.ok(fig.run > 0.98);
        if (i === 2 * hz - 1) assert.ok(fig.crouch > 0.98);
      }
    assert.ok(crew[0].work > 0.99);
    assert.ok(crew[0].root.position.distanceTo(crew[2].root.position) > 2);
  }
});
