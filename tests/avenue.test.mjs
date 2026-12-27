import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as V, Group, MeshStandardMaterial } from 'three';
import { avenue, crosses, Flight, Match, width, rise, close, limit } from '../src/avenue/race.ts';
import { Arches } from '../src/avenue/arches.js';
import { CollisionWorld, VCylinder } from '../src/collision.js';
import { Wingman } from '../src/physics/wingman.ts';
const start = new V(-10, 32, 75);

test('high speed passes use the swept point inside the arch, in both directions', () => {
  const c = avenue[1];
  const a = c.clone().add(new V(width + 2, -rise - 3, -7)),
    b = c.clone().add(new V(-width - 2, rise + 3, 7));
  assert.equal(crosses(a, b, c), 0.5);
  assert.equal(crosses(b, a, c), 0.5);
  assert.equal(crosses(a, a, c), -1);
  assert.equal(crosses(a, c, c), -1);
  assert.equal(crosses(c, b, c), 0);
  for (const offset of [
    new V(width + 0.04, 0, 0),
    new V(-width - 0.04, 0, 0),
    new V(0, rise + 0.04, 0),
    new V(0, -rise - 0.04, 0),
  ]) {
    assert.equal(
      crosses(
        c
          .clone()
          .add(offset)
          .add(new V(0, 0, -6)),
        c
          .clone()
          .add(offset)
          .add(new V(0, 0, 6)),
        c,
      ),
      -1,
    );
  }
});

test('a skipped opening never credits a later gate, a grabbed rider cannot start the clock', () => {
  const run = new Flight();
  run.reset(start);
  assert.equal(run.update(new V(0, 24, 120), 1, 0.5, false), false);
  assert.equal(run.update(new V(0, 30, 190), 2, 0.4, true), false);
  assert.equal(run.index, 0);
  assert.equal(run.update(new V(0, 24, 115), 3, 1, true), true);
  assert.equal(run.target, avenue[1]);
  run.reset(start);
  assert.equal(run.time, -1);
  assert.ok(run.splits.every((v) => v === 0));
});

test('30, 60, 90 and 144 Hz passes produce the same times independent of the starting spot', () => {
  for (const hz of [30, 60, 90, 144]) {
    const run = new Flight(),
      pos = new V(2, 25, 77);
    run.reset(pos);
    for (let i = 1; i <= 6 * hz; i++) {
      pos.z = 77 + (i * 47) / hz;
      run.update(pos, i / hz, 1 / hz, true);
    }
    assert.equal(run.index, 4);
    assert.ok(Math.abs(run.time - 209 / 47) < 1e-7);
    assert.equal(run.target, undefined);
  }
});
test('orders and casualties release Dax immediately, phase retries never offer the same gas twice', () => {
  const match = new Match();
  match.reset(start, start, false);
  match.judge(true, false);
  assert.equal(match.result, 'skip');
  match.reset(start, start, false);
  match.clock = close;
  match.judge(false, false);
  assert.equal(match.result, 'skip');
  match.reset(start, start, false);
  match.clock = 0.5;
  match.pilot.update(new V(0, 24, 120), 0.5, 0.3, true);
  match.judge(false, true);
  assert.equal(match.result, 'dnf');
  match.reset(start, start, true);
  assert.equal(match.open, false);
  assert.equal(match.goal, undefined);
  match.reset(start, start, false);
  match.pilot.update(new V(0, 24, 120), 1, 0.3, true);
  match.clock = limit + 1;
  match.judge(false, false);
  assert.equal(match.result, 'dnf');
});
test('judge compares the hundredths shown to the player and allows a late start', () => {
  const match = new Match();
  for (const [delta, expected] of [
    [-0.008, 'win'],
    [0.003, 'tie'],
    [0.017, 'lose'],
  ]) {
    match.reset(start, start, false);
    match.pilot.index = 4;
    match.clock = 12;
    match.pilot.time = 7.8 + delta;
    match.pilot.start = 4;
    match.dax.start = 5;
    match.judge(false, false);
    assert.equal(match.open, true);
    match.clock = 12.8;
    match.dax.time = 7.8;
    match.judge(false, false);
    assert.equal(match.result, expected);
  }
});

