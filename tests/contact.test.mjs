import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import { CLOSE, CutPose, StrikeIK, edgeRange, followNeck, inFlank, sightBlade } from '../src/combat/contact.ts';
import { Player } from '../src/player.js';
const v = (...x) => new Vector3(...x);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);

test('the closing arc levels off behind the nape and never enlarges the lethal volume on a giant', () => {
  const p = v(4, 11, -6),
    t = { s: 1.35, heading: 0, nape: { c: v(4, 11, 0) } };
  assert.ok(edgeRange(0.9) < edgeRange(1.35));
  assert.equal(edgeRange(5), 2.9);
  const aim = followNeck(v(), t, p, 0.82);
  close(aim.x, 0);
  close(aim.y, 0.045 * 1.35);
  close(aim.z, 6 - 0.87);
  assert.deepEqual(t.nape.c.toArray(), [4, 11, 0]);
  close(followNeck(v(), t, p, -1).z, 6);
  t.heading = Math.PI / 2;
  close(followNeck(v(), t, p, 0.82).x, -0.87);
  assert.equal(inFlank(0.98, 0, Math.PI), true);
  assert.equal(inFlank(0.14, 0.89, 0.05), true);
  assert.equal(inFlank(0.14, 0.89, Math.PI / 2), false);
  assert.equal(inFlank(-0.05, 1, 0), false);
  assert.equal(inFlank(0.22, 0.12, 0), false);
});

test('a broken edge lingers only in the picture and releases in simulation time', () => {
  const c = new CutPose(),
    t = { s: 1, heading: 0, nape: { c: v(0, 1, 0) } };
  c.start(t.nape.c, -1, true);
  c.approach(v(0, 1, -10), t);
  assert.equal(c.weight, 0);
  c.approach(v(0, 1, -4), t);
  assert.ok(c.weight > 0.26 && c.weight < 1 && c.travel < 0);
  c.connect(t.nape.c, 2);
  t.nape.c.y = 13;
  for (let i = 0; i < 30; i++) c.tick(0);
  assert.equal(c.weight, 1);
  assert.equal(c.point.y, 1);
  assert.equal(c.blade(0), 2);
  assert.equal(c.blade(100), 100);
  c.tick(CLOSE.linger * 0.45);
  assert.ok(c.travel > 0 && c.weight < 1);
  c.tick(CLOSE.linger * 0.56);
  assert.equal(c.weight, 0);
  assert.equal(c.side, 0);
  assert.equal(c.blade(0), 0);
  assert.equal(c.paired, false);
});

function rig() {
  const parent = new Object3D(),
    model = { sh: [], el: [], hand: [], blades: [] };
  parent.position.set(-13, 21, 8);
  parent.rotation.set(0.7, 1.1, -0.5);
  for (const sign of [-1, 1]) {
    let trunk = parent;
    for (const [key, x, y] of [
      ['sh', sign * 0.2, 0],
      ['el', 0, -0.36],
      ['hand', 0, -0.34],
      ['blades', 0, 0],
    ]) {
      const bone = new Object3D();
      bone.position.set(x, y, 0);
      if (key === 'blades') bone.rotation.x = -Math.PI / 2;
      trunk.add(bone);
      trunk = bone;
      model[key].push(bone);
    }
  }
  return { model, parent };
}
test('a crossed cut meets both blades under a banked parent without stretching or altering the next animation', () => {
  const { model, parent } = rig(),
    c = new CutPose(),
    ik = new StrikeIK();
  const point = parent.localToWorld(v(0, -0.52, -1.35));
  const bones = [...model.sh, ...model.el, ...model.hand];
  const before = bones.map((b) => b.quaternion.toArray());
  c.start(point, -1, true);
  c.connect(point, 78);
  for (let n = 0; n < 10; n++) {
    ik.solve(model, c);
    assert.equal(ik.mask, 3);
    for (const i of [0, 1]) {
      const tip = model.blades[i].localToWorld(v(0, 0.92, 0));
      const a = model.sh[i].getWorldPosition(v()),
        b = model.el[i].getWorldPosition(v()),
        d = model.hand[i].getWorldPosition(v());
      close(a.distanceTo(b), 0.36);
      close(b.distanceTo(d), 0.34);
      close(tip.distanceTo(point), 0);
    }
    ik.release(model);
    assert.equal(ik.mask, 0);
    assert.deepEqual(
      bones.map((b) => b.quaternion.toArray()),
      before,
    );
  }
  c.paired = false;
  c.connect(model.sh[0].getWorldPosition(v()), 80);
  ik.solve(model, c);
  assert.equal(ik.mask, 1);
  assert.ok(bones.every((b) => Number.isFinite(b.quaternion.length())));
  ik.release(model);
});

test('the close camera puts the tip of a worn sword on the projected cut at common aspect ratios', () => {
  for (const aspect of [4 / 3, 16 / 9, 21 / 9, 32 / 9])
    for (const wear of [0.58, 0.79, 1])
      for (const side of [-1, 1]) {
        const root = new Object3D(),
          sword = new Object3D();
        root.position.set(0.28 * side, -0.3, -0.56);
        root.rotation.set(0.12, 0.34, 0.2);
        sword.scale.z = wear;
        sword.position.set(0, 0, -0.13);
        sword.rotation.z = side * 0.87;
        root.add(sword);
        const target = v(0.12 * side, -0.05, 0.95),
          tan = 0.69;
        sightBlade(root, sword, target, tan, aspect, 1);
        const tip = sword.localToWorld(v(-0.036, 0, -1));
        close(tip.x / (-tip.z * tan * aspect), target.x);
        close(tip.y / (-tip.z * tan), target.y);
        const q = root.quaternion.clone();
        sightBlade(root, sword, v(0.2, 0.5, 1.02), tan, aspect, 1);
        assert.ok(q.equals(root.quaternion));
      }
});

test('a catch or death clears an in-flight attack before the pilot gets another turn', () => {
  const player = Object.create(Player.prototype);
  player.contact = new CutPose();
  player.contact.start(v(), 1, true);
  player.contact.connect(v(), 11);
  player.slashT = 0.65;
  player.spin = 0.54;
  player.execLungeT = 0.2;
  player.execTarget = {};
  player.lungeFrom = 23;
  player.strikeSpeed = 64;
  assert.equal(player.strikeSpeedFor(64), 33);
  player.cancelStrike();
  assert.equal(player.slashT, -1);
  assert.equal(player.strikeSpeed, 0);
  assert.equal(player.contact.side, 0);
  assert.equal(player.execTarget, null);
  assert.equal(player.execLungeT, 0);
});
