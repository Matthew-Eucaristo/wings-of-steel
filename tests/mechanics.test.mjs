import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { SPEAR, intercept, guide } from '../src/combat/guidance.ts';
import { substeps, airDrag } from '../src/physics/integration.ts';

for (const hz of [24, 30, 60, 90, 144, 240]) {
  test(`guided spear reaches a high moving target at ${hz} Hz`, () => {
    const from = new Vector3(0, 2, -11);
    const target = { nape: { c: new Vector3(2, 34, 48) }, heading: Math.PI / 2, speed: 11 };
    const playerVelocity = new Vector3(-24, 9, 8);
    const scratch = new Vector3();
    const v = intercept(new Vector3(), from, target.nape.c, SPEAR.muzzleSpeed, target, playerVelocity);
    assert.ok(v.y > 0.34 && v.x > 0.1);
    v.multiplyScalar(SPEAR.muzzleSpeed).addScaledVector(playerVelocity, SPEAR.inheritance);
    let nearest = Infinity;
    for (let i = 0; i < hz; i++) {
      guide(v, from, target, 1 / hz, scratch);
      target.nape.c.x += target.speed / hz;
      const a = scratch.subVectors(target.nape.c, from);
      // Distance to the swept segment is what the in-game raycast tests.
      const t = Math.min(1 / hz, Math.max(0, a.dot(v) / v.lengthSq()));
      nearest = Math.min(nearest, a.addScaledVector(v, -t).length());
      from.addScaledVector(v, 1 / hz);
    }
    assert.ok(nearest < 0.55, `miss distance ${nearest}`);
  });
  test(`rope simulation steps respect collision radius at ${hz} Hz`, () => {
    for (const speed of [0, 12, 62, 100, 132]) {
      const steps = substeps(1 / hz, speed, 0.42);
      assert.ok(steps >= 1 && steps <= 24);
      assert.ok(speed / hz / steps <= 0.42);
    }
    assert.ok(Math.abs(airDrag(50, 1 / hz) ** hz - airDrag(50, 1)) < 1e-12);
  });
}
test('manual fire compensates for transverse motion and gravity', () => {
  const motion = new Vector3(21, -19, -13);
  const from = new Vector3(0, 50, 10);
  const mark = new Vector3(0, 30, 95);
  const vel = intercept(new Vector3(), from, mark, SPEAR.muzzleSpeed, null, motion)
    .multiplyScalar(SPEAR.muzzleSpeed)
    .addScaledVector(motion, SPEAR.inheritance);
  for (let i = 0; i < 240 && from.z < mark.z; i++) {
    guide(vel, from, null, 1 / 120, new Vector3());
    from.addScaledVector(vel, 1 / 120);
  }
  assert.ok(from.distanceTo(mark) < 0.75);
});

import { TimeTrial, crossed, clockTime, medal } from '../src/trials.js';
import { CollisionWorld } from '../src/collision.js';
test('a swept gate catches a high speed pass and rejects a near miss', () => {
  const a = new Vector3(-8, 0, 0),
    b = new Vector3(17, 0, 0);
  assert.ok(crossed(a, b, new Vector3()));
  assert.ok(!crossed(a, b, new Vector3(0, 5, 0)));
  assert.ok(!crossed(a, b, new Vector3(25, 0, 0)));
});
test('the first gate starts the clock and the final split freezes it', () => {
  const world = { col: new CollisionWorld(), getArenaSpawn: () => new Vector3(5, 21, -50) };
  for (const arena of ['town', 'ramparts', 'forest', 'aqueduct', 'airyard', 'spire']) {
    const trial = new TimeTrial(arena, world, {});
    assert.equal(trial.advance(trial.goal, 53), true);
    assert.equal(trial.time, 0);
    for (let i = 1; i < 8; i++) assert.equal(trial.advance(trial.goal, 2), true);
    assert.ok(trial.finished && trial.improved);
    assert.equal(trial.time, 14);
    assert.equal(trial.advance(new Vector3(), 1), false);
    assert.equal(trial.time, 14);
    assert.equal(medal(trial.time, trial.route), 'GOLD');
  }
  assert.equal(clockTime(62.93), '1:02.93');
  assert.equal(clockTime(), '–:––.––');
});
