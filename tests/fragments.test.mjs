import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3, Matrix4 } from 'three';
import { neckGuard, plateParts } from '../src/entities/plate.js';
import { Fragments } from '../src/fragments.js';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';

function fixture() {
  const scene = new Group(),
    neck = new Group();
  neck.position.set(2, 13, 3);
  neck.rotation.set(0.41, -0.612, 0.19);
  neck.scale.setScalar(1.93);
  scene.add(neck);
  const guard = neckGuard(neck);
  const pieces = new Fragments(scene);
  scene.updateMatrixWorld(true);
  const col = new CollisionWorld();
  col.add(new Convex(new Vector3(0, 3, 0), 0, boxPlanes(20, 3, 20), 29));
  col.build();
  return { neck, guard, pieces, col };
}

test('the separated guard matches all vertices on the animated neck at fracture time', () => {
  const { neck, guard, pieces, col } = fixture();
  pieces.breakGuard(neck);
  pieces.update(0, col);
  assert.equal(pieces.metal.mesh.count, plateParts.count);
  const part = plateParts.geo.attributes.position;
  const all = guard.geometry.attributes.position;
  assert.equal(all.count, part.count * plateParts.count);
  const m = new Matrix4(),
    a = new Vector3(),
    b = new Vector3();
  for (let i = 0; i < plateParts.count; i++) {
    pieces.metal.mesh.getMatrixAt(i, m);
    for (let j = 0; j < part.count; j++) {
      a.fromBufferAttribute(part, j).applyMatrix4(m);
      b.fromBufferAttribute(all, j + i * part.count).applyMatrix4(neck.matrixWorld);
      assert.ok(a.distanceTo(b) < 0.00001);
    }
  }
});

test('shards reflect from the roof, fade out and reuse a bounded number of slots', () => {
  const { pieces, col, neck } = fixture();
  pieces.breakGuard(neck);
  const shard = pieces.metal.items[0];
  shard.v.set(1, -95, 0.1);
  shard.p.set(2, 8, 3);
  pieces.update(0.04, col);
  assert.ok(shard.p.y > 6 && shard.v.y > 0);
  for (let i = 0; i < 60; i++) {
    pieces.debris(neck.position, 16, 9);
    pieces.breakGuard(neck);
  }
  pieces.update(0.016, col);
  assert.equal(pieces.metal.mesh.count, 40);
  assert.equal(pieces.rock.mesh.count, 96);
  for (let frame = 0; frame < 240; frame++) pieces.update(1 / 60, col);
  for (const d of [pieces.rock, pieces.metal]) {
    assert.ok(!d.live && !d.mesh.visible && !d.mesh.count);
    assert.ok(d.mesh.instanceMatrix.array.every(Number.isFinite));
  }
  pieces.debris(neck.position, 3, 8);
  pieces.update(0.05, col);
  assert.equal(pieces.rock.mesh.count, 3);
  pieces.reset();
  pieces.update(0.05, col);
  assert.equal(pieces.rock.mesh.count, 0);
});
