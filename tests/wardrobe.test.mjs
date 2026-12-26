import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Matrix4 } from 'three';
import { readSave } from '../src/preferences.js';
import { Cape, envelope } from '../src/entities/cloth.js';

const defaults = {
  ao: 'gtao',
  volume: 0.5,
  quality: 1,
  progress: { totalKills: 0 },
  shake: true,
  binds: { boost: 'ShiftLeft' },
  appearance: { hairStyle: 'scout' },
};
const presets = { hairStyles: [{ id: 'scout' }, { id: 'long' }] };

test('legacy saves migrate and damaged fields cannot poison other settings', () => {
  const record = readSave(
    defaults,
    {
      ao: false,
      quality: -1,
      shake: 0,
      volume: 9,
      progress: {
        chaptersCleared: ['ch3', 'ch1', {}, 'ch1'],
        bestRank: 42,
        chapterRanks: { ch3: 'S', ch1: '<img>' },
        totalKills: 140,
      },
      trialBests: { wall: { time: 3, splits: [2, null] } },
      binds: { boost: 1234 },
      appearance: { hairStyle: 'long' },
      rangeBestXR: 830,
    },
    presets,
  );
  assert.equal(record.quality, 1);
  assert.equal(record.shake, true);
  assert.equal(record.ao, 'off');
  assert.equal(record.volume, 1);
  assert.equal(record.binds.boost, 'ShiftLeft');
  assert.equal(record.rangeBestXR, 830);
  assert.equal(record.appearance.hairStyle, 'long');
  assert.deepEqual(record.progress.chaptersCleared, ['ch3', 'ch1']);
  assert.deepEqual(record.progress.chapterRanks, { ch3: 'S' });
  assert.equal(record.progress.totalKills, 140);
  assert.deepEqual(record.trialBests, {});
  for (const invalid of [
    null,
    3,
    '',
    [],
    {
      appearance: { hairStyle: 'url(https://example.com)' },
      ao: 42,
      volume: '1',
      progress: { chaptersCleared: 'ch3' },
    },
  ]) {
    const save = readSave(defaults, invalid, presets);
    assert.equal(save.ao, 'gtao');
    assert.equal(save.volume, 0.5);
    assert.deepEqual(save.progress.chaptersCleared, []);
    assert.deepEqual(save.appearance, defaults.appearance);
  }
  const splits = [0, 1, 2, 3, 4, 5, 6, 7];
  const clean = readSave(
    defaults,
    { ao: true, trialBests: { town: { time: 7, splits } }, binds: { boost: 'KeyX' } },
    presets,
  );
  assert.equal(clean.ao, 'ssao');
  assert.deepEqual(clean.trialBests.town.splits, splits);
  assert.equal(clean.binds.boost, 'KeyX');
});
test('garment clears the tank across a rotated turntable and resets after a teleport', () => {
  const vel = new Vector3();
  for (const coarse of [false, true]) {
    const cape = new Cape(coarse),
      world = new Matrix4();
    for (let n = 0; n < 160; n++) {
      world.makeRotationY(n * 0.3).setPosition(n > 85 ? 640 : 0, 0, 0);
      cape.update(world, 1 / (n % 2 ? 60 : 144), n / 60, vel, false, true);
      const inverse = world.clone().invert();
      for (let i = 0; i < cape.points.length; i++) {
        const p = cape.points[i].clone().applyMatrix4(inverse);
        assert.ok(p.length() < 1.6);
        if (i < cape.columns) assert.ok(p.distanceTo(cape.rest[i]) < 1e-8);
        if (Math.abs(p.x) < 0.37 && p.y > -0.43) assert.ok(p.z <= -envelope(p.y) + 0.002);
      }
    }
    assert.ok(cape.geometry.attributes.normal.array.every(Number.isFinite));
  }
});

test('a 43 m/s orbit, reverse, roll and hard stop keep the hem behind the shoulder seam', () => {
  const p = new Vector3(),
    v = new Vector3(),
    world = new Matrix4(),
    spin = new Matrix4(),
    lean = new Matrix4();
  for (const coarse of [false, true])
    for (const hz of [24, 60, 144]) {
      const cape = new Cape(coarse),
        c = cape.columns;
      for (let i = 0; i < 2 * hz; i++) {
        const t = i / hz;
        const yaw = t < 1 ? t * Math.PI * 2 : Math.PI * (1 - Math.exp(-14 * (t - 1)));
        const rolling = t < 0.86;
        world
          .makeRotationY(yaw)
          .multiply(lean.makeRotationX(rolling ? 1.01 : 0))
          .multiply(spin.makeRotationZ(rolling ? t * 7.3 : 0));
        v.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(rolling ? 43 : 0);
        p.addScaledVector(v, 1 / hz);
        world.setPosition(p);
        cape.update(world, 1 / hz, t, v, i === 0, false);
        let maxSpan = 0,
          forward = 0;
        for (let j = c; j < cape.nodes.length; j++) {
          const node = cape.nodes[j];
          const anchor = cape.nodes[j % c];
          maxSpan = Math.max(maxSpan, node.distanceTo(anchor));
          forward = Math.max(forward, node.z + envelope(node.y));
        }
        assert.ok(maxSpan < 1.23);
        assert.ok(forward <= 0.0001);
      }
      const mid = cape.nodes[(cape.rows - 1) * c + (c - 1) / 2];
      assert.ok(Math.abs(mid.x) < 0.12 && mid.y < -0.25);
    }
});
