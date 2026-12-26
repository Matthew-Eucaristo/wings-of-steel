import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute } from 'three';
import { packStream } from '../src/entities/packed.js';
import { bakeRig } from '../src/entities/rigRecipe.js';
import { createRig } from '../src/entities/forge.js';

const attr = (data, n = 3) => new BufferAttribute(Float32Array.from(data), n);
const read = ({ array, size, normalized }) => new BufferAttribute(array, size, normalized);
test('worker keeps bind positions lossless and packs bounded streams without clipping or changing bone ids', () => {
  const a = attr([-0.975314, 0.201, -0.0843, 0, -1, 1]);
  assert.equal(packStream('position', a).array, a.array);
  const n = read(packStream('normal', a));
  assert.equal(n.array.constructor, Int16Array);
  for (let i = 0; i < a.count; i++)
    for (let j = 0; j < 3; j++)
      assert.ok(Math.abs(n.getComponent(i, j) - a.getComponent(i, j)) <= 0.5 / 32767 + 1e-7);
  for (const [name, data] of [
    ['uv', [-0.03, 0.41, 0.712]],
    ['skinWeight', [0.5, 0.5, 0]],
    ['color', [0.8, 1.03, 1]],
    ['normal', [1.001, 1, -1.04]],
  ]) {
    const full = attr(data);
    assert.equal(packStream(name, full).array, full.array);
  }
  for (const max of [255, 256]) {
    const original = new BufferAttribute(new Uint16Array([0, max, 1, 123]), 4);
    const out = packStream('skinIndex', original);
    assert.equal(out.array.constructor, max === 255 ? Uint8Array : Uint16Array);
    assert.deepEqual(Array.from(out.array), Array.from(original.array));
    assert.equal(out.normalized, false);
  }
});

test('relief has per-vertex finish, no extra skeleton, and a light distant profile on both crowned fighters', () => {
  for (const type of ['founder', 'warhammer', 'normal', 'armored']) {
    const spec = { type, seed: 274 };
    const { recipe, transfer } = bakeRig(spec);
    const metals = recipe.parts.filter((p) => p.slot === 'iron');
    assert.equal(metals.length, 3); // body and two independently severable arms
    const all = new Set();
    for (const p of metals) {
      const a = Object.fromEntries(p.attributes);
      const finish = read(a.aFinish);
      assert.equal(finish.itemSize, 2);
      assert.equal(finish.count, read(a.position).count);
      assert.equal(finish.normalized, true);
      assert.equal(finish.array.constructor, Uint8Array);
      assert.ok(transfer.includes(finish.array.buffer));
      for (let i = 0; i < finish.count; i++) all.add(finish.array[2 * i]);
    }
    assert.ok(all.size >= 3);
    const t = createRig(spec),
      f = t.distanceMesh;
    assert.ok(f.geometry.index.count / 3 < 2000);
    assert.ok(f.geometry.attributes.normal.array.every(Number.isFinite));
    const geo = f.geometry.attributes;
    const head = f.skeleton.bones.indexOf(t.head);
    let top = -Infinity;
    for (let i = 0; i < geo.position.count; i++)
      if (geo.skinIndex.getX(i) === head) top = Math.max(top, geo.position.getY(i));
    if (type === 'founder' || type === 'warhammer') assert.ok(top / t.prop.head > 2.35);
    else assert.ok(top / t.prop.head < 2);
  }
});
