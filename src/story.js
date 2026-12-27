import { chapter } from './locale/archive.js';
import { ui } from './locale/interface.js';
import { objective } from './locale/mission.js';
import { subtitle, chapterTitle } from './dialogue.js';
import { setGape } from './entities/visage.js';
import { briefing } from './briefing.js';
import { Crossing } from './entities/crossing.js';
import { FieldSchool } from './fieldSchool.js';
import { STORY_CHAPTERS } from './progression.js';
import { WALL_R } from './world.js';
import * as THREE from 'three';
import { Titan } from './titan.js';
import { clamp, lerp, savePrefs } from './util.js';

const $ = (id) => document.getElementById(id);
const V = (a) => new THREE.Vector3(...a);
const ease = (t) => t * t * (3 - 2 * t);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

const BREACH_T = 4.6, END_T = 14.4;
const CUTS = [3.7, 8.2, 11.4];
const CAPS = [
  [0.3, 3.55, 'HALVARD DISTRICT', 'home'],
  [4.96, 7.86, 'THE SOUTH GATE', 'gate'],
  [8.34, 11.23, 'BREACH DETECTED', 'engineers'],
  [11.57, 14.22, 'WINGS OF STEEL', 'blades'],
];

const APPROACH = [
  [.22,3.42,'AN HOUR AFTER THE SEAL', 'sealed'],
  [3.82,7.29,'SIGNAL WARDEN VEYA', 'family'],
  [7.75,11.34,'THE LIGHT WE OWE', 'torches'],
];
const CROSSING = [
  [.24,3.53,'THE HIGH BRIDGE', 'crossing'],
  [3.93,8.1,'VEYA', 'sister'],
];

export class Story {
  constructor(game) {
    this.game = game;
    this.phase = 'title';
    this.wantTutorial = false;
    this.school = null;
    this.el = { bars: $('bars'), cap: $('cap'), fade: $('fade'), skip: $('skip'), tut: $('tut') };
  }
  get active() { return this.phase==='post' || this.phase==='briefing' || this.phase === 'intro' || this.phase === 'approach' || this.phase === 'crossing'; }
  allowWaves() { return this.phase === 'play' && this.game.mode !== 'network'; }

  reset(phase = 'title') {
    const g = this.game;
    this.game.audio.dialogue.cancel();
    this.removeColossus();
    this.letters?.stop();
    this.letters=null;
    this.brief?.dispose();
    this.brief=null;
    if (this.introTitans) {
      for (const ti of this.introTitans) {
        const i = g.titans.indexOf(ti);
        if (i >= 0) g.titans.splice(i, 1);
        ti.dispose();
      }
      this.introTitans = [];
    }
    this.school = null;
    if(this.crossing)this.crossing.group.visible=false;
    this.phase = phase;
    this.t = 0; this.breached = false; this.colGone = false; this.cap = null;
    this.endYaw = undefined;
    g.cam.override = null; g.cam.fovOverride = null;
    g.world.breachPlug.visible = phase === 'title';
    this.el.bars.classList.remove('on');
    this.el.skip.classList.add('hidden');
    this.el.cap.classList.remove('show');
    this.el.cap.innerHTML = '';
    this.el.fade.style.opacity = 0;
    this.el.tut.classList.add('hidden');
    this.el.tut.classList.remove('in', 'done');
  }

  begin(mode, withCutscene = false, withTutorial = false) {
    const g = this.game;
    g.audio.init();
    g.engineers.dispatch?.preload();
    this.wantTutorial = withTutorial = !!withTutorial && !g.engineers.dispatch;
    $('title').classList.add('hidden');
    $('deploy').classList.add('hidden');
    if (mode === 'campaign' && withCutscene) {
      if (g.engineers.dispatch) this.startPost(false);
      else if(g.engineers.signals)this.startApproach();
      else if (g.chapterIdx>=1 && g.chapterIdx<=4)this.startBriefing();
      else this.startIntro();
    } else if (mode === 'training') {
      g.beginPlay(true);
      this.toPlay(true);
      if(!g.engineers.trial.kind) g.hud.radio('Fly through the gold gate to start a timed run. Sparring targets are available below.');
    } else if (withTutorial) {
      g.beginPlay(true);
      this.startTutorial();
    } else {
      g.beginPlay(false);
      this.toPlay(true);
    }
  }

