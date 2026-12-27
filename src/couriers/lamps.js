import * as T from 'three';
import { Masonry } from '../district.js';
import { VCylinder, createRayHit } from '../collision.js';
import { glowSprite } from '../textures.js';

const axis = new T.Vector3(),
  d = new T.Vector3(),
  goal = new T.Vector3();
const hit = createRayHit(),
  fixed = { dynamics: false };
const iron = 0x263844,
  brass = 0xe5a64c,
  copper = 0xa8612d,
  enamel = 0x287080;
const height = 11.5;
function geometry() {
  const pillar = new Masonry(),
    bulb = new Masonry();
  const deck = new T.CylinderGeometry(1, 1, 1, 12),
    tip = new T.ConeGeometry(1, 1, 8);
  const cylinder = (y, r, h, color) => pillar.piece(deck, 0, y, 0, r, h, r, color);
  const ring = new T.TorusGeometry(1, 0.105, 7, 28);
  cylinder(0.21, 0.61, 0.42, iron);
  cylinder(0.46, 0.51, 0.08, copper);
  cylinder(0.58, 0.39, 0.29, enamel);
  cylinder(5.41, 0.173, 9.86, iron);
  cylinder(9.47, 0.29, 1.2, copper);
  for (let i = 0; i < 6; i++) {
    cylinder(0.92 + i * 1.53, 0.222, 0.129, brass);
    cylinder(1.17 + i * 1.53, 0.19, 0.327, enamel);
  }
  for (const [y, h, r, m] of [
    [9.7, 0.26, 0.46, iron],
    [9.83, 0.082, 0.53, brass],
    [10.05, 0.33, 0.421, enamel],
    [10.29, 0.15, 0.58, brass],
    [10.48, 0.27, 0.36, iron],
    [10.74, 0.13, 0.48, copper],
    [12.13, 0.23, 0.46, copper],
    [12.27, 0.1, 0.55, brass],
  ]) {
    cylinder(y, r, h, m);
  }
  pillar.piece(tip, 0, 12.6, 0, 0.57, 0.67, 0.57, iron);
  cylinder(12.95, 0.065, 0.398, brass);
  for (const s of [-1, 1]) {
    pillar.box(0, 11.39, s * 0.325, 0.047, 1.58, 0.044, iron);
    pillar.box(s * 0.325, 11.39, 0, 0.044, 1.58, 0.047, iron);
  }
  bulb.piece(deck, 0, 11.41, 0, 0.32, 1.31, 0.32, 0xffffff);
  pillar.piece(ring, 0, height, 0, 1.06, 1.06, 1.06, brass);
  pillar.piece(ring, 0, height, 0, 0.91, 0.91, 0.91, iron);
  pillar.box(0, 8.44, 0, 1.66, 0.095, 0.102, brass);
  deck.dispose();
  tip.dispose();
  ring.dispose();
  return [pillar.geometry(), bulb.geometry()];
}

