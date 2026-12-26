import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3, PerspectiveCamera } from 'three';
import { initTitanRagdoll, stepTitanRagdoll } from '../src/combat/anatomy.ts';
import { buildSentinel, disposeDetail, adjustDetail } from '../src/entities/distance.js';

function rig(scale = 1) {
  const joint = (parent, x = 0, y = 0, z = 0) => {
    const item = new Group();
    item.position.set(x, y, z);
    if (parent) parent.add(item);
    return item;
  };
  const root = joint(null);
  const body = joint(root);
  body.scale.setScalar(scale);
  const hips = joint(body, 0, 5.05),
    spine = joint(hips, 0, 0.15),
    chest = joint(spine, 0, 2.3);
  const neck = joint(chest, 0, 0.35),
    head = joint(neck, 0, 0.75);
  const shoulders = [-1, 1].map((side) => joint(chest, side * 1.02, 0));
  const elbows = shoulders.map((item) => joint(item, 0, -2));
  const wrists = elbows.map((item) => joint(item, 0, -1.85));
  const thighs = [-1, 1].map((side) => joint(hips, 0.5 * side, -0.05));
  const knees = thighs.map((item) => joint(item, 0, -2.45));
  const ankles = knees.map((item) => joint(item, 0, -2.35));
  return {
    root,
    body,
    hips,
    spine,
    chest,
    neck,
    head,
    shoulders,
    elbows,
    wrists,
    thighs,
    knees,
    ankles,
    s: scale,
    speed: 7,
    height: 10 * scale,
    type: 'normal',
    armCut: [0, 0],
    mat: { color: 0x9d824a },
    prop: { girth: 1, arm: 1, head: 1, belly: 0.35 },
    landings: 0,
    game: { onTitanFall: (t) => t.landings++ },
  };
}

for (const hz of [24, 60, 144]) {
  test('falls follow the strike and reach ground once at ' + hz + ' Hz', () => {
    for (const d of [new Vector3(1, 0, -1), new Vector3(-1, 2, 0.05), new Vector3(0, 1, 0)]) {
      const t = rig(hz === 60 ? 0.79 : 2.1);
      t.root.rotation.y = -1.7;
      if (hz === 144) {
        t.leapAir = true;
        t.leapVel = new Vector3(0, 13, 3);
        t.root.position.y = 8;
      }
      initTitanRagdoll(t, d);
      for (let i = 0; i < 4 * hz; i++) stepTitanRagdoll(t, 1 / hz);
      assert.equal(t.landings, 1);
      assert.equal(t.root.position.y, 0);
      assert.equal(t.ragdoll.settled, true);
      const h = t.head.getWorldPosition(new Vector3());
      assert.ok(h.y > 0 && h.y < t.height * 0.26);
      const axis = h.sub(t.root.position).setY(0).normalize();
      assert.ok(axis.dot(new Vector3(Math.sin(t.fallDir), 0, Math.cos(t.fallDir))) > 0.96);
    }
  });
}

test('distant mesh follows even hidden joints, with stable thresholds and no owned GPU resources left behind', () => {
  const t = rig(1.4);
  const m = (t.distanceMesh = buildSentinel(t));
  const camera = new PerspectiveCamera(90, 1, 0.01, 800);
  const v = new Vector3();
  const position = m.geometry.attributes.position;
  const check = (joint) => {
    const j = m.skeleton.bones.indexOf(joint);
    const i = m.geometry.attributes.skinIndex.array.findIndex((slot, k) => k % 4 === 0 && slot === j) / 4;
    assert.ok(i >= 0);
    t.root.updateMatrixWorld(true);
    const expected = new Vector3().fromBufferAttribute(position, i).applyMatrix4(joint.matrixWorld);
    m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
    assert.ok(expected.distanceTo(v) < 1e-5);
  };
  t.root.rotation.y = 2.2;
  t.root.position.set(-7, 4, 22);
  t.elbows[0].rotation.x = -1.4;
  t.head.rotation.y = -0.8;
  check(t.wrists[0]);
  check(t.head);
  const switchAt = (d) => {
    camera.position.copy(m.boundingSphere.center).applyMatrix4(t.root.matrixWorld);
    camera.position.z += d;
    adjustDetail(t, t.body, camera, 2, t.height, 4);
    assert.equal(m.visible, !t.body.visible);
    return m.visible;
  };
  assert.equal(switchAt(56), false);
  assert.equal(switchAt(62), true);
  assert.equal(switchAt(56), true);
  t.elbows[0].rotation.x = 0.81;
  check(t.wrists[0]);
  assert.equal(switchAt(51), false);
  assert.ok(m.geometry.index.count < 6000);
  m.skeleton.computeBoneTexture();
  let released = 0;
  for (const item of [m.material, m.geometry, m.skeleton.boneTexture])
    item.addEventListener('dispose', () => released++);
  disposeDetail(m);
  assert.equal(m.parent, null);
  assert.equal(released, 3);
});
