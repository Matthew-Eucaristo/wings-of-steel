import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Finger segments are joints of the existing skinned uniform. The playable
// pilot and distant squad keep their fixed grips. A close-up character
// can curl a fingertip onto a page or point without changing the draw count.
export function glove(model, mk, mats, hand, side) {
  const leather = mats.strap,
    pewter = model.sheathMat,
    gold = model.trimMat;
  const box = (joint, mat, x, y, z, w, h, d, r) =>
    mk(new RoundedBoxGeometry(w, h, d, 1, r), mat, joint, x, y, z);
  function pivot(parent, x, y, z) {
    const joint = new T.Group();
    parent.add(joint);
    joint.position.set(x, y, z);
    return joint;
  }
  box(hand, leather, 0, -0.033, 0, 0.05, 0.089, 0.087, 0.02);
  box(hand, pewter, side * 0.022, -0.031, 0, 0.016, 0.065, 0.074, 0.006);
  for (const s of [-1, 1]) {
    box(hand, gold, side * 0.03, -0.032, 0.025 * s, 0.0024, 0.05, 0.0025, 0.001);
    box(hand, leather, 0, -0.009 * s, 0.002, 0.063, 0.012, 0.088, 0.006);
  }
  const fingers = [];
  for (let n = 0; n < 4; n++) {
    const reach = [0.96, 1, 0.917, 0.764][n];
    const z = 0.031 - n * 0.021;
    const knuckle = pivot(hand, side * 0.009, -0.062 + (n === 3 ? 0.008 : 0), z);
    const length = 0.034 * reach;
    const bend = pivot(knuckle, 0, -length, 0);
    const tip = pivot(bend, 0, -0.024 * reach, 0);
    box(knuckle, leather, 0, -0.5 * length, 0, 0.022, length + 0.015, 0.02, 0.009);
    box(knuckle, pewter, 0.0104 * side, -0.33 * length, 0, 0.008, length * 0.77, 0.016, 0.004);
    box(knuckle, gold, side * 0.014, -0.36 * length, 0, 0.003, 0.004, 0.012, 0.0012);
    box(bend, leather, 0, -0.011 * reach, 0, 0.019, 0.024 * reach + 0.013, 0.019, 0.008);
    box(bend, model.bootsMat, side * 0.008, -0.009 * reach, 0, 0.005, 0.013, 0.016, 0.0024);
    box(tip, leather, 0, -0.006 * reach, 0, 0.018, 0.021 * reach + 0.012, 0.0175, 0.008);
    fingers.push({ knuckle, bend, tip });
  }
  const thumb = pivot(hand, -side * 0.012, -0.011, 0.033);
  box(thumb, leather, 0, -0.018, 0, 0.028, 0.061, 0.028, 0.013);
  const fore = pivot(thumb, 0, -0.041, 0);
  box(fore, leather, 0, -0.014, 0, 0.027, 0.05, 0.024, 0.011);
  box(fore, pewter, 0, -0.011, 0.01, 0.019, 0.021, 0.008, 0.004);
  const pose = (point = 0, page = 0, time = 0) => {
    for (let j = 0; j < 4; j++) {
      const f = fingers[j],
        flex = 0.24 + 0.043 * j + 0.018 * Math.sin(time * 3.4 + 0.65 * j);
      const fold = T.MathUtils.lerp(flex, j === 0 ? 0 : 1, point);
      f.knuckle.rotation.set((j - 1.5) * (0.069 - 0.052 * point), 0, -side * (fold * 1.04 + 0.83 * page));
      f.bend.rotation.z = -side * (fold * 1.55 + 0.06 + page * 0.5);
      f.tip.rotation.z = -side * (fold * 0.96 + page * 0.24);
    }
    thumb.rotation.set(
      -0.59 + 0.48 * point - 0.66 * page,
      0.14 * side,
      -side * (0.89 + 0.37 * point + 0.18 * page),
      'ZXY',
    );
    fore.rotation.set(0.65 + 0.39 * point + 0.63 * page, -side * 0.16, side * (0.46 + 0.29 * point));
  };
  pose();
  (model.gloves ??= []).push(pose);
}
