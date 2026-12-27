import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { VIADUCT, railPose } from '../src/railway.js';
import { foothills } from '../src/conifers.js';
import { AIRYARD, RAILWAY } from '../src/field.js';
import { railMix } from '../src/mix.js';

test('the train remains coupled, tangent to the railway, off the flight course and cyclic', () => {
  const p = new Vector3(),
    q = new Vector3(),
    atEnd = new Vector3();
  const { radius, speed, cars, length } = VIADUCT;
  const period = (2 * Math.PI * radius) / speed;
  assert.ok(radius > AIRYARD.radius + 44);
  for (let t = 0; t < period + 2; t += 0.267) {
    for (let i = 0; i < cars; i++) {
      const angle = railPose(t, i, p);
      railPose(t + period, i, atEnd);
      assert.ok(p.distanceTo(atEnd) < 1e-8);
      assert.ok(Math.abs(p.x * Math.cos(angle) - p.z * Math.sin(angle)) < 1e-6);
      if (i > 0) assert.ok(Math.abs(p.distanceTo(q) - length) < 0.01);
      q.copy(p);
    }
  }
});
test('the ring backs onto a continuous valley beyond the piers with upward normals', () => {
  const hills = foothills(VIADUCT.radius);
  const { position, normal } = hills.geometry.attributes;
  let low = Infinity,
    up = 0;
  for (let k = 0; k < position.count; k++) {
    low = Math.min(low, Math.hypot(position.getX(k), position.getZ(k)));
    if (normal.getY(k) > 0) up++;
  }
  assert.ok(low > RAILWAY.radius + 44);
  assert.ok(up > position.count * 0.95);
});
test('the rail bed follows the locomotive, respects camera orientation, fades with distance and stops elsewhere', () => {
  const soundOrigin = new Vector3(320, 30, 0);
  const camera = { position: new Vector3(200, 30, 0) };
  const right = new Vector3(1, 0, 0);
  const g = { arena: 'airyard', world: { airyard: { line: { soundOrigin } } }, cam: { camera, right } };
  const near = railMix(g, true, {});
  assert.ok(near.pan > 0 && near.gain > 0.3);
  right.negate();
  assert.ok(railMix(g, true, {}).pan < 0);
  camera.position.x = 0;
  assert.ok(railMix(g, true, {}).gain < near.gain);
  assert.equal(railMix(g, false, {}).gain, 0);
  g.arena = 'town';
  assert.deepEqual(railMix(g, true, near), { gain: 0, pan: 0 });
});
