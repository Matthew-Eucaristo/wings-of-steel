import test from 'node:test';
import assert from 'node:assert/strict';
import { clientLanguage, translate, hudText } from '../src/locale/interface.js';
import { chapter } from '../src/locale/archive.js';
import { objective, duelInstruction, napeInstruction, winchText } from '../src/locale/mission.js';
import { STORY_CHAPTERS } from '../src/progression.js';
import { readSave } from '../src/preferences.js';

const id = { prefs: { language: 'id' } };

test('choose the initial interface language independently of captions, binds and save migration', () => {
  assert.equal(clientLanguage('id-ID'), 'id');
  assert.equal(clientLanguage('ID'), 'id');
  for (const tag of ['idaho', 'es', 'en-GB', undefined, null]) assert.equal(clientLanguage(tag), 'en');
  const defaults = { language: 'id', subtitles: 'en', binds: { orbit: 'KeyZ' } };
  const saved = readSave(defaults, { language: 'en', subtitles: 'off', binds: { orbit: 'KeyJ' } });
  assert.deepEqual([saved.language, saved.subtitles, saved.binds.orbit], ['en', 'off', 'KeyJ']);
  assert.equal(readSave(defaults, { language: { id: true } }).language, 'id');
  assert.equal(readSave(defaults, { subtitles: 'off' }).subtitles, 'off');
  assert.equal(defaults.binds.orbit, 'KeyZ');
});

test('translate only known words and HUD templates, including remapped keys', () => {
  assert.equal(translate('Play', 'id'), 'Main');
  assert.equal(translate('Play', 'en'), 'Play');
  assert.equal(translate('Gold-Flight α', 'id'), 'Gold-Flight α');
  assert.equal(translate(15, 'id'), 15);
  assert.equal(hudText('id', 'locktxt', '[J] STRIKE'), '[J] TEBAS');
  assert.equal(hudText('en', 'locktxt', '[J] STRIKE'), '[J] STRIKE');
  assert.equal(hudText('id', 'trialLabel', 'GOLD  ·  CUTS ×2'), 'EMAS  ·  SILANG ×2');
  assert.match(hudText('id', 'bossstate', 'NAPE ARMORED · THUNDER SPEAR [H]'), /\[H\]/);
  assert.match(hudText('id', 'left', 'SKIES CLEAR · LIGHT THE WEST TOWER'), /BARAT/);
});

test('the archive preserves all campaign, reward and arena identifiers while switching languages', () => {
  for (const source of STORY_CHAPTERS) {
    const copy = chapter(source, 'id');
    assert.equal(chapter(source, 'en'), source);
    for (const key of ['id', 'arena', 'waves', 'weather', 'num']) assert.equal(copy[key], source[key]);
    for (const key of ['title', 'subtitle', 'loreTitle', 'loreDate', 'loreQuote', 'loreBody']) {
      assert.ok(copy[key]?.length > 3, source.id + ' ' + key);
      assert.notEqual(copy[key], source[key]);
    }
    assert.notEqual(copy.unlockReward.label, source.unlockReward.label);
    assert.deepEqual({ ...copy.unlockReward, label: source.unlockReward.label }, source.unlockReward);
  }
});

test('objectives cover rescue, beacon, artillery, winch and completed runs without changing the simulation', () => {
  const op = { delivered: 2, carrying: true, objective: 'English fallback' };
  assert.equal(objective({}, op), op.objective);
  assert.match(objective(id, op), /2\/3.*markas/);
  assert.match(objective(id, { lit: 1, wave: 2, points: [1, 2, 3], name: 'East' }), /1 \/ 3.*Timur/);
  assert.match(
    objective(id, {
      posts: [
        { name: 'West gun', hp: 0 },
        { name: 'East gun', hp: 23.3 },
      ],
    }),
    /barat hancur.*timur 24%/,
  );
  assert.match(winchText({ link: { travel: 0.583 } }, 'H'), /H .*58%/);
  const p = { run: { best: 5, perfects: 4 } },
    result = { finished: true, result: { bonus: 1.5 }, crosses: 3, name: 'Armored' };
  assert.match(
    duelInstruction(result, p, { alive: false }, 'M', 'X', 'Y', id),
    /3 tebasan silang.*1\.50.*\[Y\]/,
  );
  assert.match(napeInstruction(result, p, false, 'Z', 'Y'), /×5.*4 sempurna.*1\.50.*\[Y\]/);
  assert.match(duelInstruction({}, { run: { opening: {} } }, { alive: true }, 'L3', 'X', 'Y', id), /L3/);
  assert.equal(op.carrying, true);
});

test('compound guide prompts respect custom layouts, named keys and pad controls', async () => {
  const { guideKeys } = await import('../src/locale/controls.js');
  const read = (name) =>
    ({ hookL: 'L', hookR: 'U', boost: 'L-SHIFT', left: '←', back: '↓', right: '→', forward: '↑', orbit: 'F2' })[
      name
    ];
  assert.equal(guideKeys('hookL hookR', read, false), 'L / U');
  assert.equal(guideKeys('boost forward left back right', read, true), 'L-SHIFT + ↑←↓→');
  assert.equal(guideKeys('boost left right', read, true), 'L-SHIFT + ← atau →');
  assert.equal(guideKeys('orbit middle', read, false), 'F2 or Middle Mouse');
  assert.equal(guideKeys('orbit middle', read, true), 'F2 atau tombol tengah');
  assert.match(napeInstruction({}, { run: { target: {} } }, false, 'L3', 'R3', '', true), /Tekan X/);
});
