import { isChapterUnlocked, STORY_CHAPTERS, ARENAS, WEATHERS } from '../progression.js';
import { chapter, place, sky } from '../locale/archive.js';

// The aerial dispatches occupy the last triptych and can be launched in
// any order. Keep access, art and copy identical across both entry points.
const sectors = { town: 0, forest: 2, ramparts: 3, airyard: 6, aqueduct: 5, spire: 8 };
const assignments = [
  ['Convoy', 'Konvoi'],
  ['Rescue', 'Penyelamatan'],
  ['Hunt', 'Perburuan'],
  ['Defense', 'Pertahanan'],
  ['Siege', 'Pengepungan'],
  ['Evacuation', 'Evakuasi'],
  ['Air raid', 'Serbuan udara'],
  ['Rail chase', 'Kejar kereta'],
  ['Bellwalker', 'Benteng berjalan'],
];
export function landscape(arena) {
  return sectors[arena] ?? 0;
}

export function fieldName(ch, lang) {
  if (ch.dispatch === 'express') return lang === 'id' ? 'Jalur Lembah' : 'Valley Line';
  return place(
    ARENAS.find((a) => a.id === ch.arena),
    lang,
  ).name;
}

export function dossier(idx, prefs) {
  const lang = prefs.language,
    local = lang === 'id',
    progress = prefs.progress;
  const ch = chapter(STORY_CHAPTERS[idx], lang);
  const unlocked = isChapterUnlocked(progress, idx);
  const cleared = progress.chaptersCleared.includes(ch.id);
  const rank = progress.chapterRanks?.[ch.id] || '';
  const prior = idx > 0 ? chapter(STORY_CHAPTERS[idx - 1], lang) : null;
  const condition = unlocked
    ? ''
    : local
      ? `Tuntaskan Bab ${prior.num} · ${prior.title}`
      : `Clear Chapter ${prior.num} · ${prior.title}`;
  const heading = (local ? 'Bab ' : 'Chapter ') + ch.num;
  const type = assignments[idx]?.[Number(local)];
  const zone = fieldName(ch, lang);
  const reward =
    (cleared ? (local ? 'Diterima' : 'Earned') : local ? 'Hadiah' : 'Reward') + ' · ' + ch.unlockReward.label;
  const weather = sky(
    WEATHERS.find((w) => w.id === ch.weather),
    lang,
  );
  return { ch, unlocked, cleared, rank, condition, heading, type, zone, reward, weather };
}

// Previewing a locked mission must never change the world, spend resources
// or make an invalid chapter playable after a mode change or menu exit.
export function selectChapter(g, idx) {
  const ch = STORY_CHAPTERS[idx];
  if (!ch || !isChapterUnlocked(g.prefs.progress, idx)) return false;
  g.mode = 'campaign';
  g.endless = false;
  g.chapterIdx = idx;
  g.arena = ch.arena;
  g.weather = ch.weather;
  g.maxWave = ch.waves;
  return true;
}

// The title screen has a fixed backdrop. Restoring its lighting and camera
// never changes the last set of arena and trial choices in this session.
export function freeFlight() {
  const picks = new Map();
  return {
    remember(g) {
      if (g.mode === 'training' || g.mode === 'endless')
        picks.set(g.mode, { arena: g.arena, weather: g.weather });
    },
    recall(g, mode) {
      if (mode !== 'training' && mode !== 'endless') return;
      const picked = picks.get(mode);
      if (picked) Object.assign(g, picked);
      g.mode = mode;
      g.endless = mode === 'endless';
    },
  };
}
