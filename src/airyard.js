import { worksMaterials } from './city/kiln.js';
import { loadingHall } from './terminal.js';
import { Railway } from './railway.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AIRYARD } from './field.js';
import { cranes, furnaces, moorings, yardPlan } from './yardPlan.js';
import { Convex, VCylinder, boxPlanes } from './collision.js';
import { buildAirship, sailcloth } from './airship.js';
import { mulberry32 } from './util.js';

const X = AIRYARD.x,
  Z = AIRYARD.z;
const iron = '#333744',
  patina = '#426666',
  paint = '#a7462b',
  gold = '#dcaa51',
  black = '#272733',
  oak = '#894e36',
  stone = '#917668';
const up = new THREE.Vector3(0, 1, 0);

function batching(materials) {
  return function batch(parent) {
    const lists = new Map();
    function add(g, color, material = 'shell') {
      if (color !== null) {
        const tint = new THREE.Color(color);
        const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
        for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
        g.setAttribute('color', colors);
      }
      if (material !== 'cloth') g.deleteAttribute('uv');
      // Extrusions carry independent face normals. Keep the whole batch indexed.
      if (!g.index) {
        const idx = new Uint16Array(g.attributes.position.count);
        for (let i = 0; i < idx.length; i++) idx[i] = i;
        g.setIndex(new THREE.BufferAttribute(idx, 1));
      }
      if (!lists.has(material)) lists.set(material, []);
      lists.get(material).push(g);
    }
    function box(x, y, z, w, h, d, c, m) {
      add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, m);
    }
    function bar(start, end, r, c, m) {
      const a = new THREE.Vector3(...start),
        b = new THREE.Vector3(...end);
      const q = new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize());
      const p = a.clone().lerp(b, 0.5);
      add(
        new THREE.CylinderGeometry(r, r, a.distanceTo(b), 5).applyQuaternion(q).translate(p.x, p.y, p.z),
        c,
        m,
      );
    }
    function flush() {
      for (const [key, items] of lists) {
        const mesh = new THREE.Mesh(mergeGeometries(items), materials[key]);
        mesh.castShadow = mesh.receiveShadow = key !== 'light';
        parent.add(mesh);
        for (const g of items) g.dispose();
      }
      lists.clear();
    }
    return { parent, add, bar, box, flush };
  };
}

