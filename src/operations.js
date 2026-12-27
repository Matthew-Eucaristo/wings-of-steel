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
