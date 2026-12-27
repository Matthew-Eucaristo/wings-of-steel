import { formatKey } from '../util.js';
import { ui } from '../locale/interface.js';
import { challengers } from '../combat/runScore.js';
import { clockTime, course, medal } from '../trials.js';
import { byId } from './paint.js';

export function personalBest(g, id) {
  if (g.mode !== 'training') return null;
  const p = g.prefs;
  if (g.exercise === 'duel') return p.duelBests?.[id];
  if (g.exercise === 'nape') return p.napeBests?.[id];
  const best = p.trialBests?.[id];
  return best ? { score: best.time, medal: medal(best.time, course(id)) } : null;
}

export function drills(g) {
  const local = g.prefs.language === 'id';
  const training = g.mode === 'training';
  const duel = training && g.exercise === 'duel';
  const cutting = training && (duel || g.exercise === 'nape');
  byId('trial-switch').classList.toggle('hidden', !training);
  byId('nape-options').classList.toggle('hidden', !cutting);
  byId('range-options').classList.toggle('hidden', !training || cutting);
  byId('race-options').classList.toggle('hidden', !training || cutting);
  if (training && !cutting) {
    for (const button of document.querySelectorAll('[data-race]')) {
      const selected = button.dataset.race === g.prefs.race;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    const best = g.prefs.trialBests?.[g.arena];
    const hint =
      g.prefs.race === 'off'
        ? 'Solo flight. Your best time and route are still recorded.'
        : g.prefs.race === 'gold'
          ? 'Follow the cyan pilot to match the gold medal time.'
          : best
            ? 'Best ' + clockTime(best.time) + ' · Race your violet ghost. Cyan guide if no replay.'
            : 'Chase the gold pace until you set your first record.';
    byId('race-tip').textContent =
      local && best && g.prefs.race === 'best'
        ? 'Rekor ' + clockTime(best.time) + ' · Kejar bayangan ungu milikmu. Biru muda jika rekaman belum ada.'
        : ui(g, hint);
  }
  byId('classes').classList.toggle('hidden', cutting);
  byId('class-label').classList.toggle('hidden', cutting);
  byId('start').textContent = ui(g, duel ? 'START CROWN DUEL' : cutting ? 'START NAPE RUN' : 'DEPLOY');
  for (const btn of document.querySelectorAll('[data-exercise]')) {
    const on = btn.dataset.exercise === g.exercise;
    btn.classList.toggle('selected', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  if (cutting) {
    byId('run-orbit').textContent = formatKey(g.prefs.binds.orbit);
    const challenger = challengers[g.arena];
    byId('run-name').textContent = ui(g, duel ? challenger.title : 'Nape Run').toUpperCase();
    byId('run-tip').textContent = local
      ? duel
        ? 'Tebas saat emas. Kait lagi saat penanda biru muncul. Untuk emas, lakukan dua tebasan silang dalam ' +
          challenger.gold +
          ' dtk termasuk bonus.'
        : 'Klik saat emas. Rangkai 5 tebasan dalam 14 dtk termasuk bonus. Tiap sambungan memangkas 0,45 dtk dan tebasan sempurna 0,24 dtk.'
      : duel
        ? 'Slash on gold. Re-hook at the blue marker for a cross cut. Gold needs two cross cuts in ' +
          challenger.gold +
          's after bonuses.'
        : 'Click on gold. Gold needs a chain of five in 14s after bonuses. Each link saves 0.45s and each perfect cut saves 0.24s.';
    const rec = (duel ? g.prefs.duelBests : g.prefs.napeBests)?.[g.arena];
    byId('run-best').textContent = rec
      ? (local ? 'REKOR ' : 'BEST ') + clockTime(rec.score)
      : ui(g, 'SCOUT · DUAL BLADES');
  }
}
