// A circular viaduct beyond the playable perimeter links the workshops to
// the valley. One tile spans two piers. The train follows the same radius
// analytically, so changing the simulation step never separates its cars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AIRYARD } from './field.js';
import { pineBelt, foothills } from './conifers.js';

export const VIADUCT = Object.freeze({
  radius: AIRYARD.radius + 92,
  height: 26,
  spanCount: 60,
  speed: 20,
  length: 15.8,
  cars: 7,
});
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
  const half = r * Math.tan(arc / 2),
    width = half * 2 + 0.15;
  const offset = r * Math.cos(arc / 2) - r;
  box(0, h - 2.3, offset, width, 4.1, 9.6, stone);
  box(0, h - 1, offset, width, 0.68, 10.26, edge);
  box(0, h - 0.35, offset, width, 0.56, 8.1, beam);
  box(-half, h / 2 - 1, offset, 5.1, h + 1, 9, stone);
  box(-half, h - 8, offset, 6.5, 1.6, 10, edge);
  box(-half, h - 4.4, offset, 6.1, 1.3, 9.4, edge);
  box(-half, 1, offset, 8.1, 4.5, 10.7, stone);
  for (const s of [-1, 1]) {
    box(0, h + 0.18, offset + 1.92 * s, width, 0.4, 0.45, iron);
    box(0, h + 0.85, offset + 4.76 * s, width, 0.4, 0.44, beam);
    for (let j = -2; j <= 2; j++) box((width * j) / 5, h + 0.3, offset + 4.76 * s, 0.22, 1.66, 0.22, beam);
  }
  // Open iron arch. Endpoints touch at the keystone beneath the track.
  for (let k = 0; k < 9; k++) {
    const a0 = (Math.PI * k) / 9,
      a1 = (Math.PI * (k + 1)) / 9;
    const x0 = 15.1 * Math.cos(a0),
      y0 = 11 + 10 * Math.sin(a0);
    const x1 = 15.1 * Math.cos(a1),
      y1 = 11 + 10 * Math.sin(a1);
    const x = (x0 + x1) * 0.5,
      y = (y0 + y1) * 0.5;
    box(
      x,
      y,
      offset,
      Math.hypot(x1 - x0, y1 - y0) + 0.48,
      1.92,
      7.94,
      k % 2 ? edge : stone,
      Math.atan2(y1 - y0, x1 - x0),
    );
    if (y < 19.5) box(x, (y + 22) * 0.5, offset, 1.34, 22 - y, 6.46, iron);
  }
  return finish();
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
  const smoke = new THREE.InstancedMesh(quad, mat, 27);
  smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smoke.frustumCulled = false;
  return smoke;
}
export class Railway {
  constructor(parent, world) {
    this.world = world;
    const structural = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 });
    this.bridge = repeat(bridgeGeometry(), structural, spans, (m, i) => {
      const a = i * arc;
      m.makeRotationY(a);
      m.setPosition(r * Math.sin(a), 0, r * Math.cos(a));
    });
    this.bridge.name = 'Aster · Ring viaduct';
    parent.add(this.bridge);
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
    this.train.add(this.smoke);
    parent.add(this.train);
    this.m = new THREE.Matrix4();
    this.p = new THREE.Vector3();
    this.update(0, 2);
  }
  update(time, quality) {
    for (const [i, object] of this.segments.entries()) {
      object.rotation.y = railPose(time, i, object.position);
    }
    this.soundOrigin.copy(this.segments[0].position);
    this.soundOrigin.x += AIRYARD.x;
    this.soundOrigin.y += 4.4;
    this.soundOrigin.z += AIRYARD.z;
    this.glass.color.setScalar(1.23 + this.world.lampPower.value * 2);
    this.smoke.visible = this.pines.visible = quality > 0;
    this.pines.count = quality > 1 ? this.treeCount : Math.min(2112, this.treeCount);
    if (!this.smoke.visible) return;
    this.smoke.material.uniforms.color.value.copy(this.world.scene.fog.color).multiplyScalar(0.75);
    for (let i = 0; i < this.smoke.count; i++) {
      const t = (i + ((time * 7) % 1)) / this.smoke.count,
        lag = t * 3.85;
      const a = railPose(time - lag, -4.72 / spacing, this.p);
      this.p.x += lag * 4 + Math.sin(t * 10 + time) * t;
      this.p.z += t * 2 * Math.cos(time + t * 6);
      this.p.y += 8.83 + lag * (6.54 + 0.72 * Math.cos(a * 3));
      this.m.makeScale(4.53 + 21 * t, t, 1).setPosition(this.p);
      this.smoke.setMatrixAt(i, this.m);
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }
}
