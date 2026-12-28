import * as T from 'three';
import { PlayerModel } from '../playerModel.js';
import { lines } from '../dialogue.js';
import { placeHand } from '../entities/reach.js';
import { keepsakes } from './seam.js';
import { jaw } from './mouth.js';

const incoming = [
  ['seam', 'VI  ·  FIRST LIGHT'],
  ['wing', 'VEYA  ·  SIGNAL WARDEN'],
  ['coat', 'THE RED COAT'],
  ['familyDax', 'FAMILY'],
  ['finder', 'THE WIND ROAD'],
  ['torches', 'THE LIGHT WE OWE'],
];
const returnHome = [
  ['crossing', 'THE HIGH BRIDGE'],
  ['sister', 'THIRTY NAMES'],
  ['lead', 'AT THE FRONT'],
  ['lan', 'TESS'],
  ['allIn', 'EVERYONE'],
  ['marks', 'FROM DAX'],
  ['tied', 'A WIN'],
  ['shared', 'A DRAW'],
  ['homeward', 'HOME'],
];
const at = new T.Vector3(),
  wrist = new T.Vector3(),
  end = new T.Vector3(),
  direction = new T.Vector3(),
  eye = new T.Vector3();
const target = new T.Vector3(),
  body = new T.Quaternion(),
  rot = new T.Euler();
const { smootherstep: ease, damp, lerp } = T.MathUtils;
const pier = 27.65;
const east = Math.PI * 0.5;
const midpoint = 37.58;
const offset = 1.125;
const stop = 15.81;
const approach = [0.64, 3.46, 7.03, 10.86, 13.92, 16.82, 19.14, 22.67];
const gathering = [
  1.21, 3.62, 6.37, 11.63, 14.29, 15.64, 19.98, 22.05, 24.18, 25.91, 27.84, 29.3, 32.45, 34.31,
];
const scratch = [23.64, 26.42];
const local = (o, x, y, z, res) => o.localToWorld(res.set(x, y, z));

