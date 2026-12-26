import * as T from 'three';
import { mulberry32 } from '../util.js';

const { clamp } = T.MathUtils;
const ember = new T.Color(3.95, 1.025, 0.14),
  coal = new T.Color(0.49, 0.038, 0.012);
const pos = new T.Vector3(),
  flow = new T.Vector3();
const cool = 2.05,
  span = 5.95;
const reach = 16;

// Keep the direction of travel in body units. The field is evaluated
// from the post-skinning position so rigid armor, eyes, joints and their
// shadow casters vanish at the same front. No transparent sorting or
// additional silhouette draw is needed.
const mask = `
uniform float uCinder, uAshX, uAshY, uAshZ, uAshSize;
varying vec3 vAshPoint;
float ashField(){
  if(uCinder<=.0)return 3.;
  vec3 q=(vAshPoint-vec3(uAshX,uAshY,uAshZ))*uAshSize;
  float p=sin(2.63*q.x+1.13*q.z)*sin(3.36*q.y-1.91*q.z);
  float fine=sin(q.x*16.83+q.y*13.4)*sin(q.z*21.05-q.y*15.1);
  float red=sin(8.1*q.y-6.13*q.x+1.97*q.z)*cos(q.x*6.84+9.21*q.z);
  return length(q)+1.16+.50*p+.33*red+.25*fine-uCinder*${reach}.;
}
`;
function install(material, channels, depth = false) {
  const prepare = material.onBeforeCompile;
  const signature = material.customProgramCacheKey();
  material.customProgramCacheKey = () => signature + '-cinders-1';
  material.onBeforeCompile = function (sh, renderer) {
    prepare.call(this, sh, renderer);
    Object.assign(sh.uniforms, channels);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAshPoint;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
     vAshPoint=(modelMatrix*vec4(transformed,1.)).xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + mask).replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       float heatline=ashField();
       if(heatline<.0) discard;`,
    );
    if (!depth)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(heatline<1.42){
        float edge=1.-smoothstep(.04,.266,heatline);
        float soot=1.-smoothstep(.28,1.42,heatline);
        float glow=1.-smoothstep(.10,.74,heatline);
        outgoingLight=mix(outgoingLight,vec3(.044,.026,.033),soot*.94)
                      +vec3(.81,.091,.007)*glow*glow+vec3(4.,1.45,.25)*edge;
      }
      #include <opaque_fragment>`,
      );
  };
  return material;
}

export function emberTime(t) {
  return clamp((t - cool) / span, 0, 1);
}
export function ashDistance(p, c, scale) {
  const x = (p.x - c.x) / scale,
    y = (p.y - c.y) / scale,
    z = (p.z - c.z) / scale;
  const body = Math.sin(2.63 * x + 1.13 * z) * Math.sin(3.36 * y - 1.91 * z);
  const detail = Math.sin(x * 16.83 + y * 13.4) * Math.sin(z * 21.05 - y * 15.1);
  const red = Math.sin(8.1 * y - 6.13 * x + 1.97 * z) * Math.cos(x * 6.84 + 9.21 * z);
  return Math.hypot(x, y, z) + 1.16 + 0.5 * body + 0.33 * red + 0.25 * detail;
}

export class Embers {
  constructor(t) {
    this.target = t;
    this.channels = {
      uCinder: { value: 0 },
      uAshX: { value: 0 },
      uAshY: { value: 0 },
      uAshZ: { value: 0 },
      uAshSize: { value: 1 / t.s },
    };
    this.radius = 0;
    this.origin = new T.Vector3();
    this.next = 0.76;
    this.random = mulberry32((t.seed || 733) ^ 268479);
    this.surfaces = new Map();
    // The most common material is compiled with the actor on first use.
    install(t.mat, this.channels);
  }
  ignite() {
    if (this.depth) return;
    const t = this.target;
    this.depth = install(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), this.channels, true);
    t.root.traverse((part) => {
      if (!part.isMesh || part === t.distanceMesh) return;
      if (part.castShadow) part.customDepthMaterial = this.depth;
      const base = part.material;
      if (base === t.mat) return;
      if (!this.surfaces.has(base)) {
        const clone = base.clone();
        clone.customProgramCacheKey = () => base.customProgramCacheKey();
        clone.onBeforeCompile = base.onBeforeCompile;
        this.surfaces.set(base, install(clone, this.channels));
      }
      part.material = this.surfaces.get(base);
    });
  }
  get finished() {
    return this.radius >= reach;
  }
  gone(part) {
    if (this.radius <= 0) return false;
    const r = (this.radius - 1.15) * this.target.s - part.r * 0.6;
    return (
      r >= 0 && part.a.distanceToSquared(this.origin) <= r * r && part.b.distanceToSquared(this.origin) <= r * r
    );
  }
  detached(point) {
    return this.radius > 0 && ashDistance(point, this.origin, this.target.s) < this.radius;
  }
  update() {
    const t = this.target,
      u = this.channels;
    this.origin.copy(t.nape.c);
    u.uAshX.value = this.origin.x;
    u.uAshY.value = this.origin.y;
    u.uAshZ.value = this.origin.z;
    u.uCinder.value = emberTime(t.deadT);
    this.radius = reach * u.uCinder.value;
    if (t.deadT < this.next || u.uCinder.value >= 1) return;
    this.next = t.deadT + 0.059;
    this.vent();
  }
  vent() {
    const t = this.target,
      rng = this.random,
      fx = t.game.vfx;
    // Choose a point on the limb still touching the hot front. The
    // disabled colliders of previously severed forearms live outside
    // the world and must not emit particles.
    const n = t.parts.length;
    const k = Math.floor(rng() * n);
    const s = t.s;
    let emitted = 0;
    for (let i = 0; i < n; i++) {
      const a = t.parts[(k + i) % n];
      if (a.a.y < -100 || this.gone(a)) continue;
      pos.lerpVectors(a.a, a.b, rng());
      flow.set(rng() - 0.5, 0.3 + 0.5 * rng(), rng() - 0.5).normalize();
      pos.addScaledVector(flow, a.r * 0.83);
      const d = Math.abs(pos.distanceTo(this.origin) / s + 1.04 - this.radius);
      if (d > 1.83 && this.radius > 1.1) continue;
      if (this.radius > 0.28 && d < 1.28) {
        for (let j = 0; j < 3; j++) {
          flow.set(1.13 + rng() * 1.47, 1.56 + rng() * 3.98, 2.41 * rng() - 1.14);
          fx.add.spawn(pos, flow, {
            life: 0.62 + rng() * 0.86,
            size0: (0.24 + rng() * 0.36) * s,
            size1: 0.025 * s,
            color: ember,
            colorEnd: coal,
            stretch: 0.036,
            buoy: 1.55,
            drag: 0.95,
            rot: rng() * 6,
            rotV: rng() * 2,
            fadeIn: 0.074,
          });
        }
      }
      if (!emitted) fx.steam(pos, s * (1.29 + rng() * 0.54), 2.08);
      else if (rng() < 0.46) fx.wisp(pos, s * 2.1);
      if (++emitted >= 2) break;
    }
  }
  dispose() {
    this.depth?.dispose();
    for (const surface of this.surfaces.values()) surface.dispose();
    this.surfaces.clear();
  }
}
