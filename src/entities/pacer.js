import * as THREE from 'three';
import { Ribbon } from '../particles.js';
import { buildScout, disposeDetail } from './distance.js';

const add = (parent, x, y, z) => {
  const joint = new THREE.Group();
  parent.add(joint);
  joint.position.set(x, y, z);
  return joint;
};
const clamp = (x) => Math.max(0, Math.min(1, x));
const taper = (i, n) => i / (n - 1);
const width = (i, n) => 0.035 + 0.16 * taper(i, n);
const opacity = (i, n) => 0.88 * taper(i, n) ** 2;

// Reuse the squad's low-detail skin. The pacer has no targeting, hitboxes,
// sounds, controller, cloth or shadows. Playback needs just two draws.
export class Pacer {
  constructor(group, track) {
    this.track = track;
    this.pos = new THREE.Vector3();
    this.lead = new THREE.Vector3();
    this.back = new THREE.Vector3();
    this.pose = {};
    this.points = Array.from({ length: 24 }, () => new THREE.Vector3());
    const root = (this.root = new THREE.Group());
    group.add(root);
    this.pelvis = add(root, 0, 0.02, 0);
    this.spine = add(this.pelvis, 0, 0.08, 0);
    this.neck = add(this.spine, 0, 0.51, 0);
    this.head = add(this.neck, 0, 0.095, 0.006);
    this.sh = [];
    this.el = [];
    this.hand = [];
    this.blades = [];
    this.th = [];
    this.kn = [];
    for (const side of [-1, 1]) {
      const shoulder = add(this.spine, side * 0.215, 0.425, 0),
        elbow = add(shoulder, 0, -0.275, 0);
      const hand = add(elbow, 0, -0.26, 0),
        thigh = add(this.pelvis, side * 0.098, -0.05, 0);
      this.sh.push(shoulder);
      this.el.push(elbow);
      this.hand.push(hand);
      this.blades.push(add(hand, 0, -0.03, 0.03));
      this.th.push(thigh);
      this.kn.push(add(thigh, 0, -0.435, 0));
    }
    const color = track.best ? 0xbf96ff : 0x67efff;
    const light = { color: 0xffffff },
      dark = { color: 0x6fa2c8 };
    this.body = buildScout({
      ...this,
      skinMat: light,
      hairMat: dark,
      jacketMat: light,
      pantsMat: light,
      bootsMat: dark,
      sheathMat: dark,
      scarfMat: { color },
    });
    this.body.material.dispose();
    this.body.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      color,
      depthWrite: false,
      toneMapped: false,
    });
    this.body.visible = true;
    this.body.renderOrder = 10;
    this.body.castShadow = this.body.receiveShadow = false;
    this.ribbon = new Ribbon(group, this.points.length, { color, color2: 0xf4ffff });
    this.roll = 0;
    this.hide();
  }
  hide() {
    this.visible = false;
    this.root.visible = false;
    this.ribbon.hide();
  }
  update(t, dt, player, camera) {
    const track = this.track;
    if (t >= track.time) {
      this.hide();
      return;
    }
    const p = track.sample(t, this.pos, this.pose);
    const separation = Math.min(p.distanceTo(player), p.distanceTo(camera.position));
    const alpha = clamp((separation - 1.4) / 3.2) * clamp((track.time - t) / 0.18);
    if (alpha <= 0.01) {
      this.hide();
      return;
    }
    const root = this.root;
    this.visible = root.visible = true;
    root.position.copy(p);
    this.body.material.opacity = 0.73 * alpha;
    const lead = track.sample(t + 0.11, this.lead).sub(p);
    const back = this.back.subVectors(p, track.sample(t - 0.11, this.points[0]));
    const speed = lead.length() / 0.11;
    if (lead.lengthSq() > 0.0001) {
      const yaw = Math.atan2(lead.x, lead.z);
      const pitch = Math.atan2(lead.y, Math.hypot(lead.x, lead.z));
      const turn = back.normalize().cross(lead.normalize()).y;
      const roll = THREE.MathUtils.clamp(-turn * 0.95 + this.pose.bank * 0.55, -0.96, 0.96);
      this.roll = THREE.MathUtils.damp(this.roll, roll, 12, dt);
      root.rotation.set(-pitch, yaw, this.roll, 'YXZ');
    }
    const { bank, bits } = this.pose;
    const grounded = bits & 1;
    const glide = !grounded && bits & 8;
    const pull = !grounded && bits & 2;
    this.spine.rotation.x = grounded ? 0.16 : 0.35;
    this.head.rotation.x = -this.spine.rotation.x * 0.62;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const stride = Math.sin(t * 13) * side * clamp(speed / 8);
      const inside = bank * side;
      this.th[i].rotation.x = grounded ? -0.85 * stride : -0.46 + 0.23 * side + 0.31 * inside;
      this.kn[i].rotation.x = grounded ? 0.15 + Math.max(0, -stride) : 0.68 + 0.19 * side - 0.26 * inside;
      this.sh[i].rotation.set(
        grounded ? 0.53 * stride : 0.4 - 0.9 * Math.max(0, inside),
        0,
        side * (glide ? 1.44 : pull ? 0.7 : 0.34),
      );
      this.el[i].rotation.x = grounded ? -0.42 : -0.6;
      this.blades[i].rotation.set(glide ? -1.62 : -1.17, 0.19 * side, 0);
    }
    for (let i = 0; i < this.points.length; i++) {
      const tail = t - 0.52 * (1 - taper(i, this.points.length));
      track.sample(Math.max(0, tail), this.points[i]);
    }
    this.ribbon.mat.uniforms.uOpacity.value = alpha;
    this.ribbon.set(this.points, camera.position, width, opacity);
  }
  dispose() {
    this.root.removeFromParent();
    disposeDetail(this.body);
    this.ribbon.mesh.removeFromParent();
    this.ribbon.geo.dispose();
    this.ribbon.mat.dispose();
  }
}
