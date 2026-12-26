import { Vector3, MathUtils } from 'three';
import { angleDiff } from '../util.js';
import { flyLane } from './route.ts';
import { Wings } from './wings.js';

const { clamp, damp } = MathUtils;
const target = new Vector3(),
  hand = new Vector3(),
  back = new Vector3();

export class Kite {
  constructor(raid, spec, g) {
    this.raid = raid;
    this.spec = spec;
    this.age = 0;
    this.rate = spec.type === 'sprinter' ? 0.48 : spec.type === 'armored' ? 0.32 : 0.36;
    this.time = spec.side < 0 ? 0.6 : 1.04;
    this.velocity = new Vector3();
    this.loss = 0;
    this.cooldown = spec.wait;
    this.focus = 0;
    this.salvo = 0;
    this.stall = 0;
    this.wingBeat = 0;
    this.charging = false;
    flyLane(target, this.velocity, raid.path, spec.side, spec.height, this.time, this.rate, 0);
    const t = (this.host = new g.TitanClass(g, target, { ...spec, instant: true, passive: true }));
    this.wings = new Wings(t, g.world.airyard, spec.side);
    t.flight = this;
    t.heading = t.root.rotation.y = Math.atan2(this.velocity.x, this.velocity.z);
    this.name = t.isBoss ? 'Iron Kestrel' : spec.type === 'sprinter' ? 'Swift' : 'Kite';
    this.timeOfShot = 0;
    this.shotAt = new Vector3();
    this.muzzle = new Vector3();
    this.update(0);
    g.titans.push(t);
  }
  get windup() {
    return this.host.isBoss ? 1.75 : 2.32;
  }
  get warning() {
    return this.charging ? { kind: 'broadside', active: this.focus > 0.81, windup: this.focus } : null;
  }
  breakWing(side, point) {
    const i = side === 1 ? 1 : 0;
    if (!this.wings.disable(i)) return { result: 'deflect' };
    const t = this.host,
      g = t.game;
    this.stall = Math.max(this.stall, 4.6);
    this.abort();
    t.guardT = 0;
    for (const hook of g.player.hooks) if (hook.owner === t && hook.wing === i) g.player.release(hook);
    g.vfx.sparks(point, 32);
    g.audio.steelClash(point);
    g.audio.samples?.play('propeller', point, 0.8, 0.73, 12.25, 1.34);
    return { result: 'wing' };
  }
  abort() {
    if (this.charging) {
      this.raid.path.saved++;
      this.raid.path.repair(4);
      this.host.game.hud.pop(this.host.nape.c, this.raid.id ? 'TEMBAKAN BATAL' : 'SHOT DENIED', 'kill');
    }
    this.focus = 0;
    this.charging = false;
    this.cooldown = Math.max(this.cooldown, 3.1);
  }
  death() {
    this.abort();
    const t = this.host;
    t.ragdoll.hipVel.addScaledVector(this.velocity, 0.57);
    t.ragdoll.hipVel.y = Math.min(-1, this.velocity.y);
  }
  shoot(t, dt) {
    const g = t.game,
      ship = this.raid.ship;
    if (this.stall > 0 || t.blind > 0 || t.armCut[1] > 1.2 || t.legCut > 0) {
      this.abort();
      return;
    }
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    if (!this.charging) {
      this.charging = true;
      this.timeOfShot = 0;
      this.raid.warn(t);
    }
    this.timeOfShot += dt;
    this.focus = clamp(this.timeOfShot / this.windup, 0, 1);
    t.handPos(1, hand);
    this.shotAt.copy(ship.deck);
    const duration = clamp(Math.hypot(this.shotAt.x - hand.x, this.shotAt.z - hand.z) / 46, 0.7, 2.6);
    this.shotAt.z += this.raid.path.speed * duration;
    this.shotAt.y -= 4.9;
    this.muzzle.copy(hand);
    if (this.focus >= 1) {
      g.spawnBoulder(hand, this.shotAt, t.isBoss ? 1.48 : 1.06, t);
      g.audio.samples?.play('propeller', hand, 0.65, 0.73, 10.09, 1.29);
      g.vfx.sparks(hand, 12);
      g.cam.shake(0.11);
      this.cooldown = t.isBoss ? 3.64 : 5.65;
      this.salvo++;
      this.charging = false;
      this.focus = 0;
    }
  }
  update(dt) {
    const t = this.host,
      g = t.game,
      s = this.spec,
      path = this.raid.path;
    if (!path.intact || g.player.dead || g.won) return;
    this.age += dt;
    t.guardT = Math.max(0, t.guardT - dt);
    t.legCut = Math.max(0, t.legCut - dt);
    if (t.legCut <= 0 && t.state === 'kneel') t.setState('chase');
    this.stall = Math.max(0, this.stall - dt);
    const stunned = this.stall > 0 || t.legCut > 0;
    const amount = stunned ? 0.19 : this.charging ? 0.48 : 1;
    this.time += dt * amount;
    const lastY = this.loss;
    this.loss = damp(
      this.loss,
      this.stall > 0 ? 11.5 : t.legCut > 0 ? 3.4 : 0,
      this.stall > 0 ? 1.65 : 0.87,
      dt,
    );
    flyLane(t.root.position, this.velocity, path, s.side, t.height, this.time, this.rate, this.loss);
    this.velocity.x *= amount;
    this.velocity.z = path.speed + (this.velocity.z - path.speed) * amount;
    this.velocity.y = this.velocity.y * amount - (dt ? (this.loss - lastY) / dt : 0);
    t.speed = Math.hypot(this.velocity.x, this.velocity.z);
    const aim = this.charging ? back.subVectors(this.raid.ship.deck, t.root.position) : this.velocity;
    const turn = angleDiff(Math.atan2(aim.x, aim.z), t.heading);
    t.heading += clamp(turn, -1.14 * dt, 1.14 * dt) * (stunned ? 0.21 : 1);
    t.root.rotation.y = t.heading;
    const bank = clamp(-turn * 0.33, -0.28, 0.28);
    const ph = this.age * 3.65;
    const fire = this.focus;
    const tilt = stunned ? 0.18 : 0.34 + Math.sin(ph) * 0.06;
    if (this.charging) t.aimArm(1, this.shotAt, fire, true);
    t.animate(dt, tilt);
    t.hips.rotation.z = bank * 0.44;
    t.head.rotation.x -= 0.24;
    for (let i = 0; i < 2; i++) {
      t.thighs[i].rotation.x = 0.42 + Math.sin(ph * 0.5 + i * 2) * 0.17;
      t.knees[i].rotation.x = 0.48 + 0.26 * Math.cos(ph * 0.5 + i * 2);
      t.ankles[i].rotation.x = 0.44;
      if (i === 1 && fire > 0) continue;
      if (t.blind > 0 && i === 0) continue;
      t.shoulders[i].rotation.x = 0.39 + Math.sin(ph) * 0.08;
      t.shoulders[i].rotation.z = (i ? 1 : -1) * (0.43 + 0.11 * Math.cos(ph));
      t.elbows[i].rotation.x = -0.62;
    }
    this.wings.pose(t, dt, this.age, bank, this.focus);
    t.updateHitboxes();
    if (this.wingBeat <= this.age) {
      this.wingBeat = this.age + (Math.PI * 2) / 3.65;
      g.audio.samples?.play('propeller', t.nape.c, t.isBoss ? 0.76 : 0.49, t.isBoss ? 0.8 : 1, 10.06, 1.18);
    }
    this.shoot(t, dt);
    if (this.charging) {
      if (Math.floor(this.timeOfShot * 22) !== Math.floor((this.timeOfShot - dt) * 22))
        g.vfx.sparks(this.muzzle, 2);
      if (
        this.focus > 0.87 &&
        !g.prefs.comfort &&
        Math.floor(this.timeOfShot * 7) !== Math.floor((this.timeOfShot - dt) * 7)
      )
        g.vfx.flash(this.muzzle, 1.18, 0xff7722);
    }
  }
  dispose() {
    this.wings.dispose();
  }
}
