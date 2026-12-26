import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CollisionWorld, Convex, VCylinder, boxPlanes, prismPlanes } from '../src/collision.js';
import { CablePath, traceCable } from '../src/physics/cable.ts';
import { clearLine } from '../src/physics/orbit.ts';

const point = (x, y, z) => new Vector3(x, y, z);
const world = (...objects) => {
  const col = new CollisionWorld();
  for (const c of objects) col.add(c);
  col.build();
  return col;
};
const box = (x, z, yaw = 0) => new Convex(point(x, 8, z), yaw, boxPlanes(3, 8, 3), 10);

function audit(col, path, base, tip) {
  const points = Array.from({ length: 24 }, () => new Vector3());
  const dist = traceCable(points, base, tip, path, 0.04);
  assert.equal(points[0].distanceTo(base), 0);
  assert.ok(points[23].distanceTo(tip) < 1e-6);
  assert.ok(points.some((p) => p.distanceTo(path.near) < 1e-6));
  if (path.count === 2) assert.ok(points.some((p) => p.distanceTo(path.far) < 1e-6));
  assert.ok(Math.abs(dist - base.distanceTo(path.near) - path.tail) < 1e-6);
  for (let i = 1; i < points.length; i++) {
    assert.ok(Number.isFinite(points[i].lengthSq()));
    assert.ok(clearLine(col, points[i - 1], points[i], 1e-5));
  }
}

test('a grazing corner bends once, slides and unwinds without moving the hook or the pilot', () => {
  for (const yaw of [0, 0.33, 1.24, Math.PI * 0.75]) {
    const wall = box(0, 0, yaw),
      col = world(wall),
      path = new CablePath();
    const up = point(0, 1, 0);
    const a = point(-8, 4, 2).applyAxisAngle(up, yaw),
      b = point(2, 9, 8).applyAxisAngle(up, yaw);
    const saved = b.clone(),
      before = a.clone();
    assert.equal(path.update(col, a, b, a.distanceTo(b)), true);
    assert.equal(path.count, 0);
    a.copy(point(-8, 4, -3.5)).applyAxisAngle(up, yaw);
    assert.equal(path.update(col, a, b, a.distanceTo(b)), true);
    assert.equal(path.count, 1);
    audit(col, path, a, b);
    const knee = path.near.clone();
    assert.ok(knee.y > 4 && knee.y < 9);
    a.y += 2;
    assert.equal(path.update(col, a, b, a.distanceTo(b)), true);
    assert.equal(path.count, 1);
    assert.ok(path.near.y > knee.y);
    audit(col, path, a, b);
    assert.ok(b.equals(saved));
    assert.ok(path.update(col, before, b, b.distanceTo(before)));
    assert.equal(path.count, 0);
    assert.equal(path.tail, 0);
  }
});
test('two pins divide a taut line across a facade and the hook retracts in reverse order', () => {
  const col = world(box(0, 0)),
    path = new CablePath();
  const a = point(-10, 6, 2.3),
    b = point(10, 9, 2.3);
  assert.ok(path.update(col, a, b, a.distanceTo(b)));
  assert.equal(path.count, 2);
  assert.ok(path.near.x < 0 && path.far.x > 0 && path.near.z > 3);
  audit(col, path, a, b);
  const last = path.far.clone(),
    first = path.near.clone();
  assert.ok(!path.retract(b, a, b.distanceTo(last)));
  assert.equal(path.count, 1);
  assert.ok(b.equals(last));
  assert.ok(!path.retract(b, a, b.distanceTo(first)));
  assert.equal(path.count, 0);
  assert.ok(b.equals(first));
  assert.ok(path.retract(b, a, b.distanceTo(a) + 0.01));
  assert.ok(a.equals(b));
});
test('a collapsed wall removes the pivot and a shortened rampart or opened shutter cannot leave a floating wire', () => {
  const a = point(-8, 6, -3.5),
    b = point(2, 8, 8);
  for (const change of ['remove', 'lower']) {
    const wall = box(0, 0),
      col = world(wall),
      path = new CablePath();
    wall.rampart = change === 'lower';
    assert.ok(path.update(col, a, b, 15));
    assert.ok(path.count);
    if (change === 'remove') col.remove(wall);
    else {
      wall.c.y = 1.5;
      wall.planes[2][3] = 1.5;
    }
    assert.ok(path.update(col, a, b, 15));
    assert.equal(path.count, 0);
  }
});
test('a high cable bends over a gable and a low one glances round a trunk', () => {
  const cases = [
    [new Convex(point(0, 4, 0), 0, prismPlanes(7, 4, 3), 10), point(0, 7.6, -7), point(0, 7.2, 7)],
    [new VCylinder(0, 0, 2, 0, 20), point(-10, 8, 1.73), point(10, 9, 1.73)],
  ];
  for (const [obstacle, base, tip] of cases) {
    const col = world(obstacle),
      path = new CablePath();
    assert.equal(clearLine(col, base, tip), false);
    assert.ok(path.update(col, base, tip, base.distanceTo(tip)));
    assert.ok(path.count >= 1 && path.count <= 2);
    audit(col, path, base, tip);
  }
});
test('deep obstructions reject impossible shortcuts and cap sudden correction', () => {
  const col = world(new Convex(point(0, 12, 0), 0, boxPlanes(5, 12, 15), 22));
  const a = point(-9, 6, 0),
    b = point(9, 6, 0),
    path = new CablePath();
  assert.equal(path.update(col, a, b, a.distanceTo(b)), false);
  assert.equal(path.count, 0);
  assert.equal(path.tail, 0);
  assert.ok(path.reconcile(a, b, 9) > 17.7);
});

test('two different buildings can carry a line without routing through either facade', () => {
  const a = point(-18, 7, 2.1),
    b = point(18, 8, 2.1);
  const wallA = box(-5, 0),
    wallB = box(5, 0);
  const col = world(wallA, wallB),
    path = new CablePath();
  assert.ok(path.update(col, a, b, 36));
  assert.equal(path.count, 2);
  assert.ok(path.near.x < -7.9 && path.far.x > 7.9);
  audit(col, path, a, b);
  col.remove(wallA);
  assert.ok(path.update(col, a, b, 36));
  assert.ok(path.near.x > 1.5);
  audit(col, path, a, b);
  col.remove(wallB);
  assert.ok(path.update(col, a, b, 36));
  assert.equal(path.count, 0);
});
test('a pin follows a lifting gate and releases when it passes below the line', async () => {
  const { sealCollider, setSealHeight } = await import('../src/ramparts.js');
  const wall = sealCollider(-3, 6, 6, 28),
    col = world(wall);
  const path = new CablePath(),
    base = point(0, 7, -10),
    tip = point(0, 7, 10);
  for (const height of [7.1, 8.3, 9.4, 8.5, 7.6]) {
    setSealHeight(wall, height);
    assert.ok(path.update(col, base, tip, 20));
    assert.equal(path.count, height === 7.1 ? 1 : 2);
    assert.ok(
      path.near.y >= height &&
        path.near.y <= height + 0.3 &&
        (path.count === 1 || Math.abs(path.far.y - path.near.y) < 1e-6),
    );
    audit(col, path, base, tip);
  }
  setSealHeight(wall, 6);
  assert.ok(path.update(col, base, tip, 20));
  assert.equal(path.count, 0);
});
