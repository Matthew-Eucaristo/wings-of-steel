import { Color, Vector3 } from 'three';
import {
  FORGE,
  crystalHull,
  extension,
  surfaceAt,
  impulse,
  eruptionHits,
  growHull,
} from '../combat/crystal.ts';
import { EVADE, readyToEvade, nearestStrike } from '../combat/evade.ts';
import { CrystalPool } from './obelisk.ts';
import { rand } from '../util.js';

type Slot = CrystalPool['slots'][number];
type Crystal = {
  slot: Slot;
  hull: ReturnType<typeof crystalHull> & { crystal?: Crystal };
  pos: Vector3;
  normal: Vector3;
  prev: Vector3;
  caster: any;
  support: any;
  t: number;
  height: number;
  hit: boolean;
  evaded: boolean;
  phase: 'rune' | 'rising' | 'solid';
};
const blue = new Color(1.32, 2.93, 4.43),
  up = new Vector3(0, 1, 0);
const scratch = new Vector3(),
  vel = new Vector3();
const clamp = (v: number) => Math.min(1, Math.max(v, 0));

// Telegraphs are separate from physical solids. Do not put an invisible
// obstacle into the collision grid while the player can still dodge it.
export class ForgeField {
  pool: CrystalPool;
  spikes: Crystal[] = [];
  game: any;
  constructor(game: any) {
    this.game = game;
    this.pool = new CrystalPool(game.scene);
  }
  start(caster: any, target: Vector3) {
    const g = this.game;
    const a = Math.atan2(target.x - caster.root.position.x, target.z - caster.root.position.z);
    for (let i = 0; i < 4; i++) {
      const angle = a + i * 2.094 - 2.094 + rand(-0.225, 0.225);
      const pos = target.clone();
      if (i) {
        const radius = rand(7.8, 11.6);
        pos.x += Math.sin(angle) * radius;
        pos.z += Math.cos(angle) * radius;
      }
      const normal = new Vector3();
      const support = surfaceAt(g.world.col, pos, normal);
      const height = rand(12.6, 16.9);
      const yaw = a + i * 0.94;
      const slot = this.pool.acquire(pos, normal, height, yaw);
      const hull = crystalHull(height, yaw) as Crystal['hull'];
      const spike: Crystal = {
        slot,
        hull,
        pos,
        normal,
        prev: g.player.pos.clone(),
        support,
        caster,
        height,
        t: -FORGE.warn - i * FORGE.delay,
        evaded: false,
        hit: false,
        phase: 'rune',
      };
      hull.crystal = spike;
      this.spikes.push(spike);
    }
  }
  cancel(caster: any) {
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      if (s.caster === caster && s.phase === 'rune') this.remove(i, false);
    }
  }
  remove(i: number, shatter: boolean) {
    const s = this.spikes[i];
    const { mesh } = s.slot;
    const g = this.game,
      p = g.player;
    if (s.phase !== 'rune') {
      for (const h of p.hooks)
        if (h.joint === mesh) {
          if (shatter) g.vfx.sparks(h.tip, 7, blue);
          p.release(h);
        }
      if (p.platform === mesh) {
        p.platform = null;
        p.grounded = false;
      }
      g.world.col.remove(s.hull);
      if (shatter) {
        const at = scratch.copy(s.pos);
        at.y += extension(s.t) * s.height * 0.49;
        g.vfx.fragments.shatter(s.pos, extension(s.t) * s.height);
        g.vfx.sparks(at, 18, blue);
        g.vfx.dust(s.pos, 2.2, 5);
        g.vfx.impactRing(at, up, 3.3, blue, 0.23);
        g.audio.samples?.forgeCue('break', at, 0.42, 1.11 - (0.16 * s.height) / FORGE.height);
      }
    }
    s.hull.crystal = null;
    this.pool.release(s.slot);
    this.spikes.splice(i, 1);
  }
  // The tip is much higher than the root. Test the nearest point on the
  // vertical shaft, so a charge planted on the crown also fractures it.
  blast(point: Vector3, radius = FORGE.burst) {
    let count = 0;
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      if (s.phase === 'rune') continue;
      const dy = Math.max(0, s.pos.y - point.y, point.y - s.pos.y - extension(s.t) * s.height);
      if (Math.hypot(dy, s.pos.x - point.x, s.pos.z - point.z) > radius + FORGE.radius) continue;
      this.remove(i, true);
      count++;
    }
    if (count) this.game.hud.pop(point, 'CRYSTAL SHATTERED', 'small');
    return count;
  }
  fracture(s: Crystal, point: Vector3) {
    const i = this.spikes.indexOf(s);
    if (i < 0 || s.phase === 'rune') return false;
    this.remove(i, true);
    this.game.hud.pop(point, 'CRYSTAL SHATTERED', 'small');
    return true;
  }
  danger() {
    const p = this.game.player;
    if (!this.spikes.length || !readyToEvade(p)) return null;
    let nearest: Crystal = null;
    for (const s of this.spikes) {
      if (s.t >= 0 || s.evaded || s.t < -0.9 || (nearest && nearest.t > s.t)) continue;
      if (Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) > FORGE.foot) continue;
      const dy = p.pos.y - s.pos.y;
      if (dy < -0.5 || dy > s.height + 1) continue;
      if (!eruptionHits(this.game.world.col, s.pos, p.pos, p.pos, s.height, s.height)) continue;
      nearest = s;
    }
    return nearest;
  }
  dodge(right: Vector3, side: number) {
    const s = this.danger();
    if (!s || -s.t > EVADE.timing || !side) return false;
    const p = this.game.player;
    const strike = nearestStrike(this.game.world.col, this.game.titans, p);
    if (strike && strike.seconds < -s.t) return false;
    s.evaded = true;
    const boost = Math.max(0, EVADE.lateral + 4 - p.vel.dot(right) * side);
    p.vel.addScaledVector(right, side * boost);
    p.vel.y = Math.max(p.vel.y, 6.8);
    p.dashCD = EVADE.cooldown;
    p.gas -= EVADE.cost;
    return true;
  }
  update(dt: number) {
    const g = this.game,
      p = g.player;
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i],
        { mesh, mark } = s.slot,
        t0 = s.t;
      s.t += dt;
      if (s.support?.house?.dead || s.t >= FORGE.linger) {
        this.remove(i, true);
        continue;
      }
      const emerging = s.phase === 'rune';
      if (emerging) {
        mark.material.uniforms.uPhase.value = clamp(1 + s.t / FORGE.warn);
        if (s.t < 0) {
          s.prev.copy(p.pos);
          continue;
        }
        s.phase = 'rising';
        mark.visible = false;
        mesh.visible = true;
        if (t0 < 0) s.prev.lerp(p.pos, -t0 / dt);
        g.vfx.dust(s.pos, 3.9, 9);
        g.vfx.impactRing(s.pos, s.normal, 4.65, blue, 0.36);
        g.audio.samples?.forgeCue('rise', s.pos, 0.53, 1.31 - (0.3 * s.height) / FORGE.height);
        g.cam.shake(0.29 * clamp(1 - p.pos.distanceTo(s.pos) / 60));
        // A spike surging from a street can break a facade. On a roof
        // leave the supporting structure intact until the next blast.
        if (!s.support) g.world.destroyNear(s.pos, 3.05, 130);
      }
      if (s.phase === 'rising') {
        const top = extension(s.t) * s.height;
        mesh.scale.y = Math.max(0.001, top) / FORGE.height;
        growHull(s.hull, top);
        s.hull.c.copy(mesh.position);
        mesh.updateMatrixWorld();
        // Suppress the initial collision until after resolving the telegraph.
        // A hook may attach to the emerging segment at its displayed height.
        if (
          !s.hit &&
          !s.evaded &&
          !p.dead &&
          !p.grabbedBy &&
          p.invuln <= 0 &&
          !(p.execLungeT > 0) &&
          !g.cannon.mounted &&
          eruptionHits(g.world.col, s.pos, s.prev, p.pos, extension(t0) * s.height, top, s.hull)
        ) {
          s.hit = true;
          p.knockback(impulse(p.pos, s.pos, vel), FORGE.recoil, 18);
          p.invuln = Math.max(p.invuln, 0.58);
        }
        if (emerging) g.world.col.addMoving(s.hull, mesh);
        if (s.t >= FORGE.rise) s.phase = 'solid';
        s.prev.copy(p.pos);
      }
    }
  }
  clear() {
    for (let i = this.spikes.length - 1; i >= 0; i--) this.remove(i, false);
  }
}
