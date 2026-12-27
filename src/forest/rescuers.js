import * as T from 'three';
import { Masonry } from '../district.js';
import { PlayerModel } from '../playerModel.js';
import { Ribbon } from '../particles.js';
import { glowSprite } from '../textures.js';
import { finderPose, reserveFlight, vaultTime } from './pursuit.js';

const V = T.Vector3,
  tau = 2 * Math.PI;
const zAxis = new V(0, 0, 1),
  up = new V(0, 1, 0);
const orange = 0xffab2d,
  steel = 0x374664,
  brass = 0xd69b43,
  ivory = 0xffefbf;
const wrist = new V(),
  hook = new V(),
  tow = new V(),
  along = new V(),
  temp = new V();
const poses = [
  {
    hairStyle: 'ponytail',
    hairColor: '#38252a',
    jacketColor: '#83472f',
    scarfColor: '#f15b21',
    capeStyle: 'survey',
    bladeAura: '#fff4ae',
  },
  {
    hairStyle: 'scout',
    hairColor: '#c28a4a',
    jacketColor: '#153d4d',
    scarfColor: '#63e1e6',
    capeStyle: 'survey',
    bladeAura: '#58ff9a',
  },
];

function reel() {
  const parts = new Masonry();
  const wheel = new T.CylinderGeometry(1, 1, 1, 18);
  const rim = new T.TorusGeometry(1, 0.092, 6, 28);
  const right = Math.PI / 2;
  parts.piece(wheel, 0, 0, 0, 0.456, 0.34, 0.456, steel, right);
  parts.piece(wheel, 0, 0, 0.23, 0.315, 0.17, 0.315, brass, right);
  parts.piece(wheel, 0, 0, -0.23, 0.315, 0.17, 0.315, brass, right);
  for (const sign of [-1, 1]) {
    parts.piece(rim, 0, 0, sign * 0.16, 0.412, 0.412, 0.412, ivory);
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6;
      parts.box(0.355 * Math.cos(a), 0.355 * Math.sin(a), sign * 0.19, 0.052, 0.049, 0.073, steel, 0, a);
    }
    parts.box(0, 0, sign * 0.351, 0.26, 0.26, 0.08, steel, 0, Math.PI / 4);
    parts.box(0, 0, sign * 0.4, 0.176, 0.176, 0.044, ivory, 0, Math.PI / 4);
  }
  wheel.dispose();
  rim.dispose();
  return new T.Mesh(
    parts.geometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.56 }),
  );
}
function wire(g, parent, n, hot = false) {
  const cord = new Ribbon(parent, n, {
    steel: true,
    color: hot ? 0xffdc78 : 0x9f9b82,
    color2: hot ? 0x9b3621 : 0x2a241c,
    fog: g.scene.fog,
  });
  const pts = Array.from({ length: n }, () => new V());
  return {
    hide: () => cord.hide(),
    draw(from, to, slack, width, time) {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const p = pts[i].lerpVectors(from, to, u);
        p.y -= 4 * u * (1 - u) * slack;
      }
      cord.mat.uniforms.uPhase.value = time % 1;
      cord.set(pts, g.cam.camera.position, width, 0.98);
    },
  };
}

