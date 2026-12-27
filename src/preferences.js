import { LEVEL_IDS } from './campaign/rules.js';
import { FRAME_TARGETS } from './frameBudget.js';
import { rankRun, validResult, duelRecord, challengers } from './combat/runScore.js';
// Treat browser storage as input. Preserve each valid field independently so
// that one bad option or a partially migrated save cannot erase a campaign.
const choices = {
  difficulty: LEVEL_IDS,
  targetFPS: FRAME_TARGETS,
  language: ['en', 'id'],
  subtitles: ['off', 'en', 'id'],
  race: ['off', 'gold', 'best'],
  aa: ['off', 'fxaa', 'smaa', 'taa'],
  airDetail: ['balanced', 'native'],
  ao: ['off', 'ssao', 'gtao'],
  quality: [0, 1, 2],
  range: [0.7, 1, 1.4],
  scale: [0.65, 0.8, 1, 1.2],
  bestRank: ['', 'S', 'A', 'B', 'C'],
};
const bounds = {
  fov: [64, 96],
  sensMult: [0.3, 2.5],
  deadZone: [0.05, 0.4],
  rumble: [0, 1],
  volume: [0, 1],
  musicVol: [0, 1],
  sfxVol: [0, 1],
  voiceVol: [0, 1],
  ambience: [0, 1],
};
const presets = {
  skinTone: 'skinTones',
  eyeColor: 'eyeColors',
  expression: 'expressions',
  accessory: 'accessories',
  hairStyle: 'hairStyles',
  hairColor: 'hairColors',
  capeStyle: 'capeStyles',
  scarfColor: 'scarfColors',
  jacketColor: 'jacketColors',
  pantsTheme: 'pantsThemes',
  rigFinish: 'rigFinishes',
  bladeAura: 'bladeAuras',
  crest: 'crests',
};
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const validNumber = (v) => Number.isFinite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const chapterId = (id) => typeof id === 'string' && /^ch[1-9]\d?$/.test(id);
const rank = (v) => (choices.bestRank.includes(v) ? v : '');

export function readSave(defaults, raw, appearancePresets) {
  const result = { ...defaults };
  const parsed = isRecord(raw) ? raw : {};
  for (const [key, fallback] of Object.entries(defaults)) {
    let value = parsed[key];
    if (key === 'ao' && typeof value === 'boolean') value = value ? 'ssao' : 'off';
    if (choices[key]) {
      if (choices[key].includes(value)) result[key] = value;
    } else if (bounds[key]) {
      if (Number.isFinite(value)) result[key] = Math.min(bounds[key][1], Math.max(bounds[key][0], value));
    } else if (typeof fallback === 'boolean' && typeof value === 'boolean') result[key] = value;
    else if (typeof fallback === 'number' && validNumber(value)) result[key] = value;
  }
  result.binds = { ...defaults.binds };
  for (const key of Object.keys(result.binds)) {
    const code = parsed.binds?.[key];
    if (typeof code === 'string' && /^[A-Za-z][A-Za-z0-9]{0,26}$/.test(code) && code !== 'Escape')
      result.binds[key] = code;
  }
  result.appearance = { ...defaults.appearance };
  if (appearancePresets)
    for (const [key, list] of Object.entries(presets)) {
      const id = parsed.appearance?.[key];
      if (appearancePresets[list]?.some((item) => item.id === id)) result.appearance[key] = id;
    }
  const progress = (result.progress = { ...defaults.progress, chaptersCleared: [], chapterRanks: {} });
  const p = parsed.progress;
  if (isRecord(p)) {
    if (Array.isArray(p.chaptersCleared))
      progress.chaptersCleared = [...new Set(p.chaptersCleared.filter(chapterId))];
    if (isRecord(p.chapterRanks))
      for (const [id, value] of Object.entries(p.chapterRanks)) {
        if (chapterId(id) && rank(value)) progress.chapterRanks[id] = value;
      }
    for (const k of ['totalKills', 'bestStreak', 'peakSpeed']) if (validNumber(p[k])) progress[k] = p[k];
    progress.bestRank = rank(p.bestRank);
    progress.unlockAll = p.unlockAll === true;
  }
  result.trialBests = {};
  if (isRecord(parsed.trialBests))
    for (const [id, t] of Object.entries(parsed.trialBests)) {
      if (!/^[a-z]{1,20}$/.test(id) || !isRecord(t) || !validNumber(t.time) || t.time === 0) continue;
      const splits = t.splits;
      if (
        Array.isArray(splits) &&
        splits.length === 8 &&
        splits.at(-1) === t.time &&
        splits.every((s, i) => validNumber(s) && (!i || s >= splits[i - 1]))
      )
        result.trialBests[id] = { time: t.time, splits };
    }
  result.duelBests = {};
  if (isRecord(parsed.duelBests)) {
    for (const id of Object.keys(challengers)) {
      const best = duelRecord(id, parsed.duelBests[id]);
      if (best) result.duelBests[id] = best;
    }
  }
  result.napeBests = {};
  if (isRecord(parsed.napeBests))
    for (const id of Object.keys(challengers)) {
      const record = parsed.napeBests[id];
      if (validResult(record)) result.napeBests[id] = rankRun(record.time, record.chain, record.perfects);
    }
  for (const k of ['rangeBest', 'rangeBestXR'])
    result[k] = Number.isSafeInteger(parsed[k]) && parsed[k] >= 0 ? parsed[k] : 0;
  return result;
}
