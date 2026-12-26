import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameBudget, FrameStats, drawingRatio } from '../src/frameBudget.js';
import { readSave } from '../src/preferences.js';

function sample(budget, count, interval, target = 60, start = 1) {
  const changes = [];
  let scale = start;
  for (let i = 0; i < count; i++) {
    const dt = typeof interval === 'number' ? interval : interval(i);
    const next = budget.adjust(dt, target, scale);
    if (next !== scale) changes.push([i, next]);
    scale = next;
  }
  return { scale, changes };
}
test('idle refresh estimate clips targets to the monitor, survives noise and persisted settings', () => {
  const b = new FrameBudget();
  for (let i = 0; i < 96; i++) b.observeIdle(i % 9 === 0 ? 1 / 30 : 1 / 60 + Math.sin(i) * 0.0003);
  assert.equal(b.panel, 60);
  assert.equal(b.target(120), 60);
  assert.equal(sample(b, 1200, 1 / 60, 120).changes.length, 0);
  assert.equal(readSave({ targetFPS: 60 }, { targetFPS: 120 }, {}).targetFPS, 120);
  assert.equal(readSave({ targetFPS: 60 }, { targetFPS: 10000 }, {}).targetFPS, 60);
});
test('frame cost follows missed refreshes, ignores occasional stalls and waits for stable headroom', () => {
  const b = new FrameBudget();
  assert.equal(sample(b, 480, (i) => (i % 63 === 0 ? 0.16 : 1 / 60)).changes.length, 0);
  const alternating = sample(b, 120, (i) => (i % 2 === 0 ? 1 / 120 : 1 / 30));
  assert.ok(alternating.scale < 1);
  const low = sample(b, 120, 1 / 21, 60, alternating.scale);
  assert.equal(low.scale, 0.65);
  const safe = sample(b, 180, 1 / 60, 60, low.scale);
  assert.equal(safe.scale, 0.65);
  const good = sample(b, 1600, 1 / 60, 60, safe.scale);
  assert.equal(good.scale, 1);
  assert.equal(good.changes.length, 7);
  assert.equal(b.adjust(1, 60, 0.9), 0.9);
  assert.equal(b.adjust(NaN, 60, 0.9), 0.9);
  assert.equal(sample(b, 520, 1 / 90, 120).scale, 0.65);
});
test('render scale is constrained before adaptation and never cropped on high-DPI or panoramic screens', () => {
  const high = { quality: 2, scale: 1.2 };
  assert.ok(Math.abs(drawingRatio(1920, 1080, 3, high) - 1.8) < 1e-9);
  assert.equal(drawingRatio(3840, 2160, 2, high), 1);
  assert.equal(drawingRatio(7680, 4320, 2, high, 0.8), 0.4);
  assert.ok(drawingRatio(9000, 500, 1, high, 1, 4096) * 9000 <= 4096);
  assert.equal(drawingRatio(1280, 720, 1, { quality: 0, scale: 1 }), 0.7);
  const medium = { quality: 1, scale: 1 };
  assert.ok(drawingRatio(3840, 2160, 2, medium) <= 0.71);
});
test('counter samples real intervals, includes the slow tail, and expires stalls and pauses', () => {
  const s = new FrameStats();
  let report = null;
  for (let i = 0; i < 195; i++) report = s.record(i === 40 ? 0.1 : 1 / 60) ?? report;
  assert.equal(report.fps, 60);
  assert.equal(report.low, 17);
  for (let i = 0; i < 310; i++) report = s.record(1 / 60) ?? report;
  assert.equal(report.low, 60);
  assert.equal(s.record(2), null);
  assert.equal(s.stored, 0);
  for (let i = 0; i < 55; i++) report = s.record(1 / 90) ?? report;
  assert.equal(report.fps, 90);
  assert.equal(report.low, null);
});
