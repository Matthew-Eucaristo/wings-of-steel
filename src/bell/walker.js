import { Kite } from './kite.js';
import { Group, MathUtils, Vector3 } from 'three';
import { arm, leg } from './limbs.js';
import { cuirass } from './breastplate.js';
import { hinge, foundry } from './ironwork.js';
import { hips, pose, march, chassis } from './gait.ts';
import { mechanism, stage } from './carriage.js';
import { glowSprite } from '../textures.js';
import { SPIRE } from '../field.js';
const { lerp } = MathUtils;

export class Walker {
  constructor(g) {
    this.game = g;
    const root = (this.root = new Group());
    root.name = 'Bellwalker';
    const mats = (this.mats = foundry());
    g.scene.add(root);
    const frame = (this.hips = hinge(root));
    Object.assign(this, cuirass(frame, mats));
    this.arms = [arm(this.torso, mats, -1), arm(this.torso, mats, 1)];
    this.legs = [leg(frame, mats, -1), leg(frame, mats, 1)];
    const halo = glowSprite();
    this.locks = [
      mechanism(this.torso, mats, 0, halo),
      mechanism(this.torso, mats, 1, halo),
      mechanism(this.head, mats, 2, halo),
    ];
    this.kite = new Kite(this);
    this.center = new Vector3();
    this.reset();
    root.visible = false;
  }
  reset() {
    this.kite.dock();
    this.hurt = 0;
    this.flash = 0;
    this.opening = [0, 0, 0];
    this.fallen = [0, 0, 0];
    this.lift = 0;
    this.kneel = 0;
    this.index = 0;
    this.tension = 0;
    this.sweep = 0;
    this.striking = 1;
    this.sound = 0;
    this.rage = 0;
    this.aimYaw = 0;
    this.aimPitch = 0;
    this.phase = 0;
    for (const part of this.legs) part.step = null;
    this.animate(0, 0);
  }
  animate(time, walk = time, dt = 0) {
    const { root, kneel, hips: frame, arms, legs, torso, head, wheels, hands, locks, mats } = this;
    const t = (walk * Math.PI) / chassis.strideSeconds;
    const hit = this.hurt;
    const wind = this.tension;
    const brace = Math.max(wind * 0.82, this.sweep);
    root.position.set(SPIRE.x, 0, SPIRE.z - march(walk));
    root.rotation.y = Math.PI;
    frame.position.y = hips(walk, kneel, brace, hit);
    const walking = 1 - kneel;
    for (const chain of legs) {
      const joint = pose(chain.stance, walk, chain.side, kneel, brace, hit);
      chain.thigh.rotation.x = joint.thigh;
      chain.knee.rotation.x = joint.knee;
      chain.ankle.rotation.x = joint.ankle;
    }
    // Lower-rib torsion relative to the pelvis, with recoil transmitted
    // through the escapement. Keep the crown level enough to be boarded.
    torso.rotation.set(
      0.04 + 0.024 * Math.sin(1.12 * time) + 0.052 * this.sweep + 0.26 * kneel - 0.079 * hit,
      -0.059 * Math.cos(t) * walking + 0.036 * Math.sin(time * 0.77) + 0.077 * wind * this.striking,
      0.025 * Math.sin(t) + 0.034 * hit * (this.index > 0 ? -1 : 1) + 0.023 * wind * this.striking,
    );
    head.rotation.set(
      0.11 + this.aimPitch + 0.057 * Math.sin(0.79 * time) + 0.27 * kneel,
      0.124 * Math.sin(time * 0.55) + this.aimYaw,
      0.08 * Math.sin(0.98 * time) - 0.04,
    );
    wheels[0].rotation.z = -time * 0.78;
    wheels[1].rotation.z = time * 0.32;
    hands[0].rotation.z = -time * (Math.PI / 3);
    hands[1].rotation.z = -time * (Math.PI / 36) - 1.63;
    for (const arm of arms) {
      const { side, shoulder, elbow, claw, fist } = arm;
      const lead = side === this.striking;
      const prep = lead ? wind : 0;
      shoulder.rotation.order = 'YXZ';
      shoulder.rotation.x = lerp(0.12 + 0.26 * Math.cos(t) * side, -0.57, kneel) - prep * 1.52;
      shoulder.rotation.z = side * (0.19 + 0.04 * Math.sin(t) + 0.14 * prep);
      shoulder.rotation.y = -side * (0.27 + (lead ? this.sweep * 1.27 : 0));
      elbow.rotation.x = -0.57 - 0.19 * Math.sin(t) * side - 0.25 * prep - 0.47 * this.sweep;
      elbow.rotation.z = side * 0.02;
      claw.rotation.set(-0.22 + 0.16 * Math.cos(time * 0.9), 0.16 * side, 0.08 * side);
      fist.rotation.x = -0.35 + 0.24 * Math.cos(time * 1.35) - 0.83 * prep;
    }
    for (let i = 0; i < locks.length; i++)
      stage(locks[i], this.index, this.opening[i], this.fallen[i], time, this.sound, this.lift);
    if (this.kite.active && !this.fallen[2]) this.kite.move(dt);
    mats.flash.value = this.flash;
    mats.furnace.value = this.rage * (0.32 + 0.19 * Math.sin(3.4 * time));
    root.updateMatrixWorld(true);
    this.center.set(0, 16.25, 8.53).applyMatrix4(torso.matrixWorld);
  }
}