  startPost(end) {
    const g=this.game;
    this.phase='post';
    this.t=0;
    this.cap=null;
    this.letters=g.engineers.dispatch.movie(end);
    this.el.bars.classList.add('on');
    this.el.skip.classList.remove('hidden');
    g.cam.override=cam=>this.letters.camera(cam,this.t);
  }

  updatePost(dt){
    const g=this.game, i=g.input, shot=this.letters;
    this.t+=dt;
    shot.pose(this.t,dt);
    this.captions(shot.cuts,shot.caps);
    const skip=this.t>.38 && (i.pressed('Space')||i.pressed('Enter')||i.mouse.lPressed||i.actionPressed('reel'));
    if(this.t<shot.duration&&!skip)return;
    this.reset('play');
    i.clear();
    if(shot.end) {g.started=true;g.showVictory()}
    else {g.beginPlay(true);this.toPlay(true)}
  }

  startBriefing(){
    const g=this.game;
    this.phase='briefing';
    this.t=0;
    this.brief=briefing(g,g.chapterIdx);
    this.el.bars.classList.add('on');
    this.el.skip.classList.remove('hidden');
    g.cam.override=cam=>this.brief.camera(cam,this.t);
  }

  updateBriefing(dt){
    const g=this.game;
    this.t+=dt;
    this.brief.frame(this.t,dt);
    this.captions([3.95],this.brief.captions);
    const i=g.input;
    if(this.t<8.1 && !(this.t>.4 && (i.pressed('Space')||i.pressed('Enter')||i.mouse.lPressed)))return;
    this.reset('play');
    g.beginPlay(this.wantTutorial);
    if(this.wantTutorial)this.startTutorial();
    else this.toPlay(false);
  }

  startApproach() {
    const g=this.game;
    this.phase='approach';
    this.t=0;
    this.el.bars.classList.add('on');
    this.el.skip.classList.remove('hidden');
    this.ring(1.6);
    g.cam.override=(cam)=>{
      const t=this.t;
      const k=ease(clamp(t/3.6,0,1));
      if(t<3.6){
        cam.position.set(13+19*k,42+17*k,439+k*19);
        cam.lookAt(-3,29,384);
        g.cam.fovOverride=52;
      }else if(t<7.55){
        const u=ease((t-3.6)/3.95);
        cam.position.set(-31+28*u,9+18*u,523+16*u);
        cam.lookAt(-8+11*u,25,580);
        g.cam.fovOverride=55;
      }else{
        const u=ease(clamp((t-7.55)/4,0,1));
        cam.position.set(-140+15*u,70+3*u,492+19*u);
        cam.lookAt(-111+7*u,61+u,490);
        g.cam.fovOverride=50;
      }
    };
  }

  startCrossing() {
    const g=this.game;
    this.phase='crossing';
    this.t=0;
    this.cap=null;
    // Victory is recorded before the cut. Freeze combat during the crossing.
    g.started=false;
    g.cam.trauma=g.cam.execT=g.cam.hitJoltT=0;
    this.crossing??=new Crossing(g.scene);
    this.crossing.group.visible=true;
    this.crossing.update(0);
    this.el.bars.classList.add('on');
    this.el.skip.classList.remove('hidden');
    g.cam.override=(cam)=>{
      const t=this.t;
      const x=1.68*t;
      if(t<3.7){
        const u=ease(t/3.7);
        cam.position.set(x+5,54-6*u,562+8*u);
        cam.lookAt(x-8,43.6,578);
        g.cam.fovOverride=56;
      }else{
        const u=ease(clamp((t-3.7)/4.7,0,1));
        cam.position.set(x+2.7+u*1.89,43.52+.93*u,579.22+.65*u);
        cam.lookAt(x-.51-u*.73,43.05+u*.21,578);
        g.cam.fovOverride=43+u*7;
      }
    };
  }

