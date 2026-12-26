import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceGait, gaitState, solveLeg, plant, poseLegs } from '../src/entities/gait.js';
import { Group } from 'three';
const pi = Math.PI;
const types = ['normal', 'tank', 'sprinter', 'crawler', 'beast', 'founder'];
test('two-bone legs hit the requested toe height, pitch and step endpoint', () => {
  const q = {};
  for (let d = 1; d <= 4.6; d += 0.2)
    for (let z = -1.6; z <= 1.6; z += 0.2) {
      if (Math.hypot(d, z) > 4.798) continue;
      const { thigh: a, knee: b, ankle: c } = solveLeg(q, d, z, -0.075);
      assert.ok(Math.abs(-0.075 - a - b - c) < 1e-6);
      assert.ok(Math.abs(2.45 * Math.cos(a) + 2.35 * Math.cos(a + b) - d) < 1e-5);
      assert.ok(Math.abs(-2.45 * Math.sin(a) - 2.35 * Math.sin(a + b) - z) < 1e-5);
    }
});
test('distance advances the feet, never a blocked velocity or a stationary pose', () => {
  for (const hz of [30, 42, 60, 72, 90, 120, 144, 240])
    for (const type of types) {
      const g = gaitState(type),
        steps = [];
      g.weight = 1;
      let phase = 0;
      for (let i = 0; i < 4 * hz; i++) {
        phase = advanceGait(g, phase, (2 * g.stride) / hz, 1 / hz);
        if (g.landed !== -1) steps.push(g.landed);
      }
      phase = advanceGait(g, phase, (2 * g.stride) / hz, 1 / hz);
      if (g.landed !== -1) steps.push(g.landed);
      assert.deepEqual(steps, [1, 0, 1, 0, 1, 0, 1, 0]);
      const old = phase;
      for (let i = 0; i < hz; i++) {
        phase = advanceGait(g, phase, 0, 1 / hz);
        assert.equal(g.landed, -1);
      }
      assert.equal(phase, old);
      assert.ok(g.weight < 0.0001);
    }
});
test('constant world contact on the support half, finite angles throughout the cycle', () => {
  for (const type of types) {
    const g = gaitState(type),
      pair = () => [new Group(), new Group()];
    const t = {
      gait: g,
      thighs: pair(),
      knees: pair(),
      ankles: pair(),
      hips: new Group(),
      body: new Group(),
      prop: { girth: 1.32 },
      s: 1,
      seed: 50,
      game: { elapsed: 0 },
    };
    g.step = g.stride;
    g.weight = 1;
    const ground = plant({}, 0, g.stride, 0.7);
    let min = 1,
      max = -1;
    for (let j = 0; j <= 360; j++) {
      const phase = (j * pi) / 180;
      const pt = plant({}, phase, g.stride, 0.7);
      if (j <= 180) assert.ok(Math.abs(pt.reach + (j * g.stride) / 180 - ground.reach) < 1e-6);
      else assert.ok(pt.height >= ground.height);
      poseLegs(t, phase, 0, 0);
      const a = t.thighs[0].rotation.x,
        b = t.knees[0].rotation.x,
        c = t.ankles[0].rotation.x;
      assert.ok(Number.isFinite(a + b + c));
      if (j <= 180) {
        const y = t.hips.position.y - 0.05 - 2.45 * Math.cos(a) - 2.35 * Math.cos(a + b) - ground.height;
        min = Math.min(min, y);
        max = Math.max(max, y);
      }
    }
    assert.ok(max - min < 0.01, type + ' variation ' + (max - min));
  }
});