function build() {
  const col = new CollisionWorld();
  const group = new Group();
  const spans = new Arches(group, col, { metal: new MeshStandardMaterial() });
  spans.mount(true);
  spans.animate(0, 0, true);
  return { spans, col, group };
}
test('gold rail grips use the real steel surface, reject cover and leave no obstacles behind', () => {
  const { spans, col } = build();
  const from = new V(0, 27, 91),
    camera = { forward: new V(0, 0, 1), rightFlat: new V(-1, 0, 0) };
  const a = spans.find(from, from, camera, -1, 175).contact.clone();
  const b = spans.find(from, from, camera, 1, 175).contact.clone();
  assert.ok(a.x > 0 && b.x < 0);
  assert.ok(Math.abs(a.z - avenue[0].z + 0.53) < 0.001);
  const distance = a.distanceTo(from);
  assert.equal(spans.find(from, from, camera, -1, distance - 1), null);
  const shield = col.add(new VCylinder(a.x * 0.5, (a.z + from.z) / 2, 1.5, 0, 55));
  col.build();
  assert.equal(spans.find(from, from, camera, -1, 175), null);
  assert.ok(spans.find(from, from, camera, 1, 175));
  col.remove(shield);
  for (let i = 0; i < 3; i++) {
    spans.mount(false);
    assert.equal(col.statics.length, 0);
    assert.equal(col.raycast(from, a.clone().sub(from).normalize(), distance + 1, { dynamics: false }), null);
    spans.mount(true);
    spans.mount(true);
    assert.equal(col.statics.length, spans.cols.length);
  }
});

test('wingman physically crosses four arches with different frame rates and speed classes', () => {
  const { col } = build();
  for (const fps of [30, 60, 144])
    for (const speed of [53, 73, 85]) {
      const p = { pos: start.clone(), vel: new V(), idx: 2, anchor: new V(), flight: new Wingman(2) };
      const gate = new Flight();
      const goal = new V();
      p.flight.release(p);
      gate.reset(start);
      let hooks = 0,
        max = 0;
      for (let i = 1; i <= fps * 15 && gate.target; i++) {
        goal.copy(gate.target);
        goal.x = gate.index % 2 ? -3.3 : 3.3;
        goal.y -= 1.1;
        goal.z += 12;
        p.flight.advance(col, p, goal, null, speed, 1 / fps);
        if (p.hasAnchor) hooks++;
        max = Math.max(max, p.vel.length());
        gate.update(p.pos, i / fps, 1 / fps, true);
      }
      assert.ok(max <= speed + 1e-3);
      assert.ok(hooks > 0);
      assert.equal(gate.index, 4);
      assert.ok(gate.time >= 209 / speed - 0.01 && gate.time < 209 / speed + 0.32);
    }
});

test('differential braking spends no energy and leaves a diver, a turning pilot or a far rider alone', () => {
  const match = new Match();
  const forward = new V(0, 0, 1),
    velocity = new V(-3, 9, 70);
  for (const fps of [30, 60, 144]) {
    match.reset(start, start, false);
    const v = velocity.clone(),
      p = start.clone(),
      speed = v.length();
    for (let i = 0; i < fps; i++) {
      match.guide(1 / fps, p, v, forward);
      assert.ok(Math.abs(speed - v.length()) < 1e-8);
      p.addScaledVector(v, 1 / fps);
      if (match.pilot.update(p, (i + 1) / fps, 1 / fps, true)) break;
    }
    assert.equal(match.pilot.index, 1);
  }
  const v = velocity.clone();
  match.guide(0.03, start, v, new V(0, 1, 0));
  match.guide(0.03, start, v, new V(1, 0, 0));
  match.guide(0.03, new V(32, 23, 40), v, forward);
  assert.deepEqual(v, velocity);
  match.reset(start, start, true);
  match.guide(0.03, start, v, forward);
  assert.deepEqual(v, velocity);
});

test('the assist waits for both launchers at the finish, only on its inbound side', () => {
  const race = new Match();
  race.reset(start, start, false);
  const z = avenue.at(-1).z;
  assert.equal(race.holdFinish(avenue.length, z - 8), false);
  race.pilot.index = avenue.length - 1;
  assert.equal(race.holdFinish(avenue.length - 1, z - 8), false);
  assert.ok(race.holdFinish(avenue.length, z - 12));
  assert.equal(race.holdFinish(avenue.length, z + 1), false);
  race.judge(true, false);
  assert.equal(race.holdFinish(avenue.length, z), false);
});
