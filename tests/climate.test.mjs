import test from 'node:test';
import assert from 'node:assert/strict';
import { climateSample, PERIOD } from '../src/climate.js';

test('all fixed skies remain stable across a day, dynamic cycle loops smoothly', () => {
  for (const preset of ['dawn', 'dusk', 'storm', 'moon'])
    assert.deepEqual(climateSample(preset, 1), climateSample(preset, 1282));
  const at = (t) => climateSample('cycle', t);
  assert.deepEqual(at(0), at(PERIOD));
  assert.deepEqual(at(0), climateSample('dawn'));
  assert.deepEqual(at(78), climateSample('storm'));
  assert.deepEqual(at(151), climateSample('dusk'));
  assert.deepEqual(at(193), climateSample('moon'));
  let prev = at(0);
  for (let i = 1; i <= PERIOD * 10; i++) {
    const cfg = at(i / 10);
    assert.ok(Math.abs(cfg.elev - prev.elev) < 0.16);
    assert.ok(Math.abs(((cfg.az - prev.az + 540) % 360) - 180) < 0.76);
    for (const k of ['lamp', 'night', 'storm', 'wet', 'rain']) {
      assert.ok(cfg[k] >= 0 && cfg[k] <= 1 && Math.abs(cfg[k] - prev[k]) < 0.01);
    }
    assert.ok(Math.abs(prev.fogC.r - cfg.fogC.r) < 0.01);
    prev = cfg;
  }
});
test('clouds precede rain, which precedes pooling, and puddles dry after the sun returns', () => {
  const out = climateSample('cycle', 31);
  const c = out.sunC;
  assert.ok(out.storm > 0 && out.rain === 0 && out.wet === 0);
  assert.equal(out, climateSample('cycle', 49, out));
  assert.equal(out.sunC, c);
  assert.ok(out.rain > 0.8 && out.wet < 0.5);
  climateSample('cycle', 112, out);
  assert.ok(out.rain === 0 && out.wet > 0.7);
  climateSample('cycle', 154, out);
  assert.ok(!out.rain && !out.wet);
});
