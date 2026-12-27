// The crossing is staged on the walkable deck. Time drives both the actors
// and camera, so frame rate and skipped shots do not alter their marks.
import * as THREE from 'three';
import { RigidMesh } from './distance.js';
import { Masonry } from '../district.js';
import { mulberry32 } from '../util.js';

const floor = 42.32;

function footbridge() {
  const wood = new Masonry(),
    rng = mulberry32(94311);
  const planks = [0x916144, 0x845237, 0x70462f, 0x6c422e, 0x7e5233];
  // Lashings over the water channel. Keep the walkway off the stone rail.
  for (let i = -124; i < 124; i++) {
    const x = i * 0.46;
    wood.box(x, floor - 0.095, 578, 0.448, 0.19, 6.61, planks[Math.floor(rng() * planks.length)]);
    for (const side of [-1, 1]) {
      if (i % 2 === 0) wood.box(x, floor + 0.007, 578 + side * 2.82, 0.066, 0.015, 0.077, 0x47342c);
      if (i % 12 === 0) {
        wood.box(x, floor + 0.43, 578 + side * 3.06, 0.167, 0.89, 0.17, 0x513422);
        wood.box(x, floor + 0.86, 578 + side * 3.06, 0.185, 0.098, 0.19, 0x9f6e44);
      }
    }
  }
  for (const side of [-1, 1]) {
    wood.box(-0.3, floor + 0.72, 578 + side * 3.06, 112, 0.117, 0.138, 0x543322);
    wood.box(-0.3, floor + 0.36, 578 + side * 3.06, 112, 0.06, 0.091, 0x6a4933);
    wood.box(-0.3, floor + 0.029, 578 + side * 2.68, 112, 0.076, 0.11, 0x3b251c);
  }
  const bridge = new THREE.Mesh(
    wood.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  );
  bridge.castShadow = bridge.receiveShadow = true;
  return bridge;
}

function face(rig, head, hair, skin, index) {
  const nose = pivot(head, 0, 0.085, 0.128);
  rig.rings(
    nose,
    [
      [-0.008, 0.012, 0.014, skin],
      [-0.002, 0.015, 0.022, skin],
      [0.028, 0.008, 0.013, skin],
      [0.05, 0.006, 0.006, skin],
    ],
    10,
  );
  const lips = pivot(head, 0, 0.044, 0.126);
  rig.rings(
    lips,
    [
      [-0.004, 0.015, 0.003, 0x824533],
      [0, 0.028, 0.006, 0x4c221c],
      [0.003, 0.023, 0.005, 0x5e291d],
    ],
    12,
  );
  const eyes = [];
  for (const s of [-1, 1]) {
    const ear = pivot(head, s * 0.102, 0.102, 0.015);
    rig.rings(
      ear,
      [
        [-0.025, 0.01, 0.007, skin],
        [0.001, 0.019, 0.018, skin],
        [0.031, 0.011, 0.013, skin],
      ],
      9,
    );
    const eye = pivot(head, s * 0.045, 0.116, 0.121);
    eye.rotation.y = s * 0.4;
    eyes.push(eye);
    rig.rings(
      eye,
      [
        [-0.011, 0.017, 0.005, 0xf0c2a1],
        [-0.007, 0.023, 0.008, linen],
        [0.004, 0.025, 0.008, 0xffefda],
        [0.01, 0.018, 0.005, hair],
      ],
      11,
    );
    const iris = pivot(eye, -s * 0.002, 0, 0.0065);
    rig.rings(
      iris,
      [
        [-0.008, 0.008, 0.004, 0x393129],
        [0.002, 0.011, 0.005, 0x211e20],
        [0.01, 0.009, 0.003, hair],
      ],
      10,
    );
    const glint = pivot(iris, 0.004, 0.004, 0.004);
    rig.rings(
      glint,
      [
        [-0.002, 0.002, 0.001, 0xffecbb],
        [0.002, 0.003, 0.002, 0xfffde2],
      ],
      6,
    );
    const brow = pivot(head, s * 0.047, 0.145, 0.112);
    brow.rotation.y = s * 0.43;
    brow.rotation.z = -s * 0.093;
    rig.rings(
      brow,
      [
        [-0.005, 0.019, 0.004, hair],
        [0.002, 0.032, 0.006, hair],
        [0.005, 0.02, 0.005, hair],
      ],
      9,
    );
    if (index % 2 || !index) {
      const lock = pivot(head, s * 0.088, 0.128, 0.082);
      lock.rotation.z = -s * 0.25;
      rig.rings(
        lock,
        [
          [-0.119, 0.001, 0.002, hair],
          [-0.033, 0.018, 0.017, hair],
          [0.04, 0.023, 0.022, hair],
          [0.072, 0.014, 0.019, hair],
        ],
        9,
      );
    }
  }
  if (!index) {
    for (let i = -3; i <= 3; i++) {
      const strand = pivot(head, i * 0.025, 0.197, 0.126 - Math.abs(i) * 0.008);
      strand.rotation.z = -0.54 + i * 0.14;
      rig.rings(
        strand,
        [
          [-0.045 - 0.008 * Math.cos(i), 0.001, 0.003, hair],
          [0.004, 0.028, 0.018, hair],
          [0.031, 0.022, 0.019, hair, -0.014],
          [0.07, 0.014, 0.013, hair, -0.073],
        ],
        9,
      );
    }
  }
  return eyes;
}

