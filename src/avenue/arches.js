import * as T from 'three';
import { Rivets, brass, brassDark, iron, night, steel, gild, blue, cold } from '../bell/ironwork.js';
import { VCylinder, Convex, createRayHit, boxPlanes } from '../collision.js';
import { avenue, width, rise } from './race.ts';

const reach = new T.Vector3(),
  hit = createRayHit(),
  fixed = { dynamics: false };
const railY = rise + 1.5;
const pi = Math.PI;
const edge = width + 0.86;

// Two jacquard streamers share a surface. The crossbar pins the top row,
// the fly ends curl into the air over the street. Keep one shared clock
// and one geometry for all eight lengths of cloth.
function pennants(time) {
  const cloth = new T.PlaneGeometry(1, 1, 10, 32);
  const { position: p, uv } = cloth.attributes;
  const colors = [];
  const col = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i);
    const h = Math.abs(u - 0.5);
    p.setXYZ(i, (u - 0.5) * 2.34, -v * 13.5 + v ** 10 * (0.5 - h) * 4.4, 0);
    const feather = Math.abs(v - 0.25 - h * 0.31);
    const color =
      h > 0.395 || v > 0.935 || v < 0.041
        ? 0xffc45b
        : feather < 0.023 || Math.abs(feather - 0.107) < 0.025
          ? 0xffefd6
          : 0x1574bb;
    colors.push(...col.setHex(color).toArray());
  }
  cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.84 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uT = time;
    shader.vertexShader =
      'uniform float uT;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      float w=clamp(position.y*(-1.0/13.5),0.,1.);
      float phase=modelMatrix[3].x*1.3 + modelMatrix[3].z*.071 - 9.8*w + 4.9*uT;
      float curl=position.x*4.8+phase*.52;
      objectNormal.x-=.47*cos(curl)*w;
      objectNormal.y-=w*(.39*cos(phase)+.17);
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      transformed.x+=w*(.64*sin(phase*.68)+.28);
      transformed.z+=w*(.68*sin(phase)+.11*sin(curl)+1.64*w);
    `,
        );
  };
  const fly = new T.Mesh(cloth, mat);
  fly.receiveShadow = true;
  return fly;
}

function span(mats, time) {
  const root = new T.Group(),
    m = new Rivets(),
    lamp = new Rivets(),
    silk = pennants(time);
  m.drum(0, railY, 0, 0.41, 2 * edge + 6.5, brass, 0, pi / 2);
  m.drum(0, railY, 0, 0.44, 10.2, brassDark, 0, pi / 2);
  m.box(0, railY + 0.46, 0, 18, 0.21, 0.34, steel);
  m.box(0, railY - 0.43, 0, 18, 0.19, 0.31, gild);
  m.disc(0, railY, 0, 1.54, 0.94, iron);
  m.disc(0, railY, 0, 1.31, 1.04, blue);
  m.ring(0, railY, -0.49, 1.3, brass);
  m.ring(0, railY, 0.49, 1.3, brass);
  lamp.box(0, railY, 0, 1.06, 1.06, 1.09, cold, 0, pi / 4);
  for (const s of [-1, 1]) {
    const a = s * edge;
    m.drum(a, -6, 0, 0.255, 37, iron);
    for (let j = 0; j < 6; j++) m.drum(a, railY - j * 5 - 0.77, 0, 0.37, 0.21, brass);
    m.drum(a, railY - 0.8, 0, 0.51, 3, brassDark);
    m.taper(a, railY + 1, 0, 0.73, 1.07, brass);
    m.spike(a, railY + 2.37, 0, 0.43, 1.91, gild);
    m.box(a, railY, 0, 1.02, 1.02, 1.07, iron, 0, pi / 4);
    for (let i = 0; i < 5; i++) m.drum(s * (1.62 + i * 0.8), railY, 0, 0.48, 0.12, gild, 0, pi / 2);
    m.box(s * (edge - 1.1), railY - 1.08, 0, 0.29, 3.1, 0.46, iron, 0, (-s * pi) / 4);
    const x = s * 5.6;
    m.drum(x, railY, 0, 0.57, 2.25, brass, 0, pi / 2);
    for (const d of [-1, 1]) m.drum(x + 0.98 * d, railY, 0, 0.71, 0.23, brassDark, 0, pi / 2);
    m.disc(x, railY, 0, 0.7, 1.06, night);
    lamp.disc(x, railY, 0, 0.48, 1.13, cold);
    lamp.box(a, 0, 0, 0.14, rise * 2, 0.58, cold);
    for (let j = 0; j < 4; j++) {
      const y = rise - j * 7.2;
      m.taper(a, y - 0.4, 0, 0.41, 0.5, brass);
      lamp.drum(a, y, 0, 0.43, 0.43, cold);
    }
    const flag = silk.clone();
    flag.position.set(s * (edge + 1.92), railY - 0.18, 0);
    root.add(flag);
    for (const d of [-1, 1]) {
      m.box(s * (edge - 0.73), d * (rise - 0.35), 0, 2.29, 0.27, 0.38, brassDark, 0, s * d * 0.59);
      lamp.box(s * (edge - 0.73), d * (rise - 0.35), 0, 2.08, 0.16, 0.42, cold, 0, s * d * 0.59);
    }
  }
  const body = m.finish(mats.metal),
    light = lamp.finish(new T.MeshBasicMaterial({ vertexColors: true }), false);
  root.add(body, light);
  return { root, light };
}
export class Arches {
  constructor(root, col, mats) {
    this.col = col;
    this.time = { value: 0 };
    this.active = -1;
    const shared = span(mats, this.time);
    this.cols = [];
    this.gates = avenue.map((c, i) => {
      const node = i === 0 ? shared.root : shared.root.clone();
      const light = node.children[node.children.length - 1];
      if (i) light.material = light.material.clone();
      node.position.copy(c);
      node.name = 'Avenue • ' + (i + 1);
      root.add(node);
      const beam = c.clone().setY(c.y + railY);
      const rail = new Convex(beam, 0, boxPlanes(edge + 3.25, 0.54, 0.53), edge + 3.33, { surface: 'metal' });
      rail.avenue = i + 1;
      this.cols.push(rail);
      const hooks = [];
      for (const s of [-1, 1]) {
        const pole = new VCylinder(s * edge, c.z, 0.28, 0, c.y + railY + 1.7, { surface: 'metal' });
        const foot = new VCylinder(s * edge, c.z, 0.46, 0, c.y - 23, { surface: 'metal' });
        this.cols.push(pole);
        if (c.y > 23) this.cols.push(foot);
        hooks.push(new T.Vector3(5.6 * s, beam.y, beam.z));
      }
      return { node, rail, hooks, light, contact: new T.Vector3(), collider: rail };
    });
    // The columns meet the ground at the differing gate elevations.
    const legs = new Rivets();
    for (const c of avenue) {
      const h = c.y - 23;
      if (h <= 0) continue;
      for (const s of [-1, 1]) {
        legs.drum(s * edge, h * 0.5, c.z, 0.45, h, iron);
        legs.drum(s * edge, h, c.z, 0.49, 0.32, gild);
        legs.taper(s * edge, 0.95, c.z, 0.71, 1.9, brassDark);
      }
    }
    root.add(legs.finish(mats.metal));
  }
  mount(on) {
    if (this.on === on) return;
    this.on = on;
    if (on) {
      for (const c of this.cols) this.col.add(c);
      this.col.build();
    } else for (const c of this.cols) this.col.remove(c);
  }
  animate(t, index, open) {
    this.time.value = t;
    this.active = open ? index : -1;
    for (let i = 0; i < this.gates.length; i++) {
      const mat = this.gates[i].light.material;
      if (i === this.active) mat.color.setRGB(1.5, 1.04, 0.96).multiplyScalar(0.98 + 0.22 * Math.sin(t * 5.5));
      else if (i < index) mat.color.setRGB(0.32, 0.48, 0.14);
      else mat.color.setRGB(0.4, 0.33, 0.4);
    }
  }
  // Smart aim assists only the marked span. Each line still needs an
  // unobstructed gear-to-metal path. Manual focus remains entirely free.
  find(pos, from, cam, side, range) {
    let i = this.active;
    if (i < 0 || !this.gates[i]) return null;
    const c = avenue[i];
    if (Math.abs(pos.x) > 27 || pos.z < c.z - 129 || pos.z > c.z + 18) return null;
    if (
      i < this.gates.length - 1 &&
      c.z - pos.z < (side < 0 ? 24 : 16) &&
      cam.forward.z > 0.55 &&
      Math.abs(pos.x) < width &&
      Math.abs(c.y - pos.y) < rise + 1.4
    )
      i++;
    const r = this.gates[i];
    if (!r) return null;
    const aim = r.hooks[side * cam.rightFlat.x > 0 ? 1 : 0];
    reach.subVectors(aim, from);
    const d = reach.length();
    if (d < 7 || d > range || reach.multiplyScalar(1 / d).dot(cam.forward) < 0.76) return null;
    if (this.col.raycast(from, reach, d + 0.13, fixed, hit)?.collider !== r.rail) return null;
    r.contact.copy(hit.point);
    return r;
  }
}
