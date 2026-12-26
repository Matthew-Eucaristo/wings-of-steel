import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { compileSection, distanceToHouse, DebrisBatch } from '../src/destruction.js';
import { CollisionWorld, Convex, RingWall, boxPlanes } from '../src/collision.js';
import { ridge } from '../src/horizon.js';

test('destruction compacts indices and restores without allocating new geometry', () => {
  const scene = new T.Scene(),
    mat = new T.MeshBasicMaterial();
  const section = { houses: [], meshes: [] };
  for (let i = 0; i < 3; i++)
    section.houses.push({
      lists: { walls: [new T.BoxGeometry().translate(i * 5, 0, 0)], roofs: [], stones: [], trim: [] },
    });
  compileSection(section, { walls: mat }, scene);
  const mesh = section.meshes[0],
    geometry = mesh.geometry,
    original = geometry.index.array.slice();
  const mid = section.houses[1];
  mid.dead = true;
  mesh.userData.rebuild();
  assert.equal(geometry.drawRange.count, 72);
  assert.deepEqual(geometry.index.array.slice(36, 72), original.slice(72, 108));
  mid.dead = false;
  mesh.userData.rebuild();
  assert.equal(geometry.drawRange.count, 108);
  assert.deepEqual(geometry.index.array, original);
  assert.equal(geometry, mesh.geometry);
});
test('static grid removes each collider from every cell immediately', () => {
  const world = new CollisionWorld();
  const collider = world.add(new Convex(new T.Vector3(40, 12, 40), 0, boxPlanes(10, 12, 10), 21));
  world.build();
  const start = new T.Vector3(40, 12, 12),
    dir = new T.Vector3(0, 0, 1);
  assert.equal(world.raycast(start, dir, 40).collider, collider);
  world.remove(collider);
  assert.equal(world.raycast(start, dir, 40), null);
  for (const list of world.grid.values()) assert.equal(list.length, 0);
  world.add(collider);
  world.build();
  assert.equal(world.raycast(start, dir, 40).t, 18);
});
test('the breach has an open path and closes with the seal', () => {
  const world = new CollisionWorld(),
    wall = world.add(new RingWall(380, 14, 58, 0, 0.05));
  world.build();
  const origin = new T.Vector3(0, 4, 320),
    dir = new T.Vector3(0, 0, 1);
  assert.equal(world.raycast(origin, dir, 100), null);
  wall.sealed = true;
  assert.equal(world.raycast(origin, dir, 100).t, 60);
});
test('blast distance respects house yaw, sloped eaves and altitude', () => {
  const h = { x: 0, z: 0, w: 8, d: 16, h: 10, top: 14, yaw: Math.PI / 2 };
  const distance = (x, y, z) => distanceToHouse(new T.Vector3(x, y, z), h);
  assert.equal(distance(0, 4, 6), 2);
  assert.equal(distance(6, 4, 0), 0);
  assert.equal(distance(0, 16, 0), 2);
  assert.equal(distance(8, 16, 0), 6);
});
test('debris batch splits by material and clears when resetting a mission', () => {
  const scene = new T.Scene();
  const batch = new DebrisBatch(
    scene,
    new T.BoxGeometry(),
    { wall: new T.MeshBasicMaterial(), wood: new T.MeshBasicMaterial() },
    10,
  );
  batch.sync(['wall', 'wall', 'wood'].map((kind) => ({ kind, m: new T.Object3D() })));
  assert.equal(batch.meshes.wall.count, 2);
  assert.equal(batch.meshes.wood.count, 1);
  batch.sync([]);
  assert.ok(batch.all.every((mesh) => mesh.count === 0));
});
test('continuous mountain geometry is reproducible and finite', () => {
  const g = ridge(0),
    h = ridge(0);
  assert.deepEqual(g.attributes.position.array, h.attributes.position.array);
  for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
  assert.ok(g.index.array.every((i) => i < g.attributes.position.count));
});

import { debrisShapes, stepDebris } from '../src/destruction.js';

test('debris gets distinct finite profiles, collides with standing masonry, then sleeps flat', () => {
  const shapes = debrisShapes();
  for (const geo of Object.values(shapes)) {
    assert.ok(geo.attributes.position.count > 36);
    for (const a of Object.values(geo.attributes)) assert.ok(a.array.every(Number.isFinite));
  }
  const col = new CollisionWorld();
  col.add(new Convex(new T.Vector3(4, 2, 0), 0, boxPlanes(0.6, 4, 3), 5));
  col.build();
  for (const hz of [24, 60, 144]) {
    const m = new T.Object3D();
    m.position.set(0, 4, 0);
    m.scale.set(0.5, 4, 0.5);
    m.rotation.set(0.3, 0.8, -0.48);
    const body = {
      m,
      v: new T.Vector3(12, 3, 0),
      rv: new T.Vector3(0.8, 0.3, 1.1),
      halfH: 0.18,
      age: 0,
      dustCd: 0,
    };
    let bounced = false;
    for (let i = 0; i < hz * 9; i++) {
      stepDebris(body, 1 / hz, col);
      if (body.v.x < 0) bounced = true;
      assert.ok(body.m.position.x < 3.4);
    }
    assert.ok(bounced);
    assert.ok(body.sleep);
    assert.ok(m.position.y > 0.18 && m.position.y < 0.32);
  }
});
