import { Vector3, Quaternion, MathUtils } from 'three';
import { Letters } from '../air/letters.js';
import { lines } from '../dialogue.js';
import { jaw } from './mouth.js';
import { SPIRE } from '../field.js';

const aim = new Vector3(),
  pos = new Vector3(),
  turn = new Quaternion(),
  up = new Vector3(0, 1, 0);
const { smootherstep: fade, damp } = MathUtils;
const headings = [
  ['counting', 'IX · THE NINTH BELL'],
  ['eighth', 'CARILLON HILL'],
  ['walking', 'RHEA · PILOT OF THE ORIEL'],
  ['aboard', 'THE BELLWALKER'],
  ['listenClose', 'AFTER THE LAST CHIME'],
  ['codeKnock', 'THE WEST DOOR'],
  ['answerBack', 'A REPLY'],
  ['hundred', 'ONE HUNDRED'],
];
const ring = (t, k) => Math.exp(-(((t - k) / 0.072) ** 2));

export class LastKnock {
  constructor(g, ride) {
    this.g = g;
    this.ride = ride;
    this.pilot = g.engineers.aviator ??= new Letters(g);
    this.cues = [];
  }
  begin(end) {
    const g = this.g;
    this.end = end;
    this.offset = end ? 68.14 : 0;
    this.caps = headings.slice(end ? 4 : 0, end ? 8 : 4).map(([key, title]) => {
      const { start, duration } = lines.get(key);
      return [start - this.offset, start + duration - this.offset, title, key];
    });
    this.cuts = end ? [5.07, 10.43, 15.38] : [4.74, 9.54, 14.68];
    this.duration = end ? 21.73 : 19.96;
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    g.started = false;
    g.player.model.setVisible(false);
    g.player.vel.setScalar(0);
    this.gaze = this.open = this.cue = 0;
    this.sounds = end
      ? [
          [5.76, 26.64, 2.36, 0.91],
          [10.84, 31.56, 4.02, 0.87],
        ]
      : [
          [0.27, 0.19, 5.8, 0.4],
          [5.33, 8.92, 1.6, 0.68],
          [7.33, 11.61, 1.63, 0.82],
          [14.84, 0.19, 4.73, 0.62],
        ];
    const a = this.pilot.actor;
    a.setVisible(true);
    a.resetPose();
    a.animTime = 0;
    a.root.visible = a.head.visible = true;
    this.pilot.note.visible = false;
    this.pose(0, 0.075);
  }
  stop() {
    for (const source of this.cues) source.stop();
    this.cues.length = 0;
    this.pilot.stop();
  }
  pose(t, dt) {
    const m = this.ride.machine,
      end = this.end;
    const walk = end ? this.ride.path.age : t - this.duration;
    m.animate(end ? this.ride.timer + t : walk, walk);
    if (end && t < 2) this.ride.rubble.update(dt);
    const { pilot: r } = this,
      a = r.actor;
    while (this.cue < this.sounds.length && t >= this.sounds[this.cue][0]) {
      const [, offset, duration, level] = this.sounds[this.cue++];
      const src = this.g.audio.samples?.play('founder', null, level, 1, offset, duration);
      if (src) this.cues.push(src);
    }
    // The door and sill belong to the hip carriage. Keep the performer
    // in that frame after the last step, even on a mid-stride collapse.
    const lift = fade(t, 5.02, 5.68) * (1 - fade(t, 8.12, 10.23));
    const knock = end ? ring(t, 5.86) + ring(t, 6.1) + ring(t, 7.31) : 0;
    const listening = end
      ? fade(t, 1.7, 4.52) * (1 - fade(t, 4.6, 5.32)) + fade(t, 10.14, 11.1) * (1 - fade(t, 13.07, 15.24))
      : 0;
    if (end)
      pos
        .set(0.47, -2.72, 9.43 + 0.104 * lift + 0.318 * lift * (1 - lift) * 4 - 0.016 * listening)
        .applyMatrix4(m.hips.matrixWorld);
    else pos.set(SPIRE.x + 1.18, 46.81, -82.57);
    this.g.player.pos.copy(pos);
    const smile = end ? fade(t, 11.87, 15.64) : 1 - fade(t, 9.96, 13.92);
    const alarm = end ? 0 : fade(t, 11.23, 14.97);
    turn.setFromAxisAngle(up, end ? 0.21 - 0.35 * listening - 0.73 * fade(t, 12.6, 15.29) : -0.43);
    a.update(dt, pos, turn, r.rest);
    this.open = damp(this.open, jaw(t + this.offset), 31, dt);
    this.gaze = damp(this.gaze, end ? listening : fade(t, 9.5, 14.4), 6, dt);
    a.spine.rotation.x = 0.11 + 0.33 * listening;
    a.head.rotation.y = end
      ? -0.93 * listening - 0.36 - 0.24 * fade(t, 12.33, 15.19) + 0.033 * Math.cos(t * 2)
      : 0.24 + 0.31 * this.gaze + 0.067 * Math.sin(t * 1.32);
    a.head.rotation.x = end
      ? 0.17 * listening + 0.05 * Math.sin(t * 2.1)
      : -0.28 - 0.18 * alarm + 0.038 * Math.cos(t * 3.1);
    a.head.rotation.z = 0.093 * smile - 0.25 * listening + 0.035 * Math.sin(t * 1.3);
    r.costume(t, this.gaze, smile, this.open, alarm);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const arm = end ? (i ? 0 : lift) : i ? alarm : 0;
      const tap = i ? 0 : knock;
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(
        -0.19 - arm * 0.91 - tap * 0.38,
        side * (0.086 - 0.11 * arm),
        side * (0.23 - 0.048 * arm),
      );
      a.el[i].rotation.set(-0.41 - arm * 1.85 + 0.81 * tap, side * 0.04, 0);
      a.gloves[i](end ? 0 : arm, end ? arm * 0.87 : 0, t);
      a.hand[i].rotation.set(-0.12 + 0.22 * tap, side * 0.11, -0.09 * arm);
    }
    a.root.updateMatrixWorld(true);
  }
  camera(cam, t) {
    const m = this.ride.machine;
    const [ka, kb, kc] = this.cuts;
    const a = fade(t, 0, ka),
      b = fade(t, ka, kb),
      c = fade(t, kb, kc),
      d = fade(t, kc, this.duration);
    this.focus = 0;
    const shot = (mat, x, y, z, tx, ty, tz, fov, portrait = false) => {
      cam.position.set(x, y, z).applyMatrix4(mat);
      cam.lookAt(aim.set(tx, ty, tz).applyMatrix4(mat));
      this.g.cam.fovOverride = fov;
      if (portrait) this.focus = cam.position.distanceTo(this.pilot.actor.head.getWorldPosition(aim)) - 0.063;
    };
    const frame = m.hips.matrixWorld;
    if (!this.end) {
      if (t < ka) {
        cam.position.set(SPIRE.x - 56 + 23 * a, 62 + 13 * a, -78 + 5 * a);
        cam.lookAt(aim.set(SPIRE.x - 8, 52, -106));
        this.g.cam.fovOverride = 54;
      } else if (t < kb) shot(m.root.matrixWorld, -58 + 14 * b, 120 - 12 * b, 100 - 20 * b, 0, 32, 0, 54);
      else if (t < kc)
        shot(
          this.pilot.actor.root.matrixWorld,
          0.72 - 0.44 * c,
          0.91 - 0.19 * c,
          1.87 - 0.43 * c,
          0.025,
          0.7,
          0.21,
          37,
          true,
        );
      else shot(m.root.matrixWorld, -32 + 16 * d, 35 + 17 * d, 80 - 14 * d, -11, 56 + 9 * d, 1, 62);
    } else if (t < ka) shot(frame, -10 + 6 * a, 1.5 - 2.3 * a, 24 - 9 * a, 0, -1.83, 8.4, 43);
    else if (t < kb)
      shot(frame, 2.09 - 0.46 * b, -1.96 - 0.11 * b, 9.37 + 0.18 * b, 0.61, -2.051, 9.16, 34, true);
    else if (t < kc)
      shot(frame, 1.87 - 0.256 * c, -1.896 - 0.152 * c, 9.52 - 0.25 * c, 0.46, -2.028, 9.11, 34, true);
    else shot(frame, 2.88 + 14 * d, -0.34 + 17 * d, 15 + 67 * d, 0, -1.86 + 13 * d, 8.5 - 7 * d, 48);
  }
}
