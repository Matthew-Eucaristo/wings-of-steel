import { sightBlade } from './combat/contact.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { damp, clamp } from './util.js';

const brass = 0xc9933f,
  gold = 0xf0ca84,
  steel = 0x3a434e,
  iron = 0x1e222b;
const leather = 0x3c2720,
  dark = 0x1f1715,
  wrap = 0x6f312e;
const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.82, roughness: 0.28 });
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
const edge = new THREE.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.84,
  roughness: 0.16,
  emissive: new THREE.Color(0xffbe55),
  emissiveIntensity: 0,
});
const flash = new THREE.MeshBasicMaterial({ color: 0xffd897 });
const geometry = new Map();

// Local forward is -Z. Group by finish to share draw calls and GPU buffers
// between hands. Round the silhouette, with all wear and inlays in vertex color.
function parts(name, build) {
  if (!geometry.has(name)) {
    const list = [];
    function put(g, color, x, y, z, pitch = 0, yaw = 0, roll = 0) {
      const geo = g.index ? g.toNonIndexed() : g;
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll)));
      geo.translate(x, y, z);
      const colors = new Float32Array(3 * geo.attributes.position.count);
      const rgb = new THREE.Color(color);
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.deleteAttribute('uv');
      list.push(geo);
    }
    const box = (x, y, z, w, h, d, color, round = 0, pitch = 0, yaw = 0, roll = 0) =>
      put(
        round ? new RoundedBoxGeometry(w, h, d, 1, round) : new THREE.BoxGeometry(w, h, d),
        color,
        x,
        y,
        z,
        pitch,
        yaw,
        roll,
      );
    const tube = (x, y, z, r, length, color, tip = r, pitch = Math.PI / 2, roll = 0) =>
      put(new THREE.CylinderGeometry(tip, r, length, 12, 1), color, x, y, z, pitch, 0, roll);
    build(box, tube, put);
    geometry.set(name, mergeGeometries(list));
  }
  return geometry.get(name);
}

function gunmetal() {
  return parts('pistol', (box, tube) => {
    box(0, 0.038, 0, 0.072, 0.176, 0.084, iron, 0.011, 0.24);
    box(0, 0.118, -0.1, 0.082, 0.086, 0.318, steel, 0.009);
    box(0, 0.095, -0.191, 0.077, 0.055, 0.275, iron, 0.008);
    box(0, 0.16, -0.084, 0.062, 0.014, 0.279, iron, 0.002);
    box(0, 0.118, 0.057, 0.09, 0.082, 0.015, brass, 0.005);
    tube(0, 0.12, 0.069, 0.026, 0.021, iron);
    tube(0, 0.12, 0.083, 0.015, 0.01, brass);
    tube(0, 0.12, 0.09, 0.006, 0.005, gold);
    tube(0, 0.128, -0.313, 0.032, 0.199, iron, 0.029);
    tube(0, 0.079, -0.314, 0.019, 0.079, brass);
    for (const z of [-0.378, -0.303, -0.291, -0.23, -0.037]) tube(0, 0.128, z, 0.034, 0.008, brass);
    tube(0, 0.128, -0.399, 0.036, 0.027, steel);
    tube(0, 0.128, -0.413, 0.021, 0.005, 0x111111);
    box(0, 0.163, -0.34, 0.009, 0.028, 0.022, brass, 0.003);
    box(0, 0.179, -0.342, 0.006, 0.006, 0.016, gold);
    for (const s of [-1, 1]) {
      box(s * 0.026, 0.17, 0.015, 0.011, 0.022, 0.03, iron);
      box(s * 0.026, 0.18, 0.026, 0.008, 0.008, 0.011, gold);
      box(s * 0.041, 0.111, -0.101, 0.003, 0.006, 0.272, brass);
      for (let i = 0; i < 6; i++) box(s * 0.041, 0.14, 0.036 - i * 0.012, 0.004, 0.026, 0.005, iron, 0, -0.17);
      for (const z of [-0.174, -0.073]) tube(s * 0.043, 0.121, z, 0.005, 0.005, brass, 0.005, 0, Math.PI / 2);
    }
    box(0, 0.014, -0.102, 0.018, 0.024, 0.128, brass, 0.003);
    box(0, 0.04, -0.143, 0.018, 0.079, 0.022, brass, 0.004, 0.32);
    box(0, 0.057, -0.093, 0.013, 0.046, 0.015, iron, 0.003, -0.36);
  });
}

