import { Color, Vector3 } from 'three';
import { firstContact } from '../city/southGate.js';
import { Flock } from '../city/flock.js';
import { animateEngineer, convoyPhase } from '../entities/crew.js';
import { setGape } from '../entities/visage.js';
import { mulberry32 } from '../random.js';
import { Titan } from '../titan.js';
import { clamp, lerp } from '../util.js';

// All shot and sound times are on the subtitle clock. The animation runs
// through a frame-rate independent contact test before triggering the break.
export const CUTS = [3.7, 8.2, 11.4];
export const END_T = 14.4;
const handArc = 4.6;
const down = new Vector3(0.1, -0.34, -1).normalize(),
  a = new Vector3(),
  b = new Vector3();
const sand = new Color(0xffe2ad);
const cues = [
  // time, bank offset, length, level
  [0.28, 0, 3.17, 0.94], // Wings
  [3.82, 5.31, 4.92, 1.16], // Stone
  [4.085, 3.23, 2.02, 1], // Air
  [4.309, 10.29, 2.98, 0.69], // Timber
  [8.1, 13.33, 3.5, 0.68], // Cart
  [11.97, 16.89, 0.72, 0.91], // Blade lock
];
const strikeTeam = [
  // type, cached model, height, x, delay, stride, lateral drift
  ['sprinter', 12751, 11.8, 5.21, 0.07, 15.8, -0.034],
  ['tank', 12752, 19, -3.2, 0.12, 8.3, -0.05],
  ['normal', 12749, 14.5, -11, 0.4, 9.7, -0.28],
];
function smooth(t, start, end) {
  const u = clamp((t - start) / (end - start), 0, 1);
  return u * u * (3 - 2 * u);
}
function giant(g, x, z, height, seed, type = 'normal', tone) {
  const c = new Titan(g, new Vector3(x, 0, z), { type, height, passive: true, seed, tone, instant: true });
  c.heading = c.wanderH = c.root.rotation.y = Math.PI;
  c.setState('wander');
  c.body.position.y = 0;
  return c;
}
function convoy(crew, t, dt) {
  const elapsed = clamp(t - 8, 0, 3.4);
  const k = elapsed / 3.4;
  const moved = 3.8 * elapsed - 0.92 * k ** 5;
  crew.wagon.position.copy(crew.convoyPos);
  crew.wagon.position.z += moved - 12;
  for (const wheel of crew.wheels) wheel.rotation.x = (moved - 12) / 0.68;
  for (const fig of crew.squad) {
    animateEngineer(fig, dt, t, convoyPhase(moved), false, false);
    if (fig.index === 1) fig.head.rotation.y -= 0.64 * Math.sin(k * Math.PI);
  }
}