function banner() {
  const shape = new T.PlaneGeometry(1.4, 3.2, 10, 14);
  const vertices = shape.getAttribute('position');
  const shades = [];
  const pale = new T.Color(0xffe1a7),
    cloth = new T.Color(0xffffff);
  for (let i = 0; i < vertices.count; i++) {
    let x = vertices.getX(i),
      y = vertices.getY(i);
    const hem =
      Math.abs(x) > 0.62 ||
      y > 1.42 ||
      y < -1.46 ||
      Math.abs(Math.abs(x) * 0.69 + (y - 0.42)) < 0.085 ||
      Math.abs(Math.abs(x) * 0.69 + (y - 0.99)) < 0.085;
    shades.push(...(hem ? pale : cloth).toArray());
    const t = (1.6 - y) / 3.2;
    y += Math.pow(t, 6) * (0.59 - Math.abs(x) * 0.8);
    vertices.setXYZ(i, x + t * 0.47, y + 6.81, 0.18 + 0.12 * (1 + t * 2) * Math.cos(7 * x + t * 6) + t * 0.37);
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  shape.computeVertexNormals();
  return shape;
}

export class RoofLamps {
  constructor(col, sites, parent) {
    this.col = col;
    this.posts = [];
    const [geometryA, geometryB] = geometry();
    const pennant = banner();
    const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.43 });
    const glow = glowSprite();
    const make = (c, warm) => ({
      body: new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: 0.95, vertexColors: true }),
      lantern: new T.MeshBasicMaterial({ color: new T.Color(...warm), fog: false }),
      halo: new T.SpriteMaterial({
        map: glow,
        color: new T.Color(...warm),
        opacity: 0.22,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    });
    const ice = make(0x268eda, [0.18, 1.95, 4.6]),
      fire = make(0x963522, [4.6, 1.6, 0.18]);
    const idle = make(0x668783, [0.16, 0.22, 0.24]);
    const add = (house, index, x, y, z, yaw) => {
      const group = new T.Group();
      group.position.set(x, y, z);
      group.rotation.y = yaw;
      parent.add(group);
      const pillar = new T.Mesh(geometryA, paint);
      pillar.receiveShadow = pillar.castShadow = true;
      const m = house ? fire : ice;
      const band = new T.Mesh(pennant, m.body);
      const glass = new T.Mesh(geometryB, m.lantern);
      const halo = new T.Sprite(m.halo);
      halo.position.y = height;
      halo.scale.setScalar(7.4);
      group.add(pillar, band, glass, halo);
      const cols = [
        new VCylinder(x, z, 0.26, y, y + 9.62, { surface: 'metal' }),
        new VCylinder(x, z, 0.54, y + 9.62, y + 12.76, { surface: 'metal' }),
      ];
      for (const c of cols) c.house = house;
      this.posts.push({
        house,
        group,
        cols,
        index,
        position: new T.Vector3(x, y + height, z),
        on: false,
        band,
        glass,
        halo,
        m,
        idle,
      });
    };
    // Each mast sits inside its roof's local perimeter. The three blue
    // lanterns at HQ stay clear of the landing zone and supply cache.
    sites.forEach(({ home: h }, i) => {
      const a = Math.atan2(4 - h.x, -54 - h.z);
      for (const s of [-1, 1]) {
        const span = s * (Math.min(h.w, h.d) * 0.5 - 1.35);
        add(h, i, h.x + span * Math.cos(a), h.top, h.z - span * Math.sin(a), a);
      }
    });
    for (const [x, z, yaw] of [
      [-11.24, -47.4, -1.64],
      [11.26, -47.2, 0.85],
      [-0.35, -61.66, 1.6],
    ])
      add(null, -1, x, 20.2, z, yaw);
  }
  mount(enabled) {
    let dirty = false;
    for (const p of this.posts) {
      const add = enabled && !p.house?.dead;
      p.group.visible = add;
      if (add === p.on) continue;
      p.on = add;
      for (const c of p.cols) {
        if (add) {
          this.col.add(c);
          dirty = true;
        } else this.col.remove(c);
      }
    }
    if (dirty) this.col.build();
  }
  collapse(house) {
    for (const p of this.posts) {
      if (!p.on || p.house !== house) continue;
      for (const c of p.cols) this.col.remove(c);
      p.group.visible = p.on = false;
    }
  }
  light(team, t) {
    for (const p of this.posts) {
      if (!p.on) continue;
      const active = p.index === -1 ? team.carrying : p.index === team.delivered && !team.carrying;
      const m = p.index >= 0 && p.index < team.delivered ? p.idle : p.m;
      p.band.material = m.body;
      p.glass.material = m.lantern;
      p.halo.material = m.halo;
      p.halo.visible = m !== p.idle;
      p.halo.scale.setScalar(active ? 6.35 + 1.15 * Math.sin(t * 3.8 + p.index) : 4.67);
    }
  }
  // Only assist smart flight when aiming at the current objective.
  // The real launcher must see the iron. Player.fire checks the segment again.
  find(team, p, from, cam, side, max) {
    if (!team.pending || team.cable.engaged) return null;
    const id = team.carrying ? -1 : team.delivered;
    const fwd = cam.forward,
      eye = cam.camera.position;
    goal.subVectors(team.goal, eye).normalize();
    const follow = fwd.dot(goal) > 0.97;
    let best = -Infinity,
      post = null;
    for (const r of this.posts) {
      if (!r.on || r.index !== id) continue;
      axis.subVectors(r.position, eye).normalize();
      const dot = axis.dot(fwd);
      if (dot < (follow ? 0.902 : 0.989)) continue;
      d.subVectors(r.position, from);
      const length = d.length();
      if (length < 9 || length > max || (p.y > r.position.y + 3.5 && dot < 0.99)) continue;
      const hand = axis.dot(cam.rightFlat);
      const match = dot + 0.045 * side * hand - 0.00037 * length;
      if (match <= best) continue;
      d.multiplyScalar(1 / length);
      const q = this.col.raycast(from, d, length + 0.2, fixed, hit);
      if (!q || !r.cols.includes(q.collider)) continue;
      post = r;
      if (!r.contact) r.contact = new T.Vector3();
      r.contact.copy(from).addScaledVector(d, q.t);
      r.collider = q.collider;
      best = match;
    }
    return post;
  }
}