function gantry(b, block, [x, z, side, h]) {
  const box = (dx, y, dz, w, ht, d, c = iron, mat = 'metal') =>
    b.box(x + side * dx, y, z + dz, w, ht, d, c, mat);
  const beam = (a, d, r, c = iron) =>
    b.bar([x + a[0] * side, a[1], z + a[2]], [x + d[0] * side, d[1], z + d[2]], r, c, 'metal');
  block(x, 4, z, 11, 8, 12);
  box(0, 4, 0, 11, 8, 12, stone, 'shell');
  box(0, 8, 0, 11.9, 1, 13, gold);
  box(0, 0.56, 0, 11.5, 1.12, 12.5, iron);
  box(0, 7.28, 0, 11.37, 0.57, 12.43, patina);
  // Flanged corner posts, louvred air intakes and a service door on
  // both track faces break up the solid foundation at street level.
  for (const sign of [-1, 1]) {
    for (const s of [-1, 1]) {
      box(sign * 5.35, 4, 5.84 * s, 0.815, 7.92, 0.856, iron);
      box(sign * 5.35, 2.12, 5.84 * s, 0.946, 0.48, 0.981, gold);
      box(sign * 5.35, 6.26, 5.84 * s, 0.946, 0.33, 0.981, gold);
      box(sign * 3.07, 4.24, s * 6.067, 2.38, 3.28, 0.229, black);
      for (let n = 0; n < 7; n++) box(sign * 3.07, 3 + n * 0.42, s * 6.243, 2.28, 0.17, 0.225, patina);
      box(sign * 5.559, 3.41, 3.67 * s, 0.268, 4.84, 0.31, iron);
    }
    box(sign * 5.579, 2.53, 0, 0.31, 5.06, 4.54, black);
    box(sign * 5.72, 2.25, 0, 0.159, 4.5, 3.77, patina);
    for (const s of [-1, 1]) {
      box(sign * 5.83, 1.7, 0.24 * s, 0.09, 0.64, 0.15, gold);
      box(sign * 5.838, 3.49, 0.9 * s, 0.081, 0.59, 1.17, black);
    }
    box(sign * 5.78, 4.91, 0, 0.53, 0.205, 5.1, gold);
    box(sign * 5.815, 2.27, 0, 0.05, 4.45, 0.11, black);
    box(sign * 5.59, 6.23, 0, 0.312, 0.42, 1.73, '#ffbc62', 'light');
  }
  block(x, h / 2 + 4, z, 6, h - 8, 6);
  for (let k of [-1, 1]) {
    for (let j of [-1, 1]) box(3 * k, h / 2 + 3, 3 * j, 0.56, h - 6, 0.56, paint);
    for (let i = 0; i < 6; i++) {
      const lo = 8 + (i * (h - 10)) / 6,
        hi = lo + (h - 10) / 6;
      beam([3 * k, lo, -3], [3 * k, hi, 3], 0.25);
      beam([-3, lo, 3 * k], [3, hi, 3 * k], 0.25);
      beam([-3, hi, 3 * k], [3, lo, 3 * k], 0.18, patina);
      box(0, hi, 3 * k, 6, 0.45, 0.45, gold);
    }
    box(2, h + 1.4, 2 * k, 44, 0.51, 0.45, paint);
    box(2, h - 1.4, 2 * k, 44, 0.5, 0.53, paint);
    for (let i = 0; i < 14; i++) {
      const base = -20 + (i * 44) / 14;
      beam(
        [base, h + (i % 2 ? 1.4 : -1.4), 2 * k],
        [base + 44 / 14, h + (i % 2 ? -1.4 : 1.4), 2 * k],
        0.19,
        gold,
      );
    }
    beam([-3, h, 2 * k], [0, h + 10, 0], 0.52);
    beam([4, h, 2 * k], [0, h + 10, 0], 0.52);
    beam([0, h + 10, 0], [24, h, 2 * k], 0.12);
    beam([0, h + 10, 0], [-20, h, 2 * k], 0.12);
  }
  block(x + side * 2, h, z, 44, 3.1, 4.4);
  box(0, h - 5, 0, 8, 5.5, 8, patina);
  box(0, h - 4, 0, 8.04, 1.46, 8.04, '#ffa83b', 'light');
  box(-16, h - 3, 0, 6, 6, 5, black);
  box(0, h + 10, 0, 1.3, 1.3, 1.3, '#ff4916', 'light');
  // Exposed deck below the boom — a high anchor for the next turn.
  const cargo = 19;
  box(cargo, h, 0, 3.4, 3.6, 5.2, patina);
  for (let k of [-1, 1]) {
    box(cargo, h - 6, 1.66 * k, 0.14, 12, 0.14, black);
    for (let d of [-1, 1]) beam([cargo, h - 12, 1.66 * k], [cargo + d * 3.1, h - 14, 2.2 * k], 0.135);
    box(cargo + 2 * k, h - 16.1, 0, 0.4, 4.56, 5.04, black);
  }
  box(cargo, h - 16, 0, 6.3, 4, 4.7, oak, 'shell');
  box(cargo, h - 14, 0, 6.6, 0.5, 5.1, gold);
  box(cargo, h - 18, 0, 6.6, 0.5, 5.1, gold);
  block(x + side * cargo, h - 16, z, 6.55, 4.38, 5);
}

