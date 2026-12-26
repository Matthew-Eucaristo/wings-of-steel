// Keys are the English source strings. Proper names, rebindable keys,
// numbers and player-entered text never pass through pattern substitutions.
import { combat, instruction } from './combat.js';
import { squad, gear, missionNames } from './squad.js';
import { labels } from './static.js';
import { controls } from './controls.js';

const id = new Map(Object.entries({ ...labels, ...controls, ...squad, ...gear, ...missionNames, ...combat }));
export function translate(text, language = 'en') {
  if (language !== 'id' || typeof text !== 'string') return text;
  return id.get(text) ?? text;
}
const idText = (text) => id.get(text) ?? text;
export const hudText = (lang, key, value) => (lang === 'id' ? instruction(key, value, idText) : value);
export function clientLanguage(tag) {
  return /^id(?:-|$)/i.test(tag) ? 'id' : 'en';
}
export function ui(game, label) {
  return translate(label, game.prefs?.language);
}
export function toggle(game, label, enabled) {
  return game.prefs.language === 'id'
    ? translate(label, 'id') + ' · ' + (enabled ? 'AKTIF' : 'MATI')
    : label + ': ' + (enabled ? 'ON' : 'OFF');
}

// Register existing literal nodes once, before game controllers bind.
// The application owns the changing HUD, settings and generated cards.
// Language changes never replace a control or invalidate keyboard focus.
export class Interface {
  constructor(game) {
    this.game = game;
    this.labels = [];
    const visitor = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = visitor.nextNode())) {
      const raw = node.data,
        key = raw.trim().replace(/\s+/g, ' ');
      if (!id.has(key) || node.parentElement.closest('script,style,noscript,svg')) continue;
      const local = raw.replace(raw.trim(), id.get(key));
      this.labels.push({ node, raw, local });
    }
    for (const node of document.querySelectorAll('[aria-label],[title],[alt],[placeholder]')) {
      for (const name of ['aria-label', 'title', 'alt', 'placeholder']) {
        const raw = node.getAttribute(name);
        if (id.has(raw)) this.labels.push({ node, raw, local: id.get(raw), name });
      }
    }
    this.buttons = [...document.querySelectorAll('[data-ui-language]')];
    this.quick = document.getElementById('switch-language');
    this.apply();
  }
  apply() {
    const lang = this.game.prefs.language;
    const local = lang === 'id';
    document.documentElement.lang = lang;
    for (const item of this.labels) {
      const { node, raw, name } = item;
      if (!node.isConnected) continue;
      const value = local ? item.local : raw;
      if (name) node.setAttribute(name, value);
      else node.data = value;
    }
    for (const b of this.buttons) {
      const active = b.dataset.uiLanguage === lang;
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('selected', active);
    }
    this.quick.textContent = local ? 'EN' : 'ID';
    this.quick.title = local ? 'Switch to English' : 'Ganti ke bahasa Indonesia';
    this.quick.setAttribute('aria-label', this.quick.title);
    this.quick.lang = local ? 'en' : 'id';
  }
  bind(select) {
    this.quick.onclick = () => select(this.game.prefs.language === 'id' ? 'en' : 'id');
    for (const b of this.buttons) b.onclick = () => select(b.dataset.uiLanguage);
  }
}
