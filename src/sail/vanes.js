import * as T from 'three';
import { Capsule } from '../collision.js';
import {
  Rivets,
  iron,
  brass,
  brassDark,
  steel,
  night,
  wine,
  gild,
  verdigris,
  pearl,
  cold,
  tau,
} from '../bell/ironwork.js';
import { pin } from './silk.js';
import { bearing } from './flight.ts';

const radius = 17.85,
  segments = 32;
const coordinate = (r, a, z = 0) => new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
const at = (i) => coordinate(radius, (i * tau) / segments);

function millframe(mats) {
  const main = new Rivets(),
    emit = new Rivets();
  main.flat = emit.flat = true;
  for (let i = 0; i < segments; i++) {
    const a = (i * tau) / segments,
      b = a + tau / segments;
    pin(main, at(i), at(i + 1), 0.34, i % 4 === 3 ? gild : iron);
    for (let j of [-1, 1]) {
      pin(main, coordinate(radius + 0.44, a, 0.55 * j), coordinate(radius + 0.44, b, 0.55 * j), 0.092, brass);
    }
    const s = coordinate(radius, a);
    const l = coordinate(radius - 0.65, a);
    main.disc(s.x, s.y, 0, 0.445, 1.32, brassDark);
    const ornate = i % 4 === 0;
    main.disc(s.x, s.y, 0, ornate ? 0.756 : 0.32, 1.62, ornate ? brass : steel);
    if (ornate) {
      main.disc(s.x, s.y, 0, 0.572, 1.83, night);
      emit.disc(s.x, s.y, 0, 0.336, 1.88, cold);
      main.box(l.x, l.y, 0, 0.864, 0.867, 1, verdigris, 0, a + Math.PI / 4);
    }
    const x = i % 4 === 2 ? 16.61 : 16.85;
    pin(emit, coordinate(x, a + 0.013), coordinate(x, b - 0.013), 0.068, cold);
  }
  const ring = main.finish(mats.metal);
  ring.add(emit.finish(mats.light, false));
  return ring;
}

