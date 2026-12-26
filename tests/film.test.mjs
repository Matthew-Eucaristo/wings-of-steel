import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { Film, SAMPLE_HZ, TAIL } from '../src/replay/film.js';
import { Chase, layout } from '../src/replay/camera.js';
import { readNode, writeNode } from '../src/replay/pose.js';
import { CollisionWorld } from '../src/collision.js';

function recorder(
  film,
  fn = (row, t) => {
    row[0] = t;
  },
) {
  return {
    capture(row) {
      fn(row, film.time);
    },
  };
}

test('replay storage is lazy and independent of display refresh', () => {
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    const f = new Film(11);
    const src = recorder(f);
    assert.equal(f.seek(0.5), null);
    assert.equal(f.frames.filter(Boolean).length, 0);
    f.write(src);
    for (let i = 0; i < 7 * hz; i++) f.advance(1 / hz, false, src);
    assert.equal(f.size, 7 * SAMPLE_HZ + 1);
    assert.ok(Math.abs(f.end - 7) < 1e-6);
    assert.ok(Math.abs(f.seek(5.3).right[0] - 5.3) < 0.036);
    assert.equal(f.start, 0);
  }
});

test('ring eviction drops old strikes, keeps both seek endpoints and reuses every slot', () => {
  const f = new Film(2, 1, 5);
  const src = recorder(f);
  f.write(src);
  f.marks.push({ time: 0.1 }, { time: 1 }, { time: 1.2 }, { time: 2 });
  for (let i = 0; i < 10; i++) f.advance(0.2, false, src);
  assert.ok(Math.abs(f.duration - 1) < 1e-6);
  assert.equal(f.size, 6);
  assert.equal(f.seek(-10).left[0], 1);
  assert.equal(f.seek(100).t, 1);
  assert.equal(f.seek(100).right[0], 2);
  assert.deepEqual(
    f.marks.map((m) => m.time),
    [1, 1.2, 2],
  );
  assert.equal(f.adjacent(1.2, -1), 1);
  assert.equal(f.adjacent(1.2, 1), 2);
  const objects = new Set(f.frames.map((frame) => frame.data));
  for (let i = 0; i < 360; i++) f.advance(0.2, false, src);
  assert.equal(f.marks.length, 0);
  assert.equal(f.size, 6);
  assert.ok(f.frames.every((frame) => objects.has(frame.data)));
});

test('jitter and a delayed frame produce real timestamps, never filler poses', () => {
  const f = new Film(3);
  const src = recorder(f);
  f.write(src);
  for (const dt of [0.004, 0.011, 0.021, 0.012, 0.11, 0.031, 0.018, 0.022]) f.advance(dt, false, src);
  const times = Array.from({ length: f.size }, (_, i) => +f.at(i).time.toFixed(4));
  assert.deepEqual(times, [0, 0.036, 0.158, 0.189, 0.207]);
  const { left, right, t } = f.seek(0.11);
  assert.ok(Math.abs((right[0] - left[0]) * t + left[0] - 0.11) < 1e-6);
});

test('closing shot includes hit stop, then stops sampling until a new attempt', () => {
  const f = new Film(1);
  const src = recorder(f);
  for (let i = 0; i < 40; i++) f.advance(1 / 60, false, src);
  f.advance(1 / 60, true, src);
  const end = f.time + TAIL;
  for (let i = 0; i < 400; i++) f.advance(1 / 60, true, src);
  assert.equal(f.complete, true);
  assert.ok(f.end >= end && f.end < end + 1 / 60 + 1e-6);
  assert.equal(f.write(src), false);
  assert.equal(f.time, f.end);
});

test('shortest quaternion arc across +/-180 degrees and discrete visibility at half time', () => {
  const n = new Object3D();
  const a = new Float64Array(11),
    b = new Float64Array(11);
  n.position.x = 4;
  n.rotation.y = (179 * Math.PI) / 180;
  writeNode(a, 0, n);
  n.position.x = 10;
  n.rotation.y = (-179 * Math.PI) / 180;
  n.visible = false;
  n.scale.y = 2;
  writeNode(b, 0, n);
  readNode(n, 0, a, b, 0.49);
  assert.ok(n.visible);
  readNode(n, 0, a, b, 0.5);
  assert.equal(n.visible, false);
  assert.equal(n.position.x, 7);
  assert.equal(n.scale.y, 1.5);
  assert.ok(n.getWorldDirection(new Vector3()).z < -0.99999);
  readNode(n, 0, a, a, 0);
  const restored = new Float64Array(11);
  writeNode(restored, 0, n);
  assert.deepEqual(a, restored);
});

function reversal() {
  const f = new Film(3);
  const src = recorder(f, (r, t) => r.set([0, 12, 12 * Math.abs(1 - t)]));
  f.write(src);
  for (let i = 0; i < 120; i++) f.advance(1 / 60, false, src);
  f.marks.push({ time: 1, point: new Vector3(1, 12, -2) });
  return f;
}

test('about-face at contact cannot send either lens through the scout', () => {
  const f = reversal();
  for (const path of [layout(f).yaw, layout(f).cut]) {
    for (let i = 1; i < path.length; i++) {
      assert.ok(Number.isFinite(path[i]));
      assert.ok(Math.abs(path[i] - path[i - 1]) < 0.46);
    }
  }
  const world = { col: new CollisionWorld() };
  const rig = new Chase(),
    pose = { pilot: { root: new Object3D() }, camera: new PerspectiveCamera(60, 1.6, 0.1, 4000) };
  rig.reset(false, f, world.col);
  for (const mode of [0, 1]) {
    rig.mode = mode;
    const positions = [];
    for (let i = 0; i <= 120; i++) {
      const p = pose.pilot.root.position;
      p.set(0, 12, 12 * Math.abs(1 - i / 60));
      rig.track(f, pose, i / 60, world);
      positions.push(pose.camera.position.clone());
      assert.ok(p.distanceTo(pose.camera.position) > 3);
    }
    for (let i = 120; i >= 0; i--) {
      pose.pilot.root.position.set(0, 12, 12 * Math.abs(1 - i / 60));
      rig.track(f, pose, i / 60, world);
      assert.deepEqual(pose.camera.position, positions[i]);
    }
  }
});

test('two contacts on the same tick do not introduce non-finite values', () => {
  const f = reversal();
  f.marks.push({ ...f.marks[0] });
  assert.ok(layout(f).cut.every(Number.isFinite));
});
