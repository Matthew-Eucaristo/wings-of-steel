import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { compileSection, distanceToHouse, DebrisBatch } from '../src/destruction.js';
import { CollisionWorld, Convex, boxPlanes } from '../src/collision.js';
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

import { dressChunk } from '../src/destruction.js';

test('facade chips retain their hues and distinct contours through compaction and pool reuse', () => {
  const house = { plaster: new T.Color('#dd9a70'), roofC: new T.Color('#325a89'), top: 16, h: 12 };
  const geo = debrisShapes(),
    scene = new T.Scene();
  const mats = Object.fromEntries(Object.keys(geo).map((k) => [k, new T.MeshStandardMaterial()]));
  const batch = new DebrisBatch(scene, geo, mats, 10);
  const next = () => ({ m: new T.Object3D(), kind: 'wall' });
  const a = next(),
    b = next();
  a.m.scale.set(3.68, 2.94, 0.5);
  let x = 1;
  const r = () => {
    x = (x * 16807) % 2147483647;
    return x / 2147483647;
  };
  dressChunk(a, house, r);
  dressChunk(b, house, r);
  batch.sync([a, b]);
  const { wall, roof } = batch.meshes;
  const data = wall.geometry.attributes.panelUV;
  assert.ok(Math.abs(data.getX(0) - 1) < 1e-5 && Math.abs(data.getY(0) - 1) < 1e-5);
  assert.notEqual(data.getX(0), data.getX(1));
  for (const group of batch.all) {
    assert.equal(group.geometry.morphAttributes.position.length, 3);
    for (const a of Object.values(group.geometry.morphAttributes))
      for (const m of a) assert.ok(m.array.every(Number.isFinite));
    assert.equal(group.morphTexture.image.height, 10);
  }
  assert.notDeepEqual(a.morphTargetInfluences, b.morphTargetInfluences);
  const pose = { morphTargetInfluences: [0, 0, 0] },
    c = new T.Color();
  wall.getMorphAt(0, pose);
  assert.ok(pose.morphTargetInfluences.every((v, i) => Math.abs(v - a.morphTargetInfluences[i]) < 1e-6));
  const upload = wall.morphTexture.version;
  batch.sync([a, b]);
  assert.equal(wall.morphTexture.version, upload);
  batch.sync([b]);
  wall.getMorphAt(0, pose);
  assert.ok(pose.morphTargetInfluences.every((v, i) => Math.abs(v - b.morphTargetInfluences[i]) < 1e-6));
  assert.equal(wall.count, 1);
  wall.getColorAt(0, c);
  assert.ok(c.r > c.b);
  a.kind = 'roof';
  dressChunk(a, house, r);
  batch.sync([b, a]);
  roof.getColorAt(0, c);
  assert.equal(roof.count, 1);
  assert.ok(c.r < c.b);
  assert.equal(batch.all.length, 4);
});

import { CITY, AIRYARD, WATERWORKS } from '../src/field.js';

test('neither mountain strip enters any playable sector or folds back through itself', () => {
  for (const layer of [0, 1]) {
    const g = ridge(layer);
    const { position: p, normal: n } = g.attributes;
    let maxY = 0;
    for (let i = 0; i < p.count; i++) {
      maxY = Math.max(maxY, p.getY(i));
      for (const zone of [CITY, AIRYARD, WATERWORKS]) {
        assert.ok(Math.hypot(p.getX(i) - zone.x, p.getZ(i) - zone.z) > zone.radius + 80);
      }
      assert.ok(n.getY(i) > 0);
    }
    assert.ok(maxY > (layer ? 600 : 200));
    assert.ok(g.index.count < 67000);
    g.dispose();
  }
});
