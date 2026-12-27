import { MathUtils, Quaternion, Vector3 } from 'three';
import { PlayerModel } from '../playerModel.js';
import { lines } from '../dialogue.js';
import { deckY, postZ } from './outpost.js';
import { jaw } from './mouth.js';

const up = new Vector3(0, 1, 0),
  turn = new Quaternion(),
  at = new Vector3(),
  target = new Vector3(),
  cheek = new Vector3();
const { smootherstep: ease, damp } = MathUtils;
const base = deckY + 0.935;
const intro = [
  ['twoFlares', 'III  ·  FOREST OF GIANTS'],
  ['snarled', 'THE TREE RUNNERS'],
  ['ifHear', 'DAX  ·  FOURTH WING'],
  ['heardYou', 'REPLY'],
];
const home = [
  ['recall', 'CANOPY POST'],
  ['forgot', 'DAX  ·  FOURTH WING'],
  ['answerIt', 'THE WHISTLE'],
  ['leadWay', 'THE WAY HOME'],
];
const wind = new Vector3(0.82, 0, -2.82);

// The calls target the moving cheek in head space. Keep the elbows
// below and outside the shoulders as the speaker looks up.
const down = new Vector3(0, -1, 0),
  pole = new Vector3(),
  handAim = new Vector3(),
  reach = new Vector3(),
  bend = new Vector3(),
  pivot = new Vector3(),
  direction = new Vector3();
const inv = new Quaternion(),
  worldRot = new Quaternion(),
  align = new Quaternion();
function pointAt(joint, to, weight) {
  joint.getWorldQuaternion(worldRot);
  joint.parent.getWorldQuaternion(inv).invert();
  direction.copy(down).applyQuaternion(worldRot);
  align.setFromUnitVectors(direction, to.normalize()).multiply(worldRot).premultiply(inv);
  joint.quaternion.slerp(align, weight);
  joint.updateMatrixWorld(true);
}
function callOut(m, i, weight) {
  const side = i ? 1 : -1;
  const upper = m.sh[i],
    lower = m.el[i],
    wrist = m.hand[i];
  upper.getWorldPosition(pivot);
  handAim.set(0.104 * side, -0.052, 0.147);
  m.head.localToWorld(handAim);
  reach.subVectors(handAim, pivot);
  const len = reach.length();
  reach.normalize();
  pole.set(0.72 * side, -1, 0.18).applyQuaternion(m.root.quaternion);
  pole.addScaledVector(reach, -pole.dot(reach)).normalize();
  const a = lower.position.length(),
    b = wrist.position.length();
  const x = (a * a - b * b + len * len) / (2 * len);
  bend
    .copy(reach)
    .multiplyScalar(x)
    .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
  pointAt(upper, bend, weight);
  lower.getWorldPosition(pivot);
  pointAt(lower, bend.subVectors(handAim, pivot), weight);
  m.head.getWorldQuaternion(worldRot);
  handAim.set(side * 0.21, 0.69, 0.95).applyQuaternion(worldRot);
  pointAt(wrist, handAim, weight);
}
function salute(m, wave, t) {
  const s = Math.sin(t * 4);
  m.sh[1].rotation.set(-0.49 - 1.94 * wave, 0, 0.16 + 0.22 * wave);
  m.el[1].rotation.set(-0.43 - 0.78 * wave, 0, -0.08 + 0.54 * s * wave);
  m.hand[1].rotation.z = 0.14 + wave * s * 0.37;
  m.head.rotation.set(-0.11 * wave, 0.71 * wave, 0.16 * wave);
}