function lamp(parent, color, size) {
  const mat = new T.SpriteMaterial({
    map: glowSprite(),
    color,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const sprite = new T.Sprite(mat);
  sprite.scale.setScalar(size);
  parent.add(sprite);
  return sprite;
}

// All interaction geometry is in world units. Gold guides face the player
// while the ratchet and the suspension rope keep their physical orientation.
class Clasp {
  constructor(group, game, large = false) {
    this.body = new T.Group();
    this.body.name = large ? 'Road snare · capstan' : 'Emergency release';
    this.ring = new T.Group();
    this.tint = new T.MeshBasicMaterial({ color: new T.Color(3.32, 1.68, 0.15), side: T.DoubleSide });
    const r = large ? 3.35 : 2.09;
    this.r = r;
    this.wheel = reel();
    this.wheel.scale.setScalar(large ? 4 : 1);
    const border = new T.Mesh(new T.RingGeometry(r, r + 0.075, 56), this.tint);
    const ticks = new Masonry();
    for (let i = 0; i < 4; i++) {
      const a = tau * i * 0.25;
      ticks.box(Math.cos(a) * (r + 0.026), Math.sin(a) * (r + 0.026), 0.03, 0.58, 0.118, 0.085, 0xffffda, 0, a);
    }
    const marks = new T.Mesh(ticks.geometry(), this.tint);
    const fill = new T.Mesh(
      new T.RingGeometry(r - 0.36, r - 0.106, 72, 1, Math.PI * 0.5),
      new T.MeshBasicMaterial({ color: new T.Color(0.15, 3.2, 1.47), side: T.DoubleSide }),
    );
    this.progress = fill;
    this.ring.add(border, marks, fill);
    this.body.add(this.wheel, this.ring);
    this.body.visible = false;
    group.add(this.body);
    this.halo = lamp(this.body, 0xffb637, large ? 6.42 : 2.9);
    this.game = game;
  }
  show(point, travel, time, active = true, green = false) {
    this.body.visible = true;
    this.body.position.copy(point);
    this.ring.visible = active;
    this.halo.visible = active || green;
    this.ring.quaternion.copy(this.game.cam.camera.quaternion);
    this.ring.scale.setScalar(1 + 0.059 * Math.sin(4.5 * time));
    this.progress.geometry.setDrawRange(0, 6 * Math.round(72 * travel));
    this.wheel.rotation.z = travel * tau;
    this.halo.material.opacity = active ? 0.62 + 0.21 * Math.cos(5 * time) : 0.56;
    this.halo.material.color.setHex(green ? 0x38ffc8 : orange);
    this.wheel.material.emissive.setHex(green ? 0x149575 : active ? 0x833902 : 0x110906);
  }
}

export class Castaway {
  constructor(g, group, anchor, index, landing) {
    this.game = g;
    this.anchor = anchor;
    this.landing = landing;
    this.index = index;
    this.pos = new V();
    this.vel = new V();
    this.orientation = new T.Quaternion();
    this.actor = new PlayerModel(group, poses[index], { lightweight: true, sheathed: true });
    this.clasp = new Clasp(group, g);
    this.main = wire(g, group, 8);
    this.belt = wire(g, group, 4);
    this.safety = wire(g, group, 10, true);
    this.smoke = 0;
    this.flare = lamp(group, 0xff3411, 4);
    this.flare.material.opacity = 0.42;
    const baton = new Masonry();
    const hilt = new T.CylinderGeometry(1, 1, 1, 10);
    baton.piece(hilt, 0, 0.052, 0, 0.024, 0.32, 0.024, 0xb91f0d);
    for (const h of [-0.089, 0.12, 0.198]) baton.piece(hilt, 0, h, 0, 0.028, 0.034, 0.028, brass);
    hilt.dispose();
    this.stick = new T.Mesh(
      baton.geometry(),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
    );
    group.add(this.stick);
    const core = new T.Mesh(
      new T.SphereGeometry(0.052, 8, 6),
      new T.MeshBasicMaterial({ color: new T.Color(2.73, 0.74, 0.047) }),
    );
    group.add(core);
    this.ember = core;
    this.post = { point: new V(), travel: 0, finder: true };
    this.start = new V();
    this.clear();
  }
  clear() {
    this.post.travel = 0;
    this.clock = -1;
    this.rest = 0;
    this.smoke = 0;
    this.actor.capeInit = false;
    this.hide();
  }
  hide() {
    this.actor.setVisible(false);
    this.clasp.body.visible = this.stick.visible = this.flare.visible = this.ember.visible = false;
    this.main.hide();
    this.belt.hide();
    this.safety.hide();
  }
  free() {
    this.clock = 0;
    this.start.copy(this.pos);
    this.vel.set(0, -3, 0);
  }
  settle() {
    this.clock = vaultTime;
    this.pos.copy(this.landing);
    this.vel.set(0, 0, 0);
    this.rest = 1;
    this.actor.resetPose();
  }
  show(t, incident, dt, enabled, film = false) {
    const g = this.game,
      i = this.index,
      held = this.clock < 0;
    if (this.clock >= vaultTime) {
      this.rest += dt;
      const distant = g.cam.camera.position.distanceToSquared(this.pos) > 32 * 32;
      if (distant && this.rest < 0.115) return;
      dt = Math.min(this.rest, 0.095);
      this.rest = 0;
    }
    if (held) {
      finderPose(this.pos, this.anchor, i, t, incident);
      this.vel.set(Math.cos(t), 0, 0);
      this.orientation.setFromAxisAngle(up, (i ? -1.57 : 1.92) + Math.sin(t) * 0.15);
      this.post.point.copy(this.pos).y += 2.43;
      this.clasp.show(this.post.point, this.post.travel, t, enabled && !film);
      this.main.draw(this.anchor, this.post.point, 0, 0.066, t);
    } else {
      this.clock += dt;
      const c = this.clock;
      this.vel.copy(this.pos);
      reserveFlight(this.pos, this.start, this.landing, c);
      this.vel.sub(this.pos).multiplyScalar(-1 / Math.max(0.001, dt));
      const direction = i ? 1 : -1;
      const roll = Math.sin(Math.PI * Math.max(0, Math.min(1, (c - 0.36) / (vaultTime - 0.36))));
      const away = 1 - T.MathUtils.smootherstep(c, vaultTime - 0.81, vaultTime);
      this.orientation.setFromAxisAngle(up, direction * ((i ? 2.16 : 1.84) * away - 0.89 * (1 - away)));
      this.orientation.multiply(spin.setFromAxisAngle(zAxis, -direction * roll * 0.88));
      this.clasp.body.visible = false;
      this.main.hide();
      this.belt.hide();
    }
    const model = this.actor;
    model.setVisible(true);
    model.update(dt, this.pos, this.orientation, {
      camera: g.cam.camera,
      quality: g.quality,
      speed: this.vel.length(),
      vel: this.vel,
      grounded: this.clock >= vaultTime,
      hooked: this.clock < vaultTime,
      pitch: 0,
      latVel: 0,
      fwdVel: 0,
      charge: 0,
      lookSwayX: 0,
      lookSwayY: 0,
      grabbed: false,
      slashT: -1,
      fp: false,
      blade: 0,
      spears: 0,
      suspended: held,
      call: t,
    });
    for (const blade of model.blades) blade.visible = false;
    if (held) {
      model.gearPos(1, hook);
      this.belt.draw(hook, this.post.point, 0.078, 0.045, t);
      this.safety.hide();
    } else if (this.clock > 0.22 && this.clock < 1.37) {
      const from = model.gearPos(-1, tow);
      hook.lerpVectors(from, this.anchor, Math.min(1, (this.clock - 0.22) * 6.35, (1.37 - this.clock) * 7.4));
      this.safety.draw(from, hook, 0.19, 0.052, t);
    } else this.safety.hide();
    const burning = held && (enabled || film);
    this.ember.visible = this.stick.visible = this.flare.visible = burning;
    if (!burning) return;
    wrist.set(0, -0.049, 0.012);
    model.hand[0].localToWorld(wrist);
    const axis = temp
      .set(-0.72, 0.79 + 0.09 * Math.sin(3 * t), 0.11)
      .normalize()
      .applyQuaternion(this.orientation);
    this.stick.position.copy(wrist);
    this.stick.quaternion.setFromUnitVectors(up, axis);
    wrist.addScaledVector(axis, 0.23);
    this.ember.position.copy(wrist);
    this.flare.position.copy(wrist);
    this.flare.scale.setScalar(1.33 + 0.11 * Math.sin(t * 16));
    this.smoke -= dt;
    if (this.smoke > 0) return;
    this.smoke = 0.081;
    const vel = along.set(Math.cos(4 * t) * 0.54 + 1.4, 3.55, 0.54 * Math.sin(t * 3));
    g.vfx.smoke.spawn(wrist, vel, {
      life: 2.62,
      size0: 0.28,
      size1: 3.76,
      color: scarlet,
      colorEnd: pink,
      alpha: 0.58,
      drag: 0.33,
      buoy: 1.54,
      fadeIn: 0.067,
    });
    if (Math.sin(t * 8) > 0.22) g.vfx.sparks(wrist, 2, 0xff6626);
  }
}

const scarlet = new T.Color(0xec3216),
  pink = new T.Color(0xff8471);
const spin = new T.Quaternion();

export class Snare {
  constructor(g, group, path) {
    this.game = g;
    this.path = path;
    this.wire = wire(g, group, 17, true);
    this.rope = wire(g, group, 6);
    this.reel = new Clasp(group, g, true);
    this.post = { point: path.wheel, travel: 0, finder: true };
    const angle = Math.atan2(path.wheel.x - path.a.x, path.wheel.z - path.a.z);
    this.reel.wheel.rotation.y = angle;
    const fittings = new Masonry();
    fittings.basis(path.a.x, path.a.z, angle);
    for (const y of [2.1, 11.65]) {
      fittings.box(0, y, 3.82, 3.92, 2.83, 1.54, 0x633623);
      for (const side of [-1, 1]) {
        fittings.box(side * 1.66, y, 4.61, 0.22, 3.13, 0.35, steel);
        fittings.box(0, y + side * 1.045, 4.64, 3.56, 0.126, 0.381, brass);
      }
    }
    const rail = new T.Mesh(
      fittings.geometry(),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61, metalness: 0.27 }),
    );
    rail.receiveShadow = rail.castShadow = true;
    group.add(rail);
    this.frame = rail;
    this.end = path.wheel.clone().setY(1.8);
    this.sprung = -1;
  }
  reset() {
    this.post.travel = 0;
    this.sprung = -1;
    this.reel.body.visible = false;
    this.wire.hide();
    this.rope.hide();
  }
  show(t, dt, active) {
    const p = this.path,
      tr = this.post.travel;
    this.reel.show(p.wheel, tr, t, active && !p.passed, tr === 1);
    if (p.passed && this.sprung < 0) this.sprung = 0;
    const k = this.sprung >= 0 ? Math.min(1, (this.sprung += dt * 2.6)) : 0;
    this.rope.draw(this.post.point, this.end, 0.015, 0.069, t);
    if (k >= 1) {
      this.wire.hide();
      return;
    }
    temp.lerpVectors(p.b, p.a, k * k);
    temp.y += Math.sin(k * Math.PI) * 2.87;
    this.wire.draw(p.a, temp, (1 - tr) * 2.36 + 0.04, 0.111 + 0.029 * tr, t);
  }
}
