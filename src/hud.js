import {Clinometer,windMarker} from './sail/instruments.js';
import {showLifeline} from './combat/lifelineHud.js';
import {buttonName, fieldKey} from './input/prompts.js';
import { FrameStats } from './frameBudget.js';
import { SLING } from './physics/slingshot.ts';
import { bodyLabel } from './combat/precision.ts';
import { ORBIT, bladeAccess } from './physics/orbit.ts';
import { strongest, TRAUMA } from './combat/trauma.ts';
import { EVADE, nearestStrike } from './combat/evade.ts';
import * as THREE from 'three';
import { approach, COUNTER } from './combat/counters.ts';
import { clockTime } from './trials.js';
import { CITY, sector, inSector } from './field.js';
import { WALL_R, GAP_HALF } from './world.js';
import { formatKey } from './util.js';
import { ui, hudText } from './locale/interface.js';
import { siegeHud } from './bastion/sight.js';
import { BOSS_HIT_CAP } from './titan.js';

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3();
const _proj = { x: 0, y: 0, z: 0 };

export class HUD {
  constructor(game) {
    this.game = game;
    this.stats = new FrameStats();
    this.el = {
      hud: $('hud'),
      cross: $('cross'),
      watch:$('watch'),wire:$('watch-strip'),signal:$('watch-strip').firstElementChild,watchBar:$('watch-strip').lastElementChild,
      guidance:$('watch-lead'),coal:$('watch-coal'),
      sight: $('sight'), impact: $('impact'), shellInfo: $('impact').querySelector('span'),
      range: $('range'),
      pinpoint: $('pinpoint'),
      hitmark: $('hitmark'),
      candL: $('cand-l'),
      candR: $('cand-r'),
      candLKey: $('cand-l-key'),
      candRKey: $('cand-r-key'),
      lock: $('lock'),
      link: $('next-line'), linkText: $('next-line').querySelector('span'),
      arc: $('orbit-meter'),
      locktxt: $('locktxt'),
      marks: $('marks'),
      pops: $('pops'),
      wave: $('wave'),
      obj: $('obj'),
      left: $('left'),
      tacbars: $('tacbars'),
      distWrap: $('dist-wrap'),
      distb: $('distb'),
      distBar: $('distb')?.parentElement,
      distpct: $('distpct'),
      engWrap: $('eng-wrap'),
      englbl: $('englbl'),
      engb: $('engb'),
      engBar: $('engb')?.parentElement,
      engpct: $('engpct'),
      radar: $('radar'),
      kills: $('kills').querySelector('b'),
      combo: $('combo'),
      hpb: $('hpb'),
      injury: $('injury'),
      hpnum: $('hpnum'),
      viewbadge: $('viewbadge'),
      spearAlert: $('spear-alert'),
      spearKeyAlert: $('spear-key-alert'),
      spearhint: $('spearhint'),
      squadBox: $('squad-box'),
      trial: $('trial'), trialLabel: $('trial-label'), trialTime: $('trial-time'),
      trialBest: $('trial-best'), trialRetry: $('trial-retry'),
      gap: $('race-gap'), rival: $('race-gap').querySelector('strong'), delta: $('race-gap').lastElementChild,
      sqRows: [$('sq0'), $('sq1'), $('sq2')],
      flareRow: $('flare-row'),
      flaretxt: $('flaretxt'),
      cmdKeyHud: $('cmd-key-hud'),
      gasPod: $('gas-pod'),
      gasb: $('gasb'),
      gasnum: $('gasnum'),
      gaspips: $('gaspips'),
      gasKeyHud: $('gas-key-hud'),
      bladePod: $('blade-pod'),
      bladeb: $('bladeb'),
      bladenum: $('bladenum'),
      bladepips: $('bladepips'),
      bladeKeyHud: $('blade-key-hud'),
      weaponType: $('weapon-type'),
      spearMini: $('spear-mini'),
      spearKeyHud: $('spear-key-hud'),
      spearcount: $('spearcount'),
      hl: $('hl'),
      hr: $('hr'),
      spd: $('spd'),
      fps: $('fps'),
      hmode: $('hmode'),
      spinbar: $('spinbar'),
      spinfill: $('spinbar')?.querySelector('i'),
      rebound: $('rebound'),
      sling: $('sling'), slingText: $('sling').firstElementChild, slingMeter: $('sling').lastElementChild,
      radio: $('radio'),
      upgrades: $('upgrades'),
      upcards: $('upcards'),
      upTimer: $('up-timer').firstElementChild,
      toast: $('toast'),
      struggle: $('struggle'),
      struggleKey: $('struggle-key'),
      strb: $('strb'),
      hurt: $('hurt'),
      help: $('help'),
      helpGrid: $('help-grid'),
      helpCloseHint: $('help-close-hint'),
      hk: document.querySelectorAll('#cross .hk'),
      depot: $('depotm'),
      threats: $('threats'),
      counter: $('counter'),
      dmgdir: $('dmgdir'),
      lifeline: $('lifeline'),
      objm: $('objm'),
      objtxt: $('objtxt'),
      lineCue: $('line-cue'),
      killfeed: $('killfeed'),
      lockhp: $('lockhp'),
      lockarmor: $('lockarmor'),
      bossbar: $('bossbar'),
      bossname: $('bossname'),
      bossstate: $('bossstate'),
      bosshp: $('bosshp'),
      bossarmor: $('bossarmor'),
    };
    this.rctx = this.el.radar.getContext('2d');
    this.marks = [];
    this.threatEls = [];
    this._prev = {};
    this.toastT = 0;
    this.hurtT = 0;
    this.comboT = 0;
    this.resT = 0;
    this.radioT = 0;
    this.hitmarkT = 0;
    this.syncBindHints();
  }

  syncBindHints() {
    if (this.game.story?.school) this.game.story.school.binds=null;
    const pad = this.game.input?.usingPad;
    const k = (act) => buttonName(this.game,act);
    const e = this.el;
    if (e.candLKey) e.candLKey.textContent = k('hookL');
    if (e.candRKey) e.candRKey.textContent = k('hookR');
    if (e.hl) e.hl.textContent = k('hookL');
    if (e.hr) e.hr.textContent = k('hookR');
    if (e.gasKeyHud) e.gasKeyHud.textContent = k('reloadGas');
    if (e.bladeKeyHud) e.bladeKeyHud.textContent = k('reloadBlade');
    if (e.spearKeyHud) e.spearKeyHud.textContent = k('spear');
    if (e.spearKeyAlert) e.spearKeyAlert.textContent = k('spear');
    if (e.cmdKeyHud) e.cmdKeyHud.textContent = k('command');
    $('struggle-cut').textContent=pad?'X':'LMB';
    if (e.struggleKey) e.struggleKey.textContent = k('reel');
    const id = this.game.prefs.language === 'id';
    this._prev = {};
    if (e.rebound) e.rebound.textContent = k('reel')+(id?' · TOLAK DINDING':' · WALL-KICK');
    if (e.helpCloseHint) e.helpCloseHint.textContent = `[${k('help')}] ${id?'Tutup':'Close'}`;

    for(const el of document.querySelectorAll('#guide [data-keys]')){
      el.textContent=fieldKey(el.dataset.keys,k,id,pad);
    }
    const sides=k('left')+' / '+k('right');
    $('radar-map-key').textContent=k('map');
    const helpItems = [
      [`<kbd>${k('hookL')}</kbd><kbd>${k('hookR')}</kbd> / <kbd>RMB</kbd>`, 'Left / Right / Dual Hooks'],
      [`<kbd>${k('orbit')}</kbd> / <kbd>MMB</kbd>`, id?'Tahan untuk orbit · '+sides+' pilih sisi':'Hold to orbit · '+sides+' choose side'],
      [`<kbd>${k('reel')}</kbd>`, 'Winch Reel / Jump / Wall-Kick'],
      [`<kbd>${k('boost')}</kbd>+<kbd>${k('forward')}${k('left')}${k('back')}${k('right')}</kbd>`, 'Momentum Boost & Steer'],
      [`<kbd>${k('back')}</kbd>+<kbd>${k('boost')}</kbd>`, 'Air Brake'],
      [`<kbd>${k('boost')}</kbd>+<kbd>${k('left')}/${k('right')}</kbd>`, 'Sidestep on EVADE'],
      ['<kbd>LMB</kbd>', 'Slash or shoot · Hold to spin / fire'],
      [`<kbd>${k('spear')}</kbd>`, 'Fire / Detonate Thunder Spear'],
      [`<kbd>${k('command')}</kbd>`, 'Squad Order & Artillery'],
      [`<kbd>${k('reloadBlade')}</kbd> / <kbd>${k('reloadGas')}</kbd>`, 'Swap Blades / Gas Canister'],
      [`<kbd>${k('hookMode')}</kbd>`, 'Smart / Focus aim · Limbs & anchors'],
      [`<kbd>${k('viewToggle')}</kbd> / <kbd>${k('help')}</kbd>`, 'Camera View / Controls'],
      [`<kbd>${k('map')}</kbd>`, 'Tactical Map & Waypoint'],
      ['<kbd>LMB</kbd>', 'Face rock · Slash on PARRY'],
      [`<kbd>${k('interact')}</kbd>`, 'Wings / rescue cable / cannon'],
    ];
    if (pad) {
      const prompts = ['LT / RT','L3','A','LB + LS','LB + LS ↓','LB + LS ↔','X','↓','→','↑ / Y','B','←','VIEW','X','R3'];
      for (const [slot,key] of prompts.entries()) helpItems[slot][0]='<kbd>'+key+'</kbd>';
    }
    if (e.helpGrid) {
      e.helpGrid.innerHTML = helpItems.map(([keys, desc]) => `<div>${keys} ${ui(this.game,desc)}</div>`).join('');
    }
    const pauseBinds = $('pause-binds');
    if (pauseBinds) {
      pauseBinds.innerHTML = helpItems.slice(0, 8).map(([keys, desc]) => `<div>${keys} ${ui(this.game,desc)}</div>`).join('');
    }
  }

