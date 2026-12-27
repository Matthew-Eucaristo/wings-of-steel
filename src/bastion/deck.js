import * as T from 'three';
import {
  Rivets,
  brass,
  brassDark,
  night,
  steel,
  iron,
  hot,
  cold,
  gild,
  wine,
  blue,
  metalDetail,
} from '../bell/ironwork.js';
import { VCylinder, createRayHit } from '../collision.js';
import { glowSprite } from '../textures.js';

const oil = 0x5c3528;
const pi = Math.PI;
// Concentric shot scales and the gear teeth share one indexed assembly on
// both batteries. The exposed side of the deck stays open to descending cables.
function turntable(m) {
  m.drum(0, 0.008, 0, 2.47, 0.044, iron);
  m.drum(0, 0.032, 0, 2.29, 0.03, brassDark);
  m.drum(0, 0.05, 0, 2.24, 0.02, night);
  m.drum(0, 0.064, 0, 1.67, 0.022, steel);
  m.drum(0, 0.08, 0, 1.57, 0.025, iron);
  m.radial(48, (i) => {
    m.box(
      0,
      0.064,
      2.06,
      i % 6 === 0 ? 0.089 : 0.04,
      0.03,
      i % 6 === 0 ? 0.35 : 0.19,
      i % 6 === 0 ? gild : brass,
    );
    m.box(0, 0.044, 2.472, 0.169, 0.07, 0.21, steel);
    if (i % 2 === 0) m.drum(0, 0.067, 2.375, 0.045, 0.057, brassDark);
  });
  m.radial(8, () => {
    m.plate(0, 0.052, 2.95, 0.21, 0.08, 0.76, brassDark);
    m.box(0, 0.096, 2.95, 0.055, 0.012, 0.38, brass);
  });
  m.radial(4, () => {
    m.box(0, -0.52, 5.33, 10.69, 0.38, 0.19, iron);
    m.box(0, -0.8, 5.32, 10.66, 0.084, 0.16, brass);
    m.box(0, -0.09, 5.31, 10.67, 0.2, 0.21, steel);
    for (let j = -4; j <= 4; j += 2) {
      m.plate(j, -0.444, 5.45, 0.32, 0.76, 0.15, brassDark);
      m.disc(j, -0.44, 5.55, 0.09, 0.08, gild);
    }
  });
}
function lantern(m, l) {
  m.drum(0, 0.18, 0, 0.56, 0.33, iron);
  m.taper(0, 0.73, 0, 0.46, 0.77, brassDark);
  m.pipe(0, 4.22, 0, 0.18, 6.42, steel);
  for (const y of [1.2, 1.44, 4.88, 5.22, 7, 7.22]) {
    m.drum(0, y, 0, 0.248, 0.115, brass);
  }
  for (let i = 0; i < 2; i++) {
    let y = 7.47 + i * 1.37;
    m.plate(0, y, 0, 1.13, 0.17, 1.13, iron);
    m.plate(0, y + 0.107, 0, 0.99, 0.06, 0.99, brass);
  }
  for (const a of [-0.43, 0.43]) for (const b of [-0.43, 0.43]) m.pipe(a, 8.16, b, 0.058, 1.3, brassDark);
  l.drum(0, 8.157, 0, 0.42, 1.12, cold);
  for (const y of [7.9, 8.48]) m.drum(0, y, 0, 0.53, 0.063, steel);
  m.spike(0, 9.24, 0, 0.84, 0.71, blue);
  m.bead(0, 9.6, 0, 0.16, gild);
  m.pipe(0, 9.79, 0, 0.06, 0.82, brass);
  for (const y of [2.63, 2.95, 3.27]) l.pipe(0, y, 0, 0.199, 0.091, cold);
  m.box(0, 6.62, 0, 0.14, 0.17, 2.06, brass);
  for (const a of [-1, 1]) {
    m.bead(0, 6.62, a * 1.08, 0.127, brass);
    m.box(0, 5.22, a * 0.59, 0.045, 2.62, 0.61, wine);
    m.box(0, 4.09, a * 0.59, 0.052, 0.115, 0.61, brass);
    m.box(0, 5.41, a * 0.59, 0.053, 1.57, 0.094, brass);
  }
}
function stock(m, l) {
  m.plate(0, 0.175, 0, 1.14, 0.32, 1.21, oil);
  m.plate(0, 0.38, 0, 1.28, 0.17, 1.29, brassDark);
  for (const i of [-1, 1]) for (const j of [-1, 1]) m.bead(i * 0.28, 0.678, j * 0.28, 0.272, steel);
  m.bead(0, 1.073, 0, 0.272, iron);
  for (const s of [-1, 1]) {
    m.box(s * 0.51, 0.632, 0, 0.052, 0.22, 1.19, iron);
    m.box(0, 0.63, s * 0.51, 1.21, 0.22, 0.054, iron);
  }
  l.box(0, 0.258, -0.613, 0.75, 0.045, 0.027, hot);
}
function spare(m) {
  m.ring(0, 0, 0, 0.563, iron);
  m.ring(0, 0, 0, 0.499, brass);
  m.disc(0, 0, 0, 0.14, 0.19, steel);
  m.disc(0, 0, 0.107, 0.072, 0.051, brass);
  for (let j = 0; j < 5; j++) m.box(0, 0, 0, 0.095, 1.046, 0.1, oil, 0, (j * pi) / 5);
}
function parts(mats) {
  const m = new Rivets(),
    l = new Rivets(),
    w = new Rivets();
  turntable(m);
  for (const side of [-1, 1]) {
    m.basis(side * 4.17, 3.96, 0);
    l.basis(side * 4.17, 3.96, 0);
    lantern(m, l);
    m.basis(side * 4.12, -3.71, 0);
    l.basis(side * 4.12, -3.71, 0);
    stock(m, l);
    m.basis(side * 4.91, 0.11, pi / 2);
    l.basis(side * 4.91, 0.11, pi / 2);
    m.plate(0, 0.173, 0, 5.18, 0.347, 0.244, iron);
    m.box(0, 0.355, 0, 4.91, 0.037, 0.143, brass);
    for (let i = -2; i <= 2; i++) l.box(i, 0.38, 0.005, 0.46, 0.042, 0.088, hot);
  }
  spare(w);
  const root = new T.Group();
  root.add(m.finish(mats.metal), l.finish(mats.light, false));
  return { root, wheel: w.finish(mats.metal) };
}
const ray = new T.Vector3(),
  hit = createRayHit(),
  fixed = { dynamics: false };