function guard() {
  return parts('guard', (box, tube) => {
    // Inline sword grip along -Z axis (never an L-shaped pistol receiver).
    tube(0, 0, 0.025, 0.021, 0.165, leather, 0.02);
    for (let i = 0; i < 6; i++) {
      const z = -0.042 + i * 0.026;
      tube(0, 0, z, 0.0225, 0.0045, i % 2 ? brass : steel, 0.0225);
    }
    // Faceted antique-brass pommel & gold diamond finial.
    tube(0, 0, 0.112, 0.027, 0.02, iron, 0.024);
    tube(0, 0, 0.132, 0.031, 0.022, brass, 0.022);
    tube(0, 0, 0.148, 0.017, 0.014, gold, 0.006);
    // Subtle underside ODM trigger-lever bow (slim mechanical accent, zero gun silhouette).
    box(0, -0.03, 0.015, 0.01, 0.008, 0.105, iron, 0.002);
    box(0, -0.022, -0.038, 0.011, 0.026, 0.012, brass, 0.002, 0.35);
    box(0, -0.022, 0.072, 0.011, 0.022, 0.012, brass, 0.002, -0.35);
    // Sculpted swept winged crossguard.
    box(0, 0, -0.078, 0.112, 0.026, 0.032, steel, 0.006);
    box(0, 0, -0.086, 0.068, 0.032, 0.03, brass, 0.005);
    for (const s of [-1, 1]) {
      // Primary swept wing quillons angled gently outward and forward toward -Z.
      box(s * 0.074, 0, -0.082, 0.062, 0.019, 0.022, brass, 0.004, 0, -s * 0.22);
      box(s * 0.108, 0.002, -0.095, 0.042, 0.012, 0.016, gold, 0.003, 0, -s * 0.42);
      // Secondary layered steel pinion feather behind the brass wing.
      box(s * 0.066, 0, -0.068, 0.048, 0.013, 0.014, iron, 0.002, 0, -s * 0.14);
      tube(s * 0.048, 0, -0.082, 0.009, 0.028, gold, 0.009, 0);
      // Raised gold diamond medallion on left/right faces of the guard.
      box(0, s * 0.016, -0.082, 0.024, 0.005, 0.024, gold, 0, 0, Math.PI / 4);
    }
    // Tapered brass blade collar (habaki / ricasso clamp) cradling the inline steel.
    box(0, 0, -0.106, 0.056, 0.022, 0.032, brass, 0.004);
    box(0, 0, -0.118, 0.046, 0.017, 0.014, steel, 0.003);
  });
}

