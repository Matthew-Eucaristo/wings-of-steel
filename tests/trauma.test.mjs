import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import {
  healthy,
  location,
  bruise,
  gasFactor,
  strideFactor,
  cableFactor,
  strongest,
  recover,
} from '../src/combat/trauma.ts';
const right = new Vector3(1, 0, 0);

test('contact uses the direction of the incoming force in the pilot frame', () => {
  assert.equal(location(new Vector3(0, 1, 0), right, true), 'legs');
  assert.equal(location(new Vector3(0, 0.5, 0.7), right), 'chest');
  assert.equal(location(right, right), 'left');
  assert.equal(location(right.clone().negate(), right), 'right');
  assert.equal(location(right, right.clone().negate()), 'right');
});
test('strains are bounded, asymmetric and never stack on the same side', () => {
  const tissue = healthy();
  bruise(tissue, 'legs', 8);
  assert.equal(strongest(tissue), null);
  for (let i = 0; i < 10; i++) bruise(tissue, 'left', 99);
  assert.equal(strongest(tissue), 'left');
  assert.equal(cableFactor(tissue, -1), 0.84);
  assert.equal(cableFactor(tissue, 1), 1);
  assert.equal(strideFactor(tissue), 1);
  bruise(tissue, 'legs', 45);
  bruise(tissue, 'chest', 90);
  assert.equal(strideFactor(tissue), 0.87);
  assert.equal(gasFactor(tissue), 1.12);
});
test('recovery is consistent at different frame rates and benefits from medic kits', () => {
  for (const hz of [24, 60, 144]) {
    const tissue = healthy();
    bruise(tissue, 'chest', 30);
    bruise(tissue, 'left', 20);
    for (let i = 0; i < hz * 2.5; i++) recover(tissue, 1 / hz, 1);
    assert.ok(Math.abs(tissue.chest - 3 / 5.5) < 1e-10);
    assert.equal(strongest(tissue), 'chest');
    recover(tissue, 1.51, 2);
    assert.deepEqual(tissue, healthy());
  }
});
