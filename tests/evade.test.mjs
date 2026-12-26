import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, VCylinder } from '../src/collision.js';
import {
  sidestep,
  nearestStrike,
  readyToEvade,
  clearStrike,
  EVADE,
  secondsToStrike,
  WINDUP,
} from '../src/combat/evade.ts';

const right = new Vector3(1, 0, 0);
const enemy = (state = 'swipe', time = 0.16) => ({
  root: { position: new Vector3() },
  s: 1,
  height: 14,
  prop: { arm: 1 },
  heading: 0,
  alive: true,
  state,
  stateT: WINDUP[state] - time,
  armCut: [0, 0],
  grabSide: 1,
});
const player = () => ({ pos: new Vector3(0, 1, 4), vel: new Vector3(), gas: 20, invuln: 0, dashCD: 0 });
const col = new CollisionWorld();

test('swipe, grab and slam can only be dodged in a narrow window at close range', () => {
  for (const state of ['swipe', 'reach', 'slam']) {
    for (const dt of [-0.1, 0, 0.15, 0.222, 0.23, 0.5]) {
      const target = enemy(state, dt);
      assert.equal(sidestep(col, [target], player(), right, 1), dt >= 0 && dt <= EVADE.timing);
    }
    const p = player();
    p.pos.z = 22;
    assert.equal(secondsToStrike(enemy(state), p), Infinity);
    p.pos.z = 3;
    p.pos.y = 19;
    assert.equal(secondsToStrike(enemy(state), p), Infinity);
  }
});

test('evading one attack spends gas, maintains forward speed and leaves other dangers active', () => {
  const first = enemy('reach', 0.07),
    next = enemy('slam', 0.08),
    p = player();
  p.vel.z = 38;
  const actors = [next, first];
  assert.equal(nearestStrike(col, actors, p).attacker, first);
  assert.ok(sidestep(col, actors, p, right, -1));
  assert.equal(p.gas, 20 - EVADE.cost);
  assert.equal(p.vel.z, 38);
  assert.equal(p.vel.x, -EVADE.lateral);
  assert.equal(p.invuln, 0);
  assert.equal(first.evaded, true);
  assert.ok(!next.evaded);
  assert.equal(sidestep(col, actors, p, right, 1), false);
  p.dashCD = 0;
  assert.equal(nearestStrike(col, actors, p).attacker, next);
});

test('dead, grabbed and busy pilots receive no false evade prompt', () => {
  for (const change of [
    { dead: true },
    { gas: 3.8 },
    { gasReload: 1 },
    { grabbedBy: {} },
    { invuln: 0.4 },
    { dashCD: 0.1 },
    { execLungeT: 0.2 },
  ])
    assert.equal(readyToEvade({ ...player(), ...change }), false);
  for (const change of [{ alive: false }, { armCut: [0, 4] }, { didStrike: true }, { heading: Math.PI }]) {
    assert.equal(nearestStrike(col, [{ ...enemy(), ...change }], player()), null);
  }
});

test('solid structures block melee, including a hand that animated through the wall', () => {
  const town = new CollisionWorld(),
    t = enemy(),
    p = player();
  const wall = town.add(new VCylinder(0, 2, 0.65, 0, 12));
  town.build();
  assert.equal(clearStrike(town, t, p), false);
  assert.equal(sidestep(town, [t], p, right, 1), false);
  town.remove(wall);
  assert.ok(clearStrike(town, t, p));
  assert.ok(sidestep(town, [t], p, right, 1));
});

test('a leap can be evaded only when closing on a genuine intercept', () => {
  const t = enemy('leap'),
    p = player();
  assert.equal(secondsToStrike(t, p), Infinity);
  t.leapAir = true;
  t.leapVel = new Vector3(0, 7, 24);
  assert.ok(sidestep(col, [t], p, right, 1));
  t.evaded = false;
  t.leapVel.z = -24;
  assert.equal(secondsToStrike(t, p), Infinity);
  t.leapVel.z = 24;
  p.pos.y = 12;
  assert.equal(secondsToStrike(t, p), Infinity);
});
