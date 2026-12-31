import { prepareSurfaces } from './workshop.js';
import { jobs, paintJob } from '../materials/jobs.js';
import { installSurface } from '../textures.js';
import Loom from '@halvard/loom';
import { loadSkylight } from '../materials/skylight.js';
import { preloadFolios } from '../ops/paint.js';

const steps = [
  ['Preparing Halvard', 'Menyiapkan Halvard'],
  ['Lighting the sky', 'Menata cahaya langit'],
  ['Painting the district', 'Mewarnai distrik'],
  ['Raising the walls', 'Membangun tembok'],
  ['Laying the streets', 'Menata jalan'],
  ['Planting the valley', 'Menanam hutan'],
  ['Charting flight paths', 'Memetakan jalur terbang'],
  ['Checking the harness', 'Memeriksa perlengkapan'],
  ['Assembling the squad', 'Mengumpulkan regu'],
  ['Opening the gates', 'Membuka gerbang'],
];
// Resolve in a task after the compositor gets a paint opportunity. On
// background tabs RAF may stop until visibility changes, so don't rely on it.
export function paintFrame() {
  return new Promise((resolve) => {
    if (document.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    let timer = setTimeout(resolve, 90);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      setTimeout(resolve, 0);
    });
  });
}
export class Loader {
  constructor(language) {
    this.title = document.getElementById('title');
    this.meter = document.getElementById('loading');
    this.line = document.getElementById('load-line');
    this.label = document.getElementById('load-label');
    this.count = document.getElementById('load-count');
    this.local = Number(language === 'id');
    this.stage = 0;
    this.sky = loadSkylight();
    preloadFolios();
    const lanes = typeof OffscreenCanvas === 'undefined' ? 0 : navigator.hardwareConcurrency >= 6 ? 2 : 1;
    this.surface = prepareSurfaces(
      [...jobs.keys()],
      () => new Loom({ name: 'Halvard · Materials' }),
      installSurface,
      (n, max) => {
        this.painted = n / max;
        if (this.stage === 2) this.progress(2, this.painted);
      },
      lanes,
    );
    this.progress(0);
  }
  // The HTML operations book, archive, guide and input settings can all
  // run before the GPU, terrain and characters become available. A real
  // Deploy gesture acquires pointer lock immediately, even at this point.
  menu(g) {
    this.game = g;
    this.wait = ['opencust', 'openmp', 'range-play'].map((name) => document.getElementById(name));
    for (const b of this.wait) b.disabled = true;
    this.title.append(this.meter);
    this.title.classList.add('preparing');
    this.title.inert = false;
    this.title.removeAttribute('aria-busy');
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) * 0.001));
      last = now;
      if (g.departure) {
        if (g.departure.interrupted()) g.departure.cancel();
        else this.describe();
      } else if (!document.hidden) g.menuInput(dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    performance.mark('halvard-menu');
  }
  describe() {
    if (!this.game?.departure) return;
    const [en, id] = steps[this.stage];
    this.game.departure.progress(this.ratio * 0.23, en, id);
  }
  language(language) {
    this.local = Number(language === 'id');
    this.label.textContent = steps[this.stage][this.local];
  }
  progress(stage, fraction = 0) {
    this.stage = stage;
    this.count.textContent = String(stage + 1).padStart(2, '0') + ' / ' + steps.length;
    this.label.textContent = steps[stage][this.local];
    const n = stage + Math.min(0.95, Math.max(0, fraction));
    this.ratio = (n + 0.25) / steps.length;
    this.line.style.transform = 'scaleX(' + this.ratio + ')';
    this.describe();
  }
  async part(fraction) {
    this.progress(this.stage, fraction);
    const now = performance.now();
    if (now - (this.lastYield ?? 0) < 32) return;
    await paintFrame();
    this.lastYield = performance.now();
  }
  async frame(stage) {
    performance.mark('halvard-' + stage);
    this.progress(stage, stage === 2 ? this.painted || 0 : 0);
    await paintFrame();
    this.lastYield = performance.now();
  }
  async surfaces() {
    await this.frame(2);
    return this.surface.complete(paintJob, paintFrame);
  }
  stop() {
    this.surface.stop();
    cancelAnimationFrame(this.raf);
    this.game = null;
  }
  finish() {
    this.stop();
    for (const b of this.wait) b.disabled = false;
    this.meter.replaceChildren();
    this.title.classList.remove('preparing');
    performance.mark('halvard-ready');
  }
}
