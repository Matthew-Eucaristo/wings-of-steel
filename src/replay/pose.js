import { Quaternion } from 'three';

const rotation = new Float64Array(4);
const mix = (a, b, t) => a + (b - a) * t;

export function writeNode(array, k, node) {
  node.position.toArray(array, k);
  node.quaternion.toArray(array, k + 3);
  node.scale.toArray(array, k + 7);
  array[k + 10] = +node.visible;
}

function blendVector(node, k, a, b, t) {
  node.set(mix(a[k], b[k], t), mix(a[k + 1], b[k + 1], t), mix(a[k + 2], b[k + 2], t));
}

export function readNode(node, k, a, b, t) {
  if (a === b) {
    node.position.fromArray(a, k);
    node.quaternion.fromArray(a, k + 3);
    node.scale.fromArray(a, k + 7);
  } else {
    blendVector(node.position, k, a, b, t);
    Quaternion.slerpFlat(rotation, 0, a, k + 3, b, k + 3, t);
    node.quaternion.fromArray(rotation).normalize();
    blendVector(node.scale, k + 7, a, b, t);
  }
  node.visible = !!(t < 0.5 ? a : b)[k + 10];
}

// Particle order is unstable. A particle that expires at slot 3 can be
// replaced by a different spark there on the next tick. Use nearest-frame
// buffers for these pools instead of interpolating unrelated objects.
class Instances {
  constructor(owner, key, capacity, attributes) {
    this.owner = owner;
    this.key = key;
    this.capacity = capacity;
    this.attributes = attributes;
    this.width = 1 + capacity * attributes.reduce((n, attr) => n + attr.itemSize, 0);
  }
  capture(row, k, backup) {
    const size = this.owner[this.key];
    const copied = Math.min(this.capacity, size);
    row[k++] = backup ? size : copied;
    for (const attr of this.attributes) {
      const n = copied * attr.itemSize;
      const offset = backup ? 0 : (size - copied) * attr.itemSize;
      for (let i = 0; i < n; i++) row[k++] = attr.array[offset + i];
    }
  }
  apply(row, k) {
    const size = (this.owner[this.key] = row[k++]);
    const copied = Math.min(this.capacity, size);
    for (const attr of this.attributes) {
      const n = copied * attr.itemSize;
      for (let i = 0; i < n; i++) attr.array[i] = row[k++];
      if (n) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, n);
        attr.needsUpdate = true;
      }
    }
  }
}

class Strip {
  constructor(rb) {
    this.rb = rb;
    this.uniforms = rb.mat.uniforms;
    this.width = 7 + rb.pos.length + rb.alpha.length;
  }
  capture(row, k) {
    const rb = this.rb,
      u = this.uniforms;
    row[k++] = rb.geo.drawRange.count;
    u.uColor.value.toArray(row, k);
    k += 3;
    row[k++] = u.uPhase.value;
    row[k++] = u.uTravel.value;
    row[k++] = u.uTaut.value;
    row.set(rb.pos, k);
    row.set(rb.alpha, k + rb.pos.length);
  }
  apply(a, b, t, k) {
    const rb = this.rb,
      u = this.uniforms;
    // Avoid stretching a disappearing cable to its next launch point.
    const near = t < 0.5 ? a : b;
    const count = near[k];
    rb.geo.setDrawRange(0, count);
    if (!a[k] || a[k] !== b[k]) a = b = near;
    k++;
    u.uColor.value.fromArray(near, k);
    k += 3;
    u.uPhase.value = near[k++];
    u.uTravel.value = near[k++];
    u.uTaut.value = near[k++];
    for (let i = 0; i < rb.pos.length; i++, k++) rb.pos[i] = mix(a[k], b[k], t);
    for (let i = 0; i < rb.alpha.length; i++, k++) rb.alpha[i] = mix(a[k], b[k], t);
    rb.posAttr.clearUpdateRanges();
    rb.posAttr.needsUpdate = true;
    rb.alphaAttr.clearUpdateRanges();
    rb.alphaAttr.needsUpdate = true;
  }
}

const WAVE = 16;
const NODE = 11;

// Compile the render channels once per attempt. Only the pilot and the
// challengers participate. No simulation buffers, timers, input or scoring.
export class Pose {
  constructor(g, course) {
    this.g = g;
    this.pilot = g.player.model;
    this.targets = course.targets;
    this.nodes = [];
    this.uniforms = [];
    this.strips = [];
    this.instances = [];
    this.camera = g.cam.camera;
    const f = g.vfx;
    this.waves = f.waves.items;
    this.light = f.light;
    this.cape = this.pilot.capeGeo.attributes.position;
    this.pilot.root.traverse((o) => this.nodes.push(o));
    for (const target of this.targets) {
      target.root.traverse((o) => this.nodes.push(o));
      const u = target.mat.userData.u;
      this.uniforms.push(u.uHit, u.uDead, u.uWarn);
      if (target.cinders) this.uniforms.push(...Object.values(target.cinders.channels));
    }
    // Reserve the slots before the first snapshot. Otherwise an object
    // appearing halfway through the fight would be missing from the film.
    if (course.kind === 'duel') {
      const reserve = course.foe.type === 'beast' ? 6 : 2;
      g.reserveBoulders(reserve);
      for (const rock of g.boulderPool.slice(-reserve)) this.nodes.push(rock.m);
      for (const mark of g.boulderMarks.slice(0, reserve)) {
        this.nodes.push(mark);
        this.uniforms.push({
          get value() {
            return mark.material.opacity;
          },
          set value(v) {
            mark.material.opacity = v;
          },
        });
      }
      if (course.foe.type === 'warhammer') {
        const { pool } = g.shifters.forge;
        pool.reserve(4);
        const ice = f.fragments.reserveIce();
        if (!ice.instanceColor) ice.setColorAt(0, this.light.color);
        this.nodes.push(ice);
        this.instances.push(
          new Instances(ice, 'count', ice.instanceMatrix.count, [ice.instanceMatrix, ice.instanceColor]),
        );
        for (const slot of pool.slots.slice(0, 4)) {
          this.nodes.push(slot.mesh, slot.mark);
          this.uniforms.push(slot.mark.material.uniforms.uPhase);
        }
      }
    }
    this.nodes.push(this.light, this.pilot.cape, this.camera);
    const post = g.post.u;
    this.uniforms.push(post.uSpeed, post.uHurt, post.uFlash, post.uImpact, post.uBlood);
    for (const rb of [...f.cables, ...f.trails]) this.strips.push(new Strip(rb));
    for (const p of [f.add, f.blood, f.smoke]) {
      this.instances.push(new Instances(p.geo, 'instanceCount', 128, [p.aOffset, p.aColor, p.aSize, p.aVel]));
    }
    const plate = f.fragments.metal.mesh;
    if (!plate.instanceColor) plate.setColorAt(0, this.light.color);
    this.nodes.push(plate);
    this.instances.push(
      new Instances(plate, 'count', plate.instanceMatrix.count, [plate.instanceMatrix, plate.instanceColor]),
    );
    this.width =
      this.nodes.length * NODE +
      this.uniforms.length +
      this.cape.array.length +
      this.waves.length * WAVE +
      [...this.strips, ...this.instances].reduce((n, part) => n + part.width, 0) +
      10;
  }

