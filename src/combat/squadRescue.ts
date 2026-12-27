import { MathUtils, Quaternion, Vector3 } from 'three';
import { clearPassage, type Wingman } from '../physics/wingman.ts';
import { buttonName } from '../input/prompts.js';

const direction = new Vector3(),
  up = new Vector3(0, 1, 0),
  upright = new Quaternion(),
  origin = new Vector3();
const distress = ['renoDown', 'miraDown', 'lineGone'];
export const RESCUE = Object.freeze({ onFoot: 8.5, reach: 54, limit: 68, timeout: 32, aim: 0.86, shot: 143 });

type Casualty = {
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  flight: Wingman;
  idx: number;
  name: string;
  hp: number;
  downed: boolean;
  bleedT: number;
  reviveProg: number;
  hitCd: number;
  flareT: number;
  tether: boolean;
  paid: number;
  landed: boolean;
  kneel: number;
  status: string;
};

export function initSquadVitals(member: Casualty) {
  member.hp = 100;
  member.downed = member.tether = member.landed = false;
  member.bleedT = member.reviveProg = member.hitCd = member.flareT = member.paid = member.kneel = 0;
}

export function damageSquadMember(game, member, dmg: number) {
  if (member.downed || member.hitCd > 0 || !(dmg > 0)) return;
  member.hp = Math.max(0, member.hp - dmg);
  member.hitCd = 1.6;
  if (member.hp > 0) return;
  member.downed = true;
  member.bleedT = RESCUE.timeout;
  member.landed = member.tether = false;
  member.paid = member.flareT = member.kneel = member.reviveProg = 0;
  member.flight.release(member);
  member.contact.reset();
  member.vel.multiplyScalar(0.24);
  member.vel.y = Math.min(1, member.vel.y);
  member.slashT = -1;
  member.trailLen = 0;
  member.target = member.legTarget = null;
  member.cable.hide();
  member.trail.hide();
  member.status = 'DOWNED!';
  member.flareT = 4.5;
  game.vfx.signalFlare(member.pos, 'gold');
  game.audio.alarm();
  game.squad.report(distress[member.idx], true);
  const key = buttonName(game, 'interact');
  game.hud.radio(
    game.prefs.language === 'id'
      ? `${member.name.toUpperCase()} JATUH · Bidik suar emas, lalu tekan [${key}] untuk menariknya!`
      : `${member.name.toUpperCase()} DOWN · Aim at the gold flare and press [${key}] to tow!`,
  );
}

function reachable(g, m: Casualty) {
  const p = g.player;
  return !p.dead && !p.grabbedBy && !g.cannon.mounted && clearPassage(g.world.col, p.pos, m.pos);
}

// The prompt and the B/R3 press share exactly the same test, including
// which pilot gets the single rescue line when two flares overlap.
export function closestCasualty(g, team: Casualty[]) {
  let best = -Infinity,
    picked: Casualty = null;
  if (g.player.dead || g.cannon.mounted || g.player.grabbedBy) return null;
  for (const m of team) {
    if (!m.downed) continue;
    if (m.tether) return m;
    const d = direction.subVectors(m.pos, g.player.pos).length();
    if (d > RESCUE.reach) continue;
    const camera = g.cam.camera;
    direction.subVectors(m.pos, camera.position).normalize();
    const dot = direction.dot(g.cam.forward);
    const score = d <= RESCUE.onFoot ? 2 - d * 0.047 : dot - d * 0.003;
    if (score <= best || (d > RESCUE.onFoot && dot < RESCUE.aim) || !reachable(g, m)) continue;
    best = score;
    picked = m;
  }
  return picked;
}

export function attachRescue(g, team: Casualty[]) {
  const m = closestCasualty(g, team);
  if (!m) return false;
  if (!m.tether) {
    m.tether = true;
    m.paid = 0;
    g.audio.hookFire();
    g.input.pulse('latch');
  }
  return true;
}

