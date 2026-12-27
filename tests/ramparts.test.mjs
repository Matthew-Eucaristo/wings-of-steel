import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Scene, MeshStandardMaterial } from 'three';
import { CollisionWorld } from '../src/collision.js';
import { Watch } from '../src/city/watch.js';
import { stoneWallTextures } from '../src/materials/recipe.js';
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

test('merlons stop a flying pilot, expose individual edges for hooks, then fall with their course', () => {
  const { parts, col } = fort();
  const down = new Vector3(0, -1, 0),
    n = new Vector3();
  for (const i of [0, 23, 73, 81, 125, 159]) {
    const pier = parts.piers[i],
      row = pier.collider.merlons;
    for (const b of row) {
      const a = b.c.clone().setY(66);
      const hit = col.raycast(a, down, 11);
      assert.equal(hit.collider, b);
      assert.ok(Math.abs(hit.point.y - 60.4) < 0.000001);
      assert.equal(blockAt(b, hit.point), pier.blocks[3]);
      assert.ok(pier.collider.sphere(b.c.clone().setY(60.62), 0.42, n) > 0.19);
      assert.ok(n.y > 0.99);
      const fwd = point(pier.yaw, 0, 1),
        from = b.c.clone().addScaledVector(fwd, -16);
      assert.equal(col.raycast(from, fwd, 18).collider, b);
    }
    const slot = row[0].c.clone().lerp(row[1].c, 0.5);
    assert.equal(pier.collider.sphere(slot, 0.42, n), 0);
    assert.equal(col.raycast(slot, down, 10).point.y, 58);
    parts.strike(pier.blocks[3], row[1].c, 200);
    assert.equal(col.raycast(row[1].c.clone().setY(66), down, 17), null);
    assert.equal(pier.collider.sphere(row[1].c, 0.42, n), 0);
    parts.reset();
    assert.equal(col.raycast(row[1].c.clone().setY(66), down, 9).collider, row[1]);
  }
  assert.equal(parts.piers.length, col.statics.length);
});

test('boots resolve toward the walk at the seam with a raised block', () => {
  const { parts } = fort();
  const n = new Vector3(),
    r = 0.42;
  for (const p of parts.piers) {
    for (const b of p.collider.merlons) {
      const pos = b.c
        .clone()
        .setY(58.02)
        .addScaledVector(point(p.yaw, 0, 1), -0.89);
      for (let i = 0; i < 2; i++) {
        const d = p.collider.sphere(pos, r, n);
        assert.ok(d > 0 && n.y >= 0);
        pos.addScaledVector(n, d);
      }
      assert.ok(Math.abs(pos.y - 58.42) < 1e-6);
      assert.ok(p.collider.sphere(pos, r, n) < 1e-6);
    }
  }
});

test('battlements keep their floor, cover and lights through LOD changes and only lose fallen courses', () => {
  const { parts, col } = fort();
  const w = parts.world;
  w.lampPower = { value: 0.8 };
  w.ramparts = parts;
  w.street = { visible: () => true };
  const watch = new Watch(w);
  watch.guard(0, 377, 0, 64);
  watch.tower(21, 355, 0, 42);
  col.build();
  const eye = new Vector3(0, 54, 354);
  watch.update(eye, 1, 2);
  assert.equal(watch.house.count, 1);
  assert.equal(watch.farGate.count, 0);
  assert.equal(watch.turret.count, 1);
  const girt = watch.girt.count,
    line = watch.line.count;
  const down = new Vector3(0, -1, 0);
  for (const [x, z, y] of [
    [0, 377, 64.16],
    [-4.8, 373.5, 66.45],
    [4.8, 373.5, 66.45],
    [0, 373.5, 66.45],
  ]) {
    const hit = col.raycast(new Vector3(x, 71, z), down, 9);
    assert.ok(hit?.hookable && Math.abs(hit.point.y - y) < 1e-6);
  }
  const p = parts.piers[4];
  parts.strike(p.blocks[2], point(p.yaw, 40), 1e4);
  watch.update(eye, 1, 2);
  assert.equal(watch.girt.count, girt - 2);
  assert.equal(watch.line.count, line - 1);
  assert.equal(watch.house.count, 1);
  parts.reset();
  watch.update(eye, 1, 2);
  assert.equal(watch.girt.count, girt);
  assert.equal(watch.line.count, line);
  const revisions = watch.all.map((m) => m.instanceMatrix.version);
  watch.update(eye, 1, 2);
  assert.deepEqual(
    watch.all.map((m) => m.instanceMatrix.version),
    revisions,
  );
  watch.update(eye.set(0, 32, 241), 1, 2);
  assert.equal(watch.house.count, 1); // inside hysteresis
  watch.update(eye.set(0, 32, 134), 1, 2);
  assert.equal(watch.farGate.count, 1);
  assert.equal(watch.house.count, 0);
  assert.equal(watch.farTurret.count, 1);
  assert.ok(watch.farLine.visible && !watch.line.visible);
  watch.update(eye.set(0, 32, 241), 1, 2);
  assert.equal(watch.farGate.count, 1); // approach from the other side
  w.street.visible = () => false;
  watch.update(eye, 1, 2);
  assert.ok(watch.all.every((m) => !m.visible && !m.count));
});

test('split limestone gives the same complete colour and tangent maps in each worker', (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'OffscreenCanvas', before);
    else delete globalThis.OffscreenCanvas;
  });
  globalThis.OffscreenCanvas = class {
    getContext() {
      return this;
    }
    createImageData(w, h) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    }
    putImageData(image) {
      this.data = image.data;
    }
  };
  const first = stoneWallTextures(),
    second = stoneWallTextures();
  assert.equal(first.map.srgb, true);
  assert.equal(first.normalMap.srgb, false);
  for (const key of ['map', 'normalMap']) {
    const pix = first[key].canvas.data;
    assert.equal(pix.length, 512 * 512 * 4);
    assert.deepEqual(pix, second[key].canvas.data);
    let lo = 255,
      hi = 0;
    for (let i = 0; i < pix.length; i += 4) {
      hi = Math.max(hi, pix[i]);
      lo = Math.min(lo, pix[i]);
      if (pix[i + 3] !== 255 || !pix[i + 2]) assert.fail('missing texel ' + i);
      if (key === 'normalMap') {
        const x = pix[i] / 127.5 - 1,
          y = pix[i + 1] / 127.5 - 1,
          z = pix[i + 2] / 127.5 - 1;
        if (z < 0.25 || Math.abs(x * x + y * y + z * z - 1) > 0.015) assert.fail('invalid normal ' + i);
      }
    }
    assert.ok(hi - lo > 100);
  }
});