export class Breach {
  constructor(game) {
    this.g = game;
    this.gate = game.world.breachPlug;
    this.gate.reset(true);
    this.t = 0;
    this.contactTime = 0;
    this.nextCue = 0;
    this.focus = 0;
    this.fxRandom = mulberry32(1369);
    this.previous = new Vector3();
    this.contact = new Vector3();
    this.fist = new Vector3();
    this.dustBudget = 0;
    this.puff = (p, speed, rock) => {
      if (this.dustBudget < 1 || rock.i % 2) return;
      this.dustBudget -= 1;
      game.vfx.dust(p, clamp(speed * 0.22, 3.7, 9), 5);
    };
    // Prepare the rigs during deployment. ShaderPrimer includes these hidden
    // actors without rendering them or adding them to the wave director.
    this.colossus = giant(game, 0, this.gate.front + 24, 90, 88109, 'normal', '#7d4438');
    this.colossus.root.visible = false;
    this.attackers = strikeTeam.map(([type, seed, h, x]) => {
      const c = giant(game, x, this.gate.front + 9, h, seed, type);
      c.root.visible = false;
      return c;
    });
    this.sources = [];
    game.audio.samples?.southGate();
    const w = game.world;
    if (!w.flock) {
      w.flock = new Flock();
      game.scene.add(w.flock);
    }
    w.belfry.ring(0);
    w.flock.pose(0);
    game.engineers.convoyRing.visible = false;
    game.squad.reset(false);
    this.calm = game.prefs.comfort || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  }
  prewarm(visit) {
    this.colossus?.root.traverse(visit);
    for (const actor of this.attackers) actor.root.traverse(visit);
    for (const member of this.g.squad.members) member.model.root.traverse(visit);
  }
  play(id, volume, rate = 1, start = 0, length = null) {
    const s = this.g.audio.samples?.play(id, null, volume, rate, start, length);
    if (s) this.sources.push(s);
  }
  update(t, dt) {
    const g = this.g,
      world = g.world;
    const prev = this.t;
    this.t = t;
    while (this.nextCue < cues.length && t >= cues[this.nextCue][0]) {
      const [ts, offset, len, gain] = cues[this.nextCue++];
      const late = t - ts;
      if (late < len) this.play('south', gain, 1, offset + late, len - late);
    }
    if (t < CUTS[0]) {
      world.belfry.ring(t);
      world.flock.pose(t);
    } else if (t < CUTS[1]) {
      if (!this.colossus.root.visible) {
        world.flock.visible = false;
        world.belfry.reset();
        this.colossus.root.visible = true;
      }
      this.punch(dt);
      this.collapse(dt);
    } else if (t < CUTS[2]) {
      if (this.colossus) this.leaveGate();
      convoy(g.engineers, t, dt);
      if (Math.floor(t * 5) > Math.floor(prev * 5))
        g.vfx.steam(a.copy(g.engineers.wagon.position).add(b.set(0, 3.75, -2.3)), 0.49, 1.51);
    } else {
      if (prev < CUTS[2]) this.park();
      this.salute(t);
      this.launch(t, dt, prev);
    }
  }
  punch(dt) {
    const g = this.g,
      c = this.colossus,
      t = this.t;
    const wind = smooth(t, CUTS[0], 4.26);
    const hit = smooth(t, handArc - 0.37, handArc + 0.04);
    const recoil = smooth(t, handArc + 0.18, handArc + 1.86);
    const reach = hit * (1 - recoil);
    c.root.position.z = this.gate.front + 24 - reach * 5 + smooth(t, 5.66, 8.2) * 11;
    c.guardT = t < 5.23 ? 1 : 0;
    c.aimArm(1, a.set(lerp(-22, -4, hit), 77 + wind * 14 - hit * 47, 399 - hit * 32), 1 - 0.87 * recoil, true);
    c.aimArm(0, a.set(24, 56, 380), 0.63 - recoil * 0.54, true);
    c.animate(dt, -0.12 * wind + 0.51 * hit - 0.32 * recoil);
    c.head.rotation.x += 0.17 - 0.33 * reach;
    c.head.rotation.y = -0.1 + 0.23 * reach;
    setGape(c, Math.sin(recoil * Math.PI));
    c.updateHitboxes();
    c.handPos(1, this.fist);
    if (
      !this.gate.active &&
      this.tracking &&
      firstContact(this.previous, this.fist, c.s * 0.4, this.gate.bounds, this.contact)
    ) {
      b.subVectors(this.fist, this.previous).divideScalar(Math.max(0.001, dt));
      this.hit(this.contact, b);
    }
    this.tracking = true;
    this.previous.copy(this.fist);
    if (this.gate.active && this.fxRandom() < dt * 9) {
      c.head.getWorldPosition(a);
      const r = this.fxRandom;
      g.vfx.steam(a.add(b.set((r() - 0.5) * 12, (r() - 0.25) * 7, 5 * r())), 6, 1.86);
    }
  }
  hit(p, velocity) {
    if (!this.gate.breakAt(p, velocity)) return;
    this.contactTime = this.t;
    const g = this.g,
      v = g.vfx;
    v.sparks(p, 30);
    v.dust(p, 10, 19);
    v.impactRing(p, down, 22, sand, 0.42);
    g.flash = this.calm ? 0 : 0.28;
    g.cam.shake(0.94);
    g.audio.hitImpact(true);
    this.nextCourse = 0;
  }
  collapse(dt) {
    const gate = this.gate;
    if (!gate.active) return;
    const age = this.t - this.contactTime,
      g = this.g,
      v = g.vfx;
    this.dustBudget = Math.min(4, this.dustBudget + 16 * dt);
    gate.advance(dt, g.world.col, this.puff);
    while (this.nextCourse < 11 && age > 0.076 * this.nextCourse + 0.16) {
      const n = this.nextCourse++,
        r = this.fxRandom;
      const p = a.set((r() - 0.5) * 32, 55 - 5 * n, 376);
      v.dust(p, 11, n % 2 ? 12 : 9);
      if (n % 2 === 0) v.steam(p, 6.4, 1.92);
      if (n % 3 === 1) v.sparks(p, 12);
    }
    // Keep these three rigs outside the combat list. The real wave director
    // never sees a target during the sequence or at a tutorial hand-off.
    for (let i = 0; i < strikeTeam.length; i++) {
      const [type, , , x, delay, speed, drift] = strikeTeam[i];
      const elapsed = age - 0.95 - delay;
      if (elapsed <= 0) continue;
      const actor = this.attackers[i];
      if (!actor.root.visible) {
        actor.root.visible = true;
        actor.heading = actor.root.rotation.y = Math.PI - drift;
        actor.walkPhase = i * 1.65;
        if (i === 0) g.audio.roar(a.set(0, 12, 366), 16, 0.85, 0.45);
      }
      const advance = speed * elapsed;
      const p = actor.root.position;
      p.z = gate.front + 9 - advance;
      p.x = x + advance * drift;
      if (type === 'sprinter') {
        // Plant, spring over the debris, then absorb the landing with the knees.
        const jump = clamp((elapsed - 0.88) / 1.43, 0, 1);
        const airborne = jump > 0 && jump < 1;
        if (!airborne && actor.leapAir) {
          v.dust(p, 5.6, 13);
          g.audio.step(p, actor.height);
          g.cam.shake(0.22);
        }
        actor.leapAir = airborne;
        actor.state = airborne ? 'leap' : 'wander';
        p.y = jump * (1 - jump) * 25;
        const tuck = Math.max(0, 1 - Math.abs(elapsed - 2.31) * 4.1);
        actor.body.position.y = -tuck * 0.82;
        actor.animate(dt, 0.43 + tuck * 0.32, (dt * speed) / actor.s);
        if (airborne) {
          actor.shoulders[1].rotation.x = -1.93 + 0.63 * jump;
          actor.shoulders[0].rotation.x = 0.89 - 1.21 * jump;
        }
        setGape(actor, smooth(elapsed, 0.84, 1.3) * (1 - smooth(elapsed, 2.15, 2.62)));
      } else actor.animate(dt, 0.15, (dt * speed) / actor.s);
      actor.updateHitboxes();
    }
  }
  leaveGate() {
    this.gate.reset();
    this.colossus?.dispose();
    this.colossus = null;
    for (const c of this.attackers) c.dispose();
    this.attackers.length = 0;
  }
  park() {
    const e = this.g.engineers;
    e.wagon.position.copy(e.convoyPos);
    for (const w of e.wheels) w.rotation.x = 0;
    for (const fig of e.squad) {
      fig.ride = fig.work = fig.crouch = fig.run = 0;
      animateEngineer(fig, 0, 0, 0, false, false);
    }
  }
  salute(t) {
    const m = this.g.player.model;
    const load = smooth(t, 11.4, 12.03),
      release = smooth(t, 12.21, 12.74);
    const pose = load * (1 - release);
    m.head.rotation.y = 0.26 - 0.43 * load + 0.17 * release;
    m.head.rotation.x = 0.155 - 0.248 * smooth(t, 11.65, 12.24) + 0.035 * release;
    m.head.rotation.z = -0.074 * pose;
    m.spine.rotation.y = 0.16 * pose;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      m.sh[i].rotation.x = -0.14 - (i ? 1.15 : 0.9) * pose;
      m.sh[i].rotation.z = side * (0.44 - 0.15 * pose);
      m.el[i].rotation.x = -0.23 - 0.55 * pose;
      m.hand[i].rotation.x = 0.85 + 0.82 * pose;
      m.hand[i].rotation.z = side * 0.58 * pose;
    }
    m.root.updateMatrixWorld(true);
  }
  launch(t, dt, prev) {
    const g = this.g;
    if (t >= 12.42 && prev < 12.42) this.play('blade', 0.39, 1.21);
    for (const m of g.squad.members) {
      const off = 12.51 + m.idx * 0.122,
        time = t - off;
      if (time < 0) continue;
      const side = m.idx === 0 ? -1 : 1;
      const x = m.idx === 2 ? 1.05 : side * 3.2;
      if (prev < off) {
        m.model.setVisible(true);
        this.play('hook', 0.27, 1.03 + 0.08 * m.idx);
        this.play('jet', 0.34, 1.03 + 0.07 * m.idx);
      }
      const lift = 1 - Math.exp(-time * 4);
      const dist = time - lift * 0.18;
      const y = m.idx === 2 ? 2.87 : 1.28;
      m.pos
        .copy(g.player.pos)
        .add(a.set(x + side * dist * 4.5, y + lift * 2.9 + dist * 0.32, -3.62 + dist * 18));
      m.vel.set(side * 4.5, 11.6 * (1 - lift) + 0.32, 18);
      m.quat.setFromEuler(m.model.root.rotation.set(0.64 * lift, side * 0.16, -side * 0.44, 'YXZ'));
      m.model.update(dt, m.pos, m.quat, {
        grounded: false,
        speed: m.vel.length(),
        vel: m.vel,
        hooked: true,
        spin: false,
        slashT: -1,
        grabbed: false,
        fp: false,
        spears: 1,
        blade: 100,
      });
      // Fire at a solid eave or tower and carry that actual anchor into play.
      // The rising angle changes rapidly during launch, so a nearer roof can
      // mask the first pick. Release it as soon as the line is obstructed.
      if (!m.flight.live(g.world.col, m)) {
        m.flight.pick(g.world.col, m, a.copy(g.player.pos).add(b.set(25 * side, 15, 61)), null);
      }
      if (!m.hasAnchor) {
        m.cable.hide();
        continue;
      }
      m.flight.drawn = Math.min(1, m.flight.drawn + (dt * 185) / Math.max(4, m.pos.distanceTo(m.anchor)));
      const from = m.model.gearPos(side, b);
      const points = m.cablePts;
      for (let i = 0; i < points.length; i++) {
        const u = i / (points.length - 1);
        points[i].lerpVectors(from, m.anchor, u * m.flight.drawn);
      }
      const u = m.cable.mat.uniforms;
      u.uTravel.value = m.anchor.distanceTo(from);
      u.uTaut.value = m.flight.drawn;
      u.uPhase.value = (time * 1.8) % 1;
      m.cable.set(points, g.cam.camera.position, 0.049, 0.94);
      if (this.fxRandom() < dt * 36) g.vfx.gas(from, a.copy(m.vel).normalize(), 0.75);
    }
  }
  shot(cam) {
    const t = this.t,
      g = this.g,
      p = g.player.pos;
    const k = (start, end) => smooth(t, start, end);
    this.focus = 0;
    let fov;
    if (t < CUTS[0]) {
      const u = k(0.16, 3.94),
        rise = k(1.05, 3.9);
      cam.position.set(1.27 + 38.6 * u, 46.07 + 7.18 * rise, -8.28 - u * 32.7);
      cam.lookAt(0.63 - 15.6 * u, 46.2 - 12.6 * u, 1 + 15.83 * u);
      fov = 46 + 10 * u;
      this.focus = 8 + 58 * u;
    } else if (t < 6.54) {
      const u = k(3.7, 4.45),
        blow = k(4.33, 5.25),
        recoil = k(4.56, 6.68);
      cam.position.set(-24 + 14 * u + 16 * recoil, 37 - 4 * u - 21 * recoil, 316 + 12 * u - 48 * recoil);
      cam.lookAt(-5.8 + 5.7 * blow, 69 + 1.5 * u - 30 * blow, 390);
      if (!this.calm) cam.rotateZ(0.057 - 0.103 * blow + 0.039 * recoil);
      fov = 49 + 6 * u + 9 * blow;
    } else if (t < CUTS[1]) {
      const u = k(6.29, 8.39);
      cam.position.set(-2.9 + 4.1 * u, 6.15 + 1.99 * u, 309 + 7 * u);
      cam.lookAt(-1.58 + 5.2 * u, 12.87 - 2.55 * u, 375 - 19 * u);
      fov = 33 + u;
    } else if (t < CUTS[2]) {
      const w = g.engineers.wagon.position;
      const u = k(7.68, 11.8);
      cam.position.set(4.67 + 1.61 * u, 0.83 + 1.33 * u, w.z + 3.42 + 5.34 * u);
      cam.lookAt(2.33 - 1.95 * u, 1.23 + 0.18 * u, w.z + 1.59 - 1.73 * u);
      fov = 52;
      this.focus = 3.02 + 6.75 * u;
    } else if (t < 12.76) {
      const u = k(11.1, 12.86);
      cam.position.copy(p).add(a.set(0.72 - 0.44 * u, 0.59 + 0.07 * u, 1.14 - 0.24 * u));
      cam.lookAt(a.copy(p).add(b.set(-0.098 - 0.04 * u, 0.63 + 0.042 * u, 0.175)));
      fov = 40 - 7 * u;
      this.focus = cam.position.distanceTo(p) * 0.81;
    } else {
      const u = k(12.7, END_T - 0.04);
      cam.position.copy(p).add(a.set(-0.32 - 0.603 * u, 0.31 + 1.05 * u, -1.09 - 3.019 * u));
      cam.lookAt(a.copy(p).add(b.set(-0.19 + 0.78 * u, 0.67 - 1.218 * u, 0.13 + 9.795 * u)));
      fov = 53 + (g.cam.baseFov - 53) * u;
    }
    g.cam.fovOverride = fov;
  }
  stop(keepFormation = false) {
    const g = this.g;
    this.leaveGate();
    this.bell?.stop();
    this.park();
    if (!keepFormation) g.squad.reset(false);
    g.engineers.convoyRing.visible = true;
    g.world.belfry.reset();
    g.world.flock.visible = false;
    g.cam.trauma = g.flash = 0;
    g.vfx.clear();
    for (const source of this.sources) source.stop();
    this.sources.length = 0;
  }
}
