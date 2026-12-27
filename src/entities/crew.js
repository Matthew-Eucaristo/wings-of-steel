import * as T from 'three';
import { RigidMesh } from './distance.js';
import { damp } from '../util.js';
import { solveLeg } from './gait.js';

const navy = 0x202a35,
  brass = 0xc69848,
  leather = 0x472d21,
  linen = 0xdacdb0;
const steel = 0x506270,
  black = 0x201c1d;
function pivot(parent, x = 0, y = 0, z = 0) {
  const p = new T.Group();
  p.position.set(x, y, z);
  parent.add(p);
  return p;
}

// The crew uses a single skinned draw per figure, with shoulders and hips
// as the centres of rotation. The tool is really attached to the right hand.
export function engineer(index, gunner = false) {
  const rig = new RigidMesh();
  const skin = [0xbd8256, 0xedbd97, 0x885438, 0xdba17e][index % 4];
  const color = gunner ? 0x35465e : index === 0 ? 0x984035 : 0x7e302c;
  const root = new T.Group(),
    hips = pivot(root, 0, 0.86, 0),
    chest = pivot(hips, 0, 0.07, 0);
  const head = pivot(chest, 0, 0.51, 0.01);
  const legs = [],
    knees = [],
    arms = [],
    forearms = [],
    feet = [];
  rig.rings(
    hips,
    [
      [-0.114, 0.19, 0.14, leather],
      [-0.09, 0.195, 0.145, color],
      [0.04, 0.156, 0.14, color],
      [0.058, 0.18, 0.137, leather],
      [0.11, 0.18, 0.137, leather],
      [0.118, 0.16, 0.13, brass],
    ],
    10,
  );
  rig.rings(
    chest,
    [
      [0.028, 0.142, 0.121, color],
      [0.16, 0.17, 0.129, color],
      [0.35, 0.217, 0.146, color],
      [0.414, 0.2, 0.131, color],
      [0.44, 0.14, 0.122, navy],
      [0.48, 0.122, 0.109, brass],
      [0.49, 0.116, 0.106, navy],
      [0.5, 0.024, 0.02, navy],
    ],
    12,
  );
  rig.rings(
    head,
    [
      [-0.05, 0.074, 0.07, skin],
      [0.012, 0.075, 0.084, skin, 0.018],
      [0.024, 0.049, 0.085, skin, 0.043],
      [0.067, 0.102, 0.114, skin, 0.022],
      [0.143, 0.104, 0.107, skin, 0.017],
      [0.206, 0.102, 0.11, black],
      [0.239, 0.055, 0.054, black],
    ],
    12,
  );
  rig.rings(
    head,
    [
      [0.125, 0.135, 0.155, leather, -0.018],
      [0.14, 0.166, 0.202, brass, 0.022],
      [0.154, 0.169, 0.2, brass, 0.022],
      [0.164, 0.135, 0.142, navy],
      [0.199, 0.135, 0.141, navy],
      [0.21, 0.136, 0.141, brass],
      [0.247, 0.125, 0.133, brass],
      [0.282, 0.088, 0.081, brass],
      [0.303, 0.03, 0.026, brass],
      [0.309, 0.001, 0.001, brass],
    ],
    14,
  );
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    const goggle = pivot(head, side * 0.052, 0.108, 0.116);
    goggle.rotation.x = Math.PI / 2;
    goggle.rotation.z = -side * 0.25;
    rig.rings(
      goggle,
      [
        [-0.022, 0.042, 0.036, leather],
        [0.012, 0.044, 0.038, brass],
        [0.016, 0.041, 0.037, brass],
        [0.018, 0.035, 0.03, navy],
        [0.024, 0.028, 0.023, 0x324751],
        [0.027, 0.001, 0.001, black],
      ],
      10,
    );
    const strap = pivot(chest, side * 0.085, 0.22, 0.128);
    strap.rotation.z = -side * 0.26;
    rig.rings(
      strap,
      [
        [-0.166, 0.022, 0.012, leather],
        [-0.021, 0.023, 0.014, leather],
        [-0.02, 0.026, 0.015, brass],
        [0.019, 0.026, 0.015, brass],
        [0.02, 0.023, 0.014, leather],
        [0.182, 0.025, 0.013, leather],
      ],
      5,
    );
    const shoulder = pivot(chest, side * 0.217, 0.358, 0),
      elbow = pivot(shoulder, 0, -0.268, 0),
      hand = pivot(elbow, 0, -0.237, 0);
    rig.limb(shoulder, 0.27, 0.071, 0.057, color);
    rig.rings(shoulder, [
      [-0.073, 0.084, 0.097, brass],
      [-0.054, 0.094, 0.098, navy],
      [0.02, 0.096, 0.092, navy],
      [0.08, 0.051, 0.052, steel],
      [0.09, 0.003, 0.003, steel],
    ]);
    rig.rings(elbow, [
      [-0.24, 0.063, 0.057, leather],
      [-0.208, 0.062, 0.062, leather],
      [-0.204, 0.066, 0.062, brass],
      [-0.118, 0.068, 0.064, leather],
      [-0.11, 0.069, 0.064, brass],
      [-0.098, 0.07, 0.068, color],
      [0.026, 0.06, 0.06, color],
    ]);
    rig.limb(hand, 0.092, 0.049, 0.045, leather);
    if (i === index % 2 && !gunner) {
      const shaft = pivot(hand, 0, -0.046, 0);
      shaft.rotation.x = 1.23;
      rig.rings(
        shaft,
        [
          [-0.135, 0.025, 0.022, brass],
          [-0.122, 0.024, 0.021, leather],
          [0.31, 0.023, 0.02, leather],
          [0.35, 0.017, 0.014, brass],
        ],
        7,
      );
      const hammer = pivot(shaft, 0, 0.296, 0);
      hammer.rotation.z = Math.PI / 2;
      rig.rings(hammer, [
        [-0.13, 0.05, 0.05, steel],
        [-0.112, 0.061, 0.063, steel],
        [-0.093, 0.059, 0.057, black],
        [0.1, 0.061, 0.06, black],
        [0.126, 0.054, 0.055, steel],
        [0.13, 0.001, 0.001, steel],
      ]);
    }
    arms.push(shoulder);
    forearms.push(elbow);
    const thigh = pivot(hips, side * 0.104, 0, 0),
      knee = pivot(thigh, 0, -0.395, 0),
      ankle = pivot(knee, 0, -0.386, 0);
    legs.push(thigh);
    knees.push(knee);
    feet.push(ankle);
    rig.limb(thigh, 0.389, 0.089, 0.062, linen);
    rig.rings(thigh, [
      [-0.267, 0.082, 0.086, leather],
      [-0.22, 0.088, 0.09, leather],
    ]);
    rig.limb(knee, 0.36, 0.065, 0.049, leather);
    rig.rings(knee, [
      [-0.11, 0.068, 0.073, brass],
      [-0.092, 0.075, 0.079, steel],
      [-0.006, 0.082, 0.085, navy],
      [0.052, 0.062, 0.065, steel],
    ]);
    rig.rings(
      ankle,
      [
        [-0.074, 0.067, 0.134, black, 0.059],
        [-0.051, 0.071, 0.141, leather, 0.057],
        [0.021, 0.061, 0.131, leather, 0.057],
        [0.065, 0.05, 0.066, leather],
      ],
      9,
    );
  }
  const skinMesh = rig.build(root, 1.47, 0.85, !gunner);
  skinMesh.visible = true;
  skinMesh.name = gunner ? 'Artillery crew' : 'Sapper';
  const actor = {
    root,
    hips,
    chest,
    head,
    legs,
    knees,
    arms,
    forearms,
    feet,
    skinMesh,
    work: 0,
    crouch: 0,
    run: 0,
    ride: 0,
    stride: [{}, {}],
    gunner,
    index,
  };
  if (gunner) animateEngineer(actor, 0.15, 0, 0, false, false);
  return actor;
}

