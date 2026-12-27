import { MAX_ELEVATION } from '../bastion/volley.ts';
import { Spring, RECOIL } from '../bastion/spring.ts';
import { GUN, launch, round, travel } from './ballistics.ts';
import { Artillery } from './artillery.ts';
import * as THREE from 'three';
import { clamp } from '../util.js';

const _v = new THREE.Vector3();

export class CannonController {
  game: any;
  trajectory = round();
  target = false;
  spring = new Spring();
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
    this.spring.reset();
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
    this.spring.reset();
    c.volleyTarget = c.tracking = null;
    this.game.cam.execT = 0;
    const p = this.game.player;
    for (const h of p.hooks) p.release(h);
    p.run?.end();
    p.run?.land();
    p.cancelStrike?.();
    p.grounded = true;
    p.platform = null;
    p.vel.set(0, 0, 0);
    p.lock = p.aim = null;
    p.charge = p.spin = p.impactT = 0;
    for (const candidate of p.cand) candidate.ok = false;
    this.seat(c);
    const id = this.game.prefs.language === 'id';
    const trigger = this.game.input.usingPad ? 'X' : id ? 'KLIK KIRI' : 'LMB';
    this.game.hud.toast(
      '<span style="font-size:18px;color:#ffe29a">' +
        (id ? 'MERIAM SIAP  ·  ' : 'GARRISON CANNON  ·  ') +
        trigger +
        (id ? ' TEMBAK' : ' FIRE') +
        '</span>',
      1.4,
    );
    this.game.engineers?.batteries?.entered(c);
    this.game.audio.bladeSwap();
    return true;
  }

  seat(c) {
    const p = this.game.player;
    p.pos.set(c.pos.x - Math.sin(c.yaw) * 2.11, c.pos.y + 0.986, c.pos.z - Math.cos(c.yaw) * 2.11);
    p.vel.set(0, 0, 0);
    p.quat.setFromAxisAngle(_v.set(0, 1, 0), c.yaw);
  }
  dismount(reel = false) {
    if (!this.mounted) return;
    const g = this.game,
      p = g.player;
    const boost = reel && this.spring.take(this.mounted, g.world.col, this.mounted.pos, g.cam.forward);
    this.spring.reset();
    p.pos.copy(this.mounted.pos).add(_v.set(0, 2.2, 0));
    p.vel.set(0, 7.5, 0);
    p.grounded = false;
    this.mounted.barrel.rotation.x = 0;
    this.mounted.cd = Math.max(this.mounted.cd, this.reloadT);
    this.mounted.scanIn = 0;
    this.target = false;
    p.aim = null;
    this.mounted = null;
    if (boost) {
      const { point, kick } = this.spring;
      p.pos.copy(point);
      p.vel.copy(kick);
      p.gas = Math.min(100, p.gas + RECOIL.gas);
      p.invuln = Math.max(p.invuln, 0.34);
      p.wallT = p.vaultTime = p.climbT = p.coyoteT = p.jumpBuffer = p.impactT = p.dashCD = 0;
      p.airTime = 0.15;
      p.slingAnim = 0.48;
      p.slingGold = true;
      p.slingSide = g.cam.forward.x > 0 ? 1 : -1;
      g.vfx.burst(point, kick, 20);
      g.vfx.impactRing(point, _v.set(0, 1, 0), 4.6, 0xffd67e, 0.27);
      g.cam.impactFov = Math.max(3.6, g.cam.impactFov);
      g.cam.shake(0.14);
      g.input.pulse('parry');
      g.audio.jump();
      g.engineers.batteries?.launched();
      g.hud.toast(g.prefs.language === 'id' ? 'LONTARAN MERIAM  ·  +15 GAS' : 'RECOIL LAUNCH  ·  +15 GAS', 1);
    } else {
      g.hud.toast(g.prefs.language === 'id' ? 'TURUN DARI MERIAM' : 'DISMOUNTED CANNON', 0.8);
    }
  }

  fireManual() {
    if (!this.mounted || this.reloadT > 0) return;
    const g = this.game;
    const c = this.mounted;
    this.reloadT = GUN.reload;
    const salvo = g.engineers.batteries?.salvo;
    const axis = salvo?.snap ? salvo.aim : g.cam.forward;
    this.shells.shoot(c, axis, true);
    this.spring.arm(c);
    g.engineers.batteries?.wound(c);
  }

  update(dt: number) {
    this.shells.update(dt);
    this.spring.step(dt);
    this.reloadT = Math.max(0, this.reloadT - dt);
    this.nearCannon = this.mounted ? null : this.findNearby();
    if (!this.mounted) return;
    const g = this.game;
    const c = this.mounted;
    const p = g.player;
    if (p.dead || p.grabbedBy) {
      c.barrel.rotation.x = 0;
      this.mounted = null;
      this.spring.reset();
      this.target = false;
      return;
    }
    const salvo = g.engineers?.batteries?.salvo;
    g.cam.pitch = clamp(g.cam.pitch, GUN.minPitch, salvo ? MAX_ELEVATION : GUN.maxPitch);
    g.cam.computeAxes();
    salvo?.sight(c, g.cam.forward, this.reloadT <= 0);
    c.yaw = g.cam.yaw;
    c.root.rotation.y = c.yaw;
    c.barrel.rotation.x = -g.cam.pitch;
    launch(this.trajectory, c.pos, g.cam.forward);
    this.target = travel(g.world.col, this.trajectory, GUN.lifetime);
    p.aim = this.target ? this.trajectory.impact : null;
    if (g.input.actionPressed('command')) g.squad.issueCommand();
    this.seat(c);
    if (g.input.mouse.lPressed) this.fireManual();
    if (g.input.actionPressed('reel')) this.dismount(true);
  }
}
