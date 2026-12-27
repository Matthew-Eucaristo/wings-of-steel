import { Ribbon } from '../particles.js';
import { Vector3 } from 'three';
const v = () => new Vector3();

export function line(g, color, steel = false) {
  const mesh = new Ribbon(g.scene, 10, {
    color,
    color2: 0xfff9b5,
    steel,
    opacity: 1,
    additive: !steel,
    fog: g.scene.fog,
  });
  mesh.points = Array.from({ length: 10 }, () => v());
  mesh.mesh.visible = false;
  return mesh;
}
export function draw(r, g, a, b, width, bend = 0, alpha = 1) {
  r.mesh.visible = true;
  for (let i = 0; i < r.points.length; i++) {
    const u = i / (r.points.length - 1);
    const p = r.points[i].lerpVectors(a, b, u);
    p.y += bend * 4 * u * (1 - u);
  }
  r.set(r.points, g.cam.camera.position, width, alpha);
}

export class Escort {
  constructor(game) {
    this.game = game;
  }
  get id() {
    return this.game.prefs.language === 'id';
  }
  say(key, priority = false) {
    if (this.announced.has(key)) return;
    const voice = this.game.audio.dialogue;
    voice.say(key, priority);
    if (voice.key === key) this.announced.add(key);
  }
  begin(phase = 1) {
    const g = this.game;
    this.delivered = false;
    this.placePilot();
    this.launch(phase);
    const a = this.target.nape.c,
      p = g.player.pos;
    g.cam.yaw = Math.atan2(a.x - p.x, a.z - p.z);
    g.cam.pitch = Math.atan2(a.y - p.y, Math.hypot(a.x - p.x, a.z - p.z));
    g.cam.computeAxes();
    g.cam.target.copy(p);
    g.waveT = 1.7;
    g._waveDone = false;
  }
  supply() {
    const p = this.game.player;
    if (this.supplyT <= 0) {
      const needed = p.gas < 90 || p.blade < 93 || p.hp < 94 || p.spears < p.maxSpears;
      p.gas = 100;
      p.gasCylinders = p.maxCylinders;
      p.blade = 100;
      p.bladeSets = Math.max(p.bladeSets, 3);
      p.spears = p.maxSpears;
      p.pistols.reserveMags = Math.max(5, p.pistols.reserveMags);
      p.hp = Math.min(100, p.hp + 25);
      p.treat();
      p.gasReload = 0;
      this.supplyT = 3.25;
      if (needed) this.game.audio.positive?.();
    }
  }
}
