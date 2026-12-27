import * as T from 'three';
import { PlayerModel } from '../playerModel.js';
import { placeHand } from '../entities/reach.js';
import { lines } from '../dialogue.js';
import { bakery, workbench } from './set.js';
import { jaw } from './mouth.js';
import { whiskers } from './whiskers.js';

const enter = [
  ['watchW', 'IV  ·  BASTION UNDER SIEGE'],
  ['watchE', 'GARRAN  ·  BELL KEEPER'],
  ['farBell', 'LAST WINTER'],
  ['brassGun', 'THE NIGHT BELL'],
  ['lineHold', 'THE SOUTH ROAD'],
];
const home = [
  ['allQuiet', 'AFTER THE LAST SHOT'],
  ['rainBell', 'THE BAKERY'],
  ['replyBell', 'THREE SHORT TAPS'],
  ['bakerBell', 'TIME TO GO HOME'],
];
const { smootherstep: ease, damp } = T.MathUtils;
const face = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
const apex = new T.Vector3(),
  eye = new T.Vector3(),
  target = new T.Vector3();
const wrist = new T.Vector3(),
  tip = new T.Vector3();
const pause = 1.97;
const bell = 0.83;
const taps = [10.18, 10.57, 10.95];
const wave = (time, at, width) => Math.exp(-(((time - at) / width) ** 2));
const alley = (world) => {
  // Use an intact front close to the main street. During the end shot a
  // house that fell in combat must never rise again around this window.
  let site = null,
    best = Infinity;
  for (const h of world.houses) {
    if (h.dead || h.z > 207 || h.z < 61 || h.h < 6 || h.w < 7.15) continue;
    const cost = Math.hypot(h.x + 25, h.z - 194);
    if (cost < best) {
      site = h;
      best = cost;
    }
  }
  return site;
};

