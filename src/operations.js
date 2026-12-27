import { NightBell } from './bastion/film.js';
import { foundry } from './bell/ironwork.js';
import { Decks } from './bastion/deck.js';
import { Watch } from './bastion/watch.js';
import { objective } from './locale/mission.js';
import * as THREE from 'three';
import { locator } from './couriers/locator.js';
export { RescueRun, RescueTeam, sweptPickup, rescueSites } from './couriers/team.js';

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
    this.watch = {};
    this.salvo?.reset();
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
    this.game = eng.game;
    this.mats = foundry();
    this.salvo = new Watch(this, eng.game, this.mats);
    this.group = new THREE.Group();
    eng.group.add(this.group);
    for (const post of this.posts) {
      const anchor = new THREE.Group();
      anchor.position.copy(post.pos);
      const { marker, spike, outline, beacon } = locator(6);
      outline.material.transparent = true;
      outline.material.depthWrite = false;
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
      Object.assign(post, { anchor, marker, spike, outline, wreck, beacon });
    }
    this.decks = new Decks(this, this.mats);
    this.sync(0);
  }
  movie(end) {
    this.scene ??= new NightBell(this.game, this);
    return this.scene.begin(end);
  }
  begin(g) {
    const post = this.priority?.hp ? this.priority : this.posts.find((p) => p.hp > 0);
    if (!post) return;
    const pos = g.player.pos;
    const s = Math.sign(post.pos.x);
    pos.copy(post.pos);
    pos.x -= s * 0.89;
    pos.z += 2.46;
    pos.y += 0.97;
    g.player.vel.set(0, 0, 0);
    for (const q of this.posts) q.cannon.yaw = q.cannon.root.rotation.y = Math.sign(q.pos.x) * 2.48;
    g.cam.yaw = s * 2.68;
    g.cam.pitch = -0.154;
    g.cam.computeAxes();
    g.cam.target.copy(pos);
    g.cam.camera.position.copy(pos).addScaledVector(g.cam.forward, -4.2).y += 0.55;
    g.cam.camera.lookAt(pos);
    g.cam.camera.updateMatrixWorld();
    g.cannon.nearCannon = post.cannon;
    this.sync(g.elapsed);
  }
  entered() {
    this.salvo.say('launchBell');
  }
  wound(cannon) {
    this.game.audio.samples?.play('knocks', cannon.pos, 0.47, 1.45, 14.1, 1.34);
  }
  launched() {
    const g = this.game;
    g.audio.samples?.play('knocks', null, 0.86, 1, 18.52, 2.32);
    g.stats.launches = (g.stats.launches || 0) + 1;
    this.salvo.turns++;
    this.salvo.hint = 'launch';
  }
  sync(t) {
    const g = this.game;
    const camera = g.cam.camera;
    this.decks.detail(camera.position, g.prefs.quality);
    const on = g.story.allowWaves() && !g.won && !g.player.dead;
    for (const post of this.posts) {
      const h = post.hp;
      const d = Math.min(camera.position.distanceTo(post.pos), g.player.pos.distanceTo(post.pos));
      const a = THREE.MathUtils.smoothstep(d, 12, 44);
      post.marker.visible = !!h && a > 0 && on;
      post.beacon.material.opacity = 0.112 * a;
      post.outline.material.opacity = a;
      post.wreck.visible = !h;
      post.cannon.root.visible = !!h;
      post.spike.position.y = 6.57 + Math.sin(t * 3) * 0.44;
      post.spike.rotation.y = 1.1 * t;
      const urgent = this.salvo.post === post;
      post.outline.material.color.setRGB(
        ...(post.danger || urgent
          ? [2.9, 0.077, 0.024]
          : post.repair
            ? [0.098, 2.35, 0.48]
            : [1.7, 1.08, 0.21]),
      );
      post.outline.scale.setScalar(1 + Math.sin(5 * t) * (post.danger || urgent ? 0.08 : 0.02));
      post.outline.position.y = -0.69;
      this.decks.update(post, t);
    }
  }
  damage(g, post) {
    const salvo = this.salvo;
    if (post.hp > 0) {
      if (!post.deck.broken && post.hp < 65) {
        salvo.say('groundBell', false, true);
        g.audio.samples?.play('knocks', post.pos, 0.96, 1, 27.62, 3.8);
        g.vfx.sparks(post.pos, 16);
      } else if (post.hp < 76 && !post.repair) salvo.say('landBrass');
      return;
    }
    if (g.cannon.mounted === post.cannon) g.cannon.dismount();
    post.danger = post.repair = false;
    this.priority = this.posts.find((p) => p.hp > 0) || null;
    this.sync(g.elapsed);
    g.vfx.sparks(post.pos, 34);
    g.vfx.dust(post.pos, 3.9, 26);
    g.audio.samples?.play('boom', post.pos, 1.15);
    if (this.lost) {
      g.onMissionFail('batteries');
      return;
    }
    this.warning = 8;
    salvo.say('fellBell', true, true);
  }
  update(g, dt) {
    if (!g.story.allowWaves() || g.player.dead || g.won) return;
    const down = this.advance(dt, g.titans, g.player.pos, g.campaignRules?.injury ?? 1);
    if (down) {
      this.damage(g, down);
      if (this.lost) return;
    }
    this.salvo.approach(dt);
    for (const post of this.posts) if (post.hp > 0 && post.hp < 80) this.damage(g, post);
    this.sync(g.elapsed);
    if (this.priority?.danger && this.warning <= 0) {
      this.warning = 14;
      this.salvo.say(this.priority.name === 'West' ? 'smelt' : 'eastCrew', true);
    }
    const label = objective(g, this);
    if (this.lastLabel !== label) {
      document.getElementById('obj').textContent = this.lastLabel = label;
    }
  }
}
