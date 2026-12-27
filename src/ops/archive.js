import { LockKeyhole, Medal, Feather } from 'lucide';
import { STORY_CHAPTERS } from '../progression.js';
import { byId, icon, marker, paint, rows, select } from './paint.js';
import { dossier, selectChapter } from './sortie.js';

export function bindArchive(g) {
  const modal = byId('storybook'),
    scene = byId('story-scene'),
    page = byId('story-page'),
    start = byId('story-deploy');
  let current = g.chapterIdx;

  function display(idx) {
    current = idx;
    const local = g.prefs.language === 'id';
    const d = dossier(idx, g.prefs);
    const { ch, rank, cleared, unlocked, zone, weather } = d;
    for (const [i, b] of tabs.entries()) {
      const entry = dossier(i, g.prefs);
      b.setAttribute('aria-label', entry.heading + ' · ' + entry.ch.title + ' ' + entry.condition);
      marker(b, !entry.unlocked, entry.rank, LockKeyhole, Medal);
      b.classList.toggle('locked', !entry.unlocked);
      b.classList.toggle('active', i === idx);
      select(b, i === idx);
    }
    paint(scene, idx);
    scene.classList.toggle('sealed', !unlocked);
    byId('story-date').textContent = ch.loreDate;
    page.replaceChildren();
    function line(tag, text, css) {
      const el = document.createElement(tag);
      el.textContent = text;
      if (css) el.className = css;
      page.append(el);
      return el;
    }
    line('div', [d.heading, zone, weather].join(' · '), 'folio-meta');
    line('h3', unlocked ? ch.loreTitle : ch.title);
    if (unlocked) {
      line('blockquote', ch.loreQuote);
      line('p', ch.loreBody);
    } else {
      line('blockquote', local ? 'Arsip tersegel' : 'Archive sealed');
      line('p', d.condition);
    }
    const reward = line('div', d.reward, 'folio-loot');
    reward.prepend(icon(unlocked ? (cleared ? Medal : Feather) : LockKeyhole));
    if (rank) {
      const best = document.createElement('b');
      best.textContent = (local ? 'Peringkat ' : 'Rank ') + rank;
      reward.append(best);
    }
    start.classList.toggle('hidden', !unlocked);
    start.disabled = !unlocked;
  }

  const tabs = rows('story-tabs', STORY_CHAPTERS, (_, i) => display(i));
  for (const [i, tab] of tabs.entries()) {
    tab.innerHTML = '<span>' + STORY_CHAPTERS[i].num + '</span><span class="ch-rank"></span>';
    paint(tab, i);
  }
  byId('openstory').onclick = () => {
    g.audio.init();
    display(current);
    modal.classList.remove('hidden');
  };
  byId('closestory').onclick = () => modal.classList.add('hidden');
  start.onclick = () => {
    if (modal.classList.contains('hidden') || !selectChapter(g, current)) return;
    modal.classList.add('hidden');
    g.startSession(!!g.prefs.introCutscene, false);
    g.lock();
  };
}
