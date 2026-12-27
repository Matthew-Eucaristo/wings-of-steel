import { Color, Vector3 } from 'three';
import { Convex, boxPlanes } from '../collision.js';

const up = new Vector3(0, 1, 0);
const light = new Color('#ffcc70');
export const CALL = Object.freeze({ range: 235, duration: 7, cooldown: 22, height: 45.98 });

// The flight slot between each post and the bell is wide enough for a
// harness. A single solid hull across the whole room would also catch
// hooks, shots, and the third-person camera several metres from the bell.
export function buildBelfry(col) {
  const box = (x, y, z, hx, hy, hz, surface = 'stone') =>
    col.add(
      new Convex(new Vector3(x, y, z), 0, boxPlanes(hx, hy, hz), Math.hypot(hx, hy, hz) + 0.001, { surface }),
    );
  box(0, 42.69, 0, 5.83, 0.69, 5.83);
  box(0, 50.163, 0, 5.91, 0.923, 5.91);
  box(0, 48.84, 0, 4.89, 0.534, 0.65, 'wood');
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(sx * 4.82, 46.31, sz * 4.82, 1.057, 3.054, 1.057);
      box(sx * 3.036, 43.78, sz * 5.192, 0.763, 0.607, 0.368);
      box(sx * 5.192, 43.78, sz * 3.036, 0.368, 0.607, 0.763);
    }
    for (const side of [true, false]) {
      const x = side ? 1 : 0;
      const z = 1 - x;
      box(sx * x * 5.2, 43.63, sx * z * 5.2, x * 0.38 + z * 2.299, 0.411, z * 0.38 + x * 2.299);
      box(sx * x * 4.797, 48.8, sx * z * 4.797, x * 0.53 + z * 3.96, 0.536, z * 0.53 + x * 3.96, 'wood');
    }
  }
  // Four convex sections keep even grazing rays close to the sound bow.
  // Normalise all planes for the sphere solver and the rope edge walker.
  function casting(y0, y1, r0, r1) {
    const hy = (y1 - y0) * 0.5;
    const slope = (r0 - r1) / (2 * hy);
    const n = 1 / Math.hypot(1, slope);
    const planes = [
      [0, 1, 0, hy],
      [0, -1, 0, hy],
    ];
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5;
      planes.push([Math.sin(a) * n, slope * n, Math.cos(a) * n, n * (r0 + r1) * 0.5]);
    }
    const shape = col.add(
      new Convex(
        new Vector3(0, y0 + hy, 0),
        0,
        planes,
        Math.hypot(hy, Math.max(r0, r1) / Math.cos(Math.PI / 10)),
        { surface: 'metal' },
      ),
    );
    shape.curfew = true;
    return shape;
  }
  return [
    casting(44.7, 45.59, 2.074, 1.408),
    casting(45.59, 47.28, 1.408, 1.19),
    casting(47.28, 47.804, 1.19, 0.348),
    casting(47.804, 48.322, 0.251, 0.251),
  ];
}

