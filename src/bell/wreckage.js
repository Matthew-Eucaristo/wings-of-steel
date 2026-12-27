import { Group, Vector3 } from 'three';
import { Capsule, createRayHit } from '../collision.js';

const up = new Vector3(0, 1, 0);
const step = new Vector3(),
  velocity = new Vector3(),
  axis = new Vector3();
const ray = createRayHit(),
  ground = { dynamics: false };

// Slots retain the geometry and materials made in the foundry. They never
// allocate new meshes while the encounter is running. The pivot is at the
// centre of the mass, not at the hinge that used to hold the part up.
function casting(scene, source, center, radius) {
  const root = new Group(),
    body = source.clone();
  root.add(body);
  root.visible = false;
  scene.add(root);
  body.position.copy(center).negate();
  body.quaternion.identity();
  body.scale.setScalar(1);
  body.visible = true;
  return {
    source,
    center,
    radius,
    body,
    root,
    spin: new Vector3(),
    speed: new Vector3(),
    age: 0,
    settled: false,
    solid: new Capsule(center, center, radius * 0.85, { surface: 'metal' }),
  };
}
export class Wreckage {
  constructor(ride) {
    this.ride = ride;
    const scene = ride.game.scene;
    this.pieces = ride.machine.locks.map(({ base, bolt, petal, tower, halo }) => {
      const pin = casting(scene, bolt, new Vector3(), 2.45);
      // Keep the emissive cross on the target itself. A released pin has
      // no remaining charge and must not appear to be a second target.
      pin.body.children[bolt.children.indexOf(halo)].visible = false;
      const beam = casting(scene, base, new Vector3(0, tower ? -7.7 : -2.51, 0), tower ? 6.72 : 3.55);
      const wings = petal.map((s, i) => casting(scene, s, new Vector3(i ? 3.21 : -3.21, 1.28, 0), 2.87));
      return { pin, beam, wings };
    });
    this.all = this.pieces.flatMap(({ pin, beam, wings }) => [pin, beam, ...wings]);
    this.reset();
  }
  reset() {
    for (const f of this.all) {
      if (f.settled) {
        this.ride.game.world.col.remove(f.solid);
        const pilot = this.ride.game.player;
        if (pilot.platform === f.root) pilot.platform = null;
        for (const h of pilot.hooks) if (h.joint === f.root) pilot.release(h);
      }
      f.root.visible = false;
      f.settled = false;
      f.age = 0;
      f.still = false;
      f.root.scale.setScalar(1);
    }
    for (const panel of this.ride.machine.locks) {
      panel.base.visible = true;
      for (const wing of panel.petal) wing.visible = true;
    }
  }
  send(f, inherit, side, kick, lift, twist, speed) {
    const { source, root, center } = f;
    for (let i = 0; i < source.children.length; i++) {
      const orig = source.children[i],
        child = f.body.children[i];
      child.position.copy(orig.position);
      child.quaternion.copy(orig.quaternion);
      child.scale.copy(orig.scale);
      if (f.radius > 3) child.visible = orig.visible;
    }
    root.position.copy(center).applyMatrix4(source.matrixWorld);
    source.getWorldQuaternion(root.quaternion);
    root.visible = true;
    f.speed.copy(inherit).add(velocity.set(side * kick, lift, twist));
    f.spin.set(0.83 * speed, side * 0.44 * speed, -side * speed);
    f.age = 0;
  }
  eject(t) {
    const piece = this.pieces[t.index].pin;
    this.send(piece, t.velocity, t.index === 0 ? 1 : -1, 3.47, 4.68, -12.38, 2.77);
  }
  fracture(t) {
    const { beam, wings } = this.pieces[t.index];
    const side = t.index === 1 ? -1 : 1;
    this.send(beam, t.velocity, side, t.index === 2 ? 10 : 3.18, -1.61, -4.52, 1.33);
    beam.source.visible = false;
    for (let i = 0; i < 2; i++) {
      const wing = wings[i];
      this.send(wing, t.velocity, side, 5.4 + i * 2.65, 4.12 + i * 2, (i ? 1 : -1) * 6, 2.18 + i * 0.54);
      wing.source.visible = false;
    }
  }
  impact(f) {
    const g = this.ride.game;
    const point = f.root.position;
    const radius = f.radius;
    const loud = radius > 3;
    const d = g.player.pos.distanceTo(point);
    g.vfx.steam(point, 0.92 * radius, 2.83);
    g.vfx.dust(point, radius * 1.76, loud ? 26 : 11);
    g.vfx.debris(point, loud ? 15 : 5, 11);
    g.vfx.impactRing(point, up, radius * 2.36, 0xffc270, 0.45);
    g.audio.fall(point, radius);
    if (loud) {
      g.audio.samples?.play('founder', point, 1.54, 0.78, 8.91, 1.61);
      g.cam.shake(0.32 * Math.max(0, 1 - d / 135));
      g.world.destroyNear(point, radius + 7.68, 227, f.speed);
    }
    if (!loud || d < radius + 2 || point.y > radius + 1) return;
    // Only anchored wrecks can support a player or hold a cable.
    f.settled = true;
    f.solid.a.copy(point);
    f.solid.b.copy(point);
    g.world.col.addMoving(f.solid, f.root);
    this.ride.hull.frames.add(f.root);
  }
  update(dt) {
    const col = this.ride.game.world.col;
    for (const f of this.all) {
      const { root, speed, radius, spin } = f;
      if (!root.visible || f.settled) continue;
      f.age += dt;
      if (f.age > 5.24) {
        root.visible = false;
        continue;
      }
      const p = root.position;
      if (f.still) {
        root.scale.setScalar(Math.max(0.0001, Math.min(1, 5.24 - f.age)));
        continue;
      }
      root.rotateOnWorldAxis(axis.copy(spin).normalize(), spin.length() * dt);
      speed.y -= 20.5 * dt;
      const dist = step.copy(speed).multiplyScalar(dt).length();
      if (dist < 0.00001) continue;
      step.divideScalar(dist);
      if (speed.y < 0) {
        const contact = col.raycast(p, step, dist + radius * 0.89, ground, ray);
        if (contact && !contact.collider?.platform) {
          p.addScaledVector(step, Math.max(0.0, contact.t - radius * 0.89));
          if (p.y < radius * 0.84) p.y = radius * 0.84;
          this.impact(f);
          f.still = true;
          continue;
        }
      }
      p.addScaledVector(step, dist);
    }
  }
}
