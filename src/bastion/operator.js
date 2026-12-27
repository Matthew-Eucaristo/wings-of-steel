import { Vector3 } from 'three';
import { placeHand } from '../entities/reach.js';

const goal = new Vector3(),
  tip = new Vector3();
const up = new Vector3(0, 1, 0);
export function manGun(model, c, pitch) {
  const yaw = c.yaw;
  const back = c.recoil * 0.18;
  model.spine.rotation.set(0.17 - back, 0.016, 0);
  model.pelvis.rotation.y = 0;
  model.head.rotation.set(-0.18 - pitch * 0.86, 0, 0);
  model.root.updateMatrixWorld(true);
  const bare = model.cutIK;
  for (let i = 0; i < 2; i++) {
    model.blades[i].visible = false;
    model.firearms[i].visible = false;
    bare.save(model, i);
    goal.set(i ? 0.32 : -0.32, 1.176, -1.645);
    goal.applyAxisAngle(up, yaw).add(c.pos);
    tip.set(0, -0.28, 0.87).applyAxisAngle(up, yaw);
    placeHand(model, i, 1, goal, tip, yaw);
  }
}
