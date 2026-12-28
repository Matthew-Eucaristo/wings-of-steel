import { climbVelocity } from './campaign/climb.js';
import { impactDamage, pump } from './campaign/rules.js';
import { CLOSE, CutPose, edgeRange, followNeck, inFlank } from './combat/contact.ts';
import { Swing, SLING, slingLaunch, driveSpeed } from './physics/slingshot.ts';
import { WallTurn } from './physics/wall-turn.ts';
import { CablePath } from './physics/cable.ts';
import { exposed, pickCut, reachable } from './combat/precision.ts';
import { LUNGE, lungeReach, lungeSpeed } from './combat/approach.ts';
import { AttackRun, ORBIT, bladeAccess, clearLine, clearance, chooseFlank, flyThrough, kickAway, nextLine, rearAngle, steerOrbit } from './physics/orbit.ts';
import { blockAt } from './ramparts.js';
import { healthy, bruise, recover, location, strideFactor, gasFactor, cableFactor } from './combat/trauma.ts';
import { sidestep } from './combat/evade.ts';
import { probeLedge, supportingAnchor, nearCable, vaultState, steerVault, vaultVelocity, wallCatch } from './physics/vault.ts';
import { returnForce, TOWN_R } from './field.js';
import * as THREE from 'three';
import { SPEAR, intercept, guide } from './combat/guidance.ts';
import { substeps, airDrag } from './physics/integration.ts';
import { PlayerModel } from './playerModel.js';
import { VFX_COLORS } from './vfx.js';
import { createRayHit } from './collision.js';
import { clamp, damp, closestPointOnSegment } from './util.js';
import { BOSS_HIT_CAP } from './titan.js';
import { createPistolState, updatePistols, reloadPistols, firePistolShot } from './combat/weapons.ts';
import { createParkourState, updateParkour, tryLandingRoll } from './physics/parkour.ts';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _n = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _dmgDir = new THREE.Vector3(), _dmgBack = new THREE.Vector3();
const _probeDir = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const near = [];

const _aimRayHit = createRayHit();
const _fleshRayHit = createRayHit();
const _wallRayHit = createRayHit();
const _sideRayHit = createRayHit();
const _sightRayHit = createRayHit();
const _spearRayHit = createRayHit();


const PROBE_OFFSETS = [
  [0.11, 0.07],
  [0.23, 0.12],
  [0.36, 0.06],
  [0.05, 0.02],
  [0.18, -0.04],
];
// Only widen the search when the regular fan misses. A pilot looking down
// an empty street can still catch a high boom, mast or overhanging cornice.
const HIGH_PROBES = [
  [.27,.205], [.21,.158], [.56,.13], [.32,.31], [.075,.26], [.45,.235],
];

const CLASSES = {
  light: { style: 'blades', cylinders: 2, blades: 4, spears: 2, speed: 1.12, steer: 1.2, thrust: 1.1, damage: 1.15 },
  balanced: { style: 'blades', cylinders: 4, blades: 6, spears: 3, speed: 1.0, steer: 1.05, thrust: 1.0, damage: 1.05 },
  gunslinger: { style: 'pistols', cylinders: 3, blades: 6, spears: 2, speed: 1.1, steer: 1.16, thrust: 1.08, damage: 1.1 },
  heavy: { style: 'siege', cylinders: 6, blades: 8, spears: 5, speed: 0.9, steer: 0.92, thrust: 0.95, damage: 1.0 },
};

export const TUNE = {
  gravity: 20.5,
  hookRange: 175,
  hookSpeed: 310,
  reelAccel: 58,
  reelMax: 52,
  swingPull: 22,
  swingPump: 13.5,
  boostRate: 0.62,
  boostFloor: 1.4,
  boostCap: 56,
  airSteer: 7.2,
  swingSteer: 26,
  runSpeed: 10.5,
  jump: 9.6,
  radius: 0.42,
  slashTime: 0.34,
  reach: 3.2,
  execRange: 28,
  lungeAssist: LUNGE.assist,
};

class Hook {
  constructor(side) {
    this.side = side;
    this.tip = new THREE.Vector3();
    this.path = new CablePath();
    this.swing = new Swing();
    this.target = new THREE.Vector3();
    this.local = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.swing.reset();
    this.wing = this.forearm = -1;
    this.retry = 0;
    this.path.clear();
    this.scrapeCD = 0;
    this.state = 'none';
    this.joint = null;
    this.owner = null;
    this.house = this.winch = this.eye = null;
    this.curfew = false;
    this.avenue = 0;
    this.len = 0;
    this.t = 0;
    this.tension = 0;
    this.cool = false;
  }
}

export class Player {
  constructor(game, appearance) {
    this.game = game;
    this.model = new PlayerModel(game.scene, appearance);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.hooks = [new Hook(-1), new Hook(1)];
    this.cand = [
      { ok: false, point: new THREE.Vector3(), collider: null, surface: 'stone', lockOwner: null },
      { ok: false, point: new THREE.Vector3(), collider: null, surface: 'stone', lockOwner: null },
    ];
    this.spearShots = [];
    this.groundN = new THREE.Vector3(0, 1, 0);
    this.platform = null;
    this.slashHits = new Set();
    this.contact = new CutPose();
    this.vPrev = new THREE.Vector3();
    this.accS = new THREE.Vector3();
    this.impactN = new THREE.Vector3(0, 1, 0);
    this.wallN = new THREE.Vector3(0, 0, 1);
    this.hookMode = 'auto';
    this.reset();
  }

  reset() {
    const g = this.game;
    for (const s of this.spearShots) g.scene.remove(s.mesh);
    this.spearShots.length = 0;
    this.platform=null;
    for (const h of this.hooks) h.reset();
    this.pos.copy(g.world.getArenaSpawn ? g.world.getArenaSpawn(g.arena) : g.world.playerSpawn);
    this.vel.set(0, 0, 0);
    this.vPrev.set(0, 0, 0);
    this.accS.set(0, 0, 0);
    this.quat.identity();
    this.grounded = false;
    this.groundN.set(0, 1, 0);
    this.groundSurface='stone';
    this.hp = 100;
    this.injuries = healthy();
    this.gas = 100;
    this.blade = 100;
    this.dead = false;
    this.slashT = -1;
    this.precision = false;
    this.cutPart = this.nearPart = null;
    this.slashHits.clear();
    this.spin = 0;
    this.charge = 0;
    this.dashCD = 0;
    this.invuln = 0;
    this.hurtAgo = 10;
    this.grabbedBy = null;
    this.struggle = 0;
    this.gasOn = false;
    this.reeling = false;
    this.gasSide = 0;
    this.braking = false;
    this.diving = false;
    this.wallRun = false;
    this.climbing = false;
    this.wallT = 0;
    this.climbT = 0;
    this.mantleCD = 0;
    this.vaultTime = this.towerKick = 0;
    this.vault = vaultState();
    this.wallTurn = new WallTurn();
    this.impactT = 0;
    this.coyoteT = 0;
    this.jumpBuffer = 0;
    this.slashBuffer = 0;
    this.spearCd = 0;
    this.spearRegenT = 0;
    this.autoCycleT = 0;
    this.slingCD = this.slingAnim = this.slingSide = this.slingDelta = 0;
    this.slingGold = false;
    this.swingBank = 0;
    this.execTarget = null;
    this.contact.reset();
    this.cutRear = 0;
    this.cutHeading = 0;
    this.execLungeT = 0;
    this.lungeSpeed = 0;
    this.canExecute = false;
    this.speed = 0;
    this.aim = null;
    this.lock = null;
    this.combo = 0;
    this.comboT = 0;
    this.airTime = 0;
    this.strikeSpeed = 0;
    this.lungeFrom = -1;
    this.run = new AttackRun();
    this.smoothLat = 0;
    this.smoothFwd = 0;
    this.pistols = createPistolState(12, 8);
    this.parkour = createParkourState();
    this.mods = {
      bladeSaver: 1,
      gasSaver: 1,
      cylinderBonus: 0,
      thrustBonus: 1,
      hookSpeedBonus: 1,
      hookRangeBonus: 0,
      damageBonus: 1,
      maxSpearBonus: 0,
      spinRateBonus: 1,
      regenBonus: 1,
      execRangeBonus: 0,
    };
    this.execLethal = false;
    this.execNeedSpeed = 0;
    this.model.resetPose();
    this.model.setVisible(true);
    this.applyClass(g.playerClass || 'balanced', true);
  }

  applyClass(name, refill = false) {
    this.className = CLASSES[name] ? name : 'balanced';
    this.classDef = CLASSES[this.className];
    this.combatStyle = this.classDef.style || 'blades';
    if (refill) {
      this.gas = 100;
      this.blade = 100;
      this.gasCylinders = this.maxCylinders;
      this.bladeSets = this.classDef.blades;
      this.spears = this.classDef.spears + (this.mods?.maxSpearBonus || 0);
      this.gasReload = 0;
      this.spearRegenT = 0;
      this.pistols = createPistolState(12, 8);
    }
  }

  get maxCylinders() { return this.classDef.cylinders + (this.mods?.cylinderBonus || 0); }
  get maxSpears() { return this.game.engineers?.trial?.bladesOnly ? 0 : this.classDef.spears + (this.mods?.maxSpearBonus || 0); }
  get maxRange() { return TUNE.hookRange + this.mods.hookRangeBonus; }
  get execRange() { return TUNE.execRange + this.mods.execRangeBonus; }

  strikeRadius(t) {
    return lungeReach(t,this.pos,this.vel,TUNE.reach,this.mods.execRangeBonus,this.execRange);
  }

  napeDamage(t, speed, spin) {
    _dmgDir.subVectors(t.nape.c, this.pos).setY(0.3).normalize();
    _dmgBack.set(-Math.sin(t.heading), 0, -Math.cos(t.heading));
    const angle = clamp(-_dmgDir.dot(_dmgBack) * 0.5 + 0.5, 0, 1);
    const mult = (spin ? 1.7 : 1) * (0.85 + angle * 0.45) * this.classDef.damage * this.mods.damageBonus;
    return { dmg: Math.round((160 + speed * speed * 0.62 + speed * 8) * mult), mult };
  }

  strikeSpeedFor(relV) {
    return this.lungeFrom >= 0 ? Math.min(relV, this.lungeFrom + TUNE.lungeAssist) : relV;
  }

  predictExecution(t) {
    const speed = this.lungeFrom >= 0
      ? this.strikeSpeedFor(this.speed)
      : Math.min(lungeSpeed(this.speed,this.mods.execRangeBonus), this.speed + TUNE.lungeAssist);
    const { dmg, mult } = this.napeDamage(t, speed, this.spin > 0);
    const dealt = t.isBoss ? Math.min(dmg, Math.round(t.napeHP * (t.limit ?? BOSS_HIT_CAP))) : dmg;
    this.execLethal = dealt >= t.hp;
    if (this.execLethal || t.isBoss) { this.execNeedSpeed = 0; return; }
    const c = 160 - t.hp / mult;
    const v = (-8 + Math.sqrt(Math.max(0, 64 - 4 * 0.62 * c))) / (2 * 0.62);
    this.execNeedSpeed = Math.ceil(Math.max(0, v - TUNE.lungeAssist));
  }
  get hooked() { return this.hooks[0].state === 'attached' || this.hooks[1].state === 'attached'; }
  get attachedCount() { return (this.hooks[0].state === 'attached' ? 1 : 0) + (this.hooks[1].state === 'attached' ? 1 : 0); }

  anchorOf(h, out) {
    if (h.winch?.finder) return out.copy(h.winch.point);
    if (h.joint) return out.copy(h.local).applyMatrix4(h.joint.matrixWorld);
    if (h.owner?.alive && h.owner.nape) return out.copy(h.owner.nape.c);
    return out.copy(h.target);
  }

  detachHouse(house) {
    for (let i = 0; i < 2; i++) {
      const h = this.hooks[i];
      if ((h.state === 'attached' || h.state === 'fly') && h.house === house) {
        this.game.vfx.sparks(h.tip, 12);
        this.release(h);
      }
    }
  }

