import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { followHarness, protectCamera } from '../src/physics/cameraClearance.js';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
import { flyThrough } from '../src/physics/orbit.ts';

test('chase camera snaps on transfer and keeps frame-independent damping in flight', () => {
  const harness = new Vector3(3, 22, 322);
  for (const hz of [24, 30, 60, 144, 240]) {
    const target = new Vector3(-3, 23, 65);
    followHarness(target, harness, 1 / hz);
    assert.deepEqual(target, harness);
    target.z -= 5;
    for (let i = 0; i < hz / 6; i++) followHarness(target, harness, 1 / hz);
    assert.ok(Math.abs(harness.z - target.z - 5 * Math.exp(-4)) < 1e-9);
  }
});

test('camera travel rejects eaves above a legal body position without moving the player', () => {
  const col = new CollisionWorld();
  const pilot = new Vector3(0, 12, 0),
    saved = pilot.clone();
  col.add(new Convex(new Vector3(0, 13.4, 0), 0, boxPlanes(4, 0.58, 3), 6, { surface: 'roof' }));
  col.add(new Convex(new Vector3(0, 10, -2.4), 0, boxPlanes(4, 4, 0.31), 7));
  col.build();
  const eye = new Vector3(0.1, 12.79, 0.21);
  protectCamera(col, pilot, eye, true);
  assert.ok(eye.y < 12.4 && eye.y > 12);
  const chase = new Vector3(0.5, 12.3, -5);
  protectCamera(col, pilot, chase, false);
  assert.ok(chase.z > -2 && chase.z < -1.5);
  const safe = new Vector3(2, 12, 1);
  protectCamera(col, pilot, safe, false);
  assert.deepEqual(safe.toArray(), [2, 12, 1]);
  assert.ok(saved.equals(pilot));
});

test('after a solo cut a pilot banks down the alley if a fast lateral exit would cross a facade', () => {
  const col = new CollisionWorld();
  const pilot = new Vector3(0, 13, 5);
  const target = { heading: Math.PI, nape: { c: new Vector3(0, 13, 0) }, alive: false };
  for (const s of [-1, 1]) {
    col.add(new Convex(new Vector3(s * 17, 14, 5), 0, boxPlanes(1, 14, 32), 36));
  }
  col.build();
  const v = new Vector3(1, 0, -44);
  flyThrough(col, target, pilot, v, 1, 44, true);
  assert.ok(v.z > 40 && Math.abs(v.x) < 16 && v.y >= 12);
  assert.equal(pilot.x, 0);
  const n = new Vector3();
  for (let i = 0; i < 55; i++) {
    const dt = i / 75,
      p = pilot.clone().addScaledVector(v, dt);
    p.y -= 10.25 * dt * dt;
    assert.ok(col.statics.every((c) => c.sphere(p, 0.6, n) === 0));
  }
});
