// 16 Hz position samples, 1/32 m resolution. A 30-second personal best needs
// about 5 KB including base64. Long practice flights still keep their splits.
const HZ = 16;
const limit = 180;
const bytes = 8;
const SCALE = 32;
const count = (t) => Math.ceil(t * HZ - 1e-8) + 1;
const clip = (x) => Math.max(0, Math.min(1, x));

export const recordKey = (arena) => 'wos-line-v1-' + arena;
const routeKey = (points) =>
  points.map((p) => [p.x, p.y, p.z].map((n) => Math.round(n * 10)).join(',')).join('/');
const flag = (pilot) =>
  pilot
    ? Number(!!pilot.grounded) | (pilot.hooked ? 2 : 0) | (pilot.gasOn ? 4 : 0) | (pilot.slingAnim > 0 ? 8 : 0)
    : 0;

function frameAt(t, total) {
  // The final interval may be shorter than 1/HZ. Keep the last sample
  // exactly on the finish instead of replaying it one tick too late.
  const n = count(total);
  const i = Math.min(n - 2, Math.max(0, Math.floor(t * HZ)));
  const f = clip((t - i / HZ) / (i === n - 2 ? total - i / HZ : 1 / HZ));
  return { i, f };
}

export class Recorder {
  constructor() {
    this.view = new DataView(new ArrayBuffer(count(limit) * bytes));
    this.samples = 0;
    this.total = 0;
    this.complete = false;
  }
  write(pos, bank, bits) {
    const v = this.view,
      off = this.samples * bytes;
    const { x, y, z } = pos;
    if (off + bytes > v.byteLength || !(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 1023.98)) {
      this.view = null;
      return;
    }
    v.setInt16(off, Math.round(x * SCALE), true);
    v.setInt16(off + 2, Math.round(y * SCALE), true);
    v.setInt16(off + 4, Math.round(z * SCALE), true);
    v.setInt8(off + 6, Math.round(Math.max(-1, Math.min(1, bank)) * 127));
    v.setUint8(off + 7, bits);
    this.samples++;
  }
  push(t, pos, pilot, finish) {
    if (!this.view || this.complete) return;
    if (!(t >= this.total && t <= limit)) {
      this.view = null;
      return;
    }
    const bank = pilot?.swingBank || 0,
      bits = flag(pilot);
    if (!this.last) {
      this.last = pos.clone();
      this.next = pos.clone();
      this.write(pos, bank, bits);
    } else {
      while (this.view && this.samples / HZ <= t + 1e-9) {
        const alpha = clip((this.samples / HZ - this.total) / Math.max(1e-8, t - this.total));
        this.next.lerpVectors(this.last, pos, alpha);
        this.write(this.next, this.bank + (bank - this.bank) * alpha, alpha < 0.5 ? this.bits : bits);
      }
      if (finish && this.view && this.samples < count(t)) this.write(pos, bank, bits);
      this.last.copy(pos);
    }
    this.total = t;
    this.bank = bank;
    this.bits = bits;
    this.complete = finish;
  }
  encode(points) {
    if (!this.complete || !this.view || this.total < 0.5 || this.samples !== count(this.total)) return null;
    const data = new Uint8Array(this.view.buffer, 0, this.samples * bytes);
    return JSON.stringify({
      route: routeKey(points),
      time: this.total,
      frames: btoa(String.fromCharCode(...data)),
    });
  }
}

export class Replay {
  constructor(view, total, splits) {
    this.view = view;
    this.time = total;
    this.splits = splits;
    this.best = true;
  }
  sample(t, out, pose) {
    const { i, f } = frameAt(t, this.time);
    const offset = i * bytes;
    const a = this.view;
    const read = (k) => a.getInt16(offset + k, true);
    const value = (k) => ((1 - f) * read(k) + f * read(k + bytes)) / SCALE;
    out.set(value(0), value(2), value(4));
    if (pose) {
      pose.bank = ((1 - f) * a.getInt8(offset + 6) + f * a.getInt8(offset + bytes + 6)) / 127;
      pose.bits = a.getUint8(offset + 7 + (f < 0.5 ? 0 : bytes));
    }
    return out;
  }
}

