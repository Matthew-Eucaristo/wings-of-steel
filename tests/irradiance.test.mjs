import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Color, Vector3 } from 'three';
import { Convex, boxPlanes } from '../src/collision.js';
import { Shelter, originX, originZ } from '../src/shelter.js';
import { address } from '../src/windows.js';

function brick(x, z, color) {
  const a = new Convex(new Vector3(x, 9, z), 0, boxPlanes(3, 9, 7), 14);
  a.house = { top: 18, dead: false, plaster: new Color(color) };
  return a;
}
const read = (s, x, z, floor = 0) => {
  const { nx, nz, data } = s.probes;
  const i = 4 * (Math.floor((x - originX) / 4) + nx * (Math.floor((z - originZ) / 4) + nz * floor));
  return Array.from(data.subarray(i, i + 4));
};
test('an occluded alley receives coloured fill below the roofs and open sky above', () => {
  const s = new Shelter();
  s.bake([brick(0, 2, 0xff3311), brick(14, 2, 0xff3311)]);
  const [r, g, b, shelter] = read(s, 6, 2);
  assert.ok(shelter >= 72 && r > g && r > b);
  assert.equal(read(s, 6, 2, 4)[3], 0);
  assert.ok(read(s, 6, 2, 2)[3] < shelter);
  assert.deepEqual(read(s, 90, 90), [0, 0, 0, 0]);
});
test('changes to the skyline propagate across tiles and a rollback restores exact probe values', () => {
  const a = brick(27, 2, 0x9999ff);
  const s = new Shelter();
  s.bake([a, brick(-98, 2, 0xa05242)]);
  const sample = read(s, 38, 2),
    far = read(s, -90, 2),
    version = s.probes.texture.version;
  assert.ok(sample[2] > sample[0]);
  a.house.dead = true;
  s.invalidate(a.house);
  s.flush();
  assert.deepEqual(read(s, 38, 2), [0, 0, 0, 0]);
  assert.deepEqual(read(s, -90, 2), far);
  assert.equal(s.probes.texture.version, version + 1);
  s.flush();
  assert.equal(s.probes.texture.version, version + 1);
  a.house.dead = false;
  s.invalidate(a.house);
  s.flush();
  assert.deepEqual(read(s, 38, 2), sample);
  s.bake([a]);
  assert.deepEqual(read(s, -90, 2), [0, 0, 0, 0]);
});
test('a stable apartment ID belongs to each wall, never to floors, ceilings or gables', () => {
  const geo = address(new BoxGeometry(1, 2, 3), 51);
  const values = geo.attributes.address.array;
  const ids = new Set();
  for (let i = 0; i < 6; i++) {
    const face = values.slice(i * 4, (i + 1) * 4);
    assert.equal(new Set(face).size, 1);
    if (i === 2 || i === 3) assert.equal(face[0], -1);
    else ids.add(face[0]);
  }
  assert.equal(ids.size, 4);
  address(geo, -1);
  assert.ok(geo.attributes.address.array.every((k) => k === -1));
});
