import * as T from 'three';
import { foundry, hinge } from '../bell/ironwork.js';
import { Ribbon } from '../particles.js';
import { kit, cloth } from './silk.js';
import { wind, bearing } from './flight.ts';
import { mill } from './vanes.js';
const { smoothstep, clamp } = T.MathUtils;
const tip = cloth(1, 0.88, new T.Vector3());
const width = (i, n) => 0.012 + 0.11 * (1 - i / (n - 1));
const count = 19;

class Wake {
  constructor(parent, side, fog) {
    this.side = side;
    this.band = new Ribbon(parent, count, {
      color: 0xffe9ad,
      color2: 0x93ffec,
      opacity: 0.85,
      additive: true,
      fog,
    });
    this.track = Array.from({ length: count }, () => new T.Vector3());
    this.trail = Array.from({ length: count }, () => new T.Vector3());
    this.reset();
  }
  reset() {
    this.visible = false;
    this.band.hide();
    this.band.mesh.visible = false;
  }
  advance(g, speed, dt) {
    const pts = this.track,
      line = this.trail;
    this.band.mesh.visible = true;
    pts[0].copy(tip).applyMatrix4(this.side.matrixWorld);
    if (!this.visible || pts[0].distanceToSquared(pts[1]) > 100) {
      for (let i = 1; i < count; i++) pts[i].copy(pts[0]);
      this.fraction = 0;
      this.visible = true;
    }
    this.fraction += dt * 51;
    if (this.fraction >= 1) {
      // Resample at fixed time intervals. The wake's length is independent
      // of the display rate, including on headset refresh rates.
      const steps = Math.min(count - 1, Math.floor(this.fraction));
      for (let i = count - 1; i > steps; i--) pts[i].copy(pts[i - steps]);
      const r = 1 / Math.max(1, this.fraction);
      this.fraction -= steps;
      for (let i = steps; i > 0; i--)
        pts[i].lerpVectors(pts[0], pts[steps + 1] ?? pts[0], r * (i - 1 + this.fraction));
    }
    line[0].copy(pts[0]);
    for (let i = 1; i < count; i++)
      line[i].lerpVectors(pts[i], pts[Math.min(i + 1, count - 1)], 1 - this.fraction);
    this.band.set(line, g.cam.camera.position, width, (i, n) => speed * (1 - i / (n - 1)) ** 1.4);
    this.band.mat.uniforms.uFogDensity.value = g.scene.fog?.density ?? 0.001;
  }
}

export class Harness {
  constructor(parent, g) {
    const mats = foundry(),
      cargo = hinge(parent);
    this.root = cargo;
    this.mats = mats;
    this.kit = kit(cargo, mats);
    this.group = this.kit.frame;
    this.traces = this.kit.twins.map((side) => new Wake(cargo, side, g.scene.fog));
    this.reset();
  }
  reset() {
    this.root.visible = false;
    this.traces.forEach((t) => t.reset());
  }
  update(g, canopy, dt) {
    const { frame, twins, time } = this.kit;
    const p = g.player,
      unity = canopy.reef;
    const visible = unity > 0 && !p.dead && !g.cam.isFP() && !g.won && g.started && !g.story.active;
    if (!visible) {
      if (this.root.visible) this.reset();
      return;
    }
    const t = g.elapsed;
    this.root.visible = true;
    const decay = smoothstep(unity, 0.02, 0.97);
    const bend = canopy.bank;
    const pitch = -canopy.pitch + 0.076;
    frame.position.copy(p.pos);
    frame.rotation.set(pitch, canopy.yaw, bend, 'YXZ');
    frame.translateY(0.344);
    frame.translateZ(0.19);
    frame.scale.set(1, 0.8 + 0.2 * decay, 0.76 + 0.24 * decay);
    time.value = t;
    for (let i = 0; i < twins.length; i++) {
      const sign = i ? 1 : -1;
      const o = twins[i];
      const flap =
        (!g.prefs.comfort ? 0.028 : 0.008) * Math.sin(7.34 * t + sign * 0.6) * (1 + 0.56 * canopy.strain);
      o.rotation.y = sign * (1.36 * (1 - decay) + 0.014 + flap);
      o.rotation.z = sign * (0.087 * (1 - decay) + flap * 0.42) - 0.061 * bend;
      o.rotation.x = sign * 0.112 * bend - 0.034 * canopy.thrust;
      o.scale.x = sign * (0.31 + 0.69 * decay);
      o.scale.z = 0.49 + 0.51 * decay;
    }
    frame.updateWorldMatrix(true, true);
    const shimmer = smoothstep(canopy.speed, 16, 61) * decay * (g.prefs.comfort ? 0.39 : 0.83);
    for (const line of this.traces) {
      if (shimmer > 0.026 && dt > 0) line.advance(g, shimmer, Math.min(0.055, dt));
      else if (!shimmer) line.reset();
    }
  }
}

export class Course {
  constructor(parent, g) {
    this.parent = hinge(parent);
    this.harness = new Harness(this.parent, g);
    this.cols = [];
    this.active = false;
    this.world = g.world.col;
    const assets = mill(this.harness.mats);
    this.wheels = wind.map((at, i) => {
      const anchor = hinge(this.parent);
      anchor.name = 'Wind wheel ' + (i + 1);
      anchor.position.copy(at);
      anchor.rotation.y = bearing;
      return assets.mount(anchor, i, this.cols);
    });
  }
  mount(enable) {
    this.harness.reset();
    if (this.active === enable) return;
    this.active = enable;
    if (enable) {
      for (const c of this.cols) this.world.add(c);
      this.world.build();
    } else {
      for (const c of this.cols) this.world.remove(c);
    }
  }
  update(g, school, dt) {
    this.harness.update(g, school.canopy, dt);
    const t = g.elapsed,
      eye = g.cam.camera.position,
      calm = g.prefs.comfort;
    for (let i = 0; i < wind.length; i++) {
      const range = eye.distanceTo(wind[i]);
      const lit = school.cooling[i];
      const glow = clamp(1 - (4.5 - lit) * 1.06, 0, 1);
      this.wheels[i](t, range, glow, calm, g.prefs.quality);
    }
  }
}
