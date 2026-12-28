import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as V } from 'three';
import { bearing, wind, SAIL, Canopy, WindRun, inside } from '../src/sail/flight.ts';
const gravity = 20.5;
const start = new V(-111, 64, 490);
const destination = new V(98, 70, 648);
const path = destination.clone().sub(start).setY(0).normalize();
const deviation = new V(-path.z, 0, path.x);
test('wheel volume is round, swept, bidirectional, and not triggered by flying alongside it', () => {
  const c = wind[0];
  for (const d of [0, 12, 14.2])
    for (const side of [-1, 1]) {
      const a = c
        .clone()
        .addScaledVector(deviation, d)
        .addScaledVector(path, -2.9 * side);
      const b = a.clone().addScaledVector(path, 5.8 * side);
      assert.equal(inside(a, b, c), d <= SAIL.ringRadius);
      assert.equal(inside(a, a, c), false);
      assert.equal(inside(a, a.clone().addScaledVector(deviation, 12), c), false);
    }
});
test('the span between the western and eastern lights is flyable at every fixed step', () => {
  const frames = [];
  for (const fps of [30, 60, 90, 144]) {
    const count = Math.ceil(180 / fps),
      dt = 1 / (count * fps);
    const glider = new Canopy(),
      race = new WindRun(),
      cool = new Float32Array(3);
    const p = start.clone(),
      v = new V();
    race.reset(p);
    glider.launch(v, bearing, true);
    let altitude = 0,
      t = 0;
    for (; t < 9; t += dt) {
      glider.advance(v, dt, gravity, bearing, 0.022, 0, 0, false);
      p.addScaledVector(v, dt);
      race.advance(p, glider, dt, cool);
      if (Math.abs(p.z - 578) < 0.45) altitude = p.y;
      if (p.z >= destination.z - 5) break;
    }
    assert.ok(altitude > 53, 'bridge clearance ' + altitude);
    assert.equal(race.chain, 3);
    assert.equal(race.total, 3);
    assert.ok(p.distanceTo(destination) < 11, 'offset ' + p.distanceTo(destination));
    assert.ok(t < 7);
    frames.push(p);
  }
  for (const p of frames) assert.ok(p.distanceTo(frames[0]) < 0.45);
});
test('turns trade speed for direction and pulling up cannot generate free energy', () => {
  for (const fps of [30, 60, 144]) {
    const glider = new Canopy(),
      v = new V(0, 0, 52);
    glider.launch(v, 0);
    let y = 73,
      energy = y * gravity + 0.5 * v.lengthSq();
    const dt = 1 / (fps * Math.ceil(180 / fps));
    for (let t = 0; t < 8; t += dt) {
      glider.advance(v, dt, gravity, Math.sin(t) * 2, 0.4 * Math.sin(3.1 * t), 0, 0, false);
      y += v.y * dt;
      const e = y * gravity + 0.5 * v.lengthSq();
      assert.ok(e <= energy + 0.013, 'energy ' + (e - energy));
      energy = e;
    }
    assert.ok(v.length() < 52);
  }
});
test('stall, dive, charge, thrust, cancellation and recovery remain finite', () => {
  const glider = new Canopy(),
    v = new V(),
    p = start.clone(),
    race = new WindRun(),
    cool = new Float32Array(3);
  race.reset(p);
  glider.launch(v, 1.1);
  let slow = false,
    fast = false;
  for (let i = 0; i < 700; i++) {
    glider.advance(v, 1 / 180, gravity, 1.1, -0.89, 0, 0, i > 310);
    p.addScaledVector(v, 1 / 180);
    race.advance(p, glider, 1 / 180, cool);
    slow ||= glider.stalled;
    fast ||= race.charged > 0;
    assert.ok(Number.isFinite(v.length()));
    assert.ok(v.length() < 73);
  }
  assert.ok(slow && fast);
  assert.ok(!glider.stalled);
  assert.ok(glider.thrust);
  glider.fold();
  assert.ok(!glider.open && !glider.thrust && !glider.stalled);
  const before = v.clone();
  glider.advance(v, 0.02, gravity, 0, 0, 0, 1, true);
  assert.deepEqual(before, v);
  race.advance(p, glider, 2, cool);
  assert.equal(race.charged, 0);
});
test('one wheel cannot be farmed by reversing in the same glide or during cooldown', () => {
  const glider = new Canopy(),
    race = new WindRun(),
    cool = new Float32Array(3);
  const w = wind[0],
    a = w.clone().addScaledVector(path, -2),
    b = w.clone().addScaledVector(path, 2);
  glider.launch(new V(0, 0, 40), bearing);
  race.reset(a);
  race.advance(b, glider, 0.1, cool);
  race.advance(a, glider, 5, cool);
  assert.equal(race.total, 1);
  race.start(a);
  race.advance(b, glider, 0.1, cool);
  assert.equal(race.total, 2);
  race.start(b);
  race.advance(a, glider, 0.1, cool);
  assert.equal(race.total, 2);
  assert.equal(race.best, 1);
  race.reset(a);
  assert.equal(race.total, 0);
  assert.equal(race.best, 0);
});

