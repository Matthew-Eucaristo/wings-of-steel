import test from 'node:test';
import assert from 'node:assert/strict';
import { Dialogue, subtitle, lines, chapterTitle, voiceName } from '../src/dialogue.js';
import { readSave } from '../src/preferences.js';

test('one Indonesian and one English subtitle for each cut on all four voice takes', () => {
  const last = {};
  assert.equal(lines.size, 44);
  for (const [cue, line] of lines) {
    assert.ok(line.start > (last[line.track] ?? 0));
    assert.ok(line.duration > 2);
    assert.ok(line.duration < 5);
    last[line.track] = line.start + line.duration;
    for (const lang of ['id', 'en']) {
      assert.ok(subtitle(cue, lang).length >= 10);
      assert.ok(voiceName(cue, lang));
    }
    assert.equal(subtitle(cue, 'off'), '');
    assert.notEqual(subtitle(cue, 'id'), subtitle(cue, 'en'));
  }
  assert.deepEqual(Object.keys(last).sort(), ['coach', 'command', 'operations', 'veya']);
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
