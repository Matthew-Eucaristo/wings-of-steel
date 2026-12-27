import * as T from 'three';
import { PlayerModel } from '../playerModel.js';
import { lines } from '../dialogue.js';
import { station } from './station.js';
import { jaw } from './mouth.js';

const { smootherstep: ease, damp } = T.MathUtils;
const rooftop = 20.2,
  deskX = 4.3,
  deskZ = -59.4;
const actorMark = new T.Vector3(deskX, rooftop + 0.92, deskZ - 0.505),
  at = new T.Vector3();
const eye = new T.Vector3(),
  target = new T.Vector3(),
  bodyTurn = new T.Quaternion();
const before = [
  ['stall', 'II  ·  SHADOW OF THE CLOCKTOWER'],
  ['carbon', 'THREE COURIERS'],
  ['inRain', 'VEYA  ·  SIGNAL WARDEN'],
  ['roofWatch', 'HEADQUARTERS'],
];
const after = [
  ['wetInk', 'THE LEDGER'],
  ['copyNames', 'THIRTY NAMES'],
  ['coatLine', 'THE RED COAT'],
  ['windowLamp', 'THE WINDOW LIGHT'],
];
const forward = new T.Vector3(),
  elbow = new T.Vector3(),
  shoulder = new T.Vector3(),
  toward = new T.Vector3(),
  goal = new T.Vector3(),
  below = new T.Vector3(0, -1, 0),
  tip = new T.Vector3();
const worldQ = new T.Quaternion(),
  parentQ = new T.Quaternion(),
  desired = new T.Quaternion();
function rotate(joint, dir, weight) {
  joint.getWorldQuaternion(worldQ);
  joint.parent.getWorldQuaternion(parentQ).invert();
  forward.copy(below).applyQuaternion(worldQ);
  desired.setFromUnitVectors(forward, dir.normalize()).multiply(worldQ).premultiply(parentQ);
  joint.quaternion.slerp(desired, weight);
  joint.updateMatrixWorld(true);
}
// Bend each elbow towards its own side. Clamping the reach at both ends
// keeps the two-link solve finite while leaning over the ledger.
function reach(a, i, weight) {
  const top = a.sh[i],
    fore = a.el[i],
    wrist = a.hand[i];
  top.getWorldPosition(shoulder);
  toward.subVectors(goal, shoulder);
  const A = fore.position.length(),
    B = wrist.position.length();
  const d = T.MathUtils.clamp(toward.length(), Math.abs(A - B) + 0.001, A + B - 0.001);
  toward.normalize();
  const along = (A * A - B * B + d * d) / (2 * d);
  elbow.set(i ? 0.72 : -0.72, -0.45, -0.76);
  elbow
    .addScaledVector(toward, -elbow.dot(toward))
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, A * A - along * along)))
    .addScaledVector(toward, along);
  rotate(top, elbow, weight);
  fore.getWorldPosition(elbow);
  rotate(fore, elbow.subVectors(goal, elbow), weight);
  rotate(wrist, tip, weight);
}

