import * as T from 'three';
import { traveler } from '../entities/crossing.js';
import { GateDrive } from '../winches.js';
import { mulberry32 } from '../util.js';
import { clearLine } from '../physics/orbit.ts';
import { towerDecks } from './layout.js';
import {
  assemble,
  hinge,
  steel,
  brass,
  brassDark,
  blue,
  pearl,
  night,
  wine,
  iron,
  gild,
} from './ironwork.js';

const v = (...p) => new T.Vector3(...p);
const from = v(),
  up = v(0, 1, 0);
const { smootherstep: fade } = T.MathUtils;
const TAU = 2 * Math.PI;

function gate(mats) {
  const frame = new T.Group();
  assemble(frame, mats, (a, l) => {
    a.box(0, 1.7, 3.04, 5.12, 3.4, 0.74, iron);
    a.box(0, 1.63, 3.48, 3.26, 3.26, 0.14, night);
    a.plate(0, 3.41, 3.91, 6.16, 0.18, 2.67, blue);
    a.box(0, 3.62, 4.15, 6.64, 0.24, 2.69, steel);
    for (const s of [-1, 1]) {
      a.plate(s * 2, 1.51, 3.55, 0.65, 3.22, 0.78, blue);
      a.box(s * 2, 0.37, 3.61, 0.88, 0.75, 0.85, steel);
      a.box(s * 2, 2.91, 3.61, 0.88, 0.34, 0.85, brass);
      a.box(s * 2, 2.48, 3.92, 0.24, 0.54, 0.21, gild);
      l.box(s * 2, 2.47, 4.07, 0.21, 0.46, 0.13, pearl);
    }
    a.box(4.73, 3.84, 4.61, 0.14, 7.68, 0.14, steel);
    a.box(4.73, 7.18, 5.74, 0.18, 0.18, 3.27, iron);
    a.box(4.73, 6.76, 7.04, 0.12, 0.86, 0.12, brass);
    a.box(4.73, 6.33, 5.48, 0.22, 0.21, 2.22, iron, 0.65);
    a.disc(4.73, 4.83, 7, 1.99, 0.61, brassDark);
    a.disc(4.73, 4.83, 7.31, 1.72, 0.14, blue);
    a.ring(4.73, 4.83, 7.37, 1.49, brass);
    for (let j = 0; j < 10; j++)
      a.bead(
        4.73 + 1.79 * Math.sin(0.2 * j * Math.PI),
        4.83 + 1.79 * Math.cos(0.2 * j * Math.PI),
        7.32,
        0.088,
        gild,
      );
  });
  return frame;
}
function shutter(mats) {
  const shutter = new T.Group();
  assemble(shutter, mats, (a) => {
    a.plate(0, 1.58, 3.67, 1.64, 3.14, 0.157, wine);
    for (const y of [0.42, 1.96, 2.82]) {
      a.box(0, y, 3.756, 1.64, 0.14, 0.086, brassDark);
      for (const s of [-1, 1]) a.bead(s * 0.547, y, 3.802, 0.041, gild);
    }
    a.plate(0, 2.46, 3.76, 0.65, 0.55, 0.092, iron);
    for (let k = 0; k < 5; k++) a.box(0.12 * (k - 2), 2.46, 3.842, 0.038, 0.51, 0.052, brass);
  });
  return shutter;
}
function crank(mats) {
  const wheel = new T.Group();
  assemble(wheel, mats, (a, l) => {
    a.ring(0, 0, 0, 1.318, gild);
    a.face(8, 0, 0, 0, 0.77, 0.13, 1.19, 0.24, brass);
    a.face(8, 0, 0, 0, 1.46, 0.21, 0.32, 0.32, pearl);
    a.disc(0, 0, 0.14, 0.428, 0.68, steel);
    a.disc(0, 0, 0.42, 0.31, 0.22, brass);
    l.disc(0, 0, 0.57, 0.24, 0.16, pearl);
  });
  return wheel;
}

function shepherd(post, t) {
  const elapsed = post.released === null ? 0 : t - post.released;
  const done = post.travel === 1;
  const lift = done ? fade(elapsed, 0, 0.57) : 0;
  const wave = Math.sin(t * 5 + post.index);
  const { actor } = post;
  const a = done ? Math.max(0, elapsed - 0.31) : 0;
  actor.root.visible = a < 2.18;
  for (let i = 0; i < 2; i++) {
    const sign = i ? 1 : -1;
    post.doors[i].position.x = sign * (0.82 + 1.58 * lift);
    if (!actor.root.visible) continue;
    const stride = Math.sin(a * 10.4) * sign;
    actor.legs[i].rotation.x = done ? -0.29 + 0.91 * stride : -0.09;
    actor.knees[i].rotation.x = done ? 0.4 + 0.85 * Math.max(0, Math.cos(10.4 * a) * sign) : 0.19;
    actor.feet[i].rotation.x = done ? -0.07 - 0.46 * stride : 0;
    actor.arms[i].rotation.set(
      done ? -0.19 - stride * 0.81 : -0.2,
      0,
      sign * (done ? 0.27 : i ? 0.13 : 2.56 + 0.44 * wave),
    );
    actor.elbows[i].rotation.x = done ? -1.12 : -0.33;
  }
  if (!actor.root.visible) return;
  actor.root.position.set(3.68 * (1 - fade(a, 0, 1.67)), 0, 12.63 - a * 4.33);
  actor.root.rotation.y = fade(a, 0, 0.31) * (Math.PI + 0.47 * (1 - fade(a, 1.11, 1.85)));
  actor.hips.position.y = 0.86 - 0.048 * Math.sin(a * 10.4) ** 2;
  actor.chest.rotation.x = done ? 0.27 : 0.055 * Math.sin(t * 2);
  actor.head.rotation.x = done ? -0.15 : -0.28 + 0.11 * wave;
  actor.head.rotation.y = done ? 0 : 0.24 * Math.sin(t * 1.77 + post.index);
}

