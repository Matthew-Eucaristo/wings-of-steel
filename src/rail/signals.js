import * as T from 'three';
import { GateDrive } from '../winches.js';
import { clearLine } from '../physics/orbit.ts';
import { Masonry } from '../district.js';
import { Convex, boxPlanes } from '../collision.js';
import { RUNS, VIADUCT, onRail } from './service.ts';

const iron = 0x243243,
  brass = 0xd99232,
  brick = 0x8f3732,
  cream = 0xead5ad;
const yAxis = new T.Vector3(0, 1, 0),
  north = new T.Vector3(0, 0, 1);
const pos = new T.Vector3();
const { height, radius } = VIADUCT;
function mast() {
  const m = new Masonry();
  for (let j = 0; j < 2; j++)
    for (let k = 0; k < 2; k++) {
      const x = (j - 0.5) * 2.74,
        z = (k - 0.5) * 2.88;
      m.box(x, 19, z, 0.42, 38, 0.42, iron);
      for (let h = 0; h < 9; h++) m.box(x, 2 + h * 4, z, 0.492, 0.44, 0.492, brass);
    }
  m.box(0, 2, 0, 4.66, 4, 4.72, 0x76614d);
  m.box(0, 4, 0, 4.89, 0.6, 4.96, 0xad936f);
  for (let j = 0; j < 9; j++) {
    const y = j * 4 + 2.4;
    for (let k of [-1, 1]) {
      m.box(0, y, 1.44 * k, 4.89, 0.231, 0.241, j % 2 ? brick : cream, 0, (j % 2 ? -1 : 1) * 0.961);
      m.box(k * 1.37, y, 0, 0.23, 0.23, 4.9, j % 2 ? cream : brick, 0.962 * (j % 2 ? -1 : 1));
    }
    m.box(0, y + 2, 0, 3.57, 0.24, 3.57, iron);
  }
  m.box(0, 37.1, 0, 6.72, 0.64, 8.3, brass);
  m.box(0, 37.6, 0, 6.87, 0.43, 8.52, iron);
  m.box(0, 42.1, 0, 3.77, 9.02, 6.22, iron);
  m.box(0, 46.71, 0, 4.55, 0.36, 7.22, brass);
  m.box(0, 46.95, 0, 4.72, 0.28, 7.44, brick);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) m.box(1.931 * s, 38.23 + j * 1.85, 0, 0.18, 0.2, 6.28, brass);
    m.box(0, 41, s * 3.21, 3.98, 5.51, 0.23, brick);
    m.box(0, 42.52, s * 3.36, 3.99, 0.57, 0.18, cream);
  }
  m.box(0, 47.94, 0, 0.44, 2.5, 0.47, iron);
  return new T.Mesh(
    m.geometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: 0.42 }),
  );
}
function wheel() {
  const m = new Masonry();
  const hub = new T.CylinderGeometry(1, 1, 1, 24);
  m.piece(hub, 0, 0, 0, 2.94, 0.5, 2.94, 0x171c27, Math.PI / 2);
  m.piece(hub, 0, 0, 0.24, 1.37, 0.36, 1.37, brass, Math.PI / 2);
  m.piece(hub, 0, 0, 0.48, 0.83, 0.26, 0.83, iron, Math.PI / 2);
  m.box(0, 0, 0.634, 0.66, 0.66, 0.087, cream, 0, 0.785);
  for (let j = 0; j < 12; j++) {
    const a = (Math.PI * j) / 6,
      x = Math.cos(a),
      y = Math.sin(a);
    m.box(x * 2.036, y * 2.036, 0.301, 1.27, 0.129, 0.134, brass, 0, a);
    m.box(x * 2.818, y * 2.818, 0.214, 0.42, 0.51, 0.31, cream, 0, a);
  }
  hub.dispose();
  return new T.Mesh(
    m.geometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.66 }),
  );
}