function scenery(b, block, world) {
  // The launch platform, spare gas and cable depot.
  block(0, 14, -174, 52, 28, 24);
  b.box(0, 14, -174, 52, 28, 24, stone);
  loadingHall(b.parent, b, world.lampPower);
  b.box(0, 27.6, -174, 52.5, 0.85, 24.4, iron, 'metal');
  for (let i = -12; i <= 12; i++) {
    b.box(i * 2, 28.016, -174, 1.94, 0.045, 23.9, i % 2 ? '#98674a' : '#905d43');
    if (Math.abs(i) > 5) b.box(i * 2, 28.07, -162.8, 1.67, 0.058, 0.89, gold);
  }
  for (let k of [-1, 1]) {
    for (let i = -4; i < 4; i++) {
      const x = (i + 0.5) * 6;
      const height = Math.abs(x) < 6 ? 18.8 : 27.5;
      b.box(x, height * 0.5, -174 + k * 12, 0.45, height, 0.7, iron, 'metal');
      b.box(x, 18.94, -174 + k * 12, 0.63, 1.04, 0.82, gold, 'metal');
      b.box(x, 26.56, -174 + k * 12, 0.55, 0.72, 1.1, '#ffb85f', 'light');
    }
    b.box(0, 18.45, -174 + k * 12, 52, 0.49, 0.62, iron, 'metal');
    for (let i = -3; i <= 3; i++) b.box(25 * k, 28.98, -174 + 3 * i, 0.2, 1.96, 0.2, iron);
    b.box(25 * k, 29.9, -174, 0.29, 0.32, 19, gold);
    for (let u of [-1, 1]) b.box(5 * k + u * 1.38, 0.15, 15, 0.25, 0.26, 354, iron, 'metal');
    for (let i = -54; i < 64; i++) b.box(5 * k, 0.065, i * 3, 4.31, 0.12, 0.52, oak);
    for (let i = -6; i <= 6; i++) {
      const x = k * 24,
        z = i * 25;
      world.col.add(new VCylinder(X + x, Z + z, 0.28, 0, 6.18, { surface: 'metal' }));
      b.box(x, 2.88, z, 0.3, 5.76, 0.3, iron, 'metal');
      b.box(x, 5, z, 1, 1.6, 1, '#ffba67', 'light');
      b.box(x, 6, z, 1.47, 0.4, 1.47, patina);
    }
  }
  // Freight is placed along the yard apron, with both rails kept driveable.
  // Each stack has one collision shape. Their yellow strokes mark ledges.
  const stack = (x, z, levels, shade) => {
    block(x, levels * 1.18, z, 8.74, levels * 2.36, 5.96);
    for (let j = 0; j < levels; j++) {
      const y = 1.18 + 2.36 * j;
      b.box(x, y, z, 8.5, 2.32, 5.8, j % 2 ? patina : shade);
      for (let k of [-1, 1]) {
        b.box(x + k * 3.95, y, z, 0.45, 2.46, 6, black, 'metal');
        b.box(x + k * 3.95, y + 0.92, z, 0.46, 0.25, 6.1, gold, 'metal');
        for (let i of [-1, 1]) {
          b.box(x, y + i * 1.03, z + k * 2.93, 8.61, 0.22, 0.14, iron);
          b.bar([x - 3.8, y - i, z + k * 2.94], [x + 3.8, y + i, z + k * 2.94], 0.12, '#b68758');
          b.box(x + k * 4.24, y, z + i * 2.63, 0.19, 2.3, 0.23, iron);
        }
        b.box(x + k * 4.26, y, z, 0.19, 1.1, 1.52, '#cfa568');
      }
    }
  };
  for (const d of [-1, 1]) {
    for (const [i, z] of [-148, -117, -73, -17, 44, 76, 112, 142].entries()) {
      const x = d * (i % 3 === 0 ? 31 : 38);
      stack(x, z, 1 + ((i + (d === 1 ? 1 : 0)) % 3), i % 2 ? oak : paint);
    }
    for (const z of [-137, -57, 14, 87]) {
      const x = d * 16;
      if ((d === 1 && z === -57) || (d === -1 && z === 14)) continue;
      const y = 2.21;
      block(x, 1.84, z, 4.8, 3.68, 10);
      b.box(x, 0.94, z, 5, 1, 10.5, iron, 'metal');
      for (let k of [-1, 1]) {
        b.box(x + 2.12 * k, y, z, 0.25, 2.35, 9.6, patina);
        b.box(x + 2.12 * k, y + 1.12, z, 0.33, 0.24, 10, gold);
        b.box(x, y, z + 4.75 * k, 4.2, 2.29, 0.31, patina);
        for (const i of [-1, 1])
          b.add(
            new THREE.CylinderGeometry(0.86, 0.86, 0.49, 10)
              .rotateZ(Math.PI / 2)
              .translate(x + 2.26 * k, 0.86, z + i * 3.31),
            black,
            'metal',
          );
      }
      b.box(x, 3.26, z, 4.1, 0.1, 9.5, '#342b2b');
    }
  }
  for (const crane of cranes) gantry(b, block, crane);
  for (const [x, z] of furnaces) {
    for (const k of [-1, 1]) {
      const h = k === 1 ? 47 : 36;
      const txt = k * 6 + x;
      b.add(new THREE.CylinderGeometry(3.74, 4.62, h, 14).translate(txt, h / 2, z), '#7f4336');
      for (let j = 0; j < 6; j++) {
        const y = h * (0.38 + j * 0.12);
        const r = 4.93 - (y / h) * 0.87;
        b.add(new THREE.CylinderGeometry(r, r, 0.8, 14).translate(txt, y, z), iron, 'metal');
      }
      b.add(new THREE.CylinderGeometry(4.24, 4.14, 0.68, 14).translate(txt, h - 0.65, z), '#ff771c', 'light');
      b.add(new THREE.CylinderGeometry(3.48, 3.48, 0.2, 14).translate(txt, h + 0.05, z), black);
      world.col.add(new VCylinder(X + txt, Z + z, 4.21, 0, h, { surface: 'stone' }));
    }
  }
  b.flush();
}