// A short stance under a 1.43 m step leaves a flight phase on each stride.
// On the return arc, the boot matches road speed at takeoff and landing.
const pace = 1.43;
export const convoyPhase = (distance) => (distance * Math.PI) / pace;
export function bootPath(out, phase) {
  const contact = 0.35;
  const f = (((phase / Math.PI) % 2) + 2) % 2;
  const u = Math.max(0, f - contact) / (2 - contact);
  const arc = Math.sin(u * Math.PI);
  out.reach = pace * (contact * 0.5 - f + 2 * u * u * (3 - 2 * u));
  out.lift = 0.235 * arc * arc + 0.185 * arc;
  out.pitch = arc * (0.341 + 0.77 * Math.cos(Math.PI * u));
  return out;
}
export function animateEngineer(actor, dt, t, phase, pinned, atGate, recoil = 0, boarding = false) {
  const { index: i, gunner, root, head, chest, hips, arms, forearms, knees, feet, legs } = actor;
  const ride = (actor.ride = damp(actor.ride, Number(boarding && !pinned && !atGate && !gunner), 11, dt));
  const run = (actor.run = damp(actor.run, Number(!gunner && !pinned && !atGate && !boarding), 13, dt));
  const duck = (actor.crouch = damp(actor.crouch, gunner ? 0.24 + recoil : Number(pinned), 12, dt));
  const work = (actor.work = damp(actor.work, Number(atGate && !pinned && !gunner), 7, dt));
  const beat = phase + i * 1.6;
  const swing = Math.sin(beat - 0.55),
    effort = 0.5 + 0.5 * Math.sin(beat * 1.36);
  const inhale = Math.sin(t * 3.2 + i * 2.1);
  const bounce = Math.cos(beat - 0.55);
  hips.position.y =
    0.848 -
    run * (0.069 + 0.048 * bounce * bounce) -
    0.215 * duck -
    0.062 * work -
    ride * (0.103 + 0.031 * inhale);
  chest.rotation.x =
    0.057 + run * 0.3 + duck * 0.58 + work * (0.12 + 0.32 * effort) + inhale * 0.018 + ride * 0.18;
  chest.rotation.y = swing * run * 0.163 + work * 0.26;
  chest.rotation.z = -Math.sign(actor.ox || 0) * ride * 0.091;
  head.rotation.x = -chest.rotation.x * 0.72 + 0.073 * inhale + 0.16 * duck;
  head.rotation.y = Math.sin(t * 1.37 + i) * 0.19;
  for (let j = 0; j < 2; j++) {
    const side = j ? 1 : -1;
    const leg = bootPath(actor.stride[j], beat + j * Math.PI);
    const reach = leg.reach * run + side * (0.13 * duck + 0.158 * work + 0.086 * ride);
    solveLeg(leg, hips.position.y - 0.075 - leg.lift * run, reach, leg.pitch * run, 0.395, 0.386);
    legs[j].rotation.x = leg.thigh;
    knees[j].rotation.x = leg.knee;
    feet[j].rotation.x = leg.ankle;
    const rail = Number(side === -Math.sign(actor.ox)) * ride;
    arms[j].rotation.y = forearms[j].rotation.y = forearms[j].rotation.z = 0;
    arms[j].rotation.x =
      0.04 +
      run * (side * swing * 0.87 + 0.07) -
      duck * 1.49 -
      work * (j === i % 2 ? 2.8 - 1.72 * effort : 1.43) -
      (gunner ? 0.96 : 0) -
      rail * 1.52;
    arms[j].rotation.z = side * (0.13 + 0.23 * duck + 0.24 * work + 0.59 * rail);
    forearms[j].rotation.x = -0.38 - run * 0.66 - duck * 1.32 - work * 0.3 - (gunner ? 0.69 : 0) - rail * 0.38;
  }
  if (!gunner) {
    const station = actor.oz < 0 ? 2.9 : 5.2;
    root.position.set(
      actor.ox * (1 + work * 0.33) + (Math.sign(actor.ox) * 2.31 - actor.ox) * ride,
      0.615 * ride + 1.12 * ride * (1 - ride),
      actor.oz + work * (station - actor.oz) + (Math.sign(actor.oz) * 0.803 - actor.oz) * ride,
    );
    root.rotation.y =
      work * Math.sign(actor.ox) * -0.44 +
      duck * Math.sign(actor.ox) * 0.59 -
      ride * Math.sign(actor.ox) * 0.29;
    if (ride > 0.15) holdRail(actor);
  }
}

