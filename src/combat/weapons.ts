import * as THREE from 'three';
import { rayPeer } from '../net/protocol.js';
import { clamp } from '../util.js';
import { createRayHit } from '../collision.js';
import { VFX_COLORS } from '../vfx.js';

const _dir = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _v = new THREE.Vector3();
const _gunHit = createRayHit();

export interface PistolState {
  ammo: number;
  maxAmmo: number;
  reserveMags: number;
  interval: number;
  reloadTime: number;
  fireCd: number;
  reloadT: number;
  side: number;
  muzzleFlashT: number;
}

export function createPistolState(maxAmmo = 12, reserveMags = 8): PistolState {
  return {
    ammo: maxAmmo,
    maxAmmo,
    reserveMags,
    interval: .16,
    reloadTime: .72,
    fireCd: 0,
    reloadT: 0,
    side: 1,
    muzzleFlashT: 0,
  };
}

export function updatePistols(player: any, dt: number) {
  const st: PistolState = player.pistols;
  if (!st) return;
  st.fireCd = Math.max(0, st.fireCd - dt);
  st.muzzleFlashT = Math.max(0, st.muzzleFlashT - dt);
  if (st.reloadT > 0) {
    st.reloadT = Math.max(0,st.reloadT-dt);
    if (st.reloadT <= 0) {
      st.ammo = st.maxAmmo;
      st.reserveMags = Math.max(0, st.reserveMags - 1);
      player.game.audio.bladeSwap();
      player.game.hud.toast('<span style="font-size:17px">MAGAZINES LOCKED</span>', 0.65);
    }
  }
}

export function reloadPistols(player: any) {
  const st: PistolState = player.pistols;
  if (!st || st.reloadT > 0 || st.ammo >= st.maxAmmo) return;
  if (st.reserveMags <= 0 && player.game.mode !== 'training') {
    if (st.fireCd > 0) return;
    st.fireCd = .7;
    player.game.hud.toast('<span style="font-size:17px">OUT OF AMMO — Visit a Supply Depot</span>', 1.0);
    player.game.audio.click();
    return;
  }
  st.reloadT = st.reloadTime;
  player.model.triggerReloadAnim();
  player.game.audio.click();
  player.game.hud.toast('<span style="font-size:17px">RELOADING PISTOLS…</span>', st.reloadTime);
}

export function firePistolShot(player: any) {
  const g = player.game;
  const st: PistolState = player.pistols;
  if (!st || st.fireCd > 0 || st.reloadT > 0) return;
  if (st.ammo <= 0) {
    reloadPistols(player);
    return;
  }
  st.ammo--;
  st.fireCd = st.interval;
  st.side = -st.side;
  st.muzzleFlashT = 0.08;


  const cam = g.cam.camera;
  cam.getWorldDirection(_dir);
  if (!player.precision && !player.aim?.collider?.curfew && player.lock?.alive && player.pos.distanceTo(player.lock.nape.c) < 88) {
    _v.subVectors(player.lock.nape.c, cam.position).normalize();
    if (_v.dot(_dir) > 0.9) _dir.lerp(_v, 0.55).normalize();
  }

  const pistol = player.model.firearms[st.side > 0 ? 1 : 0];
  const muzzle = _pt.set(0,.128,-.413).applyMatrix4(pistol.matrixWorld);
  if (g.cam.isFP()) {
    muzzle.copy(cam.position).addScaledVector(_dir, 0.85).addScaledVector(g.cam.right, st.side * 0.24);
    muzzle.y -= 0.14;
  }
  g.vfx.flash(muzzle, 1.35, VFX_COLORS.SPARK);
  g.vfx.sparks(muzzle, 5);
  g.audio.pistolShot?.(muzzle);
  g.cam.shake(0.065);
  g.cam.impactFov = Math.max(g.cam.impactFov, 0.75);
  player.vel.addScaledVector(_dir, -1.2);

  const range = 145;
  const hit = g.world.col.raycast(cam.position, _dir, range, { dynamics: true, inflate: player.precision ? 1 : 1.35 }, _gunHit);
  const duelHit = g.net?.dueling ? rayPeer(g.net.peers,cam.position,_dir,hit?.t ?? range) : null;
  if (duelHit) {
    const to = _v.copy(cam.position).addScaledVector(_dir,duelHit.distance);
    g.vfx.bulletTracer(muzzle,to);
    g.net.sendPvpHit(duelHit.peer,_dir,'pistol');
    g.vfx.sparks(to,8);
  } else g.vfx.bulletTracer(muzzle,hit ? hit.point : _v.copy(cam.position).addScaledVector(_dir,range));

  if (duelHit) {
    g.audio.steelClash(duelHit.peer.pos);
  } else if (hit?.collider?.owner) {
    const t = hit.collider.owner;
    if (!t.alive) {
      if (st.ammo===0) reloadPistols(player);
      return;
    }
    const part = hit.collider.part || 'torso';
    const napeDist = hit.point.distanceTo(t.nape.c);
    const isNape = part === 'nape' || (player.precision
      ? (part === 'neck' || part === 'torso') && napeDist < t.nape.r
      : napeDist < t.nape.r * 1.45);
    const speedBonus = clamp(player.speed * 2.8, 0, 120);
    const baseDmg = Math.round(((isNape ? 165 : 115) + speedBonus) * player.mods.damageBonus);
    const r = t.hit(isNape ? 'nape' : part, baseDmg, hit.point.clone(), _dir, hit.collider.side || 0, { heavy: player.speed > 26, pistol: true });
    const run = player.run;
    if (r.result === 'kill' && isNape && !player.grounded && run?.target === t && run.ready) {
      player.exitStrike(t, run.side, player.speed, run.sweet, run.sweet);
    }
    g.onStrike(t, r.result, r.armorDmg || r.dealt || baseDmg, hit.point.clone(), 'pistol');
  } else if (hit?.collider?.curfew) {
    if (!g.world.curfew.strike(hit.point)) g.vfx.sparks(hit.point, 8);
  } else if (hit?.collider?.crystal) {
    g.shifters.forge.fracture(hit.collider.crystal,hit.point);
  } else if (hit?.collider?.house) {
    g.world.damageHouse(hit.collider.house, hit.point, _dir, 24);
    g.vfx.sparks(hit.point, 8);
    g.vfx.dust(hit.point, 1.5, 4);
  } else if (hit) {
    g.vfx.sparks(hit.point, 7);
    g.vfx.dust(hit.point, 1.2, 3);
  }

  if (st.ammo === 0 && (st.reserveMags > 0 || g.mode === 'training')) reloadPistols(player);
}
