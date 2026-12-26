import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { approach, canCounter, reflect, COUNTER } from '../src/combat/counters.ts';

const forward = new Vector3(0, 0, 1);
const rock = () => ({ pos: new Vector3(0, 0, 4), vel: new Vector3(0, 0, -43), r: 1.2, returned: false });
const player = () => ({
  pos: new Vector3(),
  vel: new Vector3(),
  slashT: 0.22,
  combatStyle: 'blades',
  blade: 2,
});

test('only a closing rock inside the blade arc and timing window can be returned', () => {
  assert.equal(canCounter(player(), rock(), forward), true);
  for (const variant of [
    { blade: 0 },
    { combatStyle: 'pistols' },
    { dead: true },
    { grabbedBy: {} },
    { slashT: -1 },
    { slashT: 0.7 },
  ])
    assert.equal(canCounter({ ...player(), ...variant }, rock(), forward), false);
  for (const variant of [
    { returned: true },
    { vel: forward },
    { pos: new Vector3(0, 0, 7) },
    { pos: new Vector3(4, 1, 0.1) },
  ])
    assert.equal(canCounter(player(), { ...rock(), ...variant }, forward), false);
});

test('warn for imminent impact, suppress a near miss or a player already dodging', () => {
  const b = rock(),
    p = player();
  b.pos.z = 28;
  b.pos.y = 3.9;
  assert.ok(Math.abs(approach(b, p) - 0.65) < 0.01);
  p.vel.x = 16;
  assert.equal(approach(b, p), Infinity);
  p.vel.x = 0;
  b.pos.x = 14;
  assert.equal(approach(b, p), Infinity);
  b.pos.x = 0;
  b.vel.negate();
  assert.equal(approach(b, p), Infinity);
});

test('a timed counter sends one ballistic return, without rotating behind the player', () => {
  const b = rock(),
    target = new Vector3(2, 5, 43);
  reflect(b, forward, target);
  assert.equal(b.returned, true);
  assert.equal(canCounter(player(), b, forward), false);
  assert.equal(approach(b, player()), Infinity);
  const t = (target.z - b.pos.z) / b.vel.z;
  b.pos.addScaledVector(b.vel, t);
  b.pos.y -= 9 * t * t;
  assert.ok(b.pos.distanceTo(target) < 0.15);
  const missed = rock();
  reflect(missed, forward, new Vector3(0, 2, -30));
  assert.deepEqual(missed.vel, forward.clone().multiplyScalar(COUNTER.speed));
});
