import { holdLine, latch } from './grip.js';
import { LedgerScene } from './film.js';
import { courierUniform } from './uniform.js';
import { RoofLamps } from './lamps.js';
import { RescueCable, ShortSling, LINE, canShoot } from './cable.ts';
import { clearPassage } from '../physics/wingman.ts';
import { buttonName } from '../input/prompts.js';
import { locator } from './locator.js';
import { objective } from '../locale/mission.js';
import * as THREE from 'three';
import { traveler } from '../entities/crossing.js';
import { mulberry32 } from '../util.js';

// These addresses select nearby flat roofs in the district, not house array
// indices. If a building falls before extraction the courier lands in its yard.
export const runners = Object.freeze(['Orrin', 'June', 'Kit']);
const calls = ['idOrrin', 'idJune', 'idKit'];
const safe = ['clearOrrin', 'eastSafe', 'threeSafe'];
const roofs = [
  [-92, -35],
  [94, -30],
  [-43, 88],
];
const up = new THREE.Vector3(0, 1, 0),
  fall = new THREE.Vector3();

export function rescueSites(world) {
  return roofs.map(([x, z]) => {
    let record = Infinity,
      home;
    for (const h of world.houses) {
      if (h.top - h.h > 1 || h.h < 10) continue;
      const d = Math.hypot(h.x - x, h.z - z);
      if (d < record) {
        record = d;
        home = h;
      }
    }
    if (!home) throw new Error('No accessible roof in Halvard');
    return { home, ground: home.top, point: new THREE.Vector3(home.x, home.top + 1.65, home.z), speed: 0 };
  });
}
const ray = new THREE.Vector3(),
  entry = new THREE.Vector3();

export function sweptPickup(start, end, target, radius) {
  // Don't scoop a runner through the supporting wall. Clip the segment
  // to the top of the deck before testing its closest point to the courier.
  const floor = target.y - 1.7;
  if (start.y < floor && end.y < floor) return false;
  let a = start,
    b = end;
  if (start.y < floor || end.y < floor) {
    entry.copy(start).lerp(end, (floor - start.y) / (end.y - start.y));
    if (start.y < floor) a = entry;
    else b = entry;
  }
  const d = ray.subVectors(b, a);
  const dist = d.lengthSq();
  const offset = fall.subVectors(target, a);
  const closest = dist > 0 ? THREE.MathUtils.clamp(d.dot(offset) / dist, 0, 1) : 0;
  return offset.addScaledVector(d, -closest).lengthSq() <= radius * radius;
}

export class RescueRun {
  constructor(world) {
    this.world = world;
    this.cable = new RescueCable();
    this.sling = new ShortSling();
    this.sites = rescueSites(world);
    this.home = new THREE.Vector3(4, 22.2, -54);
    this.last = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.sortie = {};
    this.catches = 0;
    this.farthest = 0;
    this.cable.reset();
    this.sling.reset();
    this.tipGiven = false;
    this.spotted = 0;
    this.dropped = false;
    this.delivered = 0;
    this.wave = 0;
    this.tracking = false;
    this.carrying = false;
    for (const s of this.sites) {
      s.ground = s.home.top;
      s.speed = 0;
      s.point.set(s.home.x, s.ground + 1.65, s.home.z);
    }
  }
  get pending() {
    return this.delivered < Math.min(this.wave, this.sites.length);
  }
  get done() {
    return this.delivered === this.sites.length;
  }
  get goal() {
    return this.carrying ? this.home : this.pending ? this.sites[this.delivered].point : null;
  }
  get name() {
    return this.carrying ? 'HQ rooftop' : runners[this.delivered];
  }
  get objective() {
    const count = this.delivered + '/3 safe  ·  ';
    if (this.done) return count + 'Clear the last rooftops.';
    if (this.wave && !this.pending) return count + 'Keep the square clear.';
    return (
      count +
      (this.carrying
        ? 'Follow the blue lamps to the gold ring at HQ.'
        : 'Fly through the gold ring to pick up ' + this.name + '.')
    );
  }
  advance(pos, dt, dock = false) {
    for (const site of this.sites) {
      if (this.cable.displaced && site === this.sites[this.delivered]) continue;
      if (!site.home.dead || site.ground <= 0) continue;
      site.speed = Math.min(9, site.speed + 17 * dt);
      site.ground = Math.max(0, site.ground - dt * site.speed);
      site.point.y = site.ground + 1.65;
    }
    const target = this.goal;
    if (!target) {
      this.tracking = false;
      return null;
    }
    if (!this.tracking) this.last.copy(pos);
    // Once a tether is travelling the suspended runner has to reach the sling.
    // Otherwise the general seven-metre pickup jumps the last metres of a rescue.
    const reach = this.carrying ? 9 : this.cable.engaged ? LINE.dock : 7;
    const hit =
      dock ||
      (sweptPickup(this.last, pos, target, reach) &&
        (!this.world.col || clearPassage(this.world.col, pos, target)));
    this.tracking = true;
    this.last.copy(pos);
    if (!hit) return null;
    this.carrying = !this.carrying;
    this.cable.reset();
    if (this.carrying) return 'board';
    this.delivered++;
    this.tracking = false;
    return 'home';
  }
}