  capture(row, backup = false) {
    let k = 0;
    for (const node of this.nodes) {
      writeNode(row, k, node);
      k += NODE;
    }
    for (const channel of this.uniforms) row[k++] = channel.value;
    row.set(this.cape.array, k);
    k += this.cape.array.length;
    for (const pool of this.instances) {
      pool.capture(row, k, backup);
      k += pool.width;
    }
    for (const strip of this.strips) {
      strip.capture(row, k);
      k += strip.width;
    }
    for (const w of this.waves) {
      writeNode(row, k, w.mesh);
      const u = w.mat.uniforms;
      u.uColor.value.toArray(row, k + 11);
      row[k + 14] = u.uArc.value;
      row[k + 15] = u.uProgress.value;
      k += WAVE;
    }
    this.light.color.toArray(row, k);
    k += 3;
    row[k++] = this.light.intensity;
    row[k++] = this.light.distance;
    row[k++] = this.pilot.bladeMat.emissiveIntensity;
    row[k++] = this.camera.fov;
    row[k++] = this.camera.near;
    row[k++] = this.g.player.speed;
    row[k++] = this.g.elapsed;
  }
  apply(a, b = a, t = 0, restore = false) {
    let k = 0;
    const near = t < 0.5 ? a : b;
    for (const node of this.nodes) {
      readNode(node, k, a, b, t);
      k += NODE;
    }
    for (const channel of this.uniforms) {
      channel.value = mix(a[k], b[k], t);
      k++;
    }
    const array = this.cape.array;
    for (let i = 0; i < array.length; i++, k++) array[i] = mix(a[k], b[k], t);
    this.cape.needsUpdate = true;
    this.pilot.capeGeo.computeVertexNormals();
    for (const pool of this.instances) {
      pool.apply(near, k);
      k += pool.width;
    }
    for (const strip of this.strips) {
      strip.apply(a, b, t, k);
      k += strip.width;
    }
    for (const w of this.waves) {
      const u = w.mat.uniforms;
      readNode(w.mesh, k, near, near, 0);
      u.uColor.value.fromArray(near, k + 11);
      u.uArc.value = near[k + 14];
      u.uProgress.value = near[k + 15];
      k += WAVE;
    }
    this.light.color.fromArray(near, k);
    k += 3;
    this.light.intensity = mix(a[k], b[k], t);
    k++;
    this.light.distance = near[k++];
    this.pilot.bladeMat.emissiveIntensity = near[k++];
    this.camera.fov = mix(a[k], b[k], t);
    k++;
    this.camera.near = near[k++];
    this.speed = mix(a[k], b[k], t);
    k++;
    this.elapsed = mix(a[k], b[k], t);
    if (!restore) {
      this.pilot.root.visible = true;
      this.pilot.head.visible = true;
      this.pilot.cape.visible = !this.pilot.noCape;
      this.g.post.u.uBlood.value = 0;
      for (const t of this.targets) {
        t.body.visible = true;
        t.distanceMesh.visible = false;
      }
    }
  }

  save() {
    this.backup = new Float64Array(this.width);
    this.capture(this.backup, true);
    // Quaternion -> Euler is not one-to-one. A 130 degree yaw can come
    // back as 50 degrees plus two half turns. The animation controller
    // damps individual Euler components on the first frame after resume.
    this.rotations = this.nodes.map((n) => n.rotation.clone());
    const f = this.g.vfx;
    this.hidden = [...f.poolItems.map((p) => p.m), ...f.limbs.map((p) => p.m), f.fragments.rock.mesh].filter(
      (m) => m.visible,
    );
    for (const m of this.hidden) m.visible = false;
  }

  restore() {
    if (!this.backup) return;
    this.apply(this.backup, this.backup, 0, true);
    this.backup = null;
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i].rotation;
      if (!a.equals(this.rotations[i])) a.copy(this.rotations[i]);
    }
    this.rotations = null;
    for (const m of this.hidden) m.visible = true;
    this.hidden = null;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    this.pilot.root.updateMatrixWorld(true);
    for (const titan of this.targets) titan.root.updateMatrixWorld(true);
  }
}
