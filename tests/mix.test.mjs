import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapLoop, bootCue, encounterMix, flightBed } from '../src/mix.js';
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
  g.engineers = { trial: { kind: 'duel', started: false, finished: false } };
  assert.equal(encounterMix(g, true), false);
  g.engineers.trial.started = true;
  assert.equal(encounterMix(g, true), true);
  g.engineers.trial.finished = true;
  assert.equal(encounterMix(g, true), false);
  g.mode = 'campaign';
  g.titans[0].alive = false;
  assert.equal(encounterMix(g, true), false);
});

test('flight sounds give way to callouts and contact frames, and shut down on pause', () => {
  const fly = (speed, speech, impact) => flightBed(true, speed, speech, impact, true, true, 0.8);
  const level = fly(38, false, false);
  const callout = fly(38, true, false);
  const hit = fly(38, true, true);
  const pause = flightBed(false, 38, false, false, true, true, 1);
  for (const channel of Object.keys(level)) {
    assert.ok(level[channel] > callout[channel]);
    assert.ok(callout[channel] > hit[channel]);
    assert.equal(pause[channel], 0);
  }
  assert.ok(fly(32).wind > fly(12).wind);
  assert.equal(fly(120).wind, fly(52).wind);
  assert.equal(flightBed(true, 0, false, false, false, false, 0).jet, 0);
});
