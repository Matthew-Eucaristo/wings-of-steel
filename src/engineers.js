import { ui } from './locale/interface.js';
import { BellRescue } from './bell/rescue.js';
import { Express } from './rail/express.js';
import { Dispatch } from './air/dispatch.js';
import { Pacer } from './entities/pacer.js';
import { CrownDuel } from './crownDuel.js';
import { NapeRun } from './napeRun.js';
import { Challenge } from './avenue/challenge.js';
import { Windlasses } from './winches.js';
import { artillery } from './entities/ordnance.js';
import { batteryAim, canEngage } from './combat/artillery.ts';
import { steamCart } from './entities/steamCart.js';
import { engineer, animateEngineer, reinforceWagon, convoyPhase } from './entities/crew.js';
import * as THREE from 'three';
import { RescueTeam, BatteryDefense } from './operations.js';
import { Hunt } from './forest/hunt.js';
import { Course } from './sail/rig.js';
import { SignalTowers } from './signals.js';
import { TimeTrial, clockTime } from './trials.js';
import { clamp, damp } from './util.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const axis = new THREE.Vector3();

let ENG_MATS = null;
function getEngMats() {
  if (ENG_MATS) return ENG_MATS;
  ENG_MATS = {
    iron: new THREE.MeshStandardMaterial({ color: '#34383d', roughness: 0.4, metalness: 0.82 }),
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
    wagon.add(steamCart());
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

    const offsets = [[-3.0, 1.8], [3.0, 1.8], [-2.88, -2.0], [2.88, -2.0]];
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
    for (let i = 0; i < this.game.world.cannonMounts.length; i++) {
      const mount = this.game.world.cannonMounts[i];
      const {root,barrel,tube} = artillery();
      root.position.copy(mount);
      const gunner = engineer(i,true);
      gunner.root.position.set(-1.1, 0, -0.9);
      root.add(gunner.root);
      this.group.add(root);
      this.cannons.push({
        root,
        barrel, tube,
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

  setPacer() {
    this.pacer?.dispose();
    this.pacer = null;
    if (!this.trial || this.trial.bladesOnly) return;
    this.trial.setRace(this.game.prefs.race);
    if (this.trial.opponent) this.pacer = new Pacer(this.group, this.trial.opponent);
  }

  clearRings() {
    this.pacer?.dispose();
    this.pacer = null;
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
    if (g.exercise==='duel') {
      this.trial = new CrownDuel(g);
      return;
    }
    if (g.exercise==='nape') {
      this.trial=new NapeRun(g);
      return;
    }
    const trial = this.trial = new TimeTrial(g.arena,g.world,g.prefs);
    // Automatic retries start from where the pilot is, even mid-flight.
    trial.last.copy(g.player.pos);
    this.setPacer();
    for (const [i,pos] of trial.points.entries()) {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(4.65, .17, 8, 56), i===0 ? M.ringGoal : M.ringIdle);
      mesh.position.copy(pos);
      mesh.lookAt(i === 0 ? g.world.getArenaSpawn(g.arena) : trial.points[i-1]);
      this.group.add(mesh);
      this.rings.push({ pos, mesh, cleared: false });
    }
    this.ringsCleared = 0;
  }

  reset(mode = 'campaign', permanent=false) {
    this.mode = mode;
    this.dispatch?.stop();
    this.dispatch = mode === 'bell' ? (this.carillon ??= new BellRescue(this.game)) :
      mode === 'express' ? (this.express ??= new Express(this.game)) :
      mode === 'dispatch' ? (this.postRunner ??= new Dispatch(this.game)) : null;
    this.dispatch?.reset();
    if (mode === 'hunt') {
      if (this.lookouts) this.lookouts.open();
      else this.lookouts = new Hunt(this.game, this.group);
    }
    this.hunt = mode === 'hunt' ? this.lookouts : null;
    if (this.lookouts) this.lookouts.group.visible = false;
    if(permanent){
      this.drive??=new Windlasses(this.group);
      this.drive.race??=new Challenge(this.game,this.drive);
      this.drive.reset();
      this.drive.pose(0);
    }
    this.winches=permanent?this.drive:null;
    if(this.drive){
      this.drive.group.visible=permanent;
      this.drive.race.prepare(permanent);
    }
    if(mode==='rescue') {
      this.runners??=new RescueTeam(this.game.world,this.group);
      this.runners.reset();
      this.runners.lamps.mount(true);
      this.runners.position(this.game,0);
    }
    this.rescue=mode==='rescue'?this.runners:null;
    if(!this.rescue)this.runners?.lamps.mount(false);
    if(this.runners)this.runners.group.visible=!!this.rescue;
    if(mode==='batteries') {
      this.line??=new BatteryDefense(this);
      this.line.reset();
      this.line.sync(0);
    }
    this.batteries=mode==='batteries'?this.line:null;
    if(this.line){
      this.line.group.visible=!!this.batteries;
      this.line.decks.mount(!!this.batteries);
    }
    // The arena shares the glider and wind wheels with the campaign.
    // Only a mission owns beacon objectives, wave locks and rewards.
    const freeFlight = mode === 'endless' && this.game.arena === 'aqueduct';
    if (mode === 'signals' || freeFlight) {
      this.towers ??= new SignalTowers(this.group);
      this.towers.reset();
      this.towers.freeFlight = freeFlight;
      if (freeFlight) this.towers.lit = 1;
      this.towers.course??=new Course(this.towers.group,this.game);
      this.towers.sortie = {};
      this.towers.school.reset(this.game.player);
      this.towers.updateLights(0);
    }
    this.signals = mode === 'signals' ? this.towers : null;
    this.flight = freeFlight ? this.towers : this.signals;
    if (this.towers) {
      this.towers.group.visible = !!this.flight;
      this.towers.course.mount(!!this.flight);
    }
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
      fig.ride=fig.work=fig.crouch=fig.run=0;
      animateEngineer(fig,0,0,0,false,false);
    }
    for(const w of this.wheels)w.rotation.x=0;
    this.ringsCleared = 0;
    this.wagon.visible = mode === 'campaign';
    this.wagon.position.copy(this.convoyPos);
    for (const c of this.cannons) {
      c.yaw = c.root.rotation.y = this.batteries ? Math.sign(c.pos.x)*2.48:0;
      c.recoil = c.tube.position.z = c.barrel.rotation.x = 0;
      c.root.visible = (!this.batteries || c.pos.z>300) && mode !== 'training' && mode !== 'network' && !['aqueduct','airyard','spire'].includes(this.game.arena);
      c.scanIn=0; c.tracking=null;
      c.cd = 2 + Math.random() * 2.5;
      c.volleyTarget = null;
    }
    if (mode === 'training') this.spawnTrainingCourse();
    else this.clearRings();
    this.game.world.setSealProgress(this.signals ? 1 : 0, !!this.signals || permanent);
  }

  get atGate() { return this.convoyPos.z >= this.convoyTargetZ - .01; }
  get objectiveComplete() {
    if(this.dispatch)return this.dispatch.delivered && this.dispatch.path.intact;
    if(this.winches && !this.winches.ready)return false;
    if (this.hunt) return !this.hunt.pending;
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
      if (c.root.visible && c !== this.game.cannon.mounted && c.pos.distanceTo(target.root.position) < 290 && canEngage(this.game.world,c,target)) {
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
    if (!canEngage(this.game.world,c,target)) return false;
    batteryAim(c,target,axis);
    c.yaw=Math.atan2(axis.x,axis.z);
    c.root.rotation.y=c.yaw;
    c.barrel.rotation.x=-Math.asin(axis.y);
    this.game.cannon.shells.shoot(c,axis,false,barrage);
    return true;
  }

  applyShell(target,aimPt,barrage) {
    const g=this.game;
    g.vfx.dust(aimPt,3,8);
    g.vfx.flash(aimPt,2.88);
    g.audio.samples?.play('boom',aimPt,.72);
    const dmg = barrage ? 360 : 220;
    if (target.state === 'grab') {
      g.player.releaseGrab(target);
      target.setState('kneel');
      target.legCut = 3.8;
      g.hud.radio('GARRISON ARTILLERY: Rescue round on target — Titan grip broken!');
    } else if (target.armor > 0) {
      const r = target.hit('nape', dmg, aimPt, _v2.set(0, 0, -1), 0, { explosive: true });
      if (r.result === 'armor-break') {
        g.vfx.armorShatter(aimPt, _v2.set(0, 1, 0), target);
        g.audio.armorShatter(aimPt);
        g.hud.pop(aimPt, 'ARMOR SHATTERED!', 'kill');
        g.hud.radio('GARRISON ARTILLERY: Armored Titan nape plating shattered! Move in!');
      } else {
        g.vfx.sparks(aimPt, 14);
        g.hud.pop(aimPt, '-' + r.armorDmg + ' ARMOR', 'small');
      }
    } else {
      target.stagger(barrage ? 3.8 : 2.4);
      target.hp = Math.max(1, target.hp - dmg * 0.65);
      g.vfx.bloodSpray(aimPt, _v2.set(0, 1, 0), 18, 0.85);
      g.hud.pop(aimPt, barrage ? 'ARTILLERY!' : 'STAGGER', 'small');
    }
  }

  update(dt, realDt = dt) {
    const g = this.game, p = g.player;
    if (this.mode === 'network') return;
    if(this.dispatch){this.dispatch.update();return}
    if (this.flight) {
      if (this.signals) this.signals.update(g);
      else this.flight.updateLights(g.elapsed);
      this.flight.school.update(dt);
      if (this.signals) return;
    }
    this.hunt?.update(dt);
    this.rescue?.update(g,dt);
    this.batteries?.update(g,dt);
    this.moraleT = Math.max(0, this.moraleT - dt);
    this.alarmCD = Math.max(0, this.alarmCD - dt);

    if (this.mode === 'training') {
      if (p.dead) return;
      const course=this.trial;
      if(course.bladesOnly){
        course.update(g,realDt);
        return;
      }
      if (course.finished) {
        course.resetIn -= realDt;
        if (course.resetIn <= 0) this.spawnTrainingCourse();
        return;
      }
      const ring = this.rings[course.index];
      ring.mesh.scale.setScalar(1+.035*Math.sin(g.elapsed*4));
      const hit = course.advance(p.pos, realDt, p);
      if (this.pacer) {
        if (course.finished) this.pacer.hide();
        else if (course.index) this.pacer.update(course.time, realDt, p.pos, g.cam.camera);
      }
      if (!hit) return;
      ring.cleared = true;
      ring.mesh.material = getEngMats().ringCleared;
      this.ringsCleared = course.index;
      p.gas = Math.min(100, p.gas + 35);
      g.audio.hookHit(ring.pos, false);
      g.vfx.impactRing(ring.pos, p.vel, 5.5, 0xffd67a, 0.25);
      if (course.finished) {
        course.save(g.prefs);
        g.audio.samples?.play('bell',null,1.4);
        g.hud.toast(ui(g,course.medal)+' · '+clockTime(course.time)+(course.improved ? '<br><span style="font-size:17px">NEW PERSONAL BEST</span>' : ''), 3);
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
      c.tube.position.z = -c.recoil;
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
      // Stagger sight tests across batteries. A blocked near enemy must
      // not starve a slightly farther target on the open approach.
      c.scanIn-=dt;
      if(c.scanIn<=0 || (c.tracking && !c.tracking.alive)){
        c.scanIn=.27+.021*i;
        c.tracking=null;
        let bestScore=Infinity;
        for (const t of g.titans) {
          if (!t.alive || t.state === 'emerge') continue;
          // A barrage can strand the quarry behind the tripwire. Wait
          // for the pilot's mark while it runs the forest approach.
          if (this.hunt?.runner(t) && !t.squadMarked) continue;
          const d = c.pos.distanceTo(t.root.position);
          if(d>220 || d<14)continue;
          const score = (t.state === 'grab' ? d*.12 : d)*(t.squadMarked?.45:1);
          if(score<bestScore && canEngage(g.world,c,t)){
            bestScore=score;
            c.tracking=t;
          }
        }
      }
      const best=c.tracking;
      if (best) {
        batteryAim(c,best,axis);
        c.barrel.rotation.x=damp(c.barrel.rotation.x,-Math.asin(axis.y),7,dt);
        const wantY = Math.atan2(axis.x, axis.z);
        const diff = Math.atan2(Math.sin(wantY - c.yaw), Math.cos(wantY - c.yaw));
        c.yaw += clamp(diff, -2.5 * dt, 2.5 * dt);
        c.root.rotation.y = c.yaw;
        if (c.cd <= 0 && Math.abs(diff) < 0.24) {
          if(this.fireCannon(c,best,false))c.cd=5.8+Math.random()*1.8;
          else c.scanIn=0;
        }
      }
    }

    if(!this.activeConvoy)return;
    this.winches?.update(g,dt);

    let threatCount = 0;
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive || t.state === 'emerge' || t.state === 'kneel') continue;
      const d = t.root.position.distanceTo(this.convoyPos);
      if (d < 20) threatCount++;
    }
    let boarding = false;
    const wasPinned = this.pinned;
    this.pinned = threatCount > 0;
    if (this.pinned && !wasPinned) g.audio.alarm();
    const clear = g._waveDone && g.wave >= g.maxWave;
    const escort = p.pos.distanceToSquared(this.convoyPos) < 32*32;
    const boost = (this.moraleT > 0 ? 1.65 : 1.0) * (escort ? 1.28 : 1);

    if (this.pinned) {
      this.convoyHP = Math.max(0, this.convoyHP - Math.min(3.2, threatCount * 1.05) * (g.campaignRules?.injury ?? 1) * dt);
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
        const distance = Math.min(this.convoyTargetZ - this.convoyPos.z, moveSpd * dt);
        this.convoyPos.z += distance;
        boarding = moveSpd > 8.5;
        if (this.atGate) {
          if(this.winches && !this.winches.ready)g.hud.radio('DAX · We need both wheels wound. Hook and reel the gold rings above the gate!');
          else {
            g.hud.radio('DAX · At the gate. Keep them off us!');
            document.getElementById('obj').textContent = ui(g,'Protect the gate. Stay within 32 m to speed up repairs.');
          }
        }
        this.walkT += convoyPhase(Math.min(distance, 8.5 * dt));
        this.steamT=(this.steamT||0)-dt;
        if (this.steamT<=0 && p.pos.distanceToSquared(this.convoyPos)<180*180) {
          this.steamT=.21;
          g.vfx.steam(_v.copy(this.convoyPos).add(_v2.set(0,3.75,-2.3)),.72,2);
        }
        for (const w of this.wheels) w.rotation.x += distance / .68;
      } else {
        this.walkT += dt * 5 * boost;
        const waveCap = clear ? 1 : Math.min(.94, g.wave / g.maxWave);
        const rate = (clear ? .21 : .032) * boost;
        this.sealProgress = Math.min(waveCap,this.winches?.cap??1,this.sealProgress + rate * dt);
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
      animateEngineer(f,dt,g.elapsed,this.walkT,this.pinned,this.atGate,0,boarding);
    }

    if (p.pos.distanceTo(this.convoyPos) < 9.5 && !p.dead) {
      p.gas = Math.min(100, p.gas + dt * 35);
      p.hp = Math.min(100, p.hp + dt * 12);
    }
  }
}