function aid(game, m: Casualty, dt: number) {
  const p = game.player,
    d = direction.subVectors(p.pos, m.pos).length();
  const clear = d <= RESCUE.limit && reachable(game, m);
  if (!clear) m.tether = false;
  if (m.tether) {
    const flying = m.paid < d;
    m.paid += RESCUE.shot * dt;
    if (flying && m.paid >= d) game.audio.hookHit(m.pos, false);
    if (m.paid >= d && d > 2.7) {
      // Ease the patient out of the fall before starting the pull.
      // Clear the roof before committing to horizontal travel.
      const speed = Math.max(6, Math.min(49, (d - 1.85) * 4.9 + Math.max(0, p.vel.dot(direction) / d)));
      direction.multiplyScalar(speed / d);
      if (m.landed) direction.y = Math.max(7, direction.y);
      if (d > 8) direction.y += 3.8;
      m.vel.lerp(direction, 1 - Math.exp(-10 * dt));
    }
  }
  if (!m.tether || m.paid < d || d <= 2.7) {
    const drag = Math.exp(-(m.landed ? 14 : 1.5) * dt);
    m.vel.x *= drag;
    m.vel.z *= drag;
    m.vel.y = Math.max(-19, m.vel.y - 28 * dt);
  }
  m.landed = m.flight.move(game.world.col, m.pos, m.vel, dt, 0.91);
  m.kneel = MathUtils.damp(m.kneel, m.landed ? 1 : 0, 14, dt);
  if (clear && p.pos.distanceToSquared(m.pos) < RESCUE.onFoot ** 2 && reachable(game, m)) {
    const fast = m.tether || game.input.action('interact');
    m.reviveProg += dt * (fast ? 1.72 : 0.72);
    m.status = 'REVIVING ' + Math.min(100, Math.round(m.reviveProg * 100)) + '%';
  } else {
    m.reviveProg = Math.max(0, m.reviveProg - dt * 0.2);
    m.status = m.tether ? 'WINCHING' : 'DOWNED ' + Math.ceil(m.bleedT) + 's';
  }
}
function release(g, m, home = false) {
  const id = g.prefs.language === 'id';
  m.downed = m.tether = m.landed = false;
  m.hp = home ? 55 : 85;
  m.hitCd = 3;
  m.reviveProg = m.kneel = m.paid = m.bleedT = 0;
  m.attackCD = 0.6;
  m.cable.hide();
  m.trail.hide();
  m.quat.copy(upright);
  if (home) {
    m.pos.copy(g.world.getArenaSpawn?.(g.arena) ?? g.world.playerSpawn);
    m.vel.set(0, 0, 0);
    m.model.capeInit = false;
    m.status = 'REDEPLOYING';
    if (m.idx === 2) g.squad.report('daxHome');
  } else {
    m.vel.copy(g.player.vel).multiplyScalar(0.42);
    m.vel.y = Math.max(8, m.vel.y);
    m.status = 'FORMATION';
    g.audio.reviveChime();
    g.input.pulse('evade');
    g.vfx.impactRing(m.pos, up, 4.5, 0x6dffb3, 0.25);
    g.hud.pop(m.pos, id ? 'SELAMAT!' : 'REVIVED!', 'small');
    if (m.idx === 2) g.squad.report('daxUp', true);
  }
  const text = home
    ? id
      ? 'Kembali dari markas. Menyusul!'
      : 'Patched up at headquarters. On my way!'
    : id
      ? 'Bisa terbang lagi. Terima kasih, Komandan!'
      : 'Back in the sky. Thanks, Commander!';
  g.hud.radio(m.name.toUpperCase() + ' · ' + text);
}

function drawTow(g, m) {
  if (!m.tether) {
    m.cable.hide();
    return;
  }
  const from = g.player.model.gearPos(1, origin);
  if (!clearPassage(g.world.col, from, m.pos)) {
    m.cable.hide();
    return;
  }
  const pts = m.cablePts;
  const s = Math.min(1, m.paid / Math.max(0.01, m.pos.distanceTo(from)));
  for (let k = 0; k < pts.length; k++) pts[k].lerpVectors(from, m.pos, (s * k) / (pts.length - 1));
  const u = m.cable.mat.uniforms;
  u.uColor.value.setRGB(1.61, 0.93, 0.26);
  u.uColor2.value.setRGB(0.19, 0.086, 0.012);
  u.uPhase.value = (m.bleedT * 2) % 1;
  u.uTravel.value = m.pos.distanceTo(from);
  u.uTaut.value = 1;
  m.cable.set(pts, g.cam.camera.position, 0.084, 0.99);
}
export function updateDownedMember(game, member, dt: number): boolean {
  if (!member.downed) {
    member.hitCd = Math.max(0, member.hitCd - dt);
    if (member.hp < 100 && member.hitCd <= 0) member.hp = Math.min(100, member.hp + dt * 2.2);
    return false;
  }
  member.bleedT = Math.max(0, member.bleedT - dt);
  member.flareT -= dt;
  if (member.flareT <= 0) {
    member.flareT = 4.5;
    game.vfx.signalFlare(member.pos, 'gold');
  }
  aid(game, member, dt);
  if (member.reviveProg >= 1) release(game, member);
  else if (member.bleedT <= 0) release(game, member, true);
  else drawTow(game, member);
  member.quat.slerp(upright, 1 - Math.exp(-9 * dt));
  member.model.update(dt, member.pos, member.quat, {
    camera: game.cam.camera,
    quality: game.prefs.quality,
    grounded: member.landed,
    kneel: member.kneel,
    speed: 0,
    vel: member.vel,
    hooked: member.tether,
    spin: false,
    slashT: -1,
    grabbed: false,
    fp: false,
    spears: 0,
    blade: 100,
  });
  return true;
}