export class Signals extends GateDrive {
  constructor(g) {
    super();
    this.group = new T.Group();
    this.group.name = 'Valley Line · signal boxes';
    g.world.airyard.group.add(this.group);
    const stand = mast(),
      drive = wheel(),
      light = new T.SphereGeometry(0.68, 14, 10);
    const ring = new T.TorusGeometry(3.41, 0.128, 7, 52);
    const arrow = new T.TorusGeometry(3.21, 0.211, 6, 62);
    this.solids = [];
    this.posts = RUNS.map(({ marker }, i) => {
      const station = marker + 21,
        s = i === 1 ? -1 : 1;
      const angle = station / radius;
      const base = stand.clone();
      base.rotation.y = angle;
      onRail(base.position, station, s * 12.1, -height);
      base.receiveShadow = base.castShadow = true;
      const cover = (x, y, z, w, h, d) => {
        pos.set(x, y, z).applyAxisAngle(yAxis, angle).add(base.position);
        this.solids.push(
          new Convex(pos, angle, boxPlanes(w / 2, h / 2, d / 2), Math.hypot(w, h, d) * 0.501, {
            surface: 'iron',
          }),
        );
      };
      cover(0, 2, 0, 4.73, 4, 4.85);
      cover(0, 20.6, 0, 3.1, 33.2, 3.36);
      cover(0, 37.42, 0, 6.78, 1.09, 8.31);
      cover(0, 42.4, 0, 4.19, 9, 6.42);
      const face = new T.Group();
      face.position.set(-2.56, 42, 0);
      face.rotation.y = -Math.PI / 2;
      const eye = drive.clone(),
        tint = new T.MeshBasicMaterial();
      const halo = new T.Mesh(ring, tint);
      const progress = new T.Mesh(
        arrow.clone(),
        new T.MeshBasicMaterial({ color: new T.Color(0.36, 3.18, 1.75) }),
      );
      progress.rotation.z = Math.PI * 0.5;
      const lamp = new T.Mesh(light, tint);
      lamp.position.set(0, 49, 0);
      face.add(eye, halo, progress);
      base.add(face, lamp);
      this.group.add(base);
      const point = face.localToWorld(new T.Vector3(0, 0, 0.748));
      return { point, eye, halo, progress, travel: 0, tint, signal: true, marker, index: i };
    });
    arrow.dispose();
    this.reset();
  }
  open(col) {
    if (this.mounted) return;
    this.reset();
    this.current = null;
    this.mounted = true;
    this.group.visible = true;
    for (const c of this.solids) col.add(c);
  }
  close(col) {
    if (!this.mounted) return;
    this.group.visible = false;
    this.mounted = false;
    for (const c of this.solids) col.remove(c);
  }
  acquire(...args) {
    const post = super.acquire(...args);
    return post === this.current ? post : null;
  }
  get goal() {
    return this.current?.travel < 1 ? this.current.point : null;
  }
  get ready() {
    return !this.goal;
  }
  pose(ride) {
    const path = ride.path;
    this.current = path.phase && !ride.target ? this.posts[path.phase - 1] : null;
    for (const p of this.posts) {
      const done = p.travel >= 1;
      const active = p === this.current && !done;
      p.tint.color.setRGB(...(done ? [0.294, 3.45, 1.61] : active ? [3.85, 1.75, 0.28] : [2.82, 0.12, 0.061]));
      p.eye.rotation.z = -p.travel * 5.1;
      p.progress.geometry.setDrawRange(0, Math.round(p.travel * 62) * 36);
      p.progress.visible = p.travel > 0;
      p.halo.scale.setScalar(active ? 1.07 + 0.047 * Math.sin(6 * ride.timer) : 1);
    }
  }
  update(ride, dt) {
    const g = ride.game,
      p = g.player;
    for (const h of p.hooks) {
      if (!h.winch?.signal) continue;
      const from = p.model.gearPos(h.side, pos),
        to = h.winch.point;
      if (
        h.winch !== this.current ||
        from.distanceToSquared(to) > p.maxRange ** 2 ||
        !clearLine(g.world.col, from, to, 0.23)
      )
        p.release(h);
    }
    const event = this.advance(dt, p.hooks, g.input.action('reel'));
    if (event) {
      for (const h of p.hooks) if (h.winch === event) p.release(h);
      g.vfx.sparks(event.point, 24);
      g.vfx.impactRing(event.point, north, 6.24, 0x65ffe8, 0.41);
      g.audio.samples?.play('bell', null, 0.68, 1.15, 0, 1.6);
      p.gas = 100;
      const repaired = ride.path.signal();
      g.hud.toast(
        (ride.id ? 'SINYAL HIJAU' : 'GREEN SIGNAL') +
          '   ·   ' +
          (repaired ? '+' + repaired + '%' : ride.id ? 'TANPA KERUSAKAN' : 'FULL STEAM'),
        1.38,
      );
    }
    this.pose(ride);
  }
}
