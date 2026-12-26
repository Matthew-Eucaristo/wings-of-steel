import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { Masonry } from '../src/district.js';
import { markPart, trimLevel } from '../src/city/ornament.js';
import { compileSection } from '../src/destruction.js';

function district() {
  const houses = [];
  for (let i = 0; i < 8; i++) {
    const x = i * 20;
    const a = new Masonry(x, 0, 0);
    a.bands = [];
    a.box(0, 1, 0, 0.25, 0.25, 0.25, 0xff0000);
    a.box(0, 2, 0, 3, 3, 0.68, 0xffffff);
    a.box(0, 3, 0, 1, 1, 0.68, 0x00ff00);
    houses.push({
      x,
      z: 0,
      top: 10,
      w: 6,
      d: 6,
      dead: false,
      lists: { walls: [], roofs: [], stones: [], trim: [a.geometry()] },
    });
  }
  const section = { houses, meshes: [] };
  compileSection(section, { trim: new T.MeshBasicMaterial() }, new T.Scene());
  return section;
}

test('Single fittings stay intact and crossing the threshold has a buffer', () => {
  const bands = [];
  markPart(bands, 3, 39, 0.18, 0.2, 0.45);
  markPart(bands, 39, 75, 10, 0.24, 0.32);
  assert.deepEqual(bands, [3, 39, 3, 39, 75, 1]);
  assert.equal(trimLevel(100, 57, 3), 3);
  assert.equal(trimLevel(100, 57, 2), 2);
  assert.equal(trimLevel(100, 170, 1), 1);
  assert.equal(trimLevel(100, 173, 1), 0);
});
test('Frustum changes reuse vertices, compact whole houses, and skip uploads while the selection is stable', () => {
  const { detail, houses } = district();
  const g = detail.geometry,
    attr = g.index,
    initial = attr.array.slice();
  const all = { intersectsSphere: () => true };
  const p = new T.Vector3(70, 6, 0);
  detail.userData.select(p, 200, all);
  assert.equal(g.drawRange.count, initial.length);
  const version = attr.version;
  const sorted = attr.array.slice();
  assert.deepEqual(Array.from(sorted).sort(), Array.from(initial).sort());
  for (let k = 0; k < 10; k++) detail.userData.select(p, 200, all);
  assert.equal(attr.version, version);
  houses[3].dead = true;
  detail.userData.rebuild();
  assert.equal(g.drawRange.count, 756);
  assert.equal(attr.array[324], sorted[432]);
  houses[3].dead = false;
  detail.userData.rebuild();
  assert.deepEqual(attr.array, sorted);
  const onlyFar = { intersectsSphere: (s) => s.center.x === 140 };
  detail.userData.select(new T.Vector3(0, 6, 0), 100, onlyFar);
  assert.equal(g.drawRange.count, 36);
  assert.ok(attr.array[0] >= 7 * 72);
  assert.equal(g.attributes.position.count, 576);
  detail.userData.select(new T.Vector3(0, 600, 0), 200, all);
  assert.ok(!detail.visible);
  assert.equal(g.drawRange.count, 0);
  detail.userData.select(p, 200, all);
  assert.deepEqual(attr.array, sorted);
  assert.ok(detail.visible);
});
