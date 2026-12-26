import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { envelope } from '../src/airship.js';
import { yardPlan, yardSeed, RACE_SEED, cranes, furnaces } from '../src/yardPlan.js';
import { AIRYARD, confine, inSector } from '../src/field.js';
import { Convex, createRayHit } from '../src/collision.js';

test('seed input stays within the six-digit replay range', () => {
  for (const bad of ['garbage', '', NaN, Infinity, undefined]) assert.equal(yardSeed(bad), RACE_SEED);
  assert.equal(yardSeed(-6), 1);
  assert.equal(yardSeed(15.7), 16);
  assert.equal(yardSeed('9e6'), 999999);
  assert.deepEqual(yardPlan(263), yardPlan(263));
  assert.notDeepEqual(yardPlan(263), yardPlan(264));
});

test('the planted district leaves the mainline, furnaces and maintenance aisles clear', () => {
  for (let i = 0; i < 240; i++) {
    const plan = yardPlan(i * 3971 + 1);
    assert.ok(plan.length >= 26);
    for (const [index, h] of plan.entries()) {
      const x = h.x - AIRYARD.x;
      // Quarter-turn facades face the mainline.
      const hx = h.d * 0.5 + 1.35,
        hz = h.w * 0.5 + 1.35;
      assert.ok(inSector(h, 'airyard'));
      assert.ok(Math.abs(x) - hx > 43);
      for (const [u, v] of furnaces) assert.ok(Math.abs(x - u) > hx + 12 || Math.abs(h.z - v) > hz + 5);
      for (const [u, v] of cranes) assert.ok(Math.abs(x - u) > hx + 6 || Math.abs(h.z - v) > hz + 7);
      for (let j = 0; j < index; j++) {
        const o = plan[j];
        assert.ok(Math.abs(h.x - o.x) > hx + o.d / 2 + 0.6 || Math.abs(h.z - o.z) > hz + o.w / 2 + 0.6);
      }
    }
  }
  const p = new Vector3(0, 20, 0);
  confine(p, 'airyard', 10);
  assert.equal(p.x, AIRYARD.x - AIRYARD.radius + 10);
  assert.equal(p.y, 20);
  assert.ok(!inSector(p, 'town'));
});

test('the rendered envelope and hookable collision hull agree along each panel', () => {
  const { geometry, planes } = envelope(1.12, '#312434');
  const pos = geometry.getAttribute('position');
  assert.equal(pos.count, planes.length * 4);
  const p = new Vector3(),
    n = new Vector3();
  for (let i = 0; i < planes.length; i++) {
    const plane = planes[i];
    n.fromArray(plane);
    assert.ok(Math.abs(n.length() - 1) < 1e-6);
    for (let k = 0; k < 4; k++) {
      p.fromBufferAttribute(pos, i * 4 + k);
      assert.ok(Math.abs(n.dot(p) - plane[3]) < 0.001);
      for (const [x, y, z, d] of planes) assert.ok(p.x * x + p.y * y + p.z * z <= d + 0.001);
    }
  }
  const body = new Convex(new Vector3(), 0.94, planes, 60);
  const hit = createRayHit();
  body.raycast(new Vector3(0, 35, 0), new Vector3(0, -1, 0), 40, hit);
  assert.ok(hit.t > 15 && hit.t < 18 && body.hookable);
});
