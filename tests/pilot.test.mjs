import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thumb, maskOf, direction, proximity, Devices, PadSteps } from '../src/input/gamepad.ts';
import { Haptics } from '../src/input/haptics.ts';
import { dossier, selectChapter, freeFlight } from '../src/ops/sortie.js';
import { STORY_CHAPTERS, defaultProgress } from '../src/progression.js';
import { readSave } from '../src/preferences.js';

const pad = () => ({
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  connected: true,
});

test('circular stick input preserves direction, avoids drift and gives precise aim at low tilt', () => {
  const v = {};
  for (const [x, y] of [
    [NaN, 0],
    [0, Infinity],
    [0.1, 0.1],
    [0, -0.17],
  ])
    assert.deepEqual(thumb(v, x, y), { x: 0, y: 0 });
  assert.deepEqual(thumb(v, 0.31, 0, false, 0.4), { x: 0, y: 0 });
  assert.ok(thumb(v, 0.18, 0).x > 0);
  let last = 0;
  for (let i = 1; i <= 110; i++) {
    const tilt = i / 100;
    const normal = thumb(v, tilt, 0).x;
    assert.ok(normal >= last && normal <= 1 + 1e-12);
    assert.ok(thumb(v, tilt, 0, true).x <= normal + 1e-12);
    thumb(v, -0.6 * tilt, 0.8 * tilt);
    assert.ok(Math.abs(Math.hypot(v.x, v.y) - normal) < 1e-12);
    last = normal;
  }
  assert.ok(Math.abs(last - 1) < 1e-12);
  assert.ok(thumb(v, 0.57, 0, true).x < 0.4);
});

test('a pad can disappear, move slots or arrive alongside XR controllers without a ghost trigger', () => {
  const devices = new Devices(),
    xr = pad(),
    other = pad(),
    first = pad();
  xr.mapping = 'xr-standard';
  xr.buttons[0].pressed = true;
  assert.equal(devices.select([xr, null, first]), first);
  other.axes[0] = 0.21;
  assert.equal(devices.select([xr, other, first]), first);
  other.buttons[7].value = 0.24;
  assert.equal(maskOf(other), 0);
  other.buttons[7].value = 0.34;
  assert.equal(devices.select([xr, other, first]), other);
  devices.releaseButtons();
  assert.equal(devices.block, 128);
  assert.equal(devices.select([xr, other, first]), other);
  assert.equal(maskOf(other) & ~devices.block, 0);
  other.buttons[7].value = 0;
  devices.select([xr, other, first]);
  assert.equal(devices.block, 0);
  other.buttons[6].pressed = true;
  devices.releaseButtons();
  assert.equal(devices.block, 64);
  other.connected = false;
  assert.equal(devices.select([xr, other, first]), first);
  assert.equal(devices.disconnected, true);
  assert.equal(devices.block, 0);
  assert.equal(devices.select([xr, null]), null);
  assert.equal(devices.slot, -1);
});
test('one confirm per press across overlays, repeat directions after a deliberate hold', () => {
  const s = new PadSteps(),
    dt = 1 / 60;
  assert.equal(s.next(1, 0, 0, dt), null);
  assert.equal(s.edges, 1);
  s.next(1, 0, 0, dt, false);
  s.next(1, 0, 0, dt);
  assert.equal(s.edges, 0);
  s.next(0, 0, 0, dt);
  assert.equal(s.next(1, 0, 0.8, dt), 'down');
  for (let i = 0; i < 20; i++) assert.equal(s.next(1, 0, 0.8, dt), null);
  assert.equal(s.next(1, 0, 0.8, dt), 'down');
  assert.equal(s.edges, 0);
  assert.equal(s.next(0, 0, -0.7, dt), 'up');
  assert.equal(direction(1 << 14, 1, 1), 'left');
  assert.equal(direction(0, 0.53, 0.5), null);
  assert.equal(direction(0, 0.8, 0.6), 'right');
});
test('directional focus can cross columns and reach a wide button without going backwards', () => {
  const box = (x, y, w = 60) => ({ left: x, right: x + w, top: y, bottom: y + 20 }),
    from = box(76, 35);
  assert.equal(proximity(from, box(78, 32), 'down'), Infinity);
  assert.equal(proximity(from, box(0, 30), 'right'), Infinity);
  assert.ok(proximity(from, box(15, 65, 160), 'down') < proximity(from, box(155, 57), 'down'));
  assert.ok(proximity(from, box(150, 36), 'right') < proximity(from, box(152, 100), 'right'));
});

