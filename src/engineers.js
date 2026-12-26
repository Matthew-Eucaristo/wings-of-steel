import { engineer, animateEngineer, reinforceWagon } from './entities/crew.js';
import * as THREE from 'three';
import { RescueTeam, BatteryDefense } from './operations.js';
import { SignalTowers } from './signals.js';
import { TimeTrial, clockTime } from './trials.js';
import { clamp, damp } from './util.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _from = new THREE.Vector3();

let ENG_MATS = null;
function getEngMats() {
  if (ENG_MATS) return ENG_MATS;
  ENG_MATS = {
    iron: new THREE.MeshStandardMaterial({ color: '#34383d', roughness: 0.4, metalness: 0.82 }),
    wood: new THREE.MeshStandardMaterial({ color: '#5e4228', roughness: 0.88 }),
    charge: new THREE.MeshStandardMaterial({ color: '#a84224', emissive: '#ff7a30', emissiveIntensity: 0.35, roughness: 0.6 }),
    beacon: new THREE.MeshBasicMaterial({ color: '#ffd97a', transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
    ringGoal: new THREE.MeshBasicMaterial({ color: '#ffbd44', toneMapped:false }),
    ringIdle: new THREE.MeshBasicMaterial({ color: '#5be4ff', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
    ringCleared: new THREE.MeshBasicMaterial({ color: '#6dff9e', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }),
  };
  return ENG_MATS;
}

export class Engineers {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.cannons = [];
    this.squad = [];
    this.rings = [];
    this.buildConvoy();
    this.buildCannons();
    this.reset('campaign');
  }

  buildConvoy() {
    const M = getEngMats();
    const wagon = new THREE.Group();
    this.wagon = wagon;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 5.4), M.wood);
    bed.position.y = 1.15;
    bed.castShadow = bed.receiveShadow = true;
    wagon.add(bed);
    const shieldL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.6, 5.2), M.iron);
    shieldL.position.set(-1.75, 1.72, 0);
    const shieldR = shieldL.clone();
    shieldR.position.x = 1.75;
    wagon.add(shieldL, shieldR);
    for (let i = 0; i < 4; i++) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.35, 10), M.charge);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(0, 1.95 + (i > 1 ? 0.72 : 0), -1.1 + (i % 2) * 1.8);
      barrel.castShadow = true;
      wagon.add(barrel);
    }
    this.wheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.85, -1.7], [1.85, -1.7], [-1.85, 1.7], [1.85, 1.7]]) {
      const w = new THREE.Mesh(wheelGeo, M.iron);
      w.position.set(wx, 0.68, wz);
      wagon.add(w);
      this.wheels.push(w);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 40), M.beacon);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    wagon.add(ring);
    this.convoyRing = ring;

    const offsets = [[-2.7, 1.8], [2.7, 1.8], [-2.5, -2.0], [2.5, -2.0]];
    for (let i = 0; i < 4; i++) {
      const fig = engineer(i);
      fig.ox = offsets[i][0];
      fig.oz = offsets[i][1];
      fig.root.position.set(fig.ox,0,fig.oz);
      wagon.add(fig.root);
      this.squad.push(fig);
    }
    reinforceWagon(wagon,this.wheels);
    this.group.add(wagon);
  }

  buildCannons() {
    const M = getEngMats();
    const carriageGeo = new THREE.BoxGeometry(1.5, 0.85, 2.2);
    const barrelGeo = new THREE.CylinderGeometry(0.24, 0.34, 3.1, 12);
    barrelGeo.rotateX(Math.PI / 2);
    barrelGeo.translate(0, 0, 1.1);
    for (let i = 0; i < this.game.world.cannonMounts.length; i++) {
      const mount = this.game.world.cannonMounts[i];
      const root = new THREE.Group();
      root.position.copy(mount);
      const carriage = new THREE.Mesh(carriageGeo, M.wood);
      carriage.position.y = 0.42;
      carriage.castShadow = true;
      root.add(carriage);
      const barrel = new THREE.Mesh(barrelGeo, M.iron);
      barrel.position.y = 0.98;
      barrel.castShadow = true;
      root.add(barrel);
      const gunner = engineer(i,true);
      gunner.root.position.set(-1.1, 0, -0.9);
      root.add(gunner.root);
      this.group.add(root);
      this.cannons.push({
        root,
        barrel,
        gunner,
        pos: mount.clone(),
        cd: 1.5 + i * 1.1,
        recoil: 0,
        yaw: 0,
        volleyTarget: null,
        volleyDelay: 0,
      });
    }
  }

  clearRings() {
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      r.mesh.geometry.dispose();
    }
    this.rings.length = 0;
    this.trial = null;
  }

  spawnTrainingCourse() {
    this.clearRings();
    const M = getEngMats();
    const g = this.game;
    const trial = this.trial = new TimeTrial(g.arena,g.world,g.prefs);
    for (const [i,pos] of trial.points.entries()) {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(4.65, .17, 8, 56), i===0 ? M.ringGoal : M.ringIdle);
      mesh.position.copy(pos);
      mesh.lookAt(i === 0 ? g.world.getArenaSpawn(g.arena) : trial.points[i-1]);
      this.group.add(mesh);
      this.rings.push({ pos, mesh, cleared: false });
    }
    this.ringsCleared = 0;
  }

  reset(mode = 'campaign') {
    this.mode = mode;
    if(mode==='rescue') {
      this.runners??=new RescueTeam(this.game.world,this.group);
      this.runners.reset();
      this.runners.position(this.game,0);
    }
    this.rescue=mode==='rescue'?this.runners:null;
    if(this.runners)this.runners.group.visible=!!this.rescue;
    if(mode==='batteries') {
      this.line??=new BatteryDefense(this);
      this.line.reset();
      this.line.sync(0);
    }
    this.batteries=mode==='batteries'?this.line:null;
    if(this.line)this.line.group.visible=!!this.batteries;
    if(mode==='signals'){
      this.towers ??= new SignalTowers(this.group);
      this.towers.reset();
      this.towers.updateLights(0);
    }
    this.signals=mode==='signals'?this.towers:null;
    if(this.towers)this.towers.group.visible=!!this.signals;
    this.convoyPos = new THREE.Vector3(0, 0, 52);
    this.convoyTargetZ = 348;
    this.convoyHP = 100;
    this.sealProgress = 0;
    this.districtHP = 100;
    this.pinned = false;
    this.moraleT = 0;
    this.alarmCD = 0;
    this.walkT = this.steamT = 0;
    for (const fig of this.squad) {
      fig.work=fig.crouch=fig.run=0;
      animateEngineer(fig,0,0,0,false,false);
    }
    for(const w of this.wheels)w.rotation.x=0;
    this.ringsCleared = 0;
    this.wagon.visible = mode === 'campaign';
    this.wagon.position.copy(this.convoyPos);
    for (const c of this.cannons) {
      c.yaw = c.root.rotation.y = 0;
      c.recoil = c.barrel.position.z = c.barrel.rotation.x = 0;
      c.root.visible = (!this.batteries || c.pos.z>300) && mode !== 'training' && mode !== 'network' && !['aqueduct','airyard'].includes(this.game.arena);
      c.cd = 2 + Math.random() * 2.5;
      c.volleyTarget = null;
    }
    if (mode === 'training') this.spawnTrainingCourse();
    else this.clearRings();
    this.game.world.setSealProgress(this.signals ? 1 : 0);
  }

  get atGate() { return this.convoyPos.z >= this.convoyTargetZ - .01; }
  get objectiveComplete() {
    if(this.batteries)return !this.batteries.lost;
    if(this.rescue)return this.rescue.done;
    if (this.signals) return this.signals.done;
    return this.mode !== 'campaign' || this.atGate && this.convoyHP > 0 && this.sealProgress >= 1;
  }

  get activeConvoy() {
    return this.mode === 'campaign' && this.game.started && this.game.story.allowWaves() && this.convoyHP > 0 && this.sealProgress < 1;
  }

  getThreatAttractor(titanPos, titanType) {
    if(this.batteries && this.game.story.allowWaves())return this.batteries.attract(titanPos,this.game.player.pos);
    if (!this.activeConvoy) return null;
    const dConvoy = titanPos.distanceTo(this.convoyPos);
    const dPlayer = titanPos.distanceTo(this.game.player.pos);
    if (titanType === 'abnormal' && dConvoy < 130 && dPlayer > 28) return this.convoyPos;
    if (dConvoy < 52 && dConvoy < dPlayer * 0.8) return this.convoyPos;
    return null;
  }

  requestArtillery(target) {
    if (!target || this.mode === 'training') return 0;
    let assigned = 0;
    for (let i = 0; i < this.cannons.length; i++) {
      const c = this.cannons[i];
      if (c.root.visible && c !== this.game.cannon.mounted && c.pos.distanceTo(target.root.position) < 290) {
        c.volleyTarget = target;
        c.volleyDelay = 0.38 + assigned * 0.16;
        assigned++;
      }
    }
    return assigned;
  }

  onNearKill(pos) {
    if (!this.activeConvoy) return;
    if (pos.distanceTo(this.convoyPos) < 60) {
      this.moraleT = 7.5;
      this.convoyHP = Math.min(100, this.convoyHP + 8);
      const p = this.game.player;
      p.gas = Math.min(100, p.gas + 25);
      if (p.combatStyle === 'pistols') p.pistols.reserveMags = Math.min(8,p.pistols.reserveMags+1);
      else p.blade = Math.min(100, p.blade + 25);
      p.hp = Math.min(100, p.hp + 15);
      this.game.hud.radio('ENGINEER CORPS: Avenue clear! Gas and weapons resupplied.');
    }
  }

  fireCannon(c, target, barrage = false) {
    const g = this.game;
    const aimPt = _v.copy(target.nape.c);
    _from.copy(c.pos).setY(c.pos.y + 1.1);
    const dy = aimPt.x - c.pos.x, dz = aimPt.z - c.pos.z;
    c.yaw = Math.atan2(dy, dz);
    c.root.rotation.y = c.yaw;
    _from.x += Math.sin(c.yaw) * 2.2;
    _from.z += Math.cos(c.yaw) * 2.2;
    c.recoil = 0.55;
    g.vfx.cannonShot(_from, aimPt);
    g.vfx.dust(aimPt, 4.5, 10);
    g.audio.cannonBoom(c.pos);
    const dmg = barrage ? 360 : 220;
    if (target.state === 'grab') {
      g.player.releaseGrab(target);
      target.setState('kneel');
      target.legCut = 3.8;
      g.hud.radio('GARRISON ARTILLERY: Rescue round on target — Titan grip broken!');
    } else if (target.armor > 0) {
      const r = target.hit('nape', dmg, aimPt, _v2.set(0, 0, -1), 0, { explosive: true });
      if (r.result === 'armor-break') {
        g.vfx.armorShatter(aimPt, _v2.set(0, 1, 0));
        g.audio.armorShatter(aimPt);
        g.hud.pop(aimPt, 'ARMOR SHATTERED!', 'kill');
        g.hud.radio('GARRISON ARTILLERY: Armored Titan nape plating shattered! Move in!');
      } else {
        g.vfx.sparks(aimPt, 14);
        g.hud.pop(aimPt, '-' + r.armorDmg + ' ARMOR', 'small');
      }
    } else {
      target.stagger(barrage ? 3.8 : 2.4);
      target.hp = Math.max(60, target.hp - dmg * 0.65);
      g.vfx.bloodSpray(aimPt, _v2.set(0, 1, 0), 18, 0.85);
      g.hud.pop(aimPt, barrage ? 'ARTILLERY!' : 'STAGGER', 'small');
    }
  }

  update(dt, realDt = dt) {
    const g = this.game, p = g.player;
    if (this.mode === 'network') return;
    if(this.signals){
      this.signals.update(g);
      return;
    }
    this.rescue?.update(g,dt);
    this.batteries?.update(g,dt);
    this.moraleT = Math.max(0, this.moraleT - dt);
    this.alarmCD = Math.max(0, this.alarmCD - dt);

    if (this.mode === 'training') {
      if (p.dead) return;
      const course=this.trial;
      if (course.finished) {
        course.resetIn -= realDt;
        if (course.resetIn <= 0) this.spawnTrainingCourse();
        return;
      }
      const ring = this.rings[course.index];
      ring.mesh.scale.setScalar(1+.035*Math.sin(g.elapsed*4));
      if (!course.advance(p.pos, realDt)) return;
      ring.cleared = true;
      ring.mesh.material = getEngMats().ringCleared;
      this.ringsCleared = course.index;
      p.gas = Math.min(100, p.gas + 35);
      g.audio.hookHit(ring.pos, false);
      g.vfx.impactRing(ring.pos, p.vel, 5.5, 0xffd67a, 0.25);
      if (course.finished) {
        course.save(g.prefs);
        g.audio.samples?.play('bell',null,1.4);
        g.hud.toast(course.medal+' · '+clockTime(course.time)+(course.improved ? '<br><span style="font-size:17px">NEW PERSONAL BEST</span>' : ''), 3);
      } else {
        this.rings[course.index].mesh.material = getEngMats().ringGoal;
        const d=course.difference;
        const split=course.index===1 ? 'GO' : d==null ? Math.round(p.speed)+' m/s' : (d>0?'+':'')+d.toFixed(2)+'s';
        g.hud.pop(ring.pos,split,'small');
      }
      return;
    }

    for (let i = 0; i < this.cannons.length; i++) {
      const c = this.cannons[i];
      c.recoil = damp(c.recoil, 0, 8, dt);
      c.barrel.position.z = -c.recoil;
      if (!c.root.visible) continue;
      animateEngineer(c.gunner,dt,g.elapsed,0,false,false,c.recoil);
      if (g.cannon.mounted === c) continue;
      if (c.volleyTarget) {
        if (!c.volleyTarget.alive) {
          c.volleyTarget = null;
        } else {
          const dx = c.volleyTarget.root.position.x - c.pos.x, dz = c.volleyTarget.root.position.z - c.pos.z;
          c.yaw = damp(c.yaw, Math.atan2(dx, dz), 8, dt);
          c.root.rotation.y = c.yaw;
          c.volleyDelay -= dt;
          if (c.volleyDelay <= 0) {
            const tgt = c.volleyTarget;
            c.volleyTarget = null;
            c.cd = 5.2;
            this.fireCannon(c, tgt, true);
          }
          continue;
        }
      }
      c.cd -= dt;
      let best = null, bestScore = Infinity;
      for (let k = 0; k < g.titans.length; k++) {
        const t = g.titans[k];
        if (!t.alive || t.state === 'emerge') continue;
        const d = c.pos.distanceTo(t.root.position);
        if (d > 220 || d < 14) continue;
        const score = (t.state === 'grab' ? d * 0.12 : d) * (t.squadMarked ? 0.45 : 1);
        if (score < bestScore) { bestScore = score; best = t; }
      }
      if (best) {
        const dx = best.root.position.x - c.pos.x, dz = best.root.position.z - c.pos.z;
        const wantY = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(wantY - c.yaw), Math.cos(wantY - c.yaw));
        c.yaw += clamp(diff, -2.5 * dt, 2.5 * dt);
        c.root.rotation.y = c.yaw;
        if (c.cd <= 0 && Math.abs(diff) < 0.24) {
          c.cd = 5.8 + Math.random() * 1.8;
          this.fireCannon(c, best, false);
        }
      }
    }

    if (!this.activeConvoy) return;

    let threatCount = 0;
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive || t.state === 'emerge' || t.state === 'kneel') continue;
      const d = t.root.position.distanceTo(this.convoyPos);
      if (d < 20) threatCount++;
    }
    const wasPinned = this.pinned;
    this.pinned = threatCount > 0;
    if (this.pinned && !wasPinned) g.audio.alarm();
    const clear = g._waveDone && g.wave >= g.maxWave;
    const escort = p.pos.distanceToSquared(this.convoyPos) < 32*32;
    const boost = (this.moraleT > 0 ? 1.65 : 1.0) * (escort ? 1.28 : 1);

    if (this.pinned) {
      this.convoyHP = Math.max(0, this.convoyHP - Math.min(3.2, threatCount * 1.05) * dt);
      if (this.alarmCD <= 0) {
        this.alarmCD = 7.5;
        g.hud.radio('ALERT: Engineer Convoy pinned by Titans! Clear the avenue or rally your squad!');
      }
      if (this.convoyHP <= 0) {
        g.onMissionFail('convoy');
        return;
      }
    } else {
      this.convoyHP = Math.min(100, this.convoyHP + 2.2 * dt);
      if (!this.atGate) {
        const moveSpd = (clear ? 17 : 6.2) * boost;
        this.convoyPos.z = Math.min(this.convoyTargetZ, this.convoyPos.z + moveSpd * dt);
        if (this.atGate) {
          g.hud.radio('We’re at the gate. Cover the engineers while they seal the breach!');
          document.getElementById('obj').textContent = 'Protect the gate. Stay within 32 m to speed up repairs.';
        }
        this.walkT += dt * Math.min(17,moveSpd*2.2);
        this.steamT=(this.steamT||0)-dt;
        if (this.steamT<=0 && p.pos.distanceToSquared(this.convoyPos)<180*180) {
          this.steamT=.21;
          g.vfx.steam(_v.copy(this.convoyPos).add(_v2.set(0,3.75,-2.3)),.72,2);
        }
        for (const w of this.wheels) w.rotation.x += dt * moveSpd / .68;
      } else {
        this.walkT += dt * 5 * boost;
        const waveCap = clear ? 1 : Math.min(.94, g.wave / g.maxWave);
        const rate = (clear ? .21 : .032) * boost;
        this.sealProgress = Math.min(waveCap, this.sealProgress + rate * dt);
        g.world.setSealProgress(this.sealProgress);
        if (Math.random() < dt * 6) {
          _v.set((Math.random() - 0.5) * 18, 4 + this.sealProgress * 22, 382);
          g.vfx.sparks(_v, 5);
        }
      }
    }

    this.wagon.position.copy(this.convoyPos);
    this.convoyRing.scale.setScalar(1 + Math.sin(g.elapsed * 4) * 0.06);
    this.convoyRing.material.color.setHex(this.pinned ? 0xff4d3a : this.moraleT > 0 ? 0x6dffb3 : 0xffd97a);
    for (let i = 0; i < this.squad.length; i++) {
      const f = this.squad[i];
      animateEngineer(f,dt,g.elapsed,this.walkT,this.pinned,this.atGate);
    }

    if (p.pos.distanceTo(this.convoyPos) < 9.5 && !p.dead) {
      p.gas = Math.min(100, p.gas + dt * 35);
      p.hp = Math.min(100, p.hp + dt * 12);
    }
  }
}
