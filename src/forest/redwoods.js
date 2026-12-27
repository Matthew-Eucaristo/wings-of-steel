import * as T from 'three';
import { fireflies } from './fireflies.js';
import { Undergrowth } from './undergrowth.js';
import { Woodlot } from './woodlot.js';
import { plantRedwoods } from './layout.js';
import { mulberry32 } from '../random.js';
import { geology } from '../textures.js';
import { Redwood } from './trunk.js';
import { Capsule } from '../collision.js';

const V = T.Vector3;
const up = new V(0, 1, 0);
const branch = new V(),
  foot = new V(),
  point = new V(),
  normal = new V(),
  tangent = new V();
const rotation = new T.Quaternion();

// Vertical fissures run at the same world scale on each section of the
// trunk. The moss and old water line are independent of the unwrap seam.
function bark(w) {
  const m = new T.MeshStandardMaterial({ ...w.textures.bark, vertexColors: true, roughness: 0.9 });
  m.normalScale.set(0.94, 0.93);
  m.customProgramCacheKey = () => 'redwood-1';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWash = { value: geology() };
    sh.uniforms.uRain = w.wet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 barkPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nbarkPoint=transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 barkPoint;
      uniform float uRain;
      uniform sampler2D uWash;
    `,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float y=barkPoint.y;
      vec2 uvFace=barkPoint.xz+y*vec2(.061,-.159);
      vec3 broad=texture2D(uWash,uvFace*.053).rgb;
      vec3 tight=texture2D(uWash,(barkPoint.xz+vec2(.24,.71)*y)*.42).rgb;
      float variation=.47*broad.r+.33*tight.g+.2*broad.b;
      float moss=smoothstep(.43,.62,variation+.17-.24*smoothstep(1.,9.,y)-.17*smoothstep(15.,44.,y));
      float soak=uRain*(.44+.68*tight.x);
      vec3 fiber=texture2D(map,vMapUv*vec2(3.,2.7)+.41).rgb;
      diffuseColor.rgb*=vec3(1.09,.78,.59)*(.62+2.2*fiber.r)*(.64+.8*broad.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.095,.139,.044)*(.49+1.3*tight.g)*(.43+3.1*fiber.g),moss);
      diffuseColor.rgb*=(.36+.64*smoothstep(0.,1.9,y))*(1.-soak*.39);
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      roughnessFactor=mix(.88+.1*moss,.38,soak);`,
      );
  };
  w.sunfield.receive(m);
  return m;
}

function colorize(g, k) {
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const shade = k * (0.71 + 0.32 * T.MathUtils.smoothstep(y, 0, 31));
    colors.set([shade, shade, shade], 3 * i);
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  return g;
}

function limb(a, b, r, tip, sides = 8) {
  const length = branch.subVectors(b, a).length();
  // Overlapping pieces hide both disks on the roots and fine branches.
  // Keep closed ends on the eight-sided boughs used as cable anchors.
  const g = new T.CylinderGeometry(tip, r, length, sides, 1, sides < 8);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r * 1.2)), (uv.getY(i) * length) / 7);
  rotation.setFromUnitVectors(up, branch.normalize());
  g.translate(0, length * 0.5, 0)
    .applyQuaternion(rotation)
    .translate(a.x, a.y, a.z);
  return colorize(g, 0.97);
}

function shaft(trunk, rot) {
  const { r, tip, y1: h, x, z } = trunk;
  // Large UV islands tile on integral boundaries. Keep corrugation inside
  // the anchor contact allowance and author the normal continuously at 2π.
  const geo = new T.CylinderGeometry(tip, r, h, 24, 7);
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + h * 0.5;
    const a = Math.atan2(p.getX(i), p.getZ(i)) + rot;
    const v = Math.sin(a * 7 + y * 0.124) * 0.044 + 0.021 * Math.sin(11 * a - y * 0.063);
    const k = trunk.radiusAt(y) + v;
    const radial = Math.hypot(p.getX(i), p.getZ(i)) > 0.1 ? k : 0;
    p.setXYZ(i, x + Math.sin(a) * radial, y, z + Math.cos(a) * radial);
    if (Math.abs(n.getY(i)) < 0.95) {
      const slope = (0.308 * Math.cos(7 * a + y * 0.124) + 0.231 * Math.cos(11 * a - y * 0.063)) / k;
      normal.set(Math.sin(a) - slope * Math.cos(a), trunk.taper, Math.cos(a) + slope * Math.sin(a)).normalize();
      n.setXYZ(i, normal.x, normal.y, normal.z);
    }
    uv.setXY(i, uv.getX(i) * Math.round(1.05 * r), (uv.getY(i) * h) / 8);
  }
  return colorize(geo, 1.04);
}