// A peal is a one-shot lure. New spawns, bosses, and attackers already
// committed to a swing keep their orders. Approaching or striking a giant
// restores its normal choice of target, including convoy and battery AI.
export class Curfew {
  origin = new Vector3(0, CALL.height, 0);
  listeners = new Map();
  elapsed = Infinity;
  constructor(world) {
    this.world = world;
    this.bronze = buildBelfry(world.col);
    this.epoch = world.time;
  }
  get remaining() {
    return Math.max(0, CALL.cooldown - this.elapsed);
  }
  reset() {
    this.epoch = this.world.time;
    this.world.belfry.reset();
    this.release();
    this.sound?.stop();
    this.sound = null;
    this.elapsed = Infinity;
  }
  release(t) {
    if (t) {
      if (this.listeners.delete(t)) t.chase.due = 0;
    } else {
      for (const actor of this.listeners.keys()) actor.chase.due = 0;
      this.listeners.clear();
    }
  }
  get enabled() {
    const g = this.world.gameRef;
    return (
      g?.started &&
      !g.player.dead &&
      !g.story.active &&
      !g.story.school &&
      (g.mode === 'campaign' || g.mode === 'endless')
    );
  }
  get hint() {
    if (!this.enabled) return '';
    const lang = this.world.gameRef.prefs.language === 'id';
    return !this.remaining
      ? lang
        ? 'PANCING RAKSASA'
        : 'RING TO LURE'
      : (lang ? 'LONCENG' : 'BELL') + ' · ' + Math.ceil(this.remaining) + ' s';
  }
  strike(point) {
    if (!this.enabled || this.remaining) return false;
    const g = this.world.gameRef;
    this.elapsed = 0;
    for (const t of g.titans) {
      if (
        !t.alive ||
        t.passive ||
        t.isBoss ||
        t.huntId !== undefined ||
        t.exercise ||
        t.runner ||
        t.flight ||
        t.bell
      )
        continue;
      if (t.state !== 'chase' && t.state !== 'wander') continue;
      const pos = t.root.position;
      if (
        pos.x * pos.x + pos.z * pos.z > CALL.range * CALL.range ||
        pos.distanceToSquared(g.player.pos) < 13 * 13
      )
        continue;
      const a = Math.atan2(pos.x, pos.z);
      this.listeners.set(t, new Vector3(12 * Math.sin(a), 0, 12 * Math.cos(a)));
      t.chase.due = 0;
    }
    if (this.listeners.size) g.squad?.report?.('pealLine');
    this.sound = g.audio.samples?.play('bell', point, 2.25, 0.94);
    g.vfx.sparks(point, 18, light);
    g.vfx.impactRing(this.origin, up, 14, light, 0.71);
    const count = this.listeners.size;
    g.hud.toast(
      g.prefs.language === 'id'
        ? count
          ? count + ' RAKSASA TERPANCING'
          : 'LONCENG BERBUNYI'
        : count
          ? count + (count === 1 ? ' GIANT LURED' : ' GIANTS LURED')
          : 'BELL RUNG',
      1.42,
    );
    return true;
  }
  update(dt) {
    if (this.elapsed >= CALL.cooldown) return;
    if (this.elapsed < CALL.duration) {
      // The striker moves within the stationary casting. A hook remains
      // fixed to its actual contact point throughout the ringing.
      const k = this.elapsed;
      this.world.belfry.clapper.rotation.x = 0.39 * Math.sin(k * 6.82) * Math.exp(-1.37 * k);
      const p = this.world.gameRef.player.pos;
      for (const t of this.listeners.keys()) {
        if (
          !t.alive ||
          t.remove ||
          t.root.position.distanceToSquared(p) < 13 * 13 ||
          (t.state !== 'chase' && t.state !== 'wander')
        )
          this.release(t);
      }
      if (k + dt >= CALL.duration) {
        this.release();
        this.world.belfry.clapper.rotation.x = 0;
      }
    }
    this.elapsed += dt;
  }
  view(eye) {
    const w = this.world;
    w.towerClock.mesh.visible = eye.distanceToSquared(this.origin) < 414 * 414;
    w.belfry.yoke.visible = eye.distanceToSquared(this.origin) < 277 * 277;
    if (w.towerClock.mesh.visible) w.towerClock.set(w.time - this.epoch);
  }
  draw(ctx, toRadar) {
    if (this.elapsed >= CALL.duration) return;
    const [x, y, clipped] = toRadar(0, 0);
    ctx.save();
    ctx.strokeStyle = '#ffdc84';
    ctx.lineWidth = 1.3;
    if (!clipped) {
      ctx.beginPath();
      ctx.arc(x, y, 8, -Math.PI * 0.5, (1 - this.elapsed / CALL.duration) * 2 * Math.PI - Math.PI * 0.5);
      ctx.stroke();
    }
    for (const t of this.listeners.keys()) {
      const p = t.root.position;
      const [sx, sy, off] = toRadar(p.x, p.z);
      if (off) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }
}