export class NightBell {
  constructor(g, line) {
    this.line = line;
    this.g = g;
    this.bench = workbench(line.mats);
    this.store = bakery(line.mats);
    line.group.add(this.bench.group, this.store.group);
    this.garran = new PlayerModel(
      line.group,
      {
        hairStyle: 'undercut',
        hairColor: '#a3a198',
        eyeColor: '#6c878d',
        skinTone: '#c08869',
        capeStyle: 'royal',
        jacketColor: '#28516b',
        scarfColor: '#ba4724',
        rigFinish: 'gold',
      },
      { performer: true, sheathed: true },
    );
    this.beard = whiskers(this.garran);
    this.rest = { showcase: true, vel: new T.Vector3(-1.63, 0, 1.1), blade: 0, spears: 0 };
  }
  begin(end) {
    this.end = end;
    const g = this.g;
    const post = (this.post = this.line.posts.find((p) => p.hp > 0) ?? this.line.posts[0]);
    const x = post.pos.x;
    const deck = this.bench.group;
    deck.position.copy(post.pos).x -= Math.sign(x) * 2.88;
    deck.position.z -= 0.235;
    deck.rotation.y = Math.PI;
    deck.visible = true;
    deck.updateMatrixWorld(true);
    const c = post.cannon;
    c.yaw = c.root.rotation.y = Math.PI;
    c.tube.position.z = c.recoil = c.barrel.rotation.x = 0;
    c.gunner.root.visible = false;
    const street = this.store.group;
    const house = alley(g.world);
    if (house) {
      street.rotation.y = house.yaw;
      street.position.set(house.x, 0, house.z);
      street.translateZ(house.d * 0.5 + 0.295);
    } else {
      street.position.set(0, 0, 188);
      street.rotation.y = 0;
    }
    street.visible = true;
    street.updateMatrixWorld(true);
    this.duration = end ? 16.93 : 19.06;
    this.cuts = end ? [3.39, 6.938, 10.985, 12.71] : [3.93, 8.35, 11.613, 14.78, 16.92];
    this.caps = this.captions = (end ? home : enter).map(([key, title], i) => {
      const line = lines.get(key);
      const start = line.start - (end ? 59.55 : 0) + (end && i > 0 ? pause : 0);
      return [start, start + line.duration, title, key];
    });
    g.started = false;
    g.squad.reset(false);
    g.player.model.setVisible(false);
    g.player.vel.setScalar(0);
    if (g.cannon.mounted) g.cannon.dismount();
    g.cannon.reset();
    g.clearBoulders();
    g.vfx.flareTime = 0;
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    this.line.sync(0);
    for (const p of this.line.posts) p.marker.visible = false;
    this.garran.resetPose();
    this.garran.setVisible(true);
    this.garran.head.visible = true;
    this.open = 0;
    this.last = -0.01;
    this.pose(0, 0.034);
    return this;
  }
  stop() {
    this.bench.group.visible = this.store.group.visible = false;
    this.garran.setVisible(false);
    this.post.cannon.gunner.root.visible = true;
    this.g.player.model.setVisible(true);
    this.g.vfx.light.intensity = 0;
    this.focus = 0;
    this.line.sync(0);
  }
  dispose() {
    this.stop();
  }
  frame(t, dt) {
    this.pose(t, dt);
  }
  pose(t, dt) {
    const g = this.g,
      end = this.end,
      desk = this.bench,
      store = this.store;
    const a = this.garran,
      bench = desk.group;
    const cue = (time, volume, offset, d) => {
      if (this.last < time && time <= t) g.audio.samples?.play('knocks', null, volume, 1, offset, d);
    };
    if (!end) cue(bell - 0.055, 0.88, 0.04, 3.53);
    else {
      cue(3.72, 0.96, 4.98, 1.73);
      cue(10.08, 0.86, 9.09, 1.63);
    }
    this.last = t;
    // Light travels across the windows on the first three taps. The
    // operator taps the old bronze in reply later in the same shot.
    let bloom = 0;
    for (let j = 0; j < 3; j++) bloom += wave(t, 3.767 + j * 0.38, 0.102);
    const reply = end ? 0.24 + 1.04 * ease(t, 3.64, 4.72) + 1.4 * bloom : 1;
    store.halo.material.opacity = 0.45 * reply;
    store.core.material.color.setRGB(5.4 * reply, 1.63 * reply, 0.41 * reply);
    const l = g.vfx.light;
    desk.lamp.getWorldPosition(l.position);
    l.position.y += 0.235;
    l.distance = 5.37;
    l.intensity = 1.58 + 0.1 * Math.sin(12 * t) + 0.07 * Math.cos(7.4 * t);
    l.color.setHex(0xffb66f);
    if (end ? t >= 3.39 && t < 6.938 : t >= 8.35 && t < 11.613) {
      store.group.localToWorld(l.position.set(0, 1.96, 0.64));
      l.color.setHex(0xffb969);
      l.distance = 3.2;
      l.intensity = reply * 2.75;
    } else if (!end && t >= 11.613 && t < 14.78) {
      l.position.copy(this.post.deck.pool);
      l.intensity = 26;
      l.distance = 8;
    }
    desk.halo.scale.setScalar(0.81 + 0.06 * Math.cos(12 * t));
    const look = end
      ? ease(t, 1.96, 3.45) - ease(t, 7.82, 8.97) + ease(t, 11.25, 12.77)
      : ease(t, 6.95, 8.62) - ease(t, 10.62, 11.94);
    const smile = end ? ease(t, 10.45, 14.16) : ease(t, 11.61, 13.28) - ease(t, 13.84, 15.4);
    const down = end ? ease(t, 7.5, 8.71) - ease(t, 11.1, 12.53) : 1 - ease(t, 1.1, 3.72);
    const armed = end ? ease(t, 7.18, 9.53) - ease(t, 11.26, 13.41) : 1 - ease(t, 1.74, 3.51);
    let tap = end ? 0 : wave(t, bell, 0.098);
    if (end) for (const q of taps) tap += wave(t, q, 0.092);
    const pivot = end ? -0.74 : 0.95;
    const gaze = pivot * look + (1 - look) * 0.08 + 0.095 * Math.sin(t * 2.18);
    const breath = 0.012 * Math.sin(t * 2.5);
    const blink =
      (1 - Math.max(0, Math.cos(t * 1.77 - 1.52)) ** 246) * (1 - Math.max(0, Math.cos(t * 1.196 + 1)) ** 240);
    const sample = end ? (t < 3.55 ? t + 59.55 : t < 5.42 ? 63.025 : t + 59.55 - pause) : t;
    this.open = damp(this.open, jaw(sample), 34, dt);
    bench.localToWorld(apex.set(0.04 * down, 0.922, -0.452 + 0.026 * tap));
    a.update(dt, apex, face, this.rest);
    a.spine.rotation.set(0.13 + 0.138 * down + 0.054 * tap + breath, 0.15 * gaze, -0.061 * down + 0.023 * look);
    a.head.rotation.set(
      0.415 * down - 0.117 + 0.094 * smile - 0.042 * this.open + breath,
      0.439 * gaze,
      0.067 * gaze - 0.068 * smile,
    );
    a.eyes.set(
      1.45 * gaze + 0.174 * Math.sin(t * 4.47),
      0.35 - 2.45 * down,
      blink * (0.92 - 0.124 * smile - 0.083 * down),
      0.08 + 0.27 * smile,
    );
    a.say(this.open, -0.27 + 0.72 * smile, 0.14 + 0.11 * Math.sin(t * 14.84));
    this.beard.position.y = -0.003 * this.open;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      a.brows[i].rotation.z = s * (0.096 - 0.153 * smile - 0.084 * down);
      a.brows[i].position.y = 0.115 + 0.003 * this.open + 0.005 * smile;
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(-0.29, 0, s * 0.12);
      a.el[i].rotation.set(-0.9, 0, 0);
      a.hand[i].rotation.set(-0.14, 0, 0);
      a.gloves[i](0, i ? 0.86 : 0.19, t);
    }
    a.root.updateMatrixWorld(true);
    // Grip is 5 cm above the pommel. Pivot towards the bell along +Z.
    const hammer = desk.hammer;
    const angle = 0.19 + 0.736 * tap - 0.17 * (1 - armed);
    hammer.position.set(0.244, 1.079 + 0.049 * armed, -0.253 - 0.009 * tap);
    desk.glint.material.opacity = 0.17 + 0.73 * tap;
    hammer.rotation.set(angle, 0, -0.134 * (1 - armed));
    hammer.localToWorld(wrist.set(0.023, 0.075, -0.05));
    tip.set(0, -0.23, -0.97);
    placeHand(a, 1, 1, wrist, tip, Math.PI);
    bench.localToWorld(wrist.set(-0.191, 1.135, -0.169 + 0.043 * smile));
    tip.set(0.27, -0.72, -0.69);
    placeHand(a, 0, 1, wrist, tip, Math.PI);
  }
  camera(cam, t) {
    const bench = this.bench.group,
      store = this.store.group,
      post = this.post;
    const frame = (xyz, look, fov, depth = 0) => {
      cam.position.copy(xyz);
      cam.lookAt(look);
      this.g.cam.fovOverride = fov;
      this.focus = depth ? eye.distanceTo(look) - depth : 0;
    };
    const here = (root, x, y, z, u, v, w, fov, depth = 0.05) => {
      root.localToWorld(eye.set(x, y, z));
      root.localToWorld(target.set(u, v, w));
      frame(eye, target, fov, depth);
    };
    const close = (theta, d, h, pan, fov) => {
      this.garran.head.getWorldPosition(target);
      target.y += 0.059;
      target.x += pan;
      eye.copy(target);
      eye.z -= Math.cos(theta) * d;
      eye.x -= Math.sin(theta) * d + pan;
      eye.y += h;
      frame(eye, target, fov, 0.08);
    };
    if (!this.end) {
      if (t < 3.93) {
        const k = ease(t, 0, 3.93);
        here(
          bench,
          1.041 + 0.12 * k,
          1.363 + 0.157 * k,
          0.009 + 0.38 * k,
          0.216,
          1.329 + 0.05 * k,
          -0.096 - 0.013 * k,
          35,
        );
      } else if (t < 8.35) {
        const k = ease(t, 3.93, 8.35);
        close(0.74 - 0.63 * k, 1.17 - 0.23 * k, -0.068 + 0.15 * k, 0.054, 35);
      } else if (t < 11.613) {
        const k = ease(t, 8.35, 11.613);
        here(store, -1.74 + 1.38 * k, 3.19 - 0.771 * k, 6.27 - 0.54 * k, 0, 2.72 - 0.37 * k, 0.42, 46, 0.07);
      } else if (t < 14.78) {
        const k = ease(t, 11.613, 14.78);
        here(post.cannon.root, 1.98 + 0.53 * k, 1.66 + 0.33 * k, 4.35 - 1.62 * k, 0.214, 1.19, 1.04, 43);
      } else if (t < 16.92) close(-0.26 + 0.23 * ease(t, 14.78, 16.92), 1.25, 0.025, -0.061, 39);
      else {
        const k = ease(t, 16.92, 19.06);
        here(post.cannon.root, -4.62 - 3.49 * k, 3.87 + 3.04 * k, 7.45 + 6.8 * k, -0.88, 1.42, -0.21, 49, 0);
      }
    } else if (t < 3.39) {
      const k = ease(t, 0, 3.39);
      close(0.2 - 0.46 * k, 1.43 - 0.194 * k, -0.046, 0.077, 36);
    } else if (t < 6.938) {
      const k = ease(t, 3.39, 6.938);
      here(store, -0.92 + 0.74 * k, 1.69 - 0.17 * k, 2.27 - 0.35 * k, -0.126, 1.42, 0.63, 41, 0.033);
    } else if (t < 10.985) {
      const k = ease(t, 6.938, 10.985);
      here(bench, 0.957 - 0.05 * k, 1.671 - 0.268 * k, 0.21 - 0.18 * k, 0.183, 1.508 - 0.207 * k, -0.106, 38);
    } else if (t < 12.71) {
      here(bench, -0.552, 1.651, 0.899, 0.013, 1.532, -0.177, 39);
    } else {
      const k = ease(t, 12.71, 16.93);
      close(-0.185 + 0.292 * k, 1.07 - 0.284 * k, 0.053 - 0.071 * k, -0.054, 36);
    }
  }
}