function redCoat(rig, chest) {
  const folded = pivot(chest, 0, 0.195, 0.304);
  folded.rotation.x = -0.06;
  // A single folded garment and collar rest across both arms.
  rig.rings(
    folded,
    [
      [-0.083, 0.22, 0.114, 0x732124],
      [-0.058, 0.278, 0.132, 0x9d2422],
      [-0.014, 0.288, 0.146, 0xc02e23],
      [0.066, 0.279, 0.143, 0xbf2a20],
      [0.087, 0.259, 0.108, 0x8f231b],
      [0.11, 0.197, 0.09, 0xad2a22],
      [0.114, 0.062, 0.039, 0xb4322c],
      [0.115, 0.001, 0.001, 0xab2d23],
    ],
    16,
  );
  for (const s of [-1, 1]) {
    const drape = pivot(folded, s * 0.107, -0.046, 0.128);
    drape.rotation.z = s * 0.19;
    rig.rings(
      drape,
      [
        [-0.292, 0.084, 0.039, 0x93251b],
        [-0.28, 0.115, 0.057, trim],
        [-0.27, 0.118, 0.061, 0x93251b],
        [-0.227, 0.119, 0.061, 0xb7291f],
        [-0.118, 0.126, 0.066, 0xc22c21],
        [0.031, 0.127, 0.073, 0xa9281e],
        [0.098, 0.111, 0.038, 0xca3f29],
        [0.121, 0.084, 0.026, 0xb72a20],
      ],
      10,
    );
    const collar = pivot(folded, s * 0.046, 0.075, 0.13);
    collar.rotation.z = -s * 0.52;
    rig.rings(
      collar,
      [
        [-0.075, 0.024, 0.014, trim],
        [-0.011, 0.046, 0.025, linen],
        [0.047, 0.042, 0.024, linen],
        [0.069, 0.03, 0.012, linen],
      ],
      9,
    );
    const sleeve = pivot(folded, s * 0.231, -0.039, -0.003);
    sleeve.rotation.z = s * 0.41;
    rig.rings(
      sleeve,
      [
        [-0.21, 0.073, 0.083, 0x822319],
        [-0.184, 0.072, 0.085, trim],
        [-0.169, 0.071, 0.082, 0x9d251d],
        [0.012, 0.073, 0.096, 0xb72b20],
        [0.089, 0.033, 0.073, 0xb72b20],
      ],
      11,
    );
  }
  return folded;
}

const linen = 0xc8b694,
  boot = 0x412c27,
  trim = 0xc59655,
  ember = 0xffdf80;
