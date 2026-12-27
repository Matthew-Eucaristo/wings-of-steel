import * as T from 'three';
import { Masonry } from '../district.js';
import { VCylinder } from '../collision.js';
import { glowSprite } from '../textures.js';

const brass = 0xca964e,
  iron = 0x273039,
  blue = 0x424e57;
export const lampPositions = Array.from({ length: 34 }, (_, i) => {
  const a = (i * Math.PI) / 6 + 0.13;
  return i < 12
    ? [32 * Math.sin(a), 32 * Math.cos(a), a]
    : [i % 2 ? -6.2 : 6.2, 56 + 28 * Math.floor((i - 12) / 2), Math.PI / 2];
});

function post() {
  const b = new Masonry();
  // Model the shaft as one turned profile with a shared seam. No
  // overlapping end caps at each change of metal or diameter.
  const sections = [
    [0, 0.315, blue],
    [0.24, 0.315, blue],
    [0.245, 0.259, iron],
    [0.348, 0.259, iron],
    [0.352, 0.205, blue],
    [0.72, 0.205, blue],
    [0.725, 0.223, brass],
    [0.777, 0.223, brass],
    [0.78, 0.191, iron],
    [0.85, 0.191, iron],
    [0.87, 0.16, iron],
    [1.03, 0.16, iron],
    [1.04, 0.169, brass],
    [1.09, 0.169, brass],
    [1.1, 0.15, iron],
    [3.43, 0.105, iron],
    [3.44, 0.135, brass],
    [3.53, 0.135, brass],
    [3.54, 0.17, blue],
    [3.68, 0.17, blue],
    [3.7, 0.14, brass],
    [3.77, 0.14, brass],
    [3.79, 0.22, iron],
    [3.96, 0.22, iron],
    [3.97, 0.343, brass],
    [4.028, 0.343, brass],
    [4.05, 0.34, iron],
  ];
  const column = new T.LatheGeometry(
    sections.map(([y, r]) => new T.Vector2(r, y)),
    8,
  );
  b.piece(column, 0, 0, 0, 1, 1, 1, iron);
  const tint = new T.Color();
  for (let j = 0; j < column.attributes.position.count; j++) {
    tint.set(sections[j % sections.length][2]);
    b.colors[j * 3] = tint.r;
    b.colors[j * 3 + 1] = tint.g;
    b.colors[j * 3 + 2] = tint.b;
  }
  column.dispose();
  const ring = new T.CylinderGeometry(1, 1, 1, 8, 1, true);
  for (const [y, r, h, col] of [
    [4.723, 0.477, 0.09, iron],
    [4.773, 0.459, 0.042, brass],
    [5.02, 0.087, 0.12, brass],
  ])
    b.piece(ring, 0, y, 0, r, h, r, col);
  ring.dispose();
  b.piece(new T.ConeGeometry(0.5, 0.25, 8), 0, 4.916, 0, 1, 1, 1, blue);
  b.piece(new T.SphereGeometry(0.094, 7, 4), 0, 5.135, 0, 1, 1.3, 1, brass);
  for (let i = 0; i < 6; i++) {
    b.basis(0, 0, (i * Math.PI) / 3);
    b.box(0, 4.38, 0.333, 0.043, 0.69, 0.046, iron, 0.152);
    b.box(0, 4.59, 0.31, 0.39, 0.033, 0.038, iron);
    b.box(0, 3.823, 0.162, 0.052, 0.384, 0.068, blue, 0.724);
  }
  return b.geometry();
}

export function lampGlow(world,count,height = 4.39) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uHalo: { value: glowSprite() }, uPower: world.lampPower },
    vertexShader: `
      varying vec2 vUv;
      varying float falloff;
      uniform float uPower;
      void main(){
        vUv=uv;
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(0.,${height.toFixed(2)},0.,1.);
        float z=-eye.z;
        falloff=uPower*smoothstep(1.,7.,z)*(1.-smoothstep(84.,190.,z));
        eye.z+=.4;
        eye.xy+=position.xy*(3.9+uPower);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float falloff;
      uniform sampler2D uHalo;
      void main(){
        float m=texture2D(uHalo,vUv).a;
        gl_FragColor=vec4(1.,.45,.098,m*falloff*.37);
      }`,
  });
  return new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, count);
}

export class Lanterns {
  constructor(world, positions = lampPositions, parent = world.scene) {
    this.regional = positions !== lampPositions;
    const n = positions.length;
    this.world = world;
    this.frame = new T.InstancedMesh(
      post(),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.37, metalness: 0.47 }),
      n,
    );
    const distant = new Masonry();
    distant.piece(new T.CylinderGeometry(0.12, 0.216, 4.14, 5, 1, true), 0, 2.06, 0, 1, 1, 1, iron);
    distant.piece(new T.ConeGeometry(0.54, 0.38, 5), 0, 4.91, 0, 1, 1, 1, blue);
    this.far = new T.InstancedMesh(distant.geometry(), this.frame.material, n);
    this.frame.castShadow = this.frame.receiveShadow = true;
    this.frame.frustumCulled = this.far.frustumCulled = false;
    this.frame.visible = this.far.visible = false;
    this.lights = [];
    this.active = [];
    this.remote = [];
    const glass = new T.CylinderGeometry(0.36, 0.264, 0.65, 6);
    glass.translate(0, 4.39, 0);
    this.lens = new T.InstancedMesh(
      glass,
      new T.MeshStandardMaterial({
        color: 0xffdba8,
        emissive: 0xffac48,
        roughness: 0.23,
      }),
      n,
    );
    this.halo = lampGlow(world,n);
    this.halo.frustumCulled = false;
    const matrix = new T.Matrix4();
    for (const [i, [x, z, a]] of positions.entries()) {
      matrix.makeRotationY(a).setPosition(x, 0, z);
      this.lights.push({ pos: new T.Vector3(x, 2.5, z), matrix: matrix.clone() });
      this.lens.setMatrixAt(i, matrix);
      this.halo.setMatrixAt(i, matrix);
      world.col.add(new VCylinder(x, z, 0.159, 0, 5.17, { surface: 'metal' }));
    }
    this.frame.name = 'Gas lamps · ironwork';
    this.lens.name = 'Gas lamps · lenses';
    parent.add(this.frame, this.far, this.lens, this.halo);
  }
  update(eye, quality) {
    const lamp = this.world.lampPower.value;
    this.lens.material.emissiveIntensity = 0.28 + lamp * 3.7;
    const inRange = this.regional || Math.abs(eye.x) < 294 && eye.z < 538 && eye.z > -264;
    this.halo.visible = inRange && quality > 0 && lamp > 0.22;
    this.lens.visible = inRange;
    const detail = [29, 46, 64][quality];
    let n = 0,
      m = 0;
    if (inRange)
      for (const o of this.lights) {
        const near = o.pos.distanceToSquared(eye) < detail * detail;
        if (!this.world.street.visible(o.pos, 2.8, near ? 5 : 0)) continue;
        const group = near ? this.frame : this.far;
        const list = near ? this.active : this.remote;
        const id = near ? n++ : m++;
        if (list[id] === o) continue;
        list[id] = o;
        group.setMatrixAt(id, o.matrix);
        group.instanceMatrix.needsUpdate = true;
      }
    this.frame.count = n;
    this.far.count = m;
    this.frame.visible = n > 0;
    this.far.visible = m > 0;
  }
}
