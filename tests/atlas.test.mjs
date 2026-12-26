import test from 'node:test';
import assert from 'node:assert/strict';
import { projection } from '../src/atlas.js';
import { CITY, WATERWORKS, AIRYARD } from '../src/field.js';

test('clicking a map coordinate selects the same physical point in every sector', () => {
  for (const zone of [CITY, WATERWORKS, AIRYARD]) {
    const { toMap, toWorld } = projection(zone);
    assert.deepEqual(toMap(zone), [420, 420]);
    for (const dx of [-130, -0.1, 0, 105])
      for (const dz of [-137, 0, 55]) {
        const pt = { x: zone.x + dx, z: zone.z + dz };
        const uv = toMap(pt),
          next = toWorld(...uv);
        assert.ok(Math.abs(next.x - pt.x) < 1e-8 && Math.abs(next.z - pt.z) < 1e-8);
        assert.equal(Math.sign(uv[0] - 420), Math.sign(dx));
        assert.equal(Math.sign(uv[1] - 420), Math.sign(dz));
      }
  }
});