export class Whistle {
  constructor(g, hunt) {
    this.g = g;
    this.hunt = hunt;
    this.dax = new PlayerModel(
      hunt.group,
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
    this.rest = { showcase: true, vel: wind, blade: 0, spears: 0 };
  }
  begin(end) {
    const g = this.g,
      h = this.hunt;
    this.end = end;
    this.offset = end ? 66.9 : 0;
    this.cuts = end ? [4.18, 8.32, 12.38] : [4.55, 9.06, 13.18, 14.94];
    this.duration = end ? 17.54 : 17.83;
    this.caps = this.captions = (end ? home : intro).map(([key, name]) => {
      const line = lines.get(key);
      return [line.start - this.offset, line.start + line.duration - this.offset, name, key];
    });
    g.started = false;
    g.squad.reset(false);
    g.player.model.setVisible(false);
    g.player.vel.setScalar(0);
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    this.open = 0;
    this.prev = -1;
    h.group.visible = true;
    this.dax.resetPose();
    this.dax.setVisible(true);
    this.dax.head.visible = true;
    for (const a of h.pair) {
      a.hide();
      a.actor.resetPose();
      a.actor.setVisible(true);
      a.actor.pelvis.visible = true;
      a.actor.distanceMesh.visible = false;
    }
    this.pose(0, 0.05);
    return this;
  }
  stop() {
    this.dax.setVisible(false);
    this.g.player.model.setVisible(true);
    for (const m of this.hunt.pair) {
      m.actor.resetPose();
      m.hide();
    }
    this.hunt.time = 0;
    this.focus = 0;
  }
  dispose() {
    this.stop();
  }
  frame(t, dt) {
    this.pose(t, dt);
  }
  pose(t, dt) {
    const h = this.hunt;
    if (this.end) {
      this.reunite(t, dt);
      if (t >= 3.22 && this.prev < 3.22) h.sfx(1, null, 0.98);
      if (t >= 11.9 && this.prev < 11.9) h.sfx(2, null, 1.07);
    } else {
      h.time = t;
      h.pose(dt, true);
      if (t >= 13.09 && this.prev < 13.09) h.sfx(0);
    }
    this.prev = t;
    const a = this.dax;
    const call = this.end ? 0 : ease(t, 8.97, 9.85) * (1 - ease(t, 12.97, 14.02));
    const smile = this.end ? 0.34 + 0.55 * ease(t, 8, 15.05) : 0.57 * ease(t, 14, 16.2);
    const gaze = this.end
      ? -1.11 + 0.53 * ease(t, 4.2, 6.2) - 0.41 * ease(t, 12.45, 14.3)
      : -0.82 + 1.73 * ease(t, 6.4, 9.8) - 0.74 * ease(t, 14.71, 16.84);
    const turnY = this.end ? -0.39 : 0.68;
    turn.setFromAxisAngle(up, turnY);
    at.set(this.end ? 3.04 : 1.25, base, postZ + (this.end ? 0.17 : 3.95));
    a.update(dt, at, turn, this.rest);
    this.open = damp(this.open, jaw(t + this.offset), 35, dt);
    const blink = Math.pow(Math.max(0, Math.cos(t * 1.89 + 0.17)), 185);
    a.spine.rotation.set(0.052 + call * 0.16, 0.062 * gaze, 0.01 * Math.sin(2.7 * t));
    a.head.rotation.set(
      -0.085 - 0.29 * call + 0.026 * Math.cos(t * 2.6) + 0.11 * smile,
      0.39 * gaze + 0.035 * Math.sin(1.84 * t),
      0.036 * call - 0.12 * smile,
    );
    a.eyes.set(
      gaze * 1.82 + 0.26 * Math.tanh(3.6 * Math.sin(3.42 * t)),
      0.31 + 1.41 * call,
      (1 - blink) * (1 - 0.17 * smile - 0.086 * call),
      0.77 * smile,
    );
    a.say(this.open, 0.89 * smile - 0.17 * call, 0.17 + 0.19 * Math.sin(t * 21));
    for (let i = 0; i < 2; i++) {
      const sg = i ? 1 : -1;
      a.brows[i].rotation.z = sg * (0.058 + 0.091 * call - 0.154 * smile);
      a.brows[i].position.y = 0.117 + 0.0045 * this.open + 0.008 * call + 0.002 * smile;
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(-0.23 - 0.74 * call, 0, sg * (0.11 + 0.082 * call));
      a.el[i].rotation.set(-0.41 - 1.68 * call, 0, -sg * 0.62 * call);
      a.hand[i].rotation.set(0.81 * call, sg * 0.32 * call, sg * 0.23 * call);
      a.gloves[i](0, 0.52 * (1 - call), t);
    }
    a.root.updateMatrixWorld(true);
    if (call > 0) for (let i = 0; i < 2; i++) callOut(a, i, call);
  }
  // Both rescued scouts walk along the unobstructed lane across the deck.
  // The epilogue borrows the real actors so their outfits match in every shot.
  reunite(t, dt) {
    for (const m of this.hunt.pair) {
      const i = m.index,
        a = m.actor;
      const wave = i ? ease(t, 6.8, 8.81) * (1 - ease(t, 11.43, 13.1)) : 0;
      const travel = Math.min(9.83, t * 0.73);
      at.set(i ? 1.01 : -0.28, base, postZ - 5.73 + (i ? 1.34 : 0) + travel);
      m.pos.copy(at);
      const pace = t < 13.46 ? 0.73 : 0;
      m.vel.set(0, 0, pace);
      turn.setFromAxisAngle(up, 0.31 * wave + 0.071 * Math.sin(1.4 * t));
      a.update(dt, at, turn, {
        vel: m.vel,
        speed: pace,
        latVel: 0,
        fwdVel: pace,
        lookSwayX: 0,
        lookSwayY: 0,
        charge: 0,
        grounded: true,
        hooked: false,
        slashT: -1,
        fp: false,
        pitch: 0,
        blade: 0,
        spears: 0,
      });
      for (const blade of a.blades) blade.visible = false;
      salute(a, wave, t);
      a.eyes.set(0.83, 0, 0.86, 0.57);
      a.say(0, 0.64, 0);
      a.root.updateMatrixWorld(true);
    }
  }
  camera(cam, t) {
    const g = this.g,
      pair = this.hunt.pair;
    const shot = (x, y, z, tx, ty, tz, fov) => {
      cam.position.set(x, y, z);
      cam.lookAt(tx, ty, tz);
      g.cam.fovOverride = fov;
    };
    this.focus = 0;
    const face = (angle, reach, h, pan, fov, actor = this.dax) => {
      actor.head.getWorldPosition(cheek);
      target.set(pan, 0.045, 0).applyQuaternion(actor.root.quaternion).add(cheek);
      shot(
        cheek.x + reach * Math.sin(angle),
        cheek.y + h,
        cheek.z + reach * Math.cos(angle),
        target.x,
        target.y,
        target.z,
        fov,
      );
      this.focus = cam.position.distanceTo(cheek) - 0.076;
    };
    if (this.end) {
      if (t < 4.18) {
        const k = ease(t, 0, 4.18);
        shot(
          1.48 - k * 1.16,
          base + 2.15 - 0.92 * k,
          postZ + 5.66,
          1.16,
          base + 0.27,
          postZ - 1.64 + 1.4 * k,
          42,
        );
      } else if (t < 8.32) {
        const k = ease(t, 4.18, 8.32);
        face(-0.25 - k * 0.36, 1.28 - 0.13 * k, 0.098 - 0.06 * k, -0.085, 33);
      } else if (t < 12.38) {
        const k = ease(t, 8.32, 12.38);
        const p = pair[1].pos;
        shot(1.38 - k * 0.8, base + 0.83, p.z + 2.62, p.x + 0.13, base + 0.34, p.z, 39);
        this.focus = cam.position.distanceTo(pair[1].actor.head.getWorldPosition(cheek)) - 0.06;
      } else {
        const k = ease(t, 12.38, 17.54);
        face(-0.58 + 0.63 * k, 1.03 - 0.16 * k, 0.01 + 0.086 * k, -0.09, 32);
      }
    } else if (t < 4.55) {
      const k = ease(t, 0, 4.55);
      shot(-6.9 + 3.1 * k, 35 + 4 * k, -328 + 11 * k, -1, 32, -272, 50);
    } else if (t < 9.06) {
      const k = ease(t, 4.55, 9.06),
        p = pair[0].pos;
      shot(
        p.x + 6.25 - 3.98 * k,
        p.y - 2.3 + 2.5 * k,
        p.z + 2.2 - 2.57 * k,
        p.x,
        p.y + 0.92 - 0.34 * k,
        p.z,
        42,
      );
      this.focus = cam.position.distanceTo(pair[0].actor.head.getWorldPosition(cheek)) - 0.06;
    } else if (t < 13.18) {
      const k = ease(t, 9.06, 13.18);
      face(0.87 + 0.3 * k, 1.49 - 0.36 * k, -0.092 + 0.15 * k, 0.052, 35);
    } else if (t < 14.94) {
      const p = pair[1].pos,
        k = ease(t, 13.18, 14.94);
      shot(p.x - 3.17 + 0.65 * k, p.y + 0.07, p.z - 0.78 + k, p.x, p.y + 0.64, p.z, 39);
      this.focus = cam.position.distanceTo(pair[1].actor.head.getWorldPosition(cheek)) - 0.06;
    } else {
      const k = ease(t, 14.94, 17.83);
      face(0.37 + 0.12 * k, 0.89 - 0.08 * k, 0.067, 0.066, 31);
    }
  }
}
