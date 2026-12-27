import { savePrefs } from '../util.js';

const options = {
  cadet: [
    'Story',
    'Cerita',
    'Lighter impacts and lower gas use.',
    'Benturan lebih ringan dan gas lebih hemat.',
  ],
  scout: ['Standard', 'Standar', 'Regular damage and supply drops.', 'Kerusakan normal dan pasokan berkala.'],
  veteran: [
    'Veteran',
    'Veteran',
    'Heavier strikes. No resupply between waves.',
    'Serangan lebih kuat. Tanpa suplai antargelombang.',
  ],
};

export function campaignOptions(game) {
  const buttons = document.querySelectorAll('[data-difficulty]');
  const hint = document.getElementById('difficulty-tip');
  const sync = () => {
    const key = game.prefs.difficulty;
    const index = game.prefs.language === 'id' ? 1 : 0;
    for (const button of buttons) {
      const id = button.dataset.difficulty;
      button.textContent = options[id][index];
      button.title = options[id][2 + index];
      button.setAttribute('aria-pressed', String(key === id));
      button.classList.toggle('selected', key === id);
    }
    hint.textContent = options[key][2 + index];
  };
  for (const button of buttons) {
    button.onclick = () => {
      game.prefs.difficulty = button.dataset.difficulty;
      savePrefs(game.prefs);
      sync();
    };
  }
  return sync;
}