  computeCandidate(idx) {
    const g = this.game, cam = g.cam;
    const side = idx === 0 ? -1 : 1;
    const out = this.cand[idx];
    out.ok = false;
    out.collider = null;
    out.lockOwner = null;
    out.winch=out.eye=null;
    const range = this.maxRange;
    const from = this.model.gearPos(side, _v2);

    const drive=g.engineers?.winches ?? g.engineers?.hunt ?? g.engineers?.dispatch?.signals;
    const race=drive?.race;
    if(race?.marked && this.hookMode==='auto' && !this.run.target && this.mantleCD<=0){
      const span=race.arches.find(this.pos,from,cam,side,range);
      if(span){
        out.ok=true;
        out.collider=span.rail;
        out.surface='metal';
        out.point.copy(span.contact);
        return;
      }
    }
    if(drive && !drive.ready && g.story.allowWaves()){
      const wheel=race?.relay(race.transfer,from,range) ? race.transfer : drive.acquire(from,cam.camera.position,cam.forward,g.world.col,range);
      if(wheel){
        out.winch=wheel;
        out.ok=true;
        out.surface='iron';
        out.point.copy(wheel.point);
        return;
      }
    }

    if(g.engineers?.signals && this.hookMode==='auto' && this.mantleCD<=0){
      const eye=g.engineers.signals.anchor(this.pos,from,cam.camera.position,cam.forward,cam.rightFlat,side,g.world.col);
      if(eye){
        out.eye=eye;
        out.ok=true;
        out.surface='iron';
        out.point.copy(eye.point);
        return;
      }
    }

    if (this.aim?.collider?.curfew && !this.run.target) {
      out.ok = true;
      out.collider = this.aim.collider;
      out.surface = this.aim.surface;
      out.point.copy(this.aim.point);
      return;
    }

    const rescue = g.engineers?.rescue;
    const line=g.engineers?.batteries;
    if ((rescue||line) && this.hookMode === 'auto' && !this.lock && this.mantleCD <= 0) {
      const mast = line ? line.decks.find(this.pos,from,cam,side,range) : rescue.lamps.find(rescue, this.pos, from, cam, side, range);
      if (mast) {
        out.collider = mast.collider;
        out.surface = 'metal';
        out.ok = true;
        out.point.copy(mast.contact);
        return;
      }
    }

    if (this.lock && !this.precision) {
      const aimAtStatic = this.aim && !this.aim.collider?.owner && this.aim.surface !== 'ground' && this.aim.t < 95;
      _v3.subVectors(this.lock.nape.c, cam.camera.position);
      const lockD = _v3.length();
      const aimDotLock = lockD > 1e-3 ? _v3.divideScalar(lockD).dot(cam.forward) : 0;
      const preferStructure = aimAtStatic && aimDotLock < 0.93;
      if (!preferStructure) {
        const sideOffset = side * 0.65 * this.lock.s;
        _v4.copy(this.lock.nape.c).addScaledVector(cam.rightFlat, sideOffset);
        _v3.subVectors(_v4, from);
        const nd = _v3.length();
        if (nd > 2 && nd <= range) {
          _v3.divideScalar(nd);
          const flesh = g.world.col.raycast(from, _v3, nd + 3, { dynamics: true, inflate: 1.8 }, _fleshRayHit);
          if (flesh?.collider?.owner === this.lock) {
            out.ok = true;
            out.point.copy(flesh.point);
            out.collider = flesh.collider;
            out.surface = flesh.surface;
            return;
          }
          const wall = g.world.col.raycast(from, _v3, nd - 0.5, { dynamics: false }, _wallRayHit);
          if (!wall) {
            out.ok = true;
            out.point.copy(this.lock.nape.c);
            out.surface = 'flesh';
            out.lockOwner = this.lock;
            return;
          }
        }
      }
    }

    if (this.hookMode === 'focus') {
      if (this.aim) {
        out.ok = true;
        out.point.copy(this.aim.point);
        out.collider = this.aim.collider;
        out.surface = this.aim.surface;
      }
      return;
    }

    const camPos = cam.camera.position;
    cam.camera.getWorldDirection(_v3);
    const otherAnchor = this.hooks[1 - idx].state === 'attached'
      ? this.anchorOf(this.hooks[1 - idx], _v4)
      : idx === 1 && this.cand[0].ok
        ? this.cand[0].point
        : null;

    let bestScore = -1e9;
    for (let k = 0; k < PROBE_OFFSETS.length + HIGH_PROBES.length; k++) {
      if (k === PROBE_OFFSETS.length && out.ok) break;
      const [ox, oy] = k < PROBE_OFFSETS.length ? PROBE_OFFSETS[k] : HIGH_PROBES[k - PROBE_OFFSETS.length];
      _probeDir.copy(_v3)
        .addScaledVector(cam.right, side * ox)
        .addScaledVector(UP, oy)
        .normalize();
      const hit = g.world.col.raycast(camPos, _probeDir, range + 14, { dynamics: true, inflate: 1.25 }, _sideRayHit);
      if (!hit || !hit.hookable) continue;
      const d = hit.point.distanceTo(this.pos);
      if (d < 4.5 || d > range) continue;

      const elev = clamp(hit.point.y - this.pos.y, -18, 34);
      const isGround = hit.surface === 'ground';
      const isFlesh = hit.surface === 'flesh' || !!hit.collider?.owner;
      const distScore = 18 - Math.abs(d - 56) * 0.22;
      let score = distScore + elev * 1.15 - k * 2.4;
      if (isGround) score -= 48;
      if (isFlesh) score += 12;
      if (otherAnchor && hit.point.distanceTo(otherAnchor) < 9) score -= 22;

      if (score > bestScore) {
        bestScore = score;
        out.ok = true;
        out.point.copy(hit.point);
        out.collider = hit.collider;
        out.surface = hit.surface;
      }
    }

    if (!out.ok && this.aim && this.aim.t >= 4 && this.aim.t <= range) {
      out.ok = true;
      out.point.copy(this.aim.point);
      out.collider = this.aim.collider;
      out.surface = this.aim.surface;
    }
  }

  lineToNape(h,t,out) {
    out.set(h.side * .41, .39, -.28).applyMatrix4(t.neck.matrixWorld);
    const from = this.model.gearPos(h.side, _v2);
    return clearLine(this.game.world.col, from, out) && clearLine(this.game.world.col, this.pos, out);
  }

  fire(h, orbit = null, automatic = false) {
    const g = this.game;
    const idx = h.side < 0 ? 0 : 1;
    const cand = this.cand[idx];
    if (orbit) {
      // Pin the upper back in the animated neck's local space. The cable
      // travels at regular speed and tracks the joint even while in flight.
      cand.ok = this.lineToNape(h,orbit,cand.point);
      cand.surface = orbit.bell?'metal':'flesh';
      cand.collider = cand.winch = cand.eye = null;
      cand.lockOwner = orbit;
    } else this.computeCandidate(idx);
    if (!cand.ok) {
      if (!automatic) { g.hud.flash('no-anchor'); g.audio.click(); }
      return;
    }
    const from = this.model.gearPos(h.side, _v2);
    let pairSource = null;
    let targetPt = cand.point;
    let col = cand.collider;
    let surf = cand.surface;
    let lockOwn = cand.lockOwner;

    if (this.hookMode === 'focus' && !cand.winch && !orbit) {
      const other = this.hooks[1 - idx];
      if (other.state === 'fly' || other.state === 'attached') {
        const otherAnchor = this.anchorOf(other, _v4);
        if (targetPt.distanceTo(otherAnchor) > 28) {
          pairSource = other;
          targetPt = otherAnchor;
          col = null;
          surf = 'stone';
          lockOwn = other.owner || null;
        }
      }
    }

    // Trace from the actual launcher. A third-person reticle can see
    // past an eave that would intercept a physical hook.
    if (!orbit && !cand.winch) {
      _v3.subVectors(targetPt,from);
      const length=_v3.length();
      if (length>.08) {
        const hit=g.world.col.raycast(from,_v3.divideScalar(length),length-.08,{dynamics:false},_wallRayHit);
        if (hit) {
          if (!hit.hookable || hit.t < .75) {
            if (!automatic) { g.hud.flash('no-anchor'); g.audio.click(); }
            return;
          }
          pairSource=null;
          cand.eye=null;
          targetPt=hit.point;
          col=hit.collider;
          lockOwn=null;
          surf=hit.surface;
        }
      }
    }
    h.swing.reset();
    h.tension = 0;
    h.retry = 0;
    h.wing = pairSource?.wing ?? col?.wingIndex ?? -1;
    h.forearm = pairSource ? pairSource.forearm : col?.isForearm ? col.armIdx : -1;
    h.path.clear();
    h.state = 'fly';
    h.t = 0;
    h.tip.copy(from);
    h.target.copy(targetPt);
    h.winch=cand.winch || pairSource?.winch || null;
    h.eye=cand.eye || null;
    h.avenue=col?.avenue || 0;
    h.curfew = pairSource?.curfew ?? !!col?.curfew;
    h.joint = pairSource?.joint || null;
    h.owner = pairSource?.owner || lockOwn || null;
    h.house = pairSource?.house || col?.house || blockAt(col, targetPt);
    if (pairSource?.joint) h.local.copy(pairSource.local);
    if (col?.platform) {
      h.joint = col.platform;
      h.joint.worldToLocal(h.local.copy(targetPt));
    }
    if (col && col.owner && col.ja) {
      h.joint = col.ja;
      h.owner = col.owner;
      h.local.copy(targetPt);
      col.ja.worldToLocal(h.local);
    }
    if (orbit) {
      h.joint = orbit.neck;
      h.local.copy(targetPt);
      orbit.neck.worldToLocal(h.local);
    }
    h.surface = surf;
    g.audio.hookFire(h.side);
    g.cam.shake(0.03);
    g.cam.impactFov = Math.max(g.cam.impactFov, 0.55);
  }

  get slingHand() {
    if (!this.hooked || this.dead || this.grounded || this.run.target || this.execLungeT > 0 || this.slingCD > 0 ||
      this.grabbedBy || this.wallRun || this.impactT > 0 || this.braking || this.vel.y < -1.3 ||
      this.vel.lengthSq() < SLING.minimum ** 2) return null;
    let best = null;
    for (const h of this.hooks) {
      if (h.state !== 'attached' || h.winch || !h.swing.ready || h.house?.dead ||
        (h.forearm >= 0 && h.owner?.armCut[h.forearm] > 1.2)) continue;
      if (!best || h.swing.gold > best.swing.gold ||
        (h.swing.gold === best.swing.gold && h.swing.tension > best.swing.tension)) best = h;
    }
    return best;
  }

  slingshot(h) {
    this.slingGold = h.swing.gold > 0;
    this.slingDelta = slingLaunch(this.vel, this.slingGold);
    this.slingCD = SLING.recovery;
    this.slingAnim = 0.48;
    this.slingSide = h.side;
    if (this.slingGold) {
      this.gas = Math.min(100, this.gas + 4);
      this.dashCD = 0;
    }
    this.game.onSlingshot(this.pos, this.vel, this.slingGold);
  }

  release(h) {
    if (h.state === 'none' || h.state === 'ret') return;
    h.swing.reset();
    h.forearm = -1;
    h.retry = .18;
    h.state = 'ret';
    h.t = 0;
    h.joint = null;
    h.owner = null;
    h.house = h.winch = h.eye = null;
    h.curfew = false;
    h.avenue = 0;
    h.tension = 0;
    this.game.audio.hookRetract(h.side);
  }

