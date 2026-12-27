import { objective } from './locale/mission.js';
import * as THREE from 'three';
import { traveler } from './entities/crossing.js';
import { mulberry32 } from './util.js';

// These addresses select nearby flat roofs in the district, not house array
// indices. If a building falls before extraction the courier lands in its yard.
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
    this.sites = rescueSites(world);
    this.home = new THREE.Vector3(4, 22.2, -54);
    this.last = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.delivered = 0;
    this.wave = 0;
    this.tracking = false;
    this.carrying = false;
    for (const s of this.sites) {
      s.ground = s.home.top;
      s.speed = 0;
      s.point.y = s.ground + 1.65;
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
    return this.carrying ? 'HQ rooftop' : 'Courier ' + (this.delivered + 1);
  }
  get objective() {
    const count = this.delivered + '/3 safe  ·  ';
    if (this.done) return count + 'Clear the last rooftops.';
    if (this.wave && !this.pending) return count + 'Keep the square clear.';
    return (
      count +
      (this.carrying ? 'Fly through the gold ring at HQ.' : 'Fly through the gold ring to pick up a courier.')
    );
  }
  advance(pos, dt) {
    for (const site of this.sites) {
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
    const hit = sweptPickup(this.last, pos, target, this.carrying ? 9 : 7);
    this.tracking = true;
    this.last.copy(pos);
    if (!hit) return null;
    this.carrying = !this.carrying;
    if (this.carrying) return 'board';
    this.delivered++;
    this.tracking = false;
    return 'home';
  }
}

function locator(size) {
  const marker = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.37, 0.21) });
  const outline = new THREE.Mesh(new THREE.TorusGeometry(size, 0.113, 6, 64), gold);
  outline.rotation.x = Math.PI / 2;
  const scale = 4.4 / size;
  const spike = new THREE.Mesh(new THREE.OctahedronGeometry(1), gold);
  spike.scale.set(0.68 * scale, 1.36 * scale, 0.68 * scale);
  spike.position.set(0, 7, 0);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 2.9, 27, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffc356,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
    }),
  );
  beacon.position.y = 12.5;
  marker.add(outline, spike, beacon);
  return { marker, outline, spike };
}

function passengerPose(actor, i, signal, suspended, t) {
  const { hips, chest, arms, eyes, legs, knees, head, elbows } = actor;
  const swing = Math.sin(t * 5.25 + i * 0.8);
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
      suspended ? -1.82 : -0.02,
      0,
      sign * (suspended ? 0.23 : signal ? 2.39 + 0.38 * swing : 0.24),
    );
    elbows[side].rotation.x = suspended ? -0.85 : signal ? -0.37 : -0.15;
  }
}