function buttress(trunk, a, rng) {
  const r = trunk.r,
    s = Math.sin(a),
    c = Math.cos(a),
    w = 0.17 * r;
  // Root spurs project above the duff at the foot, then turn in. Curl the
  // ends underground so the ground cover can blend at the seam.
  const h = 1.6 + rng() * 1.53;
  const dx = r * (1.36 + 0.44 * rng());
  const a1 = new V(trunk.x + s * (r - 0.12), h, trunk.z + c * (r - 0.12));
  const a2 = new V(trunk.x + s * (r + 0.43), 0.48, trunk.z + c * (r + 0.43));
  const a3 = new V(trunk.x + s * dx + c * 0.49, -0.2, trunk.z + c * dx - s * 0.49);
  const a0 = new V(trunk.x + s * r * 0.83, 5.6 + rng() * 3, trunk.z + c * r * 0.83);
  return [limb(a0, a1, 0.12, w * 0.68, 6), limb(a1, a2, w * 0.69, w, 6), limb(a2, a3, w, 0.08, 6)];
}

export class Forest {
  constructor(w, radius) {
    this.insects = fireflies(w);
    this.trees = plantRedwoods(w.rng, w.obstacles, radius);
    const rng = mulberry32(22214);
    const cells = new Map();
    const mat = bark(w);
    for (const t of this.trees) {
      const { x, z, radius: r, height: h, rot } = t;
      const trunk = w.col.add(new Redwood(x, z, r, h));
      t.solid = trunk;
      const key = Math.floor((x + 46) / 100) + ':' + Math.floor((z + 22) / 100);
      if (!cells.has(key)) cells.set(key, []);
      const parts = [];
      cells.get(key).push({ t, parts });
      parts.push(['shaft', shaft(trunk, rot)]);
      for (const a of t.roots) for (const g of buttress(trunk, a, rng)) parts.push(['root', g]);
      for (const arm of t.arms) {
        const { start, end, dir, width, bearing, length } = arm;
        const base = start.clone().addScaledVector(dir, trunk.radiusAt(start.y) * 0.8);
        const tip = end.clone().addScaledVector(dir, -0.44);
        arm.solid = w.col.add(new Capsule(base, tip, width * 0.83, { surface: 'wood' }));
        parts.push(['bough', limb(base, end, width, width * 0.67)]);
        // Splits are too fine to snag a harness. Their parent remains
        // hookable all the way to the growing tip.
        const join = foot.copy(start).addScaledVector(dir, length * 0.73);
        for (const sign of [-1, 1]) {
          const a = bearing + sign * (0.75 + rng() * 0.88);
          point.copy(end).add(tangent.set(Math.sin(a) * 3.9, 2 + rng() * 2, Math.cos(a) * 3.9));
          parts.push(['twig', limb(join, point, width * 0.35, 0.055, 5)]);
        }
      }
      for (const spray of t.leaves) {
        if (spray.high) {
          const p = foot.set(x, Math.min(h - 1.4, spray.center.y - 5), z);
          parts.push(['bough', limb(p, spray.center, 0.63, 0.18, 6)]);
        }
        w.grove.crown(spray);
      }
    }
    w.trails.bake(this.trees);
    this.plants = new Undergrowth(w, this.trees);
    this.cells = [];
    for (const trees of cells.values()) {
      const m = new Woodlot(trees, mat);
      w.scene.add(m);
      this.cells.push(m);
    }
  }
  update(eye, range, game) {
    this.plants.update(eye, game);
    this.insects(eye, game);
    for (const mesh of this.cells) mesh.select(eye, range);
  }
}