  setText(el, key, val) {
    if (el && this._prev[key] !== val) {
      this._prev[key] = val;
      el.textContent = hudText(this.game.prefs.language, key, val);
    }
  }

  setWidth(el, key, pct) {
    const v = Math.round(pct * 10) / 10;
    if (this._prev[key] !== v) {
      this._prev[key] = v;
      el.style.width = v + '%';
    }
  }

  show(v) { this.el.hud.classList.toggle('hidden', !v); }

  updateBoss() {
    const g = this.game, e = this.el;
    let boss = null;
    for (let i = 0; i < g.titans.length; i++) if (g.titans[i].alive && g.titans[i].isBoss) { boss = g.titans[i]; break; }
    if (g.mode === 'training' && boss && (g.engineers.trial?.index || g.player.pos.distanceTo(boss.nape.c)>60)) boss = null;
    e.bossbar.classList.toggle('hidden', !boss);
    if (!boss) return;
    this.setText(e.bossname, 'bossname', boss.label.toUpperCase());
    this.setWidth(e.bosshp, 'bosshp', (boss.hp / boss.napeHP) * 100);
    this.setWidth(e.bossarmor, 'bossarmor', boss.maxArmor ? (boss.armor / boss.maxArmor) * 100 : 0);
    const exposed = boss.state === 'kneel';
    const hits = Math.ceil(boss.hp / Math.round(boss.napeHP * BOSS_HIT_CAP));
    const state = boss.bell ? boss.status : boss.armor > 0
      ? g.engineers.trial?.bladesOnly ? 'NAPE ARMORED · SLASH AT SPEED' : `NAPE ARMORED · THUNDER SPEAR [${buttonName(g,'spear')}]`
      : boss.guardT > 0
        ? 'GUARDING — WAIT OR HIT AT 28+ m/s'
        : exposed
          ? `EXPOSED! ${hits} STRIKE${hits > 1 ? 'S' : ''} LEFT`
          : `${hits} NAPE STRIKE${hits > 1 ? 'S' : ''} LEFT`;
    const cast = boss.invocation;
    const casting = cast && cast.clock < cast.windup;
    e.bossbar.classList.toggle('casting', !!casting);
    if (casting) e.bossbar.style.setProperty('--cast', cast.clock / cast.windup);
    this.setText(e.bossstate, 'bossstate', casting ? cast.banner : state);
    e.bossstate.classList.toggle('open', exposed && boss.armor <= 0);
  }

  project(p, out = _proj) {
    _v.copy(p).project(this.game.cam.camera);
    out.x = (_v.x * 0.5 + 0.5) * innerWidth;
    out.y = (-_v.y * 0.5 + 0.5) * innerHeight;
    out.z = _v.z;
    return out;
  }

  pop(p, text, cls = '') {
    const o = this.project(p);
    if (o.z > 1) return;
    const d = document.createElement('div');
    d.className = 'p ' + cls;
    d.textContent = ui(this.game,text);
    d.style.left = o.x + 'px';
    d.style.top = o.y + 'px';
    this.el.pops.appendChild(d);
    setTimeout(() => d.remove(), 1050);
  }

  hitmarker(kind = 'hit') {
    const hm = this.el.hitmark;
    hm.className = '';
    void hm.offsetWidth;
    hm.className = kind;
    this.hitmarkT = kind === 'kill' ? 0.3 : 0.16;
  }

  radio(msg, dur = 4.2) {
    this.el.radio.textContent = ui(this.game,msg);
    this.el.radio.classList.remove('hidden');
    this.radioT = dur;
  }

  showUpgrades(choices) {
    if (!choices || !choices.length) {
      this.el.upgrades.classList.add('hidden');
      return;
    }
    this.el.upcards.innerHTML = choices
      .map((c, idx) => `<div class="up-card"><b><kbd>${idx+1}</kbd> ${ui(this.game,c.title)}</b><small>${ui(this.game,c.desc)}</small></div>`)
      .join('');
    this.el.upTimer.style.transform = 'scaleX(1)';
    this.el.upgrades.classList.remove('hidden');
  }

  // Keep pilot and room names as text even for events received from a relay.
  killFeed(who, target, combo = 0, joined = false) {
    const d = document.createElement('div');
    const id = this.game.prefs.language==='id';
    const author = document.createElement('b');
    author.textContent = who;
    const other = document.createElement('em');
    const verb = joined ? (id?' masuk ke ruang ':' joined room ') : (id?' menumbangkan ':' eliminated ');
    if (joined || !id) other.textContent = target;
    else {
      const i = target.lastIndexOf(' ');
      other.textContent = i<0 ? target : ui(this.game,target.slice(0,i)) + target.slice(i);
    }
    d.append(author, verb, other);
    if (combo >= 2) d.append(' · ' + combo + '×');
    this.el.killfeed.prepend(d);
    while (this.el.killfeed.children.length > 3) this.el.killfeed.lastChild.remove();
    setTimeout(() => d.remove(), 4300);
  }

  damageFrom(src) {
    const cam = this.game.cam, p = this.game.player.pos;
    const dx = src.x - p.x, dz = src.z - p.z;
    const ang = Math.atan2(dx * cam.rightFlat.x + dz * cam.rightFlat.z, dx * cam.forwardFlat.x + dz * cam.forwardFlat.z);
    const d = document.createElement('div');
    d.className = 'd';
    d.style.transform = `rotate(${ang}rad)`;
    d.innerHTML = '<i></i>';
    this.el.dmgdir.appendChild(d);
    setTimeout(() => d.remove(), 1050);
  }