  captions(cuts, captions){
    const t=this.t;
    let fade=Math.max(0,1-t/.62);
    for(const cut of cuts)fade=Math.max(fade,1-Math.abs(t-cut)/.19);
    this.el.fade.style.opacity=clamp(fade,0,1);
    const cap=captions.find(([a,b])=>t>=a && t<=b);
    if(cap!==this.cap){
      this.cap=cap;
      if(cap){
        const [, , title, key] = cap;
        this.game.audio.dialogue.say(key, true, true);
        const language = this.game.prefs.subtitles;
        const heading = document.createElement('h3');
        heading.textContent = chapterTitle(key, title, language);
        const line = document.createElement('p');
        line.lang = language;
        line.textContent = subtitle(key, language);
        this.el.cap.replaceChildren(heading, line);
      }
      this.el.cap.style.transitionDuration=cap ? '.32s':'.10s';
      this.el.cap.classList.toggle('show',!!cap);
    }
  }

  updateWaterworks(rdt){
    const g=this.game, inp=g.input;
    const end=this.phase==='crossing';
    this.t+=rdt;
    if(end)this.crossing.update(this.t);
    g.engineers.signals.updateLights(g.elapsed);
    this.captions(end?[3.7]:[3.6,7.55],end?CROSSING:APPROACH);
    const skip=this.t>.4 && (inp.pressed('Space')||inp.pressed('Enter')||inp.mouse.lPressed);
    if(!skip && this.t<(end?8.42:11.61))return;
    this.reset('play');
    if(end){
      g.started=true;
      g.showVictory();
    } else {
      g.beginPlay(this.wantTutorial);
      if(this.wantTutorial)this.startTutorial();
      else this.toPlay(false);
    }
  }

  ring(gain) {
    const g = this.game;
    if (g.departure) g.departure.bell = gain;
    else g.audio.samples?.play('bell', null, gain);
  }

  startIntro() {
    const g = this.game;
    this.ring(2.4);
    this.phase = 'intro'; this.t = 0; this.breached = false; this.introTitans = [];
    this.game.audio.dialogue.cancel();
    this.removeColossus(); this.colGone = false;
    g.world.breachPlug.visible = true;
    g.squad.reset(true);
    this.el.bars.classList.add('on'); this.el.skip.classList.remove('hidden');
    this.endYaw = Math.atan2(-g.player.pos.x, WALL_R - g.player.pos.z);
    g.cam.yaw = this.endYaw;
    g.cam.computeAxes();
    g.cam.override = (cam) => this.shot(cam);
  }

  shot(cam) {
    const g = this.game, t = this.t, p = g.player;
    const seg = (t0, t1) => ease(clamp((t - t0) / (t1 - t0), 0, 1));
    let fov = 54;
    if (t < CUTS[0]) {
      const k = seg(0, CUTS[0]);
      // Let the bell and the pennants carry the opening line before revealing the district.
      cam.position.lerpVectors(V([13, 37, -14]), V([37, 52, -43]), k);
      cam.lookAt(-2 - 13*k, 36 - 6*k, 2 + 16*k);
      fov = 52 + k*4;
    } else if (t < CUTS[1]) {
      const k = seg(CUTS[0], CUTS[1]);
      cam.position.lerpVectors(V([-14, 9.5, 269]), V([-9, 11, 294]), k);
      cam.lookAt(_a.set(-3, lerp(37, 50, k), 395));
      fov = 58;
    } else if (t < CUTS[2]) {
      const k = seg(CUTS[1], CUTS[2]);
      const ti = this.introTitans[0];
      cam.position.lerpVectors(V([13, 3.7, 312]), V([3.2, 4.2, 324]), k);
      if (ti) ti.head.getWorldPosition(_a); else _a.set(0, 12, 355);
      _a.y -= 2.7;
      cam.lookAt(_a);
      fov = 48;
    } else {
      const k = seg(CUTS[2], END_T - 0.15);
      const f = _b.set(Math.sin(this.endYaw), 0, Math.cos(this.endYaw));
      const r = _c.set(-f.z, 0, f.x);
      cam.position.copy(p.pos)
        .addScaledVector(f, lerp(-3.4, -1.3, k))
        .addScaledVector(r, lerp(.94, .48, k));
      cam.position.y += lerp(.01, .69, k);
      _a.copy(p.pos).addScaledVector(f, lerp(.58, 12, k*k)).addScaledVector(r,.81);
      _a.y += lerp(.41, 2.25, k);
      cam.lookAt(_a);
      fov = lerp(45, g.cam.baseFov, k*k);
    }
    g.cam.fovOverride = fov;
  }

