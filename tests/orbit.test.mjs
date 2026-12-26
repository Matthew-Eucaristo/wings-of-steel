import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import {
  AttackRun,
  ORBIT,
  bladeAccess,
  chooseFlank,
  clearLine,
  clearance,
  flankRadius,
  flyThrough,
  nextLine,
  rearAngle,
  steerOrbit,
} from '../src/physics/orbit.ts';
import { substeps, airDrag } from '../src/physics/integration.ts';
import { lanes } from '../src/napeRun.js';
import { rankRun, validResult } from '../src/combat/runScore.js';
import { readSave } from '../src/preferences.js';
import { inSector } from '../src/field.js';
const v = (...q) => new Vector3(...q);
const unit = (x = 0, z = 0, heading = Math.PI, s = 1.4) => ({
  root: { position: v(x, 0, z) },
  s,
  heading,
  speed: 0,
  state: 'wander',
  alive: true,
  nape: { c: v(x, 9 * s, z), r: s * 1.32 },
});
function world(...blocks) {
  const col = new CollisionWorld();
  for (const [x, z, rx, rz] of blocks)
    col.add(new Convex(v(x, 14, z), 0, boxPlanes(rx, 14, rz), Math.hypot(rx, 14, rz)));
  col.build();
  return col;
}

test('a front slash is blocked by the head. A plunge and a flank reach the nape', () => {
  const t = unit();
  for (let i = 0; i < 20; i++) {
    t.heading = (i * Math.PI) / 10;
    const f = v(Math.sin(t.heading), 0, Math.cos(t.heading));
    const p = t.nape.c.clone().addScaledVector(f, 5.9);
    assert.equal(bladeAccess(t, p), false);
    assert.equal(bladeAccess(t, p.clone().add(v(0, 3, 0))), true);
    p.addScaledVector(f, -11.8);
    assert.equal(bladeAccess(t, p), true);
    assert.ok(rearAngle(t, p) > 0.999);
  }
});

test('hooks, blades, and the next-target marker respect buildings along the full attack line', () => {
  const col = world([0, 0, 2, 1]);
  const p = v(0, 8, -5),
    a = unit(0, 8),
    b = unit(17, -4);
  assert.ok(!clearLine(col, p, a.nape.c));
  assert.ok(clearLine(col, p, b.nape.c));
  assert.equal(nextLine(col, [a, b], p, v(0, 0, 1)), b);
  assert.equal(nextLine(col, [a], p, v(0, 0, 1)), null);
  b.alive = false;
  assert.equal(nextLine(col, [b], p, v(0, 0, 1)), null);
  b.alive = true;
  b.state = 'emerge';
  assert.equal(nextLine(col, [b], p, v(0, 0, 1)), null);
  assert.equal(nextLine(col, [unit(160, 0)], p, v(1, 0, 0)), null);
});

test('a chosen side wins, auto respects momentum and a blocked shoulder', () => {
  const t = unit(),
    p = v(0, 13, -37);
  const wall = world([-6, 0, 1, 5]);
  assert.equal(chooseFlank(wall, t, p, v(-21, 0, 0), 1), 1);
  assert.equal(chooseFlank(wall, t, p, v(-21, 0, 0), 0), -1);
  assert.equal(chooseFlank(world(), t, p, v(-21, 0, 0), 0), 1);
  assert.equal(chooseFlank(world(), t, p, v(21, 0, 0), 0), -1);
  const edge = v(0, 14, -10);
  assert.ok(clearance(wall, t, edge, v(-28, 0, 0), 1) < flankRadius(t) - 1);
  assert.equal(clearance(wall, t, edge, v(28, 0, 0), -1), flankRadius(t));
});

function swing(hz, side, tight = false, comfort = false, scale = 1.4, speed = 0) {
  const p = v(0, 0.92, -40),
    vel = v(),
    t = unit(0, 0, Math.PI, scale);
  t.speed = speed;
  const run = new AttackRun();
  run.begin(t, 0, side);
  let time = 0,
    peak = 0,
    firstX = 0;
  for (let frame = 0; frame < hz * 6; frame++) {
    const steps = substeps(1 / hz, vel.length(), 0.42),
      dt = 1 / hz / steps;
    for (let i = 0; i < steps; i++) {
      t.root.position.z -= dt * speed;
      t.nape.c.z -= dt * speed;
      vel.y -= dt * 20.5 * 0.62;
      const before = p.clone();
      steerOrbit(t, p, vel, dt, side, 1, tight, comfort);
      assert.ok(p.equals(before), 'no position snap');
      vel.multiplyScalar(airDrag(vel.length(), dt));
      p.addScaledVector(vel, dt);
      if (time > 0.42 && !firstX) firstX = p.x;
      peak = Math.max(peak, vel.length());
      time += dt;
      run.evaluate(p, true);
      if (run.sweet) return { time, peak, firstX, vel, p, t, r: Math.hypot(p.x, p.z - t.root.position.z) };
    }
  }
  assert.fail('The pilot never reached the rear arc');
}
for (const hz of [24, 30, 60, 90, 144, 240]) {
  test(`the same powered arc reaches a moving nape from either side at ${hz} Hz`, () => {
    const r = swing(hz, 1, false, false, 1.4, 5.25),
      l = swing(hz, -1, false, false, 1.4, 5.25);
    assert.ok(r.firstX < 0 && l.firstX > 0);
    assert.ok(Math.abs(l.time - r.time) < 0.02);
    assert.ok(Math.abs(l.p.x + r.p.x) < 0.2);
    assert.ok(Math.abs(l.p.y - l.t.nape.c.y - 1) < 0.4);
    assert.ok(Math.abs(l.r - flankRadius(l.t)) < 0.6);
    assert.ok(l.time > 1 && l.time < 2 && r.peak < 55);
  });
}