// Sleek double-beveled tapered longsword blade along -Z with a true needle tip.
// Ultra-fine pale score lines preserve a subtle nod to replaceable ODM steel.
function temperedSteel() {
  return parts('blade', (box, tube, put) => {
    const stations = [
      // [z, halfWidth, ridgeHalfThick, fullerHalfWidth]
      [0.0, 0.025, 0.0085, 0.006],
      [-0.58, 0.0215, 0.0072, 0.0048],
      [-0.82, 0.0155, 0.0052, 0.0032],
      [-0.94, 0.008, 0.0028, 0.0014],
      [-1.0, 0.0, 0.0, 0.0],
    ];
    const quad = (pos, a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const tri = (pos, a, b, c) => pos.push(...a, ...b, ...c);
    const addFacet = (positions, color) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.computeVertexNormals();
      put(g, color, 0, 0, 0);
    };
    const outerEdge = [], innerBevel = [], fuller = [];
    for (let i = 0; i < stations.length - 1; i++) {
      const [z0, w0, t0, f0] = stations[i];
      const [z1, w1, t1, f1] = stations[i + 1];
      const tip = w1 === 0;
      for (const side of [-1, 1]) {
        for (const face of [-1, 1]) {
          const e0 = [side * w0, 0, z0];
          const b0 = [side * f0, face * t0, z0];
          const c0 = [0, face * (t0 * 0.78), z0];
          if (tip) {
            const pTip = [0, 0, z1];
            if (side * face > 0) {
              tri(outerEdge, e0, b0, pTip);
              tri(fuller, b0, c0, pTip);
            } else {
              tri(outerEdge, b0, e0, pTip);
              tri(fuller, c0, b0, pTip);
            }
          } else {
            const e1 = [side * w1, 0, z1];
            const b1 = [side * f1, face * t1, z1];
            const c1 = [0, face * (t1 * 0.78), z1];
            if (side * face > 0) {
              quad(outerEdge, e0, b0, b1, e1);
              quad(fuller, b0, c0, c1, b1);
            } else {
              quad(outerEdge, b0, e0, e1, b1);
              quad(fuller, c0, b0, b1, c1);
            }
          }
        }
      }
      // Bright razor highlight ribbon hugging the cutting edges.
      for (const side of [-1, 1]) {
        const ew0 = side * w0, mw0 = side * (w0 * 0.72), mt0 = t0 * 0.42;
        if (tip) {
          const pTip = [0, 0, z1];
          for (const face of [-1, 1]) {
            if (side * face > 0) tri(innerBevel, [ew0, 0, z0], [mw0, face * mt0, z0], pTip);
            else tri(innerBevel, [mw0, face * mt0, z0], [ew0, 0, z0], pTip);
          }
        } else {
          const ew1 = side * w1, mw1 = side * (w1 * 0.72), mt1 = t1 * 0.42;
          for (const face of [-1, 1]) {
            if (side * face > 0) quad(innerBevel, [ew0, 0, z0], [mw0, face * mt0, z0], [mw1, face * mt1, z1], [ew1, 0, z1]);
            else quad(innerBevel, [mw0, face * mt0, z0], [ew0, 0, z0], [ew1, 0, z1], [mw1, face * mt1, z1]);
          }
        }
      }
    }
    addFacet(outerEdge, 0xc8d9e8);
    addFacet(innerBevel, 0xf8fcff);
    addFacet(fuller, 0x506072);
    // Subtle forged score grooves along the flat.
    for (let i = 1; i <= 5; i++) {
      const z = -i * 0.148;
      const w = 0.036 - i * 0.0018;
      for (const face of [-1, 1]) box(0, face * 0.0074, z, w, 0.0011, 0.0014, 0x8c9aa6, 0, 0, 0.22);
    }
    // Sculpted brass ricasso base collar & inlaid fuller diamond.
    box(0, 0, -0.02, 0.052, 0.0185, 0.04, brass, 0.003);
    box(0, 0, -0.048, 0.014, 0.0175, 0.014, gold, 0, 0, Math.PI / 4);
  });
}

export function thirdPersonBlade(){
  return temperedSteel().clone().rotateX(Math.PI/2).scale(1.16,0.96,1.0).translate(0,-0.47,0);
}

function glove() {
  return parts('glove', (box, tube, put) => {
    box(0.015, -0.012, 0.03, 0.114, 0.149, 0.096, leather, 0.025, 0.12);
    box(0.061, -0.008, 0.025, 0.04, 0.134, 0.102, dark, 0.018, 0.15);
    for (let i = 0; i < 4; i++) {
      const y = 0.046 - 0.033 * i;
      box(0.004, y, -0.042, 0.119 - i * 0.004, 0.033, 0.061, leather, 0.012, 0, 0, (i - 2) * 0.03);
      box(-0.047, y, -0.012, 0.042, 0.031, 0.07, dark, 0.011);
    }
    box(-0.046, 0.018, 0.042, 0.055, 0.11, 0.049, 0x54362a, 0.017, 0.18, 0, 0.67);
    tube(0.056, -0.083, 0.141, 0.086, 0.211, leather, 0.073, 1.93, -0.35);
    tube(0.071, -0.102, 0.197, 0.088, 0.101, wrap, 0.087, 1.93, -0.35);
    for (let i = 0; i < 3; i++) tube(0.069, -0.094, 0.147 + i * 0.023, 0.09, 0.009, dark, 0.09, 1.93, -0.35);
    put(new THREE.SphereGeometry(0.057, 10, 6), leather, 0.018, -0.046, 0.075);
  });
}

function cuff() {
  return parts('cuff', (box, tube) => {
    for (let i = 0; i < 3; i++) {
      const z = 0.096 + i * 0.034;
      box(0.04 + i * 0.009, -0.025 - i * 0.013, z, 0.138, 0.025, 0.053, steel, 0.007, 0.36, 0, -0.05);
      box(0.04 + i * 0.009, -0.014 - i * 0.013, z + 0.013, 0.14, 0.006, 0.009, brass, 0.002, 0.36);
      for (const s of [-1, 1])
        tube(0.04 + i * 0.009 + s * 0.052, -0.011 - i * 0.013, z, 0.007, 0.007, brass, 0.007, 0);
    }
  });
}