// Steam is composited in a single instanced pass. Noise is stable in plume
// space so individual puffs do not stick to the camera during a long swing.
function steam(parent, time) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: time },
    fog: false,
    vertexShader: `
      uniform float t;
      varying float amount;
      varying vec2 st;
      varying float seed;
      void main(){
        seed = instanceMatrix[0][0];
        float s=fract(t*(.061+.014*sin(seed))+instanceMatrix[1][1]);
        vec3 p=instanceMatrix[3].xyz;
        p+=vec3(s*s*36.+sin(seed+t*.5)*s*5.,s*45.,cos(seed)*s*7.);
        vec4 m=modelViewMatrix*vec4(p,1.);
        float a=seed+t*.08;
        float c=cos(a), d=sin(a);
        m.xy+=mat2(c,-d,d,c)*position.xy*(9.+s*27.);
        amount=.24*smoothstep(3.,50.,-m.z)*(1.-smoothstep(195.,520.,-m.z))*(1.-smoothstep(.2,1.,s));
        st=uv;
        gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `
      varying vec2 st;
      varying float seed;
      varying float amount;
      void main(){
        vec2 q=(st-.5)*2.;
        float r=length(q)+.065*sin(st.y*24.+seed)*sin(st.x*18.+seed)+.1*sin(st.x*11.);
        gl_FragColor=vec4(mix(vec3(.16,.15,.16),vec3(.52,.48,.4),st.y),amount*(1.-smoothstep(.15,1.,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const smoke = new THREE.InstancedMesh(geometry, mat, furnaces.length * 32);
  const mat4 = new THREE.Matrix4();
  let instance = 0;
  for (const [x, z] of furnaces)
    for (let k of [-1, 1])
      for (let n = 0; n < 16; n++) {
        mat4.makeScale(n * 1.961 + x, n / 16, 1).setPosition(x + k * 6, k === 1 ? 47 : 36, z);
        smoke.setMatrixAt(instance++, mat4);
      }
  smoke.frustumCulled = false;
  parent.add(smoke);
  return smoke;
}

// The fixed docks never change. Rerolling detaches only the removable
// workshop sections. No textures or collision objects are shared across seeds.
export class Airyard {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'Aster Airyard';
    world.scene.add(this.group);
    const batch = this.batch = batching({
      cloth: new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: sailcloth(mulberry32(148)),
        roughness: 0.82,
      }),
      shell: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.41, metalness: 0.48 }),
      light: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.1, 1.94, 1.72) }),
    });
    const stage = new THREE.Group();
    stage.position.set(X, 0, Z);
    this.group.add(stage);
    const block = (x, y, z, w, h, d) =>
      world.col.add(
        new Convex(
          new THREE.Vector3(X + x, y, Z + z),
          0,
          boxPlanes(w / 2, h / 2, d / 2),
          Math.hypot(w, h, d) * 0.5,
          { surface: 'stone' },
        ),
      );
    scenery(batch(stage), block, world);
    this.smoke = steam(stage, world.uniformsTime);
    this.line = new Railway(stage, world);
    this.props = moorings.map(([x, y, z, ...spec]) =>
      buildAirship(world, this.group, batch, [X + x, y, Z + z, ...spec]),
    );
    this.spawn = new THREE.Vector3(X, 29.4, Z - 164);
    world.addDepot(new THREE.Vector3(X - 16, 28.12, Z - 174), 'LAUNCH DECK');
    world.addDepot(new THREE.Vector3(X + 28, 0.12, Z + 152), 'NORTH SIDING');
    for (const d of world.depots.slice(-2)) this.group.add(d.group);
    this.materials = worksMaterials(world);
    this.sections = [];
  }

  rebuild(seed) {
    const w = this.world;
    const obsolete = new Set(this.sections);
    if (obsolete.size) {
      for (const sec of obsolete) {
        for (const h of sec.houses) for (const c of h.cols) w.col.remove(c);
        for (const mesh of sec.meshes) {
          mesh.removeFromParent();
          mesh.geometry.dispose();
        }
      }
      w.obstacles = w.obstacles.filter((o) => !obsolete.has(o.house?.sec));
      w.houses = w.houses.filter((h) => !obsolete.has(h.sec));
      w.houseSections = w.houseSections.filter((sec) => !obsolete.has(sec));
    }
    this.seed = seed;
    const start = w.houseSections.length;
    const rng = mulberry32(seed ^ 0xc2d49f);
    const bricks = ['#f3ddcd', '#e8dac3', '#e8a49a', '#cdc8c8', '#f8e0d1'].map((c) => new THREE.Color(c));
    const roofing = ['#498185', '#428980', '#a06049', '#885443', '#6b7c92'].map((c) => new THREE.Color(c));
    w.houseSections.push({ houses: [], meshes: [] });
    let siding = 0;
    for (const { x, z, w: width, d, h, flat, yaw, material: i } of yardPlan(seed)) {
      w.addBuilding(x, z, yaw, width, d, h, { flat, siding: ++siding, plaster: bricks[i], roofC: roofing[i], random: rng });
    }
    this.sections = w.houseSections.slice(start);
    for (const sec of this.sections) w.compileDistrict(sec, this.group, this.materials);
  }

  update(time, quality) {
    this.line.update(time, quality);
    this.smoke.visible = quality > 0;
    for (const prop of this.props) prop.rotation.z = time * 3.33;
  }
}