export class RescueTeam extends RescueRun {
  constructor(world, scene) {
    super(world);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.group.name = 'Couriers';
    this.signal = locator(6);
    this.group.add(this.signal.marker);
    const rng = mulberry32(739);
    this.crew = [2, 3, 7].map((index) => {
      const actor = traveler(index, rng);
      this.group.add(actor.root);
      return actor;
    });
    this.line = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.027, 1, 5),
      new THREE.MeshStandardMaterial({ color: 0x403525 }),
    );
    this.group.add(this.line);
  }
  position(g, t) {
    const { marker, outline, spike } = this.signal;
    marker.visible = !!this.goal;
    if (this.goal) marker.position.copy(this.goal);
    outline.scale.setScalar(1 + 0.034 * Math.sin(3 * t));
    spike.position.y = 6.5 + 0.53 * Math.sin(t * 3.9);
    spike.rotation.y = t * 2.6;
    this.line.visible = false;
    for (let i = 0; i < this.crew.length; i++) {
      const actor = this.crew[i];
      const site = this.sites[i];
      const root = actor.root;
      const flying = i === this.delivered && this.carrying;
      const waiting = i >= this.delivered && !flying;
      const swing = Math.sin(t * 4 + actor.phase);
      const yaw = g.cam.yaw;
      if (flying) {
        const p = g.player;
        const d = Math.min(2.23, Math.max(0.78, p.pos.y - 0.4));
        const offset = 0.76 + Math.min(0.65, p.vel.length() * 0.011);
        root.position.copy(p.pos);
        const behind = ray.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        const wall = g.world.col.raycast(p.pos, behind, offset + 0.33, { dynamics: false });
        root.position.addScaledVector(behind, wall ? Math.max(0, wall.t - 0.33) : offset);
        // Keep the sling and its passenger above the ground on low flights.
        const hit = g.world.col.raycast(root.position, fall.set(0, -1, 0), d + 0.5, { dynamics: false });
        root.position.y -= hit ? Math.max(0.15, hit.t - 0.15) : d;
        root.rotation.set(-0.05 + 0.08 * swing, yaw, 0.05 * Math.cos(t * 3.41));
        const tip = entry.copy(p.pos).addScaledVector(up, 0.14);
        const hand = ray.copy(root.position).addScaledVector(up, 1.35);
        this.line.position.lerpVectors(tip, hand, 0.5);
        this.line.scale.y = tip.distanceTo(hand);
        this.line.quaternion.setFromUnitVectors(up, tip.sub(hand).normalize());
        this.line.visible = this.line.scale.y > 0.02 && !g.cam.fp;
        root.visible = !g.cam.fp;
      } else {
        root.visible = true;
        if (waiting) {
          root.position.copy(site.point).y = site.ground;
          root.rotation.set(0, Math.atan2(g.player.pos.x - site.point.x, g.player.pos.z - site.point.z), 0);
        } else {
          root.position.set(9.5, 20.2, -56 + i * 1.4);
          root.rotation.set(0, -1.16 + 0.15 * i, 0);
        }
      }
      passengerPose(actor, i, waiting, flying, t);
    }
  }
  update(g, dt) {
    const event = g.story.allowWaves() && !g.player.dead ? this.advance(g.player.pos, dt) : null;
    this.position(g, g.elapsed);
    if (!event) return;
    const home = event === 'home';
    const p = g.player;
    p.gas = Math.min(100, p.gas + (home ? 70 : 42));
    if (home) {
      p.hp = Math.min(100, p.hp + 25);
      if (p.combatStyle === 'pistols') p.pistols.reserveMags = Math.min(8, p.pistols.reserveMags + 1);
      else p.blade = Math.min(100, p.blade + 50);
    }
    g.vfx.impactRing(p.pos, up, 6.5, 0xffd87d, 0.5);
    g.audio.samples?.play(home ? 'bell' : 'buckles', null, home ? 0.8 : 0.6);
    if (this.done) g.audio.dialogue.say('safe', true);
    else if (!home) g.audio.dialogue.say('sling', true);
    document.getElementById('obj').textContent = objective(g,this);
    g.hud.radio(
      home
        ? this.done
          ? 'DAX · All three are safe. Thank you.'
          : 'DAX · Courier safe. Gear replenished.'
        : 'DAX · I’ve got you. Hold on tight. Return to the HQ rooftop!',
    );
  }
}

// Every intact battery draws nearby attackers, independent of the player's
// height. A defender can reach either gun on foot, in flight or while mounted.
const planar = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export class BatteryLine {
  constructor(cannons) {
    this.posts = cannons
      .filter((c) => c.pos.z > 300)
      .map((c) => ({
        cannon: c,
        pos: c.pos,
        name: c.pos.x < 0 ? 'West' : 'East',
        threat: 0,
        hp: 100,
        danger: false,
      }));
    this.reset();
  }
  reset() {
    this.warning = 0;
    this.lastLabel = '';
    this.priority = this.posts[0];
    for (const p of this.posts) {
      p.hp = 100;
      p.threat = 0;
      p.danger = p.repair = false;
      p.cannon.root.visible = true;
    }
  }
  get goal() {
    return this.priority?.pos;
  }
  get name() {
    return this.priority?.name + ' gun';
  }
  get lost() {
    return this.posts.every((p) => p.hp === 0);
  }
  get status() {
    return this.posts.map((p) => p.name + ' ' + (p.hp ? Math.ceil(p.hp) + '%' : 'lost')).join('  ·  ');
  }
  get objective() {
    return (
      this.status + '  ·  ' + (this.priority?.danger ? 'Break the siege!' : 'Stay near a gun to repair it.')
    );
  }
  attract(point, defender) {
    if (planar(point, defender) < 21) return null;
    let nearest = 180,
      result = null;
    for (const post of this.posts) {
      if (post.hp <= 0) continue;
      const d = planar(point, post.pos);
      if (d >= nearest) continue;
      nearest = d;
      result = post.pos;
    }
    return result;
  }
  // Damage is rate limited per post. It does not depend on render rate or
  // how many frames an enemy remains in the overlap.
  advance(dt, positions, defender, incoming = 1) {
    this.warning = Math.max(0, this.warning - dt);
    let priority = null,
      rank = -Infinity,
      destroyed = null;
    for (const post of this.posts) {
      if (!post.hp) continue;
      post.threat = 0;
      for (const t of positions) {
        if (!t.alive || t.state === 'emerge' || t.state === 'kneel') continue;
        const d = planar(post.pos, t.root.position);
        if (d < 16 + 2.2 * t.s) post.threat += t.isBoss ? 2 : 1;
      }
      post.danger = post.threat > 0;
      post.repair = post.pos.distanceToSquared(defender) < 10 * 10;
      const damage = Math.min(5.2, post.threat * 1.7) * incoming;
      post.hp = THREE.MathUtils.clamp(
        post.hp + dt * ((post.repair ? (damage ? 1.12 : 6) : 0) - damage),
        0,
        100,
      );
      if (!post.hp) {
        destroyed = post;
        post.danger = post.repair = false;
        continue;
      }
      const need = (post.danger ? 200 : 0) + (100 - post.hp) + post.threat * 10;
      if (need > rank) {
        rank = need;
        priority = post;
      }
    }
    this.priority = priority;
    return destroyed;
  }
}

