import {
  createElement,
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  Video,
  X,
  Gauge,
  Eye,
  Clapperboard,
  MousePointer2,
} from 'lucide';
import { formatKey } from '../util.js';
import { SHOTS } from './camera.js';
import { clockTime } from '../trials.js';

const el = (selector) => document.getElementById('film-' + selector);
function svg(name) {
  const n = createElement(name);
  n.setAttribute('aria-hidden', 'true');
  return n;
}
function icon(button, glyph, label) {
  button.title = label;
  button.setAttribute('aria-label', label);
  button.replaceChildren(svg(glyph));
}

export const RATES = [0.25, 0.5, 1, 1.5];
export function formatTime(time) {
  const n = Math.max(0, Math.floor(time * 100 + 0.000001));
  const two = (n) => String(n).padStart(2, '0');
  return two(Math.floor(n / 100)) + '.' + two(n % 100);
}

function title(mark, id) {
  if (mark.type === 'armor-break') return id ? 'Zirah pecah' : 'Armor break';
  if (mark.cross) return id ? 'Tebasan silang' : 'Cross cut';
  if (mark.type === 'kill') {
    if (mark.perfect) return id ? 'Tebasan sempurna' : 'Perfect cut';
    return id ? 'Tebasan akhir' : 'Finisher';
  }
  if (mark.type === 'nape') return id ? 'Tengkuk' : 'Nape hit';
  if (mark.type === 'armor' || mark.type === 'deflect') return id ? 'Terpantul' : 'Deflected';
  return id ? 'Tebasan' : 'Blade strike';
}

