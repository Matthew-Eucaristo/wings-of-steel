import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceStep, stepState, stepsPerSecond } from '../src/entities/stride.js';

for (const hz of [30, 60, 144])
  test('the pilot plants each foot and triggers one step sound at ' + hz + ' Hz', () => {
    for (const speed of [1.8, 3.2, 6.5, 10.5, 13.8]) {
      const state = stepState(),
        dt = 1 / hz;
      let previous,
        contacts = 0,
        planted = 0;
      for (let frame = 0; frame < hz * 4; frame++) {
        advanceStep(state, dt, speed, true, false);
        if (state.contact) contacts++;
        if (frame < hz) continue;
        const { thigh: t, knee: k, ankle: a, height: h, reach: r, pitch: f, drop } = state.legs[0];
        assert.ok([t, k, a, drop].every(Number.isFinite));
        const x = -Math.sin(t) * 0.435 - Math.sin(t + k) * 0.392;
        const y = Math.cos(t) * 0.435 + Math.cos(t + k) * 0.392;
        assert.ok(Math.abs(r - x) < 0.0001 && Math.abs(y - drop) < 0.0001);
        assert.ok(Math.abs(a + k + t - f) < 0.0001);
        const floor =
          0.92 +
          state.offset -
          0.1 -
          y -
          Math.max(Math.sin(f) * 0.195, -0.08 * Math.sin(f)) -
          0.086 * Math.cos(f);
        assert.ok(floor >= -0.001);
        if (!h) {
          assert.ok(Math.abs(floor) < 0.001);
          if (previous != null) {
            assert.ok(Math.abs((x - previous) / dt + speed) < 0.06);
            planted++;
          }
          previous = x;
        } else previous = null;
      }
      assert.ok(Math.abs(contacts - 4 * stepsPerSecond(speed)) < 1.01);
      if (hz >= 60 || speed < 6.5) assert.ok(planted > 1);
    }
  });

test('frozen poses, airborne movement, injury and stopping leave no stray footsteps', () => {
  const state = stepState();
  for (let n = 0; n < 150; n++) advanceStep(state, 1 / 60, 11, true, false);
  const before = state.phase;
  for (let n = 0; n < 180; n++) {
    advanceStep(state, 1 / 60, 73, false, false);
    assert.equal(state.contact, false);
    assert.equal(state.phase, before);
  }
  for (let n = 0; n < 161; n++) advanceStep(state, 1 / 60, 5, true, false, 0, 0.98);
  for (let n = 0; n < 100; n++) {
    advanceStep(state, 1 / 60, 0, true, false);
    assert.equal(state.contact, false);
  }
  assert.ok(Math.abs(state.legs[0].knee - state.legs[1].knee) < 0.0001);
  assert.ok(state.weight < 0.001);
});
