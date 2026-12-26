import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapLoop, bootCue, encounterMix } from '../src/mix.js';
test('ambient loop joins into an adjacent frame, boss cue has a one-time opening', () => {
  const data = Float32Array.from({ length: 5500 }, (_, i) => i);
  const buffer = { sampleRate: 100, numberOfChannels: 1, getChannelData: () => data, length: data.length };
  const track = wrapLoop('vigil', buffer);
  assert.deepEqual(track, { start: 22.5, end: 52.5 });
  assert.equal(data[5249], 2249);
  assert.equal(data[0], 0);
  assert.deepEqual(wrapLoop('wind', buffer), { start: 0.5, end: 55 });
  assert.equal(data.at(-1), 49);
  assert.ok(data.every(Number.isFinite));
});
test('footfall zones and encounter mix do not trigger battle music for practice dummies', () => {
  assert.equal(bootCue('roof', 3).material, 'wood');
  assert.ok(bootCue('grass', 1).offset > 6);
  assert.equal(bootCue(null, 5).material, 'stone');
  const g = {
    player: { dead: false },
    net: { active: false },
    mode: 'endless',
    titans: [{ isBoss: true, alive: true }],
  };
  assert.equal(encounterMix(g, true), true);
  g.mode = 'training';
  assert.equal(encounterMix(g, true), false);
  g.engineers={trial:{kind:'duel',started:false,finished:false}};
  assert.equal(encounterMix(g,true),false);
  g.engineers.trial.started=true;
  assert.equal(encounterMix(g,true),true);
  g.engineers.trial.finished=true;
  assert.equal(encounterMix(g,true),false);
  g.mode = 'campaign';
  g.titans[0].alive = false;
  assert.equal(encounterMix(g, true), false);
});