export class LedgerScene {
  constructor(g, team) {
    this.g = g;
    this.team = team;
    this.desk = station();
    team.group.add(this.desk.group);
    this.desk.group.position.set(deskX, rooftop, deskZ);
    this.veya = new PlayerModel(
      team.group,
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
    this.rest = { showcase: true, vel: new T.Vector3(2.67, 0, -1.84), blade: 0, spears: 0 };
  }
  begin(end) {
    const g = this.g,
      team = this.team;
    this.end = end;
    this.offset = end ? 67.1 : 0;
    this.duration = end ? 18.35 : 19.85;
    this.cuts = end ? [4.9, 9.9, 14.96] : [4.5, 9.51, 14.72, 17.48];
    this.caps = this.captions = (end ? after : before).map(([key, name]) => {
      const line = lines.get(key);
      return [line.start - this.offset, line.start + line.duration - this.offset, name, key];
    });
    g.started = false;
    g.squad.reset(false);
    g.player.model.setVisible(false);
    g.player.vel.setScalar(0);
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    team.group.visible = true;
    this.desk.group.visible = true;
    this.desk.folio.visible = end;
    this.veya.resetPose();
    this.veya.setVisible(true);
    this.veya.head.visible = true;
    this.open = 0;
    this.pose(0, 0.05);
    return this;
  }
  stop() {
    this.veya.setVisible(false);
    this.desk.group.visible = false;
    this.g.player.model.setVisible(true);
    this.g.vfx.light.intensity = 0;
    this.focus = 0;
  }
  dispose() {
    this.stop();
  }
  frame(t, dt) {
    this.pose(t, dt);
  }
  pose(t, dt) {
    const g = this.g,
      team = this.team,
      a = this.veya,
      end = this.end;
    team.position(g, t, dt);
    team.signal.marker.visible = false;
    if (!end) {
      for (let i = 0; i < 3; i++) {
        const runner = team.crew[i],
          p = runner.root.position;
        runner.root.rotation.y = Math.atan2(deskX - p.x, deskZ - p.z);
        runner.head.rotation.set(-0.095, 0.12 * Math.sin(2 * t + i), -0.07 * Math.sin(t));
      }
    }
    const read = end ? 1 - ease(t, 7.2, 10.54) : 0;
    const hand = end ? 1 - ease(t, 8, 11) : 0;
    const wind = end ? 0.33 : 0.84;
    const moveLamp = end ? ease(t, 13.8, 16.57) : ease(t, 15.31, 18.1);
    const lift = Math.sin(moveLamp * Math.PI);
    const gaze = end
      ? -0.69 + 0.67 * ease(t, 6.8, 8.98) + 0.4 * ease(t, 10.21, 13.41)
      : 0.63 - 0.85 * ease(t, 7.53, 11.22) - 0.81 * ease(t, 14.08, 15.23);
    const soft = end ? ease(t, 8, 9.45) : 0.1;
    at.copy(actorMark);
    at.x -= 0.042 * read + 0.084 * moveLamp;
    at.z += 0.094 * moveLamp + 0.018 * lift;
    a.update(dt, at, bodyTurn, this.rest);
    const blink =
      (1 - Math.pow(Math.max(0, Math.cos(1.45 * t + 0.82)), 220)) *
      (1 - 0.7 * Math.pow(Math.max(0, Math.cos(2.03 * t - 2.85)), 271));
    const breath = 0.018 * Math.sin(t * 2.41);
    const flinch = end ? ease(t, 10.42, 11.7) * (1 - ease(t, 12.58, 14.16)) : 0;
    this.open = damp(this.open, jaw(t + this.offset), 33, dt);
    a.spine.rotation.set(
      0.06 + 0.25 * read + breath + 0.07 * lift,
      0.1 * gaze,
      breath * 0.39 - 0.05 * moveLamp,
    );
    a.head.rotation.set(
      0.4 * read - 0.125 + breath + 0.09 * soft + 0.15 * lift - 0.035 * this.open,
      0.346 * gaze + 0.031 * Math.sin(t * 2),
      -0.08 * soft + 0.05 * gaze + 0.067 * flinch,
    );
    a.eyes.set(
      1.47 * gaze + 0.24 * Math.tanh(2.5 * Math.sin(4.1 * t)),
      0.33 - 2.24 * read - 1.54 * lift,
      blink * (1 - 0.065 * soft - 0.082 * flinch - 0.04 * read),
      0.22 * soft,
    );
    a.say(this.open, (end ? -0.12 + 0.24 * moveLamp : -0.16) - 0.25 * flinch, 0.14 + 0.09 * Math.sin(t * 18));
    const x = -0.447 - 0.158 * moveLamp,
      z = -0.083 + 0.119 * moveLamp;
    const lamp = this.desk.lamp;
    lamp.position.set(x, 0.936 + 0.128 * lift, z);
    lamp.rotation.z = 0.12 * lift * Math.sin(t * 4.26);
    const brightness = 1 + 0.032 * Math.cos(t * 14.71) + 0.044 * Math.cos(t * 7.22);
    this.desk.halo.scale.setScalar(0.91 * brightness);
    const light = g.vfx.light;
    light.position.copy(this.desk.group.position).add(lamp.position);
    light.position.y += 0.22;
    light.color.set(0xffaf64);
    light.distance = 4.8;
    light.intensity = (end ? 0.226 + 1.23 * ease(t, 4.66, 5.12) : 1.61) * brightness;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      a.brows[i].rotation.z = s * (0.112 - 0.37 * soft - 0.19 * read - 0.06 * flinch);
      a.brows[i].position.y = 0.117 + 0.005 * this.open + 0.003 * read + 0.002 * soft;
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(-0.43 + 0.07 * Math.sin(t * 2.6), 0, s * 0.12);
      a.el[i].rotation.set(-0.64, 0, s * 0.019);
      a.hand[i].rotation.set(-0.35, 0, 0);
      a.gloves[i](0, i ? 0.17 * hand : 0.76, t);
    }
    a.ponytailPivot.rotation.set(
      0.21 + wind * 0.16 * Math.sin(t * 3.4),
      0.31 + 0.122 * Math.sin(t * 4.56),
      wind * 0.34,
    );
    a.root.updateMatrixWorld(true);
    // Follow the swinging bail, including its small roll. The fingers wrap
    // about 7 cm beyond the wrist bone.
    goal.set(0.042, 0.47, -0.032);
    lamp.localToWorld(goal);
    tip.set(-0.53, -0.73, 0.36);
    reach(a, 0, 1);
    goal.set(deskX + 0.225 - 0.12 * ease(t, 2.5, 7), rooftop + 1.057, deskZ - 0.142 + 0.067 * ease(t, 4, 7));
    tip.set(-0.38, -0.51, 0.87);
    reach(a, 1, hand);
  }
  camera(cam, t) {
    const g = this.g,
      T = this.team;
    this.focus = 0;
    const shot = (x, y, z, a, b, c, fov) => {
      cam.position.set(x, y, z);
      cam.lookAt(a, b, c);
      g.cam.fovOverride = fov;
    };
    const close = (angle, d, h, pan, fov) => {
      this.veya.head.getWorldPosition(eye);
      target.copy(eye);
      target.x += pan;
      target.y += 0.042;
      shot(
        eye.x + d * Math.sin(angle),
        eye.y + h,
        eye.z + d * Math.cos(angle),
        target.x,
        target.y,
        target.z,
        fov,
      );
      this.focus = cam.position.distanceTo(eye) - 0.062;
    };
    const desk = (x, y, z, a, b, c, fov) =>
      shot(x + deskX, y + rooftop, z + deskZ, a + deskX, b + rooftop, c + deskZ, fov);
    if (this.end) {
      if (t < 4.9) {
        const k = ease(t, 0, 4.9);
        desk(0.117 - 0.21 * k, 1.503 - 0.11 * k, -0.091, 0.059 - 0.086 * k, 0.952, 0.051, 42);
        this.focus = cam.position.distanceTo(target.set(deskX, rooftop + 0.94, deskZ));
      } else if (t < 9.9) {
        const k = ease(t, 4.9, 9.9);
        close(0.62 - 0.54 * k, 1.21 - 0.27 * k, -0.094 + 0.126 * k, -0.069, 38);
      } else if (t < 14.96) {
        const k = ease(t, 9.9, 14.96);
        close(-0.61 + 0.35 * k, 0.92 - 0.146 * k, 0.031, -0.058, 34);
      } else {
        const k = ease(t, 14.96, 18.35);
        desk(-1.52 - 1.29 * k, 1.47 + 0.42 * k, 1.18 + 2.5 * k, -0.23, 1.27, -0.24, 42);
      }
    } else if (t < 4.5) {
      const k = ease(t, 0, 4.5);
      shot(21 - 5 * k, 46 + 4 * k, -31 + 11 * k, -12 - 16 * k, 37 - 7 * k, -9, 54);
    } else if (t < 9.51) {
      const k = ease(t, 4.5, 9.51),
        s = T.sites[0];
      const { x, y, z } = s.point;
      shot(x + 6.1 - 2.27 * k, y + 1.32 - 0.81 * k, z - 2.77 + 4.14 * k, x, y - 0.56, z, 48 - 9 * k);
    } else if (t < 14.72) {
      const k = ease(t, 9.51, 14.72);
      close(0.39 - 0.57 * k, 1.54 - 0.51 * k, -0.05 + 0.116 * k, -0.096, 38);
    } else if (t < 17.48) {
      const k = ease(t, 14.72, 17.48);
      desk(-1.28 + 0.41 * k, 1.23 + 0.045 * k, 0.58 + 0.072 * k, -0.155, 1.46, -0.26, 43);
    } else {
      const k = ease(t, 17.48, 19.85);
      desk(-0.91 - 0.43 * k, 1.19 + 0.11 * k, 0.93 + 0.32 * k, -0.38, 1.19, 0.03, 31);
      this.focus = cam.position.distanceTo(target.set(deskX - 0.65, rooftop + 1.14, deskZ + 0.09)) - 0.08;
    }
  }
}