function passengerPose(actor, i, signal, suspended, t) {
  const { hips, chest, arms, eyes, legs, knees, head, elbows } = actor;
  const swing = Math.sin(t * 5.25 + i * 0.8);
  const wave = Math.sin(t * 3.62 + i * 2.38);
  const high = 0.5 + 0.5 * Math.cos(t * 1.62 + i);
  const beckon = signal ? 1 : 0;
  hips.rotation.y = 0.076 * wave * beckon;
  chest.rotation.y = 0.178 * wave * beckon;
  chest.rotation.z = 0.074 * swing * beckon;
  hips.position.x = 0.031 * wave * beckon;
  const breath = Math.cos(t * 3.23 + i);
  hips.position.y = 0.86 + 0.014 * breath - (suspended ? 0.12 : 0);
  chest.rotation.x = suspended ? 0.27 : 0.04 * breath;
  const blink = 1 - 0.92 * Math.pow(Math.max(0, Math.cos(1.6 * t + actor.phase)), 160);
  for (const eye of eyes) eye.scale.y = blink;
  head.rotation.x = signal ? -0.32 + 0.13 * breath : 0;
  head.rotation.y = 0.22 * Math.sin(t * 1.47 + actor.phase);
  for (let side = 0; side < 2; side++) {
    const sign = side ? 1 : -1;
    legs[side].rotation.x = suspended ? -1.2 + 0.062 * swing * sign : -0.085 + 0.03 * breath;
    knees[side].rotation.x = suspended ? 1.45 : 0.16;
    arms[side].rotation.set(
      suspended ? -1.47 - 0.22 * swing * sign : signal ? -0.19 - 0.15 * wave * sign : -0.02,
      0,
      sign *
        (suspended ? -0.19 : signal ? (side ? 2.04 + 0.39 * swing : 0.57 + high * 1.87 + 0.19 * wave) : 0.24),
    );
    actor.hands[side].quaternion.identity();
    elbows[side].rotation.set(
      suspended ? -0.74 : signal ? -0.46 + 0.17 * wave : -0.15,
      0,
      signal && !suspended ? sign * (0.46 + 0.33 * swing) : 0,
    );
  }
}

const pin = new THREE.Vector3(),
  hook = new THREE.Vector3();
