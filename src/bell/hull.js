import { Vector3, Matrix4 } from 'three';
import { Capsule, Convex, boxPlanes } from '../collision.js';
import { chassis } from './gait.ts';

const v = (...p) => new Vector3(...p);
const inverse = new Matrix4(),
  rider = v(),
  direction = v();
const steel = { surface: 'metal' };

// The body is scenery as well as an enemy. Matte solids carry the rider,
// block rounds, give the view camera clearance and work as ordinary anchors.
// Only the lit escapement goes into the separate damage broadphase.
export class Hull {
  active = false;
  constructor(machine) {
    this.machine = machine;
    this.col = machine.game.world.col;
    this.parts = [];
    this.frames = new Set();
    const segment = (joint, a, b, r, panel) => {
      const c = new Capsule(a, b, r, steel);
      this.parts.push({ joint, a, b, c, panel, linked: false });
      this.frames.add(joint);
      return c;
    };
    const deck = (joint, center, span, panel) => {
      const c = new Convex(
        center,
        0,
        boxPlanes(span.x / 2, span.y / 2, span.z / 2),
        span.length() / 2,
        steel,
      );
      this.parts.push({ joint, center, c, panel, linked: false });
      this.frames.add(joint);
    };
    segment(machine.hips, v(-6, -0.6, 0), v(6, -0.6, 0), 6.12);
    deck(machine.hips, v(0, -1.1, 6.5), v(6.5, 6.5, 4.65));
    segment(machine.torso, v(0, 5, 0), v(0, 16, 0), 8.82);
    segment(machine.torso, v(-10, 15, -1), v(10, 15, -1), 7.41);
    segment(machine.torso, v(0, 14, 3.71), v(0, 18, 3.71), 6.31);
    segment(machine.head, v(0, -1, -0.88), v(0, 0.81, -0.88), 7.26);
    deck(machine.torso, v(0, 22, -0.57), v(35.2, 5.7, 13.33));
    machine.legs.forEach(({ thigh, knee, ankle }) => {
      segment(thigh, v(0, -2, 0), v(0, -chassis.thigh + 1, 0), 3.79);
      segment(knee, v(0, 0, 0.53), v(0, -chassis.shin + 3, 0.53), 4);
      deck(ankle, v(0, -0.93, 2), v(9.98, 4.67, 14.94));
    });
    this.hammers = machine.arms.map(({ shoulder, elbow, claw }) => {
      segment(shoulder, v(0, 0, 0), v(0, -15.6, 0), 4.91);
      const arm = segment(elbow, v(0, -2.76, 0), v(0, -19.18, 0), 5.03);
      const fist = segment(claw, v(0, -1.2, 0), v(0, -7.04, 1.37), 4.36);
      return { arm, fist };
    });
    for (const panel of machine.locks.slice(0, 2)) {
      deck(panel.box, v(0, -13.49, 0), v(10, 3.11, 9.12), panel);
      segment(panel.box, v(0, -10.36, 0), v(0, -6.94, 0), 3.27, panel);
    }
  }
  enable() {
    this.active = true;
    this.machine.root.visible = true;
    this.sync();
  }
  close() {
    this.active = false;
    this.machine.root.visible = false;
    for (const part of this.parts) this.link(part, false);
  }
  link(part, wanted) {
    if (wanted === part.linked) return;
    const { joint, c } = part;
    if (wanted) this.col.addMoving(c, joint);
    else {
      this.col.remove(c);
      const p = this.machine.game.player;
      if (p.platform === joint) p.platform = null;
      for (const hook of p.hooks) if (hook.joint === joint && !hook.owner) p.release(hook);
    }
    part.linked = wanted;
  }
  // Preserve the passenger's local offset, including yaw, while the
  // contact foot advances. Never carry a pilot who has already jumped.
  board(player) {
    const on = player.grounded && this.frames.has(player.platform) ? player.platform : null;
    this.passenger = on;
    if (on) rider.copy(player.pos).applyMatrix4(inverse.copy(on.matrixWorld).invert());
  }
  sync(player = null) {
    if (!this.active) return;
    if (player && this.passenger) player.pos.copy(rider).applyMatrix4(this.passenger.matrixWorld);
    this.passenger = null;
    for (const part of this.parts) {
      const { joint, c, a, b, center, panel } = part;
      this.link(part, !panel || (panel.base.visible && this.machine.fallen[panel.index] < 0.11));
      if (!part.linked) continue;
      if (center) {
        c.c.copy(center).applyMatrix4(joint.matrixWorld);
        direction.set(0, 0, 1).transformDirection(joint.matrixWorld);
        c.yaw = Math.atan2(direction.x, direction.z);
        c.cos = Math.cos(c.yaw);
        c.sin = Math.sin(c.yaw);
      } else {
        c.a.copy(a).applyMatrix4(joint.matrixWorld);
        c.b.copy(b).applyMatrix4(joint.matrixWorld);
      }
    }
  }
}