export class Refuge extends GateDrive {
  constructor(ride) {
    super();
    this.ride = ride;
    const mats = ride.machine.mats;
    const group = (this.group = new T.Group());
    group.name = 'Carillon · shelter doors';
    ride.game.world.spires.group.add(group);
    const frame = gate(mats),
      leaf = shutter(mats),
      wheel = crank(mats);
    const rim = new T.TorusGeometry(2.32, 0.145, 6, 56);
    const rng = mulberry32(73571);
    this.posts = towerDecks.map(({ x, z, deck, yaw }, index) => {
      const base = frame.clone();
      group.add(base);
      base.position.set(x, deck, z);
      base.rotation.y = yaw;
      const actor = traveler([3, 4, 5, 7, 9, 10, 12, 13][index], rng);
      const doors = [leaf.clone(), leaf.clone()];
      base.add(...doors, actor.root);
      const hub = hinge(base, 4.73, 4.83, 7.56);
      const winch = wheel.clone();
      const mat = new T.MeshBasicMaterial({ color: new T.Color(0.061, 2.24, 3.27) });
      const halo = new T.Mesh(rim, mat);
      const progress = new T.Mesh(
        new T.TorusGeometry(2.49, 0.178, 7, 48),
        new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.14, 0.37) }),
      );
      progress.rotation.z = Math.PI / 2;
      hub.add(winch, halo, progress);
      const point = hub.localToWorld(v(0, 0, 0.67));
      return {
        index,
        point,
        base,
        actor,
        doors,
        winch,
        halo,
        progress,
        travel: 0,
        released: null,
        refuge: true,
      };
    });
    group.visible = false;
  }
  open() {
    this.reset();
    this.group.visible = true;
    this.restore();
  }
  restore() {
    const { path } = this.ride;
    this.count = path.sheltered;
    this.hint = null;
    for (const post of this.posts) {
      post.travel = path.isSafe(post.index) ? 1 : 0;
      post.released = post.travel === 1 ? -10 : null;
    }
    this.priority = this.posts.find((p) => p.travel < 1);
    this.pose();
  }
  close() {
    this.group.visible = false;
    this.link = this.hint = null;
  }
  acquire(from, eye, heading, col, range) {
    const post = super.acquire(from, eye, heading, col, range);
    if (!post) return null;
    // Keep a deliberate shot on the walker from passing to a nearby wheel.
    const d = post.point.distanceTo(eye);
    return (post.point.x - eye.x) * heading.x +
      (post.point.y - eye.y) * heading.y +
      (post.point.z - eye.z) * heading.z >
      d * 0.982
      ? post
      : null;
  }
  pose() {
    const { timer, game: g } = this.ride;
    for (const p of this.posts) {
      const done = p.travel >= 1;
      p.halo.material.color.setRGB(...(done ? [0.09, 2.55, 0.95] : [0.061, 2.24, 3.27]));
      p.halo.scale.setScalar(done ? 0.76 : 1 + 0.066 * Math.sin(4 * timer + p.index));
      p.winch.rotation.z = p.travel * TAU * 1.12;
      p.progress.visible = !done && p.travel > 0;
      if (p.progress.visible) p.progress.geometry.setDrawRange(0, Math.round(p.travel * 48) * 42);
      const near = p.point.distanceToSquared(g.cam.camera.position) < 125 * 125;
      if (near || p.released === null || (done && p.actor.root.visible)) shepherd(p, timer);
      p.actor.root.visible = near && (!done || timer - p.released < 2.49);
    }
  }
  update(dt) {
    const { game: g, path, timer, id } = this.ride,
      p = g.player;
    for (const h of p.hooks) {
      const w = h.winch;
      if (!w?.refuge) continue;
      if (
        w.travel >= 1 ||
        h.path.count ||
        h.tip.distanceToSquared(p.pos) > p.maxRange ** 2 ||
        !clearLine(g.world.col, p.model.gearPos(h.side, from), w.point, 0.16)
      )
        p.release(h);
    }
    const door = this.advance(dt, p.hooks, g.input.action('reel'));
    this.hint =
      this.link ||
      (!p.run.target &&
        !p.lock &&
        this.acquire(p.pos, g.cam.camera.position, g.cam.forward, g.world.col, p.maxRange));
    if (door) {
      door.released = timer;
      for (const h of p.hooks) if (h.winch === door) p.release(h);
      const net = path.shelter(door.index);
      p.gas = 100;
      p.dashCD = this.ride.lift.cooldown = 0;
      p.hp = Math.min(100, p.hp + 14);
      g.vfx.impactRing(door.point, up, 8.71, 0x69ffed, 0.43);
      g.vfx.sparks(door.point, 24);
      g.audio.samples?.play('bell', null, 0.66, 1.1 + door.index * 0.055, 0, 2.1);
      g.hud.toast(
        (id ? 'MENARA AMAN' : 'TOWER SAFE') +
          ' · ' +
          path.sheltered +
          '/8<br><span>' +
          (net ? (id ? 'Bukit +' : 'Hill +') + net + '%' : id ? 'Gas penuh' : 'Full gas') +
          '</span>',
        1.36,
      );
    }
    this.pose();
  }
}
