import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { CollisionWorld } from '../src/collision.js';
import { AIRYARD, returnForce } from '../src/field.js';
import {
  Service,
  RUNS,
  VIADUCT,
  DEPARTURE,
  STOPPING,
  ROOF,
  onRail,
  railVelocity,
  carIndex,
} from '../src/rail/service.ts';
import { Exhaust, PUFFS } from '../src/rail/exhaust.ts';
import { Track } from '../src/rail/track.js';
import { Signals } from '../src/rail/signals.js';
import { railPose } from '../src/railway.js';
import { lungeReach } from '../src/combat/approach.ts';
import { wrapLoop } from '../src/mix.js';
import { STORY_CHAPTERS, isChapterUnlocked, isCosmeticUnlocked, defaultProgress } from '../src/progression.js';

const v = (...args) => new Vector3(...args);
function close(a, b, e = 1e-6) {
  assert.ok(Math.abs(a - b) < e, a + ' and ' + b);
}
const { height, length, cars } = VIADUCT;

function route() {
  const col = new CollisionWorld();
  const stage = new Group();
  stage.position.set(AIRYARD.x, 0, AIRYARD.z);
  const train = new Group();
  stage.add(train);
  const segments = Array.from({ length: cars }, () => new Group());
  train.add(...segments);
  const track = new Track(col, {
    train,
    segments,
    setPassengerService() {},
    sync(t) {
      for (const [i, frame] of segments.entries()) frame.rotation.y = railPose(t, i, frame.position);
    },
  });
  return { col, track };
}
test('the Valley Line can be deployed immediately but its livery requires a safe arrival', () => {
  const progress = defaultProgress();
  const ch = STORY_CHAPTERS[7];
  assert.equal(ch.dispatch, 'express');
  assert.ok(isChapterUnlocked(progress, 7));
  assert.ok(!isChapterUnlocked(progress, 2));
  assert.equal(ch.waves, RUNS.length);
  assert.ok(!isCosmeticUnlocked(progress, 'bladeAura:#5ef6ea'));
  progress.chaptersCleared.push('ch8');
  assert.ok(isCosmeticUnlocked(progress, 'bladeAura:#5ef6ea'));
});
test('all three sections stop precisely at the signal across tick rates and refuse premature launches', () => {
  const times = [];
  for (const hz of [30, 60, 90, 144]) {
    const path = new Service();
    path.step(1, true, false, 16);
    assert.equal(path.distance, DEPARTURE);
    let ticks = 0;
    for (let i = 1; i <= RUNS.length; i++) {
      assert.equal(path.start(i + 1), false);
      assert.ok(path.start(i));
      assert.ok(!path.start(i + 1));
      for (let j = 0; j < hz * 60 && !path.docked; j++) {
        const last = path.distance,
          prior = path.speed;
        path.step(1 / hz, path.age < 4, true, 0);
        assert.ok(prior - path.speed <= STOPPING / hz + 1e-6);
        assert.ok(path.distance >= last);
        assert.ok(path.distance <= path.leg.marker);
        assert.ok(path.speed >= 0 && path.speed <= 47);
        ticks++;
      }
      assert.equal(path.distance, RUNS[i - 1].marker);
      assert.equal(path.speed, 0);
      const still = path.distance;
      path.step(1, false, true, 0);
      assert.equal(path.distance, still);
    }
    assert.equal(path.start(4), false);
    times.push(ticks / hz);
  }
  assert.ok(Math.max(...times) - Math.min(...times) < 0.15);
});
test('train brakes for a stranded pilot, caps repairs, and cannot be revived after its loss', () => {
  const path = new Service();
  path.start(1);
  for (let i = 0; i < 180; i++) path.step(1 / 60, false, false, 140);
  assert.ok(path.speed < 3);
  const stopped = path.distance;
  path.step(NaN, true, true, 0);
  assert.equal(path.distance, stopped);
  assert.equal(path.hit(-10), false);
  assert.equal(path.hit(NaN), false);
  path.hit(22);
  path.prevent();
  assert.equal(path.integrity, 83);
  assert.equal(path.signal(), 14);
  assert.equal(path.integrity, 97);
  assert.equal(path.signal(), 0);
  assert.equal(path.integrity, 97);
  assert.equal(path.rank(61, 2), 'S');
  path.hit(200);
  path.prevent();
  assert.equal(path.signal(), 0);
  path.step(2, false, true, 0);
  assert.equal(path.distance, stopped);
  assert.equal(path.integrity, 0);
  assert.equal(path.intact, false);
  assert.equal(path.saved, 1);
});
test('an analytic tangent is valid on the inside and outside of the bend, including the angle seam', () => {
  for (const s of [-80, 100, 400, 882, 1018, 1060, 1200]) {
    for (let i = 1; i < cars; i++) {
      const here = onRail(v(), s - length * i, 12, 2);
      assert.equal(carIndex(s, here), i);
      const speed = 23;
      const next = onRail(v(), s - length * i + speed * 0.0001, 12 - 0.0003, 2);
      const analytical = railVelocity(v(), s - length * i, speed, 12, -3);
      assert.ok(next.sub(here).multiplyScalar(10000).distanceTo(analytical) < 0.001);
      assert.equal(returnForce(here, v(), 'rail', 1 / 60), false);
    }
  }
});
test('roof, hook, local rider coordinates and collider yaw stay in sync through turns and retries', () => {
  const { track, col } = route();
  track.open(DEPARTURE);
  const count = col.statics.length;
  track.open(DEPARTURE);
  assert.equal(col.statics.length, count);
  const car = track.frames[4];
  const rider = { pos: car.localToWorld(v(3, ROOF + 0.92, 0.75)), platform: car, grounded: true };
  const local = car.worldToLocal(rider.pos.clone());
  const down = v(0, -1, 0);
  for (let s = DEPARTURE; s < 1100; s += 5.14) {
    track.place(s, rider);
    assert.ok(car.worldToLocal(rider.pos.clone()).distanceTo(local) < 1e-8);
    const hit = col.raycast(rider.pos, down, 2, { dynamics: false });
    assert.equal(hit?.collider.platform, car);
    close(hit.point.y, height + ROOF);
    close(hit.t, 0.92);
    const on = track.deck[4];
    const check = car.localToWorld(v(0, ROOF, 0));
    assert.ok(on.distanceTo(check) < 1e-7);
    assert.ok(on.distanceTo(track.deck[3]) > 15.7);
  }
  const start = rider.pos.clone();
  rider.grounded = false;
  track.place(1111, rider);
  assert.deepEqual(rider.pos, start);
  track.close();
  track.close();
  assert.equal(col.unbounded.length, 0);
  assert.equal(col.statics.length, 0);
  assert.ok(!col.raycast(start, down, 15));
});
test('the bridge is solid along its entire ring and still leaves a flight path through each arch', () => {
  const { track, col } = route();
  track.open(0);
  for (let i = 0; i < VIADUCT.spanCount; i++) {
    const s = (i * Math.PI * 2 * VIADUCT.radius) / VIADUCT.spanCount;
    const point = onRail(v(), s, 0, -17);
    const radial = point
      .clone()
      .sub(v(AIRYARD.x, point.y, AIRYARD.z))
      .normalize();
    assert.ok(!col.raycast(point.clone().addScaledVector(radial, -8), radial, 16));
    const keystone = col.raycast(point, v(0, 1, 0), 18);
    assert.ok(keystone?.hookable);
    assert.ok(keystone.point.y < 21);
    for (let k = -16; k <= 16; k += 0.5) {
      const deck = col.raycast(onRail(v(), s + k, 3.6, 2), v(0, -1, 0), 4);
      assert.ok(deck?.hookable);
      close(deck.point.y, height - 0.07);
    }
  }
});
test('each semaphore shares the actual winch, sight, progress and cable-release rules', () => {
  const { col, track } = route();
  const switches = new Signals({ world: { airyard: { group: new Group() } } });
  const path = new Service();
  switches.open(col);
  track.open(0);
  const ride = { target: null, path, timer: 2 };
  for (let i = 0; i < RUNS.length; i++) {
    path.phase = i + 1;
    path.distance = RUNS[i].marker - 35;
    track.place(path.distance);
    const start = track.deck[2].clone().add(v(0, 1.41, 0));
    const lever = switches.posts[i];
    const forward = lever.point.clone().sub(start).normalize();
    ride.target = {};
    switches.pose(ride);
    assert.equal(switches.acquire(start, start, forward, col, 175), null);
    ride.target = null;
    switches.pose(ride);
    assert.equal(switches.acquire(start, start, forward, col, 175), lever);
    const h = { state: 'attached', winch: lever };
    assert.equal(switches.advance(0.47, [h], true), null);
    assert.equal(switches.advance(0.25, [h], false), null);
    assert.equal(switches.advance(0.08, [h], true), lever);
    assert.equal(switches.advance(0.58, [h], true), null);
    assert.ok(switches.ready);
  }
  assert.equal(switches.count, 3);
  switches.close(col);
  track.close();
  assert.equal(col.statics.length, 0);
});
test('a train-speed offset on both bodies does not change the available lunge', () => {
  const drift = v(19, 0, -10);
  const t = { s: 3.42, runner: { velocity: v() }, nape: { c: v(10, 7, 13), r: 3.5 }, heading: 0, speed: 0 };
  const p = v(15, 7, 15),
    vel = v(-21, 3, 33);
  const normal = lungeReach(t, p, vel, 3, 0, 28);
  t.runner.velocity.copy(drift);
  t.speed = drift.length();
  close(lungeReach(t, p, vel.add(drift), 3, 0, 28), normal);
});
test('the original chase score loops on its 40-second downbeat without mutating the fanfare', () => {
  const data = Float32Array.from({ length: 5900 }, (_, i) => (i % 100) / 100);
  const intro = data.slice(0, 991);
  const track = wrapLoop('pursuit', {
    numberOfChannels: 1,
    sampleRate: 100,
    length: data.length,
    getChannelData: () => data,
  });
  close(track.end - track.start, 40);
  assert.deepEqual(data.slice(0, 991), intro);
  assert.ok(data.every(Number.isFinite));
});

test('steam keeps rising when the train stops and follows the actual former path across frame rates', () => {
  for (const hz of [7, 30, 60, 144]) {
    const smoke = new Exhaust();
    for (let k = 0; k <= hz * 4; k++) {
      const t = k / hz;
      smoke.record(t, Math.min(3, t) * 27);
    }
    for (let j = 0; j < PUFFS; j++) {
      close(smoke.station(j), Math.min(3, 4 - j / 7) * 27);
      close(smoke.age(j), j / PUFFS);
    }
    smoke.record(4, 81);
    close(smoke.station(21), 27);
    smoke.record(4.1, 81);
    assert.ok(smoke.age(1) > 1 / PUFFS);
    smoke.record(4.11, -100);
    close(smoke.station(23), -100);
  }
});