import { School } from '../src/sail/school.js';
import { BeaconRun } from '../src/signals.js';
import { Titan } from '../src/titan.js';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';

test('a committed dive can defeat a guarded plate, but the boss needs a finishing cut', () => {
  for (const hp of [1, 47, 680]) {
    const t = {
      alive: true,
      type: 'armored',
      game: {},
      guardT: 1.2,
      isBoss: true,
      hp,
      napeHP: 680,
      armor: 620,
      napePlateMesh: { visible: true },
      napeScar: { visible: false },
      stagger(t) {
        this.stun = t;
      },
    };
    const hit = (opts) => Titan.prototype.hit.call(t, 'nape', 300, new V(), new V(), 0, opts);
    assert.equal(hit({}).result, 'deflect');
    assert.equal(t.armor, 620);
    assert.equal(hit({ heavy: true }).result, 'armor');
    assert.equal(t.hp, hp);
    t.armor = 620;
    const r = hit({ heavy: true, dive: true });
    assert.equal(r.result, 'armor-break');
    assert.equal(r.dealt, Math.min(hp - 1, 163));
    assert.equal(t.armor, 0);
    assert.equal(t.hp, Math.max(1, hp - 163));
    assert.equal(t.napeScar.visible, hp > 1);
    assert.equal(t.napePlateMesh.visible, false);
    assert.equal(t.stun, 5.5);
  }
});
test('a wingtip strike on either side folds the spars, cancels the charge and leaves the centre free', () => {
  for (const side of [-1, 1]) {
    const col = new CollisionWorld(),
      pos = new V(0, 12, 0),
      vel = new V(0, -15, 51);
    col.add(new Convex(new V(side * 2.5, 10, 0), 0, boxPlanes(0.5, 10, 4), 12));
    col.build();
    const school = new School(new BeaconRun());
    school.begin({
      world: { col },
      player: { pos, vel },
      vfx: { sparks() {} },
      cam: { shake() {} },
      audio: {},
    });
    const c = school.canopy;
    c.launch(vel, 0);
    c.reef = 1;
    school.trial.charged = 1.2;
    school.clearance({ pos, vel });
    assert.equal(c.open, false);
    assert.equal(school.trial.spend(), false);
    assert.ok(vel.x * side < 0 && vel.z > 44);
    assert.equal(pos.x, 0);
  }
});
test('a relay enables only the east tower and restores earned progress without an active rush', () => {
  const route = new BeaconRun();
  const school = (route.school = new School(route));
  const p = { pos: route.points[0].clone(), vel: new V(0, -26, 47) };
  school.begin({ player: p });
  route.wave = 1;
  assert.equal(route.advance(p.pos), true);
  const c = school.canopy,
    run = school.trial;
  c.launch(p.vel, 0);
  c.reef = 1;
  for (let i = 0; i < 3; i++) {
    assert.equal(route.goal, null);
    p.pos.copy(wind[i]).addScaledVector(path, 2);
    assert.equal(run.advance(p.pos, c, 0.08, school.cooling), i);
  }
  assert.equal(route.goal, route.points[1]);
  assert.equal(route.advance(route.points[1]), true);
  assert.equal(route.wave, 1);
  assert.equal(route.goal, null);
  assert.equal(route.advance(route.points[2]), false);
  assert.equal(run.spend(), true);
  assert.equal(run.spend(), false);
  school.begin({ player: p }, { beacons: 2, shortcut: true, flight: run.save() });
  assert.equal(c.open, false);
  assert.equal(run.best, 3);
  assert.equal(run.strikes, 1);
  assert.equal(run.chain, 0);
  assert.ok(school.shortcut);
  assert.equal(run.charged, 0);
  route.wave = 2;
  assert.equal(route.goal, null);
  route.wave = 3;
  assert.equal(route.advance(route.points[2]), true);
});