const rail = new T.Vector3(),
  pole = new T.Vector3(),
  target = new T.Vector3();
const lower = new T.Vector3(),
  down = new T.Vector3(0, -1, 0);
const joint = new T.Quaternion(),
  forearm = new T.Quaternion();

// Solve in chest space. Fingers wrap a fixed point on the coach even
// while its occupant leans into the wind and the suspension bounces.
function holdRail(actor) {
  const side = Math.sign(actor.ox),
    j = side === 1 ? 0 : 1;
  const upper = actor.arms[j],
    elbow = actor.forearms[j];
  rail.set(side * 1.987, 1.927, Math.sign(actor.oz) * 0.84 + 0.36);
  if (actor.root.parent) actor.root.parent.localToWorld(rail);
  actor.chest.worldToLocal(rail);
  target.subVectors(rail, upper.position);
  const w = T.MathUtils.smoothstep(actor.ride, 0.43, 0.97);
  const a = 0.268,
    b = 0.237 + 0.046;
  const d = T.MathUtils.clamp(target.length(), a - b + 0.001, a + b - 0.001);
  target.normalize();
  const chord = (d * d + a * a - b * b) / (2 * d);
  pole.set(side * 0.32, -1, -0.16);
  pole
    .addScaledVector(target, -target.dot(pole))
    .setLength(Math.sqrt(Math.max(0, a * a - chord * chord)))
    .addScaledVector(target, chord);
  lower.copy(target).multiplyScalar(d).sub(pole).normalize();
  joint.setFromUnitVectors(down, pole.normalize());
  lower.applyQuaternion(forearm.copy(joint).invert());
  forearm.setFromUnitVectors(down, lower);
  upper.quaternion.slerp(joint, w);
  elbow.quaternion.slerp(forearm, w);
}

