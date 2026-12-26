import { test } from 'node:test';
import { CollisionWorld, Convex, boxPlanes, Capsule } from '../src/collision.js';
import { blastDirection, landingForce } from '../src/combat/fall.ts';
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

function avenue(hz, material, options = {}) {
  const t = rig(1.5),
    col = new CollisionWorld(),
    events = [];
  const h = { hp: 120, dead: false };
  const center = new Vector3(0, 9.5, material === 'distant' ? 34 : 10);
  const c = new Convex(center, 0.02, boxPlanes(6, 9.5, 1), 15);
  if (material === 'house' || material === 'distant') c.house = h;
  if (material) col.add(c);
  col.build();
  t.game.world = {
    col,
    damageHouse(h, at, dir, damage) {
      events.push({ type: 'house', at: at.clone(), dir: dir.clone(), damage, landed: t.landed });
      if ((h.hp -= damage) <= 0) {
        h.dead = true;
        col.remove(c);
      }
    },
  };
  t.game.mode = options.mode || 'campaign';
  t.game.onBrace = () => events.push({ type: 'brace' });
  const other = rig(1.4);
  other.root.position.z = 13;
  other.alive = true;
  other.state = 'throw';
  other.guardT = 1;
  Object.assign(other, options.other);
  other.parts = [new Capsule(new Vector3(0, 0.7, 13), new Vector3(0, 11, 13), 1.15, { part: 'torso' })];
  other.stagger = (secs) => events.push({ type: 'stagger', secs });
  t.game.titans = [t, other];
  initTitanRagdoll(t, new Vector3(0, 0, 1));
  let furthest = -Infinity;
  const end = new Vector3();
  for (let i = 0; i < 4 * hz; i++) {
    stepTitanRagdoll(t, 1 / hz);
    t.head.getWorldPosition(end);
    furthest = Math.max(furthest, end.z);
  }
  assert.equal(t.landings, 1);
  assert.ok(t.ragdoll.settled);
  return { t, other, events, end, furthest, h };
}
for (const hz of [24, 60, 144]) {
  test(
    'a falling rig fractures the upper facade, knocks down the next attacker and respects stone cover at ' +
      hz +
      ' Hz',
    () => {
      const hit = avenue(hz, 'house');
      assert.deepEqual(
        hit.events.map((e) => e.type),
        ['house', 'stagger'],
      );
      assert.equal(hit.other.guardT, 0);
      const [panel, foe] = hit.events;
      assert.ok(panel.at.y > 10 && panel.at.z < 9.2 && panel.at.z > 8.8 && !panel.landed);
      assert.ok(panel.dir.z > 0.99 && panel.damage > 190 && panel.damage < 290);
      assert.ok(foe.secs > 2.5 && foe.secs < 3.7);
      assert.ok(hit.h.dead);
      assert.ok(hit.end.z > 15);
      const blocked = avenue(hz, 'stone');
      assert.deepEqual(
        blocked.events.map((e) => e.type),
        ['brace'],
      );
      assert.ok(blocked.furthest < 9);
      assert.equal(blocked.other.guardT, 1);
      const distant = avenue(hz, 'distant');
      assert.deepEqual(
        distant.events.map((e) => e.type),
        ['stagger'],
      );
      assert.equal(distant.h.hp, 120);
    },
  );
}
test('scripted and airborne foes do not get stuck in a fall, and network hunts keep their geometry', () => {
  for (const other of [
    { exercise: {} },
    { leapAir: true },
    { state: 'emerge' },
    { huntId: 0 },
    { alive: false },
    { awaitDuel: true },
  ]) {
    assert.deepEqual(avenue(60, null, { other }).events, []);
  }
  const shared = avenue(60, 'house', { mode: 'network' });
  assert.deepEqual(
    shared.events.map((e) => e.type),
    ['brace'],
  );
  assert.equal(shared.h.hp, 120);
  const boss = avenue(60, null, { other: { isBoss: true } });
  assert.ok(boss.events[0].secs > 1.3 && boss.events[0].secs < 2.3);
});

test('a landing pushes outward from the nearest part of the body, except above it or behind cover', () => {
  const col = new CollisionWorld();
  const root = new Vector3(0, 0, 0),
    head = new Vector3(0, 0.7, 14),
    pilot = new Vector3(2, 0.92, 6),
    out = new Vector3();
  const force = () => landingForce(col, root, head, pilot, 1.5, out);
  const first = force();
  assert.ok(first > 9 && out.x > 0 && out.y > 0 && Math.abs(out.z) < 1e-5);
  pilot.y = 10;
  assert.equal(force(), 0);
  pilot.y = 0.92;
  pilot.x = -1.36;
  assert.ok(force() > first && out.x < 0);
  col.add(new Convex(new Vector3(-0.75, 2, 6), 0, boxPlanes(0.25, 2, 2), 4));
  col.build();
  assert.equal(force(), 0);
  assert.equal(out.length(), 0);
});

test('projectiles pass their heading to the latched target and radial force to others', () => {
  const blast = new Vector3(1, 5, -1),
    root = new Vector3(1, 0, 4),
    shot = new Vector3(-54, 3, 0),
    out = new Vector3();
  assert.equal(blastDirection(root, blast, shot, true, out).x, -1);
  assert.equal(blastDirection(root, blast, shot, false, out).z, 1);
  assert.equal(blastDirection(blast, blast, null, false, out).length(), 0);
  assert.equal(shot.x, -54);
});

test('a falling body folds long arms without levering its head into the air', () => {
  const d = new Vector3();
  const point = new Vector3();
  const tip = new Vector3();
  for (const hz of [24, 60, 144]) {
    for (let i = 0; i < 18; i++) {
      const t = rig(0.73 + i * 0.09);
      t.seed = i * 931;
      t.root.rotation.y = -1.7;
      t.prop.arm = 1.34;
      t.prop.girth = 1.28;
      const a = (i * Math.PI) / 9;
      for (let k = 0; k < 2; k++) {
        t.shoulders[k].rotation.set(1.2, 0.48, (1 - 2 * k) * 0.36);
        t.elbows[k].position.y *= t.prop.arm;
        t.wrists[k].position.y *= t.prop.arm;
      }
      initTitanRagdoll(t, d.set(Math.sin(a), 0, Math.cos(a)));
      for (let j = 0; j < 4 * hz && !t.ragdoll.settled; j++) stepTitanRagdoll(t, 1 / hz);
      assert.ok(t.ragdoll.settled && t.landings === 1);
      assert.ok(t.head.getWorldPosition(point).y < 0.26 * t.height);
      for (let k = 0; k < 2; k++) {
        const mid = t.elbows[k].getWorldPosition(point);
        t.wrists[k].localToWorld(tip.set(0, -0.6, 0));
        assert.ok(mid.y >= 0.35 * t.s);
        assert.ok(tip.y >= 0.27 * t.s && tip.y < 0.6 * t.s);
        const original = (1.85 * t.prop.arm + 0.6) * t.s;
        assert.ok(Math.abs(mid.distanceTo(tip) - original) < 1e-6);
      }
    }
  }
});
