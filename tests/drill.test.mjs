import test from 'node:test';
import assert from 'node:assert/strict';
import { Drill, plateDistance, BULL_RADIUS, PLATE_RADIUS } from '../src/rangeModel.js';

test('gallery waits for input, then records accuracy, bullseyes and combo breaks', () => {
  const d = new Drill();
  d.advance(60);
  assert.equal(d.left, 30);
  for (let i = 0; i < 4; i++) assert.equal(d.shoot(BULL_RADIUS), 150);
  assert.equal(d.shoot(PLATE_RADIUS), 200);
  assert.equal(d.shoot(Infinity), 0);
  assert.equal(d.perfect, 4);
  assert.equal(d.accuracy, 83);
  assert.equal(d.longest, 5);
  assert.equal(d.multiplier, 1);
  d.advance(31);
  assert.equal(d.state, 'complete');
  assert.equal(d.shoot(0), 0);
  assert.equal(d.shots, 6);
  d.reset();
  assert.equal(d.index, 0);
  assert.equal(d.score, 0);
});
test('gallery timing, placement and expiring combos are independent of frame rate', () => {
  const course = (dt) => {
    const d = new Drill();
    d.shoot(0);
    for (let i = 0; i < 12 * dt; i++) d.advance(1 / dt);
    return d;
  };
  const a = course(24),
    b = course(120);
  assert.equal(a.escaped, b.escaped);
  assert.equal(a.run, 0);
  assert.ok(Math.abs(a.place({}).x - b.place({}).x) < 1e-9);
  for (let i = 0; i < 200; i++) {
    const p = a.place({});
    a.shoot(0);
    a.advance(0.075);
    assert.ok(Math.abs(p.x) < 4.5 && p.y > 0.8 && p.y < 3.2 && p.z < -8);
  }
  assert.equal(a.multiplier, 4);
});
test('controller offsets, grazing and backward rays are handled geometrically', () => {
  const origin = { x: 0.2, y: 1.1, z: -0.5 },
    p = { x: 2, y: 2.3, z: -10.5 };
  assert.ok(plateDistance({ origin, direction: { x: 0.18, y: 0.12, z: -1 } }, p) < 1e-7);
  for (const z of [0, 1, -1e-8])
    assert.equal(plateDistance({ origin, direction: { x: 0, y: 0, z } }, p), Infinity);
  assert.ok(plateDistance({ origin, direction: { x: -0.18, y: 0.12, z: -1 } }, p) > 1);
});