export class RescueTeam extends RescueRun {
  constructor(world, scene) {
    super(world);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.group.name = 'Couriers';
    this.lamps = new RoofLamps(world.col, this.sites, this.group);
    this.signal = locator(6);
    this.group.add(this.signal.marker);
    const rng = mulberry32(739);
    this.crew = [2, 3, 7].map((id, i) => {
      const actor = traveler(id, rng, null, courierUniform);
      actor.root.name = runners[i];
      this.group.add(actor.root);
      return actor;
    });
    this.line = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1, 6),
      new THREE.MeshStandardMaterial({ color: 0x946d36, metalness: 0.74, roughness: 0.42, emissive: 0x422708 }),
    );
    this.clasp = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.069, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.22, 0.32) }),
    );
    this.group.add(this.line, this.clasp);
  }
  movie(end) {
    this.scene ??= new LedgerScene(this.world.gameRef, this);
    return this.scene.begin(end);
  }
  launch(g) {
    this.spotted = 0;
    this.dropped = false;
    if (!this.pending) return;
    g.audio.dialogue.say(calls[this.delivered], true);
    const name = runners[this.delivered],
      key = buttonName(g, 'interact');
    g.hud.radio(
      g.prefs.language === 'id'
        ? 'VEYA · Jemput ' + name + '. Bidik dari udara lalu tekan ' + key + ' atau lintasi lingkaran emas.'
        : 'VEYA · Pick up ' + name + '. Aim and press ' + key + ' from the air or fly through the gold ring.',
    );
  }
  canShoot(g) {
    return (
      this.pending &&
      !this.carrying &&
      !g.cannon.mounted &&
      !this.cable.engaged &&
      this.cable.cooldown <= 0 &&
      canShoot(this.world.col, g.player, g.cam, this.goal)
    );
  }
  cue(g) {
    if (!this.pending || this.carrying || g.player.grabbedBy || g.cannon.mounted) return '';
    const id = g.prefs.language === 'id';
    if (this.cable.engaged) return id ? 'MENARIK' : 'REELING IN';
    if (this.goal.distanceToSquared(g.player.pos) > LINE.reach * LINE.reach || g.squad.casualty()) return '';
    if (this.canShoot(g)) return '[' + buttonName(g, 'interact') + '] ' + (id ? 'TARIK' : 'RESCUE');
    if (!clearPassage(this.world.col, g.player.pos, this.goal))
      return id ? 'NAIK LEBIH TINGGI' : 'CLIMB HIGHER';
    return id ? 'BIDIK KURIR' : 'AIM AT COURIER';
  }
  shoot(g) {
    if (this.cable.engaged) return true;
    if (!this.canShoot(g) || !this.cable.shoot(g.player, this.goal)) return false;
    this.firedAt = this.goal.distanceTo(g.player.pos);
    g.audio.hookFire();
    g.input.pulse('latch');
    return true;
  }
  drawLine(g, actor) {
    const l = this.line,
      c = this.cable;
    const a = pin.copy(g.player.pos).addScaledVector(up, 0.13);
    if (this.carrying || c.state === 'lift') holdLine(actor, a, g.elapsed);
    const b = actor.chest.localToWorld(hook.copy(latch));
    const d = a.distanceTo(b);
    const phase = c.engaged && c.state !== 'lift' ? Math.min(d, c.paid) : d;
    // Hide the carry harness in first person. Keep a travelling shot so
    // a player can see whether the line has reached the target yet.
    if (phase < 0.035 || (this.carrying && g.cam.isFP())) return;
    if (g.cam.isFP()) a.y -= 0.28;
    b.lerp(a, 1 - phase / Math.max(0.001, d));
    this.clasp.position.copy(b);
    l.position.lerpVectors(a, b, 0.5);
    l.scale.set(1, a.distanceTo(b), 1);
    l.quaternion.setFromUnitVectors(up, a.sub(b).normalize());
    this.clasp.visible = l.visible = true;
  }
  position(g, t, dt = 0) {
    this.lamps.light(this, t);
    const { marker, outline, spike } = this.signal;
    marker.visible = !!this.goal && !this.cable.engaged;
    if (marker.visible) marker.position.copy(this.goal);
    outline.scale.setScalar(1 + 0.034 * Math.sin(3 * t));
    spike.position.y = 6.5 + 0.53 * Math.sin(t * 3.9);
    spike.rotation.y = t * 2.6;
    this.line.visible = this.clasp.visible = false;
    for (let i = 0; i < this.crew.length; i++) {
      const actor = this.crew[i],
        site = this.sites[i],
        root = actor.root;
      const current = i === this.delivered;
      const flying = current && this.carrying;
      const lifted = current && !this.carrying && this.cable.displaced;
      const holding = lifted && this.cable.engaged;
      const waiting = i >= this.delivered && !flying;
      root.visible = !flying || !g.cam.isFP();
      if (flying) {
        const r = this.sling;
        root.position.copy(r.body).y -= 0.91;
        root.rotation.set(r.lean, Math.atan2(r.direction.x, r.direction.z), r.bank, 'YXZ');
      } else if (waiting) {
        const d = ray.subVectors(g.player.pos, site.point);
        const yaw = Math.atan2(d.x, d.z);
        const angle = yaw - root.rotation.y;
        const heading = dt
          ? root.rotation.y + Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-8 * dt))
          : yaw;
        if (lifted) root.position.copy(this.cable.body).y -= 0.91;
        else root.position.copy(site.point).y = site.ground;
        root.rotation.set(holding ? -0.16 : 0, heading, holding ? Math.sin(t * 10) * 0.13 : 0, 'YXZ');
      } else {
        root.position.set(9.5, 20.2, -56 + i * 1.4);
        root.rotation.set(0, -1.16 + 0.15 * i, 0);
      }
      passengerPose(actor, i, waiting && !holding, holding || flying, t);
      if (current && (flying || this.cable.engaged)) this.drawLine(g, actor);
    }
  }
  update(g, dt) {
    const p = g.player,
      c = this.cable;
    if (!g.story.allowWaves() || p.dead) return;
    if (this.carrying) this.sling.step(this.world.col, p, dt);
    const roof = this.pending && !this.carrying ? this.sites[this.delivered] : null;
    let result = '';
    if (roof) {
      result = c.tick(this.world.col, p, roof.point, dt, g.cannon.mounted);
      if (result === 'latch') {
        g.audio.hookHit(roof.point, false);
        g.vfx.sparks(roof.point, 6);
        g.input.pulse('latch');
      } else if (result === 'snap') {
        g.audio.hookRetract(1);
        g.audio.dialogue.say('snapPost', true);
      }
      if (!this.dropped && roof.home.dead && !c.displaced) {
        g.audio.dialogue.say('groundPost', true);
        this.dropped = true;
      }
      this.spotted += dt;
      if (!this.tipGiven && this.spotted > 4.25 && this.delivered === 0 && this.canShoot(g)) {
        g.audio.dialogue.say('catchHint', true);
        this.tipGiven = true;
      }
      if (c.displaced || result === 'meet') pin.copy(c.body);
      else pin.copy(roof.point).y -= 0.74;
    }
    const caught = result === 'meet' || c.state === 'lift';
    const event = this.advance(p.pos, dt, result === 'meet');
    if (event === 'board') {
      this.sling.attach(p, pin);
      this.sling.step(this.world.col, p, dt);
      if (caught) {
        this.catches++;
        this.farthest = Math.max(this.farthest, this.firedAt);
        g.input.pulse('latch');
      }
    } else if (event === 'home') this.sling.reset();
    this.position(g, g.elapsed, dt);
    if (event) this.announce(g, event === 'home', caught);
  }
  announce(g, home, caught) {
    const p = g.player;
    p.gas = Math.min(100, p.gas + (home ? 70 : 42));
    if (home) {
      p.hp = Math.min(100, p.hp + 25);
      if (p.combatStyle === 'pistols') p.pistols.reserveMags = Math.min(8, p.pistols.reserveMags + 1);
      else p.blade = Math.min(100, p.blade + 50);
    }
    g.vfx.impactRing(p.pos, up, 6.5, home ? 0x67e5ff : 0xffd87d, 0.5);
    g.audio.samples?.play(home ? 'bell' : 'buckles', null, home ? 0.8 : 0.6);
    g.audio.dialogue.say(
      home ? safe[this.delivered - 1] : caught && this.delivered === 2 ? 'airMail' : 'returnLight',
      true,
    );
    document.getElementById('obj').textContent = objective(g, this);
    const name = runners[this.delivered - (home ? 1 : 0)];
    const id = g.prefs.language === 'id';
    if (home) {
      g.hud.radio(
        id
          ? 'VEYA · ' + name + ' tiba. Halaman ' + this.delivered + '/3 aman. Bekal diisi ulang.'
          : 'VEYA · ' + name + ' made it. Page ' + this.delivered + '/3 safe. Supplies restored.',
      );
    } else {
      const label = caught
        ? (id ? 'TANGKAPAN UDARA' : 'SKY CATCH') + ' · ' + Math.round(this.firedAt) + ' m'
        : name.toUpperCase();
      g.hud.radio(label + (id ? ' · Ikuti lampu biru ke markas.' : ' · Follow the blue lamps to HQ.'));
    }
  }
}