export function decodeTrack(text, record, points) {
  if (!record || !record.splits || !text || typeof text !== 'string' || text.length > 34000) return null;
  try {
    const { time, frames, route } = JSON.parse(text);
    if (
      time !== record.time ||
      !(time >= 0.5 && time <= limit) ||
      route !== routeKey(points) ||
      typeof frames !== 'string' ||
      frames.length !== Math.ceil((count(time) * bytes) / 3) * 4
    )
      return null;
    const str = atob(frames);
    if (str.length !== count(time) * bytes) return null;
    const v = new DataView(Uint8Array.from(str, (c) => c.charCodeAt(0)).buffer);
    // Ignore damaged data even when the container length still matches.
    for (let i = 0; i < v.byteLength; i += bytes) {
      const y = v.getInt16(i + 2, true) / SCALE;
      if (v.getUint8(i + 7) > 15 || y < -0.5 || y > 510) return null;
      if (i > 0) {
        const d = (k) => v.getInt16(i + k, true) - v.getInt16(i + k - bytes, true);
        if (d(0) ** 2 + d(2) ** 2 + d(4) ** 2 > (12 * SCALE) ** 2) return null;
      }
    }
    const track = new Replay(v, time, record.splits);
    const scratch = points[0].clone();
    for (let i = 0; i < points.length; i++) {
      if (
        !(record.splits[i] >= 0 && record.splits[i] <= time) ||
        !Number.isFinite(record.splits[i]) ||
        track.sample(record.splits[i], scratch).distanceToSquared(points[i]) > 9 ** 2
      )
        return null;
    }
    return track;
  } catch {
    return null;
  }
}

// The gold pace pilot demonstrates the tested gate-to-gate route. Round the
// corners within the clear 5 m neighbourhood, preserving an even pace.
export class GoldLine {
  constructor(points, time) {
    this.points = points;
    this.time = time;
    this.splits = [0];
    for (let i = 1; i < points.length; i++)
      this.splits.push(this.splits[i - 1] + points[i].distanceTo(points[i - 1]));
    this.speed = this.splits.at(-1) / time;
    this.splits = this.splits.map((d) => d / this.speed);
    this.splits[this.splits.length - 1] = time;
    this.scratch = points[0].clone();
    this.best = false;
  }
  straight(t, out) {
    const p = this.points,
      a = this.splits;
    let i = 1;
    while (i < a.length - 1 && t > a[i]) i++;
    return out.lerpVectors(p[i - 1], p[i], clip((t - a[i - 1]) / (a[i] - a[i - 1])));
  }
  sample(t, out, pose) {
    const r = 2.3 / this.speed;
    if (pose) {
      pose.bits = 2;
      pose.bank = 0;
    }
    this.straight(t, out);
    if (t > r && t < this.time - r) {
      out.multiplyScalar(0.5).addScaledVector(this.straight(t - r, this.scratch), 0.25);
      out.addScaledVector(this.straight(t + r, this.scratch), 0.25);
    }
    return out;
  }
}

// A session can outlive a blocked or full storage API. The record is the
// immutable key so replacing the PB also releases its previous samples.
const sessionTracks = new WeakMap();

export function readTrack(arena, record, points) {
  if (!record) return null;
  try {
    const text = sessionTracks.get(record) ?? localStorage.getItem(recordKey(arena));
    return decodeTrack(text, record, points);
  } catch {
    return null;
  }
}

export function saveTrack(arena, recorder, points, record) {
  try {
    const value = recorder.encode(points);
    if (value && record) sessionTracks.set(record, value);
    if (value) localStorage.setItem(recordKey(arena), value);
    else localStorage.removeItem(recordKey(arena));
  } catch {
    /* Split times are saved independently, even on a full disk. */
  }
}