test('reeling tightens the line and the comfort turn is slower at a similar radius', () => {
  const loose = swing(60, 1),
    tight = swing(60, 1, true),
    steady = swing(60, 1, false, true);
  assert.ok(loose.r - tight.r > 1.4);
  assert.ok(steady.time > loose.time + 0.25);
  assert.ok(Math.abs(steady.r - loose.r) < 0.35);
  for (const s of [0.7, 1, 2.5, 3]) assert.ok(swing(60, 1, false, false, s).time < 3);
});

test('a flyby keeps speed, redirects away from the wall and avoids a second blocked side', () => {
  const t = unit(),
    p = v(0, 13, 5),
    vel = v(0, 0, -38),
    before = p.clone();
  assert.equal(flyThrough(world(), t, p, vel, 1, 40, true), 1);
  assert.ok(vel.x > 32 && vel.y >= 12);
  assert.equal(flyThrough(world([5, 5, 1, 6]), t, p, vel, 1, 40, false), -1);
  assert.ok(vel.x < -26);
  flyThrough(world([5, 5, 1, 6], [-5, 5, 1, 6]), t, p, vel, 1, 40, false);
  assert.equal(vel.y, 12);
  assert.ok(Math.hypot(vel.x, vel.z) < 5);
  assert.ok(p.equals(before));
});

test('an aerial chain is earned by cuts, persists across targets and expires on a landing or timeout', () => {
  const a = unit(),
    b = unit(26, 19),
    r = new AttackRun();
  r.begin(a, 1, -1);
  r.evaluate(v(0, 13, 10), false);
  assert.ok(!r.ready);
  r.evaluate(v(0, 13, 10), true);
  assert.ok(r.sweet);
  r.attack(a);
  r.reward(-1, true);
  r.tick(0.3, false);
  assert.equal(r.target, null);
  assert.equal(r.chain, 1);
  r.begin(b, 0, 1);
  r.tick(1, false);
  assert.equal(r.chain, 1);
  r.reward(1, false);
  assert.equal(r.chain, 2);
  assert.equal(r.perfects, 1);
  r.tick(0.012, true);
  assert.equal(r.chain, 0);
  r.reward(1, true);
  r.tick(ORBIT.linkWindow + 0.01, false);
  assert.equal(r.chain, 0);
  assert.equal(r.best, 2);
});

test('each nape run has a launch point and five reachable, well separated stations', () => {
  assert.equal(Object.keys(lanes).length, 5);
  for (const [arena, points] of Object.entries(lanes)) {
    assert.equal(points.length, 6);
    for (const [i, [x, z]] of points.entries()) {
      assert.ok(inSector({ x, z }, arena));
      if (i) {
        const [px, pz] = points[i - 1];
        const length = Math.hypot(x - px, z - pz);
        assert.ok(length > 25 && length < ORBIT.linkRange - 10);
      }
    }
  }
});

test('medals require a continuous chain and saved scores must match the bonuses', () => {
  assert.equal(rankRun(16.9, 5, 5).medal, 'GOLD');
  assert.equal(rankRun(11, 4, 4).medal, 'SILVER');
  assert.equal(rankRun(12, 2, 2).medal, 'BRONZE');
  assert.equal(rankRun(40, 5, 5).medal, 'BRONZE');
  const rec = rankRun(12, 5, 5);
  assert.ok(validResult(rec));
  assert.equal(rec.score, 9);
  assert.ok(!validResult(null));
  const prefs = readSave(
    { binds: {}, appearance: {}, progress: {} },
    {
      napeBests: {
        town: { ...rec, medal: 'BAD' },
        forest: { ...rec, chain: 6 },
        ramparts: { ...rec, score: 1 },
        other: rec,
        airyard: { ...rec, perfects: 3.5 },
      },
    },
  );
  assert.deepEqual(prefs.napeBests, { town: rec });
});

test('a timed kill keeps speed down a street and the follow-up cable clear of a roof', () => {
  const t = unit(),
    next = unit(0, 45),
    p = v(0, 13, 5);
  t.alive = false;
  const col = world([10, 18, 2, 4]);
  const vel = v(0, 4, -39);
  const side = flyThrough(col, t, p, vel, 1, 40, true, [t, next]);
  assert.equal(side, -1);
  assert.ok(vel.x < 0 && vel.z > 30 && vel.y >= 10);
  const future = p.clone();
  for (let k = 1; k <= 36; k++) {
    const dt = k / 60;
    future.copy(p).addScaledVector(vel, dt);
    future.y -= 10.25 * dt * dt;
    assert.equal(clearLine(col, future, next.nape.c), true);
  }
  assert.deepEqual(p.toArray(), [0, 13, 5]);
});

test('an untimed strike, hidden neck or dead target cannot pull a pilot into a link', () => {
  const t = unit(),
    next = unit(0, 42),
    p = v(0, 13, 5),
    vel = v(0, 0, -38);
  t.alive = false;
  for (const [col, perfect, alive] of [
    [world(), false, true],
    [world([0, 23, 9, 2]), true, true],
    [world(), true, false],
  ]) {
    next.alive = alive;
    vel.set(0, 0, -38);
    assert.equal(flyThrough(col, t, p, vel, 1, 40, perfect, [t, next]), 1);
    assert.ok(vel.x > 29 && vel.z < 12);
  }
});
