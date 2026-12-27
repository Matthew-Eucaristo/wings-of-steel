import { checkpoint, available, showCheckpoint, regroup, claimKills } from './campaign/checkpoint.js';
import { objective } from './locale/mission.js';
import { chapter, place, sky, outcomes, falls, tactics } from './locale/archive.js';
import { Interface, clientLanguage, ui, toggle } from './locale/interface.js';
import { GpuTimer } from './gpuTimer.js';
import { FrameBudget, drawingRatio } from './frameBudget.js';
import ForgeWorker from './entities/forge.worker.js?worker&inline';
import { RigLibrary } from './entities/rigLibrary.js';
import { skinTextures } from './textures.js';
import { challengers } from './combat/runScore.js';
import { RACE_SEED, yardSeed } from './yardPlan.js';
import { launch } from './recovery.js';
import { Wardrobe } from './wardrobe.js';
import { PrecisionRange } from './range.js';
import { campaignOptions } from './campaign/options.js';
import { rules, fieldResupply } from './campaign/rules.js';
import { deployment } from './campaign/formation.js';
import { sector, reinforcementSite } from './field.js';
import { upgradesFor } from './combat/upgrades.js';
import { clockTime, course, findClearSpot } from './trials.js';
import { Director } from './replay/director.js';
import { Atlas } from './atlas.js';
import { bindPointer } from './controls.js';
import { defaults, bindGraphics } from './graphics.js';
import { bindMenu } from './menu.js';
import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { APPEARANCE_PRESETS, DEFAULT_APPEARANCE } from './playerModel.js';
import { Titan, TITAN_NAMES } from './titan.js';
import { Engineers } from './engineers.js';
import { Squad } from './squad.js';
import { CameraRig } from './camera.js';
import { VFX, VFX_COLORS } from './vfx.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { Post } from './post.js';
import { Story } from './story.js';
import { createRayHit } from './collision.js';
import { STORY_CHAPTERS, ARENAS, WEATHERS, BOSS_TYPES, defaultProgress, isChapterUnlocked, isCosmeticUnlocked, unlockHint, buildWavePlan, suggestedChapter } from './progression.js';
import { MultiplayerClient } from './net/multiplayer.js';
import { ShifterAbilities } from './entities/shifters.ts';
import { canCounter, reflect } from './combat/counters.ts';
import { exposed } from './combat/ballistics.ts';
import { ORBIT } from './physics/orbit.ts';
import { landingForce, blastDirection } from './combat/fall.ts';
import { CannonController } from './combat/cannonControl.ts';
import { clamp, damp, lerp, rand, easeOutQuart, loadPrefs, savePrefs, DEFAULT_BINDS, BIND_LABELS, formatKey } from './util.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _boulderHit = createRayHit();

const DEATH_TIPS = {
  eaten: (k) => `When grabbed, mash LMB / ${k('reel')} fast — or mark the titan with ${k('command')} so your squad cuts you free.`,
  swat: (k) => `Tap ${k('boost')} + ${k('left')} or ${k('right')} on EVADE to slip past a strike. Rally with ${k('command')} away from a target to treat injuries.`,
  crash: (k) => `Air-brake with ${k('back')} + ${k('boost')} before walls. Tap ${k('reel')} right as you hit a wall to wall-kick away unharmed.`,
  convoy: (k) => `Titans within 20m pin the convoy. Mark the closest one with ${k('command')} — squad and cannons focus it while you go for the nape.`,
  carillon:(k)=>`Hold ${k('orbit')} and ${k('reel')} to pull the pin. Swing behind the drive. Use ${k('interact')} to rise from the streets.`,
  train:(k)=>`Cut the raised arm or hold ${k('orbit')} and slash the nape. Press ${k('interact')} for the rescue cable.`,
  airship:(k)=>`Watch for the red trace. Cut a wing to interrupt it. Press ${k('interact')} in open sky to catch the hoist.`,
  batteries: (k) => `Land beside a damaged gun to repair it. Press ${k('interact')} to take the controls. Break a Titan’s legs to halt its attack.`,
  district: (k) => `Bring titans down before they wade through the houses. Mark big ones with ${k('command')} for artillery support.`,
};

