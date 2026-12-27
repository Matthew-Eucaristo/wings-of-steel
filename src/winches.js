import { winchText } from './locale/mission.js';
import * as THREE from 'three';
import { Masonry } from './district.js';
import { createRayHit } from './collision.js';
import { formatKey } from './util.js';

const ray = new THREE.Vector3(),
  lift = new THREE.Vector3(0, 1, 0);
const hit = createRayHit(),
  statics = { dynamics: false };
const steel = 0x28323b,
  brass = 0xc69242,
  gold = 0xffdb81,
  iron = 0x464859;
const TAU = 2 * Math.PI;
const names = ['West', 'East'];
const cycle = 0.53;
export class GateDrive {
  constructor() {
    this.posts = names.map((name, i) => ({
      name: name + ' winch',
      point: new THREE.Vector3(i ? 25 : -25, i ? 32 : 26, 371.3),
      travel: 0,
    }));
    this.reset();
  }
  reset() {
    for (const post of this.posts) post.travel = 0;
    this.priority = this.posts[0];
    this.link = null;
    this.count = 0;
    this.last = '';
    this.clank = 0;
  }
  get ready() {
    return this.count === this.posts.length;
  }
  get goal() {
    return this.priority?.point;
  }
  get name() {
    return this.priority?.name;
  }
  get cap() {
    return this.ready ? 1 : this.count ? 0.64 : 0.24;
  }
  // Cable assist uses a narrow cone from the camera and checks the path
  // from the hook origin. A visible wheel can still be behind a parapet.
  acquire(from, view, forward, world, range) {
    let best = null,
      dot = 0.955;
    for (const post of this.posts) {
      if (post.travel >= 1) continue;
      const length = ray.subVectors(post.point, view).length();
      if (length < 1) continue;
      const align = ray.dot(forward) / length;
      if (align < dot || (align < 0.991 && length > 82)) continue;
      const distance = ray.subVectors(post.point, from).length();
      if (distance > range || distance < 0.8) continue;
      if (world.raycast(from, ray.multiplyScalar(1 / distance), distance - 0.23, statics, hit)) continue;
      best = post;
      dot = align;
    }
    return best;
  }
  advance(dt, hooks, reel) {
    this.link = null;
    for (const h of hooks) {
      if (h.state === 'attached' && h.winch?.travel < 1 && this.posts.includes(h.winch)) {
        this.link = h.winch;
        break;
      }
    }
    if (!this.link) return null;
    const post = (this.priority = this.link);
    if (!reel) return null;
    post.travel = Math.min(1, post.travel + dt / cycle);
    if (post.travel < 1 - 1e-8) return null;
    post.travel = 1;
    this.count++;
    this.link = null;
    this.priority = this.posts.find((p) => p.travel < 1);
    return post;
  }
}
function pulley() {
  const hub = new Masonry();
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 28);
  const rim = new THREE.TorusGeometry(1, 0.083, 7, 36);
  const front = Math.PI / 2;
  hub.piece(cylinder, 0, 0, 0, 3.66, 1.18, 3.66, steel, front);
  hub.piece(cylinder, 0, 0, -0.64, 2.78, 0.21, 2.78, iron, front);
  hub.piece(rim, 0, 0, -0.56, 3.19, 3.19, 3.19, brass);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const s = Math.sin(a),
      c = Math.cos(a);
    hub.box(3.78 * c, 3.78 * s, 0, 0.86, 1.11, 0.79, iron, 0, a);
    hub.box(1.81 * c, 1.81 * s, -0.814, 1.79, 0.31, 0.17, brass, 0, a);
    hub.piece(cylinder, 3.19 * c, 3.19 * s, -0.8, 0.148, 0.19, 0.148, gold, front);
  }
  hub.piece(cylinder, 0, 0, -0.84, 1.36, 0.52, 1.36, brass, front);
  hub.piece(cylinder, 0, 0, -1.126, 1.09, 0.16, 1.09, steel, front);
  hub.box(0, 0, -1.24, 1, 1, 0.19, gold, 0, 0.785);
  cylinder.dispose();
  rim.dispose();
  const cog = new THREE.Mesh(
    hub.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.56, roughness: 0.4 }),
  );
  cog.receiveShadow = cog.castShadow = true;
  return cog;
}
export class Windlasses extends GateDrive {
  constructor(group) {
    super();
    this.group = new THREE.Group();
    this.group.name = 'South Gate winding gear';
    group.add(this.group);
    const core = pulley(),
      frame = new Masonry();
    const halo = new THREE.TorusGeometry(4.83, 0.115, 5, 60);
    const slot = new THREE.TorusGeometry(4.44, 0.217, 6, 80);
    for (const post of this.posts) {
      const cog = core.clone(),
        ring = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.95, 0.37) }));
      const progress = new THREE.Mesh(
        slot.clone(),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 3, 1.41) }),
      );
      for (const o of [cog, ring, progress]) {
        o.position.copy(post.point);
        this.group.add(o);
      }
      cog.position.z += 1.33;
      progress.rotation.z = Math.PI / 2;
      progress.rotation.y = Math.PI;
      Object.assign(post, { cog, ring, progress });
      const { x, y } = post.point;
      const sign = Math.sign(x);
      frame.box(x, y, 373.9, 8.9, 9.2, 0.98, iron);
      for (const side of [-1, 1]) {
        frame.box(x + side * 4.3, y, 373.21, 0.39, 9.5, 0.43, brass);
        frame.box(x, y + side * 4.24, 373.21, 8.86, 0.48, 0.43, brass);
      }
      for (let i = 0; i < 2; i++) {
        frame.box(x - sign * (2 + i * 0.4), y / 2, 373.3, 0.21, y, 0.21, steel);
      }
    }
    slot.dispose();
    const board = new THREE.Mesh(
      frame.geometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    );
    board.receiveShadow = true;
    this.group.add(board);
    this.pose(0);
  }
  pose(t) {
    for (const p of this.posts) {
      p.cog.rotation.z = p.travel * TAU * Math.sign(p.point.x);
      p.ring.visible = p.travel < 1;
      p.ring.scale.setScalar(1 + 0.039 * Math.sin(t * 3));
      p.progress.geometry.setDrawRange(0, Math.round(80 * p.travel) * 36);
      p.progress.visible = p.travel > 0;
    }
  }
  update(game, dt) {
    const p = game.player;
    const event = this.advance(dt, p.hooks, game.input.action('reel'));
    this.pose(game.elapsed);
    this.race?.update(dt);
    if (event) {
      for (const h of p.hooks) if (h.winch === event) p.release(h);
      p.vel.y = Math.max(8, p.vel.y);
      p.gas = Math.min(100, p.gas + 38);
      game.audio.samples?.play('bell', event.point, 0.94);
      this.race?.switchWheel(event);
      game.vfx.impactRing(event.point, lift, 7, 0x80fff2, 0.43);
      game.vfx.sparks(event.point, 31);
      game.hud.radio(
        this.ready
          ? 'DAX · Both winches locked! Protect the wagon while we raise the gate.'
          : 'DAX · One locked. Swing across to the other tower!',
      );
    }
    this.clank -= dt;
    if (this.link && game.input.action('reel') && this.clank <= 0) {
      game.audio.clang(this.link.point);
      game.vfx.sparks(this.link.point, 6);
      this.clank = 0.19;
    }
    this.prompt(game);
  }
  prompt(game) {
    if(this.race?.prompt(game))return;
    const next = game.prefs.language==='id' ? winchText(this,formatKey(game.prefs.binds.reel)) : this.link
      ? 'Hold ' + formatKey(game.prefs.binds.reel) + ' to pull · ' + Math.floor(100 * this.link.travel) + '%'
      : this.ready
        ? 'Both winches locked. Protect the engineers.'
        : this.count +
          '/2 winches · Aim at a gold wheel. Hold RMB + ' +
          formatKey(game.prefs.binds.reel) +
          ' to pull.';
    if (next !== this.last) document.getElementById('obj').textContent = this.last = next;
  }
}