  incomingRock() {
    const g = this.game, p = g.player, el = this.el.counter;
    let closest = null, seconds = Infinity;
    if (!p.dead) {
      for (const b of g.boulders) {
        if (g.cannon.mounted && (b.siege || g.engineers.batteries?.salvo.pending)) continue;
        const eta = approach(b,p);
        if (eta < seconds) { seconds = eta; closest = b; }
      }
    }
    const danger = !g.cannon.mounted && nearestStrike(g.world.col, g.titans, p);
    const shock=g.engineers.dispatch?.battery?.danger();
    const crystal = !g.cannon.mounted && (shock||g.shifters.forge.danger());
    const spireFirst = crystal && (!danger || -crystal.t <= danger.seconds);
    const deadline = spireFirst ? -crystal.t : danger?.seconds;
    el.classList.toggle('hidden', !closest && !danger && !crystal);
    if (deadline < seconds) {
      const key = (name) => formatKey(g.prefs.binds[name]);
      const ready = deadline <= EVADE.timing;
      if (!ready && g.mode === 'campaign' && !g.stats.evadeWarning) {
        g.audio.dialogue.say('sidestep');
        g.stats.evadeWarning = g.audio.dialogue.key === 'sidestep';
      }
      const binding = g.input.usingPad ? 'LB + STICK' : key('boost') + ' + ' + key('left') + '/' + key('right');
      const attack = shock ? (g.engineers.dispatch.warning || (g.prefs.language==='id'?'GELOMBANG':'SHOCKWAVE')) : spireFirst ? 'CRYSTAL' : danger.attacker.state === 'reach' ? 'GRAB' : danger.attacker.state.toUpperCase();
      this.setText(el.firstElementChild, 'incoming', ui(g, ready ? 'EVADE' : attack) + '  ·  ' + binding);
      el.classList.toggle('open', ready);
      el.lastElementChild.style.transform = 'scaleX(' + Math.max(.02, deadline/(spireFirst ? .9 : EVADE.warn)) + ')';
      return;
    }
    if (!closest) return;
    const facing = _v.subVectors(closest.pos,p.pos).normalize().dot(g.cam.forward) > COUNTER.arc;
    const ready = p.combatStyle !== 'pistols' && p.blade > 0 && !g.cannon.mounted && !p.grabbedBy;
    const parry = facing && ready && seconds <= .22;
    const label = parry ? g.input.usingPad?'PARRY  ·  X':'PARRY  ·  LMB' : !facing ? 'BOULDER  ·  TURN' :
      ready ? 'BOULDER  ·  GET READY' : 'BOULDER  ·  DODGE';
    el.classList.toggle('open', parry);
    this.setText(el.firstElementChild,'incoming',closest.source?.bell||closest.siege?label.replace('BOULDER','SHELL'):label);
    el.lastElementChild.style.transform = 'scaleX('+Math.max(.025,Math.min(1,seconds))+')';
  }

