import {
  ArrowRight,
  Award,
  Check,
  CloudLightning,
  Crosshair,
  LockKeyhole,
  Feather,
  MapPin,
  Medal,
  Moon,
  Rocket,
  ShieldHalf,
  Sparkles,
  Sunrise,
  Sunset,
  SunMoon,
  Swords,
  Wind,
  BookOpen,
  Target,
  Clock3,
} from 'lucide';
import { campaignOptions } from '../campaign/options.js';
import { ui } from '../locale/interface.js';
import { place, sky } from '../locale/archive.js';
import { STORY_CHAPTERS, ARENAS, WEATHERS } from '../progression.js';
import { clockTime } from '../trials.js';
import { savePrefs } from '../util.js';
import { yardSeed } from '../yardPlan.js';
import { dossier, freeFlight, landscape, selectChapter } from './sortie.js';
import { drills, personalBest } from './drills.js';
import { byId, icon, marker, paint, rows, select } from './paint.js';
import './operations.css';

const skies = {
  dusk: Sunset,
  storm: CloudLightning,
  dawn: Sunrise,
  moon: Moon,
  aurora: Sparkles,
  cycle: SunMoon,
};
const classes = { light: Wind, balanced: Swords, gunslinger: Crosshair, heavy: Rocket };
const tabs = { campaign: BookOpen, endless: ShieldHalf, training: Target };

function caption({ art, tag, name, text, meta, reward, glyph, locked }) {
  const scene = byId('ops-scene');
  paint(scene, art);
  scene.classList.toggle('sealed', !!locked);
  byId('ops-name').textContent = name;
  byId('ops-objective').textContent = text;
  byId('ops-tag').textContent = tag;
  byId('ops-meta').replaceChildren(
    ...meta.map(([shape, label]) => {
      const el = document.createElement('span');
      el.append(icon(shape), label);
      return el;
    }),
  );
  const info = byId('ops-reward');
  info.replaceChildren();
  if (reward) info.append(icon(glyph), reward);
}

function card(button, art) {
  button.innerHTML =
    '<span class="sector-image"></span><span class="ch-num"></span><b></b><span class="ch-rank"></span>';
  paint(button.firstChild, art);
}

function ready(g, ch) {
  if (ch === STORY_CHAPTERS[0]) g.audio.samples?.southGate();
  else if (ch.batteries) g.audio.samples?.bastion();
  else if (ch.winches) g.audio.samples?.avenue();
  else if (ch.signals) g.audio.samples?.waterworks();
  else if (ch.rescue) g.audio.samples?.couriers();
  else if (ch === STORY_CHAPTERS[2]) g.audio.samples?.hunters();
  else if (ch.dispatch === 'bell') g.audio.samples?.carillon();
  else if (ch.dispatch === 'express') g.audio.samples?.express();
  else if (ch.dispatch) g.audio.samples?.airmail();
}