class Input {
  constructor(canvas, game) {
    this.game = game;
    this.keys = new Set();
    this.edge = new Set();
    this.padKeys = new Set();
    this.padActions = new Set();
    this.usingPad = false;
    this.padEdge = new Set();
    this.rebinding = null;
    this.mouse = { l: false, r: false, lPressed: false, dx: 0, dy: 0 };
    addEventListener('keydown', (e) => {
      if (this.rebinding) {
        e.preventDefault();
        e.stopPropagation();
        this.rebinding(e.code);
        return;
      }
      if (!game.locked && !game.story?.active) return;
      if (['Space', 'Tab', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
      this.usingPad = false;
      if (!this.keys.has(e.code)) this.edge.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (!game.locked) return;
      this.usingPad = false;
      if (e.button === 1) {
        e.preventDefault();
        if (!this.mouse.m) this.mouse.mPressed = true;
        this.mouse.m = true;
      }
      if (e.button === 0) { this.buttonDown = this.mouse.l = true; this.mouse.lPressed = true; }
      if (e.button === 2) this.mouse.r = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.buttonDown = this.mouse.l = false; if (e.button === 1) this.mouse.m = false; if (e.button === 2) this.mouse.r = false; });
    addEventListener('contextmenu', (e) => { if (game.locked) e.preventDefault(); });
    addEventListener('mousemove', (e) => { if (game.locked) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; } });
  }
  clear() {
    this.keys.clear();
    this.padActions.clear();
    this.padKeys.clear();
    this.buttonDown = this.padSlash = this.mouse.l = this.mouse.m = this.mouse.r = false;
    this.endFrame();
  }
  pollGamepad(dt) {
    const dx = +this.key('ArrowRight') - +this.key('ArrowLeft');
    const dy = +this.key('ArrowDown') - +this.key('ArrowUp');
    this.mouse.dx += dx * 1060 * dt;
    this.mouse.dy += dy * 860 * dt;
    let p;
    try { p = navigator.getGamepads?.()[0]; }
    catch { return; } // Unavailable if the frame's permissions policy disallows gamepads.
    if (!p) this.usingPad = false;
    if (!p && !this.padActions.size && !this.padKeys.size && !this.padSlash) return;
    const nextK = new Set();
    const nextA = new Set();
    if (p) {
      const ax = p.axes, bt = p.buttons, dead = 0.22;
      if (ax[0] < -dead) nextA.add('left'); if (ax[0] > dead) nextA.add('right');
      if (ax[1] < -dead) nextA.add('forward'); if (ax[1] > dead) nextA.add('back');
      if (bt[6]?.value > 0.25) nextA.add('hookL'); if (bt[7]?.value > 0.25) nextA.add('hookR');
      if (bt[4]?.pressed || bt[5]?.pressed) nextA.add('boost');
      if (bt[10]?.pressed) nextA.add('orbit');
      if (bt[11]?.pressed && this.game.mode!=='training' && !this.game.story.school) nextA.add('interact');
      if (bt[0]?.pressed) nextA.add('reel');
      if (bt[1]?.pressed) nextA.add('hookMode');
      if (bt[3]?.pressed) nextA.add('reloadGas');
      if (bt[12]?.pressed) nextA.add('reloadBlade');
      if (bt[13]?.pressed) nextA.add('spear');
      if (bt[15]?.pressed) nextA.add('command');
      if (bt[9]?.pressed) nextK.add('Escape');
      if (this.game.story.school || this.game.mode==='training') {
        if (bt[11]?.pressed) nextA.add('retryTrial');
        if (this.game.story.school && bt[8]?.pressed) nextK.add('Enter');
        else if (bt[8]?.pressed) nextA.add('replay');
      }
      if (this.game.pendingUpgrades) {
        if (bt[14]?.pressed) nextK.add('Digit1');
        if (bt[13]?.pressed) { nextA.delete('spear'); nextK.add('Digit2'); }
        if (bt[15]?.pressed) { nextA.delete('command'); nextK.add('Digit3'); }
      }
      this.mouse.dx += Math.abs(ax[2] || 0) > dead ? ax[2] * 1020 * dt : 0;
      this.mouse.dy += Math.abs(ax[3] || 0) > dead ? ax[3] * 840 * dt : 0;
      const slash = !!bt[2]?.pressed;
      if (slash && !this.padSlash) this.mouse.lPressed = true;
      this.mouse.l = !!this.buttonDown || slash;
      this.padSlash = slash;
    } else {
      this.mouse.l = !!this.buttonDown;
      this.padSlash = false;
    }
    for (const k of nextK) if (!this.padKeys.has(k)) this.edge.add(k);
    for (const a of nextA) if (!this.padActions.has(a)) this.padEdge.add(a);
    this.padKeys = nextK;
    if(nextA.size || this.padSlash || nextK.size || Math.abs(p?.axes[2])>.22 || Math.abs(p?.axes[3])>.22)this.usingPad=true;
    else if(this.keys.size || this.mouse.l || this.mouse.r || this.mouse.m)this.usingPad=false;
    this.padActions = nextA;
  }
  key(c) { return this.keys.has(c) || this.padKeys.has(c); }
  pressed(c) { return this.edge.has(c); }
  action(name) {
    if (name === 'orbit' && this.mouse.m) return true;
    const code = this.game.prefs?.binds?.[name] || DEFAULT_BINDS[name];
    if (this.keys.has(code) || this.padActions.has(name)) return true;
    if (name === 'boost' && code === 'ShiftLeft' && this.keys.has('ShiftRight')) return true;
    return false;
  }
  actionPressed(name) {
    if (name === 'orbit' && this.mouse.mPressed) return true;
    const code = this.game.prefs?.binds?.[name] || DEFAULT_BINDS[name];
    if (this.edge.has(code) || this.padEdge.has(name)) return true;
    if (name === 'boost' && code === 'ShiftLeft' && this.edge.has('ShiftRight')) return true;
    return false;
  }
  endFrame() { this.edge.clear(); this.padEdge.clear(); this.mouse.lPressed = this.mouse.mPressed = false; this.mouse.dx = this.mouse.dy = 0; }
}

class Game {
  constructor() {
    this.prefs = loadPrefs({
      ...defaults,
      quality: 2,
      sensMult: 1.0,
      fov: 75,
      volume: 0.8,
      musicVol: 0.65,
      sfxVol: 0.9,
      voiceVol: 0.9,
      language: clientLanguage(navigator.language),
      subtitles: clientLanguage(navigator.language),
      ambience: 0.65,
      invertY: false,
      music: true,
      shake: true,
      showFps: false,
      fpDefault: false,
      autoCycle: true,
      race: 'best',
      difficulty: 'scout',
      introCutscene: true,
      fieldTutorial: true,
      bestKills: 0,
      bestWave: 0,
      bestRank: '',
      appearance: { ...DEFAULT_APPEARANCE },
      binds: { ...DEFAULT_BINDS },
      progress: defaultProgress(),
    }, APPEARANCE_PRESETS);

    this.locale = new Interface(this);
    const canvas = document.getElementById('c');
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    this.frameBudget = new FrameBudget();
    this.gpuTimer = new GpuTimer(renderer.getContext());
    this.adaptiveScale = 1;
    renderer.setDrawingBufferSize(innerWidth, innerHeight, this.drawingRatio());
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.mode = 'campaign';
    this.exercise = 'flight';
    this.arena = 'town';
    this.yardSeed=RACE_SEED;
    this.weather = 'dusk';
    this.chapterIdx = suggestedChapter(this.prefs.progress);
    this.maxWave = STORY_CHAPTERS[this.chapterIdx].waves;
    this.playerClass = 'balanced';
    this.rigs = new RigLibrary();
    this.rigs.warm(() => new ForgeWorker({ name: 'Halvard · Character meshes' }));
    this.world = new World(this.scene, renderer);
    this.world.gameRef = this;
    this.world.build();
    skinTextures();
    this.titans = [];
    this.boulders = [];
    this.boulderPool = [];
    this.cam = new CameraRig(this);
    this.input = new Input(canvas, this);
    this.audio = new Audio(this);
    this.vfx = new VFX(this);
    this.player = new Player(this, this.prefs.appearance);
    this.engineers = new Engineers(this);
    this.squad = new Squad(this);
    this.squad.reset(false);
    this.hud = new HUD(this);
    this.post = new Post(renderer, this.scene, this.cam.camera, this.world);
    this.story = new Story(this);
    this.net = new MultiplayerClient(this);
    this.shifters = new ShifterAbilities(this);
    this.cannon = new CannonController(this);
    this.TitanClass = Titan;

    this.stats = { maxSpeed: 0, bestCombo: 0, time: 0 };
    this.kills = 0;
    this.squadKills = 0;
    this.wave = 0;
    this.waveT = 2.4;
    this.spawnQueue = [];
    this.spawnBurst = 0;
    this.spawnGroupT = 0;
    this.wavePlan = null;
    this.timeScale = 1;
    this.hitstopT = 0;
    this.hitstopScale = 1;
    this.rampT = 0;
    this.rampDur = 0.001;
    this.rampFrom = 1;
    this.impactPulse = 0;
    this.bloodMist = 0;
    this.flash = 0;
    this.intensity = 0;
    this.pendingUpgrades = null;
    this.started = false;
    this.locked = false;
    this.won = false;
    this.endless = false;
    this.elapsed = 0;

    this.cam.yaw = Math.atan2(-this.player.pos.x, -this.player.pos.z);
    this.cam.target.copy(this.player.pos);
    this.applyPrefs(false);
    this.applyAppearance();
    this.updateBestBanner();

    addEventListener('resize', () => {
      if (renderer.xr.isPresenting) return;
      this.updateScale(true);
      this.drill?.resize();
      this.cam.resize();
    });

    this.syncPause = () => {
      const settingsOpen = !document.getElementById('settings').classList.contains('hidden');
      const guideOpen = !document.getElementById('guide').classList.contains('hidden');
      const hide = this.replay?.active || this.atlas?.open || settingsOpen || guideOpen || this.locked || !this.started || this.story.active || this.player.dead || (this.won && !this.endless);
      document.getElementById('paused').classList.toggle('hidden', hide);
      if (this.hud?.el?.hud) this.hud.el.hud.classList.toggle('dim', !hide || settingsOpen || !!this.atlas?.open);
      if (!hide && this.hud?.el?.help) this.hud.el.help.classList.add('hidden');
    };
    const lock = bindPointer(this, canvas);
    this.atlas=new Atlas(this);
    this.replay=new Director(this);

    const deployEl = document.getElementById('deploy');
    const titleEl = document.getElementById('title');
    const guideEl = document.getElementById('guide');
    const optIntro = document.getElementById('opt-intro');
    const optTut = document.getElementById('opt-tut');

    const seed = document.getElementById('yard-seed');
    seed.onchange = () => { this.yardSeed = yardSeed(seed.value); seed.value = this.yardSeed; };
    document.getElementById('yard-shuffle').onclick = () => {
      this.yardSeed = 1 + Math.floor(Math.random()*999999);
      seed.value = this.yardSeed;
    };
    const updateDifficulty = campaignOptions(this);
    const renderDeployOptions = () => {
      updateDifficulty();
      document.getElementById('yard-options').classList.toggle('hidden', this.arena!=='airyard' || this.mode!=='endless');
      seed.value=this.yardSeed;
      const local = this.prefs.language === 'id';
      const isCamp = this.mode === 'campaign';
      const training = this.mode==='training';
      const duel=training && this.exercise==='duel';
      const cutting = training && (duel || this.exercise==='nape');
      document.getElementById('trial-switch').classList.toggle('hidden',!training);
      document.getElementById('nape-options').classList.toggle('hidden',!cutting);
      document.getElementById('range-options').classList.toggle('hidden', !training || cutting);
      document.getElementById('race-options').classList.toggle('hidden', !training || cutting);
      if (training && !cutting) {
        for (const button of document.querySelectorAll('[data-race]')) {
          const selected = button.dataset.race === this.prefs.race;
          button.classList.toggle('selected', selected);
          button.setAttribute('aria-pressed', String(selected));
        }
        const best = this.prefs.trialBests?.[this.arena];
        const hint = this.prefs.race === 'off' ? 'Solo flight. Your best time and route are still recorded.' :
          this.prefs.race === 'gold' ? 'Follow the cyan pilot to match the gold medal time.' :
          best ? 'Best ' + clockTime(best.time) + ' · Race your violet ghost. Cyan guide if no replay.' :
            'Chase the gold pace until you set your first record.';
        document.getElementById('race-tip').textContent = local && best && this.prefs.race==='best'
          ? 'Rekor '+clockTime(best.time)+' · Kejar bayangan ungu milikmu. Biru muda jika rekaman belum ada.' : ui(this,hint);
      }
      document.getElementById('classes').classList.toggle('hidden',cutting);
      document.getElementById('class-label').classList.toggle('hidden',cutting);
      document.getElementById('start').textContent=ui(this,duel ? 'START CROWN DUEL' : cutting ? 'START NAPE RUN' : 'DEPLOY');
      for (const btn of document.querySelectorAll('[data-exercise]')){
        const on=btn.dataset.exercise===this.exercise;
        btn.classList.toggle('selected',on);
        btn.setAttribute('aria-pressed',String(on));
      }
      if (cutting) {
        document.getElementById('run-orbit').textContent=formatKey(this.prefs.binds.orbit);
        const challenger=challengers[this.arena];
        document.getElementById('run-name').textContent=ui(this,duel?challenger.title:'Nape Run').toUpperCase();
        document.getElementById('run-tip').textContent=local ? (duel
          ? 'Tebas saat emas. Kait lagi saat penanda biru muncul. Untuk emas, lakukan dua tebasan silang dalam '+challenger.gold+' dtk termasuk bonus.'
          : 'Klik saat emas. Rangkai 5 tebasan dalam 14 dtk termasuk bonus. Tiap sambungan memangkas 0,45 dtk dan tebasan sempurna 0,24 dtk.') : duel?
          'Slash on gold. Re-hook at the blue marker for a cross cut. Gold needs two cross cuts in '+challenger.gold+'s after bonuses.' :
          'Click on gold. Gold needs a chain of five in 14s after bonuses. Each link saves 0.45s and each perfect cut saves 0.24s.';
        const rec=(duel?this.prefs.duelBests:this.prefs.napeBests)?.[this.arena];
        document.getElementById('run-best').textContent=rec ? (local?'REKOR ':'BEST ')+clockTime(rec.score) : ui(this,'SCOUT · DUAL BLADES');
      }
      document.getElementById('pane-campaign').classList.toggle('active', isCamp);
      document.getElementById('pane-arena').classList.toggle('active', !isCamp);
      document.querySelectorAll('#modes button').forEach((x) => {
        const active = x.dataset.mode === this.mode;
        x.classList.toggle('active', active);
        x.classList.toggle('selected', active);
      });

      const chList = document.getElementById('chapter-list');
      chList.innerHTML = '';
      STORY_CHAPTERS.forEach((entry, idx) => {
        const ch = chapter(entry,this.prefs.language);
        const unlocked = isChapterUnlocked(this.prefs.progress, idx);
        const rank = this.prefs.progress.chapterRanks?.[ch.id] || '';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chapter-card' + (ch.dispatch?' post-runner':'') + (this.chapterIdx === idx ? ' selected' : '') + (!unlocked ? ' locked' : '');
        const prefix = local ? 'BAB' : 'CH.';
        const hint = unlocked ? ch.subtitle : local ? `Tuntaskan Bab ${STORY_CHAPTERS[idx-1].num} dulu` : `Clear Chapter ${STORY_CHAPTERS[idx-1].num} to unlock`;
        const reward = unlocked ? (local?'Hadiah · ':'Reward: ')+ch.unlockReward.label : (local?'TERKUNCI':'LOCKED');
        b.innerHTML = `<span class="ch-num">${prefix} ${ch.num}</span>${rank ? `<span class="ch-rank">${rank}</span>` : ''}<b>${ch.title}</b><small>${hint}</small><div class="ch-rew">${reward}</div>`;
        if(ch.dispatch)b.querySelector('.ch-num').textContent = ch.dispatch==='bell' ? (local?'BAB IX · BENTENG':'CH. IX · SIEGE') : ch.dispatch==='express' ? (local?'BAB VIII · KERETA':'CH. VIII · RAIL CHASE') : local ? 'BAB VII · SERBUAN UDARA' : 'CH. VII · AIR RAID';
        b.onclick = () => {
          if (!unlocked) return;
          if(ch.dispatch==='bell') this.audio.samples?.carillon();
          else if(ch.dispatch==='express') this.audio.samples?.express();
          else if(ch.dispatch) this.audio.samples?.airmail();
          this.chapterIdx = idx;
          this.arena = ch.arena;
          this.weather = ch.weather;
          this.maxWave = ch.waves;
          this.world.applyAtmosphere(this.weather);
          renderDeployOptions();
        };
        chList.appendChild(b);
      });

      const arList = document.getElementById('arena-list');
      arList.innerHTML = '';
      for (const ar of ARENAS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.arena=ar.id;
        b.classList.toggle('selected', this.arena === ar.id);
        const card = place(ar,this.prefs.language);
        b.innerHTML = `<b>${card.name}</b><small>${card.desc}</small>`;
        b.onclick = () => { this.arena = ar.id; renderDeployOptions(); };
        arList.appendChild(b);
      }

      const wList = document.getElementById('weather-list');
      wList.innerHTML = '';
      for (const w of WEATHERS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = sky(w,this.prefs.language);
        b.classList.toggle('selected', this.weather === w.id);
        b.onclick = () => { this.weather = w.id; this.world.applyAtmosphere(this.weather); renderDeployOptions(); };
        wList.appendChild(b);
      }

      optIntro.textContent = toggle(this, 'INTRO CUTSCENE', this.prefs.introCutscene);
      optIntro.classList.toggle('toggle-on', !!this.prefs.introCutscene);
      optTut.classList.toggle('hidden',isCamp && !!STORY_CHAPTERS[this.chapterIdx]?.dispatch);
      optTut.textContent = toggle(this, 'FIELD TUTORIAL', this.prefs.fieldTutorial);
      optTut.classList.toggle('toggle-on', !!this.prefs.fieldTutorial);
    };
    for (const btn of document.querySelectorAll('[data-race]')) {
      btn.onclick = () => {
        this.prefs.race = btn.dataset.race;
        savePrefs(this.prefs);
        renderDeployOptions();
      };
    }
    for (const btn of document.querySelectorAll('[data-exercise]')){
      btn.onclick=()=>{this.exercise=btn.dataset.exercise;renderDeployOptions();};
    }
    this.renderDeployOptions = renderDeployOptions;

    document.getElementById('openplay').onclick = () => {
      this.audio.init();
      renderDeployOptions();
      document.querySelectorAll('#classes button').forEach(x=>x.classList.toggle('selected',x.dataset.class===this.playerClass));
      titleEl.classList.add('hidden');
      deployEl.classList.remove('hidden');
    };
    document.getElementById('closedeploy').onclick = () => {
      deployEl.classList.add('hidden');
      titleEl.classList.remove('hidden');
    };
    document.getElementById('openguide').onclick = () => {
      this.audio.init();
      guideEl.classList.remove('hidden');
    };
    document.getElementById('closeguide').onclick = () => {
      guideEl.classList.add('hidden');
    };
    optIntro.onclick = () => { this.prefs.introCutscene = !this.prefs.introCutscene; savePrefs(this.prefs); renderDeployOptions(); };
    optTut.onclick = () => { this.prefs.fieldTutorial = !this.prefs.fieldTutorial; savePrefs(this.prefs); renderDeployOptions(); };

    for (const b of document.querySelectorAll('#modes button')) {
      b.onclick = () => {
        this.mode = b.dataset.mode;
        this.endless = this.mode === 'endless';
        if (this.mode === 'campaign') {
          const ch = STORY_CHAPTERS[this.chapterIdx] || STORY_CHAPTERS[0];
          this.arena = ch.arena;
          this.weather = ch.weather;
          this.maxWave = ch.waves;
          this.world.applyAtmosphere(this.weather);
        }
        renderDeployOptions();
      };
    }
    for (const b of document.querySelectorAll('#classes button')) {
      b.onclick = () => {
        this.playerClass = b.dataset.class;
        document.querySelectorAll('#classes button').forEach((x) => x.classList.toggle('selected', x === b));
        this.player.applyClass(this.playerClass, true);
      };
    }

    document.getElementById('start').onclick = () => {
      const ch = STORY_CHAPTERS[this.chapterIdx] || STORY_CHAPTERS[0];
      if (this.mode === 'campaign') {
        this.arena = ch.arena;
        this.weather = ch.weather;
        this.maxWave = ch.waves;
      }
      this.startSession(this.mode === 'campaign' && !!this.prefs.introCutscene, this.mode === 'campaign' && !!this.prefs.fieldTutorial);
      lock();
    };

    this.bindStorybookUI();
    this.bindMultiplayerUI();
    document.getElementById('cont').onclick = () => {
      showCheckpoint(this, null);
      this.mode = 'endless';
      this.endless = true;
      this.won = false;
      if(this.engineers.dispatch){
        this.restart();
        lock();
        return;
      }
      this.engineers.reset('endless');
      document.getElementById('win').classList.add('hidden');
      this.hud.show(true);
      this.story.toPlay(false);
      this.offerUpgrades();
      this.syncPause();
      lock();
    };
    document.getElementById('nextch').onclick = () => {
      const next = STORY_CHAPTERS[this.chapterIdx + 1];
      if (!next) return;
      this.mode = 'campaign';
      this.chapterIdx++;
      this.arena = next.arena;
      this.weather = next.weather;
      this.maxWave = next.waves;
      document.getElementById('win').classList.add('hidden');
      this.startSession(this.prefs.introCutscene, false);
      lock();
    };
    document.getElementById('again').onclick = () => { this.restart(); lock(); };
    document.getElementById('winmenu').onclick = () => this.returnToMenu();
    for (const button of document.querySelectorAll('[data-checkpoint]')) {
      button.onclick = (e) => {
        e.stopPropagation();
        if (!available(this) || button.closest('.hidden')) return;
        this.restart(this.checkpoint);
        lock();
      };
    }
    document.getElementById('retry').onclick = () => { this.restart(); lock(); };
    document.getElementById('deadmenu').onclick = () => this.returnToMenu();
    document.getElementById('resume').onclick = (e) => { e.stopPropagation(); lock(); };
    document.getElementById('prestart').onclick = (e) => { e.stopPropagation(); this.restart(); lock(); };
    document.getElementById('pmenu').onclick = (e) => { e.stopPropagation(); this.returnToMenu(); };
    document.getElementById('paused').onclick = (e) => { if (e.target.closest('button')) return; lock(); };
    canvas.addEventListener('click', () => {
      const settingsOpen = !document.getElementById('settings').classList.contains('hidden');
      if (!settingsOpen && this.started && !this.locked && !this.player.dead && !(this.won && !this.endless)) lock();
    });

    this.drill = new PrecisionRange(this);
    bindMenu(this);
    this.bindSettingsUI();
    this.bindCustomizeUI();
    document.getElementById('loading').textContent = '';
    this.clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame());
  }

  applyAppearance() {
    const app = this.prefs.appearance;
    this.player.model.applyAppearance(app);
    const aura = APPEARANCE_PRESETS.bladeAuras.find((a) => a.id === app.bladeAura) || APPEARANCE_PRESETS.bladeAuras[0];
    this.vfx.setBladeColor(aura.id, aura.trail2);
  }

