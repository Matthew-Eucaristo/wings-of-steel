import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3, PerspectiveCamera } from 'three';
import { Recorder, GoldLine, recordKey, decodeTrack, saveTrack, readTrack } from '../src/flightTrack.js';
import { Pacer } from '../src/entities/pacer.js';
import { course } from '../src/trials.js';

const courses = ['town', 'ramparts', 'forest', 'aqueduct', 'airyard', 'spire'];
const cloneCourse = (arena) => course(arena).points.map((coords) => new Vector3(...coords));
const at = new Vector3(),
  p = new Vector3(),
  pilot = { grounded: false, hooked: true, gasOn: true, swingBank: -0.6 };
function recordLine(arena, time, rate) {
  const points = cloneCourse(arena),
    guide = new GoldLine(points, time);
  const recorder = new Recorder();
  for (let i = 0; i / rate < time; i++) recorder.push(i / rate, guide.sample(i / rate, p), pilot, false);
  recorder.push(time, guide.sample(time, p), pilot, true);
  return { guide, recorder, points, encoded: recorder.encode(points) };
}

test('gold guide threads all eight gates and keeps a constant world speed on straights', () => {
  for (const arena of courses) {
    const points = cloneCourse(arena),
      route = new GoldLine(points, course(arena).gold);
    assert.equal(route.splits[0], 0);
    assert.equal(route.splits.at(-1), course(arena).gold);
    for (const [i, gate] of points.entries()) {
      assert.ok(route.sample(route.splits[i], at).distanceTo(gate) < 1.2);
      if (!i) continue;
      const t = (route.splits[i] + route.splits[i - 1]) * 0.5;
      route.sample(t, at);
      assert.ok(Math.abs(route.sample(t + 0.05, p).distanceTo(at) - route.speed * 0.05) < 1e-6);
    }
  }
});

test('fixed-rate personal replay is accurate at arbitrary render rates including a fractional final sample', () => {
  for (const [i, arena] of courses.entries()) {
    const time = 31.17 + i * 0.019,
      rate = [27, 45, 60, 72, 144, 90][i] ?? 60;
    const { guide, points, encoded } = recordLine(arena, time, rate);
    assert.ok(encoded.length < 5900);
    const track = decodeTrack(encoded, guide, points);
    assert.ok(track.best);
    assert.deepEqual(track.splits, guide.splits);
    const pose = {};
    for (let t = 0; t < time; t += 1 / 89) {
      track.sample(t, at, pose);
      assert.ok(at.distanceTo(guide.sample(t, p)) < 0.37);
      assert.ok(Math.abs(pose.bank - pilot.swingBank) < 0.01);
      assert.equal(pose.bits, 6);
    }
    assert.ok(track.sample(time + 0.2, at).distanceTo(points.at(-1)) < 0.03);
    assert.ok(track.sample(-3, at).distanceTo(points[0]) < 0.03);
  }
});

test('replay refuses malformed, stale, implausible and unbounded inputs', () => {
  const { guide, points, encoded } = recordLine('airyard', 20, 30);
  assert.equal(decodeTrack('{broken', guide, points), null);
  assert.equal(decodeTrack('x'.repeat(59000), guide, points), null);
  assert.equal(decodeTrack(encoded, {}, points), null);
  assert.equal(decodeTrack(encoded, { ...guide, time: 21 }, points), null);
  assert.equal(decodeTrack(encoded, guide, cloneCourse('forest')), null);
  const broken = JSON.parse(encoded);
  const data = Buffer.from(broken.frames, 'base64');
  data.writeInt16LE(1, 8 * 7);
  broken.frames = data.toString('base64');
  assert.equal(decodeTrack(JSON.stringify(broken), guide, points), null);
  const stale = cloneCourse('airyard');
  stale[2].x += 0.19;
  assert.equal(decodeTrack(encoded, guide, stale), null);
  assert.equal(recordLine('town', 182, 20).encoded, null);
  const c = new Recorder();
  c.push(0, p, null, false);
  c.push(1, new Vector3(NaN, 0, 0), null, true);
  assert.equal(c.encode(points), null);
  assert.equal(recordKey('town'), 'wos-line-v1-town');
});

test('blocked storage does not discard a personal best or prevent playing the guide', () => {
  const { guide, recorder, points } = recordLine('town', 19, 24);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    get() {
      throw Error('Storage unavailable');
    },
    configurable: true,
  });
  try {
    assert.doesNotThrow(() => saveTrack('town', recorder, points, guide));
    const now = readTrack('town', guide, points);
    assert.equal(now.time, 19);
    assert.ok(now.sample(now.time, at).distanceTo(points.at(-1)) < 0.03);
    assert.equal(readTrack('town', { time: guide.time, splits: guide.splits }, points), null);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});

test('pilot and ribbon disappear at contact distance, hide on finish and release resources on course changes', () => {
  const { guide } = recordLine('ramparts', 12.6, 50);
  const scene = new Group(),
    cam = new PerspectiveCamera();
  const pacer = new Pacer(scene, guide);
  const far = new Vector3(0, 54, -33);
  let released = 0;
  for (const asset of [pacer.body.geometry, pacer.body.material, pacer.ribbon.mat, pacer.ribbon.geo]) {
    asset.addEventListener('dispose', () => released++);
  }
  pacer.update(1, 0.01, far, cam);
  assert.ok(pacer.visible && pacer.root.visible && pacer.ribbon.geo.drawRange.count > 0);
  pacer.update(1, 0.01, guide.sample(1, p), cam);
  assert.ok(!pacer.visible && !pacer.root.visible && !pacer.ribbon.geo.drawRange.count);
  pacer.update(2, 0.01, far, cam);
  assert.equal(pacer.visible, true);
  pacer.update(guide.time, 0.01, far, cam);
  assert.equal(pacer.visible, false);
  pacer.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(released, 4);
});