  updateAim() {
    const g = this.game, cam = g.cam.camera;
    const range = this.maxRange;
    cam.getWorldDirection(_n);
    this.precision = this.hookMode === 'focus' && !this.run.target && !g.input.action('orbit');
    const hit = g.world.col.raycast(cam.position, _n, range + 20, { dynamics: true, inflate: this.precision ? 1 : 1.25 }, _aimRayHit);
    if (hit) {
      const d = hit.point.distanceTo(this.pos);
      hit.t = d;
      this.aim = d <= range ? hit : null;
    } else this.aim = null;

    let best = null, bestS = -1;
    const lockScore = (t) => {
      _v.subVectors(t.nape.c, cam.position);
      const d = _v.length();
      const pd = t.nape.c.distanceTo(this.pos);
      if (d < 1e-3 || pd > range) return { d: pd, s: -1, thresh: 0.85 };
      let s = _v.dot(_n) / d;
      const below = this.pos.y < t.nape.c.y - 2.0 && pd < 135;
      if (below || pd < 45) {
        _v2.set(t.root.position.x, t.root.position.y + (t.nape.c.y - t.root.position.y) * 0.65, t.root.position.z).sub(cam.position);
        const db = _v2.length();
        if (db > 1e-3) s = Math.max(s, _v2.dot(_n) / db);
      }
      const thresh = pd < 24 ? 0.42 : pd < 48 ? 0.62 : below ? 0.76 : 0.83;
      const closeBoost = pd < 38 ? (38 - pd) * 0.0045 :
        -Math.min(.148, (pd - 38) * .00132);
      return { d: pd, s: s + closeBoost, thresh };
    };

    if (this.lock?.alive && this.lock.state !== 'emerge') {
      const r = lockScore(this.lock);
      if (r.d <= range && r.s > r.thresh - 0.16) { best = this.lock; bestS = r.s + 0.07; }
    }
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive || t.state === 'emerge') continue;
      const r = lockScore(t);
      if (r.d > range || r.s < r.thresh) continue;
      const s = r.s + (t === this.lock ? 0.07 : 0);
      if (s > bestS) { bestS = s; best = t; }
    }
    if (this.run.target?.alive) best = this.run.target;
    // The aim assist must not bend a shot through an intervening rooftop.
    if (best) {
      _v.subVectors(best.nape.c, this.pos);
      const distance = _v.length();
      if (g.world.col.raycast(this.pos, _v.normalize(), distance, { dynamics: false }, _sightRayHit)) best = null;
    }
    this.lock = best;
    this.nearPart = this.combatStyle === 'pistols' ? null :
      pickCut(g.world.col, this.pos, best, this.aim?.collider, this.precision,
        !!this.run.target || g.input.action('orbit'), TUNE.reach);
    const lockDist = best ? best.nape.c.distanceTo(this.pos) : Infinity;
    this.canExecute = !!(!this.precision && !this.nearPart && this.combatStyle !== 'pistols' && best && lockDist < this.strikeRadius(best) && this.blade > 0 && best.armor <= 0 && bladeAccess(best, this.pos));
    if (this.canExecute) this.predictExecution(best);
    else { this.execLethal = false; this.execNeedSpeed = 0; }
    this.computeCandidate(0);
    this.computeCandidate(1);
  }

  cancelStrike() {
    this.contact.reset();
    this.execLungeT = this.strikeSpeed = this.spin = this.slashBuffer = 0;
    this.lungeFrom = this.slashT = -1;
    this.execTarget = this.cutPart = null;
  }

  grab(t) {
    this.cancelStrike();
    this.run.end();
    this.run.land();
    this.run.forget();
    this.grabbedBy = t; this.struggle = 0;
    for (const h of this.hooks) this.release(h);
    this.vel.set(0, 0, 0);
    this.game.onGrabbed();
  }
  releaseGrab(t) {
    if (this.grabbedBy !== t) return;
    this.grabbedBy = null; this.invuln = 2.0;
    _v.set(Math.sin(t.heading), 0.95, Math.cos(t.heading));
    this.vel.copy(_v).multiplyScalar(15);
  }
  eaten() { this.grabbedBy = null; this.hp = 0; this.die('eaten'); }
  knockback(dir, spd, dmg) {
    if (this.invuln > 0 || this.execLungeT > 0) return;
    this.game.hud.damageFrom(_v.copy(this.pos).addScaledVector(dir, -10));
    this.vel.addScaledVector(dir, spd);
    this.damage(dmg, 'swat', dir);
    this.invuln = 1.0;
  }
  damage(d, why, force = UP) {
    if (this.dead || d <= 0) return;
    this.hurtAgo = 0;
    this.run.forget();
    if (this.game.mode === 'training' || this.game.story.school) {
      this.hp = Math.max(30, this.hp - d * 0.35);
      this.game.onPlayerHurt(d * 0.35);
      return;
    }
    d = impactDamage(this.game, d, why === 'crash');
    bruise(this.injuries, location(force, this.game.cam.rightFlat, why === 'crash'), d);
    this.hp -= d;
    this.game.onPlayerHurt(d);
    if (this.hp <= 0) { this.hp = 0; this.die(why); }
  }
  die(why) {
    if (this.dead) return;
    this.run.end();
    this.run.land();
    this.run.forget();
    this.cancelStrike();
    this.dead = true;
    for (const h of this.hooks) this.release(h);
    this.game.onPlayerDeath(why);
  }

  updateVitals(dt) {
    const g = this.game;
    this.dashCD -= dt;
    this.slingCD = Math.max(0, this.slingCD - dt);
    this.slingAnim = Math.max(0, this.slingAnim - dt);
    this.invuln -= dt;
    this.comboT -= dt;
    this.hurtAgo += dt;
    pump(this, g.campaignRules, dt);
    if (this.hurtAgo > 3.8 / this.mods.regenBonus && !this.dead && this.hp < 100) {
      this.hp = Math.min(100, this.hp + dt * 4.5 * this.mods.regenBonus);
    }
    if (this.spears <= 0 && !this.dead && this.maxSpears > 0) {
      this.spearRegenT += dt;
      if (this.spearRegenT >= 20) {
        this.spearRegenT = 0;
        this.spears = 1;
        g.hud.toast('<span style="font-size:17px;color:#ffb482">THUNDER SPEAR RESUPPLIED (+1)</span>', 1.1);
        g.audio.bladeSwap();
      }
    } else {
      this.spearRegenT = 0;
    }

    if (this.comboT <= 0) this.combo = 0;
    if (this.hp >= 100) this.treat();
    else recover(this.injuries,dt,this.mods.regenBonus);
  }

  treat() {
    const areas=this.injuries;
    areas.left=areas.right=areas.legs=areas.chest=0;
  }

  // Engage one live cable. Releasing the assist preserves manual Q/E
  // and RMB ownership of that cable, including a mid-turn handoff.
  orbitControl(dt) {
    const g = this.game, inp = g.input, run = this.run, col = g.world.col;
    run.tick(dt, this.grounded);
    if (run.time > 0 && !run.target && (run.scan <= 0 || run.next && !run.next.alive)) {
      run.next = nextLine(col, g.titans, this.pos, this.vel);
      run.scan = .12;
    }
    const held = inp.action('orbit');
    if (!held) run.lockedOut = false;
    const clear = t => t?.alive && t.state !== 'emerge' &&
      t.nape.c.distanceToSquared(this.pos) <= ORBIT.reach ** 2 && clearLine(col,this.pos,t.nape.c);
    if (run.target) {
      const h = this.hooks[run.hook];
      if (!held || h.owner !== run.target || !clear(run.target) || this.gas <= 0 ||
        this.gasReload > 0 || !clearLine(col, this.pos, this.anchorOf(h,_v))) {
        if (held) this.release(h);
        run.end();
      }
    }
    if(run.opening && !clear(run.opening)) run.forget();
    if (!held || run.lockedOut || run.target || this.execLungeT > 0) return;
    const manual = this.hooks.find(h => h.state === 'attached' && !h.path.count && clear(h.owner));
    // The Oriel's sight line also marks threats behind a player who has
    // just reeled back to deck. Deliberate aim or a live hook wins.
    const aimed = clear(run.next) ? run.next : this.lock;
    const t = manual?.owner || run.opening || (clear(aimed) ? aimed : g.engineers.dispatch?.target);
    if (!clear(t) || this.gas < ORBIT.launch || this.gasReload > 0) {
      if (inp.actionPressed('orbit')) {
        const reason = this.gas < ORBIT.launch || this.gasReload > 0 ? 'SWAP GAS' :
          this.lock ? 'ORBIT RANGE · ' + ORBIT.reach + ' m' : 'AIM AT A TITAN';
        g.hud.toast(reason,.88);
      }
      return;
    }
    const mx = Number(inp.action('right')) - Number(inp.action('left'));
    const preferred = t === run.opening ? run.returnSide : 0;
    const side = chooseFlank(col,t,this.pos,this.vel,mx || preferred);
    const hook = manual || this.hooks[side > 0 ? 0 : 1];
    // A window between the cars may clear the reticle a few frames
    // before the launcher. Keep that input pending without spending gas,
    // dropping a hand-held cable or attaching through the roof.
    if (!manual && !this.lineToNape(hook,t,_v3)) return;
    for (const h of this.hooks) if (h !== manual) this.release(h);
    if (!manual) this.fire(hook,t);
    if (hook.owner !== t) { run.lockedOut=true; return; }
    if(t.runner && this.grounded && this.platform) this.vel.y=Math.max(this.vel.y,8.6);
    run.begin(t,this.hooks.indexOf(hook),side);
    if (run.returning) g.audio.bladeDraw();
    run.lockedOut=true;
    this.lock = t;
    this.gas -= ORBIT.launch;
    this.vaultTime = this.jumpBuffer = 0;
    g.cam.execT = 0;
  }

  update(dt) {
    const g = this.game, inp = g.input;
    this.contact.tick(dt);
    this.updateVitals(dt);
    this.updateAim();
    if (this.grabbedBy) {
      if (inp.actionPressed('command') && g.mode !== 'training' && !g.net.active) g.squad?.issueCommand();
      return this.updateGrabbed(dt);
    }
    if (this.dead) { this.physics(dt, false); this.animate(dt); return; }

    this.orbitControl(dt);
    const run=this.run;
    const school=g.engineers?.flight?.school;
    const left=inp.action('hookL') || inp.mouse.r, right=inp.action('hookR') || inp.mouse.r;
    const want0 = run.target ? run.hook === 0 : school ? school.cable(0,left) : left;
    const want1 = run.target ? run.hook === 1 : school ? school.cable(1,right) : right;
    this.autoCycleT = Math.max(0, this.autoCycleT - dt);
    const autoCycleOn = g.prefs.autoCycle !== false;
    const dual = !run.target && want0 && want1 && this.hookMode === 'auto' && autoCycleOn &&
      !this.hooks[0].winch && !this.hooks[1].winch;
    if (!want0 && !want1 && this.hooked) {
      // Select once, before either hand is removed. The same swing must give
      // the same launch on RMB and simultaneous left/right key release.
      const h = this.slingHand;
      if (h) this.slingshot(h);
    }
    // Alternate the winding hands over a span. Keep the supporting
    // cable until the far hand has launched, preserving the swing arc.
    const race = g.engineers?.winches?.race;
    if (dual && race?.marked && this.vel.z > 6 && g.cam.forward.z > .6 && inp.action('reel')) {
      for (let i=0;i<2;i++) {
        const h=this.hooks[i], c=this.cand[i];
        if (!h.avenue || h.state!=='attached' || !c.ok || (c.collider?.avenue??0) <= h.avenue) continue;
        h.reset();
        this.fire(h,null,true);
        h.cool=true;
        h.retry=.21;
        this.autoCycleT=.16;
      }
    }
    if (dual && !this.hooks[0].eye && !this.hooks[1].eye && this.speed > 7 && this.autoCycleT <= 0 && (!this.lock || this.pos.distanceTo(this.lock.nape.c) > 85)) {
      if (this.hooks[0].state === 'attached' && this.hooks[1].state === 'attached') {
        const mx = (inp.action('right') ? 1 : 0) - (inp.action('left') ? 1 : 0);
        const mz = (inp.action('forward') ? 1 : 0) - (inp.action('back') ? 1 : 0);
        _v4.copy(g.cam.forward);
        if (mx || mz) _v4.addScaledVector(g.cam.rightFlat, mx * 0.85).addScaledVector(g.cam.forwardFlat, mz * 0.85);
        _v4.normalize();
        let worst = null, worstScore = Infinity, worstDist = 0;
        for (let i = 0; i < 2; i++) {
          const h = this.hooks[i];
          _v3.subVectors(h.path.first(this.anchorOf(h, _v)), this.pos);
          const d = _v3.length();
          const score = d > 0 ? _v3.divideScalar(d).dot(_v4) : -1;
          if (score < worstScore) { worstScore = score; worstDist = d; worst = h; }
        }
        const lifting = mz > 0 && !mx && this.hooks.some(h => supportingAnchor(h, this.pos, g.cam.forwardFlat));
        // Do not fire past the finish rail a frame before the wing
        // crosses it. The winding gear handles the paired release there.
        const atFinish = race?.holdFinish(worst?.avenue,this.pos.z) && this.vel.z>12 && inp.action('reel');
        if (!atFinish && !lifting && worst && (worstScore < 0.25 || worstDist < 7)) {
          worst.reset();
          this.fire(worst, null, true);
          worst.cool = true;
          worst.retry = .24;
          this.autoCycleT = 0.24; g.cam.shake(0.02);
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const h = this.hooks[i];
      const w = i === 0 ? want0 : want1;
      h.retry = Math.max(0, h.retry - dt);
      if (w && !this.towerKick && (h.state === 'none' || h.state === 'ret') &&
        (!h.cool || (dual && h.retry <= 0 && this.cand[i].ok))) {
        this.fire(h, null, h.cool);
        h.cool = true;
        h.retry = 0.21;
      }
      if (!w) {
        h.cool = false;
        this.release(h);
      }
    }

    const turn = this.wallTurn;
    const deck = dual && this.grounded && this.attachedCount === 2 && !this.platform &&
      this.hooks.every(h => h.len < 6 && h.target.y < this.pos.y + 1.25);
    const pinned = dual && (deck || this.wallT > .12 && !this.grounded) && this.hooked && this.gas >= 3 &&
      !run.opening && this.execLungeT <= 0 && !this.vaultTime && !this.gasReload &&
      inp.action('reel') && inp.action('forward') && !inp.action('back') &&
      !inp.action('left') && !inp.action('right') && !this.hooks.some(h => h.owner || h.eye);
    if (turn.step(dt, g.world.col, this.pos, this.vel, this.wallN, g.cam.forwardFlat, pinned, deck)) {
      for (const h of this.hooks) this.release(h);
      this.vel.copy(turn.kick);
      this.grounded = false;
      this.coyoteT = 0;
      this.gas -= 3;
      this.wallT = this.climbT = this.impactT = this.jumpBuffer = 0;
      this.towerKick = .47;
      this.slingSide = deck ? 0 : Math.sign(this.vel.dot(g.cam.rightFlat));
      this.slingGold = false;
      this.slingAnim = deck ? 0 : .36;
      g.audio.jump();
      g.cam.shake(.07);
      g.vfx.burst(this.pos, turn.wall, 7);
      inp.pulse('latch');
    }
    const wasReady=run.ready;
    const wasGold = this.hooked && this.slingHand?.swing.gold > 0;
    run.evaluate(this.pos, this.hooks[run.hook]?.state === 'attached');
    const m = inp.mouse;
    updatePistols(this, dt);
    if (this.combatStyle === 'pistols') {
      if (m.lPressed || (m.l && this.pistols.fireCd <= 0)) firePistolShot(this);
      if (inp.actionPressed('reloadBlade')) reloadPistols(this);
    } else {
      this.slashBuffer = m.lPressed ? 0.13 : Math.max(0, this.slashBuffer - dt);
      // Reattaching on the opposite side after a confirmed hit can cancel
      // the recovery of that swing. Do not eat a click on a gold reversal
      // at low frame rates. Each hit still needs a new cable and new input.
      const reversal = m.lPressed && run.returning && run.ready && this.slashHits.has(run.target);
      if (this.slashBuffer > 0 && (this.slashT < 0 || reversal) && this.spin <= 0) {
        this.slashBuffer = 0;
        this.startSlash();
      }
      if (m.l && !this.grounded && this.speed > 11 && this.slashT < 0) {
        this.charge = Math.min(1, this.charge + dt * 2.5 * this.mods.spinRateBonus);
      }
      if (!m.l && this.charge > 0) {
        if (this.charge > 0.4 && this.blade > 0) {
          this.spin = 0.6 + this.charge * 0.36;
          this.slashHits.clear();
          g.audio.spin();
          g.vfx.slashArc(this.pos, this.quat, 3.0);
        }
        this.charge = 0;
      }
      if (inp.actionPressed('reloadBlade')) this.swapBlades();
    }
    if (inp.actionPressed('spear') && !g.story.school && !g.engineers.trial?.bladesOnly) this.handleSpearInput();
    if (g.mode !== 'training' && !g.net.active && !g.story.school && inp.actionPressed('command')) g.squad?.issueCommand();
    updateParkour(this, dt, true);


    const lunging = this.execLungeT > 0;
    if (lunging) {
      this.execLungeT -= dt;
      if (this.execTarget?.alive) {
        const target=this.execTarget;
        followNeck(_v,target,this.pos,this.cutRear);
        const d = _v.length();
        if (d > 0.7) {
          _v.divideScalar(d);
          const targetSpd = target.runner ? this.lungeSpeed : Math.max(this.vel.length(), this.lungeSpeed);
          _v2.copy(_v).multiplyScalar(targetSpd);
          if(target.runner)_v2.add(target.runner.velocity);
          this.vel.lerp(_v2, 1 - Math.exp(-CLOSE.turn * dt));
          this.gasOn = true;
        }
      } else {
        this.execLungeT = 0;
      }
    }

    for (let i = 0; i < 2; i++) this.updateHook(this.hooks[i], dt);
    this.strikeSpeed = Math.max(this.vel.length(), (this.strikeSpeed || 0) - dt * 32);
    if (inp.actionPressed('reel') && !this.hooked && !this.hooks.some(h=>h.winch?.signal)) this.jumpBuffer = 0.12;
    g.engineers?.flight?.school?.before(this);
    const sub = substeps(dt, this.vel.length(), TUNE.radius);
    for (let i = 0; i < sub; i++) {
      this.strikeSpeed = Math.max(this.strikeSpeed, this.vel.length());
      this.physics(dt / sub, true, i === 0);
      // Freeze on the first reachable substep. Keep sliding along walls
      // when there is cover between the steel and the target.
      const t = this.execTarget;
      if (this.execLungeT > 0 && t?.alive && this.pos.distanceToSquared(t.nape.c) < edgeRange(t.s)**2 &&
          bladeAccess(t, this.pos) && clearLine(g.world.col, this.pos, t.nape.c)) break;
    }
    run.evaluate(this.pos, this.hooks[run.hook]?.state === 'attached');
    if (!wasGold && this.hooked && this.slingHand?.swing.gold > 0) g.audio.wireChime();
    if (run.ready && !wasReady && run.target.armor<=0) g.audio.bladeReady();
    if (lunging) {
      // The catch-up impulse only closes the last metres. It cannot be
      // banked for damage or carried into the next cable on a miss.
      this.strikeSpeed = this.strikeSpeedFor(this.strikeSpeed);
      if (this.execLungeT <= 0) this.vel.clampLength(0, Math.max(21, this.strikeSpeed));
    }
    if (this.combatStyle !== 'pistols') this.combat(dt);
    this.depot(dt);
    this.animate(dt);
    if (this.model.steps.contact) g.audio.samples?.step(this.wallRun ? 'stone' : this.groundSurface, Math.hypot(this.vel.x, this.vel.z));
  }

  updateHook(h, dt) {
    if (h.state === 'none') return;
    h.scrapeCD=Math.max(0,h.scrapeCD-dt);
    if (h.state === 'ret') {
      const from = this.model.gearPos(h.side, _v);
      const step = (105 + h.t * 980) * dt;
      h.t += dt;
      if (h.path.retract(h.tip,from,step) || h.t > 0.7) {
        h.state='none';
        h.path.clear();
      }
      return;
    }
    if (h.owner && (h.owner.remove || (h.forearm >= 0 && h.owner.armCut[h.forearm] > 1.2))) { this.release(h); return; }
    if (h.wing>=0 && (!h.owner?.alive || h.owner?.flight?.wings.sides[h.wing]?.broken>0)) { this.release(h); return; }
    if (h.house && h.house.dead) { this.release(h); return; }
    const tgt = this.anchorOf(h, _v);
    if (h.owner?.cinders?.radius && h.owner.cinders.detached(tgt)) { this.release(h); return; }
    if (h.state === 'fly') {
      h.t += dt;
      _v2.subVectors(tgt, h.tip);
      const d = _v2.length();
      const step = TUNE.hookSpeed * this.mods.hookSpeedBonus * cableFactor(this.injuries,h.side) * dt;
      if (d <= step) {
        h.tip.copy(tgt);
        h.state = 'attached';
        h.len = h.tip.distanceTo(this.pos);
        _v3.subVectors(tgt, this.pos);
        const al = _v3.length();
        // A braced semaphore line hauls the lever instead of lifting
        // the operator off the carriage. An airborne shot still swings.
        if (al > 1e-3 && !(h.winch?.signal && this.grounded && this.platform)) {
          _v3.divideScalar(al);
          const away = this.vel.dot(_v3);
          if (away < 0) this.vel.addScaledVector(_v3, -away * 0.55);
          this.vel.addScaledVector(_v3, 4.2);
          if (_v3.y > 0.16) this.grounded = false;
        }
        this.game.onHookHit(h);
      } else h.tip.addScaledVector(_v2, step / d);
    } else h.tip.copy(tgt);
    if (h.state !== 'attached' || h.winch || this.run.target && this.hooks[this.run.hook] === h) return;
    const oldCount=h.path.count;
    if (!h.path.update(this.game.world.col,this.pos,h.tip,h.len)) {
      this.release(h);
      return;
    }
    if(h.path.count || oldCount) {
      h.len=h.path.reconcile(this.pos,h.tip,h.len);
      if(h.path.count>oldCount && h.scrapeCD<=0) {
        h.scrapeCD=.34;
        this.game.vfx.sparks(h.path.near,4);
        this.game.audio.wireBend(h.path.near,this.speed);
      }
    }
  }

  get armedSpear() {
    return this.spearShots.find((s) => s.fuse > 0 || s.age >= SPEAR.armTime);
  }

  handleSpearInput() {
    const g = this.game;
    const latched = this.armedSpear;
    if (latched) {
      g.scene.remove(latched.mesh);
      g.explode(latched.pos,'spear',null,latched.vel,latched.owner);
      const idx = this.spearShots.indexOf(latched);
      if (idx >= 0) this.spearShots.splice(idx, 1);
      return;
    }
    this.fireSpear();
  }

  fireSpear() {
    const g = this.game;
    if (this.spears <= 0) {
      const rem = Math.max(1, Math.ceil(20 - this.spearRegenT));
      g.hud.toast(`<span style="font-size:17px">NO SPEARS — Supply Depot or Resupply in ${rem}s</span>`, 1.1);
      g.audio.click();
      return;
    }
    if (this.spearCd > 0) return;
    this.spears--;
    this.spearCd = 0.45;
    this.model.triggerSpearAnim();

    const direct = this.aim?.collider?.owner;
    const lockTarget = this.precision || this.aim?.collider?.curfew ? null : direct?.alive ? direct : this.lock?.alive ? this.lock : null;
    const aimPoint = lockTarget?.nape.c || this.aim?.point;
    const origin = _v4.copy(this.pos);
    origin.y -= 0.15;
    const dir = aimPoint
      ? intercept(_v, origin, aimPoint, SPEAR.muzzleSpeed, lockTarget, this.vel)
      : _v.copy(g.cam.forward);
    if (dir.lengthSq() < 0.01) dir.copy(g.cam.forward);

    const mesh = new THREE.Mesh(
      Player.spearGeo || (Player.spearGeo = (() => {
        const g2 = new THREE.CylinderGeometry(0.055, 0.07, 1.85, 8);
        g2.rotateX(Math.PI / 2);
        return g2;
      })()),
      Player.spearMat || (Player.spearMat = new THREE.MeshStandardMaterial({ color: '#383430', emissive: '#ff6428', emissiveIntensity: 1.0, roughness: 0.4 })),
    );
    mesh.position.copy(origin);
    mesh.lookAt(_v2.copy(mesh.position).add(dir));
    g.scene.add(mesh);
    this.spearShots.push({
      pos: mesh.position.clone(),
      vel: dir.clone().multiplyScalar(SPEAR.muzzleSpeed).addScaledVector(this.vel, SPEAR.inheritance),
      mesh,
      fuse: -1,
      age: 0,
      beepT: 0,
      homingTarget: lockTarget,
      owner: null,
      anchor: new THREE.Vector3(),
      ja: null,
      local: new THREE.Vector3(),
    });
    g.audio.rocketLaunch();
    g.cam.shake(0.2);
    g.cam.impactFov = Math.max(g.cam.impactFov, 1.5);
    g.vfx.burst(this.pos, _v3.copy(dir).negate(), 8);
    this.vel.addScaledVector(dir, -2.0);
  }

  updateSpears(dt) {
    this.spearCd = Math.max(0, this.spearCd - dt);
    const g = this.game;
    for (let i = this.spearShots.length - 1; i >= 0; i--) {
      const s = this.spearShots[i];
      s.age += dt;
      if (s.fuse >= 0) {
        s.fuse -= dt;
        s.beepT -= dt;
        if (s.ja && s.owner?.alive) s.pos.copy(s.local).applyMatrix4(s.ja.matrixWorld);
        else if (s.owner?.alive) s.pos.copy(s.anchor);
        if (s.beepT <= 0 && s.fuse > 0.04) {
          s.beepT = Math.max(0.07, s.fuse * 0.28);
          g.audio.fuseBeep(s.pos, 1 + (0.65 - s.fuse));
          g.vfx.flash(s.pos, 1.5, VFX_COLORS.KILL_FLASH);
        }
        if (s.fuse <= 0) {
          g.scene.remove(s.mesh);
          g.explode(s.pos,'spear',null,s.vel,s.owner);
          this.spearShots.splice(i, 1);
        } else s.mesh.position.copy(s.pos);
        continue;
      }

      guide(s.vel, s.pos, s.homingTarget?.alive ? s.homingTarget : null, dt, _v2);
      _v.copy(s.vel).normalize();
      g.vfx.rocketExhaust(s.pos, _v);

      const len = s.vel.length() * dt;
      if (len > 0) {
        const hit = g.world.col.raycast(s.pos, _v, len, { dynamics: true, inflate: 1.13 }, _spearRayHit);
        if (hit) {
          s.pos.copy(hit.point);
          if (hit.collider?.owner) {
            s.owner = hit.collider.owner;
            s.anchor.copy(hit.point);
            s.fuse = SPEAR.fuse;
            s.beepT = 0;
            if (hit.collider.ja) {
              s.ja = hit.collider.ja;
              s.local.copy(hit.point);
              s.ja.worldToLocal(s.local);
            }
            s.mesh.position.copy(s.pos);
            g.vfx.sparks(s.pos, 14);
            g.hud.pop(s.pos, 'LATCHED', 'small');
          } else {
            if (hit.collider?.curfew) g.world.curfew.strike(hit.point);
            g.scene.remove(s.mesh); g.explode(s.pos,'spear',hit.normal,s.vel); this.spearShots.splice(i, 1); continue;
          }
        } else s.pos.addScaledVector(_v, len);
      }
      s.mesh.position.copy(s.pos);
      s.mesh.lookAt(_v2.copy(s.pos).add(s.vel));
      if (s.pos.y < 0.3 || s.age > SPEAR.lifetime) {
        g.scene.remove(s.mesh); g.explode(s.pos,'spear',null,s.vel,s.owner); this.spearShots.splice(i, 1);
      }
    }
  }

  physics(dt, control, first = true) {
    const g = this.game, inp = g.input, cam = g.cam;
    const v = this.vel, p = this.pos;
    const fwd = _v3.copy(cam.forwardFlat);
    const mx = control ? (inp.action('right') ? 1 : 0) - (inp.action('left') ? 1 : 0) : 0;
    const mz = control ? (inp.action('forward') ? 1 : 0) - (inp.action('back') ? 1 : 0) : 0;
    // Retain signed digital thresholds for dodges and braking. Directional
    // steering accepts the actual radial deflection from both stick axes.
    const analog = control && inp.move && (inp.move.x || inp.move.y);
    const turn = analog ? inp.movementAxis('right', 'left', inp.move.x) : mx;
    const drive = analog ? inp.movementAxis('forward', 'back', -inp.move.y) : mz;
    _wish.set(0, 0, 0).addScaledVector(fwd, drive).addScaledVector(cam.rightFlat, turn);
    if (_wish.lengthSq() > 1) _wish.normalize();

    const reel = control && inp.action('reel');
    const jumpQueued = control && this.jumpBuffer > 0 && !this.hooked;
    this.jumpBuffer = this.hooked ? 0 : Math.max(0, this.jumpBuffer - dt);
    const run = this.run;
    const orbit = control && run.target && this.hooks[run.hook].state === 'attached' &&
      this.execLungeT <= 0 && this.gas > 0 && this.gasReload <= 0;
    const lane = g.engineers?.winches?.race;
    const gasHeld = control && inp.action('boost') && !(lane?.kick > .23);
    const gasPressed = control && first && inp.actionPressed('boost');
    let gasUse = 0;
    this.gasOn = false;
    this.reeling = false;
    this.gasSide = 0;
    this.rising = false;

    this.mantleCD = Math.max(0, this.mantleCD - dt);
    this.vaultTime = Math.max(0,this.vaultTime-dt);
    this.towerKick = Math.max(0,this.towerKick-dt);
    this.impactT = Math.max(0, this.impactT - dt);

    if (this.impactT > 0 && jumpQueued && this.impactN) {
      const kick = clamp((this.impactSpeed || 18) * 0.58, 10, 19);
      v.addScaledVector(this.impactN, kick);
      if (this.impactN.y < 0.5) v.y = Math.max(v.y, 5.5);
      this.grounded = false; this.coyoteT = this.impactT = this.wallT = this.jumpBuffer = 0;
      g.vfx.burst(p, this.impactN, 10); g.audio.jump(); g.cam.shake(0.14); g.cam.impactFov = Math.max(g.cam.impactFov, 2.0);
    }

    if (this.gasReload > 0) {
      this.gasReload -= dt;
      if (this.gasReload <= 0) {
        this.gas = 100; this.gasCylinders = Math.max(1, this.gasCylinders - 1);
        g.hud.toast('<span style="font-size:17px">GAS CANISTER LOCKED</span>', 0.7);
      }
    } else if (control && ((first && inp.actionPressed('reloadGas')) || this.gas <= 0) && this.gasCylinders > 1 && this.gas < 95) {
      this.gas = 0; this.gasReload = this.className === 'light' ? 0.65 : this.className === 'heavy' ? 1.05 : 0.85;
      g.hud.toast('<span style="font-size:17px">SWAPPING GAS CANISTER…</span>', this.gasReload);
    }

    const sail = g.engineers?.flight?.school;
    if (control && sail?.canopy.open) {
      sail.fly(dt,this,cam,TUNE.gravity,turn,drive);
      this.integrate(dt);
      if(this.grounded||this.wallT>0||this.impactT>0||this.grabbedBy||this.dead)sail.land(true);
      else sail.clearance(this);
      return;
    }
    const attCount = this.attachedCount;
    const lockDist = this.lock?.alive ? this.pos.distanceTo(this.lock.nape.c) : Infinity;
    const relay = lane && (lane.marked || lane.transfer) && control && reel && !orbit && !turn && drive>=0 && !this.braking &&
      this.hookMode==='auto' && g.prefs.autoCycle!==false && (lane.transfer || this.hooks[0].avenue && this.hooks[1].avenue) &&
      !this.hooks[0].path.count && !this.hooks[1].path.count;
    const combatBoost = gasHeld && !relay && lockDist < 90 && mz >= 0;
    const gravityScale = this.execLungeT > 0 ? 0.14 : attCount ? 0.62 : (gasHeld && this.gas > 0 && v.length() > 14 ? 0.84 : 1.0);
    v.y -= TUNE.gravity * gravityScale * dt;
    this.coyoteT = this.grounded ? 0.15 : Math.max(0, this.coyoteT - dt);

    if (this.grounded && !attCount) {
      const sp = TUNE.runSpeed * this.classDef.speed * strideFactor(this.injuries) * (gasHeld && this.gas > 0 ? 1.38 : 1);
      const tx = _wish.x * sp, tz = _wish.z * sp;
      const k = _wish.lengthSq() > 0 ? 14 : (Math.hypot(v.x, v.z) > 14 ? 1.6 : 9);
      v.x = damp(v.x, tx, k, dt); v.z = damp(v.z, tz, k, dt);
      if (this.jumpBuffer > 0) {
        this.jumpBuffer = this.coyoteT = 0;
        v.y = TUNE.jump; this.grounded = false; g.audio.jump(); g.cam.shake(0.04); g.cam.impactFov = Math.max(g.cam.impactFov, 1.0);
      }
    } else {
      const steerForce = attCount ? TUNE.swingSteer : TUNE.airSteer;
      v.addScaledVector(_wish, steerForce * this.classDef.steer * dt);
      if (this.coyoteT > 0 && this.jumpBuffer > 0 && !attCount && this.wallT <= 0) {
        this.jumpBuffer = 0;
        v.y = TUNE.jump; this.coyoteT = 0; g.audio.jump(); g.cam.shake(0.04); g.cam.impactFov = Math.max(g.cam.impactFov, 1.0);
      }
    }

    this.wallRun = false; this.climbing = false;
    if (this.wallT > 0) this.wallT -= dt;
    if (this.grounded) this.climbT = 0;
    if (this.wallT > 0 && control && !this.grabbedBy && !this.vaultTime) {
      const n = this.wallN;
      if (!this.grounded && this.jumpBuffer > 0) {
        this.jumpBuffer = this.coyoteT = 0;
        const vn = v.dot(n); if (vn < 0) v.addScaledVector(n, -vn);
        v.addScaledVector(n, 11.5); v.y = Math.max(v.y, 0) + 8.8;
        this.wallT = 0; g.audio.jump(); g.cam.shake(0.14);
      } else if (mz > 0) {
        const into = -(_wish.x * n.x + _wish.z * n.z);
        if (into > 0.7 && this.climbT < 1.5) {
          this.climbing = true; this.climbT += dt;
          v.y = damp(v.y, 9.5, 8, dt);
          v.x = damp(v.x, -n.x * 2, 6, dt); v.z = damp(v.z, -n.z * 2, 6, dt);
        } else {
          const along = Math.hypot(v.x - n.x * v.dot(n), v.z - n.z * v.dot(n));
          if (along > 4 && !this.grounded) {
            this.wallRun = true;
            v.y += TUNE.gravity * 0.78 * dt; if (v.y < -3) v.y = damp(v.y, -3, 6, dt);
            v.addScaledVector(n, -4 * dt);
          }
        }
      }
    }

    if(this.vaultTime>0 && mz>0 && !attCount){
      this.climbing=true;
      const side=this.vault.normal;
      _v.copy(v).setY(0).addScaledVector(side,-v.dot(side));
      // The supporting hand damps sideways drift until the feet clear the lip.
      v.addScaledVector(_v,Math.exp(-4.8*dt)-1);
      v.addScaledVector(_wish,12*dt);
    }

    const thrustMult = this.classDef.thrust * this.mods.thrustBonus;
    const brake = gasHeld && mz < 0 && mx === 0 && !this.grounded && Math.hypot(v.x, v.z) > 1.5;
    this.braking = brake && this.gas > 0;
    this.diving = false;

    if (orbit) {
      this.braking = false;
      this.gasOn = this.reeling = true;
      this.gasSide = -run.side;
      gasUse += ORBIT.cost * dt * (reel ? 1.3 : 1);
      if (first) run.clearance=clearance(g.world.col, run.target, p, v, run.side);
      steerOrbit(run.target, p, v, dt, run.side, thrustMult, reel, g.prefs.comfort, run.clearance);
    } else if (this.vaultTime>0 && !this.braking) {
      steerVault(p,v,this.vault,dt,TUNE.gravity);
    } else if (this.braking) {
      const rate = 56 * dt, hs = Math.hypot(v.x, v.z);
      if (hs > 1e-3) { const k = Math.max(0, hs - rate) / hs; v.x *= k; v.z *= k; }
      if (v.y < 0) v.y += Math.min(-v.y, rate * 0.45);
      else v.y = Math.max(0, v.y - rate);
      gasUse += 4.5 * dt; this.gasOn = true;
    } else if (gasHeld && this.gas > 0 && !this.grounded && !attCount && reel && !relay) {
      _v.copy(_wish).multiplyScalar(0.42); _v.y = -1; _v.normalize();
      const curSpd = v.length();
      const targetSpd = Math.min(TUNE.boostCap * this.classDef.speed, curSpd + (curSpd * 0.5 + 14) * thrustMult * dt);
      if (curSpd > 2) {
        _v2.copy(v).divideScalar(curSpd).lerp(_v, 1 - Math.exp(-4.5 * dt)).normalize();
        v.copy(_v2).multiplyScalar(targetSpd);
      } else {
        v.addScaledVector(_v, 16 * dt);
      }
      gasUse += 4.2 * dt; this.gasOn = true; this.diving = true;
    } else if (gasHeld && this.gas > 0 && (!this.grounded || attCount)) {
      let dir;
      if (combatBoost && mx === 0) {
        const t = this.lock;
        const front = _v2.set(Math.sin(t.heading), 0, Math.cos(t.heading));
        const fromTitan = _v3.subVectors(p, t.root.position); fromTitan.y = 0;
        const frontApproach = fromTitan.dot(front) > 0.15 * Math.max(1, fromTitan.length()) && lockDist > 12;
        if (frontApproach) {
          const side = _v4.set(front.z, 0, -front.x);
          if (fromTitan.dot(side) < 0) side.negate();
          _v.copy(t.nape.c).addScaledVector(side, 6.5 * t.s); _v.y += 1.6 * t.s;
          dir = _v.sub(p);
        } else dir = _v.subVectors(t.nape.c, p);
      } else {
        dir = _v.copy(cam.forward);
        if (_wish.lengthSq() > 0.01) dir.addScaledVector(_wish, 1.35);
        dir.y = clamp(dir.y, -0.55, 0.42);
      }
      dir.normalize();
      if (mx !== 0) this.gasSide = -mx;

      const curSpd = v.length();
      const horizSpd = Math.hypot(v.x, v.z);
      const driveSpd = attCount ? curSpd : horizSpd;
      const maxSpd = TUNE.boostCap * this.classDef.speed * this.mods.thrustBonus;
      const turnRate = (mx !== 0 || mz !== 0 ? 4.8 : 3.4) * this.classDef.steer;
      if (driveSpd > 6.0 && curSpd > 1.2) {
        _v2.copy(v).divideScalar(curSpd).lerp(dir, 1 - Math.exp(-turnRate * dt)).normalize();
        const multGain = Math.max(0, driveSpd - 5.0) * TUNE.boostRate * thrustMult;
        const nextSpd = driveSpeed(curSpd, maxSpd, (multGain + TUNE.boostFloor) * dt);
        v.copy(_v2).multiplyScalar(nextSpd);
      } else {
        v.addScaledVector(dir, TUNE.boostFloor * 2.2 * dt);
      }
      gasUse += 5.2 * dt; this.gasOn = true;
    }

    if (gasHeld && this.gas <= 0 && !this.grounded) {
      this.gasDryT = (this.gasDryT || 0) - dt;
      if (this.gasDryT <= 0) { this.gasDryT = 0.55; g.audio.empty(); }
    }

    // Either key order works, including a fresh stick flick while holding boost.
    const evadePressed = first && mx && gasHeld && (gasPressed || inp.actionPressed(mx < 0 ? 'left' : 'right'));
    const dodgeBell = evadePressed && g.engineers.dispatch?.battery?.dodge(cam.rightFlat, mx);
    const dodgeCrystal = evadePressed && g.shifters?.forge.dodge(cam.rightFlat, mx);
    if (evadePressed && (dodgeBell || dodgeCrystal || sidestep(g.world.col, g.titans, this, cam.rightFlat, mx))) {
      if (run.target) { this.release(this.hooks[run.hook]); run.end(); }
      this.grounded = false;
      this.gasOn = true;
      this.coyoteT = 0;
      g.onDash(_v.copy(cam.rightFlat).multiplyScalar(mx));
      g.triggerImpact(.033, .12, .33, .23, .42);
      g.vfx.impactRing(p, UP, 3.1, 0xffdb8b, .31);
      g.hud.toast(dodgeBell ? 'PERFECT EVADE' : dodgeCrystal ? 'PERFECT EVADE<br><span>Hook the crystal to climb</span>' :
        'PERFECT EVADE<br><span>Counter while the guard is down</span>', 1.25);
    } else if (!orbit && gasPressed && !this.braking && !this.diving && this.dashCD <= 0 && this.gas > 4 && !this.grounded) {
      let dir;
      if (combatBoost && mx === 0 && mz >= 0) {
        const t = this.lock;
        const front = _v2.set(Math.sin(t.heading), 0, Math.cos(t.heading));
        const fromTitan = _v3.subVectors(p, t.root.position); fromTitan.y = 0;
        if (fromTitan.dot(front) > 0.15 * Math.max(1, fromTitan.length()) && lockDist > 12) {
          const side = _v4.set(front.z, 0, -front.x);
          if (fromTitan.dot(side) < 0) side.negate();
          _v.copy(t.nape.c).addScaledVector(side, 6.5 * t.s); _v.y += 1.6 * t.s;
          dir = _v.sub(p);
        } else dir = _v.subVectors(t.nape.c, p);
      } else {
        dir = _wish.lengthSq() > 0.01 ? _v.copy(_wish).addScaledVector(cam.forward, 0.35) : _v.copy(cam.forward);
        dir.y = clamp(dir.y + 0.08, -0.35, 0.36);
      }
      dir.normalize();
      const curSpd = v.length();
      const boostedSpd = driveSpeed(curSpd, TUNE.boostCap * this.classDef.speed, Math.max(curSpd * .16, 5.5));
      if (curSpd > 1) {
        _v2.copy(v).divideScalar(curSpd).lerp(dir, 0.65).normalize();
        v.copy(_v2).multiplyScalar(boostedSpd);
      } else {
        v.copy(dir).multiplyScalar(6.5);
      }
      this.dashCD = 0.42; gasUse += 2.6; g.onDash(dir);
    }

    for (let i = 0; i < 2; i++) {
      const h = this.hooks[i];
      if (h.state !== 'attached') continue;
      const a = h.path.first(this.anchorOf(h, _v));
      _n.subVectors(a, p);
      const dist = _n.length();
      if (dist < 1e-3) continue;
      _n.divideScalar(dist);
      if (h.eye && reel && !h.path.count && !this.vaultTime && climbVelocity(h.eye,p,v,TUNE.gravity)) {
        const eye=h.eye;
        for(const other of this.hooks) this.release(other);
        this.mantleCD=.53;
        this.vaultTime=this.towerKick=.46;
        this.vault.normal.copy(eye.normal);
        this.vault.lip=eye.goal.y-6;
        this.vault.edge=eye.goal.dot(eye.normal)+8.65;
        this.vault.lift=this.vault.lip-p.y;
        steerVault(p,v,this.vault,dt,TUNE.gravity);
        this.grounded=false;
        this.jumpBuffer=this.wallT=0;
        this.climbing=true;
        g.cam.shake(.06);
        g.audio.jump();
        g.vfx.sparks(eye.point,7);
        break;
      }
      if (h.winch?.signal && this.platform && this.grounded) { h.len=dist; h.tension=1; continue; }
      if (orbit && i === run.hook) {
        h.len = dist;
        h.swing.reset();
        h.tension = Math.min(1, v.length() * .05);
        continue;
      }
      const rangePull = dist > 125 ? clamp(1 - (dist - 125) / 80, 0.55, 1) : 1;

      const basePull = (attCount > 1 ? TUNE.swingPull * 1.25 : TUNE.swingPull * 0.85) * rangePull / attCount;
      v.addScaledVector(_n, basePull * dt);

      if (attCount === 1 && !this.grounded && _n.y > 0.12) {
        const vr = v.dot(_n);
        _v2.copy(v).addScaledVector(_n, -vr);
        const tanSpd = _v2.length();
        if (tanSpd > 2.5 && tanSpd < 44) {
          _v2.divideScalar(tanSpd);
          v.addScaledVector(_v2, TUNE.swingPump * clamp(_n.y * 1.4, 0.25, 1.0) * dt);
        }
      }

      if (reel) {
        const vr = v.dot(_n);
        this.reeling = true;
        const maxReel = TUNE.reelMax * this.mods.thrustBonus;
        if (vr < maxReel) {
          v.addScaledVector(_n, TUNE.reelAccel * rangePull * thrustMult * dt / attCount * (attCount > 1 ? 1.32 : 1.05));
        }
        if (vr > 26 && this.gas > 0) {
          gasUse += 1.0 * dt / attCount;
          this.gasOn = true;
        }
        if (dist < 7 && vr > 0) v.addScaledVector(_n, -vr * Math.min(1, dt * (7 - dist) * 1.4));
      }

      // Only the free segment can swing. Every metre of wire behind
      // the contact is still paid out from this hand's spool.
      const tail=h.path.tail;
      h.len = Math.min(h.len, dist+tail);
      h.len = Math.max(1.8+tail, h.len - dt * (reel ? 4.8 : attCount > 1 ? 2.4 : 1.2));
      const free=h.len-tail;
      h.tension = 0;
      if (dist > free) {
        const vr = v.dot(_n);
        if (vr < 0) {
          v.addScaledVector(_n, -vr);
          h.tension = -vr;
        }
        p.addScaledVector(_n, (dist - free) * 0.82);
      }
      if (!control || this.grounded || h.winch || this.braking || this.execLungeT > 0) h.swing.reset();
      else h.swing.step(dt, dist, v.lengthSq(), v.dot(_n), _n.y, v.y, h.tension, basePull, h.side);
      if (dist < 2.2 && !this.grounded && h.owner == null) h.len = Math.max(h.len, 2.0+tail);
    }

    if (relay && !this.grounded && !this.braking) lane.guide(dt,p,v,cam.forward);
    if (g.mode === 'training') gasUse *= 0.25;
    else if (g.mode === 'campaign') gasUse *= g.campaignRules?.gas ?? 1;
    this.gas = Math.max(0, this.gas - gasUse * this.mods.gasSaver * gasFactor(this.injuries));
    const sp = v.length();
    if (!this.grounded) v.multiplyScalar(airDrag(sp, dt));
    else if (sp > 64) v.multiplyScalar(1 - Math.min(0.5, (sp - 64) * 0.03 * dt));
    this.integrate(dt);
  }

  integrate(dt) {
    const g=this.game,p=this.pos,v=this.vel;
    p.addScaledVector(v, dt);

    if (returnForce(p,v,g.engineers.dispatch?.railMode?'rail':g.arena,dt)) {
      if (g.elapsed - (this._oobWarn || -9) > 4) {
        this._oobWarn = g.elapsed;
        g.hud.toast('<span style="font-size:18px">RETURN TO THE COMBAT ZONE!</span>', 1.3);
      }
    }
    this.collide(dt);
  }

  collide(dt) {
    const g = this.game, p = this.pos, v = this.vel;
    const col = g.world.col;
    const wasGround = this.grounded;
    this.grounded = false;
    this.platform=null;
    col.nearby(p, near);
    for (let i = 0; i < col.dynamics.length; i++) {
      const c = col.dynamics[i];
      // The harness bends around the glider cloth on a committed orbit.
      // Body capsules and spars still block free flight.
      if (c.part==='wing' && (this.run.target===c.owner || this.execLungeT>0 && this.execTarget===c.owner || this.run.exit>0)) continue;
      if (!c.owner || c.owner.root.position.distanceToSquared(p) < 3600) near.push(c);
    }
    const r = TUNE.radius;
    let maxHit = 0;
    let hitHouse = null;
    for (let pass = 0; pass < 2; pass++) {
      for (let s = 0; s < 2; s++) {
        const cy = s === 0 ? -0.5 : 0.25;
        _v.set(p.x, p.y + cy, p.z);
        if (_v.y < r) {
          const pen = r - _v.y; p.y += pen; _v.y += pen;
          const vn = v.y;
          if (vn < 0) { if (-vn > maxHit) { maxHit = -vn; this.impactN.copy(UP); } v.y = 0; this.applyFriction(UP, -vn); }
          this.grounded = true; this.groundN.copy(UP);
          this.groundSurface = (p.x*p.x+p.z*p.z<TOWN_R*TOWN_R || (Math.abs(p.x)<10 && p.z>0 && p.z<383)) ? 'stone':'grass';
        }
        for (let i = 0; i < near.length; i++) {
          const c = near[i];
          const pen = c.sphere(_v, r, _n);
          if (pen > 0) {
            p.addScaledVector(_n, pen); _v.addScaledVector(_n, pen);
            const vn = v.dot(_n);
            if (vn < 0) {
              const attackingFlesh = c.owner && (this.slashT >= 0 || this.spin > 0 || this.execLungeT > 0);
              const absorbed = !c.owner && !this.dead && g.input.action('forward')
                ? wallCatch(this.hooks,p,g.cam.forwardFlat,_n,-vn):0;
              const impact = (-vn-absorbed) * (c.owner ? 0.4 : 1);
              if (impact > maxHit) {
                maxHit = impact;
                this.impactN.copy(_n);
                hitHouse = c.house || blockAt(c, p);
              }
              v.addScaledVector(_n, -vn * (attackingFlesh ? 0.45 : c.owner ? 1.05 : 1.0));
              if (!attackingFlesh) this.applyFriction(_n, -vn);
              if(absorbed>0){
                v.y=Math.max(v.y,Math.min(16,absorbed*.38));
                this.climbT=0;
                this.climbing=true;
                g.audio.samples?.step(c.surface,-vn);
                g.cam.shake(.08);
              }
            }
            if (_n.y > 0.55 && !(c.owner && (this.execLungeT>0 || this.run.exit>0 ||
                this.slashT>=0 && !wasGround))) { this.grounded = true; this.groundN.copy(_n); this.groundSurface=c.surface; this.platform=c.platform??null; }
            else if (Math.abs(_n.y) < 0.35 && !c.owner) {
              this.wallN.copy(_n); this.wallT = 0.24;

            }
          }
        }
      }
    }
    if (!this.dead && !this.grabbedBy && this.mantleCD<=0 && this.wallT>0
        && -g.cam.forwardFlat.dot(this.wallN)>.52
        && g.input.action('forward') && (v.y>.5||this.hooked)) {
      const winched = nearCable(this.hooks,p);
      const n=this.wallN;
      if(probeLedge(col,p,n,r,winched?5.1:1.64,this.vault)){
        const rise=this.vault.lift;
        if(winched)for (const h of this.hooks) if(!h.owner)this.release(h);
        vaultVelocity(v,rise,TUNE.gravity,n,winched);
        this.wallT=this.climbT=this.impactT=this.jumpBuffer=0;
        this.vaultTime=this.vault.edge!==null ? .97 : Math.min(.64,.28+Math.max(0,rise)*.08);
        this.mantleCD=this.vaultTime+.11;
        if(this.vault.edge!==null)steerVault(p,v,this.vault,dt,TUNE.gravity);
        g.audio.jump();g.cam.shake(.05);
        g.cam.impactFov=Math.max(g.cam.impactFov,1.12);
      } else this.mantleCD=.054;
    }
    let rolled = false;
    if (this.grounded && !wasGround) {
      rolled = tryLandingRoll(this, maxHit);
      if (rolled) this.jumpBuffer = 0;
      g.onLand(rolled ? maxHit * 0.35 : maxHit);
      this.airTime = 0;
    }
    if (maxHit > 19 && this.impactN && !rolled) {
      this.impactT = 0.3; this.impactSpeed = maxHit;
      g.cam.impactFov = Math.max(g.cam.impactFov, clamp(maxHit * 0.04, 0.8, 2.2));
      g.vfx.sparks(p, Math.min(12, Math.floor(maxHit * 0.28)));
    }
    if (hitHouse && maxHit > 26) {
      _v2.copy(this.impactN).negate();
      if (hitHouse.pier) g.world.ramparts.strike(hitHouse, p, maxHit * 1.85);
      else g.world.damageHouse(hitHouse, p, _v2, maxHit * 1.85);
    }
    if (!this.grounded) this.airTime += dt;

    const effHit = rolled ? maxHit * 0.2 : maxHit;
    if (effHit > 25 && this.invuln <= 0) {
      const crashDmg = effHit <= 42
        ? Math.round((effHit - 23) * 0.85)
        : Math.round(16 + (effHit - 42) * 1.5);
      this.damage(crashDmg, 'crash', this.impactN);
      if (effHit > 38) g.onCrash(effHit);
      else g.onBump(effHit);
      this.invuln = 0.55;
    } else if (effHit > 15 && !this.grounded) {
      g.onBump(effHit);
    }
  }

  applyFriction(n, vn) {
    const v = this.vel;
    const tan = _v2.copy(v).addScaledVector(n, -v.dot(n));
    const ts = tan.length();
    if (ts < 1e-4) return;
    const fr = this.grounded && n.y > 0.55 ? (Math.hypot(v.x, v.z) > 14 ? 0.03 : 0.12) : 0.04;
    v.addScaledVector(tan, -Math.min(1, fr * vn / ts * 4));
  }

  startSlash() {
    if (this.blade <= 0) {
      if (this.bladeSets > 0) this.swapBlades();
      else { this.game.hud.flash('blades'); this.game.audio.click(); return; }
    }
    this.contact.reset();
    this.slashT = 0;
    this.run.sweep = false;
    this.slashHits.clear();
    this.slashSide = this.run.returning ? this.run.side : -this.slashSide || 1;
    this.game.audio.slash(this.speed);
    _v.copy(this.pos).addScaledVector(this.game.cam.forward, 1.4);
    this.game.vfx.slashArc(_v, this.game.cam.camera.quaternion, 2.2);
    this.lungeFrom = -1;
    this.cutRear = 0;
    this.cutPart = this.run.target ? null : this.nearPart;
    if (this.lock?.alive && !this.cutPart && !this.precision) {
      _v.subVectors(this.lock.nape.c, this.pos);
      const d = _v.length();
      if (d < this.strikeRadius(this.lock) && d > 0.6 && clearLine(this.game.world.col,this.pos,this.lock.nape.c)) {
        this.cutRear=rearAngle(this.lock,this.pos);
        this.cutHeading=this.lock.heading;
        this.run.attack(this.lock);
        this.contact.start(this.lock.nape.c,this.slashSide,this.run.crossed);
        if (this.run.target) {
          this.release(this.hooks[this.run.hook]);
          this.run.end();
        }
        this.lungeFrom = this.lock.runner ? this.vel.distanceTo(this.lock.runner.velocity) : this.vel.length();
        this.execTarget = this.lock;
        this.lungeSpeed = lungeSpeed(this.lungeFrom,this.mods.execRangeBonus);
        this.lungeSpeed += CLOSE.impulse;
        this.execLungeT = clamp(d / this.lungeSpeed + CLOSE.approach + (this.lock.runner ? .04 : 0), LUNGE.minDuration, LUNGE.duration);
        _v.divideScalar(d);
        const boostSpd = this.lungeSpeed;
        _v2.copy(_v).multiplyScalar(boostSpd);
        if(this.lock.runner)_v2.add(this.lock.runner.velocity);
        this.vel.lerp(_v2, 0.77);
        this.strikeSpeed = Math.max(this.strikeSpeed, boostSpd);
      }
    }
  }

  // Only a close, airborne nape hit can turn a kill into the next swing.
  // Distant shots must never propel the pilot or forcibly release the hooks.
  exitStrike(t, side, speed, perfect, link) {
    const g = this.game;
    for (const h of this.hooks) if (h.owner === t) this.release(h);
    if (!this.grounded) {
      const exit = flyThrough(g.world.col, t, this.pos, this.vel, side, speed, perfect, link ? g.titans : null);
      this.run.reward(exit, perfect);
      if (perfect) {
        this.gas = Math.min(100, this.gas + 6);
        this.dashCD = 0;
      }
    }
    if (this.lock === t) this.lock = null;
  }

  combat(dt) {
    const g = this.game;
    if (this.slashT >= 0) {
      this.slashT += dt / TUNE.slashTime;
      if (this.slashT > 1) { this.slashT = -1; this.cutPart = null; }
    }
    if (this.slashT < 0 && this.execLungeT <= 0) this.lungeFrom = -1;
    if (this.spin > 0) this.spin -= dt;
    const active = (this.slashT > 0.1 && this.slashT < 0.92) || this.spin > 0 || this.execLungeT > 0;
    if (!active || this.blade <= 0) return;
    const reach = TUNE.reach * (this.spin > 0 ? 1.45 : this.execLungeT > 0 ? LUNGE.bladeLength : 1);
    if (g.net.dueling) {
      for (const peer of g.net.peers.values()) {
        if (!peer.ready || peer.dead || this.slashHits.has(peer)) continue;
        const d = _v3.subVectors(peer.pos,this.pos).length();
        if (d < .001 || d > reach + .7) continue;
        _v3.divideScalar(d);
        if (this.spin <= 0 && g.cam.forward.dot(_v3) < .15) continue;
        if (g.world.col.raycast(this.pos,_v3,d,{dynamics:false})) continue;
        if (g.net.sendPvpHit(peer,_v3,'blade')) {
          this.slashHits.add(peer);
          this.useBlade(6);
          g.vfx.sparks(peer.pos,12);
          g.audio.steelClash(peer.pos);
          g.triggerImpact(.05,.09,.14,.6,.42);
        }
      }
    }
    const relV = this.strikeSpeedFor(Math.max(this.vel.length(), this.strikeSpeed || 0));
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive || this.slashHits.has(t)) continue;
      if (this.cutPart?.owner === t) {
        if (reachable(g.world.col, this.pos, this.cutPart, reach, _v3))
          this.strikeLimb(t, this.cutPart, relV, _v3);
        continue;
      }
      const dN = t.nape.c.distanceTo(this.pos);
      const envelope = this.execTarget===t && this.lungeFrom>=0 && this.spin<=0 ? edgeRange(t.s) : t.nape.r+reach;
      if (dN < envelope && bladeAccess(t,this.pos) && clearLine(g.world.col,this.pos,t.nape.c)) {
        this.slashHits.add(t);
        this.execLungeT = 0;
        const run = this.run;
        const rear = rearAngle(t,this.pos);
        const committed = this.execTarget === t && this.lungeFrom >= 0;
        const confirmed = inFlank(rear, committed ? this.cutRear : 0, t.heading - this.cutHeading);
        if (committed && this.contact.side) this.contact.connect(t.nape.c, this.blade);
        if (this.lungeFrom >= 0) this.vel.clampLength(0, Math.max(21, relV));
        const timed = t===run.chosen && run.timed && confirmed;
        const perfect = !this.grounded && ((relV >= 28 && (rear>ORBIT.sweet || timed)) ||
          (timed && run.crossed));
        const flight=g.engineers.flight?.school;
        const dive=!this.grounded && flight?.trial.spend();
        const base=this.napeDamage(t, relV, this.spin > 0).dmg;
        const dmg=dive?Math.round(base*1.36):base;
        const cross = run.crossed && t===run.chosen && confirmed;
        const heavy = relV > 28 || this.spin > 0 || cross;
        const r = t.hit('nape', dmg, t.nape.c, this.vel, 0, { heavy:heavy || dive, dive });
        if(dive) flight.cut(t,r);
        this.useBlade(r.result === 'kill' ? 11 : r.result === 'armor' ? 14 : 8);
        if (cross && r.result!=='deflect') {
          const duel=g.engineers.trial;
          if (duel?.kind==='duel' && duel.foe===t)duel.crosses++;
          g.vfx.doubleCrossSlash(t.nape.c, g.cam.camera.quaternion, 4.31);
          g.vfx.sparks(t.nape.c, 16);
          g.audio.steelClash(t.nape.c);
          this.gas=Math.min(100,this.gas+5);
          this.dashCD=0;
        }
        if (r.result === 'kill') {
          this.gas = Math.min(100, this.gas + 16);
          this.hp = Math.min(100, this.hp + 10);
          this.exitStrike(t, t===run.chosen ? run.cutSide : 0, relV, perfect, timed);
        } else if (!this.grounded && this.blade>0 && t.alive && !g.net.active &&
            (r.result==='armor-break' || (r.result==='nape' && perfect && t.isBoss))) {
          const departing=kickAway(g.world.col,t,this.pos,this.vel,t===run.chosen?run.cutSide:0);
          for (const h of this.hooks) if (h.owner===t) this.release(h);
          run.offer(t,departing);
        }
        g.onStrike(t, r.result, r.armorDmg || r.dealt || dmg, t.nape.c.clone(), 'blade', {speed: relV, perfect, cross});
        continue;
      }
      // Let a clear, committed attack reach the back before a hand can
      // consume it. A frontal approach still strikes the face or the arm.
      if (this.execLungeT > 0 && this.execTarget === t && bladeAccess(t,this.pos)) continue;
      let best = null, bestD = reach;
      for (let k = 0; k < t.parts.length; k++) {
        const c = t.parts[k];
        if(!exposed(c) && c.part!=='torso')continue;
        closestPointOnSegment(this.pos, c.a, c.b, _v);
        const d = _v.distanceTo(this.pos) - c.r;
        if (d < bestD) { bestD = d; best = c; _v3.copy(_v); }
      }
      if (best && best.part !== 'torso' && clearLine(g.world.col,this.pos,_v3))
        this.strikeLimb(t, best, relV, _v3);
    }
  }

  strikeLimb(t, part, speed, point) {
    this.slashHits.add(t);
    const damage = Math.round((85 + speed * 9) * this.classDef.damage * this.mods.damageBonus);
    const result = t.hit(part.part, damage, point, this.vel, part.side);
    this.useBlade(5);
    this.game.onStrike(t, result.result, damage, point.clone());
  }

  useBlade(n) {
    if (this.game.mode === 'training') n *= 0.2;
    this.blade = Math.max(0, this.blade - n * this.mods.bladeSaver);
    if (this.blade <= 0) { this.game.hud.flash('blades'); this.game.audio.bladeBreak(); }
  }
  swapBlades() {
    if (this.bladeSets <= 0 || this.blade >= 100) return;
    this.bladeSets--;
    this.blade = 100;
    this.model.triggerReloadAnim();
    this.game.audio.bladeSwap();
    this.game.hud.flash('swap');
  }

  depot(dt) {
    const maxSp = this.maxSpears;
    for (let i = 0; i < this.game.world.depots.length; i++) {
      const d = this.game.world.depots[i];
      if (Math.hypot(this.pos.x - d.pos.x, this.pos.z - d.pos.z) < d.radius && Math.abs(this.pos.y - d.pos.y) < 5) {
        const before = this.gas + this.gasCylinders * 100 + this.bladeSets + this.hp + this.spears * 20 + this.pistols.reserveMags;
        this.gas = Math.min(100, this.gas + dt * 55);
        this.gasCylinders = this.maxCylinders;
        this.gasReload = 0;
        if (this.combatStyle === 'pistols') {
          this.pistols.reserveMags = 8;
          if (!this.pistols.ammo && this.pistols.reloadT <= 0) reloadPistols(this);
        }
        this.spears = maxSp;
        this.spearRegenT = 0;
        this.hp = Math.min(100, this.hp + dt * 18);
        this.treat();
        if (this.bladeSets < this.classDef.blades && (this._dt = (this._dt || 0) + dt) > 0.3) { this._dt = 0; this.bladeSets++; }
        if (this.blade <= 0 && this.bladeSets > 0) this.swapBlades();
        else this.blade = Math.min(100, this.blade + dt * 40);
        if (this.gas + this.gasCylinders * 100 + this.bladeSets + this.hp + this.spears * 20 + this.pistols.reserveMags > before + 0.01) {
          this.game.hud.resupply(d.name);
          this._refillT = (this._refillT || 0) - dt;
          if (this._refillT <= 0) { this._refillT = 0.9; this.game.audio.refill(d.pos); }
        }
      }
    }
  }

  updateGrabbed(dt) {
    const t = this.grabbedBy;
    t.handPos(t.grabSide, this.pos);
    this.vel.set(0, 0, 0);
    const inp = this.game.input;
    if (inp.mouse.lPressed || inp.actionPressed('reel')) {
      this.struggle += 0.26;
      this.game.audio.struggle();
      this.game.cam.shake(0.22);
    }
    this.struggle = Math.max(0, this.struggle - dt * 0.08);
    if (this.struggle >= 1 && (this.blade > 0 || this.bladeSets > 0)) {
      if (this.blade <= 0) this.swapBlades();
      this.useBlade(18);
      t.hit('arm', 150, this.pos, UP, t.grabSide === 1 ? 1 : -1);
      this.game.onStrike(t, 'arm', 120, this.pos.clone());
      this.releaseGrab(t);
      t.setState('chase'); t.cooldown = 3.2;
    }
    this.animate(dt);
  }

  animate(dt) {
    const v = this.vel;
    this.speed = v.length();
    const att = this.hooked;
    const fwd = _v.set(v.x, this.grounded ? 0 : v.y * 0.55, v.z);
    if (fwd.lengthSq() < 0.5) fwd.copy(this.game.cam.forwardFlat);
    fwd.normalize();
    const fpView = this.game.cam.isFP();
    const leanDir = fpView ? _v4.copy(fwd) : fwd;
    if (fpView && !this.grabbedBy) fwd.copy(this.game.cam.forwardFlat);
    if (dt > 0) {
      _v3.subVectors(v, this.vPrev).divideScalar(dt);
      if (_v3.lengthSq() > 40000) _v3.setLength(200);
      this.accS.lerp(_v3, 1 - Math.exp(-7.5 * dt));
      this.vPrev.copy(v);
    }
    const up = _v2.copy(UP);
    if (!this.grounded) {
      const f = _v3.copy(this.accS); f.y += TUNE.gravity;
      const fl = f.length();
      up.multiplyScalar(0.62);
      if (fl > 1e-3) up.addScaledVector(f, Math.min(fl / TUNE.gravity, 1.5) * 0.65 / fl);
      up.addScaledVector(leanDir, clamp(this.speed / 36, 0, 0.72));
      if (up.lengthSq() < 1e-4) up.set(0, 1, 0);
      up.normalize();
      if (fpView) { up.addScaledVector(fwd, -up.dot(fwd)); if (up.lengthSq() < 1e-4) up.set(0, 1, 0); up.normalize(); }
    }
    if (this.grabbedBy) { fwd.set(Math.sin(this.grabbedBy.heading), 0, Math.cos(this.grabbedBy.heading)).negate(); up.copy(UP); }
    else if (this.climbing && this.wallN) { fwd.set(-this.wallN.x, 0, -this.wallN.z).normalize(); up.copy(UP); }
    else if (this.wallRun && this.wallN) { up.copy(UP).addScaledVector(this.wallN, 0.4).normalize(); }
    const sail=this.game.engineers?.flight?.school.canopy;
    const lift=sail && !fpView && !this.dead && !this.grabbedBy ? sail.reef : 0;
    if(lift){
      // Bank about the flight path, then pitch the harness forward. Leave
      // a slight bend at the waist for visibility above the leading edge.
      const weight=THREE.MathUtils.smoothstep(lift,0,1);
      _m.makeRotationY(sail.yaw);
      _q.setFromRotationMatrix(_m);
      _v3.set(0,0,1).applyQuaternion(_q);
      _v4.set(Math.cos(sail.yaw),0,-Math.sin(sail.yaw));
      _v3.applyAxisAngle(_v4,-sail.pitch);
      _v4.applyAxisAngle(_v3,sail.bank);
      _n.crossVectors(_v3,_v4).normalize();
      _n.applyAxisAngle(_v4,.87);
      up.lerp(_n,weight).normalize();
      fwd.lerp(_v3.applyAxisAngle(_v4,.87),weight).normalize();
    }
    const right = _n.crossVectors(up, fwd);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const f2 = _v3.crossVectors(right, up).normalize();
    _m.makeBasis(right, up, f2);
    _q.setFromRotationMatrix(_m);
    this.quat.slerp(_q, 1 - Math.exp(-(this.grounded ? 14 : 7.5) * dt));
    _v.set(0, this.grounded ? -0.05 : 0, 0).add(this.pos);
    const rawLat = v.dot(this.game.cam.rightFlat);
    const rawFwd = v.dot(this.game.cam.forwardFlat);
    this.smoothLat = damp(this.smoothLat || 0, rawLat, 7.5, dt);
    this.smoothFwd = damp(this.smoothFwd || 0, rawFwd, 7.5, dt);
    this.swingBank = this.grounded || this.run.target ? 0 : this.hooks[0].swing.bank + this.hooks[1].swing.bank;
    const spread = this.slingAnim > 0 && !this.grounded && !this.run.target && !att ?
      Math.sin(Math.PI * this.slingAnim / .48) * this.slingSide * (this.slingGold ? 1 : .64) : 0;
    if(this.contact.side && !Number.isFinite(this.contact.age)) {
      if (this.execLungeT>0 && this.execTarget?.alive) this.contact.approach(this.pos,this.execTarget);
      else this.contact.reset();
    }
    this.model.update(dt, _v, this.quat, {
      gun: this.game.cannon?.mounted,
      contact: this.contact,
      grounded: this.grounded && !att,
      speed: this.grounded ? Math.hypot(v.x, v.z) : this.speed,
      vel: v,
      latVel: this.smoothLat,
      fwdVel: this.smoothFwd,
      lookSwayX: this.game.cam.swayYaw || 0,
      lookSwayY: this.game.cam.swayPitch || 0,
      bank: this.run.target && att ? this.run.side : this.swingBank,
      cross: this.run.sweep && this.slashT>=0,
      sail:lift,
      trim:sail?.bank??0,
      flyby: spread || this.run.exitSide * Math.sin(Math.PI*this.run.exit/.49),
      charge: this.charge,
      wall: this.climbing ? 'climb' : this.wallRun ? 'run' : null,
      hooked: att,
      spin: this.spin > 0 || this.charge > 0.4,
      slashT: this.slashT,
      slashSide: this.slashSide || 1,
      grabbed: !!this.grabbedBy,
      invuln: this.invuln,
      injuries: this.injuries,
      fp: fpView && !this.game.engineers?.trial?.bladesOnly,
      replayPose: this.game.engineers?.trial?.bladesOnly,
      pitch: this.game.cam.pitch,
      spears: this.spears,
      pistols: this.combatStyle === 'pistols' ? this.pistols : null,
      blade: this.contact.blade(this.blade),
      showcase: this.game.cam.customizing && !this.game.started,
    });
  }
}
