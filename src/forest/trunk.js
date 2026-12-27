import { VCylinder } from '../collision.js';

// Keep a conservative footprint for navigation, the spatial index and shelter.
// Hooks and the camera instead meet a truncated cone with a flat walkable cap.
export class Redwood extends VCylinder {
  constructor(x, z, radius, height, tip = radius * 0.56) {
    super(x, z, radius, 0, height, { surface: 'wood' });
    this.tip = tip;
    this.taper = (radius - tip) / height;
    this.cosine = 1 / Math.hypot(1, this.taper);
  }
  radiusAt(y) {
    return this.r - y * this.taper;
  }
  raycast(o, d, maxT, out) {
    const x = o.x - this.x,
      z = o.z - this.z,
      k = this.taper;
    let t = -1;
    const cap = d.y < 0 ? this.y1 : 0;
    const cY = cap - o.y;
    if (Math.abs(d.y) > 1e-9 && cY * d.y >= 0) {
      const q = cY / d.y;
      if (q <= maxT && q < out.t) {
        const u = x + d.x * q,
          v = z + d.z * q,
          r = cap ? this.tip : this.r;
        if (u * u + v * v <= r * r) {
          t = q;
          out.normal.set(0, cap ? 1 : -1, 0);
        }
      }
    }
    if (t < 0) {
      const r = this.radiusAt(o.y),
        dr = k * d.y;
      const a = d.x * d.x + d.z * d.z - dr * dr;
      const b = x * d.x + z * d.z + r * dr;
      const c = x * x + z * z - r * r;
      const delta = b * b - a * c;
      if (delta < 0) return false;
      // Entering root, including steep rays where a < 0 and rays parallel
      // to a generator of the cone (a == 0). Avoid subtracting near equals.
      const h = Math.sqrt(delta);
      if (b <= 0) t = b === h ? 0 : c / (h - b);
      else if (a < 0) t = (-b - h) / a;
      if (t < 0 || t > maxT || t >= out.t) return false;
      const y = o.y + t * d.y;
      if (y < 0 || y > this.y1) return false;
      out.normal.set(x + t * d.x, k * this.radiusAt(y), z + t * d.z).normalize();
    }
    out.t = t;
    out.collider = this;
    out.surface = this.surface;
    out.hookable = true;
    return true;
  }
  sphere(p, r, n) {
    if (p.y < -r || p.y > this.y1 + r) return 0;
    const dx = p.x - this.x,
      dz = p.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d >= this.r + r) return 0;
    const k = this.taper,
      c = this.cosine;
    const side = (d - this.radiusAt(p.y)) * c;
    if (side >= r) return 0;
    const top = p.y - this.y1;
    if (d <= this.tip && top >= side) {
      n.set(0, 1, 0);
      return r - top;
    }
    if (p.y < 0 && d <= this.r) {
      n.set(0, -1, 0);
      return r + p.y;
    }
    const u = d > 1e-8 ? dx / d : 1,
      v = d > 1e-8 ? dz / d : 0;
    const y = p.y - side * k * c;
    if (y < 0 || y > this.y1) {
      const radial = d - (y < 0 ? this.r : this.tip);
      const vertical = y < 0 ? p.y : top;
      const gap = Math.hypot(radial, vertical);
      if (gap >= r) return 0;
      n.set(u * radial, vertical, v * radial).normalize();
      return r - gap;
    }
    n.set(u * c, k * c, v * c);
    return r - side;
  }
}
