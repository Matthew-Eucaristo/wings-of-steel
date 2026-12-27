// A circular viaduct on the edge of Aster links the workshops to
// the valley. One tile spans two piers. The train follows the same radius
// analytically, so changing the simulation step never separates its cars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AIRYARD } from './field.js';
import { pineBelt, foothills } from './conifers.js';

import { Exhaust, PUFFS } from './rail/exhaust.ts';
import { CarriageDetail } from './rail/coach.js';
import { arch } from './rail/track.js';
import { VIADUCT } from './rail/service.ts';
export { VIADUCT };
const { radius: r, height: h, spanCount: spans, speed, length: spacing } = VIADUCT;
const arc = (2 * Math.PI) / spans;
const stone = '#816852',
  edge = '#af9276',
  beam = '#343039',
  iron = '#353b46',
  teal = '#18515e',
  gold = '#d8a456';
const soot = '#252637',
  red = '#992d20',
  white = '#e1c697',
  coal = '#4d5460';
export function railPose(t, index, position) {
  const angle = (speed * t - index * spacing) / r;
  position.set(r * Math.sin(angle), h, r * Math.cos(angle));
  return angle;
}

// Build one surface per material. Reuse it for every bay of the viaduct
// and both mountain-side rows, keeping the draw count independent of length.
function parts() {
  const list = [];
  function add(g, tint) {
    const shade = new THREE.Color(tint);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) shade.toArray(colors, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    list.push(g);
  }
  function box(x, y, z, w, height, d, color, angle = 0) {
    add(new THREE.BoxGeometry(w, height, d).rotateZ(angle).translate(x, y, z), color);
  }
  function cylinder(x, y, z, ra, length, color, axis = 'z', rb = ra) {
    const g = new THREE.CylinderGeometry(ra, rb, length, 10);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    add(g.translate(x, y, z), color);
  }
  function finish() {
    const g = mergeGeometries(list);
    for (const m of list) m.dispose();
    list.length = 0;
    return g;
  }
  return { box, cylinder, finish };
}
function bridgeGeometry() {
  const { box, finish } = parts();
  const metal = parts();
  const half = r * Math.tan(arc / 2),
    width = half * 2 + 0.15;
  const offset = r * Math.cos(arc / 2) - r;
  box(0, h - 2.3, offset, width, 4.1, 9.6, stone);
  box(0, h - 1, offset, width, 0.68, 10.26, edge);
  metal.box(0, h - 0.35, offset, width, 0.56, 8.1, beam);
  for (let j = 0; j < 22; j++)
    metal.box(
      ((j + 0.5) / 22) * width - width / 2,
      h + 0.048,
      offset,
      0.49,
      0.19,
      5.7,
      j % 3 ? '#573b2c' : '#805037',
    );
  box(-half, h / 2 - 1, offset, 5.1, h + 1, 9, stone);
  box(-half, h - 8, offset, 6.5, 1.6, 10, edge);
  box(-half, h - 4.4, offset, 6.1, 1.3, 9.4, edge);
  box(-half, 1, offset, 8.1, 4.5, 10.7, stone);
  for (const s of [-1, 1]) {
    metal.box(0, h + 0.18, offset + 1.92 * s, width, 0.4, 0.45, iron);
    metal.box(0, h + 0.395, offset + 1.92 * s, width, 0.073, 0.546, '#a9afa7');
    metal.box(0, h - 0.73, offset + 5.063 * s, width, 0.112, 0.215, beam);
    metal.box(0, h - 1.42, offset + 4.893 * s, width, 0.147, 0.212, '#483328');
    metal.box(0, h + 0.85, offset + 4.76 * s, width, 0.4, 0.44, beam);
    for (let j = -2; j <= 2; j++)
      metal.box((width * j) / 5, h + 0.3, offset + 4.76 * s, 0.22, 1.66, 0.22, beam);
  }
  // Open iron arch. Endpoints touch at the keystone beneath the track.
  arch((x, y, width, angle, k) => {
    box(x, y, offset, width, 1.92, 7.94, k % 2 ? edge : stone, angle);
    if (y < 19.5) metal.box(x, (y + 22) * 0.5, offset, 1.34, 22 - y, 6.46, iron);
  });
  // Local planar coordinates keep mortar courses continuous across the
  // piers. A darker underside grounds the deck even away from the shadow map.
  const g = finish(),
    { position, normal, color } = g.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const nx = normal.getX(i),
      ny = normal.getY(i);
    uv.setXY(i, (Math.abs(nx) > 0.76 ? z : x) / 7, (Math.abs(ny) > 0.76 ? z : y) / 7);
    const k = (ny < -0.4 ? 1.12 : 2.31) * (0.72 + 0.28 * THREE.MathUtils.smoothstep(y, 1, 11));
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  g.setAttribute('uv', uv);
  return [g, metal.finish()];
}

