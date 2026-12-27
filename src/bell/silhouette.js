import { Vector3, CylinderGeometry, ConeGeometry } from 'three';
import { boxPlanes, Convex, VCylinder } from '../collision.js';
import { SPIRE } from '../field.js';

const drum = new CylinderGeometry(1, 1, 1, 8);
const spire = new ConeGeometry(1, 1, 8);
const slate = 0x354463,
  copper = 0x287983,
  gold = 0xcf9050,
  porcelain = 0xd3e0ea;
const wood = 0x60413b,
  red = 0x8f3434,
  blue = 0x21445c;
const sides = [-1, 1];
const pt = (a, x, y, z) => new Vector3(a.x + x * a.c + z * a.s, y, a.z - x * a.s + z * a.c);

// Keep the broad structures in the house's destructible section. Even
// the octagonal lookout's roof receives tapered grapple collision.
export function silhouette(world, a, h, index, flat) {
  const { w, d, top } = h;
  const outer = Math.hypot(h.x - SPIRE.x, h.z) > 121;
  const timber = index % 3 === 0 ? wood : slate;
  const cap = index % 2 ? copper : slate;
  const add = (c) => {
    c.house = h;
    h.cols.push(world.col.add(c));
  };
  const box = (x, y, z, width, height, depth) => {
    add(
      new Convex(
        pt(a, x, y, z),
        h.yaw,
        boxPlanes(width * 0.5, height * 0.5, depth * 0.5),
        0.5 * Math.hypot(width, height, depth),
        { surface: 'wood' },
      ),
    );
  };
  if (outer && flat && index % 4 !== 0) {
    // A glass lantern, raised far enough to silhouette against the other street.
    const x = (index % 2 ? 1 : -1) * 0.22 * w,
      z = 0.14 * d;
    const y = top + 2.04;
    const color = index % 2 ? copper : 0x963b37;
    a.box(x, y, z, 6.1, 4.51, 5.83, slate);
    a.box(x, y + 0.36, z, 6.16, 2.43, 5.95, 0xffb64b);
    box(x, y, z, 6.5, 4.84, 6.2);
    for (const s of sides) {
      for (const k of [-2, -1, 0, 1, 2]) {
        a.box(x + 1.49 * k, y + 0.34, z + 2.99 * s, 0.33, 2.44, 0.2, timber);
        a.box(x + 3.11 * s, y + 0.34, z + 1.44 * k, 0.24, 2.44, 0.32, timber);
      }
      a.box(x, y + 2.26, z + s * 1.62, 7.47, 0.49, 3.86, color, s * 0.28);
      a.box(x, y + 2.5, z + s * 1.65, 7.64, 0.14, 3.89, porcelain, s * 0.28);
    }
  } else if (outer && !flat && (index % 7 === 1 || index % 9 === 0)) {
    const x = (index % 2 ? 1 : -1) * w * 0.178;
    const center = pt(a, x, 0, 0);
    const tall = index % 3 === 0 ? 10.2 : 6.42;
    const cylinder = (r, a, b) => add(new VCylinder(center.x, center.z, r, a, b, { surface: 'stone' }));
    a.piece(drum, x, top, 0, 3.12, 10, 3.12, timber);
    a.piece(drum, x, top + 1.86, 0, 3.48, 0.32, 3.48, porcelain);
    a.piece(drum, x, top + 3.38, 0, 3.18, 2.56, 3.18, gold);
    a.piece(drum, x, top + 5.14, 0, 3.74, 0.71, 3.74, cap);
    a.piece(drum, x, top + 5.52, 0, 3.77, 0.2, 3.77, porcelain);
    a.piece(spire, x, top + 5.61 + tall * 0.5, 0, 3.77, tall, 3.77, cap);
    a.piece(spire, x, top + 6.48 + tall, 0, 0.37, 3, 0.37, gold);
    for (let j = 0; j < 8; j++)
      a.box(
        x + Math.cos((j * Math.PI) / 4) * 3.06,
        top + 3.42,
        Math.sin((j * Math.PI) / 4) * 3.06,
        0.5,
        2.64,
        0.5,
        timber,
      );
    cylinder(3.29, top - 4.96, top + 5.61);
    for (let i = 0; i < 4; i++)
      cylinder(3.36 - 0.83 * i, top + 5.61 + i * tall * 0.25, top + 5.61 + (i + 1) * tall * 0.25);
  } else if (!flat && index % 2 === 0) {
    const slope = ((h.top - h.h) * 2) / d;
    const z = 0.313 * d;
    const y = h.top - z * slope;
    const height = 1.48;
    // Matching dormers face the clock square. The overhang has enough
    // depth to take a landing at the edge of the pitched roof.
    for (const x of [-0.244 * w, 0, 0.244 * w]) {
      a.box(x, y + 0.34, z, 2.51, 3.11, 2.32, timber);
      a.box(x, y + 0.43, z + 1.17, 1.52, 1.89, 0.083, 0xf5b154);
      a.box(x, y + 0.43, z + 1.22, 0.15, 2.04, 0.14, timber);
      a.box(x, y + 0.45, z + 1.23, 1.74, 0.14, 0.17, timber);
      a.box(x, y + height + 0.6, z, 3.11, 0.45, 3.27, cap, 0.23);
      a.box(x, y + height + 0.81, z, 3.19, 0.15, 3.42, porcelain, 0.23);
      box(x, y + 0.53, z, 2.59, 3.22, 2.37);
    }
  }
  // Varied shop fronts take their colours from the ward's banners.
  const awning = [blue, red, copper, slate][index % 4];
  const face = d * 0.5;
  const width = Math.min(8.47, w * 0.64);
  if (index % 5 !== 3) {
    a.box(0, 1.62, face + 0.12, width, 3.16, 0.31, timber);
    a.box(0, 1.52, face + 0.31, 1.82, 2.94, 0.21, blue);
    a.box(0, 1.95, face + 0.44, 1.16, 0.88, 0.13, 0xf9c966);
    for (const s of sides) {
      const x = s * width * 0.329;
      a.box(x, 1.77, face + 0.34, width * 0.271, 1.96, 0.21, 0xe89446);
      a.box(x, 1.77, face + 0.47, 0.18, 2.12, 0.12, timber);
      a.box(x, 2.17, face + 0.48, width * 0.271, 0.18, 0.12, timber);
      a.box(x, 0.64, face + 0.42, width * 0.3, 0.22, 0.48, porcelain);
      a.box(width * 0.5 * s, 1.71, face + 0.27, 0.42, 3.48, 0.74, slate);
    }
    a.box(0, 3.58, face + 0.85, width + 0.92, 0.24, 2.11, awning, 0.33);
    a.box(0, 3.24, face + 1.78, width + 1.06, 0.35, 0.2, awning);
    a.box(0, 3.75, face + 0.85, width + 0.91, 0.11, 2.12, porcelain, 0.33);
  }
  if (index % 3 !== 1) {
    for (const s of sides) {
      const x = s * (w * 0.5 - 0.61);
      a.box(x, h.h * 0.5, face + 0.14, 0.62, h.h, 0.44, timber);
      a.box(x, h.h - 0.7, face + 0.34, 0.93, 1.41, 0.68, gold);
      for (const sign of sides) {
        const dz = sign * (d * 0.5 + 0.21);
        a.box(x, 4.31, dz, 2.25, 0.33, 0.62, porcelain);
      }
    }
  }
}
