import { createElement } from 'lucide';
import { asset } from '../assets.js';

export const byId = (name) => document.getElementById(name);
export function icon(shape) {
  const glyph = createElement(shape);
  glyph.setAttribute('aria-hidden', 'true');
  return glyph;
}

const decodedAtlases = new Set();
const atlasLoads = new Map();

export function preloadFolios() {
  for (let i = 1; i <= 3; i++) {
    const url = asset('folio/atlas-' + i + '.webp');
    if (atlasLoads.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    const ready = (img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; }))
      .then(() => { decodedAtlases.add(url); })
      .catch(() => {});
    atlasLoads.set(url, ready);
  }
}

// Share three decoded WebPs across all the thumbnails and full paintings.
// A 2 px bleed at both edges of a panel keeps its neighbours out at odd DPRs.
export function paint(node, index) {
  if (node.dataset.paint === String(index)) return;
  preloadFolios();
  node.dataset.paint = String(index);
  node.style.setProperty('--panel', ['0.2%', '50%', '99.8%'][index % 3]);
  node.style.setProperty('--crop', ['50%', '46%', '34%', '36%', '50%', '48%', '31%', '53%', '28%'][index]);
  let layer = node.querySelector('.painting');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'painting';
    layer.setAttribute('aria-hidden', 'true');
    node.prepend(layer);
  }
  const url = asset('folio/atlas-' + (1 + Math.floor(index / 3)) + '.webp');
  const surface = document.createElement('div');
  surface.style.backgroundImage = 'url("' + url + '")';
  if (!decodedAtlases.has(url)) {
    node.classList.add('loading-art');
    atlasLoads.get(url)?.finally(() => {
      if (node.dataset.paint === String(index)) node.classList.remove('loading-art');
    });
  } else {
    node.classList.remove('loading-art');
  }
  layer.replaceChildren(surface);
}

export function select(b, on) {
  b.setAttribute('aria-pressed', String(on));
  b.classList.toggle('selected', on);
}

export function rows(id, entries, onChoose) {
  const parent = byId(id);
  return entries.map((entry, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.onclick = () => onChoose(entry, i);
    parent.append(b);
    return b;
  });
}
export function marker(button, locked, award, Lock, star) {
  const badge = button.querySelector('.ch-rank');
  badge.replaceChildren();
  badge.classList.remove('star');
  delete badge.dataset.medal;
  if (locked) badge.append(icon(Lock));
  else if (award) {
    badge.classList.toggle('star', award === 'S' || award === 'GOLD');
    if (award.length === 1) badge.textContent = award;
    else {
      badge.append(icon(star));
      badge.dataset.medal = award;
    }
  }
}
