import * as T from 'three';
import { Ordnance } from './ordnance.js';
import { line, draw } from '../air/escort.js';
import { EVADE, readyToEvade } from '../combat/evade.ts';
import { closestPointOnSegment } from '../util.js';

const { clamp, smoothstep, damp } = T.MathUtils;
const v = (...p) => new T.Vector3(...p);
const normal = v(),
  up = v(0, 1, 0),
  direction = v(),
  emitter = v(),
  spot = v();

function ring(scene) {
  const g = new T.RingGeometry(0.976, 1, 112);
  g.rotateX(-Math.PI / 2);
  const m = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: 0xff4922,
    }),
  );
  m.visible = false;
  scene.add(m);
  return m;
}

export class Battery {
  constructor(ride) {
    this.ride = ride;
    const g = ride.game;
    this.g = g;
    this.rounds = new Ordnance(ride.machine.mats);
    this.origin = v();
    this.impact = v();
    this.start = v();
    this.volley = [line(g, 0xff4024), line(g, 0xff4024)];
    this.warning = ring(g.scene);
    this.wave = ring(g.scene);
    this.sweepLine = line(g, 0xffb944);
    this.next = v();
    this.last = v();
    this.reset();
  }
  reset() {
    this.wave.visible = this.warning.visible = this.sweepLine.mesh.visible = false;
    for (const a of this.volley) a.mesh.visible = false;
    this.swing = this.range = this.heat = 0;
    this.hit = this.evaded = this.passed = false;
    this.mode = null;
    this.fire = null;
  }
  get p() {
    return this.g.player;
  }
  get e() {
    return this.ride.machine;
  }
  get near() {
    const a = this.p.pos,
      b = this.e.root.position;
    return a.y > 7 && a.y < 69 && Math.abs(a.x - b.x) < 49 && b.z > a.z - 11 && b.z - a.z < 55;
  }
  get warningTime() {
    const path = this.ride.path;
    if (!readyToEvade(this.p) || this.evaded) return Infinity;
    if (path.attack === 'fist' && this.near) return path.windup - path.clock;
    if (!this.wave.visible || this.passed || this.p.pos.y > 9) return Infinity;
    const d = Math.hypot(this.p.pos.x - this.origin.x, this.p.pos.z - this.origin.z);
    return (d - this.range) / 62;
  }
  danger() {
    const t = this.warningTime;
    return t >= -0.025 && t <= EVADE.warn ? { t: -t } : null;
  }
  dodge(right, side) {
    const d = this.danger();
    if (!d || !side || -d.t > EVADE.timing) return false;
    const p = this.p;
    this.evaded = true;
    p.vel.addScaledVector(right, side * Math.max(0, EVADE.lateral - side * p.vel.dot(right)));
    p.vel.y = Math.max(12, p.vel.y);
    p.dashCD = EVADE.cooldown;
    p.gas -= EVADE.cost;
    this.ride.path.evades++;
    this.g.audio.wireChime();
    return true;
  }
  startAttack(attack) {
    const m = this.e,
      g = this.g;
    this.evaded = false;
    m.striking = this.p.pos.x > m.root.position.x ? -1 : 1;
    this.impact.copy(this.p.pos);
    if (attack === 'alarm') {
      this.ride.say('tollJump');
      g.audio.samples?.play('founder', null, 0.87, 1.07, 15.13, 2.43);
    } else if (attack === 'volley') {
      this.ride.say('foundYou');
      g.audio.wireChime();
    } else {
      this.ride.say('clearArm');
      g.audio.wireBend(this.impact, 33);
    }
  }
  advance(dt) {
    const { path, machine: m } = this.ride;
    const fired = path.tick(dt, this.near);
    if (path.attack !== this.mode && path.attack) this.startAttack(path.attack);
    this.mode = path.attack;
    const aimed = path.attack === 'volley';
    const telegraph = path.attack === 'alarm';
    const reach = path.attack === 'fist';
    this.heat = damp(this.heat, path.attack ? 1 : 0, 4, dt);
    m.rage = damp(m.rage, 0.18 * (path.phase - 1) + 0.56 * this.heat, 6, dt);
    m.sound = damp(m.sound, telegraph ? 1.18 : 0, 4, dt);
    if (fired === 'fist') {
      this.swing = 0.61;
      this.hit = false;
      this.last.copy(this.tip);
    }
    const curling = this.swing > 0;
    const k = clamp((0.61 - this.swing) / 0.26, 0, 1);
    m.tension = reach
      ? smoothstep(path.tension, 0, 0.87)
      : curling
        ? 1 - smoothstep(k, 0.04, 1)
        : damp(m.tension, 0, 12, dt);
    m.sweep = curling ? smoothstep(k, 0.03, 0.9) * smoothstep(this.swing, 0.03, 0.38) : 0;
    const p = this.p.pos;
    direction.subVectors(p, m.root.position);
    const yaw = clamp(Math.atan2(-direction.x, Math.max(5, -direction.z)), -0.54, 0.54);
    const pitch = clamp(Math.atan2(69 - p.y, Math.hypot(direction.x, direction.z)), -0.37, 0.46);
    m.aimYaw = damp(m.aimYaw, yaw, aimed ? 4 : 0.92, dt);
    m.aimPitch = damp(m.aimPitch, pitch, aimed ? 3.6 : 0.85, dt);
    if (aimed && path.tension < 0.73) {
      const ahead = direction.copy(this.p.vel).multiplyScalar(0.27).clampLength(0, 8.1);
      this.impact.copy(p).add(ahead);
      this.impact.y = Math.max(1, this.impact.y);
    }
    this.fire = fired;
  }
  get tip() {
    const { fist } = this.ride.hull.hammers[this.e.striking > 0 ? 1 : 0];
    return fist.b;
  }
  nozzle(i) {
    const x = this.p.pos.x - this.e.root.position.x;
    const z = this.p.pos.z - this.e.root.position.z;
    const side = (x > 0 ? -1 : 1) * (i ? -1 : 1);
    // Fire from the near broadside. Launching from the chest centre would
    // bury the projectile in the hull before it ever reached open air.
    return emitter.set(side * 15.2, 20.68, z < 0 ? 9.31 : -10.48).applyMatrix4(this.e.torso.matrixWorld);
  }
  resolve(dt) {
    const { machine: m, path } = this.ride;
    const g = this.g,
      p = this.p,
      mode = path.attack;
    const n = path.phase > 1 ? 2 : 1;
    for (let i = 0; i < 2; i++) {
      const a = this.volley[i];
      a.mesh.visible = false;
      if (i >= n) continue;
      if (mode === 'volley' || this.fire === 'volley') {
        const pos = this.nozzle(i);
        const to = this.next.copy(this.impact);
        if (i) to.addScaledVector(g.cam.rightFlat, (path.step % 2 ? 1 : -1) * 5.1);
        const dist = pos.distanceTo(to);
        const flight = clamp(Math.hypot(to.x - pos.x, to.z - pos.z) / 46, 0.7, 2.6);
        if (!this.fire)
          draw(a, g, pos, to, 0.04 + 0.06 * path.tension, 2.25 * flight * flight, 0.51 + 0.43 * path.tension);
        else if (dist > 4 && this.ride.target) {
          g.vfx.flash(pos, 4.34, 0xff9344);
          g.vfx.sparks(pos, 24);
          g.audio.boulderThrow(pos);
          g.spawnBoulder(pos, to, i ? 1.72 : 1.93, this.ride.target, true);
        }
      }
    }

    const striking = this.fire === 'fist' || this.swing > 0;
    this.sweepLine.mesh.visible = false;
    if (mode === 'fist') draw(this.sweepLine, g, this.tip, p.pos, 0.07 + path.tension * 0.12, -0.37, 0.63);
    if (striking) {
      const pt = this.tip;
      closestPointOnSegment(p.pos, this.last, pt, normal);
      const { arm } = this.ride.hull.hammers[m.striking > 0 ? 1 : 0];
      closestPointOnSegment(p.pos, arm.a, arm.b, spot);
      // Sweep a segment between consecutive fist positions, in addition
      // to the current forearm. A low-render-rate hand must not tunnel.
      if (!this.hit && !this.evaded && (normal.distanceTo(p.pos) < 9.65 || spot.distanceTo(p.pos) < 8.25)) {
        this.hit = true;
        direction.subVectors(p.pos, normal).setY(4).normalize();
        p.knockback(direction, 25, 34);
        g.vfx.impactRing(p.pos, direction, 6.4, 0xffd280, 0.36);
        g.cam.shake(0.25);
      }
      if (this.fire === 'fist') g.audio.whoosh(pt, 1.4);
      if (pt.y < 41) g.world.destroyNear(pt, 6.8, 242, direction.set(0, 0, -1));
      if (this.swing > 0.33) g.vfx.sparks(pt, 3);
      this.last.copy(pt);
      this.swing = Math.max(0, this.swing - dt);
    }
    const w = this.warning;
    w.visible = mode === 'alarm';
    if (w.visible) {
      w.position.copy(m.root.position).y = 0.31;
      w.scale.setScalar(68 - 62 * path.tension);
      w.material.opacity = 0.42 + 0.42 * Math.sin(17 * path.clock) ** 2;
    }
    if (this.fire === 'alarm') {
      path.toll();
      this.wave.visible = true;
      this.range = 2.1;
      this.origin.copy(m.root.position).y = 0.28;
      this.passed = false;
      this.wave.position.copy(this.origin);
      g.audio.samples?.play('founder', null, 1.36, 0.76, 0.187, 7.68);
      g.audio.fall(this.origin, 20);
      g.vfx.impactRing(m.center, up, 39, 0xffdc6c, 0.56);
      g.vfx.steam(this.origin, 11, 3);
      g.cam.shake(0.32);
      if (!path.intact) p.die('carillon');
      else if (path.integrity <= 40) this.ride.say('wholeHill', true);
    }
    this.fire = null;
    if (this.wave.visible) this.shock(dt);
    this.steps(dt);
  }
  shock(dt) {
    const g = this.g,
      p = this.p;
    const d = Math.hypot(p.pos.x - this.origin.x, p.pos.z - this.origin.z);
    const dr = 62 * dt;
    const wave = this.wave;
    this.range += dr;
    wave.position.y = 0.49;
    wave.scale.setScalar(this.range);
    wave.material.opacity = 0.97 * (1 - smoothstep(this.range, 124, 211));
    if (!this.passed && d < this.range + 1.12) {
      this.passed = true;
      if (!this.evaded && p.pos.y < 5.72) {
        direction.subVectors(p.pos, this.origin).setY(11).normalize();
        p.knockback(direction, 22, 26);
        g.vfx.dust(p.pos, 3.52, 17);
        g.cam.shake(0.34);
      }
    }
    if (this.range > 209) wave.visible = false;
  }
  steps(dt) {
    const m = this.e,
      g = this.g;
    for (const leg of m.legs) {
      const planted = leg.stance.step;
      if (leg.step !== null && leg.step !== planted && !m.kneel) {
        const impact = spot.set(0, -2.97, 2.1).applyMatrix4(leg.ankle.matrixWorld);
        g.audio.samples?.play('founder', impact, 1.94, 0.71, leg.side > 0 ? 8.93 : 11.63, 1.62);
        g.audio.fall(impact, 11);
        g.vfx.dust(impact, 6.8, 18);
        g.vfx.impactRing(impact, up, 14, 0xffd495, 0.46);
        const d = impact.distanceTo(this.p.pos);
        g.cam.shake(0.19 * clamp(1 - d / 79, 0, 1));
        if (d < 10.46) this.p.knockback(direction.subVectors(this.p.pos, impact).setY(2).normalize(), 16, 21);
        if (Math.abs(impact.z) > 37) g.world.destroyNear(impact, 15.4, 221, up);
      }
      leg.step = planted;
    }
  }
}
