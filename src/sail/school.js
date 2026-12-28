import { Vector3 } from 'three';
import { Canopy, WindRun, SAIL, wind } from './flight.ts';
import { gasFactor } from '../combat/trauma.ts';
import { createRayHit } from '../collision.js';

const shoulder = new Vector3(),
  axis = new Vector3(),
  wall = new Vector3(),
  guide = new Vector3();
const fixed = { dynamics: false },
  hit = createRayHit();

export class School {
  constructor(signals) {
    this.towers = signals;
    this.canopy = new Canopy();
    this.trial = new WindRun();
    this.cooling = new Float32Array(wind.length);
    this.heard = new Set();
  }
  reset(p) {
    this.canopy.reset();
    this.trial.reset(p.pos);
    this.cooling.fill(0);
    this.spring = this.cooldown = this.gap = this.scrape = this.hint = this.greeting = 0;
    this.shortcut = this.onRail = false;
    this.heard.clear();
    this.railYaw = this.railPitch = this.movement = 0;
    this.held = 0;
    this.opened = false;
  }
  begin(g, mark) {
    this.g = g;
    this.reset(g.player);
    if (mark?.beacons) this.spring = 5.8;
    this.shortcut = !!mark?.shortcut;
    if (mark?.flight) Object.assign(this.trial, mark.flight);
    this.greeting = mark ? 1.6 : 0;
  }
  song(key, force = false) {
    if (this.heard.has(key)) return;
    const voice = this.g.audio.dialogue;
    if (!force && voice.key && voice.time < voice.until) return;
    if (
      voice.key &&
      voice.time < voice.until &&
      ![
        'feather',
        'pushDown',
        'sundial',
        'unfurl',
        'noAir',
        'slipstream',
        'edgeDive',
        'getUp',
        'first',
        'second',
        'last',
      ].includes(voice.key)
    )
      return;
    this.heard.add(key);
    voice.say(key, true);
  }
  cue(offset, duration, gain, rate = 1) {
    return this.g.audio.samples?.play('rigging', null, gain, rate, offset, duration);
  }
  tower() {
    this.spring = 5.8;
    this.gap = 0.32;
  }
  canLaunch(p) {
    if (!this.spring && !this.towers.freeFlight) return false;
    const at = this.towers.points[this.towers.lit - 1];
    return !!at && p.pos.distanceToSquared(at) < 18 ** 2 && p.pos.y > at.y - 6;
  }
  toggle(g) {
    const p = g.player,
      c = this.canopy;
    if (c.open) {
      this.land();
      return true;
    }
    const capstan = this.canLaunch(p);
    if (
      g.won ||
      p.dead ||
      p.grabbedBy ||
      p.execLungeT > 0 ||
      p.run.target ||
      (!capstan && (p.vaultTime > 0 || p.impactT > 0)) ||
      p.gasReload > 0 ||
      this.cooldown > 0
    )
      return false;
    if (!capstan && (p.grounded || p.wallRun || p.climbing || p.pos.y < 4)) return false;
    if (!capstan && p.vel.length() < 16 && p.gas < SAIL.launchCost) return false;
    for (const h of p.hooks) p.release(h);
    this.held = g.input.mouse.r ? 3 : (g.input.action('hookL') ? 1 : 0) | (g.input.action('hookR') ? 2 : 0);
    p.climbing = p.wallRun = false;
    const speed = p.vel.length();
    // A little controllable launch impulse at low speeds. It is charged
    // once, at the same instant as the folded spars lock together.
    if (capstan) {
      this.spring = 0;
      p.vaultTime = p.towerKick = p.impactT = 0;
      p.grounded = false;
      p.platform = null;
    } else if (speed < 16) {
      p.vel.copy(g.cam.forwardFlat).multiplyScalar(24);
      p.vel.y = 6.6;
      p.gas -= SAIL.launchCost;
    }
    // A hand-powered launcher on the west roof lines up with the wind
    // route. Steering and looking away both give control back immediately.
    this.onRail = !!(capstan && this.towers.lit === 1);
    this.movement = 0;
    if (this.onRail) {
      guide.subVectors(this.towers.points[1], p.pos);
      this.railYaw = Math.atan2(guide.x, guide.z);
      this.railPitch = 0.022;
    }
    c.launch(p.vel, this.onRail ? this.railYaw : g.cam.yaw, capstan);
    if (capstan) {
      const height = this.towers.points[this.towers.lit - 1].y;
      c.pitch += Math.max(0, height - p.pos.y) * 0.066;
      c.vector(p.vel);
    }
    this.trial.start(p.pos);
    this.cooldown = SAIL.cooldown;
    this.opened = true;
    p.coyoteT = p.jumpBuffer = p.wallT = p.climbT = p.vaultTime = 0;
    p.slingAnim = p.spin = p.charge = 0;
    p.diving = p.braking = false;
    g.input.pulse('latch');
    this.cue(0.05, 1.35, 0.81);
    if (capstan) {
      g.vfx.impactRing(p.pos, g.cam.forward, 5.1, 0xffdd95, 0.41);
      g.audio.jump();
      if (!g.prefs.comfort) g.cam.impactFov = Math.max(g.cam.impactFov, 5);
    }
    return true;
  }
  land(hit = false) {
    if (!this.canopy.open) return;
    this.canopy.fold();
    this.onRail = false;
    this.cooldown = SAIL.cooldown;
    if (hit) this.trial.charged = 0;
    this.cue(1.56, 0.96, 0.68, hit ? 1.21 : 1);
  }
  // The buttons used to ascend a tower must be released once before
  // a new cable can be fired. Otherwise a held cable cancels takeoff.
  cable(index, held) {
    const bit = 1 << index;
    if (!held) this.held &= ~bit;
    return held && !(this.held & bit);
  }
  before(p) {
    if (!this.canopy.open) return;
    if (p.dead || p.grounded || p.grabbedBy || p.wallRun || p.climbing || p.impactT > 0) this.land(true);
    else if (
      p.run.target ||
      p.execLungeT > 0 ||
      p.hooks.some((h) => h.state === 'fly' || h.state === 'attached') ||
      p.slashT >= 0 ||
      this.g.input.mouse.lPressed ||
      this.g.input.actionPressed('orbit')
    )
      this.land();
  }
  lean(delta) {
    if (!this.onRail) return;
    this.movement += delta;
    if (this.movement > 0.058) this.onRail = false;
  }
  look(cam, dt) {
    if (!this.onRail || dt <= 0) return;
    const yaw = this.railYaw - cam.yaw;
    const diff = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const speed = this.g.prefs.comfort ? 2.6 : 5.84;
    const turn = Math.min(1 - Math.exp(-dt * 11), (speed * dt) / Math.max(Math.abs(diff), 0.001));
    cam.yaw += diff * turn;
    cam.pitch += (this.railPitch - cam.pitch) * turn;
  }
  // The shoulder bar is swept every physics substep. Keeping this separate
  // from the two body capsules avoids snagging the pilot on a glancing hit.
  clearance(p) {
    const c = this.canopy;
    if (!c.open || c.reef < 0.3) return;
    const span = c.reef * SAIL.span,
      cos = Math.cos(c.bank);
    shoulder.copy(p.pos).y += 0.39;
    axis.set(Math.cos(c.yaw) * cos, Math.sin(c.bank), -Math.sin(c.yaw) * cos);
    const col = this.g.world.col;
    for (let i = 0; i < 2; i++) {
      if (i) axis.negate();
      if (!col.raycast(shoulder, axis, span, fixed, hit)) continue;
      if (hit.normal.y > 0.75 && p.vel.y > 3 && c.airtime < 0.2) continue;
      wall.copy(hit.normal);
      // The hinge releases. Only a small amount of energy is lost to
      // the brush, and the centre of mass still meets walls normally.
      p.vel.multiplyScalar(0.91);
      p.vel.addScaledVector(wall, Math.min(5.5, Math.max(0, -0.38 * p.vel.dot(wall) + 1.15)));
      this.g.vfx.sparks(hit.point, 12);
      this.g.cam.shake(0.1);
      this.scrape = 0.83;
      this.land(true);
      break;
    }
  }
  cut(t, result) {
    const g = this.g,
      p = g.player;
    const cracked = result.result === 'armor-break';
    if (cracked) {
      this.trial.cracked++;
      this.song('hitPlate', true);
    }
    p.dashCD = 0;
    p.gas = Math.min(100, p.gas + (cracked ? 25 : 9));
    g.vfx.doubleCrossSlash(t.nape.c, g.cam.camera.quaternion, 4.74);
    g.vfx.impactRing(t.nape.c, p.vel, 9, 0x92ffef, 0.4);
    g.vfx.sparks(t.nape.c, 26);
    this.cue(8.47, 1.88, 0.69, cracked ? 0.93 : 1.14);
    this.hint = 1.32;
  }
  fly(dt, p, cam, gravity, turn, drive) {
    const c = this.canopy,
      g = this.g;
    const boost = g.input.action('boost') && p.gas > 0 && p.gasReload <= 0;
    if (turn || drive < 0 || c.airtime > 1.4) this.onRail = false;
    c.advance(
      p.vel,
      dt,
      gravity,
      this.onRail ? this.railYaw : cam.yaw,
      this.onRail ? this.railPitch : cam.pitch,
      turn,
      drive,
      boost,
    );
    p.diving = c.pitch < -0.33 && !c.stalled;
    p.gasOn = boost;
    p.braking = false;
    p.jumpBuffer = 0;
    p.wallRun = p.climbing = false;
    p.gasSide = turn;
    if (boost) p.gas = Math.max(0, p.gas - SAIL.burn * dt * p.mods.gasSaver * gasFactor(p.injuries));
  }
  update(dt) {
    const g = this.g,
      p = g.player,
      c = this.canopy;
    this.spring = Math.max(0, this.spring - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.gap = Math.max(0, this.gap - dt);
    this.hint = Math.max(0, this.hint - dt);
    this.scrape = Math.max(0, this.scrape - dt);
    if (this.greeting > 0) {
      this.greeting = Math.max(0, this.greeting - dt);
      if (!this.greeting) this.song('getUp');
    }
    if (g.won) {
      this.land(true);
      this.trial.charged = 0;
      return;
    }
    if (p.grounded || p.dead || p.grabbedBy || p.wallRun || p.climbing || p.impactT > 0) this.trial.charged = 0;
    if (!p.dead) {
      if (c.stalled) this.song('noAir', true);
      else if (c.open && c.airtime > 2 && !this.trial.chain) this.song('pushDown');
      else if (!c.open && this.spring && !this.gap && !this.opened) this.song('unfurl');
      else if (this.towers.wave >= 3 && !this.trial.cracked) this.song('edgeDive');
      else if (this.towers.wave === 2 && !this.trial.best) this.song('sundial');
    }
    this.before(p);
    if (!c.open) c.reef = Math.max(0, c.reef - 6 * dt);
    const n = this.trial.advance(p.pos, c, dt, this.cooling);
    if (n >= 0) {
      p.gas = Math.min(100, p.gas + 16);
      p.dashCD = 0;
      const at = wind[n];
      g.input.pulse('latch');
      this.cue(2.82, 2.09, 0.73, 0.82 + this.trial.chain * 0.164);
      g.vfx.impactRing(at, p.vel, 14.2, 0x81feec, 0.77);
      if (!g.prefs.comfort) g.cam.impactFov = Math.max(g.cam.impactFov, 3.33);
      this.song(this.trial.chain === 3 ? 'slipstream' : 'feather', this.trial.chain === 3);
    }
  }
}
