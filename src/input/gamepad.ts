export type PadVector = { x: number; y: number };

export function thumb(out: PadVector, x: number, y: number, aiming = false, zone = 0.17): PadVector {
  // Circular gate. No step in speed at the dead zone or diagonal acceleration.
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    out.x = out.y = 0;
    return out;
  }
  const r = Math.hypot(x, y);
  if (r <= zone) {
    out.x = out.y = 0;
    return out;
  }
  const t = Math.min(1, (r - zone) / (0.97 - zone));
  const magnitude = aiming ? t * (0.26 + 0.74 * t) : t;
  const gain = magnitude / r;
  out.x = x * gain;
  out.y = y * gain;
  return out;
}

export function maskOf(p?: Gamepad): number {
  let result = 0;
  if (p)
    for (let i = 0; i < Math.min(17, p.buttons.length); i++) {
      const key = p.buttons[i];
      if (i === 6 || i === 7 ? key?.value > 0.25 || key?.pressed : key?.pressed) result |= 1 << i;
    }
  return result;
}

// Browsers may leave slot zero empty after disconnection. Select the most
// recently used pad on a deliberate input, never by timestamp or stick drift.
export class Devices {
  slot = -1;
  failed = false;
  disconnected = false;
  block = 0;
  recent: Gamepad | null = null;

  select(pads: ReadonlyArray<Gamepad | null>) {
    const previous = pads[this.slot];
    this.disconnected =
      this.slot >= 0 && (!previous || previous.connected === false || previous.mapping === 'xr-standard');
    let chosen = -1,
      score = -1;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || pad.connected === false || pad.mapping === 'xr-standard') continue;
      const a = pad.axes;
      const live = maskOf(pad)
        ? 2
        : Math.max(Math.abs(a[0] || 0), Math.abs(a[1] || 0), Math.abs(a[2] || 0), Math.abs(a[3] || 0)) > 0.45
          ? 1
          : 0;
      const value = live * 2 + Number(i === this.slot);
      if (value > score) {
        score = value;
        chosen = i;
      }
    }
    if (this.slot !== chosen) this.block = 0;
    this.slot = chosen;
    this.recent = pads[chosen] ?? null;
    this.block &= maskOf(this.recent);
    return this.recent;
  }
  get() {
    if (this.failed) return null;
    try {
      if (!navigator.getGamepads) return null;
      return this.select(navigator.getGamepads());
    } catch {
      // A permissions policy may deny controllers in an embedded frame.
      this.failed = true;
      this.recent = null;
      return null;
    }
  }
  releaseButtons() {
    this.block |= maskOf(this.recent);
  }
}

export type Direction = 'up' | 'down' | 'left' | 'right';
export function direction(mask: number, x: number, y: number): Direction | null {
  if (mask & (1 << 12)) return 'up';
  if (mask & (1 << 13)) return 'down';
  if (mask & (1 << 14)) return 'left';
  if (mask & (1 << 15)) return 'right';
  if (Math.abs(x) < 0.57 && Math.abs(y) < 0.57) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

// Context changes (opening a dialog, pausing, leaving a replay) never
// re-trigger a held button at the new focus. Directions alone can repeat.
export class PadSteps {
  previous = 0;
  edges = 0;
  held: Direction | null = null;
  remaining = 0;
  next(mask: number, x: number, y: number, dt: number, active = true): Direction | null {
    const arrow = direction(mask, x, y);
    this.edges = active ? mask & ~this.previous : 0;
    this.previous = mask;
    if (!active || !arrow) {
      this.held = arrow;
      this.remaining = 0.34;
      return null;
    }
    if (this.held !== arrow) {
      this.held = arrow;
      this.remaining = 0.34;
      return arrow;
    }
    this.remaining -= Math.min(dt, 0.1);
    if (this.remaining > 1e-7) return null;
    this.remaining += 0.115;
    return arrow;
  }
}

type Bounds = { left: number; right: number; top: number; bottom: number };

// Prefer the same row or column. Measure the gap between edges as well
// as centre distance so wide footer buttons and two-column grids work.
export function proximity(from: Bounds, to: Bounds, dir: Direction) {
  const vertical = dir === 'up' || dir === 'down',
    sign = dir === 'up' || dir === 'left' ? -1 : 1;
  const a = vertical ? 'top' : 'left',
    b = vertical ? 'bottom' : 'right';
  const c = vertical ? 'left' : 'top',
    d = vertical ? 'right' : 'bottom';
  const advance = sign * (to[a] + to[b] - from[a] - from[b]) * 0.5;
  const gap = sign === 1 ? to[a] - from[b] : from[a] - to[b];
  if (advance <= 0.5 || gap < -3) return Infinity;
  const delta = Math.abs(from[c] + from[d] - to[c] - to[d]) * 0.5;
  const outside = Math.max(0, to[c] - from[d], from[c] - to[d]);
  return Math.max(gap, 0) + advance * 0.15 + outside * 3.25 + delta * 0.39;
}