  bindStorybookUI() {
    const modal = document.getElementById('storybook');
    const tabsEl = document.getElementById('story-tabs');
    const pageEl = document.getElementById('story-page');
    const playBtn = document.getElementById('story-deploy');
    let sel = 0;

    const render = () => {
      const lang = this.prefs.language, local = lang==='id';
      const prefix = local ? 'BAB' : 'CHAPTER';
      tabsEl.innerHTML = '';
      STORY_CHAPTERS.forEach((ch, idx) => {
        const unlocked = isChapterUnlocked(this.prefs.progress, idx);
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${local?'BAB':'CH.'} ${ch.num}${unlocked ? '' : ' 🔒'}`;
        b.classList.toggle('active', idx === sel);
        b.onclick = () => { sel = idx; render(); };
        tabsEl.appendChild(b);
      });
      const ch = chapter(STORY_CHAPTERS[sel],lang);
      const unlocked = isChapterUnlocked(this.prefs.progress, sel);
      const cleared = this.prefs.progress.chaptersCleared.includes(ch.id);
      const rank = this.prefs.progress.chapterRanks?.[ch.id];
      const arenaName = place(ARENAS.find((a) => a.id === ch.arena),lang).name;
      const weatherName = sky(WEATHERS.find((w) => w.id === ch.weather),lang);
      if (unlocked) {
        pageEl.innerHTML = `
          <div class="st-meta"><span>${prefix} ${ch.num} · ${arenaName} · ${weatherName}</span><span>${ch.loreDate}${rank ? ` · ${local?'PERINGKAT':'RANK'} ${rank}` : ''}</span></div>
          <h3>${ch.loreTitle}</h3>
          <blockquote>${ch.loreQuote}</blockquote>
          <p>${ch.loreBody}</p>
          <div class="st-reward">${local ? (cleared?'DIPEROLEH · ':'HADIAH · ') : cleared ? 'UNLOCKED REWARD: ' : 'CLEAR REWARD: '}${ch.unlockReward.label}</div>`;
        playBtn.classList.remove('hidden');
      } else {
        pageEl.innerHTML = `
          <div class="st-meta"><span>${prefix} ${ch.num} · ${local?'ARSIP TERSEGEL':'ARCHIVE SEALED'}</span><span>${local?'RAHASIA':'CLASSIFIED'}</span></div>
          <h3>${ch.title}</h3>
          <p>${local ? `Tuntaskan Bab ${STORY_CHAPTERS[sel-1].num} (${chapter(STORY_CHAPTERS[sel-1],lang).title}) untuk membuka kronik dan memainkan bab ini.` : `Complete Chapter ${STORY_CHAPTERS[sel - 1].num} (${STORY_CHAPTERS[sel - 1].title}) to unseal this chapter's War Chronicle and unlock deployment.`}</p>
          <div class="st-reward">${local?'HADIAH TERKUNCI · ':'LOCKED REWARD: '}${ch.unlockReward.label}</div>`;
        playBtn.classList.add('hidden');
      }
    };

    document.getElementById('openstory').onclick = () => {
      this.audio.init();
      render();
      modal.classList.remove('hidden');
    };
    document.getElementById('closestory').onclick = () => modal.classList.add('hidden');
    playBtn.onclick = () => {
      const ch = chapter(STORY_CHAPTERS[sel],lang);
      this.mode = 'campaign';
      this.chapterIdx = sel;
      this.arena = ch.arena;
      this.weather = ch.weather;
      this.maxWave = ch.waves;
      modal.classList.add('hidden');
      this.startSession(!!this.prefs.introCutscene, false);
      this.lock();
    };
  }

  bindMultiplayerUI() {
    const modal = document.getElementById('multiplayer');
    const callsignEl = document.getElementById('mp-callsign');
    const roomEl = document.getElementById('mp-room');
    const urlEl = document.getElementById('mp-url');
    const statusEl = document.getElementById('mp-status');
    const coopBtn = document.getElementById('mp-coop');
    const pvpBtn = document.getElementById('mp-pvp');
    let netMode = 'coop';
    const weapon = document.getElementById('mp-loadout');
    const launch = document.getElementById('mp-launch');
    const connect = document.getElementById('mp-connect');

    const syncMode = () => {
      if (this.net.ws && this.net.netMode !== netMode) this.net.disconnect();
      coopBtn.classList.toggle('toggle-on', netMode === 'coop');
      pvpBtn.classList.toggle('toggle-on', netMode === 'pvp');
    };
    coopBtn.onclick = () => { netMode = 'coop'; syncMode(); };
    pvpBtn.onclick = () => { netMode = 'pvp'; syncMode(); };

    this.net.onStatus = (text, ok, peerCount) => {
      statusEl.textContent = this.prefs.language==='id'
        ? ok ? `Terhubung · ${this.net.roomCode} · ${this.net.netMode.toUpperCase()} · ${peerCount} rekan daring` : ui(this,text)
        : ok ? `${text} · ${peerCount} remote scout${peerCount === 1 ? '' : 's'} online` : text;
      statusEl.classList.toggle('ok', ok);
      const waiting = !!this.net.ws && !ok;
      launch.disabled = waiting;
      launch.textContent = ui(this,ok ? 'ENTER ROOM' : 'LOCAL SKIRMISH');
      connect.textContent = ui(this,ok || waiting ? 'DISCONNECT' : 'CONNECT TO ROOM');
      urlEl.disabled = roomEl.disabled = callsignEl.disabled = ok || waiting;
    };

    document.getElementById('openmp').onclick = () => {
      this.audio.init();
      syncMode();
      modal.classList.remove('hidden');
    };
    document.getElementById('closemp').onclick = () => {
      this.net.disconnect();
      modal.classList.add('hidden');
    };
    document.getElementById('mp-connect').onclick = () => {
      if (this.net.ws) return this.net.disconnect();
      this.net.connect(urlEl.value.trim(), roomEl.value.trim(), callsignEl.value.trim(), netMode);
    };
    document.getElementById('mp-launch').onclick = () => {
      modal.classList.add('hidden');
      this.mode = this.net.connected ? 'network' : 'endless';
      this.arena = 'town';
      this.playerClass = weapon.value;
      this.startSession(false, false);
      this.lock();
    };
  }

  bindCustomizeUI() {
    const panel = document.getElementById('customize');
    const titleEl = document.getElementById('title');
    const rotSlider = document.getElementById('cust-rot');
    const unlockHintEl = document.getElementById('cust-unlock-hint');
    const fullBtn = document.getElementById('cust-full');
    const faceBtn = document.getElementById('cust-face');
    const A = this.prefs.appearance;

    const ctabs = [...document.querySelectorAll('#cust-tabs button')];
    const cpanes = [...panel.querySelectorAll('.cust-pane')];
    const switchCTab = (tab) => {
      ctabs.forEach((b) => b.classList.toggle('active', b.dataset.ctab === tab));
      cpanes.forEach((p) => p.classList.toggle('active', p.dataset.cpane === tab));
      if (tab === 'face' || tab === 'hair') {
        this.cam.wardrobeZoom = 1.08;
        fullBtn.classList.remove('toggle-on');
        faceBtn.classList.add('toggle-on');
      } else {
        this.cam.wardrobeZoom = 2.95;
        fullBtn.classList.add('toggle-on');
        faceBtn.classList.remove('toggle-on');
      }
    };
    ctabs.forEach((b) => { b.onclick = () => switchCTab(b.dataset.ctab); });
    fullBtn.onclick = () => { this.cam.wardrobeZoom = 2.95; fullBtn.classList.add('toggle-on'); faceBtn.classList.remove('toggle-on'); };
    faceBtn.onclick = () => { this.cam.wardrobeZoom = 1.08; faceBtn.classList.add('toggle-on'); fullBtn.classList.remove('toggle-on'); };

    let dragging = false, lastX = 0;
    this.locale = new Interface(this);
    const canvas = document.getElementById('c');
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.cam.customizing) return;
      dragging = true; lastX = e.clientX;
    });
    addEventListener('pointermove', (e) => {
      if (!dragging || !this.cam.customizing) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      this.cam.wardrobeAngle += dx * 0.01;
      rotSlider.value = clamp(this.cam.wardrobeAngle, -3.14, 3.14);
    });
    addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('wheel', (e) => {
      if (!this.cam.customizing) return;
      this.cam.wardrobeZoom = clamp(this.cam.wardrobeZoom + e.deltaY * 0.0018, 1.08, 3.25);
    }, { passive: true });

    const buildChips = (containerId, list, prop) => {
      const el = document.getElementById(containerId);
      el.innerHTML = '';
      for (const item of list) {
        const unlocked = !item.unlockKey || isCosmeticUnlocked(this.prefs.progress, item.unlockKey);
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = ui(this,item.label)+(unlocked?'':' 🔒');
        b.classList.toggle('selected', A[prop] === item.id);
        b.classList.toggle('locked', !unlocked);
        b.onclick = () => {
          if (!unlocked) {
            unlockHintEl.textContent = this.prefs.language==='id' ? ui(this,unlockHint(item.unlockKey)) : `Unlock: ${unlockHint(item.unlockKey)}`;
            this.audio.click();
            return;
          }
          unlockHintEl.textContent = '';
          A[prop] = item.id;
          this.applyAppearance();
          savePrefs(this.prefs);
          [...el.children].forEach((c, i) => c.classList.toggle('selected', list[i].id === A[prop]));
        };
        el.appendChild(b);
      }
    };

    const buildSwatches = (containerId, list, prop) => {
      const el = document.getElementById(containerId);
      el.innerHTML = '';
      for (const item of list) {
        const unlocked = !item.unlockKey || isCosmeticUnlocked(this.prefs.progress, item.unlockKey);
        const b = document.createElement('button');
        b.type = 'button';
        const name=ui(this,item.label);
        b.title = unlocked ? name : this.prefs.language==='id' ? name+' · '+ui(this,unlockHint(item.unlockKey)) : `${name} — Unlock: ${unlockHint(item.unlockKey)}`;
        b.setAttribute('aria-label',b.title);
        b.style.background = item.id;
        b.classList.toggle('selected', A[prop] === item.id);
        b.classList.toggle('locked', !unlocked);
        b.onclick = () => {
          if (!unlocked) {
            unlockHintEl.textContent = this.prefs.language==='id' ? b.title : `Unlock ${item.label}: ${unlockHint(item.unlockKey)}`;
            this.audio.click();
            return;
          }
          unlockHintEl.textContent = '';
          A[prop] = item.id;
          this.applyAppearance();
          savePrefs(this.prefs);
          [...el.children].forEach((c, i) => c.classList.toggle('selected', list[i].id === A[prop]));
        };
        el.appendChild(b);
      }
    };

    const refresh = () => {
      unlockHintEl.textContent = '';
      buildSwatches('cust-skin', APPEARANCE_PRESETS.skinTones, 'skinTone');
      buildSwatches('cust-eye', APPEARANCE_PRESETS.eyeColors, 'eyeColor');
      buildChips('cust-expr', APPEARANCE_PRESETS.expressions, 'expression');
      buildChips('cust-acc', APPEARANCE_PRESETS.accessories, 'accessory');
      buildChips('cust-hairstyle', APPEARANCE_PRESETS.hairStyles, 'hairStyle');
      buildSwatches('cust-haircolor', APPEARANCE_PRESETS.hairColors, 'hairColor');
      buildSwatches('cust-jacket', APPEARANCE_PRESETS.jacketColors, 'jacketColor');
      buildChips('cust-cape', APPEARANCE_PRESETS.capeStyles, 'capeStyle');
      buildSwatches('cust-scarf', APPEARANCE_PRESETS.scarfColors, 'scarfColor');
      buildChips('cust-pants', APPEARANCE_PRESETS.pantsThemes, 'pantsTheme');
      buildChips('cust-rig', APPEARANCE_PRESETS.rigFinishes, 'rigFinish');
      buildSwatches('cust-aura', APPEARANCE_PRESETS.bladeAuras, 'bladeAura');
      buildChips('cust-crest', APPEARANCE_PRESETS.crests, 'crest');
    };

    document.getElementById('opencust').onclick = () => {
      this.audio.init();
      refresh();
      titleEl.classList.add('hidden');
      panel.classList.remove('hidden');
      this.wardrobe ??= new Wardrobe(this);
      this.cam.wardrobeZoom = 2.95;
      this.cam.wardrobeAngle = +rotSlider.value;
      this.wardrobe.enter();
      fullBtn.classList.add('toggle-on');
      faceBtn.classList.remove('toggle-on');
    };
    rotSlider.oninput = () => { this.cam.wardrobeAngle = +rotSlider.value; };
    document.getElementById('closecust').onclick = () => {
      savePrefs(this.prefs);
      panel.classList.add('hidden');
      titleEl.classList.remove('hidden');
      this.wardrobe?.leave();
    };
  }

  bindSettingsUI() {
    const modal = document.getElementById('settings');
    const sensR = document.getElementById('sens-range');
    const fovR = document.getElementById('fov-range');
    const volR = document.getElementById('vol-range');
    const musVolR = document.getElementById('musvol-range');
    const ambience = document.getElementById('ambience');
    ambience.oninput = () => {
      this.prefs.ambience = Number(ambience.value) / 100;
      document.getElementById('ambience-val').textContent = ambience.value + '%';
      savePrefs(this.prefs);
    };
    this.locale.bind((language) => {
      if (language === this.prefs.language) return;
      this.prefs.language = language;
      this.locale.apply();
      if(this.started)this.story.refreshText();
      showCheckpoint(this, this.checkpoint);
      this.updateBestBanner();
      this.hud.syncBindHints();
      this.drill.probe();
      this.replay.ui.available(this.replay.ready, this);
      this.renderDeployOptions();
      syncModal();
      savePrefs(this.prefs);
    });
    const languages = [...document.querySelectorAll('#subtitle-options button')];
    for (const b of languages) b.onclick = () => {
      this.prefs.subtitles = b.dataset.language;
      this.audio.dialogue.sync();
      savePrefs(this.prefs);
      syncModal();
    };
    const voiceR = document.getElementById('voice-range');
    const sfxVolR = document.getElementById('sfxvol-range');
    const invBtn = document.getElementById('invy-btn');
    const musBtn = document.getElementById('music-btn');
    const shakeBtn = document.getElementById('shake-btn');
    const viewBtn = document.getElementById('view-btn');
    const autoCycleBtn = document.getElementById('autocycle-btn');
    const fpsBtn = document.getElementById('fps-btn');
    const bindList = document.getElementById('bind-list');

    const tabs = [...document.querySelectorAll('#settings-tabs button')];
    const panes = [...modal.querySelectorAll('.tab-pane')];
    const switchTab = (tab) => {
      this.input.rebinding = null;
      tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
      panes.forEach((p) => p.classList.toggle('active', p.dataset.pane === tab));
    };
    tabs.forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });

    const renderBinds = () => {
      bindList.innerHTML = '';
      for (const [action, label] of BIND_LABELS) {
        const row = document.createElement('div');
        row.className = 'bind-row';
        const span = document.createElement('span');
        span.textContent = ui(this,label);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bind-key';
        btn.textContent = formatKey(this.prefs.binds[action]);
        btn.onclick = () => {
          [...bindList.querySelectorAll('.bind-key')].forEach((x) => x.classList.remove('listening'));
          btn.classList.add('listening');
          btn.textContent = ui(this,'PRESS KEY…');
          this.input.rebinding = (code) => {
            this.input.rebinding = null;
            if (code !== 'Escape') {
              const prev = this.prefs.binds[action];
              for (const k of Object.keys(this.prefs.binds)) {
                if (this.prefs.binds[k] === code) this.prefs.binds[k] = prev;
              }
              this.prefs.binds[action] = code;
              savePrefs(this.prefs);
              this.hud.syncBindHints();
            }
            renderBinds();
          };
        };
        row.append(span, btn);
        bindList.appendChild(row);
      }
    };

    const syncGraphics = bindGraphics(this, savePrefs);
    const syncModal = () => {
      syncGraphics();
      document.querySelectorAll('#qual-btns button').forEach((b) => b.classList.toggle('selected', +b.dataset.q === this.prefs.quality));
      sensR.value = this.prefs.sensMult;
      document.getElementById('sens-val').textContent = Number(this.prefs.sensMult).toFixed(2) + '×';
      fovR.value = this.prefs.fov;
      document.getElementById('fov-val').textContent = this.prefs.fov + '°';
      ambience.value = Math.round(this.prefs.ambience * 100);
      document.getElementById('ambience-val').textContent = ambience.value + '%';
      volR.value = Math.round(this.prefs.volume * 100);
      document.getElementById('vol-val').textContent = Math.round(this.prefs.volume * 100) + '%';
      musVolR.value = Math.round(this.prefs.musicVol * 100);
      document.getElementById('musvol-val').textContent = Math.round(this.prefs.musicVol * 100) + '%';
      for (const b of languages) {
        const selected = b.dataset.language === this.prefs.subtitles;
        b.classList.toggle('selected', selected);
        b.setAttribute('aria-pressed', String(selected));
      }
      voiceR.value = Math.round(this.prefs.voiceVol * 100);
      document.getElementById('voice-val').textContent = voiceR.value + '%';
      sfxVolR.value = Math.round(this.prefs.sfxVol * 100);
      document.getElementById('sfxvol-val').textContent = Math.round(this.prefs.sfxVol * 100) + '%';
      invBtn.textContent = toggle(this, 'INVERT Y-AXIS', this.prefs.invertY);
      invBtn.classList.toggle('toggle-on', !!this.prefs.invertY);
      musBtn.textContent = toggle(this, 'COMBAT SOUNDTRACK', this.prefs.music);
      musBtn.classList.toggle('toggle-on', !!this.prefs.music);
      shakeBtn.textContent = toggle(this, 'CAMERA SHAKE', this.prefs.shake);
      shakeBtn.classList.toggle('toggle-on', !!this.prefs.shake);
      viewBtn.textContent = this.prefs.language==='id' ? (this.prefs.fpDefault ? 'KAMERA · ORANG PERTAMA' : 'KAMERA · ORANG KETIGA') : `CAMERA: ${this.prefs.fpDefault ? 'FIRST-PERSON' : 'THIRD-PERSON'}`;
      viewBtn.classList.toggle('toggle-on', !!this.prefs.fpDefault);
      autoCycleBtn.textContent = toggle(this, 'AUTO-CYCLE CABLES', this.prefs.autoCycle);
      autoCycleBtn.classList.toggle('toggle-on', !!this.prefs.autoCycle);
      fpsBtn.textContent = toggle(this, 'FPS COUNTER', this.prefs.showFps);
      fpsBtn.classList.toggle('toggle-on', !!this.prefs.showFps);
      renderBinds();
    };

    const open = (e) => {
      if (e) e.stopPropagation();
      this.audio.init();
      syncModal();
      modal.classList.remove('hidden');
      this.unlock();
      this.syncPause();
    };
    document.getElementById('opensettings').onclick = open;
    document.getElementById('psettings').onclick = open;

    for (const b of document.querySelectorAll('#qual-btns button')) {
      b.onclick = () => {
        this.prefs.quality = +b.dataset.q;
        this.applyPrefs(true);
        syncModal();
      };
    }
    sensR.oninput = () => { this.prefs.sensMult = +sensR.value; this.applyPrefs(false); syncModal(); };
    fovR.oninput = () => { this.prefs.fov = +fovR.value; this.applyPrefs(false); syncModal(); };
    volR.oninput = () => { this.prefs.volume = +volR.value / 100; this.applyPrefs(false); syncModal(); };
    musVolR.oninput = () => { this.prefs.musicVol = +musVolR.value / 100; this.applyPrefs(false); syncModal(); };
    voiceR.oninput = () => { this.prefs.voiceVol = +voiceR.value / 100; this.applyPrefs(false); syncModal(); };
    sfxVolR.oninput = () => { this.prefs.sfxVol = +sfxVolR.value / 100; this.applyPrefs(false); syncModal(); };
    invBtn.onclick = () => { this.prefs.invertY = !this.prefs.invertY; this.applyPrefs(false); syncModal(); };
    musBtn.onclick = () => { this.prefs.music = !this.prefs.music; this.applyPrefs(false); syncModal(); };
    shakeBtn.onclick = () => { this.prefs.shake = !this.prefs.shake; this.applyPrefs(false); syncModal(); };
    viewBtn.onclick = () => { this.prefs.fpDefault = !this.prefs.fpDefault; this.cam.fp = this.prefs.fpDefault; this.applyPrefs(false); syncModal(); };
    autoCycleBtn.onclick = () => { this.prefs.autoCycle = !this.prefs.autoCycle; this.applyPrefs(false); syncModal(); };
    fpsBtn.onclick = () => { this.prefs.showFps = !this.prefs.showFps; this.applyPrefs(false); syncModal(); };
    document.getElementById('reset-binds').onclick = () => {
      this.input.rebinding = null;
      this.prefs.binds = { ...DEFAULT_BINDS };
      savePrefs(this.prefs);
      this.hud.syncBindHints();
      renderBinds();
    };
    document.getElementById('closesettings').onclick = () => {
      this.input.rebinding = null;
      savePrefs(this.prefs);
      modal.classList.add('hidden');
      if (this.started && !this.player.dead && !(this.won && !this.endless)) this.lock();
      this.syncPause();
    };
  }

  applyPrefs(showToast = false) {
    this.cam.sens = 0.0022 * this.prefs.sensMult;
    this.cam.baseFov = this.prefs.fov;
    this.cam.invertY = !!this.prefs.invertY;
    if (!this.started) this.cam.fp = this.prefs.fpDefault !== false;
    this.audio.musicOn = !!this.prefs.music;
    this.audio.setVolume(this.prefs.volume);
    this.audio.setMusicVolume(this.prefs.musicVol ?? 0.65);
    this.audio.setVoiceVolume(this.prefs.voiceVol);
    this.audio.setSfxVolume(this.prefs.sfxVol ?? 0.9);
    const fpsEl = document.getElementById('fps');
    if (fpsEl && !this.prefs.showFps) this.hud.stats.reset();
    if (fpsEl) fpsEl.classList.toggle('hidden', !this.prefs.showFps);
    this.hud?.syncBindHints();
    if (this.prefs.quality !== this.quality) this.setQuality(this.prefs.quality, showToast);
    savePrefs(this.prefs);
  }

  updateBestBanner() {
    const el = document.getElementById('bestbanner');
    if (!el) return;
    if (this.prefs.bestKills > 0) {
      el.textContent = this.prefs.language==='id' ? `REKOR · PERINGKAT ${this.prefs.bestRank || 'B'} · ${this.prefs.bestKills} RAKSASA · FASE ${this.prefs.bestWave}` : `BEST RECORD · RANK ${this.prefs.bestRank || 'B'} · ${this.prefs.bestKills} TITANS · PHASE ${this.prefs.bestWave}`;
    } else {
      el.textContent = this.prefs.language==='id' ? 'DISTRIK HALVARD  ·  KORPS PENGINTAI' : 'HALVARD DISTRICT  ·  SURVEY CORPS';
    }
  }

  resetObjective() {
    const chapter=STORY_CHAPTERS[this.chapterIdx];
    const mission=chapter?.dispatch==='bell'?'bell':chapter?.dispatch==='express'?'express':chapter?.dispatch?'dispatch':chapter?.signals ? 'signals' : chapter?.rescue ? 'rescue' : chapter?.batteries ? 'batteries' : chapter?.convoy ? 'campaign' : 'endless';
    this.engineers.reset(this.mode==='campaign' ? mission : this.mode, this.mode==='campaign' && !!chapter?.winches);
  }

  startSession(withCutscene = false, withTutorial = false) {
    this.staticFrame = false;
    this.hud.stats.reset();
    this.frameBudget.reset();
    this.gpuTimer.reset();
    this.wardrobe?.leave();
    document.getElementById('customize').classList.add('hidden');
    document.getElementById('deploy').classList.add('hidden');
    document.getElementById('storybook').classList.add('hidden');
    document.getElementById('multiplayer').classList.add('hidden');
    this.endless = this.mode === 'endless';
    this.won = false;
    this.stats = { maxSpeed: 0, bestCombo: 0, time: 0 };
    this.world.applyAtmosphere(this.weather || 'dusk');
    this.started = false;
    this.hud.show(false);
    this.story.reset('deploy');
    this.waveT = 2.4;
    this.clearTransientState();
    this.resetObjective();
    this.squad.reset(false);
    this.story.begin(this.mode, withCutscene, withTutorial);
    if (this.net.active) this.net.start();
  }

  clearBoulders() {
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      this.boulders[i].m.visible = false;
      if (this.boulders[i].mark) { this.boulders[i].mark.visible = false; this.boulders[i].mark = null; }
      this.boulders[i].source = null;
      this.boulderPool.push(this.boulders[i]);
    }
    this.boulders.length = 0;
  }

  reserveBoulders(count) {
    if (!this.boulderMarks) {
      this.boulderMarkGeo = new THREE.RingGeometry(0.72, 1, 36);
      this.boulderMarkGeo.rotateX(-Math.PI / 2);
      this.boulderMarks = [];
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(this.boulderMarkGeo, new THREE.MeshBasicMaterial({ color: 0xff4526, transparent: true, opacity: 0, depthWrite: false }));
        m.visible = false;
        m.renderOrder = 3;
        this.scene.add(m);
        this.boulderMarks.push(m);
      }
    }
    if (this.boulderPool.length >= count) return;
    if (!this.boulderGeo) this.boulderGeo = new THREE.DodecahedronGeometry(1, 1);
    if (!this.boulderMat) this.boulderMat = new THREE.MeshStandardMaterial({ color: '#6e655a', roughness: 0.94 });
    while (this.boulderPool.length < count) {
      const m = new THREE.Mesh(this.boulderGeo, this.boulderMat);
      m.castShadow = true;
      this.scene.add(m);
      m.visible = false;
      this.boulderPool.push({ m, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rv: new THREE.Vector3(), r: 1, age: 0 });
    }
  }
  spawnBoulder(from, targetPos, radius = 1.4, source = null, quiet = false) {
    if (source?.flight) this.audio.wireBend(from,36);
    else if (quiet) this.audio.whoosh(from, .65);
    else if (source && this.mode === 'campaign' && !this.stats.rockWarning && this.player.combatStyle !== 'pistols') {
      this.audio.dialogue.say('sendBack');
      this.stats.rockWarning = this.audio.dialogue.key === 'sendBack';
    } else this.audio.dialogue.say('incoming');
    this.reserveBoulders(1);
    const b = this.boulderPool.pop();
    b.r = radius;
    b.age = 0;
    b.struck = false;
    b.returned = false;
    b.source = source;
    if(source?.bell)source.bell.battery.rounds.arm(b);
    else if (b.shell) {
      b.shell.light.visible = false;
      b.m.geometry = this.boulderGeo;
      b.m.material = this.boulderMat;
    }
    b.minDist = Infinity;
    b.pos.copy(from);
    b.m.position.copy(from);
    b.m.rotation.set(0, 0, 0);
    b.m.scale.setScalar(radius);
    b.m.visible = true;
    const dx = targetPos.x - from.x, dy = targetPos.y - from.y, dz = targetPos.z - from.z;
    const distH = Math.max(10, Math.hypot(dx, dz));
    const flightT = clamp(distH / 46, 0.7, 2.6);
    b.vel.set(dx / flightT, (dy + 0.5 * 18 * flightT * flightT) / flightT, dz / flightT);
    b.rv.set(rand(-5, 5), rand(-5, 5), rand(-5, 5));
    this.boulders.push(b);
    const vy = b.vel.y, py = b.pos.y;
    const tLand = (vy + Math.sqrt(Math.max(0, vy * vy + 36 * py))) / 18;
    b.mark = source?.flight ? null : this.boulderMarks.find((m) => !m.visible) || null;
    if (b.mark) {
      b.mark.position.set(b.pos.x + b.vel.x * tLand, 0.12, b.pos.z + b.vel.z * tLand);
      b.mark.scale.setScalar(b.r * 4.5);
      b.mark.visible = true;
    }
  }

  updateBoulders(dt) {
    const p = this.player;
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      b.age += dt;
      b.vel.y -= 18 * dt;
      const stepLen = b.vel.length() * dt;
      let hit = false;
      if (stepLen > 0) {
        _v.copy(b.vel).normalize();
        const rHit = this.world.col.raycast(b.pos, _v, stepLen + b.r * 0.6, { dynamics: b.returned, inflate: b.returned ? 1.22 : 0 }, _boulderHit);
        if (rHit) {
          b.pos.copy(rHit.point);
          hit = true;
          const target = rHit.collider?.owner;
          const post=this.engineers.dispatch;
          if (post && !b.returned && b.source?.flight && rHit.collider?.platform===post.ship?.root) {
            post.damage(b.source.isBoss?26:18,b.pos);
          }
          if (b.returned && target?.alive) {
            const part = rHit.collider.part;
            const critical = part === 'nape' || b.pos.distanceTo(target.nape.c)<target.nape.r+2*b.r;
            const dmg = critical ? 780 : 365;
            const result = target.hit(critical ? 'nape' : part,dmg,b.pos,b.vel,rHit.collider.side||0,{heavy:true,reflected:true});
            if (target.alive) target.stagger(critical?3.2:2.2);
            this.onStrike(target,result.result,result.armorDmg || result.dealt || dmg,b.pos,'counter');
          }
        } else {
          b.pos.addScaledVector(_v, stepLen);
        }
      }
      if (b.pos.y <= b.r * 0.6) { b.pos.y = b.r * 0.6; hit = true; }
      const pDist = p.pos.distanceTo(b.pos);
      if (!hit && !this.cannon.mounted && canCounter(p,b,this.cam.forward)) {
        reflect(b,this.cam.forward,b.source?.alive ? b.source.nape.c : undefined,b.source?.runner?.velocity??b.source?.flight?.velocity);
        b.age = 0;
        b.rv.multiplyScalar(-1.6);
        b.source?.bell?.battery.rounds.color(b,true);
        if (b.mark) { b.mark.visible = false; b.mark = null; }
        p.gas = Math.min(100,p.gas+16);
        p.useBlade(8);
        this.vfx.impactRing(b.pos,this.cam.forward,4.2,VFX_COLORS.ARMOR_C,.2);
        this.vfx.sparks(b.pos,31,VFX_COLORS.SPARK);
        this.vfx.flash(b.pos,2.5,VFX_COLORS.SPARK);
        this.audio.steelClash(b.pos);
        this.triggerImpact(.082,.035,.19,.42,.55);
        this.cam.hitJolt(.44,.1);
        this.hud.hitmarker('armor');
        this.hud.toast('PERFECT PARRY',.85);
      } else if (!hit && !b.returned && !p.dead && p.invuln <= 0 && pDist < b.r + 1.4) {
        _v2.subVectors(p.pos, b.pos).setY(0.5).normalize();
        p.knockback(_v2, 16, 14);
        p.invuln = Math.max(p.invuln, 0.6);
        b.struck = true;
        hit = true;
      }
      b.minDist = Math.min(b.minDist ?? Infinity, pDist);
      b.m.position.copy(b.pos);
      b.m.rotation.x += b.rv.x * dt;
      b.m.rotation.y += b.rv.y * dt;
      if (b.mark) b.mark.material.opacity = 0.4 + Math.sin(b.age * 9) * 0.18 + Math.min(0.3, b.age * 0.06);
      if (b.source?.bell) {
        if(Math.random()<dt*33)this.vfx.rocketExhaust(b.pos,_v2.copy(b.vel).normalize());
      }else if (Math.random() < dt * 14) this.vfx.dust(b.pos, b.r * 1.1, 2);

      if (hit || b.age > 6) {
        this.vfx.dust(b.pos, b.r * 3.8, 14);
        this.vfx.debris(b.pos, 7, 10);
        this.vfx.impactRing(b.pos, _v.set(0, 1, 0), b.r * 4.2, VFX_COLORS.ARMOR_C, 0.25);
        this.audio.fall(b.pos, 8);
        this.world.destroyNear(b.pos, b.r * 3.5, 145, b.vel);
        this.cam.shake(clamp(0.75 - b.pos.distanceTo(p.pos) / 90, 0.08, 0.5));
        if (!b.returned && !b.struck && b.minDist < 9) {
          this.hud.pop(p.pos, 'CLOSE CALL!', 'small');
          p.gas = Math.min(100, p.gas + 5);
        }
        b.m.visible = false;
        if (b.mark) { b.mark.visible = false; b.mark = null; }
        b.source = null;
        this.boulderPool.push(b);
        this.boulders.splice(i, 1);
      }
    }
  }

  clearTransientState(damage = null) {
    showCheckpoint(this, null);
    this.countedKills = 0;
    this.engineers.dispatch?.stop();
    this.replay?.reset();
    if (this.deathTimer) { clearTimeout(this.deathTimer); this.deathTimer = null; }
    this.hitstopT = 0;
    this.hitstopScale = 1;
    this.rampT = 0;
    this.timeScale = 1;
    this.impactPulse = 0;
    this.bloodMist = 0;
    this.flash = 0;
    this.intensity = 0;
    this.pendingUpgrades = null;
    this.hud.showUpgrades(null);
    this.input.clear();
    this.world.col.dynamics.length = 0;
    this.audio.dialogue.cancel();
    this.kills = 0;
    this.squadKills = 0;
    this.wave = 0;
    this.spawnQueue = [];
    this.spawnBurst = 0;
    this.spawnGroupT = 0;
    this.wavePlan = null;
    this._waveDone = false;
    const u = this.post.u;
    u.uImpact.value = 0; u.uFlash.value = 0; u.uHurt.value = 0; u.uSpeed.value = 0; u.uBlood.value = 0;
    for (const t of this.titans) t.dispose();
    this.titans = [];
    this.clearBoulders();
    this.shifters.clear();
    this.cannon.reset();
    this.vfx.clear();
    this.atlas?.reset();
    this._thunderTimer=0;
    this.world.resetDestruction(damage);
    this.world.prepareArena(this.arena,this.mode==='training'?RACE_SEED:this.yardSeed);
    this.player.reset();
    if (this.mode === 'campaign' && STORY_CHAPTERS[this.chapterIdx]?.convoy && !['title','tut'].includes(this.story.phase)) {
      this.player.pos.copy(this.world.escortSpawn);
    }
    this.applyAppearance();
    this.cam.yaw = Math.atan2(-this.player.pos.x, -this.player.pos.z);
    this.cam.pitch = -0.05;
    this.cam.computeAxes();
    this.cam.target.copy(this.player.pos);
    this.cam.killCam = 0;
    this.cam.shoulder = .55;
    this.cam.roll = this.cam.fpRoll = this.cam.fpKick = this.cam.swayYaw = this.cam.swayPitch = 0;
    this.cam.execT = 0;
    this.cam.impactFov = 0;
    this.cam.trauma = 0;
    this.cam.hitJoltT = 0;
    this.hud.reset();
  }

  beginPlay(quiet) {
    this.started = true;
    document.getElementById('title').classList.add('hidden');
    document.getElementById('deploy').classList.add('hidden');
    document.getElementById('dead').classList.add('hidden');
    document.getElementById('win').classList.add('hidden');
    this.hud.show(true);
    if (!quiet) {
      const msg = this.mode === 'endless'
        ? 'DEFENSE LIVE<br><span style="font-size:17px">Survey Corps squadron airborne!</span>'
        : `OPERATION LIVE<br><span style="font-size:17px">${chapter(STORY_CHAPTERS[this.chapterIdx],this.prefs.language).subtitle}</span>`;
      this.hud.toast(msg, 2.2);
    }
    this.syncPause();
  }

  restart(mark = null) {
    if (mark && (mark !== this.checkpoint || !available(this))) return;
    const elapsed = this.stats.time, restarts = this.stats.restarts || 0;
    if (mark && !this.player.dead) this.recordScore();

    this.staticFrame = false;
    this.hud.stats.reset();
    this.frameBudget.reset();
    this.gpuTimer.reset();
    this.world.applyAtmosphere(this.weather||'dusk');
    this.won = false;
    this.endless = this.mode === 'endless';
    this.started = true;
    this.stats = { maxSpeed: 0, bestCombo: 0, time: 0 };
    document.getElementById('title').classList.add('hidden');
    document.getElementById('deploy').classList.add('hidden');
    document.getElementById('win').classList.add('hidden');
    document.getElementById('dead').classList.add('hidden');
    this.story.reset('play');
    this.clearTransientState(mark?.damage);
    this.resetObjective();
    if (mark) regroup(this, mark, elapsed, restarts);
    this.story.toPlay(true, mark);
    if (mark && !this.engineers.dispatch) {
      this.spawnWave(mark.plan);
      this.waveT = 4.8;
    }
    this.hud.show(true);
    if (this.net.active) {
      this.net.start();
      this.syncPause();
      return;
    }
    if (mark || this.engineers.trial?.bladesOnly || this.engineers.dispatch) {
      this.syncPause();
      return;
    }
    this.hud.toast(
      this.mode === 'training'
        ? 'PROVING GROUNDS<br><span style="font-size:17px">Cross the gold gate to start the clock</span>'
        : 'ENGAGE<br><span style="font-size:17px">Squadron airborne</span>',
      1.8,
    );
    this.syncPause();
  }

  returnToMenu() {
    if (this.net.ws) this.net.disconnect();
    if (this.mode === 'network') this.mode = 'endless';
    this.started = false;
    this.won = false;
    this.stats = { maxSpeed: 0, bestCombo: 0, time: 0 };
    this.waveT = 3;
    this.story.reset('title');
    this.clearTransientState();
    this.engineers.reset('endless');
    this.squad.reset(false);
    document.getElementById('dead').classList.add('hidden');
    document.getElementById('win').classList.add('hidden');
    document.getElementById('paused').classList.add('hidden');
    document.getElementById('settings').classList.add('hidden');
    document.getElementById('customize').classList.add('hidden');
    document.getElementById('deploy').classList.add('hidden');
    document.getElementById('guide').classList.add('hidden');
    document.getElementById('storybook').classList.add('hidden');
    document.getElementById('multiplayer').classList.add('hidden');
    this.arena = 'town';
    this.weather = 'dusk';
    this.world.applyAtmosphere('dusk');
    this.player.pos.copy(this.world.playerSpawn);
    this.hud.show(false);
    this.updateBestBanner();
    document.getElementById('title').classList.remove('hidden');
    this.unlock();
    this.syncPause();
  }

  spawnTrainingTargets() {
    const types = [['sprinter',8.5],['normal',13],['tank',18],['crawler',7.5],['armored',20]];
    for (const [i, [x,z]] of course(this.arena).targets.entries()) {
      const [type,h]=types[i];
      const ground=findClearSpot(this.world,new THREE.Vector3(x,h*.47,z),4.2,true,this.arena);
      ground.y=0;
      const ti = new Titan(this, ground, { type, height: h, passive: true, instant: true });
      this.titans.push(ti);
    }
  }

  get campaignRules() { return rules(this); }

  pickFarSpawnPoint(boss = false) {
    if (this.mode === 'campaign' && this.wavePlan && this.chapterIdx < 6) {
      const plan = this.wavePlan;
      const site = deployment(this, plan.leader, boss);
      if (site) {
        plan.leader ??= site.clone();
        return site;
      }
    }
    const convoy = this.engineers.activeConvoy ? this.engineers.convoyPos : null;
    const pPos = this.player.pos;
    const open = point=>reinforcementSite(this.world,this.arena,point,this.titans);
    if(this.arena==='aqueduct' || this.arena==='airyard' || this.arena==='spire') {
      const zone=sector(this.arena);
      for(let i=0;i<25;i++){
        const a=rand(0,2*Math.PI), r=rand(94,166);
        const p=open(new THREE.Vector3(zone.x+r*Math.sin(a),0,zone.z+r*Math.cos(a)));
        if (p.distanceToSquared(pPos)>72*72) return p;
      }
      return open(new THREE.Vector3(zone.x+12,0,zone.z+120));
    }
    if (this.arena === 'forest') {
      for (let attempt = 0; attempt < 20; attempt++) {
        const a = Math.PI + rand(-1.0, 1.0);
        const r = rand(235, 345);
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (Math.hypot(x - pPos.x, z - pPos.z) < 72) continue;
        return open(new THREE.Vector3(x, 0, z));
      }
      return open(new THREE.Vector3(rand(-90, 90), 0, -240));
    }
    for (let attempt = 0; attempt < 24; attempt++) {
      const fromBreach = this.arena === 'ramparts' ? Math.random() < 0.78 : Math.random() < 0.48;
      const a = fromBreach ? rand(-0.55, 0.55) : rand(-2.4, 2.4);
      const r = fromBreach ? rand(315, 362) : rand(248, 345);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (convoy && Math.hypot(x - convoy.x, z - convoy.z) < 135) continue;
      if (Math.hypot(x - pPos.x, z - pPos.z) < 88) continue;
      return open(new THREE.Vector3(x, 0, z));
    }
    return open(new THREE.Vector3(rand(-140, 140), 0, -260));
  }

  spawnWave(replayPlan = null) {
    if(this.engineers.dispatch){
      showCheckpoint(this,checkpoint(this));
      this.engineers.dispatch.launch(this.wave+1);
      return;
    }
    if (this.mode === 'training') {
      this.spawnTrainingTargets();
      return;
    }
    const plan = replayPlan ? { ...replayPlan, types: replayPlan.types.slice() }
      : buildWavePlan(this.mode, this.chapterIdx, this.wave + 1, this.maxWave, Math.random, this.campaignRules);
    if (this.mode === 'campaign' && !replayPlan) showCheckpoint(this, checkpoint(this,plan));
    this.wavePlan = plan;
    this.wave++;
    if(this.engineers.rescue){
      const run=this.engineers.rescue;
      run.wave=this.wave;
      document.getElementById('obj').textContent=objective(this,run);
      if(run.pending)this.hud.radio('DAX · Cross the courier’s ring above the roof, then return to the gold ring at HQ.');
    }
    const relay = this.engineers.signals;
    if (relay) {
      relay.wave = this.wave;
      document.getElementById('obj').textContent = objective(this,relay);
      this.hud.radio(this.prefs.language==='id'?'VEYA · Terbang di atas menara '+ui(this,relay.name)+'. Kilatan cahayanya melumpuhkan musuh dalam radius 92 m dan mengisi perlengkapanmu.':'VEYA · Fly over the '+relay.name+' tower. The flash stuns enemies within 92 m and refills your gear.');
    }
    this.spawnQueue = plan.boss ? [plan.boss, ...plan.types] : plan.types.slice();
    this.spawnBurst = 0;
    this.spawnGroupT = 0;
    const label = this.story.waveLabel();
    const local = this.prefs.language==='id';
    document.getElementById('wave').textContent = label;
    const bossTxt = plan.boss ? ` · ${ui(this,TITAN_NAMES[plan.boss]).toUpperCase()} ${local?'TERDETEKSI!':'DETECTED!'}` : '';
    this.hud.toast(`${label}<br><span style="font-size:17px">${this.spawnQueue.length} ${local?'raksasa mendekat':'Titans inbound'}${bossTxt}</span>`, 2.2);
    this.audio.horn();
    this.cam.shake(0.4);
  }

  updateSpawns(dt, alive) {
    if (!this.spawnQueue.length) return;
    if (this.spawnBurst > 0) {
      const type = this.spawnQueue.shift();
      this.spawnBurst--;
      const ti = new Titan(this, this.pickFarSpawnPoint(this.wavePlan?.boss === type), { type });
      this.titans.push(ti);
      if (ti.isBoss) this.hud.radio(this.prefs.language==='id' ? ui(this,TITAN_NAMES[ti.type]).toUpperCase()+' TERDETEKSI! Tebas tengkuknya berkali-kali. Gunakan Tombak Petir dan tembakan serentak untuk menembus pertahanannya!' : `PRIORITY ALERT: ${ti.label.toUpperCase()} detected! Its nape takes several strikes — hit hard and fast, or break its guard with Thunder Spears & Focus Fire!`, 5.5);
      return;
    }
    this.spawnGroupT -= dt;
    const room = this.wavePlan.aliveCap - alive;
    if (this.spawnGroupT > 0 || room <= 0) return;
    const plan = this.wavePlan;
    if (plan.leader) plan.file++;
    plan.leader = null;
    const first = this.mode === 'campaign' && !plan.file;
    const count = first && plan.boss ? 1 : first && this.chapterIdx === 0 ? 2 : Math.random() < .4 ? 3 : 2;
    this.spawnBurst = Math.min(room, this.spawnQueue.length, count);
    this.spawnGroupT = plan.groupGap;
  }

  onWaveCleared() {
    if(this.engineers.dispatch){
      this.audio.comboSting(3);
      this.waveT=.93;
      return;
    }
    const label = this.prefs.language==='id'? ui(this,this.mode==='endless'?'WAVE':'PHASE')+' '+this.wave+' SELESAI' : this.mode === 'endless' ? `WAVE ${this.wave} CLEARED` : `PHASE ${this.wave} CLEARED`;
    this.hud.toast(`<span style="font-size:21px;color:#9effc4">${label}</span>`, 1.7);
    this.audio.comboSting(3);
    this.triggerImpact(0.24, 0.35, 0.45, 1, 0);
    if (this.mode === 'campaign' && this.wave >= this.maxWave) {
      if(this.engineers.winches && !this.engineers.winches.ready){
        this.hud.radio('DAX · The road is clear. Hook and reel the gold wheels to close the breach.');
        return;
      }
      if (this.engineers.activeConvoy) {
        const atGate = this.engineers.atGate;
        document.getElementById('obj').textContent = ui(this,atGate
          ? 'Stay close to the wagon to help seal the gate.'
          : 'Catch up with the engineers. Stay close to speed up the final push.');
        this.hud.radio(atGate ? 'Last sector clear. Help us raise the barricade!' : 'Avenue clear. Bring the wagon to the gate!');
      }
      return;
    }
    fieldResupply(this.player, this.campaignRules);
    this.engineers.districtHP = Math.min(100, this.engineers.districtHP + 8);
    this.engineers.convoyHP = Math.min(100, this.engineers.convoyHP + 15);
    this.offerUpgrades();
  }

  offerUpgrades() {
    if (this.mode === 'training') return;
    const pool = upgradesFor(this.player);
    const picks = [];
    while (picks.length < 3 && pool.length) {
      const idx = Math.floor(Math.random() * pool.length);
      picks.push(pool.splice(idx, 1)[0]);
    }
    this.pendingUpgrades = picks;
    this.hud.showUpgrades(picks);
    this.waveT = Math.max(this.waveT, 12);
  }

  pickUpgrade(index) {
    if (!this.pendingUpgrades || index < 0 || index >= this.pendingUpgrades.length) return;
    const chosen = this.pendingUpgrades[index];
    chosen.apply(this.player);
    this.pendingUpgrades = null;
    this.hud.showUpgrades(null);
    this.audio.bladeSwap();
    this.hud.toast(this.prefs.language==='id'? 'TERPASANG · '+ui(this,chosen.title) : `EQUIPPED: ${chosen.title}`, 1.2);
    this.waveT = Math.min(this.waveT, 2.5);
  }

  triggerImpact(freezeDur, freezeScale, rampDur, rampFrom, pulse) {
    if (freezeDur > this.hitstopT) {
      this.hitstopT = freezeDur;
      this.hitstopScale = freezeScale;
    } else if (this.hitstopT > 0) {
      this.hitstopScale = Math.min(this.hitstopScale, freezeScale);
    }
    if (rampDur > this.rampT) {
      this.rampT = rampDur;
      this.rampDur = rampDur;
      this.rampFrom = rampFrom;
    }
    this.impactPulse = Math.max(this.impactPulse, pulse);
  }

  onHookHit(h) {
    const flesh = !!h.owner && !h.owner.bell;
    this.audio.hookHit(h.tip, flesh);
    if (flesh) this.vfx.bloodSpray(h.tip, _v.set(0, 1, 0), 6, 0.5);
    else { this.vfx.sparks(h.tip, 7); this.vfx.dust(h.tip, 1, 3); }
    this.cam.shake(flesh ? 0.06 : 0.045);
    this.cam.impactFov = Math.max(this.cam.impactFov, 0.75);
  }

  onStrike(t, result, dmg, point, source = 'blade', cut = null) {
    if(t.bell)return t.bell.feedback(t,result,dmg,point,source,cut);
    if(source==='blade')this.replay?.note(t,result,dmg,point,cut);
    const p = this.player;
    if (t.huntId !== undefined) this.net.recordStrike(t,result,dmg);
    const melee = source === 'blade';
    const dir = melee ? _v2.copy(p.vel) : _v2.subVectors(point,p.pos);
    if (dir.lengthSq() > 1e-4) dir.normalize(); else dir.set(0, 0, 1);

    if (result === 'kill') {
      t.playerKill=true;
      this.kills++;
      p.combo++;
      p.comboT = 7.0;
      this.vfx.napeKill(point, dir, melee ? this.cam.camera.quaternion : null);
      this.audio.flesh(point, true);
      this.hud.pop(point, dmg, 'kill');
      this.hud.hitmarker('kill');
      const lbl = source === 'pistol' ?
        (p.run.exit > .46 && p.run.chain > 1 ? ui(this,'AIR SHOT ×') + p.run.chain + '!' : 'PRECISION SHOT!') : source === 'counter' ? 'RETURN TO SENDER!' :
        source === 'cannon' ? 'DIRECT HIT!' : source === 'spear' ? 'THUNDER STRIKE!' :
        p.run.exit > .46 && p.run.chain > 1 ? ui(this,'AIR CHAIN ×') + p.run.chain + '!' :
        p.run.exit > .46 && p.run.perfect ? 'PERFECT CUT!' : p.speed > 40 ? 'LIGHTNING EXECUTION!' : p.spin > 0 ? 'SPIRAL SEVER!' : p.combo >= 3 ? 'UNSTOPPABLE!' : 'CLEAN SEVER!';
      this.hud.toast(lbl, 1.15);
      this.hud.combo(p.combo);
      if (p.combo >= 3) this.audio.comboSting(p.combo);
      if (p.combo === 2 && !this.story.school) this.audio.dialogue.say(p.run.chain >= 2 ? 'doubleCut' : 'hit');
      this.hud.killFeed(this.prefs.language==='id' ? 'KAMU' : 'YOU',t.label,p.combo);
      this.stats.bestCombo = Math.max(this.stats.bestCombo, p.combo);
      if (p.run.chain > 1) this.stats.bestAir = Math.max(this.stats.bestAir || 0, p.run.chain);
      if (melee) {
        this.triggerImpact(0.11, 0.008, 0.36, 0.18, 0.85);
        this.flash = 0.2;
        if (this.cam.isFP()) this.bloodMist = 0.58;
        this.cam.shake(0.55);
        this.cam.hitJolt(0.95, 0.12);
        this.cam.triggerExecution(point);
      } else {
        this.triggerImpact(.046,.13,.16,.58,.45);
        this.cam.hitJolt(.31,.08);
      }
      this.engineers.onNearKill(point);
      t.root.updateMatrixWorld();
    } else if (result === 'armor-break') {
      this.vfx.armorShatter(point, dir, t);
      this.audio.armorShatter(point);
      this.audio.dialogue.say(p.run.opening && this.mode!=='training' ? 'otherSide' : 'armor');
      this.hud.pop(point, 'ARMOR BROKEN!', 'kill');
      this.hud.hitmarker('kill');
      this.hud.toast(p.run.opening===t ?
        'ARMOR BROKEN<br><span>Release and re-hook for a cross cut</span>' :
        'ARMOR BROKEN<br><span>The nape is exposed</span>', 1.4);
      this.triggerImpact(0.105, 0.01, 0.32, 0.22, 0.82);
      this.flash = 0.18;
      this.cam.hitJolt(0.88, 0.12);
    } else if (result === 'armor') {
      this.vfx.sparks(point, 20, VFX_COLORS.ARMOR_C);
      this.vfx.flash(point, 1.8, VFX_COLORS.ARMOR_C);
      this.audio.steelClash(point);
      this.hud.pop(point, `-${dmg} ${ui(this,'ARMOR')}`, 'small');
      this.hud.hitmarker('armor');
      this.hud.toast('<span style="font-size:17px;color:#ffd996">Reinforced armor! Fire Thunder Spear or Focus Order</span>', 1.0);
      this.triggerImpact(0.05, 0.03, 0.12, 0.55, 0.45);
      this.cam.hitJolt(0.5, 0.08);
    } else if (result === 'nape') {
      this.vfx.flash(point, 2.0, VFX_COLORS.HIT_FLASH);
      this.vfx.bloodSpray(point, dir, 30, 1.0);
      this.vfx.impactRing(point, dir, 3.6, VFX_COLORS.HIT_FLASH, 0.18);
      this.audio.flesh(point, false);
      this.hud.pop(point, dmg);
      if(melee && p.run.sweep)this.hud.toast('CROSS CUT<br><span>+5 gas · Boost ready</span>',.82);
      this.hud.hitmarker('hit');
      if (melee) {
        this.triggerImpact(0.075, 0.02, 0.18, 0.38, 0.62);
        this.cam.hitJolt(0.68, 0.09);
      } else this.triggerImpact(.025,.24,.1,.71,.31);
    } else if (result==='wing') {
      this.hud.pop(point,this.prefs.language==='id'?'SAYAP LUMPUH':'WING DISABLED','kill');
      this.hud.hitmarker('armor');
      this.triggerImpact(.074,.12,.16,.56,.43);
    } else if (result === 'deflect') {
      this.vfx.sparks(point, 18);
      this.audio.steelClash(point);
      this.hud.pop(point, 'GUARDED!', 'small');
      this.hud.hitmarker('armor');
      this.triggerImpact(0.04, 0.05, 0.1, 0.65, 0.35);
    } else {
      this.vfx.flash(point, 1.8, VFX_COLORS.HIT_FLASH);
      this.vfx.bloodSpray(point, dir, 26, 0.95);
      this.audio.flesh(point, false);
      const txt = { ankle: 'TENDON SEVERED!', arm: 'ARM SEVERED!', eyes: 'BLINDED!' }[result] || dmg;
      this.hud.pop(point, txt, 'small');
      if (result === 'ankle') {
        this.hud.toast('<span style="font-size:17px;color:#ffd996">Titan crippled — nape exposed!</span>', 1.3);
      }
      this.hud.hitmarker('hit');
      if (melee) {
        this.triggerImpact(0.082, 0.018, 0.2, 0.35, 0.68);
        this.cam.hitJolt(0.72, 0.1);
      } else this.triggerImpact(.018,.38,.09,.8,.26);
    }
  }

  onTitanStep(t, i) {
    const f = t.ankles[i].getWorldPosition(_v);
    f.y = 0.2;
    this.vfx.dust(f, t.s * 2.4, 5);
    this.audio.step(f, t.height);
    const d = f.distanceTo(this.player.pos);
    this.cam.shake(clamp((t.height * 3 - d) / (t.height * 6), 0, 0.2));
  }

  onBrace(t,point) {
    this.vfx.dust(point, t.s*2.8, 8);
    this.vfx.debris(point, 5, 4);
    this.audio.structureCrack(point);
    const d=point.distanceTo(this.player.pos);
    if(d<65)this.cam.shake(.23*(1-d/65));
  }

  onTopple(source,other,point,seconds) {
    this.vfx.dust(point,source.s*3.4,10);
    this.vfx.impactRing(point,source.ragdoll.contacts.direction,other.s*2.8,VFX_COLORS.ARMOR_C,.3);
    this.audio.step(point,source.height);
    this.hud.pop(other.nape.c,this.prefs.language==='id'?'ROBOH · '+seconds.toFixed(1)+' dtk':'TOPPLED · '+seconds.toFixed(1)+'s','kill');
    if(source.playerKill) {
      this.stats.toppled=(this.stats.toppled||0)+1;
      if(this.player.run.time>0) {
        this.player.run.time=Math.min(ORBIT.linkWindow,this.player.run.time+.65);
        this.player.run.scan=0;
      }
    }
  }

  onTitanFall(t) {
    const feet=t.root.position;
    const head=t.head.getWorldPosition(_v2);
    const base=t.ragdoll.contacts?.support || 0;
    const s=t.s;
    // Roll the plume along the actual spine, including any sideways slide.
    this.vfx.fall(feet, head, s, base);
    const center=_v.lerpVectors(feet,head,.76).setY(.5+base);
    const d=center.distanceTo(this.player.pos);
    this.audio.fall(center,t.height);
    if(d<115)this.cam.shake(clamp(1-d/115,0,.66));
    const p=this.player;
    if(base<.6 && !p.dead && !p.grabbedBy && p.invuln<=0 && !this.cannon.mounted) {
      const impulse=landingForce(this.world.col,feet,head,p.pos,s,_v);
      if(impulse>.3){
        p.vel.addScaledVector(_v,impulse);
        this.cam.shake(.025*impulse);
        this.hud.pop(p.pos,'SHOCKWAVE!','small');
      }
    }
  }

  explode(pos, source = 'spear',normal=null,incoming=null,direct=null) {
    this.audio.samples?.play('boom', pos, 0.92);
    const R = 19;
    if (this.net.dueling) {
      for (const peer of this.net.peers.values()) {
        const d = peer.pos.distanceTo(pos);
        if (d>13 || d<.001) continue;
        _v2.subVectors(peer.pos,pos).divideScalar(d);
        if (!this.world.col.raycast(pos,_v2,d,{dynamics:false})) this.net.sendPvpHit(peer,_v2,source);
      }
    }
    this.vfx.flash(pos, 5.8, VFX_COLORS.KILL_FLASH);
    this.vfx.impactRing(pos, _v.set(0, 1, 0), 11.5, VFX_COLORS.KILL_FLASH, 0.3);
    this.vfx.burst(pos, _v.set(0, 1, 0), 40);
    this.vfx.sparks(pos, 26);
    this.vfx.dust(pos, 10, 22);
    this.vfx.steam(pos, 6.5, 2.4);
    this.audio.thunder();
    this.audio.fall(pos, 10);
    this.cam.shake(clamp(1.2 - pos.distanceTo(this.player.pos) / 45, 0.28, 1.1));
    this.triggerImpact(0.1, 0.012, 0.28, 0.26, 0.8);
    this.flash = 0.24;

    for (let i = this.boulders.length - 1; i >= 0; i--) {
      if (this.boulders[i].pos.distanceTo(pos) < R) {
        this.vfx.debris(this.boulders[i].pos, 8, 12);
        this.boulders[i].m.visible = false;
        if (this.boulders[i].mark) { this.boulders[i].mark.visible = false; this.boulders[i].mark = null; }
        this.boulders[i].source = null;
        this.boulderPool.push(this.boulders[i]);
        this.boulders.splice(i, 1);
      }
    }

    for (let i = 0; i < this.titans.length; i++) {
      const t = this.titans[i];
      if (!t.alive) continue;
      const d = t.nape.c.distanceTo(pos);
      const bodyD = Math.min(d, t.root.position.distanceTo(pos));
      if (bodyD > R) continue;
      // Check before fracture. A wall absorbs this blast even when the
      // impact opens a clear line for the following round.
      if(!exposed(this.world.col,pos,t.nape.c,normal)&&!exposed(this.world.col,pos,t.root.position,normal))continue;
      const dmg = Math.round(720 * (1 - bodyD / R) + 260);
      const r = t.hit('nape', dmg, t.nape.c.clone(), blastDirection(t.root.position,pos,incoming,direct===t,_v2), 0, { explosive: true, direct: direct===t });
      if (t.bell || r.result === 'kill' || r.result === 'armor-break' || t.huntId !== undefined) {
        this.onStrike(t, r.result, r.armorDmg || r.dealt || dmg, t.nape.c.clone(),source);
      } else {
        t.stagger(3.5);
        this.vfx.bloodSpray(t.nape.c, _v2.set(0, 1, 0), 28, 1.0);
        this.hud.pop(t.nape.c, r.armorDmg || r.dealt || dmg);
        this.audio.flesh(t.nape.c, true);
      }
    }
    this.shifters.forge.blast(pos);
    const n = this.world.destroyNear(pos, 9.5, 220);
    if (n) this.hud.toast(`<span style="font-size:17px">${n} ${this.prefs.language==='id'?'BANGUNAN RUNTUH':'STRUCTURE'+(n>1?'S':'')+' COLLAPSED'}</span>`, 0.9);
    const pd = this.player.pos.distanceTo(pos);
    if (pd < R * 0.42 && exposed(this.world.col,pos,this.player.pos,normal)) {
      _v.copy(this.player.pos).sub(pos).normalize();
      this.player.knockback(_v, 16, 18 * (1 - pd / (R * 0.42)));
    }
  }

  onHouseCollapse(house) {
    this.player?.detachHouse?.(house);
    this.squad?.detachHouse?.(house);
  }

  onDistrictDamage(amount) {
    if (this.engineers.dispatch) return;
    if (this.mode === 'training' || this.mode === 'network' || !this.started || !this.story.allowWaves()) return;
    this.engineers.districtHP = Math.max(0, this.engineers.districtHP - amount * (this.campaignRules?.injury ?? 1) * 0.34);
    if (this.engineers.districtHP <= 0) {
      this.onMissionFail('district');
    }
  }

  onMissionFail(reason) {
    if (this.player.dead) return;
    this.player.dead = true;
    for (const h of this.player.hooks) this.player.release(h);
    this.onPlayerDeath(reason, 'OPERATION FAILED');
  }

  onHouseDown(house) {
    const p = _v.set(house.x, house.h * 0.5, house.z);
    this.cam.shake(clamp(1 - p.distanceTo(this.player.pos) / 90, 0.14, 0.5));
  }

  onLand(v) {
    if (v > 6) {
      this.audio.land(v);
      this.vfx.dust(_v.copy(this.player.pos).setY(this.player.pos.y - 0.9), 0.8, 5);
    }
    if (v > 14) this.cam.shake(v / 90);
  }
  onCrash() { this.cam.shake(0.65); this.flash = 0.14; this.hud.toast('<span style="font-size:19px">HEAVY IMPACT!</span>', 0.8); }
  onBump(v) { this.cam.shake(v / 120); }
  onSlingshot(pos, vel, perfect) {
    _v.copy(vel).normalize();
    this.vfx.impactRing(pos, _v, perfect ? 3.9 : 2.8, perfect ? 0xffd67b : VFX_COLORS.SLASH, 0.2);
    this.vfx.burst(pos, _v.negate(), perfect ? 12 : 6);
    this.audio.dash();
    this.cam.impactFov = Math.max(this.cam.impactFov, 2.6);
    this.cam.shake(0.07);
  }
  activeAttackers() {
    let n = 0;
    for (let i = 0; i < this.titans.length; i++) {
      const s = this.titans[i].state;
      if (this.titans[i].alive && (s === 'swipe' || s === 'slam' || s === 'reach' || s === 'invoke' || s === 'throw' || s === 'leap')) n++;
    }
    return n;
  }
  onDash(dir) { this.audio.dash(); this.vfx.burst(this.player.pos, dir, 12); this.cam.shake(0.09); this.cam.impactFov = Math.max(this.cam.impactFov, 1.5); }
  onPlayerHurt(d) { this.hud.hurt(d); this.audio.hurt(); this.cam.shake(0.38); }
  onGrabbed() { this.audio.roar(this.player.pos, 10, 0.6); this.cam.shake(0.5); }

  recordScore(rank = '') {
    let changed = false;
    const pr = this.prefs.progress;
    const fresh = claimKills(this);
    if (fresh) { pr.totalKills += fresh; changed = true; }
    if (this.stats.bestCombo > (pr.bestStreak || 0)) { pr.bestStreak = this.stats.bestCombo; changed = true; }
    if (this.stats.maxSpeed > (pr.peakSpeed || 0)) { pr.peakSpeed = Math.round(this.stats.maxSpeed); changed = true; }
    if (this.kills > (this.prefs.bestKills || 0)) { this.prefs.bestKills = this.kills; changed = true; }
    if (this.wave > (this.prefs.bestWave || 0)) { this.prefs.bestWave = this.wave; changed = true; }
    const rankOrder = { '': 0, C: 1, B: 2, A: 3, S: 4 };
    if ((rankOrder[rank] || 0) > (rankOrder[this.prefs.bestRank] || 0)) { this.prefs.bestRank = rank; pr.bestRank = rank; changed = true; }
    if (changed || this.won) savePrefs(this.prefs);
  }

  onPlayerDeath(why, customTitle = 'KILLED IN ACTION') {
    const msg = {
      eaten: 'Devoured by a Titan.',
      crash: 'Fatal high-velocity structural impact.',
      swat: this.net.dueling ? 'Defeated in an aerial duel.' : 'Overwhelmed by Titan strike.',
      convoy: 'The Engineer Convoy was destroyed before sealing the South Gate.',
      batteries: 'Both gun crews were overrun at the South Gate.',
      carillon: 'The last toll brought the hill down.',
      train: 'The rescue train was lost on the viaduct.',
      airship: 'The Oriel was shot down over Aster.',
      district: 'Halvard District fell under the Titan assault.',
    }[why] || '';
    this.recordScore('C');
    if (this.deathTimer) clearTimeout(this.deathTimer);
    this.deathTimer = setTimeout(() => {
      this.deathTimer = null;
      if (!this.started || !this.player.dead) return;
      const local = this.prefs.language === 'id';
      document.getElementById('deadtitle').textContent = ui(this, customTitle);
      document.getElementById('deadwhy').textContent = local ? (this.net.dueling && why==='swat' ? 'Kamu kalah dalam duel udara.' : falls[why] || '') : msg;
      const tip = (local?tactics:DEATH_TIPS)[why]?.((act) => formatKey(this.prefs.binds[act]));
      document.getElementById('deadtip').textContent = tip ? (local?'KIAT · ':'TIP · ') + tip : '';
      document.getElementById('deadstats').innerHTML = this.statsHTML();
      document.getElementById('dead').classList.remove('hidden');
      document.getElementById('paused').classList.add('hidden');
      this.hud.show(false);
      this.unlock();
    }, why === 'eaten' ? 400 : 1200);
    if (why === 'eaten') {
      this.vfx.bloodSpray(this.player.pos, _v.set(0, 1, 0), 36, 0.8);
      this.player.model.setVisible(false);
    }
  }

  computeRank() {
    if(this.engineers.dispatch)return this.engineers.dispatch.path.rank(this.stats.time,this.stats.bestAir||0);
    const dist = this.engineers.districtHP;
    const conv = this.engineers.convoyHP;
    const score = dist * 0.55 + conv * 0.3 + Math.min(20, this.stats.bestCombo * 3);
    return score >= 86 ? 'S' : score >= 70 ? 'A' : score >= 50 ? 'B' : 'C';
  }

  statsHTML() {
    const s = this.stats, m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
    const path = this.engineers.dispatch?.path;
    const rows = this.engineers.dispatch?.bellMode ? [
      ['Drives', path.strikes+'/3'], ['Hill',path.integrity+'%'], ['Shelters',path.sheltered+'/8'], ['Blows stopped',path.saved], ['Time',clockTime(s.time)],
    ] : this.engineers.dispatch?.railMode ? [
      ['Titans',this.kills], ['Train',path.integrity+'%'], ['Blows stopped',path.saved],['Signals',path.signals], ['Time',clockTime(s.time)],
    ] : path ? [
      ['Raiders', this.kills], ['Hull', path.integrity+'%'], ['Shots stopped',path.saved], ['Time', clockTime(s.time)],
    ] : [
      ['Titans',this.kills],['Squad Kills',this.squadKills],['Phase',this.wave],
      ['District Integrity',Math.round(this.engineers.districtHP)+'%'],['Peak Speed',Math.round(s.maxSpeed)+' m/s'],
      ['Best Streak',s.bestCombo+'×'],
      ...(s.toppled ? [['Toppled',s.toppled]] : []),
      ...(s.bestAir ? [['Air Chain',s.bestAir+'×']] : []),
      ['Time',m+':'+String(sec).padStart(2,'0')],
    ];
    if(s.restarts) rows.push(['Regroups',s.restarts]);
    return rows.map(([key,value])=>`<span>${ui(this,key)} <b>${value}</b></span>`).join('');
  }

  victory() {
    if(!this.engineers.signals && !this.engineers.dispatch)this.audio.dialogue.say('clear', true);
    this.won = true;
    showCheckpoint(this,null);
    if (this.engineers.mode === 'campaign') {
      this.engineers.sealProgress = 1;
      this.world.setSealProgress(1);
    }
    const rank = this.computeRank();
    const ch = STORY_CHAPTERS[this.chapterIdx];
    const firstClear = !this.prefs.progress.chaptersCleared.includes(ch.id);
    if (firstClear) this.prefs.progress.chaptersCleared.push(ch.id);
    const rankOrder = { '': 0, C: 1, B: 2, A: 3, S: 4 };
    if ((rankOrder[rank] || 0) > (rankOrder[this.prefs.progress.chapterRanks[ch.id]] || 0)) this.prefs.progress.chapterRanks[ch.id] = rank;
    this.recordScore(rank);
    const next = STORY_CHAPTERS[this.chapterIdx + 1];
    const local = this.prefs.language==='id';
    document.getElementById('wintitle').textContent = local ? `BAB ${ch.num} SELESAI` : `CHAPTER ${ch.num} CLEARED`;
    document.getElementById('windesc').textContent = local ? outcomes[ch.id] : this.engineers.dispatch?.bellMode ? 'Eight towers still sing on the hill. A hundred voices answer from the ninth.' : this.engineers.dispatch?.railMode ? 'The train is through the pass. There is still one seat left by the window.' : this.engineers.dispatch ? 'The Oriel reached the pass. Every letter made it home.' : this.engineers.winches ? 'The iron seal is in place. Veya still has thirty names on her list.' : this.chapterIdx===0 ? 'A timber barricade buys the city one night. Three couriers are missing in the market.' : this.engineers.batteries ? 'The road is clear. '+this.engineers.batteries.status : this.engineers.rescue ? 'All three couriers are back at HQ. Their list gives the rescue team a place to start.' : this.engineers.signals ? 'All three beacons are alight. The last thirty refugees made it across.' : `${ch.title} — ${ch.subtitle}`;
    document.getElementById('winreward').textContent = firstClear ? (local ? 'HADIAH BARU · ' : 'REWARD UNLOCKED · ')+chapter(ch,this.prefs.language).unlockReward.label : '';
    document.getElementById('nextch').classList.toggle('hidden', !next);
    document.getElementById('nextch').textContent = next ? (local ? 'LANJUT · BAB ' : 'NEXT: CH. ')+next.num+' '+chapter(next,this.prefs.language).title.toUpperCase() : '';
    document.getElementById('cont').classList.toggle('primary-btn', !next);
    document.getElementById('cont').classList.toggle('ghost', !!next);
    document.getElementById('winrank').textContent = rank;
    document.getElementById('winstats').innerHTML = this.statsHTML();
    this.hud.show(false);
    if(this.engineers.dispatch && this.prefs.introCutscene){
      this.story.startPost(true);
    } else if(this.engineers.signals && this.prefs.introCutscene){
      this.story.startCrossing();
    } else {
      this.showVictory();
    }
  }

  showVictory() {
    document.getElementById('win').classList.remove('hidden');
    this.syncPause();
    this.audio.fanfare();
    this.unlock();
  }

  setQuality(q, showToast = true) {
    this.quality = q;
    this.prefs.quality = q;
    this.adaptiveScale = 1;
    this.frameBudget.reset();
    this.gpuTimer.reset();
    this.updateScale();
    this.post.configure(this.prefs, q);
    this.world.sun.castShadow = q > 0 && this.prefs.shadows;
    this.world.setViewRange(this.prefs.range);
    const ms = q > 1 ? 2048 : 1024, sh = this.world.sun.shadow;
    if (sh.mapSize.x !== ms) {
      sh.mapSize.set(ms, ms);
      if (sh.map) { sh.map.dispose(); sh.map = null; }
    }
    if (showToast && this.hud) {
      this.hud.toast(`<span style="font-size:18px">${this.prefs.language==='id'?'Grafis · ':'Graphics: '}${ui(this,['LOW', 'MEDIUM', 'HIGH'][q])}</span>`, 1.0);
    }
  }

  drawingRatio() {
    return drawingRatio(innerWidth, innerHeight, devicePixelRatio, this.prefs,
      this.adaptiveScale, this.renderer.capabilities.maxTextureSize);
  }

  updateScale(force = false) {
    const ratio = this.drawingRatio();
    if (!force && ratio === this.post.maxPR && ratio === this.renderer.getPixelRatio()) return;
    this.gpuTimer.reset();
    this.post.maxPR = ratio;
    this.renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
    this.post.resize();
  }

  frame() {
    const raw = this.clock.getDelta();
    const rdt = Math.min(raw, 1 / 20);
    if (this.frozen || this.contextLost) return;
    if (this.drill.active) { this.drill.frame(raw); return; }
    if (this.replay.active) { this.replay.frame(rdt); return; }
    if (!this.started && !this.story.active && !this.cam.customizing) {
      this.frameBudget.observeIdle(raw);
      this.staticFrame = false;
      this.audio.update(rdt, false);
      this.input.endFrame();
      return;
    }
    const paused = !this.cam.customizing && this.started &&
      ((!this.locked && !this.player.dead) || (this.won && !this.endless && !this.story.active));
    if (paused && this.staticFrame && !this.post.dirty) {
      // Keep the last composited frame under the modal. Resize, changed
      // graphics settings and WebGL recovery each invalidate it once.
      this.audio.update(rdt, false);
      this.input.endFrame();
      return;
    }
    if (paused !== this.staticFrame) {
      this.frameBudget.reset();
      this.gpuTimer.reset();
      this.hud.stats.reset();
    }
    this.staticFrame = paused;
    if (!paused && this.started && this.locked && this.prefs.dynamicScale && !this.story.active) {
      const scale = this.frameBudget.adjust(raw, this.prefs.targetFPS, this.adaptiveScale, this.gpuTimer.seconds);
      if (scale !== this.adaptiveScale) { this.adaptiveScale = scale; this.updateScale(); }
    }
    if (this.locked && this.input.pressed('KeyG')) { this.setQuality((this.quality + 2) % 3, true); savePrefs(this.prefs); }
    // Limit simulation steps during heavy frames, but only render once.
    const steps = Math.max(1, Math.ceil(rdt * 60 - 1e-8));
    for (let i = 0; i < steps; i++) {
      this.step(rdt / steps, i === steps - 1 ? rdt : 0);
      this.input.endFrame();
    }
    if (this.replay.active) { this.replay.frame(0); return; }
    const measure = !paused && this.started && this.locked && !this.story.active &&
      (this.prefs.dynamicScale || this.prefs.showFps);
    if (measure) this.gpuTimer.begin(raw);
    try { this.post.render(this.elapsed); }
    finally { this.gpuTimer.end(); }
    if (!paused) this.hud.performance(raw, this.renderer);
  }

  sim(sec, dt = 1 / 60, each, renderEach = false) {
    this.frozen = true;
    for (let t = 0; t < sec; t += dt) {
      if (each) each(this, t);
      this.step(dt);
      if (renderEach) this.post.render(this.elapsed);
      this.input.endFrame();
    }
    if (!renderEach) this.post.render(this.elapsed);
  }

  step(rdt, displayDt = rdt) {
    if (this.replay.active) return;
    const inp = this.input;
    if (this.cam.customizing) {
      this.elapsed += rdt;
      this.wardrobe.update(rdt);
      if (displayDt) this.audio.update(displayDt, false);
      return;
    }
    if (this.locked) {
      inp.pollGamepad(rdt);
      if (inp.actionPressed('replay') && this.replay.open()) return;
      if (inp.padKeys.has('Escape') && inp.pressed('Escape')) this.unlock();
    }
    if(this.won && !this.endless && !this.story.active){
      // Freeze player, AI, traps and the results behind the victory panel.
      if(displayDt)this.audio.update(displayDt,false);
      return;
    }
    const paused = this.started && !this.locked && !this.player.dead && !(this.won && !this.endless);
    if (paused) {
      if (displayDt) this.audio.update(displayDt, false);
      return;
    }
    this.elapsed += rdt;
    if (this.locked) this.cam.look(inp.mouse.dx, inp.mouse.dy);

    if (this.hitstopT > 0) {
      this.hitstopT = Math.max(0, this.hitstopT - rdt);
      this.timeScale = this.hitstopScale;
    } else if (this.rampT > 0) {
      this.rampT = Math.max(0, this.rampT - rdt);
      const p = 1 - clamp(this.rampT / Math.max(0.001, this.rampDur), 0, 1);
      this.timeScale = lerp(this.rampFrom, 1.0, easeOutQuart(p));
    } else {
      this.timeScale = 1.0;
    }

    if (this.story.school) this.timeScale = Math.min(this.timeScale, this.story.school.pace);
    const dt = rdt * this.timeScale;

    if (this.started && this.mode==='training' && inp.actionPressed('retryTrial')) {
      this.restart();
      return;
    }
    if (this.started && this.mode === 'training' && this.engineers.trial?.setRace && inp.actionPressed('pacer')) {
      const course = this.engineers.trial;
      const mode = this.prefs.race;
      this.prefs.race = mode === 'off' ? 'gold' : mode === 'gold' && course.best ? 'best' : 'off';
      this.engineers.setPacer();
      this.hud.toast(!course.opponent ? 'FLIGHT GHOST OFF' : course.opponent.best ? 'PERSONAL BEST' : 'GOLD PACE', .9);
      savePrefs(this.prefs);
    }
    if (inp.actionPressed('help')) document.getElementById('help').classList.toggle('hidden');
    if (inp.actionPressed('interact') && !this.story.school && this.started && !this.player.dead) {
      if (this.engineers.dispatch) this.engineers.dispatch.grab();
      else this.cannon.toggleMount();
    }
    if (inp.actionPressed('viewToggle') && this.started) {
      this.cam.fp = !this.cam.fp;
      this.hud.toast(`<span style="font-size:18px">CAMERA: ${this.cam.fp ? 'FIRST-PERSON' : 'THIRD-PERSON'}</span>`, 0.9);
    }
    if (this.pendingUpgrades) {
      if (inp.pressed('Digit1')) this.pickUpgrade(0);
      else if (inp.pressed('Digit2')) this.pickUpgrade(1);
      else if (inp.pressed('Digit3')) this.pickUpgrade(2);
    }
    for (const [k, f] of [['BracketLeft', 0.85], ['BracketRight', 1.18]]) {
      if (inp.pressed(k)) {
        this.prefs.sensMult = clamp(this.prefs.sensMult * f, 0.3, 2.5);
        this.cam.sens = 0.0022 * this.prefs.sensMult;
        savePrefs(this.prefs);
        this.hud.toast(`<span style="font-size:18px">${this.prefs.language==='id'?'Sensitivitas':'Sensitivity'} ${this.prefs.sensMult.toFixed(2)}×</span>`, 0.9);
      }
    }
    if (inp.actionPressed('hookMode')) {
      const p = this.player;
      p.hookMode = p.hookMode === 'focus' ? 'auto' : 'focus';
      this.hud.toast(p.hookMode === 'focus' ? 'FOCUS AIM<br><span style="font-size:15px">Target limbs · Manual anchors &amp; spears</span>' : 'SMART AIM<br><span style="font-size:15px">High anchors · Nape assist</span>', 1.1);
    }
    if (inp.pressed('KeyM')) {
      this.prefs.music = !this.prefs.music;
      this.audio.musicOn = this.prefs.music;
      savePrefs(this.prefs);
      this.hud.toast(`<span style="font-size:18px">${toggle(this,'Soundtrack',this.audio.musicOn)}</span>`, 0.9);
    }

    if (dt > 0) {
      if (this.started) {
        let alive = 0;
        for (let i = 0; i < this.titans.length; i++) if (this.titans[i].alive) alive++;
        const waves = this.story.allowWaves() && !this.engineers.trial?.bladesOnly;
        const playing = waves && !this.player.dead && !this.won;
        const before = this.titans.length;
        if (playing) this.updateSpawns(dt, alive);
        // updateSpawns can dequeue the last reinforcement on this same tick.
        const waveDone = !this.engineers.dispatch?.pending && !this.engineers.signals?.pending && !this.engineers.rescue?.pending && alive === 0 && this.spawnQueue.length === 0 && this.titans.length === before;
        if (waveDone && !this._waveDone && this.wave > 0 && !this.player.dead && waves) this.onWaveCleared();
        this._waveDone = waveDone;
        if (!this.story.school) {
          this.stats.time += dt;
          this.stats.maxSpeed = Math.max(this.stats.maxSpeed, this.player.speed);
        }
        if (waveDone && playing) {
          if (this.mode === 'campaign' && this.wave >= this.maxWave) {
            if (this.engineers.objectiveComplete) { this.victory(); return; }
          } else {
            this.waveT -= dt;
            if (this.waveT <= 0) {
              if (this.pendingUpgrades) this.pickUpgrade(0);
              this.spawnWave();
              this.waveT = this.mode === 'training' ? 2.5 : 4.8;
            }
          }
        }
      }
      this.world.col.dynamics.length = 0;
      for (let i = 0; i < this.titans.length; i++) {
        const t = this.titans[i];
        if (t.remove) continue;
        for (const part of t.parts) {
          if (t.alive || !t.cinders.gone(part)) this.world.col.dynamics.push(part);
        }
      }
      if (this.started) {
        this.engineers.dispatch?.before(dt);
        this.player.updateSpears(dt);
        if (!this.cannon.mounted) this.player.update(dt);
        else {
          this.player.updateVitals(dt);
          this.player.animate(dt);
        }
        if (!this.story.school) {
          this.cannon.update(dt);
          this.engineers.update(dt, rdt);
          this.squad.update(dt);
        }
        this.shifters.update(dt);
        this.updateBoulders(dt);
        this.net.update(rdt);
      } else {
        this.player.animate(dt);
      }
      for (let i = 0; i < this.titans.length; i++) this.titans[i].update(dt);
      for (let i = this.titans.length - 1; i >= 0; i--) {
        if (this.titans[i].remove) {
          if (!this.replay.retire(this.titans[i])) this.titans[i].dispose();
          this.titans.splice(i, 1);
        }
      }
      this.world.update(dt);
      if (this.world.lightningStruck) {
        this.world.lightningStruck = false;
        if (!this._thunderTimer) this._thunderTimer = 0.4 + Math.random() * 1.4;
      }
      if (this._thunderTimer) {
        this._thunderTimer -= dt;
        if (this._thunderTimer <= 0) { this._thunderTimer = 0; this.audio.thunder(); }
      }
      this.vfx.update(dt, rdt);
    } else if (this.hitstopT > 0) {
      this.vfx.update(0, rdt);
    }

    this.story.update(rdt);
    if (!this.started && !this.story.active && !this.cam.customizing) {
      this.cam.yaw += rdt * 0.055;
      this.cam.pitch = 0.06 + Math.sin(this.elapsed * 0.14) * 0.05;
    }
    this.cam.update(dt, rdt);
    this.world.followShadow(this.story.active ? this.cam.camera.position : this.player.pos);

    let near = 999;
    for (let i = 0; i < this.titans.length; i++) {
      const t = this.titans[i];
      t.selectDetail(this.cam.camera, this.prefs.quality);
      if (t.alive) near = Math.min(near, t.root.position.distanceTo(this.player.pos));
    }
    this.intensity = damp(this.intensity, clamp(1 - near / 120, 0, 1), 1.2, rdt);
    if (displayDt) {
      this.audio.update(displayDt, this.started);
      if (this.started) this.hud.update(displayDt);
    }

    const u = this.post.u;
    u.uSpeed.value = damp(u.uSpeed.value, clamp((this.player.speed - 16) / 44, 0, 1), 5, rdt);
    u.uHurt.value = this.hud.hurtT;
    this.flash = Math.max(0, this.flash - rdt * 3.5);
    u.uFlash.value = this.flash * this.flash;
    this.impactPulse = Math.max(0, this.impactPulse - rdt * 4.5);
    u.uImpact.value = this.impactPulse;
    this.bloodMist = Math.max(0, this.bloodMist - rdt * 1.1);
    u.uBlood.value = this.cam.isFP() ? this.bloodMist : 0;
    if (this.mode==='training') this.replay.record(rdt);
  }
}

window.THREE = THREE;
// Give the menu artwork and loading state a paint before generating the town.
setTimeout(() => launch(Game), 0);
