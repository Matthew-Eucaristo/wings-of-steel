import * as THREE from 'three';
import { gallery } from './gallery.js';
import { Drill, plateDistance, BULL_RADIUS } from './rangeModel.js';
import { savePrefs } from './util.js';

const el = (id) => document.getElementById(id);
const gold = '#ffd594',
  paper = '#fff6da';
const pad = (n) => String(n).padStart(5, '0');

export class PrecisionRange {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.pending = false;
    this.round = new Drill();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    el('range-play').onclick = () => this.start(false);
    el('range-xr').onclick = () => this.start(true);
    el('range-exit').onclick = () => this.exit();
    el('range-retry').onclick = () => this.reset();
    el('range-ui').addEventListener('pointerdown', (e) => {
      if (!this.active || this.session || e.button !== 0 || e.target !== el('range-ui')) return;
      e.preventDefault();
      const rect = this.game.renderer.domElement.getBoundingClientRect();
      this.pointer.set(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      );
      this.camera.updateWorldMatrix(true, false);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      this.shoot(this.raycaster.ray);
    });
    addEventListener('keydown', (e) => {
      if (!this.active || e.repeat) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.exit();
      }
      if (e.code === 'KeyR' && !this.session) {
        e.preventDefault();
        this.reset();
      }
    });
    this.probe();
    navigator.xr?.addEventListener('devicechange', () => this.probe());
  }
  async probe() {
    let available = false;
    try {
      available = !!(await navigator.xr?.isSessionSupported('immersive-vr'));
    } catch {}
    el('range-xr').disabled = !available;
    if(this.game.prefs.language==='id'){
      el('range-xr').textContent=available?'MASUK VR':'VR TAK TERSEDIA';
      el('range-xr').title=available?'Posisi tetap · Gunakan kontroler yang terlacak':'Memerlukan headset WebXR dan koneksi aman';
      return;
    }
    el('range-xr').textContent = available ? 'ENTER VR' : 'VR UNAVAILABLE';
    el('range-xr').title = available
      ? 'Stationary · Use a tracked controller'
      : 'Requires a WebXR headset and a secure context';
  }
  build() {
    if (this.scene) return;
    Object.assign(this, gallery(this.game.world));
    this.rig = new THREE.Group();
    this.rig.position.y = 1.58;
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.05, 350);
    this.rig.add(this.camera);
    this.scene.add(this.rig);
    this.controllers = [];
    for (let i = 0; i < 2; i++) {
      const controller = this.game.renderer.xr.getController(i);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.002, 1, 6),
        new THREE.MeshBasicMaterial({
          color: i ? 0xffd99e : 0xa7e7ff,
          transparent: true,
          opacity: 0.7,
          depthWrite: false,
        }),
      );
      beam.rotation.x = Math.PI / 2;
      controller.add(beam);
      this.rig.add(controller);
      const ray = new THREE.Ray();
      controller.addEventListener('selectstart', () => {
        if (!this.active || this.session?.visibilityState !== 'visible' || !controller.visible) return;
        this.aim(controller, ray);
        if (this.round.state === 'complete') this.reset();
        else this.shoot(ray);
      });
      this.controllers.push({ controller, beam, ray });
    }
  }
  aim(controller, ray) {
    controller.updateWorldMatrix(true, false);
    ray.origin.setFromMatrixPosition(controller.matrixWorld);
    ray.direction.set(0, 0, -1).transformDirection(controller.matrixWorld);
  }
  async start(immersive) {
    if (this.active || this.pending || this.game.started) return;
    this.pending = true;
    const xr = this.game.renderer.xr;
    let session;
    try {
      el('range-feedback').textContent = '';
      if (immersive) session = await navigator.xr.requestSession('immersive-vr');
      this.game.audio.init();
      this.build();
      if (immersive) {
        xr.enabled = true;
        xr.setFramebufferScaleFactor(0.8);
        // local is head-relative, both for standing and seated players.
        xr.setReferenceSpaceType('local');
        await xr.setSession(session);
        session.addEventListener('end', () => this.close(), { once: true });
      }
      this.session = session;
      this.active = true;
      this.key = immersive ? 'rangeBestXR' : 'rangeBest';
      el('deploy').classList.add('hidden');
      el('range-ui').classList.toggle('hidden', immersive);
      this.reset();
      this.resize();
    } catch (e) {
      if (session) await session.end().catch(() => {});
      this.close();
      if (!immersive) throw e;
      el('range-feedback').textContent = 'VR session unavailable. Check the headset or use Desktop.';
    } finally {
      this.pending = false;
    }
  }
  resize() {
    if (!this.active || this.session) return;
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.max(0.53, 0.66 / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
  }
  reset() {
    this.round.reset();
    this.plate.visible = true;
    this.round.place(this.plate.position);
    this.ping.visible = false;
    this.newBest = false;
    this.feedback = '';
    this.noteTime = 0;
    this.last = '';
    el('range-retry').classList.add('hidden');
  }
  exit() {
    if (this.session) this.session.end().catch(() => this.close());
    else this.close();
  }
  close() {
    this.session = null;
    this.active = false;
    const { renderer, cam } = this.game;
    renderer.xr.enabled = false;
    if (this.camera) {
      this.camera.position.setScalar(0);
      this.camera.quaternion.identity();
      for (const c of this.controllers) c.controller.visible = false;
    }
    this.game.updateScale(true);
    cam.resize();
    el('range-ui').classList.add('hidden');
    el('deploy').classList.remove('hidden');
    el('range-play').focus();
  }
  shoot(ray) {
    const q = this.round;
    if (q.state === 'complete' || document.hidden) return;
    const radial = plateDistance(ray, this.plate.position);
    const points = q.shoot(radial);
    this.game.audio.pistolShot();
    this.noteTime = 0.5;
    if (points) {
      this.ping.position.copy(this.plate.position);
      this.ping.visible = true;
      this.ping.material.color.set(radial <= BULL_RADIUS ? 0xffc563 : 0xfffdf2);
      this.flash = 0.29;
      this.feedback = (radial <= BULL_RADIUS ? 'BULLSEYE' : 'HIT') + '   +' + points;
      this.game.audio.steelClash();
      if (q.run % 4 === 0) this.game.audio.comboSting(q.run);
      q.place(this.plate.position);
    } else this.feedback = 'MISS';
    this.drawSign();
  }
  finish() {
    this.plate.visible = this.ping.visible = false;
    const prefs = this.game.prefs;
    if (this.round.score > (prefs[this.key] || 0)) {
      this.newBest = true;
      prefs[this.key] = this.round.score;
      savePrefs(prefs);
    }
    this.game.audio.fanfare();
    if (!this.session) el('range-retry').classList.remove('hidden');
  }
  drawSign() {
    const q = this.round;
    const stamp = [q.state, q.score, q.shots, q.run, Math.ceil(q.left * 10), this.feedback].join('/');
    if (stamp === this.last) return;
    this.last = stamp;
    const c = this.ctx;
    c.fillStyle = '#161720';
    c.fillRect(0, 0, 1280, 240);
    c.textAlign = 'center';
    const line = (str, size, x, y, color = paper, font = 'Rajdhani') => {
      c.fillStyle = color;
      c.font = '700 ' + size + 'px ' + font + ', sans-serif';
      c.fillText(str, x, y, 1230);
    };
    const best = this.game.prefs[this.key] || 0;
    if (q.state === 'complete') {
      line((this.newBest ? 'NEW RECORD    ' : 'FINAL SCORE    ') + pad(q.score), 64, 640, 75, gold, 'Cinzel');
      line(
        q.hits +
          '/' +
          q.shots +
          '   HITS     ·     ' +
          q.accuracy +
          '%    ACCURACY     ·     ' +
          q.perfect +
          '    BULLSEYES     ·     ' +
          q.longest +
          '    STREAK',
        42,
        640,
        145,
      );
      line(
        this.session
          ? 'TRIGGER TO REPLAY     ·     END SESSION TO EXIT'
          : 'R    RETRY      /      ESC    RETURN      ·      BEST    ' + pad(best),
        38,
        640,
        211,
        gold,
      );
    } else if (q.state === 'ready') {
      line('MARKSMAN TRIAL', 65, 640, 85, gold, 'Cinzel');
      line(
        '30 SECONDS    ·    ' + (this.session ? 'PULL TRIGGER' : 'CLICK THE TARGET') + ' TO START',
        47,
        640,
        153,
      );
      line('BULLSEYE   +150      /      OUTER   +100      /      BEST   ' + pad(best), 38, 640, 212, gold);
    } else {
      line('SCORE', 32, 196, 52, gold);
      line(pad(q.score), 94, 196, 143);
      line('SECONDS', 32, 640, 52, gold);
      line((Math.ceil(q.left * 10) * 0.1).toFixed(1), 94, 640, 143, q.left <= 5 ? '#ff996d' : paper);
      line('STREAK', 32, 1084, 52, gold);
      line(String(q.run) + '   ×' + q.multiplier, 87, 1084, 143);
      line(q.hits + ' / ' + q.shots + '   HITS', 37, 196, 208, gold);
      line(this.feedback || 'MARKSMAN TRIAL', 46, 640, 211, this.feedback === 'MISS' ? '#ff957a' : gold);
      line(q.accuracy + '%  ACCURACY', 37, 1084, 208, gold);
    }
    this.texture.needsUpdate = true;
  }
  frame(dt) {
    if (this.session ? this.session.visibilityState !== 'visible' : document.hidden) {
      this.suspended = true;
      return;
    }
    if (this.suspended) {
      dt = 0;
      this.suspended = false;
    }
    const q = this.round;
    const wasLive = q.state === 'live',
      escaped = q.escaped;
    q.advance(dt);
    if (wasLive && q.state === 'complete') this.finish();
    if (q.escaped !== escaped) {
      this.feedback = 'TOO SLOW';
      this.noteTime = 0.5;
    }
    this.noteTime -= dt;
    if (this.noteTime <= 0) this.feedback = '';
    q.place(this.plate.position);
    this.shade.visible = this.plate.visible;
    const pos = this.plate.position;
    this.shade.position.set(pos.x + pos.y * 0.51, 0.023, pos.z - 0.27 * pos.y);
    this.arc.geometry.setDrawRange(0, 6 * Math.ceil(64 * (1 - q.age / q.lifetime)));
    if (this.ping.visible) {
      this.flash = Math.max(0, this.flash - dt);
      this.ping.visible = this.flash > 0;
      this.ping.material.opacity = this.flash / 0.29;
      this.ping.scale.setScalar(2.33 - 1.33 * this.ping.material.opacity);
    }
    for (const { controller, beam, ray } of this.controllers) {
      if (!this.session || !controller.visible) continue;
      this.aim(controller, ray);
      const dist =
        ray.direction.z < -0.001 ? Math.min(15, (this.plate.position.z - ray.origin.z) / ray.direction.z) : 15;
      beam.position.z = -0.5 * dist;
      beam.scale.y = dist;
    }
    this.drawSign();
    const { renderer, audio } = this.game;
    audio.update(Math.min(dt, 0.05), false);
    renderer.info.reset();
    renderer.render(this.scene, this.camera);
  }
}
