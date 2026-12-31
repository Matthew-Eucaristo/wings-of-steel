import { Embers } from './entities/embers.js';
import { bindFighter, releaseFighter } from './entities/rigLibrary.js';
import { skinTextures } from './textures.js';
import { trackingRate } from './combat/approach.ts';
import { poseHand } from './entities/grasp.js';
import { poseFace } from './entities/visage.js';
import { clearStrike, WINDUP } from './combat/evade.ts';
import { Chase, resolveStructures } from './navigation.js';
import { confine } from './field.js';
import { adjustDetail } from './entities/distance.js';
import * as THREE from 'three';
import { advanceGait, gaitState, poseLegs } from './entities/gait.js';
import { Capsule } from './collision.js';
import { clamp, damp, lerp, rand, randSign, angleDiff } from './util.js';
import { napeHealth, napeArmor, BOSS_HIT_CAP } from './combat/vitals.js';
import { BOSS_TYPES } from './progression.js';
import { createLimbStatus, createRagdollState, initTitanRagdoll, stepTitanRagdoll, applyLocationalInjury, regenLimbStatus } from './combat/anatomy.ts';

const _qIK = new THREE.Quaternion(), AX_X = new THREE.Vector3(1, 0, 0);
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);

export const TITAN_NAMES = { sprinter: 'Sprinter', normal: 'Standard', abnormal: 'Abnormal', tank: 'Brute', armored: 'Armored', crawler: 'Stalker', beast: 'Siege Hurler', warhammer: 'Forge Sentinel', founder: 'Sovereign' };
export { BOSS_HIT_CAP };