  updateThreats() {
    this.incomingRock();
    const g = this.game, p = g.player, e = this.el;
    let n = 0;
    if (!p.dead) {
      for (let i = 0; i < g.titans.length; i++) {
        const t = g.titans[i];
        if(g.engineers.batteries?.salvo.giant===t)continue;
        const th = t.threatInfo();
        if (!th) continue;
        const d = t.root.position.distanceTo(p.pos);
        const range = th.special ? 144 : th.kind==='broadside' ? 360 : th.kind === 'throw' ? 160 : th.kind === 'slam' ? 9 * t.s + 10 : th.kind === 'leap' ? 42 : 5.5 * t.s + 8;
        if (d > range) continue;
        let el = this.threatEls[n];
        if (!el) {
          el = document.createElement('div');
          el.innerHTML = '<i></i><span></span>';
          e.threats.appendChild(el);
          this.threatEls.push(el);
        }
        n++;
        const hot = th.active || th.windup > 0.72;
        const label = { hammer:g.prefs.language==='id'?'PUKULAN!':'HAMMER!', crystal: 'SPIRES!', call: 'ROAR!', vent: 'STEAM!', barrage: 'BARRAGE!', broadside:g.prefs.language==='id'?'MERIAM!':'BROADSIDE!',swipe: 'SWIPE!', slam: 'GROUND SLAM!', throw: 'BOULDER!', grab: 'GRAB!', lunge: 'CHARGE!', leap: 'LEAP!' }[th.kind] || 'INCOMING!';
        _v.copy(t.nape.c).project(g.cam.camera);
        const behind = _v.z > 1;
        let x = _v.x, y = _v.y;
        if (behind) { x = -x; y = -y; }
        if (!behind && Math.abs(x) < 0.88 && Math.abs(y) < 0.82) {
          // The intake effect and boss bar already describe the active
          // call. Retain the offscreen arrow and keep the eyes clear.
          const crown = g.engineers.winches?.race?.crown;
          if (th.kind === 'call' && crown?.cast?.caster === t && crown.root.visible) {
            n--;
            continue;
          }
          el.className = 'th' + (hot ? ' hot' : '');
          el.style.left = (x * 0.5 + 0.5) * innerWidth + 'px';
          el.style.top = (-y * 0.5 + 0.5) * innerHeight + 'px';
          el.style.transform = '';
          el.firstChild.style.transform = `scale(${1.8 - th.windup * 0.85})`;
        } else {
          const a = Math.atan2(y, x), k = 0.86 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)) * 1.1);
          el.className = 'edge' + (hot ? ' hot' : '');
          el.style.left = (Math.cos(a) * k * 0.5 + 0.5) * innerWidth + 'px';
          el.style.top = (-Math.sin(a) * k * 0.5 + 0.5) * innerHeight + 'px';
          el.style.transform = `rotate(${-a + Math.PI / 4}rad)`;
          el.firstChild.style.transform = '';
        }
        el.lastChild.textContent = ui(g,label);
        el.style.display = 'block';
      }
    }
    for (let i = n; i < this.threatEls.length; i++) this.threatEls[i].style.display = 'none';
  }

  updateObjective() {
    const g = this.game, eng = g.engineers, e = this.el, p = g.player;
    const beacon = eng.signals?.goal;
    const updraft=windMarker(g);
    e.objm.classList.toggle('wind',!!updraft);
    const race=eng.winches?.race;
    const op=race?.marked?race:eng.dispatch||eng.hunt||eng.rescue || eng.batteries || eng.winches;
    const lesson = g.story.school;
    const gate = lesson ? lesson.guide : (!eng.trial?.bladesOnly && eng.trial?.goal) || updraft || beacon || op?.goal;
    const show = (eng.activeConvoy || !!gate) && !p.dead;
    e.objm.classList.toggle('hidden', !show);
    if (!show) return;
    if (gate) _v.copy(gate);
    else _v.copy(eng.convoyPos).setY(5.5);
    const dist = Math.round(_v.distanceTo(p.pos));
    if (dist < (gate ? 9 : 14)) { e.objm.classList.add('hidden'); return; }
    _v.project(g.cam.camera);
    let x = _v.x, y = _v.y;
    if (_v.z > 1) { x = -x; y = -y; if (Math.abs(x) < 0.9 && Math.abs(y) < 0.82) y = -0.82; }
    const k = Math.max(1, Math.abs(x) / 0.88, Math.abs(y) / 0.78);
    let sx = ((x / k) * 0.5 + 0.5) * innerWidth;
    const sy = Math.min(innerHeight - 108, Math.max(96, (-(y / k) * 0.5 + 0.5) * innerHeight));
    if (sy > innerHeight - 150 && Math.abs(sx - innerWidth / 2) < 250) sx = innerWidth / 2 + (sx < innerWidth / 2 ? -250 : 250);
    // Keep longer prompts for winches and rescue cables fully readable
    // when the target projects onto a screen edge during a swing.
    const hint = eng.rescue?.cue(g) || race?.wheelHint(g);
    const gutter = Math.min(innerWidth*.29, hint ? 141 : 92);
    e.objm.style.left = Math.min(innerWidth-gutter,Math.max(gutter,sx)) + 'px';
    e.objm.style.top = (gate ? Math.max(96,sy - (race?.marked ? 92 : updraft ? 80:36)) : sy) + 'px';
    e.objm.classList.toggle('alert', !!(eng.pinned||eng.batteries?.priority?.danger));
    const id = g.prefs.language==='id';
    const origin = lesson ? (id?'SASARAN ':'TARGET ') :
      race?.marked ? (id?'GAPURA ':'GATE ')+(race.pilot.index+1)+' · ' :
      op?.goal ? ui(g,op.name).toUpperCase()+' · ' :
      updraft ? (id?'ARUS NAIK':'UPDRAFT')+' · ' :
      beacon ? (id?'SUAR '+ui(g,eng.signals.name).toUpperCase():eng.signals.name.toUpperCase()+' LIGHT')+' · ' :
      gate ? eng.ringsCleared===0 ? (id?'MULAI ':'START ') : (id?'GERBANG ':'GATE ')+(eng.ringsCleared+1)+' · ' :
      eng.pinned ? (id?'KONVOI TERKEPUNG ':'CONVOY PINNED ') : (id?'KONVOI ':'CONVOY ');
    this.setText(e.objtxt,'objtxt',origin+dist+'m');
    const climbing = beacon && !updraft && !p.run.target && !p.grabbedBy && (p.cand[0].eye || p.cand[1].eye || p.hooks.some(h=>h.eye));
    e.lineCue.classList.toggle('hidden', !climbing && !hint);
    if (hint) this.setText(e.lineCue, 'towerCue', hint);
    else if (climbing) {
      const binds=g.prefs.binds, pad=g.input.usingPad;
      const key=pad?'LT / RT':formatKey(binds.hookL)+' / '+formatKey(binds.hookR);
      const pull=pad?'A':formatKey(binds.reel);
      this.setText(e.lineCue,'towerCue',(id?'TAHAN ':'HOLD ')+key+' + '+pull);
    }
  }

  toast(text, dur = 1.6) {
    this.el.toast.innerHTML = ui(this.game,text);
    if (this.game.prefs.language==='id' && this.el.toast.childElementCount) {
      // Keep all markup and style from the existing game event. Translate
      // only recognised literal text nodes, never user-provided HTML.
      const walker=document.createTreeWalker(this.el.toast,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode()))node.data=ui(this.game,node.data);
    }
    this.el.toast.style.opacity = 1;
    this.toastT = dur;
  }

  flash(kind) {
    const swapKey = buttonName(this.game,'reloadBlade');
    const map = {
      'no-anchor': 'No anchor surface in range',
      blades: this.game.prefs.language==='id' ? `Bilah patah! Tekan [${swapKey}] untuk mengganti` : `Blades shattered! Press [${swapKey}] to swap`,
      swap: '',
      lowgas: 'LOW GAS PRESSURE',
    };
    if (map[kind]) this.toast(`<span style="font-size:18px">${map[kind]}</span>`, 0.9);
  }

  resupply(name) {
    if (this.resT <= 0) this.toast(`<span style="font-size:18px;color:#9effc4">${this.game.prefs.language==='id'?'BEKAL TERISI · ':'RESUPPLIED — '}${ui(this.game,name)}</span>`, 0.8);
    this.resT = 0.7;
  }

  hurt(d) { this.hurtT = Math.min(1, this.hurtT + d / 35 + 0.18); }

  combo(n) {
    if (n >= 2) {
      this.el.combo.textContent = `${n}× ${this.game.prefs.language==='id'?'KOMBO':'STREAK'}`;
      this.el.combo.style.opacity = 1;
      this.comboT = 3.2;
    }
  }

  reset() {
    this.toastT = 0; this.hurtT = 0; this.comboT = 0; this.resT = 0; this.radioT = 0; this.hitmarkT = 0;
    this._prev = {};
    const e = this.el;
    e.toast.style.opacity = 0; e.toast.innerHTML = '';
    e.hurt.style.opacity = 0;
    e.combo.style.opacity = 0; e.combo.textContent = '';
    e.hitmark.className = '';
    e.sight.classList.add('hidden');
    e.cross.classList.remove('emplaced');
    e.lock.style.display = 'none';
    e.link.classList.add('hidden');
    e.candL.classList.add('hidden');
    e.candR.classList.add('hidden');
    e.depot.classList.add('hidden');
    e.radio.classList.add('hidden');
    e.upgrades.classList.add('hidden');
    e.struggle.classList.add('hidden');
    e.help.classList.add('hidden');
    if (e.spearAlert) e.spearAlert.classList.add('hidden');
    if (e.rebound) e.rebound.classList.add('hidden');
    e.sling.classList.add('hidden');
    this.sail?.hide();
    if (e.spinbar) e.spinbar.classList.remove('on');
    e.pops.innerHTML = '';
    e.killfeed.innerHTML = '';
    e.dmgdir.innerHTML = '';
    e.counter.classList.add('hidden');
    for (const t of this.threatEls) t.style.display = 'none';
    e.objm.classList.add('hidden');
    e.lifeline.hidden=true;
    e.bossbar.classList.add('hidden');
    for (const m of this.marks) m.style.display = 'none';
  }

  drawRadar() {
    const g = this.game, p = g.player, eng = g.engineers, sq = g.squad;
    const ctx = this.rctx;
    const W = 128, C = W / 2, scale = (C - 9) / 270;
    ctx.clearRect(0, 0, W, W);
    const yaw = g.cam.yaw;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const toR = (wx, wz) => {
      const dx = wx - p.pos.x, dz = wz - p.pos.z;
      const rx = -(dx * cos - dz * sin) * scale;
      const ry = -(dx * sin + dz * cos) * scale;
      const r = Math.hypot(rx, ry);
      if (r > C - 7) {
        const k = (C - 7) / r;
        return [C + rx * k, C + ry * k, true];
      }
      return [C + rx, C + ry, false];
    };

    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(C, C, (C - 9) * 0.5, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = 'rgba(255,235,190,0.08)';
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.arc(C, C, C - 7, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(210,185,135,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let started = false;
    const zone=sector(g.engineers.dispatch?.railMode?'rail':g.arena), city=zone===CITY;
    const piers=g.world.ramparts.piers;
    const count=city?piers.length:56, gap=city?GAP_HALF:0, r=city?WALL_R:zone.radius;
    for (let i = 0; i <= count; i++) {
      const a = gap + (Math.PI * 2 - gap * 2) * i / count;
      if (city && i && !piers[i-1].standing) started=false;
      const [sx, sy, clipped] = toR(zone.x+Math.sin(a) * r, zone.z+Math.cos(a) * r);
      if (clipped) { started = false; continue; }
      if (!started) { ctx.moveTo(sx, sy); started = true; }
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    for (let i = 0; i < g.world.depots.length; i++) {
      const d = g.world.depots[i];
      if (!inSector(d.pos, g.arena)) continue;
      const [sx, sy] = toR(d.pos.x, d.pos.z);
      ctx.fillStyle = '#5dffaa';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
      ctx.restore();
    }

    if (eng?.mode === 'training') {
      if (eng.pacer?.visible) {
        const pt = eng.pacer.pos;
        const [sx, sy, clipped] = toR(pt.x, pt.z);
        if (!clipped) {
          ctx.fillStyle = eng.trial.opponent.best ? '#ce9bff' : '#7cfcff';
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
          ctx.fillRect(-3, -3, 6, 6); ctx.restore();
        }
      }
      for (let i = 0; i < eng.rings.length; i++) {
        const r = eng.rings[i];
        if (r.cleared) continue;
        const [sx, sy] = toR(r.pos.x, r.pos.z);
        ctx.strokeStyle = i === eng.ringsCleared ? '#ffce51' : '#5be4ff';
        ctx.lineWidth = i === eng.ringsCleared ? 3 : 1.4;
        ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (eng?.hunt?.goal || eng?.rescue?.goal || eng?.batteries) {
      const icon=(at,danger)=>{
        const [x,y]=toR(at.x,at.z);
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
        ctx.strokeStyle=danger?'#ff8059':'#ffda82';ctx.lineWidth=2;
        ctx.strokeRect(-3.8,-3.8,7.6,7.6);ctx.restore();
      };
      if(eng.hunt)icon(eng.hunt.goal,!!eng.hunt.foe?.alive);
      else if(eng.rescue)icon(eng.rescue.goal,false);
      else for (const post of eng.batteries.posts)if(post.hp)icon(post.pos,post.danger);
    } else if (eng?.signals?.goal) {
      const at = eng.signals.goal;
      const [x,y] = toR(at.x,at.z);
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI*.25);
      ctx.fillStyle='#ffd469';ctx.strokeStyle='#ffda82';ctx.lineWidth=1.3;
      ctx.fillRect(-2.5,-2.5,5,5);ctx.strokeRect(-5,-5,10,10);
      ctx.restore();
    } else if (eng?.wagon.visible) {
      if(eng.winches){
        for(const post of eng.winches.posts){
          const [x,y]=toR(post.point.x,post.point.z);
          ctx.strokeStyle=post.travel===1?'#56eed1':'#ffce51';
          ctx.lineWidth=1.5;
          ctx.beginPath();ctx.arc(x,y,3.6,0,Math.PI*2);ctx.stroke();
        }
      }
      const [sx, sy] = toR(eng.convoyPos.x, eng.convoyPos.z);
      ctx.fillStyle = eng.pinned ? '#ff4d3a' : '#ffd97a';
      ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
    }

    for (const peer of g.net.peers.values()) {
      if (!peer.ready || peer.dead || peer.age > 4) continue;
      const [sx, sy] = toR(peer.pos.x,peer.pos.z);
      ctx.fillStyle = g.net.dueling ? '#ff6345' : '#62e7ff';
      ctx.fillRect(sx-3,sy-3,6,6);
    }
    if(eng?.dispatch) {
      if(eng.dispatch.bellMode){
        for(const shelter of eng.dispatch.signals.posts){
          const [x,y,clip]=toR(shelter.point.x,shelter.point.z);
          if(clip)continue;
          ctx.fillStyle=shelter.travel<1?'#88d7fc':'#5add9f';
          ctx.fillRect(x-1.6,y-1.6,3.2,3.2);
        }
      }
      if(eng.dispatch.railMode){
        ctx.lineWidth=2.8;
        ctx.beginPath();
        for(const [i,car] of eng.dispatch.track.deck.entries()){
          const [sx,sy]=toR(car.x,car.z);
          if(!i)ctx.moveTo(sx,sy);
          else ctx.lineTo(sx,sy);
        }
        ctx.strokeStyle='#94f6ffb0';
        ctx.stroke();
      }
      const pos=eng.dispatch.deck;
      const [x,y]=toR(pos.x,pos.z);
      ctx.fillStyle='#76faff';
      ctx.fillRect(x-2.4,y-5,4.8,10);
    }
    if (sq && !eng?.dispatch) {
      for (let i = 0; i < sq.members.length; i++) {
        const m = sq.members[i];
        if (!m.model.root.visible) continue;
        const [sx, sy] = toR(m.pos.x, m.pos.z);
        ctx.fillStyle = m.downed?'#ffbf50':'#70d6ff';
        if(m.downed){ctx.fillRect(sx-4,sy-1.25,8,2.5);ctx.fillRect(sx-1.25,sy-4,2.5,8);}
        else{ctx.beginPath();ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);ctx.fill();}
      }
    }

    g.world.curfew.draw(ctx,toR);
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive) continue;
      const [sx, sy] = toR(t.root.position.x, t.root.position.z);
      if (t.isBoss) {
        ctx.fillStyle = '#ffe07d';
        ctx.beginPath(); ctx.arc(sx, sy, 4.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ff3b20';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        ctx.fillStyle = t.type === 'abnormal' || t.type === 'crawler' ? '#ff9f38' : t.type === 'tank' ? '#d96bff' : '#ff4c38';
        ctx.beginPath(); ctx.arc(sx, sy, t.type === 'tank' ? 3.8 : 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    for (let i = 0; i < g.boulders.length; i++) {
      const b = g.boulders[i];
      const [sx, sy] = toR(b.m.position.x, b.m.position.z);
      ctx.fillStyle = b.returned?'#54efff':b.siege||b.source?.bell?'#ff4721':'#ffb347';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(g.elapsed * 4);
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }

    if(g.atlas?.target){
      const {x,z}=g.atlas.target;
      const [sx,sy]=toR(x,z);
      ctx.beginPath();ctx.arc(sx,sy,4.4,0,2*Math.PI);ctx.strokeStyle='#dbc4ff';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(C, C - 4.5);
    ctx.lineTo(C + 3.5, C + 3.5);
    ctx.lineTo(C, C + 1.5);
    ctx.lineTo(C - 3.5, C + 3.5);
    ctx.closePath();
    ctx.fill();
  }

  // Use wall time and count displayed frames, even if combat is in slow motion
  // or running several physics steps per render.
  performance(raw, renderer) {
    const fps = this.el.fps;
    if (!fps || fps.classList.contains('hidden') || raw <= 0) return;
    const sample=this.stats.record(raw);
    if (!sample) return;
    const { calls, triangles } = renderer.info.render;
    const { width, height } = renderer.domElement;
    const gpu = this.game.gpuTimer.seconds;
    const low = sample.low === null ? '' : '  ·  1% LOW ' + sample.low;
    fps.textContent = [
      sample.fps+' FPS'+low, sample.ms+' MS'+(gpu ? '  ·  GPU '+(gpu*1000).toFixed(1)+' MS' : ''), width+'×'+height,
      calls+' DRAWS', Math.round(triangles/1000)+'K TRI'
    ].join('  ·  ');
  }

  update(dt) {
    const g = this.game, p = g.player, eng = g.engineers, sq = g.squad, e = this.el;
    const b = g.prefs?.binds || {};
    const hpInt = Math.max(0, Math.round(p.hp));
    this.setWidth(e.hpb, 'hpb', hpInt);
    this.setText(e.hpnum, 'hpnum', String(hpInt));
    const wound = !p.dead && strongest(p.injuries);
    e.injury.classList.toggle('hidden', !wound);
    if(wound) {
      const penalty = wound === 'chest' ? ' ↑' : ' ↓';
      this.setText(e.injury.firstElementChild, 'injury', ui(g,TRAUMA[wound].label) + penalty);
      this.setWidth(e.injury.lastElementChild, 'recovery', Math.round(100*p.injuries[wound]));
    }
    this.setText(e.viewbadge, 'vbadge', g.cam.fp ? '1ST' : '3RD');

    this.setWidth(e.gasb, 'gasb', Math.max(0, Math.round(p.gas)));
    const isGun = p.combatStyle === 'pistols';
    this.setText(e.weaponType, 'weaponType', isGun ? 'AMMO' : 'BLADE');
    if (isGun && p.pistols) {
      this.setWidth(e.bladeb, 'bladeb', Math.round((p.pistols.ammo / p.pistols.maxAmmo) * 100));
      this.setText(e.bladenum, 'bladenum', p.pistols.reloadT > 0 ? p.pistols.reloadT.toFixed(1) + 's' : `${p.pistols.ammo}/${p.pistols.maxAmmo}`);
      for (let i = 0; i < 8; i++) e.bladepips.children[i].classList.toggle('on', i < p.pistols.reserveMags);
      e.bladePod.classList.toggle('low', p.pistols.ammo <= 3);
    } else {
      this.setWidth(e.bladeb, 'bladeb', Math.max(0, Math.round(p.blade)));
      this.setText(e.bladenum, 'bladenum', String(Math.round(p.blade)));
      for (let i = 0; i < 8; i++) e.bladepips.children[i].classList.toggle('on', i < p.bladeSets);
      e.bladePod.classList.toggle('low', p.blade < 22);
    }
    const pump = p.gasCylinders === 1 && g.campaignRules?.reserve > p.gas && p.gasReload <= 0 && !p.dead;
    e.gasPod.classList.toggle('reserve', pump);
    if (pump) e.gasPod.dataset.hint = p.grounded && p.speed < 9 && !p.hooked && p.hurtAgo >= 2 && !p.gasOn
      ? (g.prefs.language==='id'?'MENGISI GAS':'PUMPING GAS')
      : (g.prefs.language==='id'?'MENDARAT & DIAM':'LAND & REST');
    this.setText(e.gasnum, 'gasnum', p.gasReload > 0 ? p.gasReload.toFixed(1) + 's' : String(Math.round(p.gas)));
    for (let i = 0; i < 6; i++) e.gaspips.children[i].classList.toggle('on', i < p.gasCylinders);
    e.gasPod.classList.toggle('low', p.gas < 20);
    this.setText(e.spd, 'spd', String(Math.round(p.speed)));

    const maxSp = p.maxSpears;
    this.setText(e.spearcount, 'spcnt', `${p.spears}/${maxSp}`);
    const shot = p.armedSpear;
    const activeShot = !!shot && !p.grabbedBy && !p.dead && !g.cannon.mounted;
    const nearCannon = !activeShot && !!g.cannon?.nearCannon && !sq?.casualty();
    const mountedCannon = !activeShot && !!g.cannon?.mounted;
    e.spearMini.classList.toggle('active', activeShot);
    e.spearMini.classList.toggle('hidden',!!eng?.trial?.bladesOnly || !!g.story.school);
    e.spearAlert.classList.toggle('cannon',nearCannon||mountedCannon);
    e.spearAlert.classList.toggle('hidden', !activeShot && !nearCannon && !mountedCannon);
    if (activeShot) {
      this.setText(e.spearKeyAlert, 'spkey', buttonName(g,'spear'));
      this.setText(e.spearhint, 'sphint', shot.fuse > 0 ? `DETONATE  ·  ${shot.fuse.toFixed(2)}s` : 'AIRBURST  ·  DETONATE');
    } else if (mountedCannon && g.cannon.spring.remaining > 0) {
      this.setText(e.spearKeyAlert,'spkey', buttonName(g,'reel'));
      this.setText(e.spearhint,'sphint',(g.prefs.language==='id'?'LONTARKAN DIRI':'RECOIL LAUNCH') + '  ·  ' + g.cannon.spring.remaining.toFixed(1)+'s');
    } else if (mountedCannon) {
      this.setText(e.spearKeyAlert, 'spkey', buttonName(g,'interact'));
      this.setText(e.spearhint, 'sphint', g.cannon.reloadT > 0 ? `RELOADING CANNON (${g.cannon.reloadT.toFixed(1)}s)` : g.input.usingPad ?
        (g.prefs.comfort ? 'DISMOUNT   ·   X FIRE' : 'DISMOUNT   ·   X FIRE   ·   LT ZOOM') :
        g.prefs.comfort ? 'DISMOUNT   ·   LMB FIRE' : 'DISMOUNT   ·   LMB FIRE   ·   RMB ZOOM');
    } else if (nearCannon) {
      this.setText(e.spearKeyAlert, 'spkey', buttonName(g,'interact'));
      this.setText(e.spearhint, 'sphint', 'MAN GARRISON CANNON');
    }
    showLifeline(g,e.lifeline,!eng.dispatch&&!eng.trial&&!g.net.active);

    const trial = eng?.trial;
    const retryKey = trial && (g.input.usingPad?'R3':formatKey(b.retryTrial));
    e.trial.classList.toggle('hidden', !trial);
    e.squadBox.classList.toggle('hidden', !!eng.dispatch || !!trial || !sq || g.net.active || !!g.story.school);
    const rival = !!trial && !trial.bladesOnly;
    e.gap.classList.toggle('hidden', !rival);
    if (rival) {
      const best = trial.opponent?.best;
      e.gap.classList.toggle('best', !!best);
      e.gap.classList.toggle('solo', !trial.opponent);
      const ahead = trial.delta != null && trial.delta <= 0;
      e.gap.classList.toggle('ahead', ahead);
      e.gap.classList.toggle('neutral', trial.delta == null);
      this.setText(e.rival, 'rival', !trial.opponent ? 'GHOST OFF' : best ? 'MY BEST' : 'GOLD PACE');
      this.setText(e.delta, 'delta', trial.delta == null ? '[' + buttonName(g,'pacer') + ']' :
        (ahead ? '−' : '+') + Math.abs(trial.delta).toFixed(2) + 's');
    }
    if (trial?.kind==='duel'){
      const phase=trial.finished ? trial.medal:trial.started?'DUEL':'READY';
      this.setText(e.trialLabel,'trialLabel',phase+'  ·  CUTS ×'+trial.crosses);
      this.setText(e.trialTime,'trialTime',clockTime(trial.result?.score ?? trial.time));
      this.setText(e.trialBest,'trialBest',clockTime(trial.record?.score));
      this.setText(e.trialRetry,'trialRetry',`[${retryKey}] Retry  ·  Gold ${trial.route.gold}s`);
    } else if (trial?.kind==='nape') {
      const phase=trial.finished ? trial.medal : trial.started ? 'NAPE RUN' : 'READY';
      this.setText(e.trialLabel,'trialLabel',phase+'  ·  '+trial.index+'/5');
      this.setText(e.trialTime,'trialTime',clockTime(trial.result?.score ?? trial.time));
      this.setText(e.trialBest,'trialBest',clockTime(trial.record?.score));
      this.setText(e.trialRetry,'trialRetry',`[${retryKey}] Retry   ·   Chain ×${p.run.best}   ·   ${p.run.perfects} perfect`);
    } else if (trial) {
      const label=trial.finished ? trial.medal : trial.index ? 'IN FLIGHT' : 'READY';
      this.setText(e.trialLabel, 'trialLabel',label+'  ·  '+trial.index+'/'+trial.points.length);
      this.setText(e.trialTime,'trialTime',clockTime(trial.time));
      this.setText(e.trialBest,'trialBest',clockTime(trial.record?.time));
      this.setText(e.trialRetry,'trialRetry',`[${retryKey}]  Restart   ·   Gold ${trial.route.gold}s`);
    } else if (sq && !eng.dispatch) {
      const cd = sq.cmdCD;
      const hasTgt = cd<=0 && !!sq.orderTarget();
      e.flareRow.classList.toggle('cd', cd > 0);
      e.flareRow.classList.toggle('attack', cd <= 0 && hasTgt);
      this.setText(
        e.flaretxt,
        'flare',
        cd > 0
          ? `ORDER READY (${Math.ceil(cd)}s)`
          : hasTgt
            ? 'FOCUS FIRE & ARTILLERY'
            : 'RALLY & RESUPPLY',
      );
      for (let i = 0; i < 3; i++) {
        const m = sq.members[i];
        const rowEl = e.sqRows[i];
        if (m && rowEl) {
          this.setText(rowEl, 'sq' + i, m.status);
          const chip=rowEl.parentNode;
          const hp=Math.ceil(m.hp);
          if(chip.dataset.hp!==String(hp)){
            chip.dataset.hp=String(hp);
            chip.style.setProperty('--hp',hp+'%');
          }
          chip.classList.toggle('down',m.downed);
          rowEl.classList.toggle('atk', m.status === 'FOCUS FIRE' || m.status === 'ENGAGING' || m.status === 'RESCUING' || m.status === 'FLANKING');
        }
      }
    }

    if (eng) {
      const showTac = g.mode !== 'training' && g.story.allowWaves();
      e.tacbars.classList.toggle('hidden', !showTac);
      if (showTac) {
        const post=eng.dispatch;
        this.setText(e.distWrap.firstElementChild,'dlabel',post?.bellMode?(post.id?'BUKIT':'HILL'):post?.railMode?(post.id?'KERETA':'TRAIN'):post?'ORIEL':'DISTRICT');
        const dp = Math.round(eng.districtHP);
        this.setWidth(e.distb, 'distb', dp);
        e.distBar.classList.toggle('warn', dp < 45);
        this.setText(e.distpct, 'dpct', dp + '%');
        e.engWrap.classList.toggle('hidden', eng.mode !== 'campaign' && !post);
        if (post) {
          const progress=Math.round(post.progress*100);
          this.setText(e.englbl,'elbl',post.bellMode?(post.id?'KUNCI':'LOCKS'):post.id?'RUTE':'ROUTE');
          this.setWidth(e.engb,'engb',progress);
          e.engBar.classList.toggle('pinned',false);
          this.setText(e.engpct,'epct',progress+'%');
        } else if (eng.mode === 'campaign') {
          const atGate = eng.atGate;
          this.setText(e.englbl, 'elbl', eng.pinned ? 'PINNED' : atGate ? eng.winches&&!eng.winches.ready&&eng.sealProgress>=eng.winches.cap ? 'PULL WINCH' : 'SEALING' : 'CONVOY');
          const pct = atGate ? Math.round(eng.sealProgress * 100) : Math.round(((eng.convoyPos.z - 52) / (eng.convoyTargetZ - 52)) * 100);
          this.setWidth(e.engb, 'engb', pct);
          e.engBar.classList.toggle('pinned', eng.pinned);
          this.setText(e.engpct, 'epct', pct + '%');
        }
      }
    }

    const focus = p.hookMode === 'focus';
    this.setText(e.hmode, 'hmode', `${ui(g,focus ? 'FOCUS' : 'SMART')} [${buttonName(g,'hookMode')}]`);
    e.hmode.classList.toggle('focus', focus);
    e.hmode.classList.toggle('auto', !focus);

    if (e.spinbar && e.spinfill) {
      const ch = Math.min(1, p.charge || 0);
      const showSpin = ch > 0.05 && !p.grounded && !p.dead;
      e.spinbar.classList.toggle('on', showSpin);
      e.spinbar.classList.toggle('ready', ch >= 0.4);
      if (showSpin) e.spinfill.style.width = ch * 100 + '%';
    }
    if (e.rebound) e.rebound.classList.toggle('hidden', !((p.impactT || 0) > 0 && !p.dead));
    const sling = p.slingHand;
    const launched = p.slingAnim > 0 && !p.hooked && !p.grounded;
    const showLaunch = (sling || launched) && !p.dead && !p.run.target && !p.grabbedBy &&
      p.impactT <= 0 && !p.canExecute && p.charge < .05 && !mountedCannon;
    e.sling.classList.toggle('hidden', !showLaunch);
    if (showLaunch) {
      const pad = g.input.padActions;
      let key = g.input.mouse.r ? 'RMB' : '';
      for (const [action, trigger] of [['hookL', 'LT'], ['hookR', 'RT']]) {
        if (g.input.action(action)) key += (key ? ' + ' : '') + (pad.has(action) ? trigger : formatKey(b[action]));
      }
      const perfect = launched ? p.slingGold : sling.swing.gold > 0;
      const label = launched ? ui(g,perfect ? 'PERFECT SLING' : 'SLINGSHOT') + '  +' + Math.round(p.slingDelta) + ' m/s' :
        ui(g,'RELEASE')+'  ' + key;
      this.setText(e.slingText, 'sling', label);
      e.sling.classList.toggle('gold', perfect);
      e.sling.classList.toggle('launched', launched);
      const t = launched ? p.slingAnim / .48 : perfect ? sling.swing.gold / SLING.window : sling.swing.charge;
      e.slingMeter.style.transform = 'scaleX(' + t.toFixed(3) + ')';
    }

    for (let i = 0; i < 2; i++) {
      const h = p.hooks[i];
      const on = h.state === 'fly' || h.state === 'attached';
      (i ? e.hr : e.hl).classList.toggle('on', on);
      e.hk[i].classList.toggle('on', on);
      const cEl = i === 0 ? e.candL : e.candR;
      const cand = p.cand[i];
      const nape = (cand.lockOwner || cand.collider?.owner);
      if (!on && cand.ok && !p.dead && !focus && !p.run.target && (!nape || nape !== p.lock)) {
        const o = this.project(cand.point);
        if (o.z < 1 && o.x > 24 && o.x < innerWidth - 24 && o.y > 24 && o.y < innerHeight - 24) {
          cEl.classList.remove('hidden');
          cEl.classList.toggle('iron',!!cand.eye);
          cEl.classList.toggle('flesh', cand.surface === 'flesh' || !!cand.collider?.owner);
          cEl.style.left = o.x + 'px';
          cEl.style.top = o.y + 'px';
        } else cEl.classList.add('hidden');
      } else cEl.classList.add('hidden');
    }

    e.cross.classList.toggle('emplaced',mountedCannon);
    e.sight.classList.toggle('hidden',!mountedCannon);
    if(mountedCannon) {
      const {trajectory,target,reloadT}=g.cannon;
      // Project only after camera.update. The first mounted frame can arrive
      // before WebGLRenderer has refreshed camera.matrixWorld.
      g.cam.camera.updateMatrixWorld();
      const marker=this.project(trajectory.pos);
      const threat=!!trajectory.impact.collider?.owner?.alive;
      const valid=target && marker.z<1 && marker.z>0;
      e.sight.classList.toggle('enemy',valid&&threat);
      e.sight.classList.toggle('miss',!valid);
      e.sight.classList.toggle('loaded',reloadT<=0);
      e.impact.style.left=(valid?marker.x:innerWidth*.5)+'px';
      e.impact.style.top=(valid?marker.y:innerHeight*.5+34)+'px';
      this.setText(e.shellInfo,'shellInfo',valid ? Math.round(trajectory.distance)+' m   ·   '+trajectory.age.toFixed(2)+' s' : 'OUT OF RANGE');
    }
    const salvo = g.engineers.batteries?.salvo;
    e.sight.classList.toggle('guide',!!(mountedCannon&&salvo?.active&&salvo.time>0&&salvo.clear));
    siegeHud(this);
    const aim = p.aim;
    const manual = p.precision && !mountedCannon && !p.dead;
    const part = manual ? aim?.collider : p.nearPart;
    const zone = !p.dead && !p.run.target && !mountedCannon
      ? aim?.collider?.curfew ? g.world.curfew.hint : bodyLabel(part)
      : '';
    const aimed = manual && !p.run.target;
    e.cross.classList.toggle('precision', aimed);
    e.pinpoint.classList.toggle('hidden', !zone && !aimed);
    if(zone || aimed) {
      const prompt = zone || 'FREE AIM';
      this.setText(e.pinpoint, 'pinpoint', prompt);
      e.pinpoint.classList.toggle('lit', !!zone && zone !== 'TORSO' && zone !== 'DISABLED');
    }
    e.cross.classList.toggle('ok', !!aim);
    e.cross.classList.toggle('flesh', !!(aim && aim.collider && aim.collider.owner));
    this.setText(e.range, 'range', !p.run.target && !p.lock && aim ? Math.round(aim.t) + 'm' : '');

    if (this.hitmarkT > 0) {
      this.hitmarkT -= dt;
      if (this.hitmarkT <= 0) e.hitmark.className = '';
    }

    const run = p.run;
    const follow=run.opening?.alive && !!p.blade;
    const link=follow ? run.opening:run.next;
    const next = link?.alive && !run.target && !p.dead && !p.grabbedBy && !mountedCannon ? link : null;
    e.link.classList.toggle('hidden', !next);
    if (next) {
      const marker = this.project(next.nape.c);
      e.link.classList.toggle('counter-cut',!!follow);
      let dx=marker.x-innerWidth*.5, dy=marker.y-innerHeight*.5;
      if (marker.z>1) { dx=-dx; dy=-dy; }
      let scale=Math.min(1,(innerWidth*.5-108)/Math.max(1,Math.abs(dx)),(innerHeight*.28)/Math.max(1,Math.abs(dy)));
      if (marker.z>1) scale=Math.min((innerWidth*.5-108)/Math.max(1,Math.abs(dx)),(innerHeight*.28)/Math.max(1,Math.abs(dy)));
      const edge=marker.z>1 || scale<1;
      e.link.style.transform=`translate(${innerWidth*.5+dx*scale}px,${innerHeight*.5+dy*scale}px)`;
      e.link.style.setProperty('--left', String(follow ? run.returnT/ORBIT.returnWindow : run.time/ORBIT.linkWindow));
      e.link.classList.toggle('edge-link',edge);
      e.link.style.setProperty('--angle', Math.atan2(dy,dx)+'rad');
      const move=follow ? ui(g,'CROSS CUT') : (g.prefs.language==='id'?'KOMBO ×':'CHAIN ×')+(run.chain+1);
      const key=g.input.usingPad ? 'L3' : formatKey(b.orbit);
      this.setText(e.linkText,'linkText',`[${key}] ${move}  ·  ${Math.round(p.pos.distanceTo(next.nape.c))} m`);
    }
    if (p.lock && p.lock !== next && !p.dead && !mountedCannon && !aimed && !p.nearPart) {
      const o = this.project(p.lock.nape.c);
      if (o.z < 1) {
        e.lock.style.display = 'block';
        e.lock.style.left = o.x + 'px';
        e.lock.style.top = o.y + 'px';
        const armored = p.lock.armor > 0;
        e.lock.classList.toggle('armored', armored);
        this.setWidth(e.lockhp, 'lockhp', Math.max(0, (p.lock.hp / p.lock.napeHP) * 100));
        this.setWidth(e.lockarmor, 'lockarmor', p.lock.maxArmor ? (p.lock.armor / p.lock.maxArmor) * 100 : 0);
        const guarded = p.lock.guardT > 0;
        const active=!!run.target;
        const exposed=bladeAccess(p.lock,p.pos);
        const orbitKey=g.input.usingPad ? 'L3' : formatKey(b.orbit);
        const inReach=p.pos.distanceToSquared(p.lock.nape.c) <= ORBIT.reach**2;
        e.lock.classList.toggle('bank',active);
        e.lock.classList.toggle('sweet',run.sweet);
        if (active) {
          e.arc.style.setProperty('--travel',Math.round((1+run.rear)*50)+'%');
          e.arc.style.transform=run.side<0?'scaleX(-1)':'';
        }
        const weak = p.canExecute && !p.execLethal && !p.lock.isBoss;
        const attack=g.input.usingPad || g.input.padSlash ? '[X]':'[LMB]';
        e.lock.classList.toggle('exec', !armored && p.canExecute && !weak && (!active || run.ready));
        e.lock.classList.toggle('weak', !armored && weak);
        this.setText(
          e.locktxt,
          'locktxt',
          p.execLungeT>0 && p.execTarget===p.lock ? (run.sweep ? 'CROSS CUT' : 'STRIKE') :
          p.lock.bell && armored && active ? '['+(g.input.usingPad?'A':formatKey(b.reel))+'] '+(p.lock.bell.id?'TARIK':'PULL')+' '+Math.round(100*p.lock.ratio)+'%' :
          p.lock.bell && armored ? '['+orbitKey+'] '+(p.lock.bell.id?'KAIT PASAK':'HOOK PIN') :
          p.lock.bell && isGun && exposed ? attack+(p.lock.bell.id?' TEMBAK':' SHOOT') :
          run.returning && !run.ready ? 'REVERSE' :
          run.returning && run.ready ? attack+' CROSS CUT' :
          active && !run.ready ? (run.side>0?'ORBIT   ››':'‹‹   ORBIT') :
          armored ? (active && !isGun && p.speed>19 ? attack+' BREAK ARMOR' : trial?.bladesOnly ? `[${orbitKey}] FLANK` : `ARMOR [${buttonName(g,'spear')}]`) :
          guarded && p.speed<19 ? 'GUARDED' :
          isGun ? exposed ? attack+' NAPE' : inReach ? `[${orbitKey}] FLANK` : 'NAPE' :
          !p.canExecute ? inReach && p.blade<=0 ? `[${buttonName(g,'reloadBlade')}] BLADES` :
            inReach ? `[${orbitKey}] ORBIT` : 'NAPE' :
          weak ? `NEED ${p.execNeedSpeed} m/s` :
          p.lock.isBoss && !p.execLethal ? attack+' STRIKE!' : run.sweet ? attack+' PERFECT CUT' : attack+' EXECUTE!',
        );
      } else e.lock.style.display = 'none';
    } else e.lock.style.display = 'none';

    let aliveCount = 0;
    for (let i = 0; i < g.titans.length; i++) if (g.titans[i].alive) aliveCount++;
    while (this.marks.length < aliveCount) {
      const d = document.createElement('div');
      d.className = 'm';
      d.innerHTML = '<i></i>';
      e.marks.appendChild(d);
      this.marks.push(d);
    }
    let mIdx = 0;
    for (let i = 0; i < g.titans.length; i++) {
      const t = g.titans[i];
      if (!t.alive || t === next) continue;
      const m = this.marks[mIdx++];
      _v.copy(t.nape.c).project(g.cam.camera);
      const behind = _v.z > 1;
      let x = _v.x, y = _v.y;
      if (behind) { x = -x; y = -y; }
      const off = behind || Math.abs(x) > 0.94 || Math.abs(y) > 0.88;
      if (!off) { m.style.display = 'none'; continue; }
      const a = Math.atan2(y, x), k = 0.88 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)) * 1.1);
      const sx = (Math.cos(a) * k * 0.5 + 0.5) * innerWidth;
      const sy = Math.max(165, Math.min(innerHeight - 105, (-Math.sin(a) * k * 0.5 + 0.5) * innerHeight));
      m.className = 'm' + (t.isBoss ? ' boss' : t.type === 'abnormal' || t.type === 'crawler' ? ' abn' : '');
      m.style.display = 'block';
      m.style.left = sx + 'px';
      m.style.top = sy + 'px';
      m.style.transform = `rotate(${-a + Math.PI / 4}rad)`;
    }
    for (let i = mIdx; i < this.marks.length; i++) this.marks[i].style.display = 'none';

    const nd = p.gas < 28 && !p.dead ? g.world.nearestDepot(p.pos) : null;
    e.depot.classList.toggle('hidden', !!trial || !nd || !nd.depot || nd.dist < 8);
    if (nd && nd.depot && nd.dist >= 8) {
      _v.copy(nd.depot.pos).project(g.cam.camera);
      let x = _v.x, y = _v.y;
      if (_v.z > 1) { x = -x; y = -y; if (Math.abs(x) < 0.9 && Math.abs(y) < 0.82) y = -0.82; }
      const k = Math.max(1, Math.abs(x) / 0.88, Math.abs(y) / 0.78);
      let sx = ((x / k) * 0.5 + 0.5) * innerWidth;
      const sy = Math.min(innerHeight - 108, Math.max(96, (-(y / k) * 0.5 + 0.5) * innerHeight));
      if (sy > innerHeight - 150 && Math.abs(sx - innerWidth / 2) < 240) sx = innerWidth / 2 + (sx < innerWidth / 2 ? -240 : 240);
      e.depot.style.left = sx + 'px';
      e.depot.style.top = sy + 'px';
      this.setText(e.depot.lastChild, 'depot', 'DEPOT ' + Math.round(nd.dist) + 'm');
    }

    if (g.pendingUpgrades) e.upTimer.style.transform = 'scaleX(' + Math.min(1, Math.max(0,g.waveT/12)) + ')';
    const queued = g.spawnQueue.length;
    const intermission = g.mode !== 'training' && g.wave > 0 && !aliveCount && !queued && !(g.mode === 'campaign' && g.wave >= g.maxWave) && g.story.allowWaves();
    this.setText(
      e.left,
      'left',
      g.story.school ? '' : g.net.active ? g.net.roomCode+'  ·  '+(g.net.peers.size+1)+ui(g,' ONLINE')+ (g.net.dueling ? '' : '  ·  '+aliveCount+ui(g,' TARGETS LEFT'))
        : g.mode === 'training'
        ? (trial?.finished ? 'RUN COMPLETE' : '')
        : eng?.dispatch ? eng.dispatch.status
        : eng?.rescue?.pending && !aliveCount && !queued
          ? eng.rescue.carrying ? 'RETURN TO HQ' : 'PICK UP THE COURIER'
        : eng?.signals?.pending && !aliveCount && !queued
          ? 'SKIES CLEAR · LIGHT THE '+eng.signals.name.toUpperCase()+' TOWER'
          : intermission
          ? `NEXT WAVE IN ${Math.max(0, Math.ceil(g.waveT))}s${g.pendingUpgrades ? ' · AUTO-EQUIP SLOT 1' : ''}`
          : aliveCount || queued
            ? `${aliveCount} TITANS ACTIVE${queued ? ` · ${queued} INBOUND` : ''}`
            : '',
    );
    this.setText(e.kills, 'kills', String(g.kills));
    e.struggle.classList.toggle('hidden', !p.grabbedBy);
    if (p.grabbedBy) e.strb.style.width = Math.min(100, p.struggle * 100) + '%';

    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) e.toast.style.opacity = 0; }
    if (this.radioT > 0) { this.radioT -= dt; if (this.radioT <= 0) e.radio.classList.add('hidden'); }
    this.resT -= dt;
    this.hurtT = Math.max(0, this.hurtT - dt * 0.85);
    e.hurt.style.opacity = Math.max(this.hurtT, p.hp < 30 ? 0.32 + Math.sin(g.elapsed * 6) * 0.14 : 0);
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) e.combo.style.opacity = 0; }

    this.updateThreats();
    this.updateObjective();
    this.sail??=new Clinometer();
    this.sail.update(g);
    this.updateBoss();
    g.atlas?.update();
    this.drawRadar();
  }
}
