import { FallContacts } from './fall.ts';
import * as THREE from 'three';
import { clamp, damp, rand } from '../util.js';
import type { LimbStatus, RagdollState } from '../types/game.ts';

export function createLimbStatus(): LimbStatus {
  return {
    leftLeg: 100,
    rightLeg: 100,
    leftArm: 100,
    rightArm: 100,
    eyes: 100,
    torso: 100,
  };
}

export function createRagdollState(): RagdollState {
  return {
    active: false,
    t: 0,
    hipVel: new THREE.Vector3(),
    axis: new THREE.Vector3(),
    angle: 0,
    angularSpeed: 0,
    restHeight: 0,
    limbVels: [0, 0, 0, 0, 0, 0],
    settled: false,
  };
}

export function initTitanRagdoll(titan: any, impactDir: THREE.Vector3 | null) {
  const rd: RagdollState = titan.ragdoll || (titan.ragdoll = createRagdollState());
  rd.active = true;
  rd.t = 0;
  rd.settled = false;
  titan.landed = false;
  // Resolve the kick in the ground plane. A vertical spear or a kill
  // during a leap must still have a well-defined fall direction.
  const heading = titan.root.rotation.y;
  const dir = impactDir && Math.hypot(impactDir.x, impactDir.z) > 1e-4
    ? Math.atan2(impactDir.x, impactDir.z) : heading;
  titan.fallDir = dir;
  if(titan.game.world?.col)rd.contacts = new FallContacts(titan);
  const speed = clamp(titan.speed * .58 + 3.4, 3.4, 12);
  rd.hipVel.set(Math.sin(dir)*speed, titan.leapAir ? titan.leapVel.y : 0, Math.cos(dir)*speed);
  rd.axis.set(Math.cos(dir-heading), 0, -Math.sin(dir-heading));
  rd.angle = 0;
  rd.angularSpeed = 1.04 + speed * .046;
  rd.restHeight = titan.body.position.y;
  for (let i = 0; i < rd.limbVels.length; i++) rd.limbVels[i] = rand(-1, 1);
}

const FALL = Math.PI / 2;
const jointPos = new THREE.Vector3();

// The hips rotate about the feet in the direction of the impact, then
// the limbs fold under the body. Find a support plane from the same joint
// hierarchy used for hits and shadows, including the asymmetric arm poses.
function groundSupport(titan: any) {
  const s = titan.s;
  titan.root.updateMatrixWorld(true);
  let low = Infinity;
  function sample(bone: THREE.Object3D, radius: number, offset = 0) {
    const y = jointPos.set(0,offset,0).applyMatrix4(bone.matrixWorld).y;
    low = Math.min(low, y-radius*s);
  }
  sample(titan.hips,.91*titan.prop.girth);
  sample(titan.chest,.84*titan.prop.girth);
  sample(titan.head,.82*titan.prop.head,.55*titan.prop.head);
  for(let i=0;i<2;i++) {
    sample(titan.knees[i],.36);
    sample(titan.ankles[i],.22);
    sample(titan.elbows[i],.35);
    if (titan.armCut[i] <= 1.2) sample(titan.wrists[i],.27,-.6);
  }
  return titan.body.position.y + titan.root.position.y - low;
}