// Model the full-depth shutter below the pavement. Its lintel and the top
// plane of the collider ascend together, including when the crew is pinned.
export function armoredShutter(width, height, depth, radius) {
  const body = new Masonry();
  const face = depth * 0.46;
  body.box(0, -height * 0.5, 0, width, height, depth * 0.92, steel);
  const course = height / 5;
  const span = width / 6;
  const stud = new THREE.CylinderGeometry(1, 1, 1, 8);
  const rim = new THREE.TorusGeometry(4.16, 0.31, 6, 40);
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 5; tier++) {
      const y = -course * (tier + 0.5);
      for (let j = 0; j < 6; j++) {
        const x = (j - 2.5) * span;
        body.box(x, y, side * face, span - 0.15, course - 0.16, 0.31, tier % 2 ? 0x525d69 : 0x455362);
        for (const corner of [-1, 1]) {
          body.piece(
            stud,
            x + corner * (span * 0.5 - 0.55),
            y - 2.11,
            side * (face + 0.16),
            0.144,
            0.135,
            0.144,
            brass,
            Math.PI / 2,
          );
        }
      }
      body.box(0, y + course * 0.5 - 0.25, side * (face + 0.14), width, 0.5, 0.38, iron);
    }
    for (const sign of [-1, 1]) {
      for (const i of [0, 1, 2]) {
        const x = sign * (0.4 + span * i);
        body.box(x, -height * 0.5, side * (face + 0.22), 0.6, height, 0.44, steel);
        body.box(x, -height * 0.5, side * (face + 0.47), 0.11, height, 0.07, brass);
      }
      for (const row of [-1, 1]) {
        const angle = Math.atan2(height * 0.5 - 0.5, width * 0.5 - 0.85);
        const length = Math.hypot(height * 0.5 - 0.5, width * 0.5 - 0.85);
        const x = (sign * width) / 4,
          y = -height / 2 + row * (height / 4 - 0.36);
        body.box(x, y, side * (face + 0.52), length, 1.23, 0.46, steel, 0, sign * row * angle);
        body.box(x, y, side * (face + 0.77), length, 0.28, 0.06, brass, 0, sign * row * angle);
      }
    }
    body.box(0, -0.43, side * (face + 0.32), width, 0.84, 0.76, brass);
    body.piece(stud, 0, -height * 0.5, side * (face + 0.91), 4.42, 0.62, 4.42, steel, Math.PI / 2);
    body.piece(rim, 0, -height * 0.5, side * (face + 1.29), 1, 1, 1, brass);
    body.box(0, -height * 0.5, side * (face + 1.26), 3.84, 3.84, 0.41, brass, 0, Math.PI / 4);
    body.box(0, -height * 0.5, side * (face + 1.56), 2.79, 2.79, 0.18, steel, 0, Math.PI / 4);
    body.box(0, -height * 0.5, side * (face + 1.67), 1.4, 1.4, 0.21, gold, 0, Math.PI / 4);
  }
  rim.dispose();
  stud.dispose();
  const mesh = new THREE.Mesh(
    body.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.43, roughness: 0.6 }),
  );
  mesh.name = 'South Gate • Halvard steel';
  mesh.position.z = radius + depth / 2;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}
