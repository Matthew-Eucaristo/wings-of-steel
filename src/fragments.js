import * as THREE from 'three';
import { plateParts } from './entities/plate.js';
import { createRayHit } from './collision.js';
import { mulberry32 } from './util.js';

const matrix = new THREE.Matrix4(),
  direction = new THREE.Vector3(),
  shrink = new THREE.Vector3(),
  q = new THREE.Quaternion();
const statics = { dynamics: false };
const ray = createRayHit();
const shades = [0x81705e, 0x4f3a29, 0x948877, 0x675958];

// A fixed ring overwrites its oldest fragment if several simultaneous
// collapses hit the cap. Only active instances occupy the front of the GPU buffer.
class Debris {
  constructor(scene, name, geometry, material, capacity) {
    const mesh = (this.mesh = new THREE.InstancedMesh(geometry, material, capacity));
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.items = Array.from({ length: capacity }, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      scale: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      spin: new THREE.Vector3(),
      life: 0,
      hue: new THREE.Color(),
      sleep: false,
      size: 0.1,
    }));
    this.head = 0;
    this.live = false;
    scene.add(mesh);
  }
  next() {
    const b = this.items[this.head];
    this.head = (this.head + 1) % this.items.length;
    this.live = true;
    b.sleep = false;
    return b;
  }
  reset() {
    this.mesh.count = this.head = 0;
    this.live = false;
    this.mesh.visible = false;
    for (const b of this.items) b.life = 0;
  }
  step(dt, col) {
    if (!this.live) return;
    let n = 0;
    const m = this.mesh;
    for (const b of this.items) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) continue;
      if (!b.sleep && dt > 0) {
        const { v, p, spin } = b;
        v.y -= dt * 22;
        const speed = v.length();
        direction.copy(v).divideScalar(Math.max(speed, 0.00001));
        const hit = speed > 0.00001 && col.raycast(p, direction, speed * dt + b.size, statics, ray);
        if (hit && v.dot(hit.normal) < 0) {
          p.copy(hit.point).addScaledVector(hit.normal, b.size + 0.002);
          v.reflect(hit.normal).multiplyScalar(0.39);
          spin.multiplyScalar(0.57);
          if (v.lengthSq() < 2.1 && hit.normal.y > 0.59) {
            b.sleep = true;
            v.setScalar(0);
          }
        } else p.addScaledVector(v, dt);
        if (p.y < b.size) {
          p.y = b.size;
          v.y = Math.abs(v.y) * 0.23;
        }
        const angle = spin.length();
        if (angle > 0.001) {
          direction.copy(spin).divideScalar(angle);
          b.q.multiply(q.setFromAxisAngle(direction, angle * dt)).normalize();
        }
      }
      shrink.copy(b.scale).multiplyScalar(Math.min(1, b.life * 2.9));
      m.setMatrixAt(n, matrix.compose(b.p, b.q, shrink));
      m.setColorAt(n, b.hue);
      n++;
    }
    m.count = n;
    m.visible = this.live = n > 0;
    if (n) {
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
  }
}

export class Fragments {
  constructor(scene) {
    const rubble = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.rock = new Debris(scene, 'Masonry chips', new THREE.DodecahedronGeometry(0.648), rubble, 96);
    this.metal = new Debris(scene, 'Sundered guard', plateParts.geo, plateParts.material, 40);
    this.scene = scene;
    this.rand = mulberry32(218804725);
  }
  reset() {
    this.rock.reset();
    this.metal.reset();
    this.ice?.reset();
  }
  debris(p, n, power) {
    const r = this.rand;
    for (let i = 0; i < Math.min(n, this.rock.items.length); i++) {
      const b = this.rock.next();
      b.size = 0.083 + r() * 0.243;
      b.scale.set(1 + r(), 0.64 + r() * 0.48, 0.95 + r()).multiplyScalar(1.69 * b.size);
      b.p.set(p.x + 2 * r() - 1, Math.max(b.size, p.y + 2 * r()), p.z + 2 * r() - 1);
      b.v.set(2 * r() - 1, 0.42 + r(), 2 * r() - 1).multiplyScalar(power * (0.47 + r() * 0.67));
      b.spin.set(13 * r() - 6.5, 14 * r() - 7, 11 * r() - 5.5);
      b.q.setFromAxisAngle(direction.copy(b.v).normalize(), r() * 6.28);
      b.life = 1.74 + r() * 1.38;
      b.hue.setHex(shades[i % 4]);
    }
  }
  reserveIce() {
    if (!this.ice) {
      const material = new THREE.MeshStandardMaterial({
        metalness: .49, roughness: .16, emissive: 0x15466d, flatShading: true,
      });
      this.ice = new Debris(this.scene, 'Prism fragments', new THREE.OctahedronGeometry(.79), material, 56);
    }
    return this.ice.mesh;
  }
  shatter(base, height) {
    this.reserveIce();
    const r = this.rand;
    for (let i = 0; i < 14; i++) {
      const b = this.ice.next(), a = 2.39996 * i, x = Math.cos(a), z = Math.sin(a);
      b.size = .19 + .21 * r();
      b.scale.set(.57 + r(), 2.1 + 2.8 * r(), 1.35).multiplyScalar(b.size);
      b.p.set(base.x + x * .7, base.y + .24 + (i + r()) / 14 * height, base.z + z * .7);
      b.v.set(x, 1.55 * r() - .4, z).multiplyScalar(3 + r() * 6);
      b.spin.set(12 * r() - 6, 14 * r() - 7, 8 * r() - 4);
      b.q.setFromAxisAngle(direction.copy(b.v).normalize(), .57 * r());
      b.life = 1.08 + r() * .97;
      b.hue.setHex(i % 3 ? 0x6bc2e7 : 0xdefaff);
    }
  }
  breakGuard(neck) {
    const r = this.rand;
    for (let i = 0; i < plateParts.count; i++) {
      const b = this.metal.next();
      plateParts.part(neck, i, b.p, b.q, b.scale);
      b.size = b.scale.x * 0.163;
      b.v.set(0, 5 + 7 * r(), -2 - 6 * r()).applyQuaternion(b.q);
      b.v.y += 3.55;
      b.spin.set(11 * r() - 5, 13 * r() - 6, 11 * r() - 5.5);
      b.life = 1.44 + r() * 0.81;
      b.hue.setRGB(1.07, 1.05, 0.99);
    }
  }
  update(dt, col) {
    this.rock.step(dt, col);
    this.metal.step(dt, col);
    this.ice?.step(dt, col);
  }
}
