import * as T from 'three';
import { placeHand } from '../entities/reach.js';
import { PlayerModel } from '../playerModel.js';
import { lines } from '../dialogue.js';
import { layout } from './keepsakes.js';
import { jaw } from './mouth.js';

const enter = [
  ['spool', 'V  ·  SEAL OF STEEL'],
  ['tally', 'DAX  ·  CORPORAL'],
  ['tallyLoss', 'TEN LOSSES'],
  ['dare', 'THE SOUTH ROAD'],
  ['stake', 'ONE LAST APPLE'],
];
const after = [
  ['fruit', 'ATOP THE GATE'],
  ['noTally', 'THE REAL WINNER'],
  ['goEast', 'EAST OF THE WALL'],
  ['nextMark', 'THE NEXT MARK'],
];
const { smootherstep: ease, damp } = T.MathUtils;
const wrist = new T.Vector3(),
  tip = new T.Vector3(),
  at = new T.Vector3();
const focus = new T.Vector3(),
  eye = new T.Vector3();
const rot = new T.Quaternion();
const slice = 1.034,
  handover = 2.67;
const outOffset = 60.35;
const beats = [0.48, 5.83, 8.84, 12.1, 16.11];
const look = (obj, x, y, z, v) => obj.localToWorld(v.set(x, y, z));

