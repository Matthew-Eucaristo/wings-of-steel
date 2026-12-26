// Work in elapsed seconds. Averages of instantaneous FPS can hide a cadence
// that alternates between a very fast frame and a missed refresh.
export const FRAME_TARGETS = [30, 60, 90, 120, 144];
const PANEL_RATES = [30, 40, 48, 50, 60, 72, 75, 80, 90, 100, 120, 144, 165, 180, 240, 360];
const capPixels = [1920 * 1080, 2560 * 1600, 3840 * 2160];
const capDpr = [0.7, 1, 1.5];

export function drawingRatio(width, height, dpr, prefs, adaptive = 1, maxSize = 8192) {
  const q = prefs.quality;
  const nominal = Math.min(dpr, capDpr[q]) * prefs.scale;
  // Apply the adaptive factor *after* the budget. A 5K window can downshift
  // on the very first miss. Also respect the device's maximum texture extent.
  const pixels = Math.max(1, width * height);
  return Math.min(nominal, Math.sqrt(capPixels[q] / pixels), maxSize / Math.max(1, width, height)) * adaptive;
}

export class FrameBudget {
  constructor() {
    this.panel = 0;
    this.idle = new Float32Array(48);
    this.samples = 0;
    this.reset();
  }
  reset() {
    this.cooldown = 0.5;
    this.waitToRaise = 0;
    this.window = this.cost = this.frames = this.slow = this.stable = 0;
  }
  // Estimate the display ceiling from idle menu frames only. Dropping
  // resolution cannot turn a 60 Hz display into a 144 Hz display.
  observeIdle(dt) {
    if (!(dt > 0.002 && dt < 0.04)) return;
    this.idle[this.samples++] = dt;
    if (this.samples < this.idle.length) return;
    this.samples = 0;
    this.idle.sort();
    const hz = 1 / this.idle[12];
    const nearest = PANEL_RATES.reduce((a, b) => (Math.abs(a - hz) < Math.abs(b - hz) ? a : b));
    this.panel = nearest;
  }
  target(requested) {
    return this.panel ? Math.min(requested, this.panel) : requested;
  }
  adjust(dt, requested, current, gpuSeconds = null) {
    if (!(dt > 0) || dt > 0.75) {
      this.reset();
      return current;
    }
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return current;
    }
    const target = this.target(requested);
    const limit = 1 / target;
    this.window += dt;
    this.cost += Math.min(dt, limit * 3.5);
    this.frames++;
    if (dt > limit * 1.36) this.slow++;
    this.waitToRaise = Math.max(0, this.waitToRaise - dt);
    if (this.window < 0.84 || this.frames < 6) return current;
    const load = this.cost / (this.frames * limit);
    const misses = this.slow / this.frames;
    this.frames = this.window = this.cost = this.slow = 0;
    if (this.panel && load < 0.8 && this.panel < requested) this.panel = 0;
    // A late CPU or display refresh with plenty of GPU headroom is not
    // fixed by throwing pixels away. Conversely, avoid buying a higher
    // scale while the GPU is already very close to its deadline. The
    // optional measurement must agree with actual missed refreshes.
    const gpu = gpuSeconds > 0 ? gpuSeconds / limit : null;
    const headroom = gpu === null || gpu < 0.85;
    const over = load > 1.125 || misses > 0.15;
    let direction = 0;
    if (over && (gpu === null || gpu >= 0.73)) {
      this.stable = 0;
      this.waitToRaise = 4;
      direction = load > 1.55 ? -0.15 : load > 1.25 ? -0.1 : -0.05;
    } else if (headroom && load < 1.045 && misses < 0.045 && this.waitToRaise === 0) {
      if (++this.stable >= 3) {
        direction = 0.05;
        this.stable = 0;
      }
    } else this.stable = 0;
    const scale = Math.round(100 * (current + direction)) / 100;
    const next = Math.max(0.65, Math.min(1, scale));
    if (next !== current) this.cooldown = 0.28;
    return next;
  }
}

// The optional counter reports the slowest one percent of actual frame
// intervals in the last four seconds. Sorting only happens on a HUD refresh.
export class FrameStats {
  constructor() {
    this.dt = new Float32Array(1440);
    this.tmp = new Float32Array(this.dt.length);
    this.reset();
  }
  reset() {
    this.head = this.stored = this.acc = this.n = 0;
  }
  record(dt) {
    if (!(dt > 0) || dt > 1) {
      this.reset();
      return null;
    }
    this.dt[this.head] = dt;
    this.head = (this.head + 1) % this.dt.length;
    this.stored = Math.min(this.stored + 1, this.dt.length);
    this.acc += dt;
    this.n++;
    if (this.acc < 0.5) return null;
    let duration = 0,
      count = 0;
    while (count < this.stored && duration < 4) {
      const frame = this.dt[(this.head + this.dt.length - 1 - count) % this.dt.length];
      duration += frame;
      this.tmp[count++] = frame;
    }
    const sorted = this.tmp.subarray(0, count).sort();
    const tail = Math.ceil(count * 0.01);
    let sum = 0;
    for (let i = 1; i <= tail; i++) sum += sorted[count - i];
    const result = {
      fps: Math.round(this.n / this.acc),
      ms: ((this.acc * 1000) / this.n).toFixed(1),
      low: count >= 100 ? Math.round(tail / sum) : null,
    };
    this.acc = this.n = 0;
    return result;
  }
}
