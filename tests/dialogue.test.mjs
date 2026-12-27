import test from 'node:test';
import assert from 'node:assert/strict';
import { Dialogue, subtitle, lines, chapterTitle, voiceName } from '../src/dialogue.js';
import { readSave } from '../src/preferences.js';

test('one Indonesian and one English subtitle for each cut on all twelve voice takes', () => {
  const last = {};
  assert.equal(lines.size, 188);
  for (const [cue, line] of lines) {
    assert.ok(line.start > (last[line.track] ?? 0));
    assert.ok(line.duration > 2);
    assert.ok(line.duration < 5.5);
    last[line.track] = line.start + line.duration;
    for (const lang of ['id', 'en']) {
      assert.ok(subtitle(cue, lang).length >= 10);
      assert.ok(voiceName(cue, lang));
    }
    assert.equal(subtitle(cue, 'off'), '');
    assert.notEqual(subtitle(cue, 'id'), subtitle(cue, 'en'));
  }
  assert.deepEqual(Object.keys(last).sort(), ['airmail', 'apple', 'coach', 'command', 'express', 'flight', 'garrison', 'ledger', 'lookout', 'operations', 'toll', 'veya']);
  assert.equal(chapterTitle('sealed', 'Chapter', 'id'), 'SATU JAM SETELAH GERBANG DITUTUP');
  assert.equal(chapterTitle('blades', 'WINGS OF STEEL', 'off'), 'WINGS OF STEEL');
  assert.equal(subtitle('missing', 'id'), '');
});

function setup() {
  const audio = { game: { prefs: { subtitles: 'id' } }, ctx: { currentTime: 1 }, ok: () => true };
  const elem = { firstElementChild: {}, lastElementChild: {} };
  const dialogue = new Dialogue(audio, elem);
  return { audio, dialogue, elem };
}

test('gameplay subtitles survive missing audio, handle priorities and react to settings immediately', () => {
  const { audio, dialogue, elem } = setup();
  dialogue.say('armor');
  assert.equal(elem.hidden, false);
  assert.match(elem.lastElementChild.textContent, /Zirahnya/);
  dialogue.say('incoming');
  assert.equal(dialogue.key, 'armor');
  dialogue.say('lastGun', true);
  assert.equal(elem.firstElementChild.textContent, 'DAX');
  audio.game.prefs.subtitles = 'off';
  dialogue.sync();
  assert.equal(elem.hidden, true);
  audio.game.prefs.subtitles = 'en';
  dialogue.sync();
  assert.equal(elem.hidden, false);
  assert.equal(elem.lang, 'en');
  assert.match(elem.lastElementChild.textContent, /One gun/);
  audio.ctx.currentTime += 4;
  dialogue.update();
  assert.equal(elem.hidden, true);
  audio.ok = () => false;
  dialogue.say('family', true, true);
  assert.equal(elem.hidden, true);
  dialogue.say('second', true);
  assert.equal(elem.firstElementChild.textContent, 'VEYA');
  dialogue.cancel();
  assert.equal(elem.hidden, true);
});

test('stored language and dialogue volume are independent and validated', () => {
  const defaults = { subtitles: 'en', voiceVol: 0.9, sfxVol: 0.35 };
  const prefs = readSave(defaults, { subtitles: 'id', voiceVol: -2 }, {});
  assert.equal(prefs.subtitles, 'id');
  assert.equal(prefs.sfxVol, 0.35);
  assert.equal(prefs.voiceVol, 0);
  const damaged = readSave(defaults, { subtitles: ['en'], voiceVol: Infinity }, {});
  assert.equal(damaged.subtitles, 'en');
  assert.equal(damaged.voiceVol, 0.9);
});

import { Soundscape } from '../src/soundscape.js';

test('late audio joins at the subtitle cursor, never after a skip or at the end of a line', () => {
  const { audio, dialogue } = setup();
  const played = [];
  audio.ctx.createBufferSource = () => ({
    connect() {},
    start(...args) {
      played.push(args);
    },
    stop() {},
  });
  const s = (audio.samples = Object.assign(Object.create(Soundscape.prototype), { audio, buffers: new Map() }));
  dialogue.say('seats', true, true);
  audio.ctx.currentTime += 0.5;
  s.buffers.set('coach', {});
  s.resumeVoice('coach');
  assert.equal(played.length, 0);
  s.buffers.set('airmail', {});
  s.resumeVoice('airmail');
  s.resumeVoice('airmail');
  const seats = lines.get('seats');
  assert.deepEqual(played, [[0, seats.start + 0.5, seats.duration - 0.5]]);
  s.buffers.clear();
  dialogue.say('sack', true, true);
  dialogue.cancel();
  s.buffers.set('airmail', {});
  s.resumeVoice('airmail');
  s.buffers.clear();
  dialogue.say('borrow', true, true);
  audio.ctx.currentTime += 5;
  s.buffers.set('airmail', {});
  s.resumeVoice('airmail');
  assert.equal(played.length, 1);
  dialogue.say('offBow', true);
  assert.equal(played.length, 2);
});

test('the loading curtain reserves an opening line without starting the voice or subtitles', () => {
  const { audio, dialogue, elem } = setup();
  const heard = [];
  audio.samples = { voice: (line) => heard.push(line), stopVoice() {} };
  const screen = audio.game.departure = {};
  dialogue.say('brassPin', true);
  assert.equal(dialogue.key, 'brassPin');
  audio.ctx.currentTime += 42;
  dialogue.say('armor');
  assert.deepEqual(screen.lineCue, ['brassPin', true, false]);
  assert.equal(dialogue.until, 0);
  assert.equal(elem.hidden, true);
  assert.equal(heard.length, 0);
  audio.game.departure = null;
  dialogue.cancel();
  dialogue.say(...screen.lineCue);
  assert.deepEqual(heard, [lines.get('brassPin')]);
  assert.ok(dialogue.until > audio.ctx.currentTime);
  assert.equal(elem.hidden, false);
  audio.game.departure = screen;
  dialogue.say('armor', true);
  dialogue.cancel();
  assert.equal(screen.lineCue, null);
  assert.equal(heard.length, 1);
});