export class LastApple {
  constructor(challenge) {
    this.race = challenge;
    this.g = challenge.game;
    this.stage = layout(challenge.mats);
    this.actor = new PlayerModel(
      this.stage.group,
      {
        hairStyle: 'scout',
        hairColor: '#c8a25c',
        capeStyle: 'survey',
        scarfColor: '#e8e8e2',
        jacketColor: '#606b76',
        bladeAura: '#58ff9a',
        eyeColor: '#57686e',
      },
      { performer: true, sheathed: true },
    );
    this.rest = { showcase: true, vel: new T.Vector3(0.72, 0.02, -2.2), blade: 0, spears: 0 };
    challenge.drive.group.add(this.stage.group);
  }
  begin(end) {
    const g = this.g,
      { group } = this.stage;
    this.end = end;
    this.duration = end ? 15.51 : 19.52;
    this.cuts = end ? [1.446, 4.91, 7.55, 11.88] : [2.85, 7.26, 11.22, 14.92, 17.58];
    this.caps = this.captions = (end ? after : enter).map(([key, title]) => {
      const line = lines.get(key),
        at = line.start - (end ? outOffset : 0);
      return [at, at + line.duration, title, key];
    });
    this.last = -0.04;
    this.open = 0;
    group.visible = true;
    // The two stations stand on a roof ridge and atop the new iron
    // gate. Furniture and performer share the very same local frame.
    if (end) group.position.set(-4.1, 30.23, 382.16);
    else group.position.copy(g.player.pos).add(at.set(0.39, -0.98, 0.57));
    group.rotation.y = end ? Math.PI : -0.21;
    group.updateMatrixWorld(true);
    g.started = false;
    g.squad.reset(false);
    g.player.model.setVisible(false);
    g.player.vel.setScalar(0);
    if (g.cannon.mounted) g.cannon.dismount();
    g.cannon.reset();
    g.clearBoulders();
    g.vfx.flareTime = 0;
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    this.actor.resetPose();
    this.actor.setVisible(true);
    this.actor.head.visible = true;
    this.sources = [];
    this.pose(0, 0.034);
    return this;
  }
  stop() {
    this.actor.setVisible(false);
    this.stage.group.visible = false;
    this.g.player.model.setVisible(true);
    this.g.vfx.light.intensity = 0;
    this.focus = 0;
    for (const source of this.sources) source?.stop();
    this.sources = [];
  }
  dispose() {
    this.stop();
  }
  frame(t, dt) {
    this.pose(t, dt);
  }
  pose(t, dt) {
    const { g, end, actor: a } = this;
    const { group, knife, reel, fruit } = this.stage;
    const cue = (time, offset, duration, gain) => {
      if (this.last < time && t >= time) this.sources.push(this.race.sound(null, gain, offset, duration));
    };
    if (end) {
      cue(0.01, 24.24, 2.91, 0.43);
      cue(slice - 0.062, 28.94, 0.75, 0.76);
      cue(1.79, 30.79, 0.51, 0.44);
    } else cue(0.56, 0.06, 2.52, 0.48);
    this.last = t;
    this.race.arches.animate(t, end ? 4 : 0, !end);
    const show = end ? ease(t, handover, handover + 0.9) : ease(t, 14.65, 15.72);
    const cut = end ? ease(t, slice - 0.205, slice + 0.093) : 0;
    const separate = end ? ease(t, slice, slice + 0.56) : 0;
    const setDown = end ? ease(t, 1.21, 1.93) : 0;
    const back = end ? ease(t, 4.01, 4.9) : 0;
    const lift = show * (1 - back);
    const tilt = end
      ? ease(t, 8.15, 8.9) - ease(t, 11.53, 12.52)
      : ease(t, 10.41, 11.32) - ease(t, 14.4, 15.23);
    const raise = end ? ease(t, 10.83, 12.61) : ease(t, 0.68, 2.54) - ease(t, 9.99, 11.28);
    const chin = end
      ? 1 - ease(t, 0.94, 2.83) + 0.63 * ease(t, 10.52, 11.79)
      : 1 - ease(t, 2.25, 3.59) + 0.47 * ease(t, 6.56, 8.1) - 0.47 * ease(t, 9.45, 10.51);
    const grin = end
      ? 0.53 * ease(t, 1.12, 2.04) + 0.31 * ease(t, 11.73, 12.47)
      : 0.57 * ease(t, 2.66, 4.32) + 0.43 * ease(t, 7.42, 7.89) - 0.59 * ease(t, 9.9, 11.32) + 0.49 * show;
    const breath = 0.019 * Math.sin(t * 3.21) + 0.008 * Math.sin(t * 5.82);
    const nod = end
      ? 0.07 * Math.sin(t * 7.6) * ease(t, 4.8, 5.1) * (1 - ease(t, 5.2, 5.58))
      : 0.097 * Math.cos(6.2 * t) * ease(t, 6.84, 7.6) * (1 - ease(t, 8.36, 8.81));
    this.open = damp(this.open, end ? (t < 1.59 ? 0 : jaw(t + outOffset)) : jaw(t), 34, dt);
    this.rest.vel.x = 0.71 + 0.31 * Math.sin(t * 1.6);
    this.rest.vel.z = -2.21 + Math.sin(t * 1.04);
    a.update(dt, at.set(-0.018 * raise, 0.93, -0.128 + 0.072 * lift), rot, this.rest);
    a.spine.rotation.set(
      0.15 + 0.19 * chin + 0.082 * lift + breath,
      0.13 * tilt - 0.118 * raise,
      -0.052 * chin,
    );
    a.head.rotation.set(
      -0.154 + 0.445 * chin + nod - 0.034 * this.open,
      0.69 * tilt - 0.131 * raise + 0.06 * Math.sin(t * 1.41),
      0.05 * tilt - 0.129 * grin,
    );
    let blink = 1;
    for (const k of beats) blink -= 0.97 * Math.exp(-Math.pow((t - k) / 0.079, 2));
    a.eyes.set(
      1.87 * tilt - 0.36 * raise + 0.12 * Math.sin(t * 3.3),
      0.46 - 2.35 * chin,
      blink * (0.971 - 0.193 * grin),
      0.12 + grin * 0.24,
    );
    a.say(this.open, -0.218 + 0.921 * grin, 0.12 + 0.193 * Math.sin(t * 13.7));
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      a.brows[i].rotation.z = s * (0.066 - 0.224 * grin);
      a.brows[i].position.y = 0.115 + 0.008 * grin + 0.004 * this.open + (i ? 0.013 * raise : 0);
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(-0.34, 0, s * 0.06);
      a.el[i].rotation.set(-0.81, 0, 0);
      a.hand[i].rotation.set(-0.31, 0, 0);
      a.gloves[i](0, i ? 0.32 - 0.11 * lift : 0.47 + 0.34 * (end ? 1 - setDown : 0), t);
    }
    a.root.updateMatrixWorld(true);
    // Offset and tilt each apple cheek independently around the blade.
    for (let i = 0; i < 2; i++) {
      const h = fruit[i],
        s = i ? 1 : -1;
      const pick = end ? (i ? lift : 0) : lift;
      h.position.set(
        (end ? 0.044 : 0.148) + s * separate * 0.087 + (end ? 0.054 : 0.042) * pick,
        1.163 + (0.344 + 0.014 * Math.cos(3.24 * t)) * pick,
        0.376 + 0.084 * pick + 0.058 * separate,
      );
      h.rotation.set(-0.16 * pick, (end ? 0.9 * separate * s : 0) + 0.21 * pick, -s * 0.11 * separate);
      if (i) h.rotation.y += 0.42 * separate;
    }
    const bladeX = 0.044 - 0.356 * setDown;
    knife.position.set(
      bladeX,
      1.31 - 0.176 * cut + 0.117 * Math.sin(setDown * Math.PI) - 0.041 * setDown,
      0.159 + 0.04 * cut + 0.066 * setDown,
    );
    knife.rotation.set(-0.194 * (1 - cut), -0.49 * setDown, 1.56 * setDown);
    knife.visible = end;
    reel.position.set(-0.176 - 0.04 * raise, 1.186 + 0.251 * raise, 0.316 - 0.042 * raise);
    reel.rotation.set(
      0.176 + raise * (1.04 + 0.12 * Math.cos(t * 2.57)),
      0.072 * raise,
      0.034 + raise * (0.167 + 0.17 * Math.sin(t * 2.5)),
    );
    // Reach targets are in world coordinates. Reset the wrist axes from
    // the authored local frame every step to avoid accumulating twist.
    if (end) {
      const settle = ease(t, 1.92, 2.52);
      look(knife, -0.044, 0.047, -0.054, wrist);
      wrist.y += 0.082 * setDown;
      wrist.lerp(look(reel, -0.04, 0.021, -0.104, at), settle);
    } else look(reel, -0.038, 0.012, -0.101, wrist);
    tip.set(0.43, -0.81, 0.65).applyQuaternion(group.quaternion);
    placeHand(a, 0, 1, wrist, tip, group.rotation.y);
    const half = fruit[1];
    // The cut face turns towards the viewer. Keep the heel of the
    // palm behind it, on the skin, and curl the fingers under the fruit.
    const centre = half.position;
    look(
      group,
      centre.x + 0.081 - 0.034 * separate - 0.014 * lift,
      centre.y - 0.005 - 0.057 * lift,
      centre.z - 0.088 - 0.019 * separate,
      wrist,
    );
    tip.set(-0.19 - 0.31 * lift, -0.19 + 0.17 * lift, 0.94).applyQuaternion(group.quaternion);
    placeHand(a, 1, 1, wrist, tip, group.rotation.y);
    const l = g.vfx.light;
    look(group, 0.99, 1.93, 1.017, l.position);
    l.distance = 3.9;
    l.intensity = end ? 1.15 : 0.76;
    l.color.setHex(end ? 0xffbd84 : 0xffd4a2);
  }
  camera(cam, t) {
    const { group, fruit, reel } = this.stage;
    const frame = (x, y, z, u, v, w, fov, depth = 0.067) => {
      look(group, x, y, z, eye);
      look(group, u, v, w, focus);
      cam.position.copy(eye);
      cam.lookAt(focus);
      this.g.cam.fovOverride = fov;
      this.focus = depth ? eye.distanceTo(focus) - depth : 0;
    };
    if (!this.end) {
      if (t < 2.85) {
        const k = ease(t, 0, 2.85);
        const r = reel.position;
        frame(0.25 - 0.31 * k, 1.51 + 0.045 * k, 0.91 - 0.092 * k, r.x + 0.052, r.y - 0.034, r.z, 33);
      } else if (t < 7.26) {
        const k = ease(t, 2.85, 7.26);
        frame(0.55 - 0.296 * k, 1.66 + 0.167 * k, 1.49 - 0.294 * k, 0.113, 1.571, 0.02, 38, 0.11);
      } else if (t < 11.22) {
        const k = ease(t, 7.26, 11.22);
        frame(-0.544 + 0.073 * k, 1.732, 1.087, -0.13, 1.617 + 0.023 * k, 0.026, 37, 0.071);
      } else if (t < 14.92) {
        const k = ease(t, 11.22, 14.92);
        eye.set(6 - 12 * k, 34.7 + 8.18 * k, 79 + 81 * k);
        focus.set(0, 26 + 3.1 * k, 142 + 125 * k);
        cam.position.copy(eye);
        cam.lookAt(focus);
        this.g.cam.fovOverride = 56;
        this.focus = 0;
      } else if (t < 17.58) {
        const k = ease(t, 14.92, 17.58);
        const h = fruit[1].position;
        frame(0.427 - 0.235 * k, 1.554 + 0.15 * k, 0.936 + 0.125 * k, h.x - 0.018, h.y + 0.068, h.z, 36, 0.043);
      } else {
        const k = ease(t, 17.58, 19.52);
        frame(0.79 + 0.18 * k, 1.69 + 0.25 * k, 1.99 + 0.41 * k, 0.135, 1.53, 0.12, 33);
      }
    } else if (t < 1.446) {
      const k = ease(t, 0, 1.446);
      frame(0.212 - 0.294 * k, 1.51, 0.832 - 0.066 * k, 0.064, 1.174, 0.364, 32, 0.041);
    } else if (t < 4.91) {
      const k = ease(t, 1.446, 4.91);
      frame(
        0.521 - 0.27 * k,
        1.586 + 0.08 * k,
        1.446 - 0.09 * k,
        0.129,
        1.232 + 0.283 * k + 0.046 * ease(t, 2.42, 3.36),
        0.334,
        36,
      );
    } else if (t < 7.55) {
      const k = ease(t, 4.91, 7.55);
      frame(-0.62 - 0.11 * k, 1.706, 1.031, -0.132, 1.654, 0.009, 33, 0.068);
    } else if (t < 11.88) {
      const k = ease(t, 7.55, 11.88);
      frame(2.38 + 0.302 * k, 1.83 - 0.18 * k, -2.94 + 0.89 * k, 0.44, 1.66, -0.17, 44, 0);
    } else {
      const k = ease(t, 11.88, 15.51);
      frame(0.57 - 0.113 * k, 1.91, 1.57 - 0.179 * k, -0.048, 1.482 - 0.145 * k, 0.188, 36, 0.075);
    }
  }
}
