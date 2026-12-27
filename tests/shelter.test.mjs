import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { boxPlanes, Convex, VCylinder } from '../src/collision.js';
import { Shelter, originX, originZ } from '../src/shelter.js';

const house = (x, z, yaw = 0, height = 15) => {
  const c = new Convex(new Vector3(x, height / 2, z), yaw, boxPlanes(6, height / 2, 3), 17);
  c.house = { top: height + 3, dead: false };
  return c;
};

function sample(atlas, x, z) {
  const index = ((z - originZ) * atlas.texture.image.width + x - originX) * 2;
  return atlas.pixels.slice(index, index + 2);
}

test('rotated foundations, narrow trunks and overhead spans preserve ground shelter', () => {
  const atlas = new Shelter();
  const high = house(43, 711);
  high.c.y += 22;
  atlas.bake([house(10, -10, Math.PI / 2), new VCylinder(55, 45, 1.25, 0, 72), high]);
  assert.equal(sample(atlas, 10, -5)[1], 36);
  assert.equal(sample(atlas, 15, -10)[1], 0);
  assert.ok(sample(atlas, 13, -10)[0] > sample(atlas, 17, -10)[0]);
  assert.equal(sample(atlas, 55, 45)[1], 144);
  assert.equal(sample(atlas, 43, 711)[0], 0);
  assert.equal(sample(atlas, -201, 511)[0], 0);
  assert.equal(atlas.flush(), 0);
});

test('batched demolition and repair leave neighboring shadows unchanged', () => {
  const atlas = new Shelter(),
    a = house(1, 15),
    b = house(7, 12, 0, 8);
  atlas.bake([a, b, house(184, -12)]);
  const loaded = atlas.pixels.slice();
  a.house.dead = true;
  atlas.invalidate(a.house);
  atlas.invalidate(a.house);
  const n = atlas.flush();
  assert.ok(n > 0 && n < atlas.bins.size);
  assert.equal(sample(atlas, -3, 15)[1], 0);
  assert.equal(sample(atlas, 2, 13)[1], 22);
  const next = new Shelter();
  next.bake([b, house(184, -12)]);
  assert.deepEqual(atlas.pixels, next.pixels);
  a.house.dead = false;
  atlas.invalidate(a.house);
  atlas.flush();
  assert.deepEqual(atlas.pixels, loaded);
});