export class BatteryDefense extends BatteryLine {
  constructor(eng) {
    super(eng.cannons);
    this.group = new THREE.Group();
    eng.group.add(this.group);
    for (const post of this.posts) {
      const anchor = new THREE.Group();
      anchor.position.copy(post.pos);
      const { marker, spike, outline } = locator(6);
      anchor.add(marker);
      const wreck = new THREE.Group();
      anchor.add(wreck);
      const mat = new THREE.MeshStandardMaterial({ color: 0x433740, roughness: 0.59, metalness: 0.44 });
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.4, 3.84, 10), mat);
      barrel.rotation.set(1.45, -0.54, 0.17);
      barrel.position.set(0, 0.13, 0.31);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.12, 6, 13), mat);
      wheel.position.set(1.11, 0.26, -0.1);
      wheel.rotation.x = 1.08;
      wreck.add(wheel, barrel);
      this.group.add(anchor);
      Object.assign(post, { marker, spike, outline, wreck });
    }
    this.sync(0);
  }
  sync(t) {
    for (const post of this.posts) {
      post.marker.visible = post.hp > 0;
      post.wreck.visible = !post.hp;
      post.cannon.root.visible = post.hp > 0;
      post.spike.position.y = 6.57 + Math.sin(t * 3) * 0.44;
      post.spike.rotation.y = 1.1 * t;
      post.outline.material.color.setRGB(
        ...(post.danger ? [2.9, 0.077, 0.024] : post.repair ? [0.098, 2.35, 0.48] : [1.7, 1.08, 0.21]),
      );
      post.outline.scale.setScalar(1 + Math.sin(5 * t) * (post.danger ? 0.08 : 0.02));
      post.outline.position.y = -0.69;
    }
  }
  update(g, dt) {
    if (!g.story.allowWaves() || g.player.dead || g.won) return;
    const down = this.advance(dt, g.titans, g.player.pos, g.campaignRules?.injury ?? 1);
    this.sync(g.elapsed);
    for (const post of this.posts) if (!post.hp && g.cannon.mounted === post.cannon) g.cannon.dismount();
    if (down) {
      g.vfx.sparks(down.pos, 34);
      g.vfx.dust(down.pos, 3.9, 26);
      g.audio.samples?.play('boom', down.pos, 1.15);
      if (this.lost) {
        g.onMissionFail('batteries');
        return;
      }
      this.warning = 8;
      g.hud.radio('DAX · One gun down. Protect the other!');
      g.audio.dialogue.say('lastGun', true);
    } else if (this.priority?.danger && this.warning <= 0) {
      this.warning = 14;
      g.hud.radio('DAX · They’re on the guns! Get over there!');
      g.audio.dialogue.say('guns', true);
    }
    const label = objective(g,this);
    if (this.lastLabel !== label) {
      document.getElementById('obj').textContent = this.lastLabel = label;
    }
  }
}
