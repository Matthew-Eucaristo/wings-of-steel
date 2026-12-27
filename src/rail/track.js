import { Vector3 } from 'three';
import { Convex, boxPlanes } from '../collision.js';
import { AIRYARD } from '../field.js';
import { VIADUCT as rail, ROOF, onRail } from './service.ts';

const { radius, height, spanCount } = rail;
const step = (2 * Math.PI) / spanCount;
const origin = new Vector3(),
  local = new Vector3();

// Both the static renderer and the collision builder consume the same
// nine arch segments. Rotate the local half-spaces about Z before yaw.
export function arch(add) {
  for (let i = 0; i < 9; i++) {
    const a = (Math.PI * i) / 9,
      b = (Math.PI * (i + 1)) / 9;
    const xa = 15.1 * Math.cos(a),
      xb = 15.1 * Math.cos(b);
    const ya = 11 + 10 * Math.sin(a),
      yb = 11 + 10 * Math.sin(b);
    add((xa + xb) * 0.5, (ya + yb) * 0.5, Math.hypot(xb - xa, yb - ya) + 0.48, Math.atan2(yb - ya, xb - xa), i);
  }
}
function shape(w, h, d, tilt = 0) {
  const p = boxPlanes(w * 0.5, h * 0.5, d * 0.5);
  if (tilt)
    for (const plane of p) {
      const [x, y] = plane;
      plane[0] = x * Math.cos(tilt) - y * Math.sin(tilt);
      plane[1] = x * Math.sin(tilt) + y * Math.cos(tilt);
    }
  return { planes: p, radius: 0.5001 * Math.hypot(w, h, d) };
}

function viaduct() {
  const result = [];
  const rim = radius * Math.cos(step / 2),
    half = radius * Math.tan(step / 2);
  const width = half * 2 + 0.15;
  function ring(x, y, z, w, h, d, tilt = 0, surface = 'stone') {
    const { planes, radius: bound } = shape(w, h, d, tilt);
    for (let i = 0; i < spanCount; i++) {
      const a = i * step;
      origin.set(
        AIRYARD.x + x * Math.cos(a) + (rim + z) * Math.sin(a),
        y,
        AIRYARD.z - x * Math.sin(a) + (rim + z) * Math.cos(a),
      );
      result.push(new Convex(origin, a, planes, bound, { surface }));
    }
  }
  ring(0, height - 2.21, 0, width, 4.28, 9.64);
  // Low rails are stepped over like a kerb. The stone deck and iron
  // parapets are both real grapple targets, including their undersides.
  for (const s of [-1, 1]) ring(0, height + 0.49, s * 4.76, width, 1.12, 0.44, 0, 'iron');
  ring(-half, 10.5, 0, 5.1, 23, 9);
  ring(-half, 1, 0, 8.1, 4.5, 10.7);
  ring(-half, height - 8, 0, 6.5, 1.6, 10);
  arch((x, y, w, tilt) => {
    ring(x, y, 0, w, 1.92, 7.94, tilt);
    if (y < 19.5) ring(x, (y + 22) * 0.5, 0, 1.34, 22 - y, 6.46, 0, 'iron');
  });
  return result;
}

export class Track {
  constructor(col, line) {
    this.col = col;
    this.line = line;
    this.frames = line.segments;
    this.deck = this.frames.map(() => new Vector3());
    this.spans = viaduct();
    this.coaches = [];
    this.active = false;
    const cover = (i, x, y, w, h, d) => {
      const { planes, radius } = shape(w, h, d);
      const c = new Convex(origin, 0, planes, radius, { surface: 'iron' });
      this.coaches.push({ c, i, center: new Vector3(x, y, 0) });
    };
    for (let i = 1; i < rail.cars; i++) cover(i, 0, (ROOF + 0.7) * 0.5, 14.65, ROOF - 0.7, 4.94);
    cover(0, 0, 1.62, 15.35, 1.93, 4.81);
    cover(0, -4.75, 4.87, 5.32, 4.73, 5);
    cover(0, 2.25, 4.48, 8.96, 3.98, 3.92);
    cover(0, 4.72, 7.53, 1.8, 2.22, 1.8);
    cover(0, 0.31, 6.82, 1.46, 0.87, 1.46);
    this.carry = new Vector3();
  }
  open(distance) {
    if (!this.active) {
      for (const c of this.spans) this.col.add(c);
      this.col.build();
      for (const { c, i } of this.coaches) this.col.addMoving(c, this.frames[i]);
      this.active = true;
    }
    this.line.setPassengerService(true);
    this.place(distance);
  }
  close() {
    if (!this.active) return;
    for (const { c } of this.coaches) this.col.remove(c);
    for (const c of this.spans) this.col.remove(c);
    this.line.serviceTime = null;
    this.line.setPassengerService(false);
    this.active = false;
  }
  place(distance, rider) {
    const floor = rider?.grounded && this.frames.includes(rider.platform) ? rider.platform : null;
    if (floor) floor.worldToLocal(local.copy(rider.pos));
    const line = this.line;
    line.sync((line.serviceTime = distance / rail.speed));
    line.train.updateWorldMatrix(true, true);
    for (const { c, center, i } of this.coaches) {
      const car = this.frames[i];
      c.c.copy(center).applyMatrix4(car.matrixWorld);
      c.yaw = car.rotation.y;
      c.cos = Math.cos(c.yaw);
      c.sin = Math.sin(c.yaw);
    }
    for (let i = 0; i < this.deck.length; i++) {
      onRail(this.deck[i], distance - i * rail.length, 0, i ? ROOF : 6.47);
    }
    this.carry.setScalar(0);
    if (floor) {
      floor.localToWorld(local);
      this.carry.subVectors(local, rider.pos);
      rider.pos.copy(local);
    }
  }
}