  spawnColossus() {
    const c = new Titan(this.game, new THREE.Vector3(0, 0, WALL_R + 24), { height: 90, passive: true, tone: '#7d4438', seed: 88109, instant: true });
    c.heading = c.wanderH = Math.PI; c.root.rotation.y = Math.PI;
    c.setState('wander'); c.body.position.y = 0;
    this.colossus = c;
  }

  removeColossus() {
    if (this.colossus) { this.colossus.dispose(); this.colossus = null; }
  }

  breach() {
    const g = this.game, v = g.vfx;
    this.breached = true;
    g.world.breachPlug.visible = false;
    for (let i = 0; i < 14; i++) v.dust(_a.set((Math.random() - 0.5) * 34, Math.random() * 48, 378 + Math.random() * 10), 8.5, 14);
    for (let i = 0; i < 5; i++) v.sparks(_a.set((Math.random() - 0.5) * 28, 10 + Math.random() * 38, 376), 16);
    g.world.spawnBreachDebris?.();
    g.flash = 0.38; g.cam.shake(1.0);
    g.audio.thunder(); g.audio.fall(_a.set(0, 0, 370), 20);
    g.audio.roar(_a.set(0, 10, 360), 15, 1.25, 0.45);
    const spots = [[0, 358, 14], [-13, 350, 11], [11, 346, 12.5]];
    for (const [x, z, h] of spots) {
      const ti = new Titan(g, new THREE.Vector3(x, 0, z), { height: h, passive: true });
      ti.heading = Math.PI + (Math.random() - 0.5) * 0.4; ti.wanderH = ti.heading;
      g.titans.push(ti); this.introTitans.push(ti);
    }
  }

  endIntro() {
    const g = this.game;
    this.game.audio.dialogue.cancel();
    this.removeColossus();
    for (const ti of this.introTitans) { const i = g.titans.indexOf(ti); if (i >= 0) g.titans.splice(i, 1); ti.dispose(); }
    this.introTitans = [];
    g.world.breachPlug.visible = false;
    g.cam.override = null; g.cam.fovOverride = null;
    g.cam.yaw = this.endYaw ?? 0; g.cam.pitch = -0.04; g.cam.target.copy(g.player.pos);
    this.cap = null;
    this.el.bars.classList.remove('on');
    this.el.skip.classList.add('hidden');
    this.el.cap.classList.remove('show');
    this.el.cap.innerHTML = '';
    this.el.fade.style.opacity = 0;
    g.beginPlay(this.wantTutorial);
    if (this.wantTutorial) this.startTutorial();
    else {
      this.toPlay(false);
      g.hud.radio('CAPT. RENO: Breach confirmed at South Gate! Wingmen airborne — escort the Convoy!');
    }
  }

  startTutorial() {
    this.phase = 'tut';
    this.school = new FieldSchool(this.game, this.el.tut);
  }

  finishTutorial(skipped) {
    const g = this.game;
    this.school = null;
    this.phase = 'play';
    g.clearTransientState();
    g.stats = { maxSpeed: 0, bestCombo: 0, time: 0 };
    g.resetObjective();
    this.toPlay(false);
    g.prefs.fieldTutorial = false;
    savePrefs(g.prefs);
    g.hud.toast('OPERATION LIVE<br><span>' + chapter(STORY_CHAPTERS[g.chapterIdx],g.prefs.language).subtitle + '</span>', 2.4);
    if (!skipped) g.audio.dialogue.say('flyHome', true);
  }

