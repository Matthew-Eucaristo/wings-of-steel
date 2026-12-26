import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as V, Scene } from 'three';
import { CollisionWorld, Convex, Capsule, boxPlanes } from '../src/collision.js';
import { GUN, exposed, launch, predict, round, travel } from '../src/combat/ballistics.ts';
import { Artillery, canEngage } from '../src/combat/artillery.ts';
import { artillery } from '../src/entities/ordnance.js';

const mount = new V(0, 23, 0);
const axis = new V(0, 0, 1);
function barricade(z = 40) {
  const col = new CollisionWorld();
  const wall = col.add(new Convex(new V(0, 15, z), 0, boxPlanes(8, 15, 0.041), 20));
  col.build();
  return { col, wall };
}
function targetAt(z) {
  return { s: 1, heading: 0, speed: 0, alive: true, nape: { c: new V(0, 17, z) } };
}

test('the ballistic sight and shell hits agree within two centimetres from 30 to 240 Hz', () => {
  const col = new CollisionWorld();
  for (const pitch of [-0.18, -0.1, 0.028, 0.14, 0.186]) {
    const dir = new V(0, Math.sin(pitch), Math.cos(pitch));
    const expected = launch(round(), mount, dir);
    assert.ok(travel(col, expected, GUN.lifetime));
    assert.ok(Math.abs(expected.pos.y) < 1e-6);
    for (const rate of [30, 42, 60, 72, 91, 120, 144, 240]) {
      const actual = launch(round(), mount, dir);
      while (actual.age < GUN.lifetime - 1e-8 && !travel(col, actual, 1 / rate)) {}
      assert.ok(expected.pos.distanceTo(actual.pos) < 0.017);
      assert.ok(Math.abs(expected.age - actual.age) < 0.00019);
    }
  }
});

test('lead compensates vertical drop for a runner on a crossing course', () => {
  const col = new CollisionWorld();
  const to = new V(-12, 11, 171);
  const dir = new V();
  const t = predict(dir, mount, to, Math.PI / 2, 16);
  assert.ok(t < GUN.lifetime);
  const r = launch(round(), mount, dir);
  assert.equal(travel(col, r, t), false);
  assert.ok(r.pos.distanceTo(to.add(new V(t * 16, 0, 0))) < 0.003);
});

test('a thin wall stops a shell during a long frame and shields actors behind it', () => {
  const { col, wall } = barricade();
  const r = launch(round(), mount, axis);
  assert.ok(travel(col, r, 0.6));
  assert.equal(r.impact.collider, wall);
  assert.equal(r.impact.normal.z, -1);
  const victim = targetAt(47);
  assert.equal(exposed(col, r.pos, victim.nape.c, r.impact.normal), false);
  assert.equal(exposed(col, r.pos, mount, r.impact.normal), true);
  const gun = { pos: mount };
  assert.equal(canEngage({ col }, gun, victim), false);
  col.remove(wall);
  assert.ok(canEngage({ col }, gun, victim));
  assert.ok(exposed(col, r.pos, victim.nape.c, r.impact.normal));
});

test('shells sample the live field after launch. A dodged shot hits the surface behind it', () => {
  const { col } = barricade(58);
  const events = [];
  const g = {
    world: { col },
    scene: new Scene(),
    cam: { shake() {} },
    audio: { cannonBoom() {}, samples: { play() {} } },
    vfx: { cannonShot() {}, sparks() {}, dust() {} },
    engineers: { applyShell: (target, pos, marked) => events.push({ target, marked }) },
    explode: (pos, source) => events.push({ source, z: pos.z }),
  };
  const shells = new Artillery(g);
  const owner = targetAt(30);
  const moving = new Capsule(new V(0, 6, 30), new V(0, 25, 30), 1.3, { owner });
  col.dynamics.push(moving);
  shells.shoot({ pos: mount }, axis, false, true);
  shells.update(0.3);
  assert.deepEqual(events, [{ target: owner, marked: true }]);
  shells.shoot({ pos: mount }, axis, true);
  shells.update(0.12);
  assert.equal(shells.stream.count, 1);
  moving.a.x = moving.b.x = 17;
  shells.update(0.5);
  assert.equal(events.length, 2);
  assert.equal(events[1].source, 'cannon');
  assert.ok(Math.abs(events[1].z - 57.959) < 0.001);
  assert.equal(shells.active.length, 0);
  assert.equal(shells.stream.visible, false);
  shells.shoot({ pos: mount }, new V(0, 1, 0), true);
  shells.update(3);
  assert.equal(events.length, 2);
  shells.shoot({ pos: mount }, axis, true);
  shells.reset();
  assert.equal(shells.active.length, 0);
});

test('the visible barrel and the simulated muzzle use the same trunnion and elevation', () => {
  const first = artillery();
  const second = artillery();
  assert.equal(first.tube.geometry, second.tube.geometry);
  first.root.position.copy(mount);
  first.root.rotation.y = 1.1;
  first.barrel.rotation.x = -0.17;
  first.root.updateMatrixWorld();
  const muzzle = first.tube.localToWorld(new V(0, 0, GUN.barrel));
  const dir = new V(Math.cos(0.17) * Math.sin(1.1), Math.sin(0.17), Math.cos(0.17) * Math.cos(1.1));
  assert.ok(muzzle.distanceTo(launch(round(), mount, dir).pos) < 1e-7);
});
