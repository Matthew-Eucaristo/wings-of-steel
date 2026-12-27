import { fuse } from '../bastion/volley.ts';
import * as THREE from 'three';
import { GUN, predict, launch, travel, round } from './ballistics.ts';

const forward = new THREE.Vector3(0, 0, 1);
const segment = new THREE.Vector3();
const lead = new THREE.Vector3();
const tracer = new THREE.Vector3();
const check = round();
const aim = new THREE.Vector3();
const minimum = Math.sin(GUN.minPitch);
const maximum = Math.sin(GUN.maxPitch);

export function batteryAim(c, target, axis) {
  // The real collision shapes are centred on the shoulders below the nape.
  lead.copy(target.nape.c);
  lead.y -= 1.14 * target.s;
  lead.x += Math.sin(target.heading) * 0.89 * target.s;
  lead.z += Math.cos(target.heading) * 0.89 * target.s;
  return predict(axis, c.pos, lead, target.heading, target.speed);
}
export function canEngage(world, c, target) {
  const t = batteryAim(c, target, aim);
  if (aim.y < minimum || aim.y > maximum || t > GUN.lifetime || t < 0.06) return false;
  launch(check, c.pos, aim);
  return !travel(world.col, check, t, false);
}

function newShot() {
  return { ...round(), manual: false, barrage: false };
}

// Shots stay live after the player dismounts. They use the current collision
// grid, so a moving target can dodge or walk into the path of a shell.
export class Artillery {
  game: any;
  active: ReturnType<typeof newShot>[] = [];
  pool: ReturnType<typeof newShot>[] = [];
  stream: THREE.InstancedMesh;
  body = new THREE.Object3D();
  constructor(game: any) {
    this.game = game;
    const g = new THREE.SphereGeometry(1, 12, 7);
    this.stream = new THREE.InstancedMesh(
      g,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.42, 0.19) }),
      16,
    );
    this.stream.frustumCulled = false;
    this.stream.name = 'Shell tracers';
    this.stream.count = 0;
    this.stream.visible = false;
    game.scene.add(this.stream);
  }
  reset() {
    this.pool.push(...this.active);
    this.active.length = 0;
    this.stream.count = 0;
    this.stream.visible = false;
  }
  shoot(c, axis, manual = false, barrage = false) {
    const r = this.pool.pop() ?? newShot();
    launch(r, c.pos, axis);
    r.manual = manual;
    r.barrage = barrage;
    this.active.push(r);
    c.recoil = manual ? 0.65 : 0.55;
    const g = this.game;
    g.vfx.cannonShot(r.pos, segment.copy(r.pos).addScaledVector(axis, 3.3));
    g.audio.cannonBoom(r.pos);
    if (manual) g.cam.shake(0.55);
  }
  update(dt: number) {
    if (!this.active.length) return;
    const g = this.game,
      draw = this.stream,
      body = this.body;
    draw.count = 0;
    for (let j = this.active.length - 1; j >= 0; j--) {
      const r = this.active[j];
      const rock = r.manual && g.engineers?.batteries?.salvo.active;
      const prev = r.age;
      if (rock) tracer.copy(r.pos);
      const hit = travel(g.world.col, r, dt);
      if (rock && fuse(tracer, r, r.age - prev, rock)) {
        g.explode(r.pos, 'cannon', null, r.velocity, null);
        this.active.splice(j, 1);
        this.pool.push(r);
        continue;
      }
      if (hit || r.age >= GUN.lifetime - 1e-8) {
        if (hit) {
          if (r.manual && r.impact.collider?.curfew) g.world.curfew.strike(r.pos);
          if (r.manual) g.explode(r.pos, 'cannon', r.impact.normal, r.velocity, r.impact.collider?.owner);
          else {
            const t = r.impact.collider?.owner;
            if (t?.alive) g.engineers.applyShell(t, r.pos, r.barrage);
            else {
              // Automatic batteries never score kills or destroy allied homes.
              // Ricochets and chips still reveal which surface caught a stray round.
              g.vfx.sparks(r.pos, 14);
              g.vfx.dust(r.pos, 2.9, 8);
              g.audio.samples?.play('boom', r.pos, 0.54);
            }
          }
        }
        this.active.splice(j, 1);
        this.pool.push(r);
        continue;
      }
      if (draw.count < draw.instanceMatrix.count) {
        body.position.copy(r.pos);
        body.quaternion.setFromUnitVectors(forward, segment.copy(r.velocity).normalize());
        body.scale.set(0.132, 0.132, 1.12);
        body.updateMatrix();
        draw.setMatrixAt(draw.count++, body.matrix);
      }
    }
    if (draw.count) draw.instanceMatrix.needsUpdate = true;
    draw.visible = !!draw.count;
  }
}