function pivot(parent, x, y, z) {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

export function traveler(index, rng, glow, outfit) {
  const sister = index === 0;
  const lamp = index % 5 === 1;
  const skin = [0xca966a, 0x8b5132, 0xbb835d, 0xe3b485][index % 4];
  const color = sister
    ? 0x225660
    : [0x644132, 0x82402c, 0x345046, 0x39405b, 0x796447, 0x88533d][Math.floor(rng() * 6)];
  const hair = [0x37211a, 0x30211f, 0x482421, 0x2c1a15, 0x6b4d2e, 0xb29e7d][index % 6];
  const root = new THREE.Group();
  const hips = pivot(root, 0, 0.887, 0),
    chest = pivot(hips, 0, 0.05, 0);
  const head = pivot(chest, 0, 0.5, 0.01);
  const rig = new RigidMesh();
  const legs = [],
    arms = [],
    hands = [],
    knees = [],
    elbows = [],
    feet = [];
  rig.rings(
    hips,
    [
      [-0.24, 0.23, 0.178, boot],
      [-0.228, 0.235, 0.179, trim],
      [-0.212, 0.23, 0.177, color],
      [0.07, 0.172, 0.13, color],
      [0.094, 0.175, 0.13, boot],
      [0.12, 0.16, 0.124, boot],
    ],
    12,
  );
  rig.rings(
    chest,
    [
      [0.05, 0.15, 0.13, color],
      [0.31, 0.195, 0.137, color],
      [0.395, 0.196, 0.116, color],
      [0.43, 0.132, 0.108, color],
      [0.445, 0.135, 0.109, trim],
      [0.49, 0.14, 0.115, linen],
      [0.536, 0.103, 0.09, linen],
    ],
    12,
  );
  rig.rings(
    head,
    [
      [-0.047, 0.06, 0.065, skin],
      [0.006, 0.074, 0.088, skin, 0.027],
      [0.048, 0.096, 0.11, skin, 0.018],
      [0.135, 0.109, 0.114, skin, 0.01],
      [0.207, 0.103, 0.114, skin],
      [0.253, 0.073, 0.083, hair],
      [0.267, 0.035, 0.032, hair],
    ],
    14,
  );
  rig.rings(
    head,
    [
      [-0.059, 0.103, 0.08, hair, -0.062],
      [0.078, 0.118, 0.101, hair, -0.052],
      [0.179, 0.12, 0.135, hair, -0.005],
      [0.216, 0.11, 0.132, hair, -0.003],
      [0.256, 0.085, 0.113, hair],
      [0.274, 0.033, 0.051, hair],
      [0.278, 0.001, 0.001, hair],
    ],
    15,
  );
  if (sister || index % 2) {
    rig.rings(head, [
      [0.08, 0.036, 0.027, hair, -0.124],
      [0.127, 0.079, 0.084, hair, -0.165],
      [0.185, 0.076, 0.081, hair, -0.158],
      [0.24, 0.038, 0.034, hair, -0.147],
    ]);
  } else {
    rig.rings(
      head,
      [
        [0.163, 0.128, 0.149, color],
        [0.19, 0.153, 0.175, linen],
        [0.202, 0.14, 0.162, color],
        [0.265, 0.113, 0.134, color],
        [0.305, 0.073, 0.089, color],
        [0.311, 0.019, 0.02, color],
      ],
      12,
    );
  }
  const eyes = face(rig, head, hair, skin, index);
  const coat = sister ? redCoat(rig, chest) : null;
  if (!sister) {
    const pack = pivot(chest, 0, 0.235, -0.183);
    rig.rings(
      pack,
      [
        [-0.183, 0.107, 0.053, boot],
        [-0.14, 0.179, 0.088, boot],
        [0.024, 0.18, 0.101, boot],
        [0.028, 0.182, 0.104, trim],
        [0.045, 0.188, 0.111, boot],
        [0.143, 0.17, 0.084, boot],
        [0.185, 0.096, 0.054, linen],
      ],
      8,
    );
  }
  for (let k = 0; k < 2; k++) {
    const s = k ? 1 : -1;
    const hip = pivot(hips, s * 0.095, 0, 0),
      knee = pivot(hip, 0, -0.4, 0),
      foot = pivot(knee, 0, -0.393, 0);
    rig.limb(hip, 0.4, 0.097, 0.061, linen);
    rig.rings(knee, [
      [-0.406, 0.058, 0.051, boot],
      [-0.206, 0.069, 0.06, boot],
      [-0.181, 0.075, 0.065, boot],
      [-0.16, 0.077, 0.077, linen],
      [0.044, 0.067, 0.063, linen],
    ]);
    rig.rings(
      foot,
      [
        [-0.082, 0.068, 0.136, boot, 0.05],
        [-0.055, 0.073, 0.136, boot, 0.05],
        [0.023, 0.064, 0.125, boot, 0.05],
        [0.068, 0.057, 0.062, boot],
      ],
      10,
    );
    const arm = pivot(chest, s * 0.195, 0.358, 0),
      elbow = pivot(arm, 0, -0.251, 0),
      hand = pivot(elbow, 0, -0.247, 0);
    rig.limb(arm, 0.247, 0.074, 0.051, color);
    rig.rings(elbow, [
      [-0.23, 0.052, 0.049, trim],
      [-0.205, 0.062, 0.055, trim],
      [-0.193, 0.065, 0.055, color],
      [0.034, 0.056, 0.054, color],
    ]);
    rig.limb(hand, 0.088, 0.049, 0.041, skin);
    if (lamp && k) {
      const handle = pivot(hand, 0, -0.201, 0.064);
      handle.rotation.x = 1.25;
      rig.rings(
        handle,
        [
          [-0.196, 0.09, 0.09, boot],
          [-0.17, 0.108, 0.108, trim],
          [-0.156, 0.083, 0.083, ember],
          [0.027, 0.096, 0.096, ember],
          [0.037, 0.099, 0.099, trim],
          [0.094, 0.04, 0.04, boot],
          [0.167, 0.011, 0.011, boot],
        ],
        6,
      );
      const s = new THREE.Sprite(glow);
      s.position.y = -0.064;
      s.scale.setScalar(0.84);
      handle.add(s);
    }
    legs.push(hip);
    knees.push(knee);
    hands.push(hand);
    arms.push(arm);
    elbows.push(elbow);
    feet.push(foot);
  }
  outfit?.({rig, pivot, head, hips, chest, arms, elbows, legs, knees, hands, index, color});
  const mesh = rig.build(root, 1.42, 0.88, true);
  mesh.visible = true;
  mesh.name = sister ? 'The red coat' : 'Traveler';
  const size = sister ? 1.02 : 0.91 + rng() * 0.155;
  root.scale.setScalar(size);
  root.rotation.y = Math.PI / 2;
  const row = Math.floor(index / 3);
  return {
    root,
    eyes,
    coat,
    hips,
    chest,
    head,
    legs,
    arms,
    knees,
    elbows,
    hands,
    feet,
    sister,
    lamp,
    x: (sister ? 0 : -1.25 - rng() * 1.05) - row * 2.16,
    z: sister ? 0 : (((index + 1) % 3) - 1) * 1.62 + 0.52 * (rng() - 0.5),
    phase: rng() * Math.PI * 2,
  };
}

export class Crossing {
  constructor(scene) {
    const rng = mulberry32(5843);
    this.group = new THREE.Group();
    this.group.add(footbridge());
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const c = canvas.getContext('2d'),
      grad = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    grad.addColorStop(0, '#fffbd1');
    grad.addColorStop(0.25, '#ffba4daa');
    grad.addColorStop(1, '#ff5a1600');
    c.fillStyle = grad;
    c.fillRect(0, 0, 96, 96);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.actors = Array.from({ length: 30 }, (_, i) => traveler(i, rng, glow));
    this.group.add(...this.actors.map((a) => a.root));
    scene.add(this.group);
    this.update(0);
  }
  update(t) {
    for (const actor of this.actors) {
      const { root, hips, chest, head, legs, arms, knees, elbows, feet, sister, lamp } = actor;
      const beat = t * 6.7 + actor.phase,
        swing = Math.sin(beat);
      root.position.set(actor.x + 1.68 * t, floor, 578 + actor.z + 0.037 * Math.sin(beat * 0.56));
      hips.position.y = 0.866 - 0.065 * Math.pow(Math.sin(beat), 2);
      const blink = 1 - 0.95 * Math.pow(Math.max(0, Math.cos(1.58 * t + actor.phase)), 175);
      for (const eye of actor.eyes) eye.scale.y = blink;
      if (actor.coat) actor.coat.rotation.z = 0.043 * swing;
      chest.rotation.x = 0.14 + 0.035 * Math.cos(2 * beat);
      chest.rotation.y = -0.13 * swing;
      head.rotation.x =
        -0.09 + 0.022 * Math.cos(2 * beat) - (sister ? 0.14 * Math.max(0, Math.sin((t - 2) * 0.89)) : 0);
      head.rotation.y = sister ? 0.34 * Math.sin(0.85 * t) : 0.17 * Math.sin(0.68 * t + actor.phase);
      for (let j = 0; j < 2; j++) {
        const stride = (j ? 1 : -1) * swing;
        const curl = Math.max(0, Math.cos(beat + j * Math.PI));
        legs[j].rotation.x = -0.124 - stride * 0.445;
        knees[j].rotation.x = 0.17 + 0.62 * curl;
        feet[j].rotation.x = -0.053 - 0.32 * curl;
        arms[j].rotation.x = sister ? -0.61 + 0.04 * stride : lamp && j ? -0.45 : 0.02 + 0.43 * stride;
        arms[j].rotation.z = (j ? 1 : -1) * (sister ? 0.074 : 0.159);
        elbows[j].rotation.x = sister ? -1.16 : lamp && j ? -0.94 : -0.49;
        elbows[j].rotation.z = sister ? (j ? -0.43 : 0.43) : 0;
      }
    }
  }
}
