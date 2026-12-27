import { Quaternion, Euler, Vector3, MathUtils } from 'three';
import { Ribbon } from '../particles.js';
import { hinge, assemble, iron, blue, pearl, brass, brassDark, ivory, gild, hot, coal } from './ironwork.js';
import { soar } from './soar.ts';

const v = () => new Vector3(),
  tip = v(),
  up = new Vector3(0, 1, 0);
const rotation = new Quaternion(),
  tilt = new Euler();
const { smootherstep } = MathUtils;

function jet(parent, g, mats, side) {
  const arm = hinge(parent, 2.46 * side, -1.66, 0);
  arm.visible = false;
  assemble(arm, mats, (a, l) => {
    a.disc(0, 0, 0, 0.93, 4.78, brass);
    a.plate(5 * side, 0, 0, 9.87, 0.82, 2.54, blue);
    for (let i = 0; i < 6; i++) {
      const x = (2.19 + i * 1.31) * side;
      const z = i * 0.59;
      const d = 9.27 - i * 0.43;
      a.plate(x, 0, -z, 1.24, 0.43, d, i % 2 ? ivory : pearl, 0.081);
      a.plate(x, 0.198, -z - d * 0.33, 1.31, 0.18, 1.01, brassDark, 0.081);
      a.plate(x, 0.37, -z - d * 0.33, 1.34, 0.15, 0.37, gild, 0.081);
    }
    a.plate(5.37 * side, 0.6, 1.92, 7.31, 0.51, 1.43, brass);
    a.plate(8.81 * side, 0.73, 0, 1.11, 0.6, 9.05, gild, 0.02);
    a.plate(8.76 * side, 1.41, -5.18, 0.94, 3.21, 4.61, blue, 0.28, -side * 0.32);
    a.disc(5.92 * side, 0, 0, 1.52, 6.4, iron);
    a.disc(5.92 * side, 0, -2.57, 1.71, 1.19, brass);
    l.disc(5.92 * side, 0, -3.37, 1.37, 0.51, coal);
    l.bead(5.92 * side, 0, -3.67, 1.27, hot);
  });
  const wake = new Ribbon(g.scene, 20, {
    additive: true,
    color: 0xff381c,
    color2: 0xffc444,
    fog: g.scene.fog,
  });
  wake.mesh.visible = false;
  return { arm, side, wake, points: Array.from({ length: 20 }, v) };
}

// After the central cut the cage takes flight. Reparent the original box
// instead of swapping enemies so the second hand, target and aerial combo
// all keep the same reference during the turn.
export class Kite {
  constructor(walker) {
    this.m = walker;
    const bay = walker.locks[2];
    this.box = bay.box;
    this.wings = [-1, 1].map((s) => jet(bay.base, walker.game, walker.mats, s));
    this.where = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
    this.start = v();
    this.rotation = new Quaternion();
    this.dock();
  }
  dock() {
    const { box, m } = this;
    if (box.parent !== m.head) m.head.add(box);
    box.position.set(0, 14.41, -0.81);
    box.quaternion.identity();
    m.locks[2].airborne = false;
    this.active = false;
    this.time = 0;
    this.stop();
  }
  stop() {
    for (const { arm, wake } of this.wings) arm.visible = wake.mesh.visible = false;
  }
  launch(side, pressure) {
    const { box, m } = this;
    m.root.attach(box);
    this.start.copy(box.position);
    this.rotation.copy(box.quaternion);
    m.locks[2].airborne = true;
    this.active = true;
    this.time = this.drawAt = this.puffAt = 0;
    this.side = side;
    this.pressure = pressure;
  }
  move(dt) {
    const { box, wings } = this;
    const t = (this.time += dt);
    const u = smootherstep(t, 0, 0.64);
    const path = soar(this.where, t, this.side, this.pressure, this.start);
    box.position.set(path.x, path.y, path.z);
    rotation.setFromEuler(tilt.set(path.pitch, path.yaw, path.roll, 'YXZ'));
    box.quaternion.copy(this.rotation).slerp(rotation, u);
    for (const { arm, side } of wings) {
      arm.visible = true;
      arm.scale.setScalar(0.02 + 0.98 * u);
      arm.rotation.z = side * (1.36 * (1 - u) + 0.142 * Math.cos(t * 4.71));
    }
  }
  exhaust() {
    const g = this.m.game;
    const t = this.time;
    if (t < 0.17) return;
    for (const { arm, points, wake, side } of this.wings) {
      tip.set(side * 5.92, 0, -3.73).applyMatrix4(arm.matrixWorld);
      if (!wake.mesh.visible) {
        for (const point of points) point.copy(tip);
        wake.mesh.visible = true;
      }
      if (t >= this.drawAt) {
        for (let j = points.length - 1; j > 0; j--) points[j].copy(points[j - 1]);
      }
      points[0].copy(tip);
      wake.set(points, g.cam.camera.position, 0.53, 0.84);
      if (t >= this.puffAt) {
        up.set(0, 0, 1).transformDirection(arm.matrixWorld);
        g.vfx.rocketExhaust(tip, up);
        g.vfx.wisp(tip, 1.24);
      }
    }
    if (t >= this.drawAt) this.drawAt = t + 0.032;
    if (t >= this.puffAt) this.puffAt = t + 0.057;
  }
}