export function stepTitanRagdoll(titan: any, dt: number): boolean {
  const rd: RagdollState = titan.ragdoll;
  if (!rd || !rd.active) return false;
  if (rd.settled || dt <= 0) return true;
  rd.t += dt;
  const root = titan.root;
  const s = titan.s;
  rd.hipVel.y -= 28 * dt;
  root.position.addScaledVector(rd.hipVel,dt);
  if (root.position.y <= 0) {
    root.position.y = 0;
    rd.hipVel.y = 0;
  }
  const drag = Math.exp(-(titan.landed ? 8 : 1.65)*dt);
  rd.hipVel.x *= drag;
  rd.hipVel.z *= drag;
  // Torque of an upright rod about the feet. An impulse starts the fall.
  rd.angularSpeed += Math.sin(rd.angle) * (4.2 / s) * dt;
  rd.angle = Math.min(FALL, rd.angle + dt * rd.angularSpeed);
  titan.body.quaternion.setFromAxisAngle(rd.axis,rd.angle);
  const lean = rd.axis.x;
  const flail = Math.sin(rd.angle*2) * Math.exp(-rd.t*.45);
  titan.hips.position.y = damp(titan.hips.position.y,4.78,4,dt);
  titan.hips.rotation.y = damp(titan.hips.rotation.y,.075*rd.limbVels[0],5,dt);
  titan.spine.rotation.x = damp(titan.spine.rotation.x,-.065*lean,5,dt);
  titan.spine.rotation.y = damp(titan.spine.rotation.y,.13*rd.limbVels[1],5,dt);
  titan.spine.rotation.z = damp(titan.spine.rotation.z,rd.axis.z*.055,5,dt);
  titan.chest.rotation.x = damp(titan.chest.rotation.x,.12*lean,4,dt);
  titan.head.rotation.x = damp(titan.head.rotation.x,-.15*lean,5,dt);
  titan.head.rotation.z = damp(titan.head.rotation.z,.28*rd.limbVels[0],3.5,dt);
  for (let i=0;i<2;i++) {
    const sign = i===0 ? -1 : 1;
    const sh = titan.shoulders[i].rotation;
    sh.x = damp(sh.x,.16*lean + rd.limbVels[i+1]*flail,4,dt);
    sh.z = damp(sh.z,sign*(.62+.19*rd.limbVels[3+i]+flail*.4),5,dt);
    const el = titan.elbows[i].rotation;
    el.x = damp(el.x,-.38-.26*rd.limbVels[3+i],5,dt);
    const thigh = titan.thighs[i].rotation;
    thigh.x = damp(thigh.x,-.17+.09*rd.limbVels[3+i],5,dt);
    thigh.z = damp(thigh.z,sign*.11,4,dt);
    titan.knees[i].rotation.x = damp(titan.knees[i].rotation.x,.32+.18*rd.limbVels[3+i],5,dt);
  }
  rd.restHeight = groundSupport(titan);
  titan.body.position.y = rd.restHeight;
  rd.contacts?.step(titan,dt);
  if (rd.angle >= FALL && root.position.y === 0) {
    if (!titan.landed) {
      titan.landed = true;
      rd.angularSpeed = -.108*rd.angularSpeed;
      titan.game.onTitanFall(titan);
    } else {
      rd.angularSpeed = 0;
      if (rd.t > 1.6 && rd.hipVel.lengthSq() < .003) rd.settled = true;
    }
  }
  return true;
}

export function applyLocationalInjury(titan: any, part: string, side: number, dmg: number) {
  const limbs: LimbStatus = titan.limbs || (titan.limbs = createLimbStatus());
  const scale = titan.type === 'armored' || titan.type === 'tank' ? 0.55 : 1.0;
  const eff = dmg * 0.42 * scale;
  if (part === 'ankle' || part === 'leg') {
    if (side < 0) limbs.leftLeg = Math.max(0, limbs.leftLeg - eff);
    else limbs.rightLeg = Math.max(0, limbs.rightLeg - eff);
  } else if (part === 'arm' || part === 'hand') {
    if (side < 0) limbs.leftArm = Math.max(0, limbs.leftArm - eff);
    else limbs.rightArm = Math.max(0, limbs.rightArm - eff);
  } else if (part === 'head' || part === 'neck') {
    limbs.eyes = Math.max(0, limbs.eyes - eff * 1.2);
  } else if (part === 'torso') {
    limbs.torso = Math.max(0, limbs.torso - eff * 0.6);
  }
  return limbs;
}

export function regenLimbStatus(titan: any, dt: number) {
  const limbs: LimbStatus = titan.limbs;
  if (!limbs) return;
  const rate = titan.state === 'flee' ? 14 : 6;
  limbs.leftLeg = Math.min(100, limbs.leftLeg + rate * dt);
  limbs.rightLeg = Math.min(100, limbs.rightLeg + rate * dt);
  limbs.leftArm = Math.min(100, limbs.leftArm + rate * dt);
  limbs.rightArm = Math.min(100, limbs.rightArm + rate * dt);
  limbs.eyes = Math.min(100, limbs.eyes + rate * 1.4 * dt);
  limbs.torso = Math.min(100, limbs.torso + rate * dt);
}
