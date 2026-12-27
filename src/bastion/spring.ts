import { Vector3 } from 'three';
import { createRayHit, type CollisionWorld } from '../collision.js';

export const RECOIL = Object.freeze({ time: 0.68, speed: 34, lift: 17.8, gas: 15 });
const start = new Vector3(),
  face = new Vector3(),
  hit = createRayHit();
const cover = { dynamics: false };
const up = new Vector3(0, 1, 0);

// The travelling carriage winds a second spring. Releasing the seat at
// the right time converts it to a short, forward take-off along the bore.
export class Spring {
  remaining = 0;
  mount: unknown = null;
  kick = new Vector3();
  point = new Vector3();
  arm(gun: unknown) {
    this.mount = gun;
    this.remaining = RECOIL.time;
  }
  reset() {
    this.mount = null;
    this.remaining = 0;
  }
  step(dt: number) {
    this.remaining = Math.max(0, this.remaining - dt);
    if (!this.remaining) this.mount = null;
  }
  take(gun: unknown, col: CollisionWorld, base: Vector3, axis: Vector3) {
    if (!gun || gun !== this.mount || this.remaining <= 0) return false;
    this.reset();
    this.point.copy(base).addScaledVector(up, 2.63);
    // Never jump past a lintel or a moving deck. Thereafter normal pilot
    // substeps, impact damage, air steering and gravity resume immediately.
    start.copy(base).addScaledVector(up, 0.8);
    if (col.raycast(start, up, 2.7, cover, hit)) return false;
    face.copy(axis).setY(0);
    if (face.lengthSq() < 0.01) return false;
    face.normalize();
    this.kick.copy(face).multiplyScalar(RECOIL.speed);
    this.kick.y = RECOIL.lift + Math.max(0, axis.y) * 14;
    face.copy(this.kick).normalize();
    for (let j = 0; j < 2; j++) {
      start.copy(this.point).y += j ? 0.45 : -0.5;
      if (col.raycast(start, face, 6.6, cover, hit)) return false;
    }
    return true;
  }
}
