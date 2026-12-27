import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { terraces, towerDecks } from '../src/bell/layout.js';
import { climateSample } from '../src/climate.js';
import { inSector, sector, SPIRE } from '../src/field.js';
import { wrapLoop } from '../src/mix.js';
import { jaw } from '../src/bell/mouth.js';
import { lines, voiceName } from '../src/dialogue.js';

test('Carillon has eight independent terraces above a continuous central court', () => {
  assert.equal(towerDecks.length, 8);
  assert.equal(sector('spire'), SPIRE);
  const buildings = terraces();
  assert.deepEqual(buildings, terraces());
  assert.equal(buildings.length, 135);
  for (const { x, z, w, d } of buildings) {
    const margin = Math.hypot(w, d) * 0.5;
    const radius = Math.hypot(x - SPIRE.x, z - SPIRE.z);
    assert.ok(radius > 50 + margin && radius + margin < SPIRE.radius);
    assert.equal(inSector({ x, z }, 'town'), false);
  }
  for (const t of towerDecks) {
    const base = new Vector3(t.x, t.deck, t.z);
    const p = base.clone().addScaledVector(new Vector3(Math.sin(t.yaw), 0, Math.cos(t.yaw)), 14);
    const weak = new Vector3(SPIRE.x, 74, 0);
    assert.ok(p.distanceTo(weak) < 94);
    for (const h of buildings) {
      const along = Math.abs(Math.sin(h.yaw - t.yaw)) * Math.hypot(h.x - SPIRE.x, h.z);
      if (Math.cos(h.yaw - t.yaw) < 0.4) continue;
      assert.ok(along > h.w / 2 + 1);
    }
  }
});
test('aurora uses a cold, dry night preset with active street lights', () => {
  const a = climateSample('aurora');
  assert.ok(a.night > 0.96 && a.lamp > 0.9 && a.sunI > 1);
  assert.equal(a.rain, 0);
  assert.ok(a.fogC.b > a.fogC.r);
});
test('the carillon rejoins a 64 s phrase and speech follows its recorded envelope', () => {
  const sr = 100;
  const x = Float32Array.from({ length: sr * 76 }, (_, i) => Math.sin(i * 0.12));
  const b = wrapLoop('carillon', {
    sampleRate: sr,
    numberOfChannels: 1,
    length: x.length,
    getChannelData() {
      return x;
    },
  });
  assert.equal(b.end - b.start, 64);
  assert.equal(x[sr * b.start - 1], x[sr * b.end - 1]);
  const cues = Array.from(lines).filter(([, l]) => l.track === 'toll');
  assert.equal(cues.length, 19);
  for (const [name, line] of cues) {
    assert.equal(voiceName(name, 'en'), 'RHEA');
    const txt = Array.from({ length: Math.floor(line.duration * 24) }, (_, i) => jaw(line.start + i / 24));
    assert.ok(txt.some((x) => x > 0.43));
    assert.ok(txt.every((x) => x >= 0 && x <= 1));
  }
  assert.equal(jaw(0), 0);
  assert.equal(jaw(90.1), 0);
});