export class RedThread {
  constructor(g) {
    this.g = g;
    const course = g.engineers.signals.course;
    this.stage = keepsakes(course.parent, course.harness.mats);
    this.actor = new PlayerModel(
      this.stage.room,
      {
        hairStyle: 'ponytail',
        hairColor: '#4a251d',
        eyeColor: '#51837c',
        skinTone: '#deb08e',
        capeStyle: 'royal',
        jacketColor: '#215968',
        scarfColor: '#efb553',
        rigFinish: 'brasswing',
      },
      { performer: true, sheathed: true },
    );
    this.idle = { showcase: true, vel: new T.Vector3(0.58, 0, -2.5), blade: 0, spears: 0 };
  }
  begin(bridge) {
    const g = this.g;
    this.end = !!bridge;
    this.bridge = bridge;
    this.duration = this.end ? 35.81 : 25.49;
    this.cuts = this.end
      ? [3.87, 8.77, 12.99, 16.57, 20.54, 23.19, 24.88, 26.08, 27.83, 31.16, 33.14]
      : [3.95, 7.68, 12.49, 16.98, 20.91];
    this.caps = (this.end ? returnHome : incoming).map(([key, title]) => {
      const line = lines.get(key);
      const t = line.start - (this.end ? midpoint : 0);
      return [t, t + line.duration, title, key];
    });
    const { room, bench, reel, chisel } = this.stage;
    bench.group.visible = !this.end;
    reel.visible = chisel.visible = this.end;
    room.visible = true;
    room.rotation.y = this.end ? -east : 0.69;
    if (this.end) room.position.set(pier, 42.32, 580.02);
    else room.position.set(-40, 31.01, 453.31);
    room.updateMatrixWorld(true);
    g.started = false;
    g.player.vel.setScalar(0);
    g.player.model.setVisible(false);
    g.squad.reset(false);
    g.clearBoulders();
    g.cannon.reset();
    g.vfx.flareTime = 0;
    g.cam.trauma = g.cam.killCam = g.cam.execT = g.cam.hitJoltT = 0;
    this.actor.resetPose();
    this.actor.setVisible(true);
    this.actor.head.visible = true;
    this.sources = [];
    this.last = -0.05;
    this.talk = 0;
    this.pose(0, 0.033);
    return this;
  }
  stop() {
    this.actor.setVisible(false);
    this.stage.room.visible = false;
    this.g.player.model.setVisible(true);
    this.g.vfx.light.intensity = 0;
    this.focus = 0;
    for (const source of this.sources) source?.stop();
    this.sources.length = 0;
  }
  cue(t, when, at, dur, gain = 1, rate = 1) {
    if (this.last < when && t >= when)
      this.sources.push(this.g.audio.samples?.play('rigging', null, gain, rate, at, dur));
  }
  pose(t, dt) {
    const { end: after, actor: a, g } = this;
    const { room, bench } = this.stage;
    if (after) {
      for (const time of [0.07, 4.08, 8.25, 12.61, 16.75, 20.69, 25.47, 29.92, 33.62]) {
        this.cue(t, time, 16.3, 3.95, time < 14 ? 0.49 : 0.29, 1 + 0.086 * Math.cos(time * 2.1));
      }
      this.cue(t, scratch[0] - 0.09, 13.46, 1.08, 0.67);
      this.cue(t, scratch[1] - 0.12, 14.72, 1.24, 0.64, 0.954);
      this.cross(t);
    } else {
      this.cue(t, 2.88, 10.71, 1.63, 0.57);
      this.cue(t, 6.92, 0.21, 1.18, 0.29, 0.81);
      this.cue(t, 20.51, 5.21, 2.86, 0.49, 0.93);
      bench.sew(t);
    }
    this.last = t;
    const present = after ? ease(t, 19.86, 21.56) - ease(t, 30.02, 31.83) : 0;
    const reach = after ? ease(t, 12.71, 14.34) - ease(t, 15.39, 16.16) : 0;
    const embrace = after ? ease(t, 30.78, 32.78) : 0;
    const toBridge = after ? ease(t, 7.18, 12.75) : 0;
    const greeting = after ? ease(t, 13.02, 16.48) : 0;
    const view = after
      ? 0.25 * ease(t, 6.73, 8.52) - 0.25 * ease(t, 10.61, 13.93)
      : 0.86 * ease(t, 11.65, 13.24) - 0.72 * ease(t, 16.07, 17.62) + 0.26 * ease(t, 19.62, 20.96);
    const chin = after
      ? -0.14 +
        0.48 * ease(t, 14.68, 16.52) +
        0.44 * present -
        0.37 * ease(t, 23.64, 24.71) +
        0.37 * ease(t, 25.68, 26.35) -
        0.35 * embrace
      : 1 - ease(t, 3.49, 5.73) + 0.59 * ease(t, 7.25, 8.93) - 0.67 * ease(t, 11.27, 13.21);
    const smile = after
      ? 0.43 +
        0.28 * ease(t, 4.66, 6.82) +
        0.23 * ease(t, 9.61, 12.16) -
        0.54 * ease(t, 15.92, 17.97) +
        0.53 * ease(t, 23.92, 24.57)
      : 0.22 - 0.16 * ease(t, 4.33, 6.28) + 0.68 * ease(t, 12.25, 13.54) - 0.31 * ease(t, 18.6, 20.51);
    const nod = after
      ? 0.092 * Math.cos(6.2 * t) * ease(t, 23.74, 24.4) * (1 - ease(t, 25.3, 25.87))
      : 0.057 * Math.cos(5.71 * t) * (1 - ease(t, 5, 8));
    const breath = Math.sin(t * 3.11) * 0.012 + Math.cos(6.87 * t) * 0.006;
    const hug = after ? ease(t, 32.9, 34.18) : 0;
    this.talk = damp(this.talk, jaw(t + (after ? midpoint : 0)), 39, dt);
    this.idle.vel.set(1.04 + 0.63 * Math.sin(t * 3.1), 0, -2.12 - 0.97 * Math.sin(t * 1.23));
    body.setFromEuler(
      rot.set(0, after ? -0.19 + 0.21 * toBridge - 0.094 * greeting + 0.17 * hug : 0.17 * view, 0),
    );
    a.update(
      dt,
      at.set(
        after ? -0.072 * present + 0.165 * embrace : -0.067 * chin,
        0.932 - 0.063 * embrace,
        after ? 0.079 * present + 0.128 * greeting + 0.216 * embrace : -0.518 + 0.078 * chin,
      ),
      body,
      this.idle,
    );
    a.spine.rotation.set(
      0.093 + chin * 0.21 + breath + 0.14 * hug,
      (after ? -0.23 : 0.26) * view + 0.091 * reach,
      0.035 * reach - 0.054 * embrace,
    );
    a.head.rotation.set(
      -0.113 + chin * 0.456 + nod - 0.026 * this.talk + 0.143 * hug,
      (after ? -0.75 : 0.77) * view - 0.14 * embrace + 0.049 * Math.sin(t * 1.89),
      -0.084 * smile + 0.063 * chin + 0.21 * hug,
    );
    let blink = 1 - 0.951 * hug;
    for (const instant of after ? gathering : approach)
      blink *= 1 - 0.967 * Math.exp(-Math.pow((t - instant) / 0.068, 2));
    a.eyes.set(
      (after ? -1.19 : 1.91) * view + 0.1 * Math.cos(t * 2.11),
      0.17 - 1.94 * chin,
      blink * (1 - 0.15 * smile),
      0.1 + 0.23 * smile,
    );
    a.say(this.talk, -0.31 + smile * 1.14, 0.137 + 0.17 * Math.sin(13.8 * t));
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      a.brows[i].rotation.z = side * (0.081 - 0.165 * smile + 0.046 * reach);
      a.brows[i].position.y = 0.114 + 0.006 * smile + 0.008 * this.talk + 0.012 * reach;
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(-0.21, 0, side * 0.074);
      a.el[i].rotation.set(-0.49, 0, 0);
      a.hand[i].rotation.set(-0.23, 0, 0);
      a.gloves[i](0, after ? (i ? 0.23 : 0.51 - 0.29 * present) : 0.52, t);
    }
    a.root.updateMatrixWorld(true);
    if (after) this.offer(t, present, reach, embrace);
    else this.mend(t);
    const light = g.vfx.light;
    if (after) {
      local(room, 0.79, 2.22, 1.29, light.position);
      light.intensity = 1.06;
    } else {
      local(room, 0.62, 1.34, 0.064, light.position);
      light.intensity = 0.81 + 0.03 * Math.sin(t * 15.67);
      bench.desk.halo.scale.setScalar(0.85 + 0.052 * Math.sin(t * 7.51));
    }
    light.distance = 3.12;
    light.color.setHex(after ? 0xffd1a1 : 0xffbc75);
  }
  place(i, factor, x, y, z) {
    const room = this.stage.room;
    direction.set(x, y, z).applyQuaternion(room.quaternion);
    placeHand(this.actor, i, factor, wrist, direction, room.rotation.y);
  }
  mend(t) {
    const { bench, room } = this.stage;
    const saluting = ease(t, 12.88, 14.36) - ease(t, 18.71, 20.68);
    const turn = ease(t, 3.63, 5.13);
    const follow = ease(t, 5.7, 7.32) - ease(t, 9.14, 10.85);
    local(bench.tool, 0.145, 0.022, -0.069, wrist);
    local(room, -0.328, 1.112 + 0.104 * follow, -0.21, end);
    wrist.lerp(end, turn);
    this.place(0, 1, 0.9, -0.19, 0.43);
    local(bench.spool, 0.095, -0.026, -0.031, wrist);
    local(room, 0.381 + 0.116 * saluting, 1.194 + 0.356 * saluting, -0.24, end);
    wrist.lerp(end, ease(t, 11.92, 13.91));
    this.place(1, 1, -0.86 + 1.1 * saluting, 0.38 * saluting, 0.26 + 0.56 * saluting);
  }
  cross(t) {
    this.bridge.update(t);
    const actors = this.bridge.actors;
    const tess = actors[0],
      arrive = ease(t, 12, stop),
      hug = ease(t, 30.81, 33.53);
    // The travellers separate into two moving files so the sisters have
    // room to meet at the railing. The rest keep walking through the shot.
    for (let n = 1; n < actors.length; n++) {
      const a = actors[n];
      const bend =
        ease(a.root.position.x, pier - 13, pier - 4) * (1 - ease(a.root.position.x, pier + 4, pier + 12));
      a.root.position.z -= bend * (0.52 + 0.268 * (a.z + 1.47));
    }
    const slow = ease(t, 15.27, stop);
    const step = 1 - slow;
    // Integrate a linear deceleration over the last half step. The
    // walker arrives at the meeting point with zero forward velocity.
    const braking = 0.54,
      left = Math.max(0, stop - t);
    const speed = (pier - offset) / (stop - braking * 0.5);
    const walk = left > braking ? speed * t : pier - offset - (speed * left * left) / (2 * braking);
    const pace = ease(t, 12.76, 15.2);
    tess.root.position.x = walk + 0.149 * hug;
    tess.root.position.z = lerp(tess.root.position.z, 580.02, arrive) - 0.139 * hug;
    tess.root.rotation.y = east - 0.49 * Math.sin(Math.PI * arrive) + 0.061 * slow + 0.032 * hug;
    tess.hips.position.y = lerp(0.891, tess.hips.position.y, step);
    tess.chest.rotation.x = lerp(0.068 + 0.085 * hug + 0.012 * Math.sin(t * 2.49), tess.chest.rotation.x, step);
    tess.chest.rotation.y *= step;
    tess.head.rotation.y = lerp(tess.head.rotation.y, -0.174 + 0.1 * Math.sin(t * 1.72), pace) - 0.58 * hug;
    tess.head.rotation.x += (-0.238 + 0.416 * (ease(t, 20.44, 21.94) - ease(t, 28.41, 30.33))) * arrive;
    tess.coat.rotation.z *= step;
    tess.coat.position.y = 0.195 - 0.046 * hug;
    for (let i = 0; i < 2; i++) {
      tess.legs[i].rotation.x *= step;
      tess.knees[i].rotation.x *= step;
      tess.feet[i].rotation.x *= step;
      tess.eyes[i].scale.y *= 1 - 0.936 * hug;
    }
  }
  offer(t, present, reach, hug) {
    const { reel, marks, chisel, glint, room } = this.stage;
    const tess = this.bridge.actors[0];
    const hand = ease(t, 21.21, 22.97),
      set = ease(t, 25.24, 27.97);
    const ex = ease(t, 28.84, 30.63);
    const angle = 0.44 * Math.sin(t * 1.61);
    reel.position.set(0.207 - 0.083 * present, 1.186 + 0.21 * present, 0.403 + 0.173 * present);
    reel.rotation.set(0.084 + present * 0.68, 0.012 + 0.04 * present, 0.142 + 0.123 * present * angle);
    const pocket = ease(t, 19.65, 20.91);
    reel.position.y -= 0.27 * (1 - pocket);
    reel.position.z -= 0.181 * (1 - pocket);
    // Set it down on the coat. Use the moving garment's local coordinates
    // for the final position instead of sliding the spool across her hand.
    local(tess.coat, 0.054, 0.18, 0.025, end);
    room.worldToLocal(end);
    reel.position.lerp(end, ex);
    reel.rotation.x *= 1 - ex;
    reel.rotation.z *= 1 - ex;
    reel.visible = t > 18.27;
    let carve = 0;
    for (let i = 0; i < 2; i++) {
      const p = ease(t, scratch[i], scratch[i] + 0.43);
      marks[i].scale.z = Math.max(0.002, p);
      marks[i].visible = p > 0;
      carve = Math.max(carve, Math.sin(Math.PI * p));
    }
    const first = marks[0].position,
      second = marks[1].position;
    const stroke = ease(t, t < 25 ? scratch[0] : scratch[1], (t < 25 ? scratch[0] : scratch[1]) + 0.43);
    const rise =
      1 - ease(t, 22.91, 23.67) + ease(t, 24.16, 24.62) - ease(t, 25.56, 26.39) + ease(t, 27.14, 27.81);
    const slide = -0.011 + 0.022 * stroke;
    at.lerpVectors(first, second, set);
    local(reel, at.x, at.y + 0.086 * rise, at.z + slide, end);
    room.worldToLocal(end);
    chisel.position.copy(end);
    chisel.rotation.set(0.67, 0.19, -0.46 + 0.076 * stroke);
    chisel.visible = t > 22.92 && t < 27.58;
    glint.scale.setScalar(0.037 + carve);
    glint.visible = carve > 0.17;
    local(reel, 0.071, -0.036, -0.092, wrist);
    local(room, 0.416, 1.736 + 0.091 * Math.sin(t * 12.22), 0.27, end);
    wrist.lerp(end, reach);
    local(room, 0.338, 1.14, 0.861, end);
    wrist.lerp(end, hug);
    this.place(1, 1, -0.52, 0.19 + 0.56 * reach, 0.91);
    local(room, -0.319, 1.038, 0.361, wrist);
    local(room, -0.321, 1.53, 0.254, end);
    wrist.lerp(end, 0.55 * reach);
    local(room, -0.247, 1.51, 0.87, end);
    wrist.lerp(end, hug);
    this.place(0, 1, 0.6, -0.41, 0.94);
    const open = ease(t, 22.54, 23.19) - ease(t, 27.24, 27.96);
    const rig = { sh: tess.arms, el: tess.elbows, hand: tess.hands };
    local(chisel, 0.006, 0.109, 0.026, wrist);
    direction.set(0.64, -0.67, -0.34).applyQuaternion(room.quaternion);
    tess.hands[0].rotation.set(0, 0, 0);
    if (open) placeHand(rig, 0, open, wrist, direction, east);
    if (t > 31) {
      local(room, -0.161, 1.47, 0.357, wrist);
      direction.set(0.53, -0.31, -0.79).applyQuaternion(room.quaternion);
      placeHand(rig, 0, hug, wrist, direction, east);
    }
    if (hand > 0) tess.coat.rotation.z += 0.062 * hand * (1 - hug);
  }
  camera(cam, t) {
    const { g, end: after } = this,
      { room, bench, reel } = this.stage;
    const out = (fov, correction) => {
      cam.position.copy(eye);
      cam.lookAt(target);
      this.focus = correction ? eye.distanceTo(target) - correction : 0;
      g.cam.fovOverride = fov;
    };
    const frame = (x, y, z, a, b, c, fov, correction = 0.073) => {
      local(room, x, y, z, eye);
      local(room, a, b, c, target);
      out(fov, correction);
    };
    const wide = (x, y, z, a, b, c, fov) => {
      eye.set(x, y, z);
      target.set(a, b, c);
      out(fov, 0);
    };
    const portrait = (x, y, z, left, fov) => {
      this.actor.head.getWorldPosition(target);
      target.y += 0.037;
      target.x += Math.cos(room.rotation.y) * left;
      target.z -= Math.sin(room.rotation.y) * left;
      local(room, x, y, z, eye);
      out(fov, 0.087);
    };
    if (!after) {
      if (t < 3.95) {
        const q = ease(t, 0, 3.95);
        const thread = bench.spool.position;
        frame(
          -0.22 + 0.126 * q,
          1.68 + 0.078 * q,
          0.539 - 0.078 * q,
          thread.x - 0.196,
          1.177 + 0.04 * q,
          thread.z + 0.094,
          45,
          0.012,
        );
      } else if (t < 7.68) {
        const q = ease(t, 3.95, 7.68);
        frame(-2.03 + 0.61 * q, 2.156 + 0.17 * q, 1.29 + 0.32 * q, -0.704, 1.42 + 0.07 * q, -0.126, 41, 0.108);
      } else if (t < 12.49) {
        const q = ease(t, 7.68, 12.49);
        portrait(-0.52 + 0.16 * q, 1.674 + 0.089 * q, 0.57 - 0.078 * q, -0.113, 38);
      } else if (t < 16.98) {
        const q = ease(t, 12.49, 16.98);
        portrait(0.79 - 0.096 * q, 1.62 + 0.27 * q, 0.746 + 0.028 * q, 0.21, 37);
      } else if (t < 20.91) {
        const q = ease(t, 16.98, 20.91);
        frame(1.31 + 0.236 * q, 1.83 + 0.166 * q, 0.96 + 0.21 * q, -0.314, 1.385 + 0.111 * q, -0.11, 42, 0.093);
      } else {
        const q = ease(t, 20.91, 25.5);
        wide(-124 + 36 * q, 86 - 11 * q, 456 + 55 * q, -81 + 64 * q, 59 + 2.6 * q, 532 + 44 * q, 63);
      }
      return;
    }
    const x = 1.68 * t;
    if (t < 3.87) {
      const q = ease(t, 0, 3.87);
      wide(x + 6.62 + q * 1.73, 54 - 6.8 * q, 561.8 + 7.81 * q, x - 7.64 + q * 2.67, 43.67, 578, 52);
    } else if (t < 8.77) {
      const q = ease(t, 3.87, 8.77);
      wide(
        x + 2.99 - q * 0.75,
        43.346 + 0.146 * q,
        579.31 + 0.096 * q,
        x - 0.36 + 0.395 * q,
        43.47 + 0.11 * q,
        577.83,
        38,
      );
      this.focus = Math.hypot(2.99 - q * 0.75, 1.31 + 0.096 * q) - 0.087;
    } else if (t < 12.99) {
      const q = ease(t, 8.77, 12.99);
      wide(x + 3.69 + 1.14 * q, 43.45 + 0.75 * q, 575.52 - 0.53 * q, x - 0.46, 43.58, 578, 46);
    } else if (t < 16.57) {
      const q = ease(t, 12.99, 16.57);
      frame(1.61 - 0.23 * q, 1.68 + 0.104 * q, 2.31 - 0.37 * q, 0.123, 1.398, 0.682, 43, 0.08);
    } else if (t < 20.54) {
      const q = ease(t, 16.57, 20.54);
      portrait(0.78 - 0.158 * q, 1.713 - 0.079 * q, 0.9 + 0.077 * q, 0.022, 37);
    } else if (t < 23.19) {
      const q = ease(t, 20.54, 23.19);
      frame(1.52 - 0.219 * q, 1.543 + 0.157 * q, 0.29 + 0.149 * q, 0.034, 1.366 + 0.102 * q, 0.55, 39);
    } else if (t < 24.88 || (t >= 26.08 && t < 27.83)) {
      const second = t >= 26;
      const q = second ? ease(t, 26.08, 27.83) : ease(t, 23.19, 24.88);
      const r = reel.position;
      frame(
        r.x - 0.347 + 0.079 * q,
        r.y + 0.292 + 0.069 * q,
        r.z + 0.295,
        r.x - 0.017,
        r.y + 0.015,
        r.z + 0.068,
        34,
        0.014,
      );
    } else if (t < 26.08) {
      portrait(0.546, 1.685, 0.881, -0.12, 36);
    } else if (t < 31.16) {
      const q = ease(t, 27.83, 31.16);
      frame(1.31 + 0.17 * q, 1.52 + 0.206 * q, 0.374 - 0.253 * q, 0.073, 1.42, 0.624, 37, 0.12);
    } else if (t < 33.14) {
      const q = ease(t, 31.16, 33.14);
      frame(1.31 + 0.07 * q, 1.67, 0.763, 0.031, 1.542, 0.606, 40, 0.063);
    } else {
      const q = ease(t, 33.14, 35.81);
      frame(1.62 + 0.78 * q, 1.674 + 0.32 * q, 0.514 - 0.27 * q, 0.031, 1.36, 0.589, 38, 0.03);
    }
  }
}