test('dual rumble preserves dominant hits, respects the level, stops on pause and tolerates lost devices', () => {
  const events = [];
  const h = new Haptics(),
    motor = {
      playEffect(type, p) {
        events.push({ type, ...p });
        return Promise.resolve('complete');
      },
      reset() {
        events.push('reset');
        return Promise.resolve();
      },
    };
  for (const cue of ['latch', 'cut', 'latch']) h.request(cue);
  h.flush(motor, 0, 0.5);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], {
    type: 'dual-rumble',
    duration: 93,
    startDelay: 0,
    strongMagnitude: 0.19,
    weakMagnitude: 0.32,
  });
  h.request('latch');
  h.flush(motor, 12, 1);
  assert.equal(events.length, 1);
  h.request('parry');
  h.flush(motor, 23, 1);
  assert.equal(events[1].weakMagnitude, 0.98);
  h.request('finish');
  h.flush(motor, 24, 3);
  assert.equal(events[2].strongMagnitude, 0.83);
  h.request('latch');
  h.stop();
  h.stop();
  assert.deepEqual(events.slice(3), ['reset']);
  h.flush(motor, 201, 1);
  for (const gain of [0, -1, NaN]) {
    h.request('finish');
    h.flush(motor, 250, gain);
  }
  assert.equal(events.length, 4);
  for (const missing of [
    null,
    {},
    {
      playEffect() {
        throw Error();
      },
      reset() {
        throw Error();
      },
    },
    { playEffect: () => Promise.reject(), reset: () => Promise.reject() },
  ]) {
    h.request('evade');
    h.flush(missing, 270, 0.8);
    h.stop();
  }
  assert.equal(h.last, null);
  assert.equal(h.queued, null);
});

test('controller calibration migrates safely without changing campaign progress', () => {
  const prefs = { deadZone: 0.17, rumble: 0.65, progress: defaultProgress() };
  assert.equal(readSave(prefs, { deadZone: 1 }).deadZone, 0.4);
  assert.equal(readSave(prefs, { deadZone: 0 }).deadZone, 0.05);
  assert.equal(readSave(prefs, { rumble: 3 }).rumble, 1);
  assert.equal(readSave(prefs, { rumble: 0 }).rumble, 0);
  const data = readSave(prefs, { deadZone: '1', rumble: NaN, progress: { chaptersCleared: ['ch1'] } });
  assert.equal(data.deadZone, 0.17);
  assert.equal(data.rumble, 0.65);
  assert.deepEqual(data.progress.chaptersCleared, ['ch1']);
  assert.deepEqual(prefs.progress.chaptersCleared, []);
});

test('the archive and operations use the same locks, translations, rewards and deployment settings', () => {
  const g = {
    mode: 'endless',
    arena: 'town',
    weather: 'cycle',
    chapterIdx: 0,
    endless: true,
    prefs: { progress: defaultProgress(), language: 'en' },
  };
  const original = structuredClone(g);
  assert.equal(selectChapter(g, -1), false);
  assert.equal(selectChapter(g, 1), false);
  assert.deepEqual(g, original);
  for (const [idx, ch] of STORY_CHAPTERS.entries()) {
    const allowed = idx === 0 || idx >= 6;
    for (const language of ['id', 'en']) {
      g.prefs.language = language;
      const entry = dossier(idx, g.prefs);
      assert.equal(entry.unlocked, allowed);
      assert.equal(Boolean(entry.condition), !allowed);
      assert.ok(entry.heading.startsWith(language === 'id' ? 'Bab ' : 'Chapter '));
      for (const v of [entry.type, entry.zone, entry.weather, entry.reward])
        assert.ok(v && !v.includes('undefined'));
      if (idx === 7) assert.equal(entry.zone, language === 'id' ? 'Jalur Lembah' : 'Valley Line');
    }
    assert.equal(selectChapter(g, idx), allowed);
    if (allowed)
      assert.deepEqual(
        [g.mode, g.arena, g.weather, g.chapterIdx, g.maxWave, g.endless],
        ['campaign', ch.arena, ch.weather, idx, ch.waves, false],
      );
  }
  g.prefs.progress.chaptersCleared.push('ch1');
  g.prefs.progress.chapterRanks.ch1 = 'S';
  assert.equal(dossier(0, g.prefs).rank, 'S');
  assert.match(dossier(0, g.prefs).reward, /Earned/);
  assert.equal(selectChapter(g, 1), true);
});
test('training and endless remember separate terrain and weather through a chapter preview', () => {
  const free = freeFlight(),
    g = { mode: 'training', arena: 'spire', weather: 'aurora' };
  free.remember(g);
  Object.assign(g, { mode: 'endless', arena: 'town', weather: 'cycle' });
  free.remember(g);
  Object.assign(g, { mode: 'campaign', arena: 'forest', weather: 'night' });
  free.remember(g);
  free.recall(g, 'training');
  assert.deepEqual(g, { mode: 'training', arena: 'spire', weather: 'aurora', endless: false });
  free.recall(g, 'endless');
  assert.deepEqual(g, { mode: 'endless', arena: 'town', weather: 'cycle', endless: true });
});
