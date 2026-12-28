import { chapter } from './locale/archive.js';
import { ui } from './locale/interface.js';
import { objective } from './locale/mission.js';
import { subtitle, chapterTitle } from './dialogue.js';
import { Breach, CUTS, END_T } from './campaign/breach.js';
import { RedThread } from './sail/film.js';
import { Crossing } from './entities/crossing.js';
import { FieldSchool } from './fieldSchool.js';
import { STORY_CHAPTERS } from './progression.js';
import { WALL_R } from './world.js';
import { clamp, savePrefs } from './util.js';

const $ = (id) => document.getElementById(id);

const CAPS = [
  [0.3, 3.55, 'HALVARD DISTRICT', 'home'],
  [4.96, 7.86, 'THE SOUTH GATE', 'gate'],
  [8.34, 11.23, 'BREACH DETECTED', 'engineers'],
  [11.57, 14.22, 'WINGS OF STEEL', 'blades'],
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
    this.breachScene?.stop();
    this.breachScene=null;
    this.letters?.stop();
    this.letters=null;
    this.brief?.dispose();
    this.brief=null;
    this.school = null;
    if(this.crossing)this.crossing.group.visible=false;
    this.phase = phase;
    this.t = 0; this.cap = null;
    this.endYaw = undefined;
    g.cam.override = null; g.cam.fovOverride = null;
    g.world.breachPlug.reset(phase === 'title');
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
    if (g.engineers.batteries) g.audio.samples?.bastion();
    if (g.engineers.winches) g.audio.samples?.avenue();
    if (g.engineers.flight) g.audio.samples?.waterworks();
    if (g.engineers.rescue) g.audio.samples?.couriers();
    if (g.engineers.hunt) g.audio.samples?.hunters();
    this.wantTutorial = withTutorial = !!withTutorial && !g.engineers.dispatch;
    $('title').classList.add('hidden');
    $('deploy').classList.add('hidden');
    if (mode === 'campaign' && withCutscene) {
      if (g.engineers.dispatch) this.startPost(false);
      else if(g.engineers.signals)this.startApproach();
      else if (g.engineers.rescue || g.engineers.hunt || g.engineers.batteries || g.engineers.winches)this.startBriefing();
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
    const eng=g.engineers;
    this.letters=(eng.hunt ?? eng.rescue ?? eng.batteries ?? eng.winches?.race ?? eng.dispatch).movie(end);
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
    const eng=g.engineers;
    this.brief=(eng.rescue ?? eng.hunt ?? eng.batteries ?? eng.winches.race).movie(false);
    this.el.bars.classList.add('on');
    this.el.skip.classList.remove('hidden');
    g.cam.override=cam=>this.brief.camera(cam,this.t);
  }

  updateBriefing(dt){
    const g=this.game;
    this.t+=dt;
    this.brief.frame(this.t,dt);
    this.captions(this.brief.cuts ?? [3.95],this.brief.captions);
    const i=g.input;
    if(this.t<(this.brief.duration ?? 8.1) && !(this.t>.4 && (i.pressed('Space')||i.pressed('Enter')||i.mouse.lPressed||i.actionPressed('reel'))))return;
    this.reset('play');
    i.clear();
    g.beginPlay(this.wantTutorial);
    if(this.wantTutorial)this.startTutorial();
    else this.toPlay(false);
  }

  startApproach(){
    this.stageWaterworks(false);
  }

  startCrossing(){
    this.crossing??=new Crossing(this.game.scene);
    this.crossing.group.visible=true;
    this.stageWaterworks(true);
  }

  stageWaterworks(end) {
    const g=this.game, signals=g.engineers.signals;
    this.phase=end?'crossing':'approach';
    this.t=0;
    this.cap=null;
    signals.film??=new RedThread(g);
    this.letters=signals.film.begin(end ? this.crossing : null);
    this.el.bars.classList.add('on');
    this.el.skip.classList.remove('hidden');
    g.cam.override=cam=>this.letters.camera(cam,this.t);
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
    this.letters.pose(this.t,rdt);
    g.engineers.signals.updateLights(g.elapsed);
    this.captions(this.letters.cuts,this.letters.caps);
    const skip=this.t>.4 && (inp.pressed('Space')||inp.pressed('Enter')||inp.mouse.lPressed||inp.actionPressed('reel'));
    if(!skip && this.t<this.letters.duration)return;
    inp.clear();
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
    else return g.audio.samples?.play('bell', null, gain);
  }

  startIntro() {
    const g = this.game;
    this.phase = 'intro'; this.t = 0;
    g.audio.dialogue.cancel();
    this.breachScene = new Breach(g);
    this.breachScene.bell = this.ring(2.4);
    this.el.bars.classList.add('on'); this.el.skip.classList.remove('hidden');
    this.endYaw = Math.atan2(-g.player.pos.x, WALL_R - g.player.pos.z);
    g.cam.yaw = this.endYaw;
    g.cam.computeAxes();
    g.cam.override = (cam) => this.breachScene.shot(cam);
  }

  endIntro() {
    const g = this.game;
    g.audio.dialogue.cancel();
    const keepFormation = !this.wantTutorial && this.t >= END_T;
    this.breachScene.stop(keepFormation);
    this.breachScene = null;
    g.cam.override = null; g.cam.fovOverride = null;
    g.cam.yaw = this.endYaw ?? 0; g.cam.pitch = -0.04;
    g.cam.target.copy(g.player.pos); g.cam.target.y += .55; g.cam.dist = 4.2;
    this.cap = null;
    this.el.bars.classList.remove('on');
    this.el.skip.classList.add('hidden');
    this.el.cap.classList.remove('show');
    this.el.cap.innerHTML = '';
    this.el.fade.style.opacity = 0;
    g.beginPlay(this.wantTutorial);
    if (this.wantTutorial) this.startTutorial();
    else {
      this.toPlay(false, null, keepFormation);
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
    const op = eng.hunt || eng.rescue || eng.batteries || eng.signals;
    if (op) $('obj').textContent = objective(g,op);
    else if (eng.winches) eng.winches.prompt(g);
    else if (eng.atGate) $('obj').textContent = ui(g,'Protect the gate. Stay within 32 m to speed up repairs.');
    else if (g._waveDone && g.wave >= g.maxWave) $('obj').textContent = ui(g,'Catch up with the engineers. Stay close to speed up the final push.');
    else $('obj').textContent = entry.subtitle;
  }

  toPlay(quick,mark = null, keepFormation = false) {
    const g = this.game;
    this.phase = 'play';
    const flight = g.engineers.flight;
    if (flight) {
      flight.school.begin(g, mark);
      if (flight.freeFlight && !g.wave) {
        // Start on the west parapet, clear of the signal brazier.
        const west = flight.points[0];
        g.player.pos.set(west.x + 6.2, west.y - 4.66, west.z - 1.45);
        g.cam.target.copy(g.player.pos);
      }
    }
    // Place the launchers before accepting input on the first simulation
    // step. A restart can leave the model on the far side of the map.
    g.player.model.root.position.copy(g.player.pos);
    g.player.model.root.quaternion.copy(g.player.quat);
    g.player.model.root.updateMatrixWorld(true);
    this.el.tut.classList.add('hidden');
    if(g.engineers.batteries)g.engineers.batteries.begin(g);
    if (!keepFormation) g.squad.reset(g.mode !== 'training' && g.mode !== 'network' && !g.engineers.dispatch);
    g.waveT = quick ? 1.5 : 2.8;
    if (g.mode === 'network') return;
    if(g.engineers.dispatch){ g.engineers.dispatch.begin(mark?.phase); return }
    if (g.engineers.hunt) {
      const markPoint=g.engineers.hunt.begin(mark);
      const pos=g.player.pos;
      g.cam.yaw=Math.atan2(markPoint.x-pos.x,markPoint.z-pos.z);
      g.cam.pitch=Math.atan2(markPoint.y-pos.y,Math.hypot(markPoint.x-pos.x,markPoint.z-pos.z));
      g.cam.computeAxes();
      g.cam.camera.position.copy(pos);
      g.cam.camera.position.y+=.55;
      g.cam.camera.lookAt(markPoint);
      g.cam.camera.updateMatrixWorld();
    }
    this.refreshText();
    if (g.engineers.activeConvoy) {
      const pos = g.player.pos;
      g.cam.yaw = Math.atan2(-pos.x, (mark ? Math.max(268,mark.z) : 205) - pos.z);
      g.cam.pitch = -.11;
      g.cam.computeAxes();
      g.engineers.winches?.race.begin(mark);
    } else if(g.engineers.rescue) {
      const pos=g.player.pos;
      const eng=g.engineers;
      const first=eng.rescue?.sites[mark?.rescued ?? 0]?.point??eng.batteries?.goal??eng.rescue.sites[2].point;
      g.cam.yaw=Math.atan2(first.x-pos.x,first.z-pos.z);
      g.cam.pitch=Math.atan2(first.y-pos.y,Math.hypot(first.x-pos.x,first.z-pos.z));
      g.cam.computeAxes();
    }else if(g.engineers.signals) {
      const pos=g.player.pos;
      const tower=g.engineers.signals.points[Math.min(2, mark?.beacons ?? 0)];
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
        const east = flight.points[1];
        g.cam.yaw = Math.atan2(east.x-g.player.pos.x,east.z-g.player.pos.z);
        g.cam.pitch = .028;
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
      this.breachScene.update(t, rdt);
      this.captions(CUTS,CAPS);
      const skip = t > 0.5 && (inp.pressed('Space') || inp.pressed('Enter') || inp.mouse.lPressed);
      if (t >= END_T || skip) this.endIntro();
      return;
    }
    if (this.school && g.started && !g.player.dead) this.school.update(rdt);
  }
}