export function bindOperations(g) {
  const root = byId('deploy'),
    title = byId('title'),
    start = byId('start');
  const free = freeFlight(),
    difficulty = campaignOptions(g);
  const seed = byId('yard-seed');
  seed.onchange = () => {
    g.yardSeed = yardSeed(seed.value);
    seed.value = g.yardSeed;
  };
  byId('yard-shuffle').onclick = () => {
    g.yardSeed = 1 + Math.floor(Math.random() * 999999);
    seed.value = g.yardSeed;
  };

  // Keep button nodes across selections so the browser, keyboard and
  // gamepad can retain focus and scroll position during a repaint.
  let preview = null;
  const chapters = rows('chapter-list', STORY_CHAPTERS, (ch, i) => {
    preview = i;
    if (selectChapter(g, i)) {
      ready(g, ch);
      preview = null;
    }
    render();
  });
  for (const [i, b] of chapters.entries()) {
    b.className = 'chapter-card';
    b.dataset.chapter = STORY_CHAPTERS[i].id;
    card(b, i);
  }
  const arenas = rows('arena-list', ARENAS, (ar) => {
    g.arena = ar.id;
    free.remember(g);
    render();
  });
  for (const [i, b] of arenas.entries()) {
    b.dataset.arena = ARENAS[i].id;
    card(b, landscape(ARENAS[i].id));
  }
  const weather = rows('weather-list', WEATHERS, (w) => {
    g.weather = w.id;
    free.remember(g);
    render();
  });

  function campaign() {
    const local = g.prefs.language === 'id';
    const missions = chapters.map((b, i) => {
      const d = dossier(i, g.prefs);
      const { ch, unlocked, rank, heading, condition } = d;
      b.querySelector('.ch-num').textContent = ch.num;
      b.querySelector('b').textContent = ch.title;
      const label = [heading, ch.title, condition, rank].filter(Boolean).join(' · ');
      b.setAttribute('aria-label', label);
      b.title = condition || d.ch.subtitle;
      b.classList.toggle('locked', !unlocked);
      b.classList.toggle('sortie', !!ch.dispatch);
      marker(b, !unlocked, rank, LockKeyhole, Award);
      select(b, i === (preview ?? g.chapterIdx));
      return d;
    });
    byId('ops-list-title').textContent = local ? 'Bab' : 'Chapters';
    const total = missions.filter((m) => m.cleared).length;
    byId('ops-count').textContent = total + ' / ' + chapters.length + (local ? ' selesai' : ' cleared');
    const idx = preview ?? g.chapterIdx;
    const d = missions[idx],
      { ch, zone, heading, type, weather, unlocked, rank } = d;
    const meta = [
      [MapPin, zone],
      [skies[ch.weather], weather],
    ];
    if (rank) meta.push([Medal, (local ? 'Peringkat ' : 'Rank ') + rank]);
    caption({
      art: idx,
      tag: heading + '   /   ' + type,
      name: ch.title,
      text: ch.subtitle,
      meta,
      reward: unlocked ? d.reward : d.condition,
      glyph: unlocked ? (d.cleared ? Check : Feather) : LockKeyhole,
      locked: !unlocked,
    });
    difficulty();
    byId('opt-tut').classList.toggle('hidden', !!ch.dispatch);
    start.disabled = !unlocked;
    if (!unlocked) start.textContent = local ? 'TERKUNCI' : 'LOCKED';
  }

  function arena() {
    const lang = g.prefs.language,
      local = lang === 'id';
    const training = g.mode === 'training';
    let scored = 0;
    for (const [i, b] of arenas.entries()) {
      const field = ARENAS[i],
        details = place(field, lang);
      const best = personalBest(g, field.id);
      if (best) scored++;
      b.title = details.desc;
      b.querySelector('.ch-num').textContent = String(i + 1).padStart(2, '0');
      b.querySelector('b').textContent = details.name;
      marker(b, false, best?.medal, LockKeyhole, Award);
      select(b, field.id === g.arena);
    }
    for (const [i, b] of weather.entries()) {
      const w = WEATHERS[i];
      b.dataset.weather = w.id;
      b.replaceChildren(icon(skies[w.id]), sky(w, lang));
      select(b, w.id === g.weather);
    }
    byId('ops-list-title').textContent = local ? 'Medan tempur' : 'Battlefields';
    byId('ops-count').textContent = training
      ? scored + ' / ' + arenas.length + (local ? ' medali' : ' medals')
      : '';
    const ar = ARENAS.find((a) => a.id === g.arena);
    const region = place(ar, lang);
    const best = personalBest(g, ar.id);
    const marks = [
      [
        skies[g.weather],
        sky(
          WEATHERS.find((w) => w.id === g.weather),
          lang,
        ),
      ],
    ];
    if (best) marks.push([Clock3, (local ? 'Rekor ' : 'Best ') + clockTime(best.score)]);
    caption({
      art: landscape(ar.id),
      name: region.name,
      text: !training && ar.id === 'aqueduct' ? (local
        ? 'Mulai di pelontar barat. Terbang melewati tiga kincir dan tukik untuk memecah zirah.'
        : 'Launch from the west roof. Ride three updrafts and dive to split armor.') : region.desc,
      tag: training
        ? ui(g, { flight: 'Flight Trial', nape: 'Nape Run', duel: 'Crown Duel' }[g.exercise])
        : ui(g, 'ENDLESS ARENA'),
      meta: marks,
    });
  }
  const options = [
    ['opt-intro', 'INTRO CUTSCENE', 'introCutscene'],
    ['opt-tut', 'FIELD TUTORIAL', 'fieldTutorial'],
  ];
  const uniforms = [...root.querySelectorAll('#classes button')];
  const modes = [...root.querySelectorAll('#modes button')];

  function render() {
    const campaignMode = g.mode === 'campaign';
    root.dataset.mode = g.mode;
    root.dataset.exercise = g.exercise;
    byId('yard-options').classList.toggle('hidden', g.arena !== 'airyard' || g.mode !== 'endless');
    seed.value = g.yardSeed;
    byId('pane-campaign').classList.toggle('active', campaignMode);
    byId('pane-arena').classList.toggle('active', !campaignMode);
    byId('chapter-list').classList.toggle('hidden', !campaignMode);
    byId('arena-list').classList.toggle('hidden', campaignMode);
    for (const btn of modes) {
      const active = btn.dataset.mode === g.mode;
      select(btn, active);
      btn.classList.toggle('active', active);
    }
    for (const [name, label, prop] of options) {
      const on = !!g.prefs[prop],
        b = byId(name);
      b.textContent = ui(g, label);
      b.classList.toggle('toggle-on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    for (const b of uniforms) select(b, b.dataset.class === g.playerClass);
    start.disabled = false;
    drills(g);
    if (campaignMode) campaign();
    else arena();
    start.append(icon(start.disabled ? LockKeyhole : ArrowRight));
  }

  function changeMode(mode) {
    preview = null;
    if (mode === 'campaign') selectChapter(g, g.chapterIdx);
    else free.recall(g, mode);
    render();
  }
  for (const b of modes) {
    b.prepend(icon(tabs[b.dataset.mode]));
    b.onclick = () => changeMode(b.dataset.mode);
  }
  for (const [id, , prop] of options)
    byId(id).onclick = () => {
      g.prefs[prop] = !g.prefs[prop];
      savePrefs(g.prefs);
      render();
    };
  for (const btn of root.querySelectorAll('[data-race]'))
    btn.onclick = () => {
      g.prefs.race = btn.dataset.race;
      savePrefs(g.prefs);
      render();
    };
  for (const btn of root.querySelectorAll('[data-exercise]'))
    btn.onclick = () => {
      g.exercise = btn.dataset.exercise;
      render();
    };
  for (const b of uniforms) {
    b.prepend(icon(classes[b.dataset.class]));
    b.onclick = () => {
      g.playerClass = b.dataset.class;
      g.player?.applyClass(g.playerClass, true);
      for (const x of uniforms) select(x, x === b);
    };
  }

  byId('openplay').onclick = () => {
    g.audio.init();
    changeMode(g.mode);
    title.classList.add('hidden');
    root.classList.remove('hidden');
  };
  byId('closedeploy').onclick = () => {
    root.classList.add('hidden');
    title.classList.remove('hidden');
  };
  start.onclick = () => {
    if (preview !== null || root.classList.contains('hidden') || start.disabled) return;
    const story = g.mode === 'campaign';
    if (story && !selectChapter(g, g.chapterIdx)) return;
    g.deploy(story && !!g.prefs.introCutscene, story && !!g.prefs.fieldTutorial);
    g.lock();
  };
  return () => {
    if (!root.classList.contains('hidden')) render();
  };
}
