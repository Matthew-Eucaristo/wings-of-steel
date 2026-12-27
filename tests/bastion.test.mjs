import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as V } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { launch, round, travel } from '../src/combat/ballistics.ts';
import { cast, solution, fuse, SIEGE_GRAVITY } from '../src/bastion/volley.ts';
import { Spring, RECOIL } from '../src/bastion/spring.ts';
import { Watch } from '../src/bastion/watch.js';
import { placeHand } from '../src/entities/reach.js';
import { Group } from 'three';

const base = new V(1, 23, 336);
const axis = new V(0, 0, -1);
const gun = { pos: base };
function field(center, half) {
  const col = new CollisionWorld();
  if (center) col.add(new Convex(center, 0, boxPlanes(...half), new V(...half).length()));
  col.build();
  return col;
}
const rock = (x, y, z) => {
  const b = { pos: new V(x, y, z), vel: new V(), r: 1.19, age: 0, returned: false };
  b.siege = { time: cast(b.vel, b.pos, base) };
  return b;
};
function step(b, dt) {
  b.pos.addScaledVector(b.vel, dt).y -= SIEGE_GRAVITY * dt * dt * 0.5;
  b.vel.y -= SIEGE_GRAVITY * dt;
  b.age += dt;
}
test('a recoil spring only releases the same gun, in its time window and with a clear pilot capsule', () => {
  const free = field(),
    low = field(new V(1, 25.4, 336), [2, 0.13, 1]),
    arch = field(new V(1, 27, 333), [1.3, 0.47, 0.27]);
  const s = new Spring();
  assert.equal(s.take(gun, free, base, axis), false);
  s.arm(gun);
  s.step(0.15);
  assert.equal(s.take({}, free, base, axis), false);
  assert.ok(s.take(gun, free, base, axis));
  assert.equal(s.kick.z, -RECOIL.speed);
  assert.ok(Math.abs(s.point.y - base.y - 2.63) < 1e-6);
  assert.equal(s.take(gun, free, base, axis), false);
  s.arm(gun);
  s.step(RECOIL.time);
  assert.equal(s.take(gun, free, base, axis), false);
  for (const world of [low, arch]) {
    s.arm(gun);
    assert.equal(s.take(gun, world, base, axis), false);
  }
});
test('the counter-fire ring predicts a physical meeting at 30, 60 and 144 Hz including shots from the far gun', () => {
  const col = field();
  for (const hz of [30, 60, 144]) {
    for (const x of [-87, 12, 67]) {
      for (const offset of [-34, 34]) {
        const b = rock(x, 18, 244);
        const at = base.clone();
        at.x += offset;
        step(b, 0.65);
        const dir = new V();
        const time = solution(dir, at, b);
        assert.ok(time > 0.28 && time < 1.25);
        const prediction = launch(round(), at, dir);
        travel(col, prediction, time);
        const expected = { vel: b.vel.clone(), pos: b.pos.clone(), age: 0 };
        step(expected, time);
        assert.ok(prediction.pos.distanceTo(expected.pos) < 0.003);
        const real = launch(round(), at, dir);
        let hit = false;
        for (let i = 0; i < hz * 1.5; i++) {
          const start = real.pos.clone();
          travel(col, real, 1 / hz);
          hit = fuse(start, real, 1 / hz, b);
          if (hit) break;
          step(b, 1 / hz);
        }
        assert.ok(hit);
        assert.ok(Math.abs(real.age - time) < 0.048);
      }
    }
  }
});
test('a rock under gravity lands on the traversing platform at the scheduled time, and has no late lead', () => {
  for (const hz of [30, 60, 144]) {
    const b = rock(94, 14, 267);
    const time = b.siege.time;
    while (b.age + 1 / hz < time) step(b, 1 / hz);
    step(b, time - b.age);
    assert.ok(b.pos.distanceTo(base) < 1e-8);
    assert.equal(solution(new V(), base, b), 0);
  }
});
test('fuse uses the shared interval and clips against a foreground wall', () => {
  const b = rock(1, 24.24, 328);
  const col = field(new V(1, 24, 332), [2, 2, 0.02]);
  const r = launch(round(), base, axis),
    start = r.pos.clone();
  const dt = 0.05;
  assert.ok(travel(col, r, dt));
  assert.equal(fuse(start, r, r.age, b), false);
  const adjacent = launch(round(), base, axis);
  travel(field(), adjacent, dt);
  assert.ok(fuse(start, adjacent, dt, b));
  b.returned = true;
  assert.equal(fuse(start, adjacent, dt, b), false);
  assert.equal(solution(new V(), base, b), 0);
});
test('a hammer arm interruption cancels the wind-up. An intercepted shot cannot damage either crew', () => {
  const post = { hp: 100, name: 'West', pos: base },
    events = [];
  const line = {
    posts: [post],
    damage(g, p) {
      events.push(p.hp);
    },
  };
  const source = {
    state: 'chase',
    alive: true,
    root: { position: new V(-82, 0, 289) },
    armCut: [0, 0],
    setState(a) {
      this.state = a;
    },
  };
  const game = {
    wave: 2,
    cannon: {},
    audio: { roar() {}, dialogue: { say() {} } },
    stats: {},
    titans: [source],
    vfx: { sparks() {} },
  };
  const s = Object.create(Watch.prototype);
  Object.assign(s, { line, game, rounds: { color() {} } });
  s.reset();
  s.approach(4);
  assert.equal(source.state, 'throw');
  assert.equal(s.aimAt(source), post.pos);
  source.armCut[1] = 2;
  s.approach(0.01);
  assert.equal(s.aimAt(source), null);
  const b = rock(4, 16, 223);
  b.pos.copy(post.pos);
  s.post = post;
  s.active = b;
  s.record(b, true);
  s.record(b, true);
  s.strike(b);
  assert.equal(game.stats.stopped, 1);
  assert.equal(post.hp, 100);
  s.post = post;
  s.active = b;
  s.strike(b);
  assert.deepEqual(events, [75]);
  s.post = post;
  s.active = b;
  b.pos.z -= 14;
  s.strike(b);
  assert.deepEqual(events, [75]);
});
test('two handed carriage controls remain reachable after a full turn', () => {
  const parent = new Group(),
    a = { sh: [], el: [], hand: [] };
  for (let i = 0; i < 2; i++) {
    const top = new Group(),
      el = new Group(),
      hand = new Group();
    parent.add(top);
    top.add(el);
    el.add(hand);
    top.position.set(i ? 0.215 : -0.215, 1.5, -2);
    el.position.y = -0.275;
    hand.position.y = -0.26;
    a.sh.push(top);
    a.el.push(el);
    a.hand.push(hand);
  }
  const up = new V(0, 1, 0);
  for (let j = 0; j < 13; j++) {
    const yaw = (Math.PI * j) / 6;
    parent.rotation.y = yaw;
    for (let i = 0; i < 2; i++) {
      const target = new V(i ? 0.32 : -0.32, 1.176, -1.645).applyAxisAngle(up, yaw);
      placeHand(a, i, 1, target, new V(0, -0.29, 0.87).applyAxisAngle(up, yaw), yaw);
      const hand = a.hand[i].getWorldPosition(new V());
      assert.ok(hand.distanceTo(target) < 1e-6);
    }
  }
});