export class Decks {
  constructor(line, mats) {
    const { root, wheel } = parts(mats);
    const shine = new T.SpriteMaterial({
      map: glowSprite(),
      opacity: 0.4,
      color: 0x6feaff,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    });
    this.racks = [];
    this.cols = [];
    this.col = line.game.world.col;
    this.line = line;
    for (const post of line.posts) {
      const table = root.clone();
      const spare = wheel.clone();
      table.add(spare);
      const sign = Math.sign(post.pos.x);
      const { x, y, z } = post.pos;
      const pool = new T.Vector3(x - sign * 1.79, y + 3.5, z - 1.68);
      post.anchor.add(table);
      post.deck = { spare, pool, broken: false, t: 0 };
      for (const side of [-1, 1]) {
        const halo = new T.Sprite(shine);
        halo.position.set(side * 4.17, 8.12, 3.96);
        halo.scale.setScalar(5.5);
        table.add(halo);
        const a = x + side * 4.17,
          b = z + 3.96;
        const stick = new VCylinder(a, b, 0.23, y, y + 7.48, { surface: 'metal' });
        const lamp = new VCylinder(a, b, 0.55, y + 7.48, y + 9.58, { surface: 'metal' });
        const stock = new VCylinder(x + side * 4.12, z - 3.71, 0.66, y, y + 1.16, { surface: 'metal' });
        this.cols.push(stick, lamp, stock);
        this.racks.push({ post, lamp, position: new T.Vector3(a, y + 8.12, b), contact: new T.Vector3() });
      }
    }
    this.detail = metalDetail(line.group);
    line.group.updateMatrixWorld(true);
  }
  mount(on) {
    if (this.on === on) return;
    this.on = on;
    if (on) {
      for (const c of this.cols) this.col.add(c);
      this.col.build();
    } else for (const c of this.cols) this.col.remove(c);
  }
  find(p, from, cam, side, max) {
    let top = 0.87,
      rack = null;
    for (const r of this.racks) {
      if (!r.post.hp) continue;
      ray.subVectors(r.position, from);
      const d = ray.length();
      if (d < 12 || d > max) continue;
      ray.divideScalar(d);
      const alignment = ray.dot(cam.forward);
      if (alignment < 0.89 || (p.y > r.position.y + 3.8 && alignment < 0.985)) continue;
      const score = alignment + side * 0.068 * ray.dot(cam.rightFlat) - d * 0.00024;
      if (score <= top) continue;
      const h = this.col.raycast(from, ray, d + 0.14, fixed, hit);
      if (h?.collider !== r.lamp) continue;
      r.contact.copy(h.point);
      r.collider = r.lamp;
      rack = r;
      top = score;
    }
    return rack;
  }
  update(post, t) {
    const d = post.deck;
    if (!d.broken && post.hp < 65) {
      d.broken = true;
      d.t = t;
    } else if (post.hp >= 80) d.broken = false;
    const s = Math.sign(post.pos.x);
    const a = d.broken ? Math.max(0, Math.min(1, (t - d.t) * 1.21)) : 0;
    const fall = Math.pow(a, 1.9);
    d.spare.position.set(s * (4.12 - a * 1.4), 0.58 + 0.49 * Math.sin(pi * a) - 0.44 * fall, -2.78 + 0.83 * a);
    d.spare.rotation.set(-1.42 * fall, -s * 0.46 * a, s * 5.85 * a);
  }
  // Reuse the strike light outside its flash interval. Changing a scene's
  // point-light count on gun loss or a film cut would force recompilation of
  // every lit terrain, uniform and rig shader during play.
  illuminate(g) {
    if (g.vfx.flareTime > 0) return;
    const lamp = g.vfx.light;
    let near = null,
      d = 28 * 28;
    const eye = g.cam.camera.position;
    for (const post of this.line.posts) {
      if (!post.hp) continue;
      const distance = post.pos.distanceToSquared(eye);
      if (distance < d) {
        near = post;
        d = distance;
      }
    }
    lamp.intensity = 0;
    if (!near) return;
    const urgent = near.danger || near === this.line.salvo.post;
    lamp.color.setHex(urgent ? 0xff6641 : 0xffbe71);
    lamp.position.copy(near.deck.pool);
    lamp.distance = 8;
    lamp.intensity = (urgent ? 31 : 25) * (1 - T.MathUtils.smoothstep(Math.sqrt(d), 14, 28));
  }
}
