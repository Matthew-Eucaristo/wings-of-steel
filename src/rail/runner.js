import { MathUtils, Vector3 } from 'three';
import { clearLine } from '../physics/orbit.ts';
import { AIRYARD } from '../field.js';
import { VIADUCT as rail, onRail, ROOF } from './service.ts';
import { angleDiff } from '../util.js';

const { clamp, damp, smoothstep } = MathUtils;
const point = new Vector3(),
  knuckle = new Vector3(),
  raised = new Vector3();
const { height, radius, length } = rail;
const overRoof = height + ROOF + 2.15;
const launch = new Vector3(),
  foot = new Vector3(),
  to = new Vector3();

// Runners match one carriage, then drift in and raise the trackside
// arm. The palm must physically reach the car. Interruptions are sampled
// before the strike, including a last-frame shot through the wrist.
export class Runner {
  constructor(ride, spec) {
    this.ride = ride;
    this.spec = spec;
    this.age = 0;
    this.arm = spec.side > 0 ? 1 : 0;
    this.cooldown = spec.wait;
    this.charging = false;
    this.focus = 0;
    this.relax = 0;
    this.velocity = new Vector3();
    this.impact = new Vector3();
    this.hand = new Vector3();
    this.shift = spec.lead;
    this.pace = ride.path.speed;
    this.stagger = 0;
    this.offset = spec.side * (spec.height * 0.59);
    const station = ride.path.distance - spec.car * length + spec.lead;
    onRail(point, station, this.offset, -height);
    const g = ride.game;
    const t = (this.host = new g.TitanClass(g, point, { ...spec, instant: true, passive: true }));
    t.runner = this;
    t.heading = t.root.rotation.y = Math.PI / 2 + station / radius;
    this.name = t.isBoss
      ? ride.id
        ? 'Penjaga Besi'
        : 'Iron Warden'
      : spec.side < 0
        ? ride.id
          ? 'Pengejar'
          : 'Pursuer'
        : ride.id
          ? 'Pendobrak'
          : 'Smasher';
    this.update(0);
    g.titans.push(t);
  }
  get windup() {
    return this.host.isBoss ? 2.12 : 2.56;
  }
  get warning() {
    return this.charging
      ? { kind: 'hammer', windup: this.focus, active: this.focus > 0.86, special: true }
      : null;
  }
  // Crossing from the far side of the line calls for an extra kick.
  // Once on the same side as the target, dive back down to the nape.
  lift(p) {
    const gap = (Math.hypot(p.x - AIRYARD.x, p.z - AIRYARD.z) - radius) * this.spec.side;
    return Math.max(0, overRoof - this.host.nape.c.y - 1.8) * (1 - smoothstep(gap, 5.2, 13.7));
  }
  // A timed cut can launch the next pass over a carriage. A new input
  // and an unobstructed line are still needed to actually fire the hook.
  vault(from, velocity, speed) {
    const next = this.ride.target;
    if (!next || next === this.host || this.spec.side === next.runner.spec.side) return false;
    const t = next.nape.c;
    if (t.distanceToSquared(from) > 95 * 95) return false;
    launch.subVectors(t, from).addScaledVector(next.runner.velocity, 0.67).setY(0);
    launch.setLength(clamp(speed, 28, 43));
    launch.y = clamp((overRoof - from.y) / 0.36 + 6.5, 18, 29);
    foot.copy(from).y -= 0.94;
    for (let i = 1; i <= 5; i++) {
      const dt = i * 0.16;
      to.copy(from).addScaledVector(launch, dt);
      to.y -= 10.25 * dt * dt + 0.94;
      if (!clearLine(this.ride.game.world.col, foot, to)) return false;
      foot.copy(to);
    }
    velocity.copy(launch);
    return true;
  }
  cancel() {
    if (this.charging) {
      this.ride.path.prevent();
      this.host.game.hud.pop(this.host.nape.c, this.ride.id ? 'PUKULAN DIGAGALKAN' : 'BLOW STOPPED', 'kill');
    }
    this.charging = false;
    this.focus = this.relax = 0;
    this.cooldown = Math.max(2.3, this.cooldown);
  }
  breakGuard() {
    this.stagger = 1.34;
    this.cancel();
    this.host.guardT = 0;
  }
  death() {
    this.cancel();
    this.host.ragdoll.hipVel.addScaledVector(this.velocity, 0.61);
  }
  update(dt) {
    const t = this.host,
      g = t.game,
      p = g.player,
      ride = this.ride,
      path = ride.path;
    if (!path.intact || g.won || p.dead) return;
    const { side, car, lead } = this.spec;
    this.age += dt;
    t.legCut = Math.max(0, t.legCut - dt);
    t.guardT = Math.max(0, t.guardT - dt);
    if (t.state === 'kneel' && !t.legCut) t.setState('chase');
    const crippled = t.legCut > 0;
    this.stagger = Math.max(0, this.stagger - dt);
    const disabled = this.stagger > 0 || crippled || t.blind > 0 || t.armCut[this.arm] > 1.2;
    this.relax = Math.max(0, this.relax - dt);
    this.cooldown -= dt;
    if (disabled) this.cancel();
    else if (this.cooldown <= 0 && (this.charging || Math.abs(this.shift) < 8)) {
      if (!this.charging) {
        this.charging = true;
        ride.warn(this);
      }
      this.focus = Math.min(1, this.focus + dt / this.windup);
    }
    const f = this.focus;
    const wind = smoothstep(f, 0, 0.46);
    const slam = smoothstep(f, 0.69, 0.98);
    const settle = smoothstep(this.relax, 0, 0.63);
    const approach = Math.max(wind, settle);
    const position = t.root.position;
    const a = path.distance - car * length;
    // A cut tendon costs actual ground. Catch up at a bounded pace
    // instead of snapping back into sync on the first frame of recovery.
    const goal = lead * (1 - smoothstep(this.age, 0, 4.2)) + Math.sin(this.age * 1.17 + car) * 2.8;
    const match = path.speed + clamp((goal * (1 - approach) - this.shift) * 1.74, -12, 15);
    const desired = crippled ? 0 : this.stagger > 0 ? path.speed * 0.53 : match;
    const acceleration = crippled ? 36 : 19;
    this.pace += clamp(desired - this.pace, -dt * acceleration, dt * acceleration);
    this.shift += dt * (this.pace - path.speed);
    const station = a + this.shift;
    const lane = t.height * 0.59 + Math.sin(this.age * 1.72 + car) * 2.5;
    this.offset = damp(this.offset, side * MathUtils.lerp(lane, t.isBoss ? 13 : 11.6, approach), 3.35, dt);
    onRail(point, station, this.offset, -height);
    if (dt > 0) this.velocity.subVectors(point, position).divideScalar(dt);
    position.copy(point);
    t.speed = Math.min(36, this.velocity.length());
    const heading = station / radius + Math.PI / 2 + side * approach * 0.47;
    t.heading += angleDiff(heading, t.heading) * (1 - Math.exp(-dt * 6.3));
    t.root.rotation.y = t.heading;
    this.impact.copy(ride.track.deck[car]);
    this.impact.x += side * Math.sin(a / radius) * 1.4;
    this.impact.z += side * Math.cos(a / radius) * 1.4;
    if (this.charging || this.relax > 0) {
      onRail(raised, station - 2.7, side * 15, t.height * 1.23 - height);
      raised.lerp(this.impact, Math.max(slam, settle));
      t.aimArm(this.arm, raised, approach, true);
      if (f > 0.68 && f - dt / this.windup <= 0.68) g.audio.whoosh(this.hand, 2);
    }
    t.animate(
      dt,
      0.072 +
        0.085 * Math.min(1, t.speed / 18) -
        wind * 0.19 +
        slam * 0.22 +
        0.19 * smoothstep(this.stagger, 0, 1.34),
      (t.speed * dt) / t.s,
    );
    t.updateHitboxes();
    t.handPos(this.arm, this.hand);
    if (!this.charging) return;
    if (Math.floor(this.age * 17) !== Math.floor((this.age - dt) * 17)) g.vfx.sparks(this.hand, 3);
    if (f < 1) return;
    const gap = knuckle.copy(this.hand).distanceTo(this.impact);
    if (gap < 1.37 * t.s) {
      ride.damage(t.isBoss ? 33 : 22, this.impact);
      if (!p.dead && p.invuln <= 0 && p.pos.distanceToSquared(this.hand) < (t.s * 1.75) ** 2) {
        p.knockback(point.subVectors(p.pos, position).setY(0.62).normalize(), 19, 15);
      }
    } else {
      g.hud.pop(this.hand, ride.id ? 'MELESET' : 'MISS', 'small');
    }
    this.charging = false;
    this.focus = 0;
    this.relax = 0.68;
    this.cooldown = t.isBoss ? 4.1 : 5.65;
  }
}
