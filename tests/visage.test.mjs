import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, Vector3 } from 'three';
import { buildHand, poseHand } from '../src/entities/grasp.js';
import { poseFace, sculptFace, setGape } from '../src/entities/visage.js';
import { batchSentinel } from '../src/entities/articulation.js';
import { mergeStaticMeshes } from '../src/util.js';

function rig() {
  const head = new Group(),
    mat = new MeshStandardMaterial(),
    body = new Group(),
    elbows = [new Group(), new Group()];
  body.add(head, ...elbows);
  const t = {
    body,
    head,
    elbows,
    mat,
    prop: { head: 1.2, grin: 0.61 },
    seed: 3,
    headPitch: 0,
    hitTilt: 0,
    state: 'chase',
    stateT: 0,
    grabSide: 0,
    hitFlash: 0,
  };
  sculptFace(t);
  t.hands = elbows.map((arm, i) => buildHand(arm, i === 0 ? -1 : 1, mat));
  return t;
}

test('lower teeth are skinned to the moving mandible, the upper row stays still', () => {
  const t = rig();
  const top = t.head.getObjectByName('Upper teeth'),
    bottom = t.head.getObjectByName('Lower teeth');
  mergeStaticMeshes(t.body, new Set());
  const batches = batchSentinel(t, new Set());
  const teeth = batches.find((m) => m.skeleton.bones.includes(top));
  assert.ok(teeth.skeleton.bones.includes(bottom));
  const jawPoint = (row) => row.localToWorld(new Vector3(0, 0.12, 0.78));
  const upper = jawPoint(top),
    lower = jawPoint(bottom);
  setGape(t, 1);
  assert.ok(jawPoint(top).distanceTo(upper) < 1e-8);
  assert.ok(jawPoint(bottom).y < lower.y - 0.32);
  t.state = 'grab';
  t.stateT = 3.55;
  poseFace(t, 1 / 60, 1, 0.32, 0);
  assert.ok(t.gape > 0.96);
  t.stateT = 4.18;
  poseFace(t, 1 / 60, 1, 0.32, 0);
  assert.ok(t.gape < 0.01);
  assert.ok(jawPoint(bottom).distanceTo(lower) < 1e-8);
  for (const m of batches) {
    m.skeleton.update();
    assert.ok(m.skeleton.boneMatrices.every(Number.isFinite));
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
  }
});

test('injury closes both eyes, tracking recovers independently of the shared eye material', () => {
  const t = rig(),
    other = rig();
  t.blind = 1;
  poseFace(t, 0.05, 1, 0.6, 0);
  for (const e of t.eyes) assert.ok(e.lid.scale.y < 0.025);
  for (const e of other.eyes) assert.equal(e.lid.scale.y, 1);
  t.blind = 0;
  const prev = t.eyes[0].iris.position.x;
  poseFace(t, 0.05, -1, 0.6, 0);
  assert.ok(t.eyes[0].iris.position.x < prev);
  assert.ok(t.eyes[0].lid.scale.y > 0.97);
});

test('the chosen hand opens before contact, curls in a grab and both clench through a slam', () => {
  const t = rig();
  const pose = (state, time) => {
    t.state = state;
    t.stateT = time;
    for (let f = 0; f < 24; f++) for (let i = 0; i < 2; i++) poseHand(t, i, 1 / 60, 0);
  };
  const reach = () => t.hands[0].fingers[1].hinge.localToWorld(new Vector3(0, -0.275, 0));
  pose('reach', 0.5);
  const open = reach();
  assert.ok(t.hands[0].splay > 0.95);
  assert.ok(t.hands[1].splay < 0.15);
  pose('grab', 0.18);
  assert.ok(reach().y > open.y + 0.36 && reach().z > open.z + 0.34);
  pose('slam', 0.6);
  for (const h of t.hands) assert.ok(h.close > 0.95);
});
