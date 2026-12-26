import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { AttackRun, ORBIT, kickAway } from '../src/physics/orbit.ts';
import { lungeReach, trackingRate } from '../src/combat/approach.ts';
import { duelResult, duelRecord, challengers } from '../src/combat/runScore.js';
import { readSave } from '../src/preferences.js';
const v = (...a) => new Vector3(...a);
const opponent = () => ({ nape: { c: v(0, 12, 0), r: 1.84 }, s: 1.4, alive: true, heading: 0, speed: 0 });
test('the execute prompt accounts for travel, harness, entry direction and target velocity', () => {
  const t = opponent();
  const radius = (vel = v(), bonus = 0) => lungeReach(t, v(0, 12, -25), vel, 3.2, bonus, 28 + bonus);
  const still = radius();
  assert.ok(still >= 16 && still < 17);
  assert.ok(Math.abs(radius(v(), 8) - still - 8) < 1e-5);
  assert.ok(radius(v(0, 0, 43)) > radius(v(-43, 0, 0)));
  assert.equal(radius(v(0, 0, 98)), 28);
  t.speed = 9;
  assert.ok(radius() < still - 2);
  t.heading = Math.PI;
  assert.equal(radius(), still);
});
test('a sprinting foe commits to a turn under an airborne scout, independent of the camera mode', () => {
  const full = 2.8;
  const turn = (d, y, state = 'chase', diff = 0) => trackingRate(full, d, 1, y, state, diff);
  assert.equal(turn(48, 11), full);
  assert.equal(turn(8, 1), full);
  assert.ok(turn(10, 9) < 2);
  assert.ok(turn(10, 9, 'swipe') < turn(10, 9));
  assert.ok(turn(10, 9, 'chase', Math.PI) < turn(10, 9));
});
test('a new grapple can reverse a broken plate only once and on the same opponent', () => {
  const t = opponent(),
    a = new AttackRun();
  a.offer(t, -1);
  assert.ok(a.lockedOut && a.returnSide === 1 && !a.returning);
  a.tick(0.4, false);
  a.begin(t, 0, 1);
  assert.ok(a.returning && !a.opening);
  const p = v(0, 12, -9);
  a.evaluate(p, true);
  assert.ok(a.sweet);
  a.tick(0.016, false);
  t.nape.c.y -= 5.6;
  a.evaluate(p, true);
  assert.ok(!a.ready);
  a.attack(t);
  assert.ok(a.timed && a.crossed);
  a.end();
  a.begin(t, 0, 1);
  assert.ok(!a.returning && !a.grace);
  a.offer(t, 1);
  a.begin(opponent(), 0, -1);
  assert.ok(!a.returning);
  a.offer(t, 1);
  a.tick(0.01, true);
  assert.ok(!a.opening);
  a.offer(t, 1);
  a.tick(ORBIT.returnWindow + 0.01, false);
  assert.ok(!a.opening);
  a.offer(t, 1);
  t.alive = false;
  a.tick(0.01, false);
  assert.ok(!a.opening);
});
test('a kick after contact chooses an unobstructed side or a vertical lift', () => {
  const col = new CollisionWorld(),
    t = opponent(),
    p = v(0, 12, -4),
    vel = v();
  const block = (x) => {
    col.add(new Convex(v(x, 10, -8), 0, boxPlanes(1, 8, 2.3), 9));
    col.build();
  };
  block(-4);
  assert.equal(kickAway(col, t, p, vel, 1), -1);
  assert.ok(vel.x > 0);
  block(4);
  kickAway(col, t, p, vel, 1);
  assert.ok(vel.x === 0 && vel.y > 0 && vel.z === 0);
});
test('duel scores are scoped to the opponent, restored defensively and re-ranked', () => {
  const good = duelResult('town', 10.6, 2);
  assert.equal(good.medal, 'GOLD');
  assert.equal(duelResult('town', 7, 1).medal, 'SILVER');
  assert.equal(duelResult('town', 8, 0).medal, 'BRONZE');
  assert.equal(duelResult('town', 15, 9).bonus, 3 * 0.4);
  assert.equal(Object.keys(challengers).length, 5);
  for (const t of [
    false,
    null,
    { ...good, score: 0 },
    { ...good, crosses: -1 },
    { ...good, score: Infinity },
    { ...good, crosses: 0.25 },
  ]) {
    assert.equal(duelRecord('town', t), undefined);
  }
  const prefs = readSave(
    { binds: {}, appearance: {}, progress: {} },
    { duelBests: { other: good, town: { ...good, medal: 'BAD' }, forest: { ...good, score: 5 } } },
  );
  assert.deepEqual(prefs.duelBests, { town: good });
});