export class Theater {
  constructor(director) {
    this.director = director;
    this.root = document.getElementById('film');
    this.play = el('play');
    this.camera = el('mode');
    this.caption = el('caption');
    this.speed = el('speed');
    this.progress = el('seek');
    this.strip = el('strip');
    this.count = el('time');
    this.velocity = el('velocity');
    this.name = el('name');
    this.entry = document.getElementById('preplay');
    this.hint = document.getElementById('trial-film');
    this.entry.onclick = (e) => {
      e.stopPropagation();
      director.open();
    };
    el('close').onclick = () => director.close(true);
    this.play.onclick = () => director.toggle();
    this.camera.onclick = () => director.cycle();
    this.speed.onclick = () => director.rate();
    el('prev').onclick = () => director.jump(-1);
    el('next').onclick = () => director.jump(1);
    el('hide').onclick = () => this.clean();
    el('badge').prepend(svg(Clapperboard));
    el('mouse').prepend(svg(MousePointer2));
    this.progress.oninput = () => director.seek(director.film.start + Number(this.progress.value) / 1000);
    const screen = el('screen');
    let x = 0,
      y = 0;
    screen.onpointerdown = (e) => {
      if (e.button !== 0) return;
      screen.setPointerCapture(e.pointerId);
      x = e.clientX;
      y = e.clientY;
    };
    screen.onpointermove = (e) => {
      if (!screen.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - x,
        dy = e.clientY - y;
      x = e.clientX;
      y = e.clientY;
      if (dx || dy) director.rotate(dx, dy);
    };
    screen.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        director.rotate(0, 0, e.deltaY * (e.deltaMode ? 16 : 1));
      },
      { passive: false },
    );
    addEventListener('keydown', (e) => this.key(e), true);
  }

  available(ready, game) {
    this.entry.classList.toggle('hidden', !ready);
    this.hint.classList.toggle('hidden', !ready);
    if (!ready) return;
    const id = game.prefs.language === 'id';
    const text = id ? 'Putar ulang' : 'Watch replay';
    this.entry.textContent = text.toUpperCase();
    this.hint.textContent =
      '[' + (game.input.usingPad ? 'View' : formatKey(game.prefs.binds.replay)) + '] ' + text;
  }
  clean() {
    this.root.classList.toggle('clean');
    this.root.focus({ preventScroll: true });
  }
  key(e) {
    const d = this.director;
    if (!d.active || e.altKey || e.ctrlKey || e.metaKey) return;
    const c = e.code;
    if (c === 'Tab') {
      if (this.root.classList.contains('clean')) {
        e.preventDefault();
        return;
      }
      const items = this.root.querySelectorAll('button,input');
      const focus = document.activeElement;
      if (e.shiftKey && (focus === items[0] || focus === this.root)) {
        items[items.length - 1].focus();
        e.preventDefault();
      } else if (!e.shiftKey && focus === items[items.length - 1]) {
        items[0].focus();
        e.preventDefault();
      }
      return;
    }
    if (c === 'Enter' && e.target?.tagName === 'BUTTON') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat && !['ArrowLeft', 'ArrowRight'].includes(c)) return;
    if (c === 'Escape') {
      if (this.root.classList.contains('clean')) this.clean();
      else d.close(false);
    } else if (c === d.g.prefs.binds.replay) d.close(true);
    else if (c === d.g.prefs.binds.retryTrial) d.retry();
    else if (c === 'Space' || c === 'Enter') d.toggle();
    else if (c === 'KeyH') this.clean();
    else if (c === 'KeyC') d.cycle();
    else if (c === 'ArrowUp' || c === 'ArrowDown') d.rate(c === 'ArrowUp' ? 1 : -1);
    else if (c === 'ArrowLeft' || c === 'ArrowRight')
      d.seek(d.at + (c === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.5 : 1 / 30));
    else if (c === 'KeyJ' || c === 'KeyL') d.jump(c === 'KeyL' ? 1 : -1);
    else if (c === 'Home') d.seek(d.film.start);
    else if (c === 'End') d.seek(d.film.end);
  }

  open(d) {
    const { course, film, g } = d;
    const id = (this.id = g.prefs.language === 'id');
    this.name.textContent = course.route.name;
    el('badge').lastElementChild.textContent = id ? 'Tayangan ulang' : 'Action replay';
    el('score').textContent = course.medal + '   /   ' + clockTime(course.result.score);
    el('mouse').lastElementChild.textContent = id
      ? 'Seret untuk memutar kamera · Gulir untuk zoom'
      : 'Drag to orbit  ·  Scroll to zoom';
    el('keys').textContent = id
      ? 'Spasi  Jeda    ·    J / L  Tebasan    ·    H  Sembunyikan    ·    Esc  Menu'
      : 'Space  Play    ·    J / L  Strike    ·    H  Hide    ·    Esc  Menu';
    if (g.input.usingPad) {
      el('mouse').lastElementChild.textContent = id
        ? 'LS Waktu · RS Kamera · R3 Sembunyikan'
        : 'LS Seek · RS Orbit · R3 Hide';
      el('keys').textContent = id
        ? 'A Jeda · X Kamera · Y Laju · LB / RB Tebasan · B Kembali'
        : 'A Play · X Camera · Y Speed · LB / RB Strike · B Return';
    }
    icon(el('close'), X, id ? 'Lanjutkan permainan' : 'Return to game');
    icon(el('prev'), SkipBack, id ? 'Tebasan sebelumnya [J]' : 'Previous hit [J]');
    icon(el('next'), SkipForward, id ? 'Tebasan berikutnya [L]' : 'Next hit [L]');
    icon(el('hide'), Eye, id ? 'Sembunyikan kontrol [H]' : 'Hide controls [H]');
    this.progress.max = Math.round(film.duration * 1000);
    this.progress.setAttribute('aria-label', id ? 'Waktu tayangan' : 'Replay time');
    el('end').textContent = formatTime(film.duration);
    const marks = el('marks');
    marks.replaceChildren();
    for (const m of film.marks) {
      const btn = document.createElement('button');
      btn.className = 'film-mark ' + (m.type === 'kill' ? 'finish' : '');
      btn.style.left = ((m.time - film.start) / film.duration) * 100 + '%';
      btn.title = title(m, id) + '  ·  ' + formatTime(m.time - film.start) + ' s';
      btn.setAttribute('aria-label', btn.title);
      btn.onclick = () => d.seek(m.time);
      marks.append(btn);
    }
    this.root.classList.remove('hidden', 'clean');
    document.body.classList.add('theater');
    this.root.focus({ preventScroll: true });
    this.controls();
  }
  controls() {
    const d = this.director,
      id = this.id;
    const end = d.at >= d.film.end;
    const shot = id ? ['Sinematik', 'Kejar', 'Orbit'][d.chase.mode] : SHOTS[d.chase.mode];
    icon(
      this.play,
      d.playing ? Pause : end ? RotateCcw : Play,
      d.playing ? (id ? 'Jeda' : 'Pause') : id ? 'Putar' : 'Play',
    );
    icon(this.camera, Video, (id ? 'Sudut pandang' : 'Camera') + ' [C]');
    this.camera.append(shot);
    icon(this.speed, Gauge, id ? 'Kecepatan [↑ ↓]' : 'Playback rate [↑ ↓]');
    this.speed.append(d.speed + '×');
  }
  update() {
    const d = this.director;
    const { film, at, pose } = d;
    const t = at - film.start;
    this.progress.value = String(Math.round(t * 1000));
    this.strip.style.setProperty('--played', (100 * t) / film.duration + '%');
    this.count.textContent = formatTime(t);
    this.velocity.textContent = String(Math.round(pose.speed));
    let active;
    for (const m of film.marks) if (at >= m.time - 0.015 && at - m.time < 0.52) active = m;
    if (this.current !== active) {
      this.current = active;
      this.caption.classList.toggle('visible', !!active);
      if (active) {
        el('attack').textContent = title(active, this.id);
        el('power').textContent =
          Math.round(active.velocity) +
          ' m/s  ·  ' +
          Math.round(active.dmg) +
          ' ' +
          (this.id ? 'kerusakan' : 'DMG');
      }
    }
  }
  close() {
    this.current = null;
    this.caption.classList.remove('visible');
    this.root.classList.add('hidden');
    document.body.classList.remove('theater');
    el('marks').replaceChildren();
  }
}