function add(root, geo, material) {
  const mesh = new THREE.Mesh(geo, material);
  root.add(mesh);
  return mesh;
}

export function makePistol(parent) {
  const mesh = add(parent, gunmetal(), metal);
  mesh.visible = false;
  return mesh;
}

const impactPoint=new THREE.Vector3();
export class Arms {
  constructor(world) {
    const scene = (this.scene = new THREE.Scene());
    scene.environment = world.scene.environment;
    scene.environmentIntensity = 0.88;
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.025, 4);
    this.fill = new THREE.HemisphereLight(0xe4efff, 0x865d48, 1.35);
    this.key = new THREE.DirectionalLight(0xffda98, 3);
    this.key.position.set(-2, 4, -1);
    const rim = new THREE.DirectionalLight(0x9bceff, 1.3);
    rim.position.set(2, 1, 3);
    scene.add(this.fill, this.key, rim);
    this.hands = [];
    for (const side of [-1, 1]) {
      const root = new THREE.Group();
      const gloveGroup = new THREE.Group();
      gloveGroup.scale.x = side;
      root.add(gloveGroup);
      add(gloveGroup, glove(), cloth);
      add(gloveGroup, cuff(), metal);
      const grip = add(root, guard(), metal);
      const sword = add(root, temperedSteel(), edge);
      sword.position.set(0, 0, -0.11);
      const gun = makePistol(root);
      const fire = add(
        root,
        parts('flash', (box, tube) => tube(0, 0, 0, 0.048, 0.18, 0xffffff, 0.002)),
        flash,
      );
      fire.position.set(0, 0.13, -0.51);
      this.hands.push({ root, gloveGroup, grip, sword, gun, fire, side });
      scene.add(root);
    }
  }
  update(g, dt) {
    const p = g.player,
      cam = g.cam,
      st = p.pistols;
    const gun = p.combatStyle === 'pistols';
    const steady = g.prefs.comfort;
    this.key.color.copy(g.world.sun.color);
    const brightness = 1 - 0.56 * g.world.moonlight.value;
    this.key.intensity = g.world.sun.intensity * 0.8;
    this.key.position.set(
      g.world.sunDir.dot(cam.right),
      Math.max(0.28, g.world.sunDir.y),
      -g.world.sunDir.dot(cam.forwardFlat),
    );
    this.fill.intensity = 1.25 * brightness;
    this.scene.environmentIntensity = 0.74 * brightness;
    const blade = p.contact?.blade(p.blade) ?? p.blade;
    const stroke = !gun && p.contact?.weight>0 ? p.contact : null;
    if(stroke) {
      cam.camera.updateMatrixWorld();
      impactPoint.copy(stroke.point).project(cam.camera);
    }
    const swing = p.slashT;
    const phase = p.model.runPhase;
    const bob = !steady && p.grounded ? Math.min(p.speed / 10, 1) : 0;
    const t = p.model.animTime;
    const reload = gun ? clamp(st.reloadT / st.reloadTime, 0, 1) : p.model.reloadAnim / 0.38;
    const lift = Math.sin(reload * Math.PI);
    const reach = p.model.spearAnim / 0.32;
    const sway = steady ? 0 : cam.swayYaw;
    const gap = clamp(0.31 * this.camera.aspect, 0.34, 0.48);
    const orbitTarget = !gun && p.run.target && swing < 0 ? 1 : 0;
    this.orbitOpen = damp(this.orbitOpen || 0, orbitTarget, 11, dt);
    const glintTarget = !gun && blade > 0 && (p.canExecute || (p.run.target && p.run.perfect)) ? 0.46 : 0;
    edge.emissiveIntensity = damp(edge.emissiveIntensity, glintTarget, 14, dt);
    const fast = !steady && p.speed > 26 ? clamp((p.speed - 26) / 30, 0, 1) : 0;
    for (const h of this.hands) {
      const { side, root } = h;
      const kick = gun && st.side === side ? Math.min(st.fireCd / 0.16, 1) ** 3 : 0;
      const bank = gun ? 0 : (p.run.target ? p.run.side : p.swingBank) * side;
      const follow = !gun && !steady ? Math.max(Math.sin(p.run.exit * Math.PI / .49),
        p.slingAnim > 0 && !p.hooked && !p.grounded ? .74 * Math.sin(p.slingAnim * Math.PI / .48) : 0) : 0;
      h.bank = damp(h.bank || 0, bank, 9, dt);
      const pull = p.hooks[side > 0 ? 1 : 0].state === 'attached' ? 1 : 0;
      h.pull = damp(h.pull || 0, pull, 13, dt);
      const oscillation = Math.sin(phase + side * 1.57) * bob;
      const cross=p.run.sweep && swing>=0;
      const slash = !gun && swing >= 0 && (cross || p.slashSide === side);
      const cut = slash ? Math.sin(swing * Math.PI) : 0;
      const wind = slash ? Math.sin(swing * Math.PI * 2) : 0;
      const spin = p.spin > 0 ? Math.sin(t * 22 + side * 1.57) : 0;
      const ache = steady ? 0 : p.injuries[side < 0 ? 'left' : 'right'];
      const flutter = fast * Math.sin(t * 42 + side * 2.1) * 0.0045;
      const swingY = steady
        ? 0
        : Math.sin(t * 2.2 + side * 0.7) * 0.004 + oscillation * 0.015 + cam.swayPitch * 0.15 + flutter;
      const toss = side < 0 ? Math.sin(reach * Math.PI) : 0;
      const open = this.orbitOpen;
      const x =
        (gap - 0.05 * Number(gun) - 0.052 * h.pull + 0.05 * lift + 0.095 * open - 0.51 * cut + 0.14 * wind) * side;
      const y =
        (gun ? -0.34 : -0.345) -
        ache * 0.066 -
        open * 0.048 -
        fast * 0.018 +
        (cross ? .069*side*cut : 0) + swingY +
        kick * 0.042 +
        h.pull * 0.025 -
        lift * 0.154 +
        wind * 0.23 +
        spin * 0.099 +
        toss * 0.061;
      const z =
        (gun ? -0.66 : -0.58) + 0.02 * oscillation + kick * 0.068 - h.pull * 0.088 - lift * 0.05 - cut * 0.13 + fast * 0.032;
      root.position.set(x + sway * 0.22 + side*follow*.057, y + h.bank*.024 - follow*.021, z - h.bank*.036);
      root.rotation.set(
        (gun ? 0.13 : 0.36) - fast * 0.08 + kick * 0.28 + wind * 0.54 - h.pull * 0.08 + lift * 0.32 + toss * 0.52,
        ((gun ? 0.2 : 0.09) - open * 0.08 + cut * 0.8 - wind * 0.78 + lift * 0.54 + spin * 0.5) * side + sway * 0.31,
        (-0.14 - open * 0.16 - 0.22 * ache - 0.39 * lift - 0.18 * p.charge + cut * 0.9 + h.bank*.2 + follow*.19) * side,
        'YXZ',
      );
      if (gun) {
        h.gloveGroup.position.set(0, 0, 0);
        h.gloveGroup.rotation.set(0, 0, 0);
      } else {
        h.gloveGroup.position.set(0, -0.022, 0.028);
        h.gloveGroup.rotation.set(-0.78, 0, 0);
      }
      h.gun.visible = gun;
      h.grip.visible = !gun;
      h.sword.visible = !gun && blade > 0;
      h.sword.rotation.z = side * 0.42;
      h.sword.scale.z = (0.58 + blade * 0.0042) * (1 - 0.95 * lift);
      if(stroke && (stroke.paired || side===stroke.side)) {
        // Keep the hand on its own side as the tips meet in the centre.
        const amount=stroke.weight;
        const reachX=clamp(Math.abs(impactPoint.x)*.23+.27,.27,.48);
        root.position.x+=((side*reachX)-root.position.x)*amount;
        root.position.y+=(-.33+side*.035-root.position.y)*amount;
        root.position.z+=(-.52-root.position.z)*amount;
        sightBlade(root,h.sword,impactPoint,1/this.camera.projectionMatrix.elements[5],this.camera.aspect,amount);
      }
      h.fire.visible = gun && st.side === side && st.muzzleFlashT > 0.034;
      h.fire.scale.setScalar(0.8 + kick * 0.65);
    }
  }
}
