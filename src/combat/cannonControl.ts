import { GUN, launch, round, travel } from './ballistics.ts';
import { Artillery } from './artillery.ts';
import * as THREE from 'three';
import { clamp } from '../util.js';

const _v = new THREE.Vector3();

export class CannonController {
  game: any;
  trajectory = round();
  target = false;
  shells: Artillery;

  mounted: any;
  reloadT: number;
  nearCannon: any;

  constructor(game: any) {
    this.game = game;
    this.shells = new Artillery(game);
    this.mounted = null;
    this.reloadT = 0;
    this.nearCannon = null;
  }

  reset() {
    this.target = false;
    this.shells.reset();
    this.mounted = null;
    this.reloadT = 0;
    this.nearCannon = null;
  }

  findNearby(): any {
    const p = this.game.player;
    const cannons = this.game.engineers?.cannons || [];
    let best = null;
    let bd = 6.2;
    for (let i = 0; i < cannons.length; i++) {
      const c = cannons[i];
      if (!c.root.visible) continue;
      const d = p.pos.distanceTo(c.pos);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  toggleMount(): boolean {
    if (this.mounted) {
      this.dismount();
      return true;
    }
    const c = this.findNearby();
    if (!c || this.game.player.grabbedBy || this.game.player.dead) return false;
    this.mounted = c;
    c.volleyTarget = c.tracking = null;
    this.game.cam.execT = 0;
    const p = this.game.player;
    for (const h of p.hooks) p.release(h, true);
    p.run?.end();
    p.run?.land();
    p.vel.set(0, 0, 0);
    p.lock = p.aim = null;
    p.charge = p.spin = p.impactT = 0;
    for (const candidate of p.cand) candidate.ok = false;
    p.pos.copy(c.pos).add(_v.set(0, 1.2, -1.6));
    this.game.hud.toast(
      '<span style="font-size:18px;color:#ffe29a">GARRISON CANNON MOUNTED · LMB TO FIRE</span>',
      1.4,
    );
    this.game.audio.bladeSwap();
    return true;
  }

  dismount() {
    if (!this.mounted) return;
    const p = this.game.player;
    p.pos.copy(this.mounted.pos).add(_v.set(0, 2.2, 0));
    p.vel.set(0, 7.5, 0);
    p.grounded = false;
    this.mounted.barrel.rotation.x = 0;
    this.mounted.cd = Math.max(this.mounted.cd, this.reloadT);
    this.mounted.scanIn = 0;
    this.target = false;
    p.aim = null;
    this.mounted = null;
    this.game.hud.toast('<span style="font-size:17px">DISMOUNTED CANNON</span>', 0.8);
  }

  fireManual() {
    if (!this.mounted || this.reloadT > 0) return;
    const g = this.game;
    const c = this.mounted;
    this.reloadT = GUN.reload;
    this.shells.shoot(c, g.cam.forward, true);
  }

  update(dt: number) {
    this.shells.update(dt);
    this.reloadT = Math.max(0, this.reloadT - dt);
    this.nearCannon = this.mounted ? null : this.findNearby();
    if (!this.mounted) return;
    const g = this.game;
    const c = this.mounted;
    const p = g.player;
    if (p.dead || p.grabbedBy) {
      c.barrel.rotation.x = 0;
      this.mounted = null;
      return;
    }
    g.cam.pitch = clamp(g.cam.pitch, GUN.minPitch, GUN.maxPitch);
    g.cam.computeAxes();
    c.yaw = g.cam.yaw;
    c.root.rotation.y = c.yaw;
    c.barrel.rotation.x = -g.cam.pitch;
    launch(this.trajectory, c.pos, g.cam.forward);
    this.target = travel(g.world.col, this.trajectory, GUN.lifetime);
    p.aim = this.target ? this.trajectory.impact : null;
    if (g.input.actionPressed('command')) g.squad.issueCommand();
    p.pos.set(c.pos.x - Math.sin(c.yaw) * 1.45, c.pos.y + 1.35, c.pos.z - Math.cos(c.yaw) * 1.45);
    p.vel.set(0, 0, 0);
    if (g.input.mouse.lPressed) this.fireManual();
    if (g.input.actionPressed('reel')) this.dismount();
  }
}