function trainBody(engine, color) {
  const { box, cylinder, finish } = parts();
  const glow = parts();
  box(0, 1.21, 0, 15.84, 0.4, 1.02, soot);
  box(0, 1.87, 0, 14.85, 0.98, 4.6, engine ? red : teal);
  box(0, 2.45, 0, 14.81, 0.24, 4.74, gold);
  if (engine) {
    box(-4.75, 4.55, 0, 4.8, 4.57, 4.65, red);
    box(-4.75, 7.01, 0, 5.48, 0.45, 5.21, soot);
    cylinder(1.81, 4.51, 0, 1.97, 8.87, iron, 'x');
    cylinder(6.48, 4.51, 0, 1.83, 0.6, soot, 'x');
    cylinder(4.72, 7.29, 0, 0.95, 2.63, soot, 'y', 0.68);
    cylinder(4.72, 8.45, 0, 1.06, 0.4, gold, 'y');
    cylinder(0.31, 6.6, 0, 0.76, 1.3, red, 'y');
    for (const x of [-1.76, 1.7, 4, 6.28]) cylinder(x, 4.51, 0, 2.04, 0.19, gold, 'x');
    box(6.89, 2.35, 0, 1.67, 0.62, 5.03, red);
    glow.cylinder(6.89, 4.51, 0, 0.92, 0.22, '#ffbc58', 'x');
  } else {
    box(0, 4.32, 0, 14.16, 3.98, 4.76, color);
    box(0, 6.46, 0, 14.78, 0.53, 5.14, soot);
    box(0, 6.83, 0, 13.42, 0.29, 4.13, coal);
    box(0, 3.83, 0, 14.29, 0.18, 4.87, gold);
  }
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      cylinder(i * 2.52, 1.26, side * 1.93, 1.04, 0.49, soot);
      cylinder(i * 2.52, 1.26, side * 2.19, 0.53, 0.22, engine ? red : coal);
    }
    if (engine) {
      box(0, 1.26, side * 2.34, 10.4, 0.19, 0.18, gold);
      glow.box(-4.52, 5.27, side * 2.36, 2.43, 1.58, 0.12, white);
      box(-4.52, 5.27, side * 2.48, 0.23, 1.62, 0.12, soot);
    } else {
      for (let i = -3; i <= 3; i++) glow.box(i * 1.84, 4.95, side * 2.38, 1.21, 1.44, 0.13, white);
    }
  }
  return { shell: finish(), glass: glow.finish() };
}

function repeat(geometry, material, count, at) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    at(m.identity(), i);
    mesh.setMatrixAt(i, m);
  }
  mesh.computeBoundingSphere();
  return mesh;
}

