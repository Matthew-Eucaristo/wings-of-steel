import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Redwood } from '../src/forest/trunk.js';
import { CollisionWorld, createRayHit } from '../src/collision.js';
import { CablePath } from '../src/physics/cable.ts';

const V = (...args) => new Vector3(...args);
const tree = new Redwood(-12, -241, 5, 100, 2.5);
const tiny = (e, limit = 1e-7) => assert.ok(Math.abs(e) < limit, String(e));
const col = new CollisionWorld();
col.add(tree);
col.build();

test('anchors, oblique shots and vertical dives meet the same tapered trunk', () => {
  const d = V(),
    from = V(),
    spot = V(),
    normal = V();
  for (let y = 1; y < 100; y += 3)
    for (let i = 0; i < 48; i++) {
      const t = (i * Math.PI) / 24;
      const r = tree.radiusAt(y);
      spot.set(-12 + r * Math.cos(t), y, -241 + r * Math.sin(t));
      const angle = ((i % 7) - 3) * 0.43;
      d.set(-Math.cos(t + angle), 1.84 * Math.sin(9 * t + y), -Math.sin(t + angle)).normalize();
      from.copy(spot).addScaledVector(d, -23);
      const hit = col.raycast(from, d, 25, { dynamics: false, ground: false });
      assert.equal(hit?.collider, tree);
      tiny(hit.point.distanceTo(spot));
      tiny(hit.t - 23);
      tiny(hit.normal.length() - 1);
      assert.ok(hit.normal.y > 0 && hit.normal.dot(d) < 0);
      const touch = tree.sphere(from.copy(spot).addScaledVector(hit.normal, 0.21), 0.35, normal);
      tiny(touch - 0.14);
      tiny(hit.normal.distanceTo(normal));
    }
  const near = col.raycast(V(-8.25, 130, -241), V(0, -1, 0), 125, { dynamics: false });
  tiny(near.point.y - 50);
  const landing = col.raycast(V(-10, 127, -241), V(0, -1, 0), 27, { dynamics: false });
  tiny(landing.point.y - 100);
  tiny(landing.normal.y - 1);
  const side = createRayHit();
  side.t = 5;
  assert.equal(tree.raycast(V(-8.25, 130, -241), V(0, -1, 0), 200, side), false);
  assert.equal(side.t, 5);
});

test('a line along a generator hits the opposite side, and the rim is rounded for a sphere', () => {
  const eye = V(-6, 160, -241),
    d = V(-tree.taper, -1, 0).normalize(),
    q = createRayHit();
  assert.ok(tree.raycast(eye, d, 200, q));
  tiny(eye.clone().addScaledVector(d, q.t).y - 60);
  const n = V();
  assert.equal(tree.sphere(V(-9.2, 100.4, -241), 0.35, n), 0);
  tiny(tree.sphere(V(-9.2, 100.4, -241), 0.55, n) - 0.05);
  tiny(n.x - 0.6);
  tiny(n.y - 0.8);
  tiny(tree.sphere(V(-11, 100.14, -241), 0.36, n) - 0.22);
  tiny(n.y - 1);
  assert.equal(tree.sphere(V(-7.9, 83, -241), 0.34, n), 0);
});

test('a high crossing can bypass a redwood while a glancing cable wraps it', () => {
  for (const y of [13, 45, 91]) {
    const r = tree.radiusAt(y);
    const a = V(-24, y, -241 + r * 0.9),
      b = V(0, y, -241 + r * 0.9);
    const path = new CablePath();
    assert.ok(path.update(col, a, b, 24));
    assert.ok(path.count === 1 || path.count === 2);
    tiny(Math.hypot(path.near.x + 12, path.near.z + 241) - tree.radiusAt(path.near.y), 0.45);
    const points = [a, path.near, ...(path.count > 1 ? [path.far] : []), b];
    for (let i = 1; i < points.length; i++) {
      const vec = V().subVectors(points[i], points[i - 1]),
        len = vec.length();
      assert.ok(!col.raycast(points[i - 1], vec.normalize(), len, { dynamics: false }));
    }
    a.z = b.z = -241 + r + 0.21;
    assert.ok(path.update(col, a, b, 24));
    assert.equal(path.count, 0);
  }
});