function skinMaterial(tone) {
  const skin = skinTextures();
  const m = new THREE.MeshStandardMaterial({ color: tone, map: skin.map, normalMap: skin.normalMap, roughness: 0.72, metalness: 0 });
  m.normalScale.set(1.6, 1.6);
  const u = { uHit: { value: 0 }, uDead: { value: 0 }, uWarn: { value: 0 } };
  m.userData.u = u;
  m.customProgramCacheKey = () => 'titan-skin-v5';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHit = u.uHit;
    sh.uniforms.uDead = u.uDead;
    sh.uniforms.uWarn = u.uWarn;
    // Bind veins and furrows to each articulated segment before the skin
    // transform. Only contact grime should depend on height above the ground.
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vHide;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHide.xyz=position;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHide.w = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHit; uniform float uDead; uniform float uWarn; varying vec4 vHide;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 pHide = vHide.xyz;
        float mott = sin(pHide.x*3.7+pHide.y*1.9)*sin(pHide.z*2.7-pHide.y*2.1)*.5+.5;
        float mott2 = sin(pHide.x*8.3-pHide.z*5.1)*sin(pHide.y*7.7+pHide.x*2.2)*.5+.5;
        float tendon = pHide.x*42.+pHide.z*24.+sin(pHide.y*6.1+pHide.z*4.2)*2.4;
        float stria = sin(tendon)*.5*(1.-smoothstep(.8,3.,fwidth(tendon)))+.5;
        diffuseColor.rgb *= mix(vec3(.81,.76,.80),vec3(1.1,1.,.93),mott);
        diffuseColor.rgb *= mix(vec3(.89,.83,.81),vec3(1.03,1.,.99),mott2);
        diffuseColor.rgb *= mix(vec3(.88,.85,.84),vec3(1.),smoothstep(.18,.88,stria));
        diffuseColor.rgb *= mix(vec3(.46,.38,.31),vec3(1.),smoothstep(.1,2.3,vHide.w));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ndv = max(0.0, 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))));
        float rim = ndv * ndv * sqrt(ndv);
        float sss = pow(ndv, 1.65) * (0.28 + 0.14 * mott);
        totalEmissiveRadiance += vec3(0.55, 0.17, 0.11) * (rim * 0.24 + sss * 0.14);
        totalEmissiveRadiance += vec3(1.0, 0.22, 0.08) * uHit * (0.48 + rim * 1.15);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.32, 0.3), uDead);
        totalEmissiveRadiance += vec3(0.95, 0.32, 0.1) * uDead * rim * 0.65;
        totalEmissiveRadiance += vec3(1.0, 0.44, 0.07) * uWarn * (0.24 + rim * 1.85);`);
  };
  return m;
}

export class Titan {
  constructor(game, pos, opts = {}) {
    this.game = game;
    this.type = opts.type ?? 'normal';
    const isBoss = (this.isBoss = BOSS_TYPES.includes(this.type));
    const isTank = this.type === 'tank';
    const isSprinter = this.type === 'sprinter';
    const isCrawler = this.type === 'crawler';
    this.height = opts.height ?? (this.type === 'founder' ? 24 : isBoss ? 20 : isTank ? rand(17, 20.5) : isCrawler ? rand(6.8, 8.8) : isSprinter ? rand(8, 10.5) : rand(11.5, 15.5));
    this.passive = !!opts.passive;
    this.s = this.height / 10;
    this.seed = opts.seed ?? Math.floor(Math.random() * 1e9);
    this.alive = true;
    this.state = opts.instant ? 'chase' : 'emerge';
    this.stateT = 0;
    this.heading = Math.random() * Math.PI * 2;
    this.walkPhase = 0;
    this.speed = 0;
    this.napeHP = napeHealth(this.type);
    this.hp = this.napeHP;
    this.maxArmor = napeArmor(this.type);
    this.armor = this.maxArmor;
    this.limbs = createLimbStatus();
    this.ragdoll = createRagdollState();
    const gateBoss = this.type === 'founder' && game.engineers?.winches;
    this.specialCD = gateBoss ? 2.53 : rand(4.5, 7.5);
    this.invocation = null;
    if (isBoss) game.audio.samples?.primeForge();
    this.fleeT = 0;
    this.regen = 0;
    this.hitFlash = 0;
    this.recoil = 1;
    this.lean = 0;
    this.hitTwist = 0;
    this.hitTilt = 0;
    this.blind = 0;
    this.armCut = [0, 0];
    this.legCut = 0;
    this.stumpBleedT = 0;
    this.grabSide = 1;
    this.cooldown = rand(1.0, 2.2);
    this.throwCD = rand(3.5, 7.0);
    this.leapCD = rand(3.5, 6.5);
    this.guardT = 0;
    this.leapVel = new THREE.Vector3();
    this.leapAir = false;
    this.stuckT = 0; this.chase=new Chase();
    this.steamT = 0;
    this.deadT = 0;
    this.gait = gaitState(this.type);
    this.squadMarked = false;
    this.armAim = [
      { active: false, t: new THREE.Vector3(), w: 0, ik: false },
      { active: false, t: new THREE.Vector3(), w: 0, ik: false },
    ];
    this._mouth = new THREE.Vector3();
    this._hand = new THREE.Vector3();
    this._front = new THREE.Vector3();
    bindFighter(this, opts, skinMaterial);
    this.cinders = new Embers(this);
    this.root.position.copy(pos);
    this.root.rotation.y = this.heading;
    game.scene.add(this.root);
    this.parts = [];
    this.makeHitboxes();
    this.nape = { c: new THREE.Vector3(), r: 1.32 * this.s };
    this.update(0);
  }

  selectDetail(camera, quality) {
    const pin = !!this.invocation || !!this.flight || !!this.runner || this.heldRock?.visible || this.armCut[0] > 0 || this.armCut[1] > 0 || this.deadT > 0;
    adjustDetail(this, this.body, camera, quality, this.height, 3.65, pin);
    if (this.distanceMesh.visible) {
      this.distanceMesh.material.emissive.setRGB(this.warnGlow * .8 + this.hitFlash, this.hitFlash * .32, .025 * this.hitFlash);
    }
  }

  makeHitboxes() {
    const s = this.s;
    const def = (kind, a, b, ar, br, r, side = 0, extra = {}) => {
      const c = new Capsule(new THREE.Vector3(), new THREE.Vector3(), r * s, { surface: 'flesh', owner: this, part: kind });
      c.side = side; c.ja = a; c.jb = b; c.la = ar; c.lb = br; Object.assign(c, extra);
      this.parts.push(c);
      return c;
    };
    def('torso', this.spine, this.chest, new THREE.Vector3(0, 0.4, 0), new THREE.Vector3(0, 0.1, 0), 1.0 * this.prop.girth);
    def('head', this.head, this.head, new THREE.Vector3(0, 0.15 * this.prop.head, 0.05), new THREE.Vector3(0, 0.7 * this.prop.head, 0), 0.85 * this.prop.head);
    def('neck', this.neck, this.head, new THREE.Vector3(), new THREE.Vector3(), 0.52);
    for (let i = 0; i < 2; i++) {
      const sd = i === 0 ? -1 : 1;
      def('arm', this.shoulders[i], this.elbows[i], new THREE.Vector3(), new THREE.Vector3(), 0.44, sd);
      def('arm', this.elbows[i], this.wrists[i], new THREE.Vector3(), new THREE.Vector3(), 0.36, sd, { isForearm: true, armIdx: i });
      def('hand', this.wrists[i], this.wrists[i], new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, -0.8, 0), 0.4, sd, { isForearm: true, armIdx: i });
      def('leg', this.thighs[i], this.knees[i], new THREE.Vector3(), new THREE.Vector3(), 0.55, sd);
      def('ankle', this.knees[i], this.ankles[i], new THREE.Vector3(), new THREE.Vector3(), 0.45, sd);
    }
  }

  updateHitboxes() {
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < this.parts.length; i++) {
      const c = this.parts[i];
      if ((c.isForearm && this.armCut[c.armIdx] > 1.2) || (c.part === 'wing' && (!this.alive || this.flight.wings.sides[c.wingIndex].broken>0))) {
        c.a.set(0, -999, 0);
        c.b.set(0, -999, 0);
        continue;
      }
      c.a.copy(c.la).applyMatrix4(c.ja.matrixWorld);
      c.b.copy(c.lb).applyMatrix4(c.jb.matrixWorld);
    }
    this.nape.c.set(0, 0.45, -0.5).applyMatrix4(this.neck.matrixWorld);
  }

  handPos(i, out) { return out.set(0, -0.55, this.state === 'grab' ? .324 : .05).applyMatrix4(this.wrists[i].matrixWorld); }
  mouthPos(out) { return out.set(0, (.17 - this.gape * .16) * this.prop.head, .87 * this.prop.head).applyMatrix4(this.head.matrixWorld); }

  setState(s) {
    this.state = s;
    this.stateT = 0;
    this.didStrike = false;
    this.evaded = false;
    this.whooshed = false;
    this.nearMissed = false;
    if (this.heldRock) this.heldRock.visible = false;
  }

  finishAttack(cooldown) {
    this.cooldown = cooldown;
    if (this.evaded) {
      this.guardT = 0;
      this.stagger(this.isBoss ? 1.15 : 1.85);
    } else this.setState('chase');
  }

  aimArm(i, target, w, ik = false) {
    if (this.armCut[i] > 1.2) return;
    const slot = this.armAim[i];
    slot.active = true;
    slot.t.copy(target);
    slot.w = w;
    slot.ik = ik;
  }
  applyArmAim() {
    for (let i = 0; i < 2; i++) {
      const a = this.armAim[i];
      if (a.active) {
        this._aim(i, a.t, a.w, a.ik);
        a.active = false;
      }
    }
  }
  _aim(i, target, w, ik) {
    const sh = this.shoulders[i], el = this.elbows[i];
    sh.parent.updateMatrixWorld(true);
    const local = sh.parent.worldToLocal(_v.copy(target)).sub(sh.position);
    const d = local.length();
    if (d < 1e-5) return;
    _q.setFromUnitVectors(DOWN, local.divideScalar(d));
    let bend = 0.15;
    if (ik) {
      const a = el.position.length(), b = this.wrists[i].position.length() + 0.55;
      const dc = clamp(d, Math.abs(a - b) + 0.05, a + b - 0.05);
      bend = Math.PI - Math.acos(clamp((a * a + b * b - dc * dc) / (2 * a * b), -1, 1));
      _qIK.setFromAxisAngle(AX_X, Math.acos(clamp((a * a + dc * dc - b * b) / (2 * a * dc), -1, 1)));
      _q.multiply(_qIK);
    }
    sh.quaternion.slerp(_q, w);
    el.rotation.x = lerp(el.rotation.x, -bend, w);
  }

  stagger(dur = 3.5) {
    if (!this.alive) return;
    if (this.state === 'grab') this.game.player.releaseGrab(this);
    this.legCut = Math.max(this.legCut, dur);
    this.setState('kneel');
  }

  hit(part, dmg, point, dir, side = 0, opts = {}) {
    if (!this.alive) return { result: 'none' };
    this.game.world?.curfew?.release(this);
    this.hitFlash = 1;
    // Let the blade connect before the upper body pitches away.
    this.recoil = part === 'nape' ? 0 : 1;
    this.hitTwist = randSign() * 0.45;
    this.hitTilt = 0.35;
    const g = this.game;
    if (this.flight && part === 'wing') return this.flight.breakWing(side,point);
    applyLocationalInjury(this, part, side, dmg);
    if (part === 'nape') {
      if (this.guardT > 0 && !opts.explosive && !opts.heavy) {
        return { result: 'deflect' };
      }
      if (this.armor > 0) {
        const armorMult = opts.explosive ? 2.8 : opts.heavy ? 1.55 : 0.55;
        const armorDmg = Math.max(opts.dive ? this.armor : 0, Math.round(dmg * armorMult));
        this.armor -= armorDmg;
        if (this.armor <= 0) {
          this.armor = 0;
          if (this.napePlateMesh) this.napePlateMesh.visible = false;
          if(this.runner)this.runner.breakGuard();
          else this.stagger(5.5);
          // A full-speed dive drives a blade through the split plate. Leave
          // the last cut to the player and respect the boss damage ceiling.
          const pierce = opts.dive ? Math.max(0,Math.min(this.hp-1,Math.round(this.napeHP*.24),dmg)) : 0;
          if (pierce) {
            this.hp-=pierce;
            this.regen=this.isBoss?7:3.5;
            if (this.napeScar) this.napeScar.visible=true;
          }
          return { result: 'armor-break', armorDmg, dealt:pierce };
        }
        return { result: 'armor', armorDmg };
      }
      if (this.isBoss) dmg = Math.min(dmg, Math.round(this.napeHP * BOSS_HIT_CAP));
      if (dmg >= this.hp) {
        if (this.napeScar) this.napeScar.visible = true;
        this.hp = 0;
        this.die(dir);
        return { result: 'kill', dealt: dmg };
      }
      this.hp -= dmg;
      this.regen = this.isBoss ? 7 : 3.5;
      if (this.napeScar) this.napeScar.visible = true;
      if ((this.isBoss || this.type === 'tank') && this.armCut[1] <= 1.2 && this.state === 'chase') {
        this.guardT = this.isBoss ? 1.6 : 1.35;
        if (this.isBoss) g.audio.roar(this.root.position, this.height, 0.7);
      } else if (this.hp < this.napeHP * 0.36 && !this.isBoss && this.state === 'chase') {
        this.setState('flee');
        this.fleeT = 4.2;
        g.audio.roar(this.root.position, this.height, 0.55);
      }
      return { result: 'nape', dealt: dmg };
    }
    if (part === 'ankle' || part === 'leg') {
      this.legCut = (this.type === 'armored' ? 4.8 : 6.5) + dmg / 280;
      if (this.state !== 'grab') this.setState('kneel');
      if (!this.flight) g.vfx.bloodPool(this.root.position, 2.2 * this.s);
      g.audio.roar(this.root.position, this.height, 0.8);
      return { result: 'ankle' };
    }
    if (part === 'arm' || part === 'hand') {
      const i = side === 1 ? 1 : 0;
      const wasIntact = this.armCut[i] <= 1.2;
      this.armCut[i] = 8.5;
      if (wasIntact) {
        const elbowWorld = this.elbows[i].getWorldPosition(_v);
        g.vfx.severedLimb(elbowWorld, dir, this.s);
        g.audio.limbSever(elbowWorld);
      }
      if (this.state === 'grab' && i === this.grabSide) {
        g.player.releaseGrab(this);
        this.setState('chase');
      } else if (this.state === 'throw' && i === 1) {
        this.setState('chase');
      }
      return { result: 'arm' };
    }
    if (part === 'head' || part === 'neck') {
      this.blind = 5.5;
      if (this.state === 'throw' || this.state === 'reach') this.setState('chase');
      return { result: 'eyes' };
    }
    return { result: 'deflect' };
  }

  get label() {
    return (this.flight?.name || this.runner?.name || TITAN_NAMES[this.type] || 'Titan') + ' ' + Math.round(this.height) + 'm';
  }

  threatInfo() {
    if (!this.alive || this.evaded) return null;
    if(this.flight)return this.flight.warning;
    if(this.runner)return this.runner.warning;
    if (this.state === 'invoke' && this.invocation) {
      const c = this.invocation;
      if (c.clock >= c.windup) return null;
      return { kind: c.kind, windup: c.clock / c.windup, active: false, special: true };
    }
    const t = this.stateT;
    if (this.state === 'swipe') return { kind: 'swipe', windup: Math.min(1, t / WINDUP.swipe), active: t > WINDUP.swipe && t < 0.95 * 0.82 };
    if (this.state === 'slam') return { kind: 'slam', windup: Math.min(1, t / WINDUP.slam), active: t > 1.15 * 0.78 && t < 1.15 * 0.9 };
    if (this.state === 'throw') return { kind: 'throw', windup: Math.min(1, t / (1.25 * 0.76)), active: false };
    if (this.state === 'reach') return { kind: 'grab', windup: Math.min(1, t / WINDUP.reach), active: t > WINDUP.reach && t < 1.45 * 0.84 };
    if (this.state === 'leap') return { kind: 'leap', windup: Math.min(1, t / WINDUP.leap), active: t >= WINDUP.leap };
    if (this.lunge > 0) return { kind: 'lunge', windup: 1, active: true };
    return null;
  }

  die(dir) {
    this.alive = false;
    this.squadMarked = false;
    this.setState('dead');
    initTitanRagdoll(this, dir);
    this.flight?.death();
    this.runner?.death();
    this.cinders.ignite();
    if (this.game.player.grabbedBy === this) this.game.player.releaseGrab(this);
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    this.stateT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    this.recoil = Math.min(1,this.recoil + dt*10);
    this.hitTwist = damp(this.hitTwist, 0, 8, dt);
    this.hitTilt = damp(this.hitTilt, 0, 8, dt);
    this.mat.userData.u.uHit.value = this.hitFlash;
    const th = this.threatInfo();
    const warnTarget = th ? (th.active ? 1 : 0.35 + th.windup * 0.65) * (0.75 + Math.sin(g.elapsed * 26) * 0.25) : 0;
    this.warnGlow = damp(this.warnGlow || 0, warnTarget, 14, dt || 0.016);
    this.mat.userData.u.uWarn.value = this.warnGlow;
    this.blind = Math.max(0, this.blind - dt);

    for (let i = 0; i < 2; i++) {
      if(this.alive)this.armCut[i] = Math.max(0, this.armCut[i] - dt);
      const cut = this.armCut[i];
      if (cut > 1.2) {
        this.elbows[i].visible = false;
        this.stumps[i].visible = true;
      } else if (cut > 0) {
        this.elbows[i].visible = true;
        this.elbows[i].scale.setScalar(clamp(1 - cut / 1.2, 0.08, 1));
        this.stumps[i].visible = true;
      } else {
        this.elbows[i].visible = true;
        this.elbows[i].scale.setScalar(1);
        this.stumps[i].visible = false;
      }
    }
    if (this.alive && (this.armCut[0] > 0 || this.armCut[1] > 0) && dt > 0) {
      this.stumpBleedT += dt;
      if (this.stumpBleedT > 0.14) {
        this.stumpBleedT = 0;
        for (let i = 0; i < 2; i++) {
          if (this.armCut[i] > 0) {
            this.stumps[i].getWorldPosition(_v);
            g.vfx.wisp(_v, this.s * 0.9);
            if (this.armCut[i] > 4) g.vfx.bloodSpray(_v, DOWN, 3, 0.5);
          }
        }
      }
    }

    if (this.flight && this.alive) return this.flight.update(dt);
    if(this.runner && this.alive)return this.runner.update(dt);
    if(this.awaitDuel && this.alive){
      this.speed=0;
      this.animate(dt,0);
      this.updateHitboxes();
      return;
    }
    if (this.exercise && this.alive) {
      this.speed=0;
      const elapsed=g.engineers.trial?.time || 0;
      this.heading=this.root.rotation.y=this.exercise.yaw + Math.sin(this.exercise.phase+elapsed*1.27)*.48;
      this.animate(dt,0);
      this.updateHitboxes();
      return;
    }
    if (this.huntId !== undefined && this.alive) {
      this.speed = 0;
      this.heading = 0;
      this.animate(dt,0);
      this.updateHitboxes();
      return;
    }
    if (!this.alive) { this.updateDead(dt); return; }
    if (this.regen > 0) this.regen -= dt;
    else {
      this.hp = Math.min(this.napeHP, this.hp + dt * (this.state === 'flee' ? 42 : this.isBoss ? 5 : 16));
      regenLimbStatus(this, dt);
      if (this.napeScar && this.hp >= this.napeHP) this.napeScar.visible = false;
    }
    this.cooldown -= dt;
    this.throwCD -= dt;
    this.specialCD -= dt;
    this.leapCD = (this.leapCD || 0) - dt;
    this.guardT = Math.max(0, (this.guardT || 0) - dt);
    this.lungeCD = (this.lungeCD || 0) - dt;
    const pos = this.root.position;
    const s = this.s;
    let targetSpeed = 0;
    let lean = 0;
    let wantHeading = this.heading;
    const abn = this.type === 'abnormal';
    const isBoss = this.isBoss;
    const isTank = this.type === 'tank';
    const isSprinter = this.type === 'sprinter';
    const isCrawler = this.type === 'crawler';

    const convoyPos = g.engineers?.getThreatAttractor(pos, this.type);
    const lure = g.world.curfew?.listeners.get(this);
    const rushing = g.engineers?.hunt?.runner(this);
    const rushPoint = rushing && g.engineers.hunt.path.steer(pos);
    const chasePos = g.engineers?.batteries?.salvo.aimAt(this) || rushPoint || lure || convoyPos || p.pos;
    const chasingPlayer = chasePos === p.pos;
    const toT = _v2.subVectors(chasePos, pos);
    const distH = Math.hypot(toT.x, toT.z);
    const toPlayer = _v3.subVectors(p.pos, pos);
    const playerDistH = Math.hypot(toPlayer.x, toPlayer.z);
    const reach = 4.2 * s * this.prop.arm;
    const canSee = this.blind <= 0 && (!p.dead || !!convoyPos);

    if (this.state === 'emerge') {
      this.body.position.y = lerp(-this.height * 0.4, 0, Math.min(1, this.stateT / 1.8));
      if (Math.random() < dt * 28) {
        _v.set(pos.x + rand(-3, 3) * s, pos.y + rand(2, 9) * s, pos.z + rand(-3, 3) * s);
        g.vfx.steam(_v, s * 2.5, 1.5);
      }
      if (this.stateT > 1.8) {
        this.body.position.y = 0;
        this.setState(this.passive ? 'wander' : 'chase');
        g.vfx.debris(pos, 8, 8);
        g.vfx.dust(pos, s * 3, 14);
      }
    } else if (this.state === 'kneel') {
      this.legCut -= dt;
      if (this.legCut <= 0) this.setState('chase');
    } else if (this.state === 'flee') {
      this.fleeT -= dt;
      wantHeading = Math.atan2(-toPlayer.x, -toPlayer.z);
      targetSpeed = 5.4 * Math.sqrt(s);
      lean = 0.35;
      this.guardT = Math.max(this.guardT, 0.35);
      if (Math.random() < dt * 10) g.vfx.wisp(this.nape.c, s * 1.4);
      if (this.fleeT <= 0 || this.hp > this.napeHP * 0.62) this.setState('chase');
    } else if (this.state === 'grab') {
      const i = this.grabSide;
      const t = clamp(this.stateT / 3.8, 0, 1);
      const mouth = this.mouthPos(this._mouth);
      this._front.set(Math.sin(this.heading), 0.2, Math.cos(this.heading)).multiplyScalar(2.6 * s * (1 - t));
      mouth.add(this._front);
      this.aimArm(i, mouth, lerp(0.6, 1, Math.min(1, t * 2)), true);
      if (this.stateT > 4.2) { p.eaten(this); this.setState('chase'); this.cooldown = 4.5; }
    } else if (this.state === 'swipe') {
      const dur = 0.95;
      const t = this.stateT / dur;
      wantHeading = Math.atan2(toPlayer.x, toPlayer.z);
      targetSpeed = 0.6 * s;
      const side = this.grabSide;
      const sg = side === 1 ? 1 : -1;
      const ang = t < 0.48 ? lerp(0, -sg * 1.4, t / 0.48) : lerp(-sg * 1.4, sg * 1.65, (t - 0.48) / 0.52);
      const tgt = _v.set(
        pos.x + Math.sin(this.heading + ang) * reach * 1.05,
        clamp(p.pos.y, pos.y + 1.5 * s, pos.y + this.height * 0.85),
        pos.z + Math.cos(this.heading + ang) * reach * 1.05,
      );
      this.aimArm(side, tgt, 0.92);
      if (t > 0.48 && !this.whooshed) {
        this.whooshed = true;
        g.audio.whoosh(this.handPos(side, this._hand), s);
      }
      if (t > 0.48 && t < 0.82 && !this.didStrike && this.armCut[side] <= 1.2) {
        const hp = this.handPos(side, this._hand);
        _v.set(Math.sin(this.heading), 0, Math.cos(this.heading));
        g.world.destroyNear(hp, 2.2 * s, 95, _v);
        if (!p.dead && p.invuln <= 0 && hp.distanceTo(p.pos) < 1.55 * s + 0.8 && !this.evaded && clearStrike(g.world.col, this, p)) {
          const committed = ((p.slashT > 0.05 && p.slashT < 0.95) || p.spin > 0) && p.vel.length() > 14;
          if (!committed) {
            this.didStrike = true;
            _v.subVectors(p.pos, pos).setY(0.45).normalize();
            p.knockback(_v, 17, 13);
            g.vfx.dust(hp, 2.8 * s, 10);
          } else if (!this.nearMissed) {
            this.nearMissed = true;
            g.hud.pop(p.pos, 'CLOSE CALL!', 'small');
            g.audio.dash();
            p.gas = Math.min(100, p.gas + 6);
          }
        }
      }
      if (t >= 1) this.finishAttack(rand(1.1, 2.2));
    } else if (this.state === 'leap') {
      wantHeading = Math.atan2(toPlayer.x, toPlayer.z);
      if (this.stateT < 0.45) {
        targetSpeed = 0;
        lean = 0.65;
        this.body.position.y = -0.7 * s * Math.sin((this.stateT / 0.45) * Math.PI * 0.5);
      } else {
        if (!this.leapAir) {
          this.leapAir = true;
          const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z;
          const dh = Math.max(6, Math.hypot(dx, dz));
          const flyT = clamp(dh / 28, 0.55, 1.15);
          this.leapVel.set(dx / flyT, clamp((p.pos.y - pos.y) / flyT + 14 * flyT, 14, 24), dz / flyT);
          g.audio.roar(pos, this.height, 0.75);
          g.audio.whoosh(pos, s * 1.3);
        }
        this.leapVel.y -= 28 * dt;
        pos.addScaledVector(this.leapVel, dt);
        if(resolveStructures(this,dt,true)){
          this.leapVel.x*=.18;
          this.leapVel.z*=.18;
          this.leapVel.y=Math.min(0,this.leapVel.y);
        }
        confine(pos,g.arena,24);
        this.body.position.y = 0;
        lean = 0.72;
        if (!p.dead && p.invuln <= 0 && !this.didStrike && pos.distanceTo(p.pos) < 2.2 * s + 1.2 && !this.evaded && clearStrike(g.world.col, this, p)) {
          const committed = ((p.slashT > 0.05 && p.slashT < 0.95) || p.spin > 0) && p.vel.length() > 14;
          if (!committed) {
            this.didStrike = true;
            _v.copy(this.leapVel).setY(6).normalize();
            p.knockback(_v, 18, 15);
          } else if (!this.nearMissed) {
            this.nearMissed = true;
            g.hud.pop(p.pos, 'CLOSE CALL!', 'small');
            p.gas = Math.min(100, p.gas + 6);
          }
        }
        if (pos.y <= 0 && this.leapVel.y < 0) {
          pos.y = 0;
          this.leapAir = false;
          g.vfx.dust(pos, 4.5 * s, 16);
          g.audio.fall(pos, this.height * 0.7);
          g.world.destroyNear(pos, 3.2 * s, 110, this.leapVel);
          this.finishAttack(1.4);
          this.leapCD = rand(5.5, 9.0);
        }
      }
    } else if (this.state === 'slam') {
      const dur = 1.15;
      const t = this.stateT / dur;
      targetSpeed = 0;
      const liftY = t < 0.58 ? lerp(this.height * 0.6, this.height * 1.25, t / 0.58) : lerp(this.height * 1.25, 0.6, (t - 0.58) / 0.42);
      for (let i = 0; i < 2; i++) {
        const sg = i === 1 ? 1 : -1;
        _v.set(pos.x + Math.sin(this.heading + sg * 0.25) * 3.2 * s, pos.y + liftY, pos.z + Math.cos(this.heading + sg * 0.25) * 3.2 * s);
        this.aimArm(i, _v, 0.92);
      }
      if (t >= 0.58 && !this.whooshed) {
        this.whooshed = true;
        g.audio.whoosh(_v.set(pos.x + Math.sin(this.heading) * 3.2 * s, pos.y + this.height * 0.6, pos.z + Math.cos(this.heading) * 3.2 * s), s * 1.3);
      }
      if (t >= 0.82 && !this.didStrike) {
        this.didStrike = true;
        const impactPt = _v.set(pos.x + Math.sin(this.heading) * 3.4 * s, 0.3, pos.z + Math.cos(this.heading) * 3.4 * s);
        g.vfx.dust(impactPt, 6.5 * s, 26);
        g.vfx.impactRing(impactPt, _v2.set(0, 1, 0), 9 * s, 0xffd29a, 0.32);
        g.audio.fall(impactPt, this.height);
        g.cam.shake(clamp(1 - impactPt.distanceTo(p.pos) / 85, 0.15, 0.85));
        g.world.destroyNear(impactPt, 4.2 * s);
        if (!p.dead && p.invuln <= 0 && p.pos.distanceTo(impactPt) < 8.5 * s && p.pos.y < 6.5 * s && !this.evaded && clearStrike(g.world.col, this, p, impactPt) && clearStrike(g.world.col, this, p)) {
          _v2.subVectors(p.pos, impactPt).setY(0.85).normalize();
          p.knockback(_v2, 19, 16);
        }
      }
      if (t >= 1) this.finishAttack(rand(1.8, 3.0));
    } else if (this.state === 'invoke') {
      const target = this.invocation.target;
      wantHeading = Math.atan2(target.x-pos.x, target.z-pos.z);
      lean = g.shifters.pose(this);
    } else if (this.state === 'throw') {
      const dur = 1.25;
      const t = this.stateT / dur;
      wantHeading = Math.atan2(toT.x, toT.z);
      targetSpeed = 0;
      if (this.heldRock) this.heldRock.visible = t > 0.22 && t < 0.76;
      if (t < 0.45) {
        _v.set(pos.x + Math.sin(this.heading + 0.35) * 2.2 * s, pos.y + 0.6, pos.z + Math.cos(this.heading + 0.35) * 2.2 * s);
        this.aimArm(1, _v, 0.9);
      } else if (t < 0.76) {
        _v.set(pos.x - Math.sin(this.heading) * 1.5 * s, pos.y + this.height * 1.18, pos.z - Math.cos(this.heading) * 1.5 * s);
        this.aimArm(1, _v, 0.92);
      } else {
        _v.set(pos.x + Math.sin(this.heading) * 4.2 * s, pos.y + this.height * 0.75, pos.z + Math.cos(this.heading) * 4.2 * s);
        this.aimArm(1, _v, 0.95);
        if (!this.didStrike && this.armCut[1] <= 1.2) {
          this.didStrike = true;
          const launchPt = this.handPos(1, this._hand);
          if (!g.engineers?.batteries?.salvo.throw(this, launchPt)) g.spawnBoulder?.(launchPt, chasePos, 1.05 * s, this);
          g.audio.boulderThrow(launchPt);
        }
      }
      if (t >= 1) { this.setState('chase'); this.throwCD = rand(6.5, 10.5); this.cooldown = 1.6; }
    } else {
      if (!canSee || this.passive) {
        if (this.state !== 'wander') this.setState('wander');
        if (this.stateT > 4 || !this.wanderH) { this.wanderH = Math.random() * Math.PI * 2; this.stateT = 0; }
        wantHeading = this.wanderH;
        targetSpeed = 1.1 * s;
        if (!this.passive && canSee) this.setState('chase');
      } else if (this.state === 'reach') {
        const i = this.grabSide;
        const t = this.stateT / 1.45;
        const w = Math.sin(Math.min(1, t) * Math.PI);
        const tgt = _v.copy(p.pos).addScaledVector(p.vel, -0.06);
        if (this.armCut[i] <= 1.2) this.aimArm(i, tgt, w * 0.9);
        wantHeading = Math.atan2(toPlayer.x, toPlayer.z);
        targetSpeed = 0.35 * s;
        if (t > 0.42 && !this.whooshed) {
          this.whooshed = true;
          g.audio.whoosh(this.handPos(i, this._hand), s);
        }
        if (this.armCut[i] <= 1.2 && t > 0.42 && t < 0.84 && !p.grabbedBy && p.invuln <= 0 && !p.dead) {
          const hp = this.handPos(i, this._hand);
          if (hp.distanceTo(p.pos) < 1.1 * s + 0.55 && !this.evaded && clearStrike(g.world.col, this, p)) {
            const speed = p.vel.length();
            const committed = ((p.slashT > 0.05 && p.slashT < 0.95) || p.spin > 0) && speed > 10;
            if (committed) {
              this.setState('chase'); this.cooldown = 1.2; g.cam.shake(0.12);
              g.hud.pop(p.pos, 'CLOSE CALL!', 'small');
              g.audio.dash();
              p.gas = Math.min(100, p.gas + 5);
            } else if (speed > 16) {
              p.knockback(_v.subVectors(p.pos, hp).setY(0.4).normalize(), 11, 8); p.invuln = Math.max(p.invuln, 0.45);
              this.setState('chase'); this.cooldown = 1.1;
            } else { p.grab(this); this.setState('grab'); }
          }
        }
        if (t >= 1) this.finishAttack(rand(1.4, 2.8));
      } else {
        if (this.state !== 'chase') this.setState('chase');
        wantHeading = rushing ? Math.atan2(toT.x,toT.z) : this.chase.aim(g.world.navigation,pos,chasePos,dt,this);
        const baseSpd = rushing ? 8.7 : isCrawler ? 11.2 : isSprinter ? 9.8 : abn ? 8.2 : isBoss ? 4.4 : isTank ? 2.2 : 3.3;
        targetSpeed = baseSpd * Math.sqrt(s) * (chasingPlayer && distH < reach * 1.25 ? 0.38 : 1);
        lean = isCrawler ? 0.82 : isSprinter ? 0.48 : abn ? 0.55 : isBoss ? 0.22 : 0.08;
        const pyRel = p.pos.y - pos.y;
        const attackCommitted = ((p.slashT > 0.05 && p.slashT < 0.95) || p.spin > 0) && p.vel.length() > 11;

        let hookedIn = false;
        for (let k = 0; k < 2; k++) if (p.hooks[k].state === 'attached' && p.hooks[k].owner === this) hookedIn = true;
        this.hookedT = hookedIn ? (this.hookedT || 0) + dt : 0;
        if (lure && distH < 4) targetSpeed = 0;
        const tokenFree = !rushing && !lure && g.activeAttackers() < 2;
        if (this.hookedT > 2.2 && clearStrike(g.world.col, this, p) && tokenFree && this.armCut[0] + this.armCut[1] < 2.4 && !attackCommitted && playerDistH < reach * 1.6) {
          this.hookedT = 0;
          const local = this.root.worldToLocal(_v.copy(p.pos));
          this.grabSide = local.x > 0 ? 1 : 0;
          if (this.armCut[this.grabSide] > 1.2) this.grabSide = 1 - this.grabSide;
          this.setState('swipe');
          g.audio.roar(pos, this.height, 0.45);
        } else if (tokenFree && (isCrawler || isSprinter || abn) && !p.dead && this.leapCD <= 0 && playerDistH > 14 && playerDistH < 34 && pyRel > 3 && pyRel < 22 && this.legCut <= 0) {
          this.leapAir = false;
          this.setState('leap');
        } else if (tokenFree && (isTank || isBoss || (abn && Math.random() < 0.25)) && this.throwCD <= 0 && distH > 38 && distH < 145 && this.armCut[1] <= 1.2) {
          this.setState('throw');
          g.audio.roar(pos, this.height, 0.65);
        } else if (tokenFree && !p.dead && playerDistH < reach * 1.18 && pyRel < this.height * 1.02 && pyRel > -2 && this.cooldown <= 0 && !attackCommitted && clearStrike(g.world.col, this, p)) {
          const local = this.root.worldToLocal(_v.copy(p.pos));
          this.grabSide = local.x > 0 ? 1 : 0;
          if (this.armCut[this.grabSide] > 1.2) this.grabSide = 1 - this.grabSide;
          const bothCut = this.armCut[0] > 1.2 && this.armCut[1] > 1.2;
          if (!bothCut) {
            if ((isTank || isBoss) && pyRel < 6 * s) {
              this.setState('slam');
            } else if (!isTank && !isBoss && p.vel.length() < 11 && Math.random() < 0.14) {
              this.setState('reach');
            } else {
              this.setState('swipe');
            }
            this.lunge = 0;
            g.audio.roar(pos, this.height, 0.35);
          }
        }
        if (isBoss && this.state === 'chase' && tokenFree && this.specialCD <= 0 &&
            !p.dead && !p.grabbedBy && !g.cannon.mounted && playerDistH < 130) {
          g.shifters?.start(this, p, playerDistH);
        }
        const legMult = 0.55 + 0.45 * (Math.min(this.limbs?.leftLeg ?? 100, this.limbs?.rightLeg ?? 100) / 100);
        targetSpeed *= legMult;
        if (this.state === 'chase' && (abn || isBoss || isSprinter) && distH < 30 && distH > 11 && (this.lungeCD || 0) <= 0 && Math.random() < dt * 0.45 && pyRel < 9) {
          this.lunge = isBoss ? 1.15 : 0.85; this.lungeCD = isBoss ? 6 : 4.5; this.cooldown = Math.min(this.cooldown, 0.35);
          g.audio.roar(pos, this.height, 0.85);
          g.audio.whoosh(pos, s * 1.4);
        }
      }
    }
    if (this.lunge > 0) {
      this.lunge = Math.max(0,this.lunge-dt);
      targetSpeed = isBoss ? 17 : 20;
      lean = isBoss ? 0.6 : 0.85;
    }
    const turnRate = rushing ? 2.32 : isSprinter ? 2.8 : abn ? 2.2 : isBoss ? 1.25 : isTank ? 0.72 : 1.05;
    const dh = Math.atan2(Math.sin(wantHeading - this.heading), Math.cos(wantHeading - this.heading));
    const maxTurn = chasingPlayer && canSee ?
      trackingRate(turnRate,playerDistH,s,p.pos.y-pos.y,this.state,dh) : turnRate;
    this.heading += clamp(dh, -maxTurn * dt, maxTurn * dt);
    if (this.state === 'kneel' || this.state === 'emerge' || this.state === 'grab' || this.state === 'slam' || this.state === 'invoke' || this.state === 'throw' || this.state === 'leap') targetSpeed = 0;
    if(this.state==='chase' && !this.lunge){
      // Let a heavy fighter plant its feet before entering a sharp turn.
      targetSpeed*=.14+.86*Math.max(0,Math.cos(dh));
    }
    this.speed = damp(this.speed, targetSpeed, 3.2, dt);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const bx = pos.x, bz = pos.z;
    if (this.state !== 'leap') {
      pos.x += fx * this.speed * dt;
      pos.z += fz * this.speed * dt;
      this.avoid(dt);
    }
    const moved = Math.hypot(pos.x - bx, pos.z - bz);
    if (this.speed > 0.5 && moved < this.speed * dt * 0.3) {
      this.stuckT += dt;
      if (this.stuckT > .66) {
        this.chase.revision=-1;
        this.stuckT=0;
      }
    } else this.stuckT = Math.max(0, this.stuckT - dt);
    this.root.rotation.y = this.heading;
    const travel=clamp((pos.x-bx)*fx+(pos.z-bz)*fz,0,this.speed*dt);
    this.animate(dt, lean, travel/s);
    this.updateHitboxes();
    this.steamT -= dt;
    if (this.steamT <= 0) {
      this.steamT = 0.38;
      g.vfx.wisp(this.parts[Math.floor(Math.random() * this.parts.length)].a, s);
    }
  }

  avoid(dt) {
    const pos = this.root.position;
    const rad = 1.2 * this.s;
    resolveStructures(this,dt);
    for (let i = 0; i < this.game.titans.length; i++) {
      const t = this.game.titans[i];
      if (t === this || !t.alive) continue;
      const dx = pos.x - t.root.position.x, dz = pos.z - t.root.position.z;
      const rr = rad + 1.2 * t.s;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (rr - d) * 0.5 * Math.min(1, dt * 6);
        pos.z += (dz / d) * (rr - d) * 0.5 * Math.min(1, dt * 6);
      }
    }
    confine(pos, this.game.arena, 24);
  }

  animate(dt, lean, travel=0) {
    const abn = this.type === 'abnormal' || this.type === 'sprinter';
    const ph=this.walkPhase=advanceGait(this.gait,this.walkPhase,travel,dt);
    const amp = clamp(this.gait.speed / 2, 0, 1.29);
    const idle = Math.max(0,1-amp);
    // A runner's neck must be in the same place on retry, however long
    // the pilot spent in the menu. Pose the breathing rig on the race clock.
    const motionTime = this.exercise ? (this.game.engineers.trial?.time || 0) : this.game.elapsed;
    const breath = Math.sin(motionTime*1.7 + this.seed*.13)*idle;
    const carriage = this.type === 'crawler' ? .6 : this.type === 'tank' ? .33 : .215;
    const kneel = this.state === 'kneel' ? clamp(this.stateT * 3, 0, 1) * (this.legCut > 0.5 ? 1 : clamp(this.legCut * 2, 0, 1)) : 0;
    this.kneelW = damp(this.kneelW || 0, kneel, 6, dt);
    const k = this.kneelW;
    for (let i = 0; i < 2; i++) {
      const sg = i === 0 ? 1 : -1;
      const sw = Math.cos(ph + i*Math.PI);
      const swing = abn ? Math.sin(ph * 2 + i * 2) * .87 * amp - .42 :
        sw * .51 * amp + .045*breath + .055*Math.sin(ph*2+i*2);
      const cut = this.armCut[i] > 1.2;
      this.shoulders[i].rotation.set(swing - (abn ? .42 : 0) - k*.7,
        -sg*(.11+.026*breath), -sg*(carriage+.032*breath+(abn ? .26 : 0)+k*.2));
      poseHand(this,i,dt,breath);
      this.wrists[i].rotation.z=sg*(.08+.07*breath);
      this.wrists[i].rotation.x=.17+Math.cos(ph+i*Math.PI)*.12*amp;
      this.elbows[i].rotation.set(-.28 - (abn ? .55 : 0) + (cut ? .26 : 0) - Math.max(0,-sw)*amp*.19,sg*.13,sg*.08);
    }
    if (this.blind > 0 && this.armCut[0] <= 1.2) {
      this.shoulders[0].rotation.set(-2.25, 0.35, 0.45);
      this.elbows[0].rotation.set(-1.75, 0, 0);
    }
    if (this.guardT > 0 && this.armCut[1] <= 1.2 && this.state === 'chase') {
      this.shoulders[1].rotation.set(-2.5, -0.4, -0.45);
      this.elbows[1].rotation.set(-1.95, 0, 0);
    }
    // Carry the running inclination into the buckle. Straightening on
    // frame zero can teleport a tall guard's helmet through a blade camera.
    this.lean = this.state==='kneel' ? damp(this.lean,lean,7,dt) : lean;
    this.spine.rotation.set(this.lean + k * 0.5 + this.hitTilt*this.recoil, -Math.sin(ph) * 0.1 * amp + this.hitTwist*this.recoil, Math.sin(ph) * 0.04 * amp);
    this.chest.rotation.x = abn ? 0.25 : 0.05;
    const idleW = 1-this.gait.weight;
    if (idleW > 0.01) {
      const br = motionTime;
      this.spine.rotation.z += Math.sin(br * 1.3 + this.walkPhase) * 0.035 * idleW;
      this.chest.rotation.x += Math.sin(br * 1.7) * 0.03 * idleW;

    }
    const p = this.game.player;
    let stoopT = 0;
    if (this.state === 'reach' || (this.state === 'throw' && this.stateT < 0.55)) {
      const rel = this.state === 'throw' ? 0.1 : (p.pos.y - this.root.position.y) / this.height;
      const t = this.stateT / 1.3;
      stoopT = clamp((0.62 - rel) / 0.45, 0, 1) * (t < 0.85 ? Math.min(1, t / 0.3) : clamp((1 - t) / 0.15, 0, 1));
    }
    const st = (this.stoopW = damp(this.stoopW || 0, stoopT, 6, dt));
    if (st > 1e-3) {
      this.spine.rotation.x += st * 0.85;
      this.chest.rotation.x += st * 0.2;
    }
    poseLegs(this,ph,k,st,motionTime);
    const hl = this.neck.worldToLocal(_v.copy(p.pos));
    const yaw = clamp(Math.atan2(hl.x, hl.z), -1.1, 1.1);
    const pitch = clamp(-Math.atan2(hl.y - 0.8, Math.hypot(hl.x, hl.z)), -0.7, 0.5);
    const look = this.blind > 0 ? 0 : 1;
    this.head.rotation.y = damp(this.head.rotation.y, yaw * look + (this.blind > 0 ? Math.sin(this.stateT * 7) * 0.7 : 0), 3, dt);
    this.headPitch = damp(this.headPitch ?? 0, pitch * look, 3, dt);
    this.head.rotation.z = Math.sin(this.walkPhase * 0.5) * 0.12 + this.hitTwist * 0.5*this.recoil;
    poseFace(this,dt,yaw,pitch,breath);
    this.applyArmAim();
  }

  updateDead(dt) {
    this.deadT += dt;
    stepTitanRagdoll(this, dt);
    this.flight?.wings.pose(this, dt, this.deadT, 0, 0);
    this.mat.userData.u.uDead.value = clamp((this.deadT - 1.5) / 5.1, 0, 1);
    this.updateHitboxes();
    this.cinders.update();
    if (this.cinders.finished) this.remove = true;
  }

  dispose() {
    this.game.scene.remove(this.root);
    this.flight?.dispose();
    this.cinders.dispose();
    releaseFighter(this);
  }
}
