import { Vector3, Quaternion, MathUtils } from 'three';
import { Cabin } from './cabin.js';
import { Letters } from '../air/letters.js';
import { lines } from '../dialogue.js';
import { jaw } from './mouth.js';
import { DEPARTURE, ROOF, RUNS } from './service.ts';

const aim = new Vector3(),
  pos = new Vector3(),
  turn = new Quaternion(),
  up = new Vector3(0, 1, 0);
const { smootherstep, damp } = MathUtils;
const headings = [
  ['circle', 'VIII · THE WINDOW SEAT'],
  ['boots', 'RHEA · PILOT OF THE ORIEL'],
  ['onRoof', 'VALLEY LINE'],
  ['whistle', 'TWO WHISTLES'],
  ['ticket', 'CAR SIX'],
  ['window', 'SEAT TWELVE'],
];

export class WindowSeat {
  constructor(g, ride) {
    this.g = g;
    this.ride = ride;
    this.pilot = g.engineers.aviator ??= new Letters(g);
  }
  begin(end) {
    const g = this.g;
    this.end = end;
    this.offset = end ? 57.86 : 0;
    this.caps = headings.slice(end ? 3 : 0, end ? 6 : 3).map(([key, heading]) => {
      const line = lines.get(key);
      return [line.start - this.offset, line.start + line.duration - this.offset, heading, key];
    });
    this.cuts = end ? [4.89, 9.78] : [4.47, 9.06];
    this.duration = end ? 15.61 : 13.64;
    this.speed = end ? 16 : 8.25;
    this.car = this.ride.track.frames[end ? 6 : 2];
    g.cam.trauma = g.cam.hitJoltT = g.cam.killCam = g.cam.execT = 0;
    g.started = false;
    g.player.model.setVisible(false);
    g.player.vel.setScalar(0);
    this.gaze = this.open = 0;
    const a = this.pilot.actor;
    a.setVisible(true);
    a.resetPose();
    a.animTime = 0;
    a.root.visible = a.head.visible = true;
    this.pilot.note.visible = false;
    if (end) {
      this.cabin ??= new Cabin(this.car);
      this.ride.whistle(0.67);
    }
    this.pose(0, 0.08);
  }
  stop() {
    this.cabin?.show(false);
    this.pilot.stop();
  }
  pose(t, dt) {
    const track = this.ride.track;
    if (this.end) {
      this.speed = 16 * Math.max(0, 1 - t / this.duration);
      track.place(RUNS.at(-1).marker + 16 * t * (1 - (0.5 * t) / this.duration));
    } else track.place(DEPARTURE - (this.duration - t) * this.speed);
    const cabin = this.end && t >= this.cuts[1];
    this.cabin?.show(cabin);
    if (cabin) {
      this.pilot.actor.setVisible(false);
      this.cabin.animate(t - this.cuts[1]);
      return;
    }
    const r = this.pilot,
      a = r.actor;
    pos.set(0, ROOF + 0.944, 0.35).applyMatrix4(this.car.matrixWorld);
    this.g.player.pos.copy(pos);
    turn.setFromAxisAngle(up, this.car.rotation.y + 0.6);
    a.update(dt, pos, turn, r.rest);
    this.open = damp(this.open, jaw(t + this.offset), 32, dt);
    this.gaze = damp(this.gaze, 1 - smootherstep(t, 7.7, 10.54), 5, dt);
    const smile = this.end ? smootherstep(t, 9.1, 11.37) : 1 - smootherstep(t, 7.81, 9.25);
    a.spine.rotation.x = 0.16;
    a.head.rotation.y = 0.6 - 0.81 * this.gaze + 0.051 * Math.sin(t * 1.76);
    a.head.rotation.x = 0.22 * this.gaze - 0.14 + 0.036 * Math.sin(2.82 * t);
    a.head.rotation.z = 0.028 * Math.sin(0.86 * t) + 0.062 * smile;
    const alert = this.end ? 0 : smootherstep(t, 8.55, 10.23);
    r.costume(t, this.gaze, smile, this.open, alert);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1,
        alarm = i ? alert * (1 - 0.84 * smootherstep(t, 12.27, 13.61)) : 0;
      a.blades[i].visible = a.firearms[i].visible = false;
      a.sh[i].rotation.set(-0.24 - alarm * 1.13, 0.089 * side + 0.62 * alarm, 0.19 * side + 0.42 * alarm);
      a.el[i].rotation.set(-0.4 - alarm * 0.73, side * 0.06, 0.033 * side - 0.052 * alarm);
      a.gloves[i](alarm, 0, t);
      a.hand[i].rotation.set(-0.16 - 0.45 * alarm, 0.18 * side, 0.04 + 0.13 * alarm);
    }
    a.root.updateMatrixWorld(true);
  }
  camera(cam, t) {
    const shot = (i, x, y, z, tx, ty, tz, fov) => {
      const m = this.ride.track.frames[i].matrixWorld;
      cam.position.set(x, y, z).applyMatrix4(m);
      cam.lookAt(aim.set(tx, ty, tz).applyMatrix4(m));
      this.g.cam.fovOverride = fov;
    };
    const a = smootherstep(t, 0, this.cuts[0]),
      b = smootherstep(t, ...this.cuts),
      c = smootherstep(t, this.cuts[1], this.duration);
    this.focus = 0;
    if (t < this.cuts[0]) {
      if (this.end) shot(3, 64 - 36 * a, 8 + 10 * a, -58 + 8 * a, 5, 2, 0, 48);
      else shot(1, 52 - 19 * a, 15 - 4 * a, -36 + 11 * a, 0, 2, 0, 46);
    } else if (t < this.cuts[1]) {
      shot(this.end ? 6 : 2, 1.13 - 0.57 * b, 8.82 - 0.05 * b, 2.38 - 0.52 * b, 0, 8.47, 0.48, 38);
    } else if (!this.end) shot(2, 0.74 + 0.42 * c, 8.84 - 0.17 * c, 1.71 - 0.13 * c, 0.11, 8.6, 0.41, 42);
    else
      shot(
        6,
        1.54 - 0.38 * c,
        4.416 - 0.33 * c,
        0.71 - 0.59 * c,
        0,
        3.781 + 0.099 * c,
        -1.012 + 0.114 * c,
        39,
      );
    if (t >= this.cuts[0]) {
      if (this.end && t >= this.cuts[1]) this.focus = 2.01 - 0.55 * c;
      else this.focus = cam.position.distanceTo(this.pilot.actor.head.getWorldPosition(aim)) - 0.066;
    }
  }
}
