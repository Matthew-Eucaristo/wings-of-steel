import { Vector3, MathUtils } from 'three';
import { clearLine } from '../physics/orbit.ts';
import { SPIRE } from '../field.js';
const v = () => new Vector3();
const high = v(),
  potential = v(),
  to = v(),
  up = new Vector3(0, 1, 0),
  jet = v();
const { clamp } = MathUtils;

// A lift charge uses a separate boiler from the grapples. A clean shaft
// only adds vertical speed. Beneath a moving arm or an eave, vent sideways
// until the pilot sees sky. All motion still goes through player.collide.
export class Updraft {
  constructor(ride) {
    this.ride = ride;
    this.exit = v();
    this.reset();
  }
  reset() {
    this.remaining = this.cooldown = this.nextPuff = this.getClear = 0;
  }
  route(p) {
    const col = this.ride.game.world.col;
    const clear = (a) => clearLine(col, a, high.copy(a).setY(Math.max(97, a.y + 12)));
    this.exit.copy(p);
    if (clear(p)) return true;
    // Prefer escape routes leading over the plaza.
    const heading = Math.atan2(SPIRE.x - p.x, SPIRE.z - p.z);
    for (const r of [3.4, 7.8, 13, 19.5, 27.4]) {
      for (let j = 0; j < 16; j++) {
        const angle = heading + ((j % 2 ? 1 : -1) * Math.ceil(j / 2) * Math.PI) / 8;
        potential.set(p.x + Math.sin(angle) * r, p.y + 0.1, p.z + Math.cos(angle) * r);
        if (!clearLine(col, p, potential) || !clear(potential)) continue;
        this.exit.copy(potential);
        this.getClear = 1.16;
        return true;
      }
    }
    return false;
  }
  launch() {
    const g = this.ride.game,
      p = g.player;
    if (p.dead || g.won || !g.story.allowWaves() || !this.ride.target || this.remaining > 0) return;
    if (this.cooldown > 0) {
      g.hud.toast((this.ride.id ? 'UAP · ' : 'LIFT · ') + this.cooldown.toFixed(1) + ' s', 0.5);
      return;
    }
    if (p.pos.y > 88) {
      g.hud.toast(this.ride.id ? 'SUDAH DI ATAS MENARA' : 'ABOVE THE SPIRES', 0.62);
      return;
    }
    if (!this.route(p.pos)) {
      g.hud.toast(this.ride.id ? 'CARI LANGIT TERBUKA' : 'MOVE TO OPEN SKY', 0.87);
      return;
    }
    this.remaining = 0.78;
    this.cooldown = 4.25;
    this.nextPuff = 0;
    p.cancelStrike();
    p.run.end();
    p.run.forget();
    for (const h of p.hooks) p.release(h);
    p.vaultTime = p.wallT = p.coyoteT = 0;
    p.grounded = false;
    p.gas = Math.max(36, p.gas);
    if (!this.getClear) this.kick();
  }
  kick() {
    const g = this.ride.game,
      p = g.player;
    this.getClear = 0;
    // Leave room for the ballistic arc after the nozzle closes.
    this.speed = Math.sqrt(clamp(2 * 20.5 * (89 - p.pos.y), 108, 3820) + 256) - 16;
    p.vel.setY(0).clampLength(0, 13).y = this.speed * 0.94;
    g.audio.samples?.play('founder', p.pos, 1.6, 1.43, 14.97, 1.38);
    g.audio.whoosh(p.pos, 1.72);
    g.vfx.steam(p.pos, 3.1, 1.85);
    g.vfx.impactRing(p.pos, up, 6, 0x89edff, 0.31);
    g.cam.impactFov = Math.max(3, g.cam.impactFov);
    g.cam.shake(0.09);
  }
  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.remaining) return;
    const g = this.ride.game,
      p = g.player;
    if (p.hooked || p.run.target || p.execLungeT > 0 || p.pos.y > 92) {
      this.remaining = this.getClear = 0;
      return;
    }
    if (this.getClear > 0) {
      this.getClear -= dt;
      const d = to.subVectors(this.exit, p.pos).setY(0).length();
      if (d > 0.42 && this.getClear > 0) {
        p.vel.copy(to).multiplyScalar(Math.min(14, 34 / d)).y = clamp(this.exit.y - p.pos.y, -1, 1);
        return;
      }
      if (!clearLine(g.world.col, p.pos, to.copy(p.pos).setY(96))) {
        this.reset();
        return;
      }
      this.kick();
    }
    this.remaining = Math.max(0, this.remaining - dt);
    p.vel.y = Math.max(this.speed, p.vel.y);
    p.grounded = false;
    this.nextPuff -= dt;
    if (this.nextPuff <= 0) {
      this.nextPuff = 0.048;
      const a = this.remaining * 24;
      g.vfx.steam(jet.set(0.69 * Math.sin(a), -1.15, 0.69 * Math.cos(a)).add(p.pos), 0.86, 0.68);
    }
  }
}
