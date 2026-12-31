import * as THREE from 'three';
import { damp, mulberry32 } from './util.js';

// Paint once at a fixed resolution. The in-world key and rim lights stay still
// as the character turns. No world, shadow cascades or weather passes here.
function backdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1280;
  const c = canvas.getContext('2d');
  const rng = mulberry32(287);
  const halo = c.createRadialGradient(736, 542, 18, 736, 550, 1170);
  halo.addColorStop(0, '#637582');
  halo.addColorStop(0.34, '#2f404f');
  halo.addColorStop(0.7, '#141e2a');
  halo.addColorStop(1, '#090e15');
  c.fillStyle = halo;
  c.fillRect(0, 0, 2048, 1280);
  c.save();
  c.translate(736, 542);
  c.strokeStyle = '#ebc68951';
  c.lineWidth = 1.25;
  const tau = Math.PI * 2;
  for (const r of [354, 366, 405, 410, 474, 646]) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
  for (let i = 0; i < 160; i++) {
    c.save();
    c.rotate((tau * i) / 160);
    c.beginPath();
    c.moveTo(0, 368);
    c.lineTo(0, i % 10 === 0 ? 403 : i % 2 === 0 ? 380 : 376);
    c.stroke();
    if (i % 10 === 0) {
      c.beginPath();
      c.moveTo(-6, 415);
      c.lineTo(0, i % 20 === 0 ? 468 : 444);
      c.lineTo(6, 415);
      c.stroke();
    }
    c.restore();
  }
  c.strokeStyle = '#f8cb8028';
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.moveTo(-49, 120);
    c.lineTo(0, 353);
    c.lineTo(49, 120);
    c.stroke();
  }
  c.restore();
  for (let i = 0; i < 4700; i++) {
    c.fillStyle = i % 3 ? '#d8aa6e27' : '#d6e9ff1c';
    c.fillRect(2048 * rng(), 1280 * rng(), 3 * rng(), 3 * rng());
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.9)');
  g.addColorStop(0.45, 'rgba(0,0,0,.48)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export class Wardrobe {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.background = backdrop();
    this.scene.environment = game.scene.environment;
    this.scene.environmentIntensity = 0.61;
    const light = (x, y, z, color, power) => {
      const l = new THREE.DirectionalLight(color, power);
      l.position.set(x, y, z);
      this.scene.add(l);
    };
    this.scene.add(new THREE.HemisphereLight(0xffefdb, 0x7d8da4, 0.95));
    light(3, 4, 4, 0xffdeb8, 2.3);
    light(-4, 1.6, 1, 0xbddeff, 1.05);
    light(-3, 3, -4, 0xffb76c, 4);
    light(1, 1, -3, 0x91c4ff, 1.85);
    const foot = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.32),
      new THREE.MeshBasicMaterial({ map: shadow(), transparent: true, depthWrite: false }),
    );
    foot.position.y = -0.934;
    foot.rotation.x = -Math.PI / 2;
    this.scene.add(foot);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.653, 0.656, 88),
      new THREE.MeshBasicMaterial({
        color: 0xcda664,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.935;
    this.scene.add(ring);
    this.rotation = new THREE.Quaternion();
    this.zero = new THREE.Vector3();
    this.axis = new THREE.Vector3(0, 1, 0);
    this.focus = new THREE.Vector3();
    this.state = { showcase: true, vel: this.zero, blade: 100, spears: 2 };
  }
  enter() {
    const { cam, player, post } = this.game;
    this.zoom = cam.wardrobeZoom;
    cam.customizing = true;
    player.model.setVisible(true);
    player.model.capeInit = false;
    player.model.hideCape = false;
    this.scene.add(player.model.root, player.model.cape);
    this.previousScene = post.worldPass.scene;
    post.worldPass.scene = this.scene;
    // The portrait stage has no world depth for reprojection.
    post.configure(this.game.prefs, this.game.prefs.quality);
    for (const key of ['uSpeed', 'uHurt', 'uFlash', 'uImpact', 'uBlood']) post.u[key].value = 0;
    // Settle the fabric and the pose on the first visit and after a battle.
    for (let i = 0; i < 22; i++) this.update(1 / 60);
  }
  update(dt) {
    const { cam, player } = this.game;
    this.zoom = damp(this.zoom, cam.wardrobeZoom, 14, dt);
    const s = THREE.MathUtils.smoothstep(this.zoom, 1.08, 3.45);
    const c = cam.camera;
    const w = innerWidth,
      h = Math.max(1, innerHeight);
    c.near = 0.05;
    c.fov = 33 + s * 10;
    c.position.set(0, 0.87 - 0.62 * s, this.zoom + 0.56 * s);
    this.focus.set(0, 0.734 - 0.747 * s, 0);
    c.lookAt(this.focus);
    // Keep the full character and angled twin blades framed cleanly inside
    // the left showcase stage on both 1280x800 and 1440x900 viewports.
    const offset = Math.min(0.2, Math.max(0.13, 210 / w));
    c.setViewOffset(w, h, w * offset, 0, w, h);
    this.rotation.setFromAxisAngle(this.axis, -cam.wardrobeAngle);
    player.model.update(dt, this.zero, this.rotation, this.state);
  }
  leave() {
    const { cam, player, post, scene, prefs } = this.game;
    if (!cam.customizing) return;
    cam.customizing = false;
    scene.add(player.model.root, player.model.cape);
    player.model.capeInit = false;
    post.worldPass.scene = this.previousScene;
    post.configure(prefs, prefs.quality);
    cam.camera.clearViewOffset();
    cam.camera.near = 0.1;
    cam.camera.fov = cam.fov;
    cam.camera.updateProjectionMatrix();
  }
}
