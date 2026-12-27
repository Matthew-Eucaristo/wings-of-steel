import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Scene, MeshStandardMaterial } from 'three';
import { CollisionWorld } from '../src/collision.js';
import { Ramparts, blockAt } from '../src/ramparts.js';
import { Shelter } from '../src/shelter.js';
function fort() {
  const fragments = [],
    dropped = [],
    scene = new Scene(),
    col = new CollisionWorld();
  const shelter = new Shelter();
  const parts = new Ramparts(
    {
      col,
      scene,
      shelter,
      spawnChunk(...args) {
        fragments.push(args);
      },
      marks: { hide() {}, place() {} },
      gameRef: {
        vfx: { dust() {} },
        audio: {},
        onHouseCollapse(b) {
          dropped.push(b);
        },
      },
    },
    new MeshStandardMaterial(),
    380,
    14,
    58,
    0.05,
  );
  col.build();
  shelter.bake(col.statics);
  return { parts, fragments, dropped, col, shelter, scene };
}
const point = (yaw, y, d = 380) => new Vector3(d * Math.sin(yaw), y, d * Math.cos(yaw));
const ray = (col, yaw, y) => col.raycast(point(yaw, y, 356), point(yaw, 0, 1), 56, { dynamics: false });
const up = new Vector3(0, 1, 0);

test('continuous inner faces, correctly wound walkable tops, a single gated opening', () => {
  const { parts, col, scene } = fort();
  assert.equal(scene.children.length, 1);
  assert.equal(ray(col, 0, 12), null);
  const normal = parts.mesh.geometry.attributes.normal;
  assert.ok(normal.getY(16) > 0.999);
  for (const p of parts.piers) {
    for (const offset of [-0.499999, 0, 0.499999]) {
      const hit = ray(col, p.yaw + parts.angle * offset, 2);
      assert.ok(hit && hit.collider === p.collider);
      assert.ok(hit.normal.dot(point(p.yaw, 0, 1)) < -0.999);
    }
    const top = col.raycast(point(p.yaw, 62, 386), up.clone().negate(), 8);
    assert.equal(top.t, 4);
    assert.equal(top.normal.y, 1);
  }
});

test('break a middle course, keep the ledge, detach high anchors and expose two end caps', () => {
  const { parts, col, fragments, dropped, shelter } = fort();
  const pier = parts.piers[16],
    hit = point(pier.yaw, 36),
    geom = parts.mesh.geometry;
  const high = blockAt(pier.collider, hit),
    low = blockAt(pier.collider, point(pier.yaw, 2));
  assert.equal(high.level, 2);
  const indices = geom.index.array,
    initial = geom.drawRange.count;
  assert.equal(parts.blast(hit, 7, 220), 0);
  assert.equal(parts.blast(hit, 7, 220), 1);
  assert.deepEqual(dropped, [high, pier.blocks[3]]);
  assert.ok(!low.dead && high.dead);
  assert.equal(fragments.length, 16);
  assert.equal(pier.standing, 2);
  assert.equal(pier.top, 29);
  assert.equal(ray(col, pier.yaw, 32), null);
  assert.equal(ray(col, pier.yaw, 12).collider, pier.collider);
  assert.equal(col.raycast(point(pier.yaw, 40, 386), new Vector3(0, -1, 0), 13).t, 11);
  assert.equal(indices, geom.index.array);
  assert.equal(initial - geom.drawRange.count, 90);
  assert.ok(shelter.flush() > 0);
  assert.equal(parts.reset(), false);
  assert.equal(geom.drawRange.count, initial);
  assert.ok(!high.dead && !low.dead && high.hp === high.maxHp);
  assert.ok(ray(col, pier.yaw, 54));
});

test('destroyed support drops the entire stack and permits traversal at ground level', () => {
  const { parts, col, dropped } = fort();
  const pier = parts.piers[42],
    hit = point(pier.yaw, 3);
  const normal = new Vector3();
  const sphere = (p) => col.nearby(p, []).some((c) => c.sphere(p, 0.48, normal) > 0);
  assert.ok(sphere(hit));
  assert.equal(parts.blast(hit, 6, 200), 0);
  assert.equal(parts.blast(hit, 6, 200), 1);
  assert.equal(dropped.length, 4);
  for (let r = 378; r < 396; r += 0.1) assert.ok(!sphere(point(pier.yaw, 2, r)));
  assert.equal(col.raycast(point(pier.yaw, 4, 410), point(pier.yaw, 0, -1), 55), null);
  assert.ok(ray(col, parts.piers[43].yaw, 2));
  assert.equal(parts.reset(), true);
  col.build();
  assert.ok(sphere(hit));
  assert.equal(col.statics.length, parts.piers.length);
  assert.equal(parts.reset(), false);
});

import { sealCollider, setSealHeight } from '../src/ramparts.js';
test('the closing gate blocks only the finished courses and reopens on reset', () => {
  const { col } = fort();
  const gate = col.add(sealCollider(380, 42, 14, 58 * 0.52));
  col.build();
  const forward = new Vector3(0, 0, 1);
  const check = (y) => col.raycast(new Vector3(0, y, 320), forward, 100);
  assert.equal(check(4), null);
  setSealHeight(gate, 15.08);
  assert.equal(check(4).collider, gate);
  assert.equal(check(17), null);
  setSealHeight(gate, 30.16);
  assert.equal(check(26).collider, gate);
  assert.equal(check(33), null);
  setSealHeight(gate, 0);
  assert.equal(check(4), null);
});

import { terrainState } from '../src/campaign/terrain.js';

test('rewinding a siege restores a ledge and its shot collision without a second collapse', () => {
  const { parts, col, dropped, fragments } = fort();
  const world = { houses: [], market: { stalls: [] }, ramparts: parts };
  const pier = parts.piers[27],
    neighbour = parts.piers[28];
  const step = (pier, i, damage) => parts.strike(pier.blocks[i], point(pier.yaw, i * 14.5 + 4), damage);
  step(pier, 2, 390);
  step(pier, 1, 20);
  step(neighbour, 0, 400);
  const mark = terrainState(world);
  step(pier, 0, 380);
  const count = [dropped.length, fragments.length];
  assert.equal(parts.reset(mark), true);
  col.build();
  assert.equal(pier.standing, 2);
  assert.equal(pier.blocks[1].hp, pier.blocks[1].maxHp - 20);
  assert.equal(ray(col, pier.yaw, 36), null);
  assert.equal(ray(col, pier.yaw, 17).collider, pier.collider);
  assert.equal(ray(col, neighbour.yaw, 4), null);
  assert.equal(parts.reset(mark), false);
  assert.deepEqual([dropped.length, fragments.length], count);
  assert.equal(parts.reset(), true);
  col.build();
  assert.equal(ray(col, pier.yaw, 44).collider, pier.collider);
  assert.equal(ray(col, neighbour.yaw, 4).collider, neighbour.collider);
  assert.equal(col.statics.length, parts.piers.length);
});