function steam() {
  const quad = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: new THREE.Color() } },
    vertexShader: `varying vec2 vUV; varying float age;
 void main(){
   age=instanceMatrix[1][1];
   vec4 pos=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
   pos.xy+=position.xy*instanceMatrix[0][0];
   vUV=uv;gl_Position=projectionMatrix*pos;
 }`,
    fragmentShader: `uniform vec3 color;varying float age; varying vec2 vUV;
 void main(){
  vec2 q=vUV*2.-1.;
  float f=length(q)+.084*sin(8.*q.x+age*4.)*cos(7.*q.y);
  gl_FragColor=vec4(color,(1.-smoothstep(.07,1.,f))*.67*(1.-age));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
  });
  const smoke = new THREE.InstancedMesh(quad, mat, PUFFS);
  smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smoke.frustumCulled = false;
  return smoke;
}
export class Railway {
  constructor(parent, world) {
    this.world = world;
    const structural = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 });
    const [ashlar, track] = bridgeGeometry();
    const masonry = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.91,
      ...world.textures.stone,
    });
    masonry.normalScale.set(0.79, 0.79);
    const atSpan = (m, i) => {
      const a = i * arc;
      m.makeRotationY(a);
      m.setPosition(r * Math.sin(a), 0, r * Math.cos(a));
    };
    this.bridge = repeat(ashlar, masonry, spans, atSpan);
    this.ironwork = repeat(track, structural, spans, atSpan);
    this.bridge.name = 'Aster · Ring viaduct';
    parent.add(this.bridge, this.ironwork);
    const hills = foothills(r);
    this.pines = pineBelt(r, hills);
    this.treeCount = this.pines.count;
    parent.add(this.pines, hills);
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.glass = lit;
    this.soundOrigin = new THREE.Vector3();
    this.train = new THREE.Group();
    this.train.name = 'Halvard · Valley Line';
    const engine = trainBody(true, iron),
      carriage = trainBody(false, red);
    const bogie = trainBody(false, teal);
    this.segments = [];
    for (let i = 0; i < VIADUCT.cars; i++) {
      const car = new THREE.Group(),
        part = i === 0 ? engine : i % 2 ? carriage : bogie;
      car.add(new THREE.Mesh(part.shell, structural), new THREE.Mesh(part.glass, lit));
      this.segments.push(car);
      this.train.add(car);
    }
    this.smoke = steam();
    this.exhaust = new Exhaust();
    this.train.add(this.smoke);
    parent.add(this.train);
    this.m = new THREE.Matrix4();
    this.p = new THREE.Vector3();
    this.update(0, 2);
  }
  setPassengerService(active) {
    this.exhaust.reset();
    if (active) this.detail ??= new CarriageDetail(this, parts);
    this.detail?.show(active);
    this.bridge.castShadow = active;
    this.bridge.receiveShadow = this.ironwork.receiveShadow = active;
    for (const car of this.segments) car.children[0].castShadow = car.children[0].receiveShadow = active;
  }
  sync(time) {
    for (const [i, object] of this.segments.entries()) {
      object.rotation.y = railPose(time, i, object.position);
    }
    if (this.serviceTime != null) this.detail?.animate(time * speed);
    this.soundOrigin.copy(this.segments[0].position);
    this.soundOrigin.x += AIRYARD.x;
    this.soundOrigin.y += 4.4;
    this.soundOrigin.z += AIRYARD.z;
  }
  update(time, quality) {
    if (this.serviceTime == null) this.sync(time);
    else this.exhaust.record(time, this.serviceTime * speed);
    this.glass.color.setScalar(1.23 + this.world.lampPower.value * 2);
    this.smoke.visible = quality > 0;
    this.pines.visible = quality > 0 && this.world.gameRef?.prefs.foliage !== false;
    this.pines.count = quality > 1 ? this.treeCount : Math.min(2900, this.treeCount);
    if (!this.smoke.visible) return;
    this.smoke.material.uniforms.color.value.copy(this.world.scene.fog.color).multiplyScalar(0.75);
    for (let i = 0; i < this.smoke.count; i++) {
      const t = this.serviceTime == null ? (i + ((time * 7) % 1)) / PUFFS : this.exhaust.age(i);
      const lag = (t * PUFFS) / 7;
      const emitted = this.serviceTime == null ? time - lag : this.exhaust.station(i) / speed;
      const a = railPose(emitted, -4.72 / spacing, this.p);
      this.p.x += lag * 4 + Math.sin(t * 10 + time) * t;
      this.p.z += t * 2 * Math.cos(time + t * 6);
      this.p.y += 8.83 + lag * (6.54 + 0.72 * Math.cos(a * 3));
      this.m.makeScale(4.53 + 21 * t, t, 1).setPosition(this.p);
      this.smoke.setMatrixAt(i, this.m);
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }
}