function fan() {
  const idx = [],
    pos = [],
    cols = [],
    uv = [],
    rgb = new T.Color();
  const n = 12,
    sections = 10;
  const p = new T.Vector3();
  for (let j = 0; j < n; j++) {
    const flip = j % 3 === 1;
    for (let i = 0; i <= sections; i++) {
      const corner = i / sections;
      const a = ((j + corner * 0.82) * tau) / n;
      for (let k = 0; k < 4; k++) {
        const v = [0, 0.099, 0.85, 1][k],
          warp = Math.sin(Math.PI * corner);
        const b = a + 0.093 * v;
        const r = 18.51 + v * (2.34 + (flip ? 1.01 : 0) + 0.62 * warp - 1.38 * corner);
        p.set(r * Math.cos(b), r * Math.sin(b), 0.86 * (0.5 - corner) * v + 0.186 * warp);
        const o = pos.length / 3;
        pos.push(...p.toArray());
        uv.push(v, corner);
        rgb.set(
          i === 0
            ? gild
            : k === 0 || k === 3
              ? flip
                ? wine
                : brass
              : flip
                ? 0xc13c30
                : j % 3 === 0
                  ? 0x349489
                  : pearl,
        );
        cols.push(rgb.r, rgb.g, rgb.b);
        if (k < 3 && i < sections) idx.push(o, o + 4, o + 1, o + 1, o + 4, o + 5);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const metal = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.63,
    metalness: 0.13,
  });
  const rotor = new T.Mesh(geo, metal);
  rotor.receiveShadow = true;
  return rotor;
}

function windfield() {
  // Only short curved strips are shaded. There is no full-screen quad
  // over the horizon, even when the camera passes through the wheel.
  const uv = [],
    position = [],
    index = [];
  for (let i = 0; i < 37; i++) {
    const horizontal = i < 5;
    const a = i * 2.4;
    const n = horizontal ? 72 : 11;
    for (let k = 0; k <= n; k++)
      for (let j = 0; j <= 1; j++) {
        const u = k / n;
        const angle = horizontal ? a + u * (i === 0 ? tau : 2.06) : a + u * 0.37;
        const r =
          (horizontal ? 14.12 + 0.43 * i : 6.3 + 8 * ((i * 0.37) % 1)) +
          (j - 0.5) * (i === 0 ? 0.195 : horizontal ? 0.098 : 0.041);
        const z = horizontal ? 0.072 * i - 1.03 : -10 + 13 * u;
        const q = position.length / 3;
        position.push(r * Math.cos(angle), r * Math.sin(angle), z);
        uv.push(u, i);
        if (j === 0 && k < n) index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
      }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const mat = new T.ShaderMaterial({
    uniforms: { seconds: { value: 0 }, charge: { value: 0 }, blend: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
     uniform float seconds,charge,blend;
     varying float light;
     void main(){
       float a=uv.y;
       float spin=seconds*(.39+.045*mod(a,5.));
       float whirl=spin+charge*.96;
       mat2 rot=mat2(cos(whirl),sin(whirl),-sin(whirl),cos(whirl));
       vec3 p=position;
       p.xy=rot*p.xy;
       float w=sin(3.14159265*uv.x);
       light=(a<.5?.97:w)*blend;
       if(a>4.5){
         float k=fract(seconds*.84+a*.5592);
         p.z+=22.*k-7.;
         p.xy*=1.+abs(p.z)*.012;
         light*=.66*sin(3.14159265*k);
       }
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }
   `,
    fragmentShader: `
     varying float light;
     uniform float charge;
     void main(){
       gl_FragColor=vec4(mix(vec3(.22,1.52,1.33),vec3(2.16,1.37,.3),charge),light);
     }
   `,
  });
  mat.forceSinglePass = true;
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 5;
  return mesh;
}

export function mill(mats) {
  const frame = millframe(mats),
    rotor = fan(),
    field = windfield();
  return {
    mount(node, n, cols) {
      const base = new Rivets();
      base.flat = true;
      const h = node.position.y - radius;
      const lower = new T.Vector3(0, -node.position.y, 0);
      base.drum(0, -radius - h * 0.5, 0, 1.14, h, iron);
      base.taper(0, -radius - 0.91, 0, 1.65, 2.1, brassDark);
      for (let i = 0; i < 6; i++) {
        const y = -radius - (h * i) / 6 - 0.27;
        base.drum(0, y, 0, 1.36, 0.27, gild);
        if (i > 0) base.drum(0, y - 0.51, 0, 1.22, 0.1, brass);
      }
      for (const d of [-1, 1]) {
        base.box(d * 0.82, -radius - h * 0.51, d * 0.89, 0.23, h * 0.92, 0.24, brass);
        base.box(d * 0.82, -radius - h * 0.51, -d * 0.89, 0.23, h * 0.92, 0.24, brass);
      }
      base.taper(0, lower.y + 1.41, 0, 1.78, 3, verdigris);
      const map = (p) => p.applyAxisAngle(T.Object3D.DEFAULT_UP, bearing).add(node.position);
      const solid = (a, b, r) => cols.push(new Capsule(map(a), map(b), r, { surface: 'metal' }));
      solid(lower, new T.Vector3(0, -radius, 0), 1.28);
      for (let i = 0; i < segments; i++) solid(at(i), at(i + 1), 0.58);
      const blades = rotor.clone(),
        air = field.clone();
      air.material = field.material.clone();
      const u = air.material.uniforms;
      node.add(frame.clone(), blades, air, base.finish(mats.metal));
      const close = n === 1 ? 1.14 : 1;
      return (t, range, pulse, calm, quality) => {
        node.visible = range < 420;
        if (!node.visible) return;
        blades.rotation.z = n * 1.56 + close * t * (calm ? 0.143 : 0.29);
        air.visible = range < (quality ? 340 : 224);
        if (!air.visible) return;
        u.seconds.value = t * (calm ? 0.45 : 1);
        u.charge.value = pulse;
        u.blend.value = 1 - T.MathUtils.smoothstep(range, 118, quality ? 340 : 224);
      };
    },
  };
}
