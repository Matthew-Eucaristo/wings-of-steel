// The hand is part of the same rigid batch as its elbow. No per-finger
// materials or draw calls. A cut arm can still leave the rig as a unit.
import * as THREE from 'three';
import { clamp, damp } from '../util.js';

function joint(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function segment(parent, skin, len, r) {
  const shape = new THREE.CapsuleGeometry(r, len - r * 0.77, 2, 7);
  const finger = new THREE.Mesh(shape, skin);
  finger.position.y = -len * 0.48;
  finger.scale.z = 1.12;
  parent.add(finger);
}

export function buildHand(wrist, side, skin) {
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), skin);
  palm.scale.set(0.354, 0.441, 0.181);
  palm.position.set(0, -0.375, 0.042);
  wrist.add(palm);
  // Start at the index finger on the thumb side. The small finger curls first.
  const hand = { side, fingers: [], close: 0.22, splay: 0 };
  for (let i = 0; i < 4; i++) {
    const length = [0.564, 0.625, 0.575, 0.472][i];
    const r = [0.079, 0.081, 0.073, 0.065][i];
    const j = (i - 1.5) * side;
    const base = joint(wrist, j * 0.143, -0.66 + Math.abs(j) * 0.039, 0.067);
    const hinge = joint(base, 0, -length * 0.54, 0.008);
    segment(base, skin, length * 0.57, r);
    segment(hinge, skin, length * 0.49, r * 0.88);
    hand.fingers.push({ base, hinge, j });
  }
  const base = joint(wrist, -side * 0.211, -0.237, 0.098);
  const hinge = joint(base, 0, -0.264, 0.01);
  segment(base, skin, 0.31, 0.12);
  segment(hinge, skin, 0.275, 0.091);
  hand.thumb = { base, hinge };
  return hand;
}

export function poseHand(t, i, dt, breath) {
  const hand = t.hands[i];
  const attacking = i === t.grabSide;
  let grip = 0.246 + 0.065 * breath;
  let splay = 0.12;
  if (attacking && t.state === 'grab') grip = 0.79;
  else if (attacking && t.state === 'reach') {
    splay = clamp(t.stateT * 5, 0, 1);
    grip = clamp((t.stateT - 0.81) * 4, 0, 0.91);
  } else if (t.state === 'slam' || (t.guardT > 0 && i === 1)) {
    grip = 0.99;
  } else if (t.state === 'throw' && i === 1) {
    grip = t.heldRock?.visible ? 0.41 : 0;
    splay = t.heldRock?.visible ? 0.79 : 1;
  } else if (t.state === 'leap' || (attacking && t.state === 'swipe')) {
    grip = t.state === 'swipe' ? clamp((t.stateT - 0.47) * 2, 0.04, 0.9) : 0.078;
    splay = 0.88;
  } else if (t.blind > 0 && !i) {
    grip = 0.05;
    splay = 0.81;
  }
  hand.close = damp(hand.close, grip, 13, dt);
  hand.splay = damp(hand.splay, splay, 11, dt);
  const curl = hand.close;
  for (let k = 0; k < 4; k++) {
    const { base, hinge, j } = hand.fingers[k];
    base.rotation.z = j * (0.066 + 0.21 * hand.splay - 0.058 * curl);
    base.rotation.x = 0.13 * hand.splay - (1.39 + 0.039 * k) * curl;
    hinge.rotation.x = -0.117 - (1.47 + 0.08 * k) * curl;
  }
  hand.thumb.base.rotation.set(
    -0.54 - 0.53 * curl,
    -hand.side * 0.46,
    -hand.side * (0.89 - 0.93 * curl + 0.29 * hand.splay),
  );
  hand.thumb.hinge.rotation.z = hand.side * (0.48 + 0.74 * curl);
}
