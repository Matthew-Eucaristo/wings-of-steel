import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { WorksLight } from '../src/city/worksLight.js';
import { millUV, foundryDetails } from '../src/city/factory.js';
import { CollisionWorld } from '../src/collision.js';
import { yardPlan } from '../src/yardPlan.js';
import { dressChunk } from '../src/destruction.js';

const plan = yardPlan(7319).map((h, i) => ({ ...h, siding: i + 1 }));
test('The working shift has local lighting and no residue after collapse or seed changes', () => {
  const lamp = new WorksLight();
  const [h, ...rest] = plan;
  lamp.rebuild([{ houses: plan }]);
  const before = lamp.data.slice();
  assert.ok(before.some((x) => x > 0));
  const version = lamp.texture.version;
  assert.ok(!lamp.flush());
  lamp.invalidate({ x: 0, z: 0 });
  assert.ok(!lamp.flush());
  assert.equal(lamp.texture.version, version);
  h.dead = true;
  lamp.invalidate(h);
  assert.ok(lamp.flush());
  const after = lamp.data.slice();
  assert.notDeepEqual(after, before);
  lamp.rebuild([{ houses: rest }]);
  assert.deepEqual(lamp.data, after);
  h.dead = false;
  lamp.rebuild([{ houses: [...rest, h] }]);
  assert.deepEqual(lamp.data, before);
  lamp.rebuild([]);
  assert.ok(lamp.data.every((x) => x === 0));
});
test('Foundry vents agree with cable casts and stay outside the central landing space', () => {
  const col = new CollisionWorld();
  const list = [];
  const flat = plan.filter((h) => h.flat);
  for (const house of flat) {
    const geometry = foundryDetails(house, 0, house.siding, (c) => {
      list.push(c);
      col.add(c);
    });
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(geometry.index.count < 18000);
  }
  col.build();
  assert.equal(list.length, 2 * flat.length);
  const down = new T.Vector3(0, -1, 0);
  for (const fan of list) {
    const hit = col.raycast(new T.Vector3(fan.x, 60, fan.z), down, 60);
    assert.equal(hit.collider, fan);
    assert.equal(hit.hookable, true);
    assert.ok(Math.abs(hit.point.y - fan.y1) < 1e-6);
  }
  for (const h of flat) assert.equal(col.raycast(new T.Vector3(h.x, 60, h.z), down, 60)?.surface, 'ground');
});
test('Side and front windows fill whole bays and roof vents never exceed the peak', () => {
  for (const h of plan.filter((x) => !x.flat).slice(0, 4)) {
    const mesh = new T.BoxGeometry(h.w, h.h - 1.2, h.d);
    const { uv } = mesh.attributes;
    const count = uv.count;
    mesh.setAttribute('color', new T.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    for (let i = 0; i < count; i++) {
      uv.setXY(i, (uv.getX(i) * (i < 8 ? h.d : h.w)) / 8, (uv.getY(i) * (h.h - 1.2)) / 6.4);
    }
    millUV(mesh, h.w, h.d, h.h);
    for (const v of uv.array) assert.ok(Math.abs(v - Math.round(v)) < 0.0001);
    const detail = foundryDetails(h, h.d * 0.39, h.siding, () => assert.fail('Unexpected fan'));
    detail.computeBoundingBox();
    assert.ok(detail.boundingBox.max.y < h.h + h.d * 0.39 + 0.16);
  }
});
test('Rubble keeps the spacing of foundry openings and drops that state after pool reuse', () => {
  const c = { m: new T.Object3D(), kind: 'wall' };
  c.m.scale.set(5.46, 5.25, 0.4);
  dressChunk(c, plan[0]);
  assert.equal(c.uScale, 1);
  assert.equal(c.vScale, 1);
  dressChunk(c);
  assert.ok(c.uScale > 1.4 && c.vScale > 1.7);
});