  waveLabel() {
    const g = this.game;
    return g.mode === 'endless' ? ui(g,'WAVE')+' '+g.wave : ui(g,'PHASE')+' '+g.wave+' / '+g.maxWave;
  }

  // Locale changes also happen with a paused simulation. Updating labels
  // must never launch another wave, move the camera or advance a trial.
  refreshText() {
    const g = this.game, eng = g.engineers;
    if (this.phase !== 'play') return;
    if (g.mode === 'network') return g.net.refreshText();
    if (eng.dispatch) {
      eng.dispatch.waveLabel();
      eng.dispatch.prompt();
      return;
    }
    if (g.mode === 'training') {
      const course = eng.trial;
      $('wave').textContent = ui(g,course.route.name).toUpperCase();
      if (course.bladesOnly) course.prompt(g);
      else $('obj').textContent = ui(g,'Follow the gold gates or practice strikes on sparring Titans.');
      return;
    }
    if (g.mode === 'endless') {
      $('wave').textContent = g.wave ? this.waveLabel() : ui(g,'ENDLESS DEFENSE');
      $('obj').textContent = g.arena === 'spire' ? (g.prefs.language==='id'?'Pertahankan Bukit Carillon dari gelombang raksasa.':'Hold Carillon Hill against the oncoming giants.') : g.arena === 'airyard'
        ? (g.prefs.language==='id' ? 'Jaga lapangan udara  ·  Peta ' : 'Hold the airyard  ·  Seed ') + g.world.airyard.seed
        : ui(g, g.arena === 'aqueduct' ? 'Defend the aqueduct against incoming waves.' : 'Defend Halvard District against escalating Titan waves.');
      return;
    }
    const entry = chapter(STORY_CHAPTERS[g.chapterIdx],g.prefs.language);
    $('wave').textContent = g.wave ? this.waveLabel() : entry.title.toUpperCase();
    const op = eng.rescue || eng.batteries || eng.signals;
    if (op) $('obj').textContent = objective(g,op);
    else if (eng.winches && (eng.winches.last || eng.atGate)) eng.winches.prompt(g);
    else if (eng.atGate) $('obj').textContent = ui(g,'Protect the gate. Stay within 32 m to speed up repairs.');
    else if (g._waveDone && g.wave >= g.maxWave) $('obj').textContent = ui(g,'Catch up with the engineers. Stay close to speed up the final push.');
    else $('obj').textContent = entry.subtitle;
  }

  toPlay(quick,mark = null) {
    const g = this.game;
    this.phase = 'play';
    this.el.tut.classList.add('hidden');
    g.squad.reset(g.mode !== 'training' && g.mode !== 'network' && !g.engineers.dispatch);
    g.waveT = quick ? 1.5 : 2.8;
    if (g.mode === 'network') return;
    if(g.engineers.dispatch){ g.engineers.dispatch.begin(mark?.phase); return }
    this.refreshText();
    if (g.engineers.activeConvoy) {
      const pos = g.player.pos;
      g.cam.yaw = Math.atan2(-pos.x, (mark ? Math.max(268,mark.z) : 205) - pos.z);
      g.cam.pitch = -.11;
      g.cam.computeAxes();
    } else if(g.engineers.rescue || g.engineers.batteries) {
      const pos=g.player.pos;
      const eng=g.engineers;
      const first=eng.rescue?.sites[mark?.rescued ?? 0]?.point??eng.batteries?.goal??eng.rescue.sites[2].point;
      g.cam.yaw=Math.atan2(first.x-pos.x,first.z-pos.z);
      g.cam.pitch=Math.atan2(first.y-pos.y,Math.hypot(first.x-pos.x,first.z-pos.z));
      g.cam.computeAxes();
    }else if(g.engineers.signals) {
      const pos=g.player.pos;
      const tower=g.engineers.signals.points[mark?.beacons ?? 0];
      g.cam.yaw=Math.atan2(tower.x-pos.x,tower.z-pos.z);
      g.cam.pitch=Math.atan2(tower.y-pos.y-4,Math.hypot(tower.x-pos.x,tower.z-pos.z));
      g.cam.computeAxes();
    } else if (g.mode === 'training') {
      const course=g.engineers.trial;
      const firstGate=course.points[0];
      g.cam.yaw=Math.atan2(firstGate.x-g.player.pos.x,firstGate.z-g.player.pos.z);
      g.cam.pitch=Math.atan2(firstGate.y-g.player.pos.y,Math.hypot(firstGate.z-g.player.pos.z,firstGate.x-g.player.pos.x));
      g.cam.computeAxes();
      // The first aim query runs before the chase camera's next update.
      // Start on the course's bearing, not on the previous run's last target.
      g.cam.camera.position.copy(g.player.pos);
      g.cam.camera.position.y += .55;
      g.cam.camera.lookAt(firstGate);
      g.cam.camera.updateMatrixWorld();
    } else if (g.mode === 'endless') {
      if (g.arena === 'spire') {
        g.cam.yaw=0;
        g.cam.pitch=-.15;
        g.cam.computeAxes();
        return;
      }
      if (g.arena === 'airyard') {
        g.cam.yaw=0;
        g.cam.pitch=.028;
        g.cam.computeAxes();
        return;
      }
      if (g.arena === 'aqueduct') {
        g.cam.yaw = .36;
        g.cam.pitch = -.11;
        g.cam.computeAxes();
      }
    }
  }