export function reinforceWagon(wagon, wheels) {
  // Vertex-coloured hardware shares a single draw on the carriage and one
  // per axle end. Wheels keep their own pivots for distance-driven rotation.
  const crate = new RigidMesh();
  const amber = 0xf5be69;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const post = pivot(wagon, s * 1.89, 1.06, -2.37 + i * 0.677);
      crate.rings(post, [
        [0.26, 0.059, 0.059, brass],
        [0.31, 0.066, 0.066, brass],
        [0.34, 0.059, 0.059, steel],
        [1.26, 0.055, 0.055, steel],
        [1.31, 0.07, 0.066, brass],
        [1.48, 0.05, 0.061, brass],
      ]);
    }
    for (const y of [1.37, 2.49]) {
      const rail = pivot(wagon, s * 1.83, y, 0);
      rail.rotation.x = Math.PI / 2;
      crate.rings(rail, [
        [-2.74, 0.092, 0.094, brass],
        [-2.64, 0.094, 0.096, brass],
        [-2.63, 0.09, 0.091, steel],
        [2.63, 0.091, 0.09, steel],
        [2.64, 0.094, 0.096, brass],
        [2.74, 0.092, 0.094, brass],
      ]);
    }
    for (const z of [-2.34, 2.34]) {
      const lantern = pivot(wagon, s * 1.75, 2.59, z);
      crate.rings(lantern, [
        [-0.061, 0.14, 0.14, navy],
        [0.12, 0.163, 0.163, brass],
        [0.14, 0.128, 0.128, amber],
        [0.49, 0.128, 0.128, amber],
        [0.52, 0.18, 0.18, brass],
        [0.65, 0.08, 0.08, navy],
        [0.66, 0.008, 0.008, navy],
      ]);
    }
  }
  const engine = pivot(wagon, 0, 1, -2.3);
  crate.rings(
    engine,
    [
      [-0.33, 0.72, 0.64, steel],
      [0.64, 0.69, 0.6, steel],
      [1.26, 0.65, 0.58, navy],
      [1.3, 0.66, 0.59, brass],
      [1.42, 0.57, 0.58, leather],
      [1.55, 0.32, 0.31, steel],
      [1.69, 0.21, 0.19, steel],
      [2.46, 0.215, 0.2, steel],
      [2.47, 0.27, 0.255, brass],
      [2.6, 0.27, 0.26, brass],
      [2.605, 0.18, 0.165, black],
      [2.49, 0.179, 0.164, black],
    ],
    16,
  );
  const body = crate.build(wagon, 5.4, 1.5, true);
  body.name = 'Steam wagon';
  body.visible = true;
  for (const wheel of wheels) {
    const side = Math.sign(wheel.position.x);
    const hub = pivot(wheel, side * 0.13, 0, 0);
    hub.rotation.z = (-side * Math.PI) / 2;
    const rim = new RigidMesh();
    rim.rings(
      hub,
      [
        [-0.064, 0.687, 0.687, steel],
        [0.052, 0.687, 0.687, steel],
        [0.055, 0.629, 0.629, brass],
        [0.036, 0.591, 0.591, brass],
        [0.016, 0.511, 0.511, navy],
        [0.028, 0.199, 0.199, navy],
        [0.12, 0.16, 0.16, brass],
        [0.164, 0.111, 0.111, steel],
        [0.168, 0.01, 0.01, steel],
      ],
      18,
    );
    for (let j = 0; j < 8; j++) {
      const angle = (j * Math.PI) / 4;
      const spoke = pivot(hub, Math.sin(angle) * 0.38, 0.043, Math.cos(angle) * 0.38);
      spoke.rotation.set(Math.PI / 2, angle, 0, 'YXZ');
      rim.rings(
        spoke,
        [
          [-0.21, 0.033, 0.033, brass],
          [0.21, 0.034, 0.034, brass],
        ],
        6,
      );
    }
    const r = rim.build(wheel, 0.96, 0, true);
    r.name = 'Wheel';
    r.visible = true;
  }
}
