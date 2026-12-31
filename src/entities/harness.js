import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const block = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 1, r);
const sleeve = (r, h, top = r) => new T.CylinderGeometry(top, r, h, 14);
const rim = (r, d = 0.004) => new T.TorusGeometry(r, d, 6, 18);

// The reserve shafts are separate from the belt. Their parent is kept intact
// when the receiver is baked into the uniform, so ammunition controls visibility.
export function launchRig(m, mk, M, pelvis, group) {
  const silver = m.metalMat,
    blued = m.sheathMat,
    brass = m.trimMat,
    iron = M.darkMetal;
  mk(sleeve(0.078, 0.303), blued, pelvis, 0, 0.037, -0.206).rotation.z = Math.PI / 2;
  for (const r of [0.054, 0.036, 0.026]) {
    const v = mk(sleeve(r, 0.045), r === 0.036 ? brass : iron, pelvis, 0, 0.046, -0.328 + r);
    v.rotation.x = -Math.PI / 2;
  }
  mk(rim(0.055), silver, pelvis, 0, 0.045, -0.306);
  for (const s of [-1, 1]) {
    mk(sleeve(0.083, 0.017), brass, pelvis, s * 0.094, 0.037, -0.206).rotation.z = Math.PI / 2;
    const box = mk(block(0.107, 0.156, 0.27, 0.018), blued, pelvis, s * 0.228, 0.015, 0.024);
    box.rotation.x = 0.14;
    mk(block(0.112, 0.07, 0.104, 0.008), silver, box, 0, 0.007, 0.093);
    mk(new T.BoxGeometry(0.118, 0.018, 0.248), iron, box, 0, -0.06, 0);
    const chute = mk(sleeve(0.036, 0.102, 0.025), silver, box, 0, 0.015, 0.171);
    chute.rotation.x = Math.PI / 2;
    mk(sleeve(0.024, 0.028), iron, chute, 0, 0.049);
    mk(rim(0.025), brass, box, 0, 0.015, 0.211);
    mk(sleeve(0.011, 0.027), brass, chute, 0, 0.052);
    // Horizontal cylinders, protective hoops and a bronze pressure valve.
    const tank = mk(sleeve(0.055, 0.464), blued, pelvis, s * 0.214, 0.085, -0.2);
    tank.rotation.x = Math.PI / 2 - 0.25;
    for (const end of [-1, 1]) {
      mk(new T.SphereGeometry(0.055, 12, 7), silver, tank, 0, end * 0.232, 0).scale.y = 0.59;
      mk(sleeve(0.061, 0.019), brass, tank, 0, end * 0.207);
      mk(sleeve(0.058, 0.031), iron, tank, 0, end * 0.149);
      mk(sleeve(0.031, 0.028), brass, tank, 0, end * 0.26);
      mk(sleeve(0.022, 0.017), iron, tank, 0, end * 0.277);
      mk(sleeve(0.012, 0.013), silver, tank, 0, end * 0.285);
    }
    for (let j = 0; j < 5; j++) {
      const pos = j * 0.043;
      mk(
        new T.BoxGeometry(0.007, 0.024, 0.024),
        j % 2 ? brass : silver,
        tank,
        s * 0.055,
        0.088 - pos,
      ).rotation.x = 0.4;
    }
    const holster = mk(block(0.067, 0.154, 0.607, 0.012), blued, pelvis, s * 0.26, -0.211, -0.039);
    holster.rotation.x = -0.34;
    for (let k = -1; k < 2; k++) {
      mk(new T.BoxGeometry(0.048, 0.036, 0.042), iron, holster, 0, k * 0.044, 0.297);
      mk(new T.BoxGeometry(0.036, 0.021, 0.079), silver, holster, 0, k * 0.044, 0.325);
      mk(new T.BoxGeometry(0.008, 0.019, 0.45), iron, holster, s * 0.032, k * 0.044, 0.01);
    }
    for (const end of [-1, 1]) {
      mk(new T.BoxGeometry(0.081, 0.16, 0.041), M.strap, holster, 0, 0, end * 0.214);
      mk(new T.BoxGeometry(0.083, 0.158, 0.009), brass, holster, 0, 0, end * 0.196);
      mk(new T.BoxGeometry(0.079, 0.103, 0.036), iron, holster, 0, 0.019, end * 0.128);
    }
    const rack = group(holster, s * 0.061, 0.029, 0.012);
    rack.rotation.x = Math.PI * 0.5;
    // Contrasting ferrules and a narrow ember band leave the shaft readable.
    mk(sleeve(0.024, 0.693), iron, rack);
    mk(sleeve(0.031, 0.119), silver, rack, 0, 0.288);
    mk(sleeve(0.038, 0.042), brass, rack, 0, 0.332);
    mk(sleeve(0.033, 0.024), M.spear, rack, 0, 0.312);
    mk(sleeve(0.034, 0.141, 0.002), blued, rack, 0, 0.423);
    mk(sleeve(0.028, 0.036, 0.017), brass, rack, 0, 0.395);
    mk(sleeve(0.026, 0.041), M.spear, rack, 0, -0.316);
    mk(sleeve(0.03, 0.019), silver, rack, 0, -0.344);
    m.spearMeshes.push(rack);
  }
}

export function guard(m, mk, M, parent, s) {
  // Keep every piece indexed so mergeStaticMeshes combines cleanly with
  // the rest of the character rig (ZERO mergeGeometries attribute mismatch).
  mk(sleeve(0.017, 0.155, 0.016), M.strap, parent, 0, -0.002, 0);
  for (let i = 0; i < 4; i++) mk(sleeve(0.019, 0.006, 0.019), m.trimMat, parent, 0, -0.055 + i * 0.036, 0);
  // Faceted pommel finial.
  mk(sleeve(0.022, 0.018, 0.018), m.trimMat, parent, 0, -0.086, 0);
  mk(sleeve(0.013, 0.012, 0.005), M.darkMetal, parent, 0, -0.098, 0);
  // Subtle underside ODM finger-lever bow.
  mk(new T.BoxGeometry(0.009, 0.082, 0.008), M.darkMetal, parent, 0, 0.012, 0.028);
  // Sculpted swept winged crossguard matching the 1st-person sword.
  mk(new T.BoxGeometry(0.072, 0.022, 0.028), m.metalMat, parent, 0, 0.074, 0);
  mk(new T.BoxGeometry(0.044, 0.027, 0.032), m.trimMat, parent, 0, 0.076, 0);
  for (const side of [-1, 1]) {
    const q = mk(new T.BoxGeometry(0.055, 0.014, 0.018), m.trimMat, parent, side * 0.06, 0.082, 0);
    q.rotation.z = side * 0.24;
    const tip = mk(new T.BoxGeometry(0.032, 0.009, 0.013), m.metalMat, parent, side * 0.095, 0.093, 0);
    tip.rotation.z = side * 0.42;
  }
  // Tapered brass ricasso collar cradling the blade base.
  mk(new T.BoxGeometry(0.052, 0.026, 0.022), m.trimMat, parent, 0, 0.094, 0);
  const crest = mk(new T.BoxGeometry(0.018, 0.018, 0.036), m.trimMat, parent, 0, 0.076, 0);
  crest.rotation.z = Math.PI / 4;
}