  update(rdt) {
    const g = this.game, inp = g.input;
    if(this.phase==='post')return this.updatePost(rdt);
    if(this.phase==='briefing')return this.updateBriefing(rdt);
    if(this.phase==='crossing'||this.phase==='approach')return this.updateWaterworks(rdt);
    if (this.phase === 'intro') {
      this.t += rdt;
      const t = this.t;
      if (!this.breached && t >= BREACH_T) this.breach();
      if (!this.colossus && !this.colGone && t >= CUTS[0] && t < CUTS[1]) this.spawnColossus();
      const c = this.colossus;
      if (c) {
        c.heading = c.wanderH = Math.PI;
        // Anticipate the impact, follow through into the opening, recover.
        // Animate directly so navigation cannot steer the actor off its mark.
        const wind = ease(clamp((t-CUTS[0])/.56,0,1));
        const hit = ease(clamp((t-BREACH_T+.37)/.41,0,1));
        const recoil = ease(clamp((t-BREACH_T-.18)/1.68,0,1));
        const reach = hit*(1-recoil);
        c.root.position.z = WALL_R + 24 - reach*5;
        c.aimArm(1,_a.set(lerp(-22,-4,hit), 77+wind*14-hit*47, 399 - hit*32), 1-.87*recoil, true);
        c.aimArm(0,_a.set(24,56,380), .63 - recoil*.54,true);
        c.animate(rdt, -.12*wind+.51*hit-.32*recoil);
        c.head.rotation.x += .17-.33*reach;
        c.head.rotation.y = -.1+.23*reach;
        setGape(c, Math.sin(recoil * Math.PI));
        c.updateHitboxes();
        if (this.breached && Math.random() < rdt * 24) {
          c.head.getWorldPosition(_a);
          g.vfx.steam(_a.add(_b.set((Math.random() - 0.5) * 14, (Math.random() - 0.3) * 10, (Math.random() - 0.5) * 8)), 8.5, 2.8);
        }
        if (t >= CUTS[1]) { this.removeColossus(); this.colGone = true; }
      }
      if (this.breached && t < CUTS[2] && Math.random() < rdt * 32) {
        g.vfx.steam(_a.set((Math.random() - 0.5) * 32, Math.random() * 44, 372 + Math.random() * 12), 6.5, 2.8);
      }
      this.captions(CUTS,CAPS);
      const skip = t > 0.5 && (inp.pressed('Space') || inp.pressed('Enter') || inp.mouse.lPressed);
      if (t >= END_T || skip) this.endIntro();
      return;
    }
    if (this.school && g.started && !g.player.dead) this.school.update(rdt);
  }
}
