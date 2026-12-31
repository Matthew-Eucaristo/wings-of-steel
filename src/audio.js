import { Dialogue } from './dialogue.js';
import { Soundscape } from './soundscape.js';
import { Vector3 } from 'three';
import { createRayHit } from './collision.js';
import { flightBed } from './mix.js';
import { clamp } from './util.js';

const ray = createRayHit();
const toSound = new Vector3();
const scenery = { dynamics: false };

export class Audio {
  constructor(game) {
    this.game = game;
    this.ctx = null;
    this.enabled = true;
    this.musicOn = true;
    this.masterVol = 0.8;
    this.musicVol = 0.65;
    this.sfxVol = 0.9;
    this.voiceVol = 0.9;
    this.muted = false;
    this.dialogue = new Dialogue(this, document.getElementById('subtitles'));
  }
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.masterVol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -11;
    comp.knee.value = 12;
    comp.attack.value = 0.002;
    comp.release.value = 0.16;
    comp.ratio.value = 6;
    this.effects = ctx.createGain();
    this.effects.gain.value = this.sfxVol;
    this.effects.connect(this.master);
    this.voice = ctx.createGain();
    this.voice.gain.value = this.voiceVol;
    this.voice.connect(this.master);
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(2.4);
    this.verbGain = ctx.createGain();
    this.verbGain.gain.value = 0.32;
    this.verb.connect(this.verbGain);
    this.verbGain.connect(this.effects);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      b[i] = last * 3.5;
    }
    this.wind = this.loop(this.noise, 'bandpass', 600, 0.6);
    this.gasL = this.loop(this.noise, 'bandpass', 1940, 0.94);
    this.thrust = this.loop(this.brown, 'lowpass', 570, 0.4);
    this.winchL = this.loop(this.noise, 'bandpass', 1800, 7.5);
    this.spinL = this.loop(this.noise, 'bandpass', 900, 4);
    this.samples = new Soundscape(this);
  }
  setVolume(v) {
    this.masterVol = clamp(v, 0, 1);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, this.ctx.currentTime, 0.04);
  }
  setMusicVolume(v) {
    this.musicVol = clamp(v, 0, 1);
  }
  setSfxVolume(v) {
    this.sfxVol = clamp(v, 0, 1);
    this.effects?.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.03);
  }
  setVoiceVolume(v) {
    this.voiceVol = clamp(v, 0, 1);
    this.voice?.gain.setTargetAtTime(this.voiceVol, this.ctx.currentTime, 0.03);
  }
  impulse(sec) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }
  loop(buf, type, freq, q) {
    const ctx = this.ctx, src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.effects); src.start();
    return { src, f, g };
  }
  out(pos, vol = 1, verb = 0.2, ref = 30) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let v = vol, pan = 0, blocked = false;
    if (pos) {
      const cam = this.game.cam;
      const dx = pos.x - cam.camera.position.x, dy = pos.y - cam.camera.position.y, dz = pos.z - cam.camera.position.z;
      const d = Math.hypot(dx, dy, dz);
      // Sample once at the instant of a one-shot. Do not muffle an impact
      // against the face of its own building, or behind a moving character.
      if (d > 4) {
        toSound.set(dx / d, dy / d, dz / d);
        blocked = !!this.game.world.col.raycast(cam.camera.position, toSound, d - 0.72, scenery, ray);
      }
      v *= ref / (ref + d);
      pan = clamp((dx * cam.right.x + dz * cam.right.z) / (d + 1), -1, 1) * 0.8;
    }
    g.gain.value = v;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    if (blocked) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1050;
      filter.Q.value = 0;
      g.gain.value *= 0.56;
      p.pan.value *= 0.6;
      g.connect(filter);
      filter.connect(p);
      verb *= 1.6;
    } else g.connect(p);
    p.connect(this.effects);
    if (verb > 0) {
      const s = ctx.createGain(); s.gain.value = verb;
      p.connect(s); s.connect(this.verb);
    }
    return g;
  }
  burst(dest, { buf, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, dur = 0.3, att = 0.005, vol = 1, rate = 1, delay = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = buf || this.noise; src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.2);
    src.stop(t + dur + 0.05);
  }
  tone(dest, { type = 'sine', f0 = 440, f1 = f0, dur = 0.2, vol = 0.3, att = 0.005, delay = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  ok() { return !!(this.ctx && this.enabled && this.ctx.state === 'running'); }

  hookFire() {
    if (!this.ok()) return;
    this.samples.play('hook', null, 0.42, 0.92 + Math.random() * 0.15);
    const o = this.out(null, 0.5, 0.05);
    this.burst(o, { type: 'highpass', f0: 3200, f1: 6400, dur: 0.11, vol: 0.31 });
    this.tone(o, { type: 'square', f0: 240, f1: 95, dur: 0.055, vol: 0.11 });
    this.burst(o, { f0: 2800, f1: 1500, q: 9, dur: 0.28, vol: 0.18, att: 0.025 });
  }
  hookHit(pos, flesh) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.85, 0.28, 22);
    if (flesh) this.burst(o, { type: 'lowpass', f0: 900, f1: 200, dur: 0.18, vol: 0.78 });
    else {
      this.burst(o, { f0: 3400, f1: 1800, q: 3.5, dur: 0.11, vol: 0.85 });
      this.tone(o, { type: 'triangle', f0: 1900, f1: 1500, dur: 0.14, vol: 0.09 });
    }
  }
  wireBend(pos,speed) {
    if(!this.ok())return;
    const power=clamp(speed/48,.26,1);
    const o=this.out(pos,.45*power,.18,18);
    this.burst(o,{f0:4700,f1:1300,q:3.4,dur:.13,vol:.28,att:.002});
    this.tone(o,{type:'triangle',f0:1120+440*power,f1:530,dur:.13,vol:.12,att:.003});
  }
  wireChime() {
    if (!this.ok()) return;
    // Short rising cable chirp against the sustained winch noise.
    const out = this.out(null, .33, .11);
    this.tone(out, { type: 'triangle', f0: 910, f1: 1540, dur: .095, vol: .22 });
    this.burst(out, { f0: 2200, f1: 4600, q: 6, dur: .09, vol: .27, att: .002 });
  }
  bladeReady() {
    if (!this.ok()) return;
    const o=this.out(null,.32,.14);
    this.burst(o,{f0:3900,f1:6700,q:5,dur:.086,vol:.17,att:.002});
    this.tone(o,{type:'triangle',f0:1460,f1:1790,dur:.105,vol:.11});
    this.tone(o,{type:'sine',f0:3240,f1:3180,dur:.19,vol:.032,delay:.009});
  }
  hookRetract() {
    if (!this.ok()) return;
    const o = this.out(null, 0.24, 0);
    this.burst(o, { f0: 1600, f1: 3600, q: 7, dur: 0.2, vol: 0.22, att: 0.02 });
  }
  structureCrack(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.85, 0.35, 55);
    this.burst(o, { buf: this.brown, type: 'bandpass', f0: 520, f1: 160, q: 1.5, dur: 0.38, vol: 1.0, att: 0.004 });
    this.burst(o, { f0: 2400, f1: 900, q: 2, dur: 0.18, vol: 0.45, att: 0.002 });
  }
  buildingCollapse(pos) {
    if (!this.ok()) return;
    this.samples.play('boom', pos, 0.7, 0.8);
    const o = this.out(pos, 1.35, 0.65, 85);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 440, f1: 35, dur: 1.85, vol: 2.0, att: 0.015 });
    this.burst(o, { f0: 1900, f1: 520, q: 1.8, dur: 0.65, vol: 0.65, att: 0.01 });
    this.tone(o, { f0: 62, f1: 24, dur: 1.1, vol: 0.6 });
  }
  jump() {
    if (!this.ok()) return;
    this.burst(this.out(null, 0.28, 0), { type: 'lowpass', f0: 600, f1: 200, dur: 0.12, vol: 0.38 });
  }
  slash(speed) {
    if (!this.ok()) return;
    this.samples.play('blade', null, 0.43, 0.82 + Math.min(speed / 110, 0.42));
    const o = this.out(null, 0.58 + Math.min(0.38, speed / 80), 0.1);
    this.burst(o, { f0: 1900, f1: 5600, q: 2.2, dur: 0.19, vol: 0.54, att: 0.015 });
    this.tone(o, { type: 'sawtooth', f0: 3200, f1: 2300, dur: 0.15, vol: 0.038 });
  }
  spin() {
    if (!this.ok()) return;
    const o = this.out(null, 0.68, 0.2);
    for (let i = 0; i < 4; i++) {
      this.burst(o, { f0: 1500 + i * 400, f1: 5200, q: 2, dur: 0.15, vol: 0.68, att: 0.02, delay: i * 0.085 });
    }
  }
  hitImpact(heavy) {
    if (!this.ok()) return;
    const o = this.out(null, heavy ? 1.28 : 0.84, 0.22);
    this.tone(o, { type: 'sine', f0: heavy ? 78 : 112, f1: 28, dur: heavy ? 0.36 : 0.2, vol: heavy ? 0.95 : 0.56, att: 0.001 });
    this.tone(o, { type: 'sine', f0: heavy ? 152 : 178, f1: 42, dur: heavy ? 0.24 : 0.14, vol: heavy ? 0.5 : 0.32, att: 0.001 });
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 420, f1: 48, dur: heavy ? 0.3 : 0.14, vol: heavy ? 1.0 : 0.48, att: 0.001 });
    this.burst(o, { f0: 4400, f1: 950, q: 2.2, dur: 0.11, vol: heavy ? 0.88 : 0.5, att: 0.001 });
    if (heavy) {
      this.tone(o, { type: 'triangle', f0: 2560, f1: 1280, dur: 0.24, vol: 0.17, att: 0.002 });
      this.tone(o, { type: 'sine', f0: 3840, f1: 3620, dur: 0.32, vol: 0.075, att: 0.004, delay: 0.015 });
      this.burst(o, { type: 'highpass', f0: 2400, f1: 6200, dur: 0.26, vol: 0.48, att: 0.01, delay: 0.09 });
    }
  }
  flesh(pos, big) {
    if (!this.ok()) return;
    const o = this.out(pos, big ? 1.25 : 0.88, 0.28, 28);
    this.burst(o, { type: 'lowpass', f0: 2200, f1: 300, dur: big ? 0.44 : 0.24, vol: 0.95 });
    this.burst(o, { f0: 5000, f1: 7000, q: 1, dur: 0.08, vol: 0.45 });
    this.burst(o, { type: 'highpass', f0: 1200, f1: 400, dur: big ? 1.2 : 0.5, vol: 0.22, att: 0.08 });
    this.hitImpact(big);
  }
  limbSever(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 1.1, 0.32, 30);
    this.burst(o, { type: 'lowpass', f0: 1800, f1: 180, dur: 0.4, vol: 1.0, att: 0.002 });
    this.burst(o, { f0: 3600, f1: 900, q: 2.5, dur: 0.14, vol: 0.75 });
    this.hitImpact(false);
  }
  rocketLaunch() {
    if (!this.ok()) return;
    this.samples.play('jet', null, 0.94, 0.77);
    const o = this.out(null, 0.95, 0.26);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 680, f1: 120, dur: 0.42, vol: 1.1, att: 0.003 });
    this.burst(o, { type: 'bandpass', f0: 1600, f1: 4800, q: 3.5, dur: 0.5, vol: 0.8, att: 0.01 });
    this.tone(o, { type: 'sawtooth', f0: 520, f1: 1680, dur: 0.32, vol: 0.13, att: 0.01 });
  }
  fuseBeep(pos, pitch = 1) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.62, 0.15, 45);
    this.tone(o, { type: 'square', f0: 1650 * pitch, f1: 1850 * pitch, dur: 0.06, vol: 0.15, att: 0.002 });
  }
  boulderThrow(pos) {
    if (!this.ok()) return;
    this.samples.play('boom', pos, 0.5, 1.4);
    const o = this.out(pos, 1.15, 0.48, 80);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 360, f1: 60, dur: 0.8, vol: 1.6, att: 0.01 });
  }
  clang(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.88, 0.44);
    this.tone(o, { type: 'triangle', f0: 2580, f1: 2340, dur: 0.42, vol: 0.2, att: 0.002 });
    this.tone(o, { type: 'sine', f0: 3890, f1: 3680, dur: 0.34, vol: 0.14, att: 0.002 });
    this.tone(o, { type: 'sine', f0: 5240, f1: 4950, dur: 0.24, vol: 0.08, att: 0.002 });
    this.burst(o, { f0: 4800, f1: 2600, q: 6, dur: 0.12, vol: 0.68, att: 0.001 });
  }
  steelClash(pos) {
    if (!this.ok()) return;
    this.clang(pos);
    const o = this.out(pos, 0.72, 0.48);
    this.tone(o, { type: 'sine', f0: 3120, f1: 2980, dur: 0.46, vol: 0.14, att: 0.002, delay: 0.055 });
    this.tone(o, { type: 'triangle', f0: 4680, f1: 4410, dur: 0.32, vol: 0.09, att: 0.002, delay: 0.055 });
    this.burst(o, { f0: 5600, f1: 3100, q: 7, dur: 0.09, vol: 0.52, att: 0.001, delay: 0.055 });
  }
  bladeDraw() {
    if (!this.ok()) return;
    const o = this.out(null, 0.56, 0.22);
    this.burst(o, { type: 'bandpass', f0: 2400, f1: 6800, q: 5, dur: 0.24, vol: 0.46, att: 0.015 });
    this.tone(o, { type: 'sine', f0: 3620, f1: 3420, dur: 0.34, vol: 0.09, att: 0.02, delay: 0.08 });
  }
  pistolShot(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.95, 0.28, 45);
    this.burst(o, { type: 'highpass', f0: 1400, f1: 5800, dur: 0.09, vol: 1.0, att: 0.001 });
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 520, f1: 90, dur: 0.16, vol: 1.15, att: 0.001 });
    this.tone(o, { type: 'sawtooth', f0: 320, f1: 85, dur: 0.08, vol: 0.22, att: 0.001 });
  }
  reviveChime() {
    if (!this.ok()) return;
    const o = this.out(null, 0.52, 0.28);
    this.tone(o, { type: 'triangle', f0: 523.25, f1: 523.25, dur: 0.16, vol: 0.14 });
    this.tone(o, { type: 'triangle', f0: 659.25, f1: 659.25, dur: 0.18, vol: 0.14, delay: 0.1 });
    this.tone(o, { type: 'triangle', f0: 783.99, f1: 783.99, dur: 0.28, vol: 0.16, delay: 0.2 });
  }
  armorShatter(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 1.2, 0.42, 35);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 620, f1: 65, dur: 0.6, vol: 1.4, att: 0.004 });
    this.tone(o, { type: 'sawtooth', f0: 1450, f1: 420, dur: 0.3, vol: 0.17 });
    this.burst(o, { f0: 4800, f1: 1400, q: 2.2, dur: 0.25, vol: 0.8 });
    this.hitImpact(true);
  }
  cannonBoom(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 1.35, 0.7, 85);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 520, f1: 38, dur: 1.3, vol: 1.8, att: 0.004 });
    this.tone(o, { type: 'sine', f0: 88, f1: 28, dur: 0.6, vol: 0.6, att: 0.004 });
  }
  flareLaunch() {
    if (!this.ok()) return;
    const o = this.out(null, 0.68, 0.32);
    this.burst(o, { type: 'bandpass', f0: 1400, f1: 3800, q: 6, dur: 0.52, vol: 0.55, att: 0.02 });
    this.tone(o, { type: 'sine', f0: 950, f1: 2450, dur: 0.48, vol: 0.15, att: 0.03 });
  }
  squadAck() {
    if (!this.ok()) return;
    const o = this.out(null, 0.42, 0.1);
    this.tone(o, { type: 'triangle', f0: 660, f1: 880, dur: 0.09, vol: 0.13 });
    this.tone(o, { type: 'triangle', f0: 880, f1: 1120, dur: 0.11, vol: 0.13, delay: 0.08 });
  }
  horn() {
    if (!this.ok()) return;
    const o = this.out(null, 0.72, 0.6);
    this.tone(o, { type: 'sawtooth', f0: 146.8, f1: 146.8, dur: 1.15, vol: 0.11, att: 0.14 });
    this.tone(o, { type: 'triangle', f0: 220, f1: 220, dur: 1.2, vol: 0.13, att: 0.18 });
  }
  bladeBreak() {
    if (!this.ok()) return;
    const o = this.out(null, 0.78, 0.28);
    this.tone(o, { type: 'square', f0: 3200, f1: 800, dur: 0.24, vol: 0.12 });
    this.burst(o, { f0: 6000, f1: 2000, q: 2, dur: 0.28, vol: 0.56 });
  }
  alarm() {
    if (!this.ok()) return;
    const o = this.out(null, 0.5, 0.28);
    for (let i = 0; i < 3; i++) {
      this.tone(o, { type: 'square', f0: 620, f1: 620, dur: 0.15, vol: 0.08, delay: i * 0.44 });
      this.tone(o, { type: 'square', f0: 470, f1: 470, dur: 0.15, vol: 0.08, delay: i * 0.44 + 0.2 });
    }
  }
  bladeSwap() {
    if (!this.ok()) return;
    const o = this.out(null, 0.58, 0.1);
    this.tone(o, { type: 'triangle', f0: 1450, f1: 1220, dur: 0.09, vol: 0.1 });
    this.burst(o, { f0: 3200, f1: 5400, q: 3.5, dur: 0.17, vol: 0.48, delay: 0.1 });
  }
  click() {
    if (!this.ok()) return;
    this.tone(this.out(null, 0.28, 0), { type: 'square', f0: 340, f1: 220, dur: 0.045, vol: 0.08 });
  }
  uiHover() {
    if (!this.ok()) return;
    const now = this.ctx.currentTime;
    if (now - (this._hoverT || 0) < 0.045) return;
    this._hoverT = now;
    const o = this.out(null, 0.16, 0.04);
    this.tone(o, { type: 'triangle', f0: 1180, f1: 960, dur: 0.032, vol: 0.09, att: 0.002 });
    this.burst(o, { f0: 3200, f1: 4200, q: 4, dur: 0.022, vol: 0.08, att: 0.001 });
  }
  uiClick() {
    if (!this.ok()) return;
    const o = this.out(null, 0.24, 0.06);
    this.tone(o, { type: 'triangle', f0: 660, f1: 420, dur: 0.055, vol: 0.14, att: 0.002 });
    this.burst(o, { f0: 2200, f1: 3100, q: 3.5, dur: 0.035, vol: 0.1, att: 0.001 });
  }
  uiConfirm() {
    if (!this.ok()) return;
    const o = this.out(null, 0.34, 0.14);
    this.tone(o, { type: 'triangle', f0: 523.25, f1: 783.99, dur: 0.13, vol: 0.15, att: 0.003 });
    this.tone(o, { type: 'sine', f0: 1046.5, f1: 1174.66, dur: 0.18, vol: 0.08, att: 0.006, delay: 0.035 });
    this.burst(o, { f0: 3400, f1: 5200, q: 4.5, dur: 0.075, vol: 0.11, att: 0.002 });
  }
  uiBack() {
    if (!this.ok()) return;
    const o = this.out(null, 0.24, 0.06);
    this.tone(o, { type: 'triangle', f0: 440, f1: 293.66, dur: 0.075, vol: 0.13, att: 0.002 });
    this.burst(o, { f0: 1800, f1: 900, q: 3, dur: 0.04, vol: 0.08, att: 0.001 });
  }
  uiToggle(on) {
    if (!this.ok()) return;
    const o = this.out(null, 0.22, 0.05);
    this.tone(o, { type: 'triangle', f0: on ? 560 : 520, f1: on ? 880 : 340, dur: 0.06, vol: 0.13, att: 0.002 });
  }
  struggle() {
    if (!this.ok()) return;
    this.burst(this.out(null, 0.48, 0.2), { type: 'lowpass', f0: 500, f1: 150, dur: 0.15, vol: 0.58 });
  }
  hurt() {
    if (!this.ok()) return;
    const o = this.out(null, 0.85, 0.2);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 400, f1: 60, dur: 0.48, vol: 1.3 });
  }
  land(v) {
    if (!this.ok()) return;
    this.burst(this.out(null, Math.min(1, v / 20), 0.1), { buf: this.brown, type: 'lowpass', f0: 500, f1: 80, dur: 0.24, vol: 1.15 });
  }
  dash() {
    if (!this.ok()) return;
    this.samples.play('jet', null, 0.7, 1.1);
    const o = this.out(null, 0.65, 0.1);
    this.burst(o, { type: 'highpass', f0: 1300, f1: 3100, dur: 0.28, vol: 0.44, att: 0.01 });
  }
  fall(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 1.5, 0.75, 90);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 400, f1: 30, dur: 2.0, vol: 2.0, att: 0.02 });
    this.tone(o, { f0: 50, f1: 22, dur: 1.5, vol: 0.85 });
  }
  step(pos, height) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.48 + height * 0.018, 0.32, 70);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 220, f1: 40, dur: 0.24, vol: 1.05, att: 0.01 });
    this.tone(o, { f0: 58, f1: 28, dur: 0.18, vol: 0.42 });
  }
  roar(pos, height, vol = 1, delay = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx, t = ctx.currentTime + delay, o = this.out(pos, vol * 1.35, 0.65, 60);
    const base = 140 / Math.sqrt(height / 6), dur = 0.9 + vol * 0.75;
    for (const det of [1, 1.51, 2.02]) {
      const os = ctx.createOscillator(); os.type = 'sawtooth';
      os.frequency.setValueAtTime(base * det * 0.8, t);
      os.frequency.linearRampToValueAtTime(base * det * 1.15, t + dur * 0.3);
      os.frequency.linearRampToValueAtTime(base * det * 0.7, t + dur);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.075, t + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      os.connect(f); f.connect(g); g.connect(o); os.start(t); os.stop(t + dur + 0.05);
    }
    this.burst(o, { type: 'bandpass', f0: 500, f1: 300, q: 1, dur, vol: 0.38, att: 0.1, delay });
  }
  thunder() {
    if (!this.ok()) return;
    const o = this.out(null, 1.4, 0.95);
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 800, f1: 40, dur: 2.8, vol: 2.3, att: 0.01 });
    this.burst(o, { type: 'highpass', f0: 2000, f1: 200, dur: 0.55, vol: 0.45 });
  }
  whoosh(pos, size = 1) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.85, 0.32, 42);
    this.burst(o, { type: 'bandpass', f0: 240, f1: 950, q: 0.9, dur: 0.32, vol: Math.min(1.4, 0.5 * size + 0.38), att: 0.04 });
    this.burst(o, { buf: this.brown, type: 'lowpass', f0: 460, f1: 130, dur: 0.38, vol: 0.85, att: 0.02 });
  }
  fanfare() {
    if (!this.ok()) return;
    const o = this.out(null, 0.9, 0.58);
    const seq = [293.66, 349.23, 440.0, 523.25, 587.33];
    seq.forEach((f, i) => {
      const long = i === seq.length - 1;
      this.tone(o, { type: 'sawtooth', f0: f, f1: f * 1.004, dur: long ? 1.5 : 0.4, vol: 0.09, att: 0.02, delay: i * 0.14 });
      this.tone(o, { type: 'triangle', f0: f * 0.5, f1: f * 0.5, dur: long ? 1.5 : 0.4, vol: 0.12, att: 0.02, delay: i * 0.14 });
    });
    this.burst(o, { f0: 3200, f1: 6200, q: 2, dur: 0.5, vol: 0.25, att: 0.05, delay: seq.length * 0.14 });
  }
  comboSting(n) {
    if (!this.ok()) return;
    const o = this.out(null, 0.38, 0.22);
    const base = 680 + Math.min(n, 10) * 85;
    this.tone(o, { type: 'triangle', f0: base, f1: base * 1.5, dur: 0.12, vol: 0.14 });
    this.tone(o, { type: 'triangle', f0: base * 1.25, f1: base * 1.9, dur: 0.15, vol: 0.1, delay: 0.07 });
  }
  empty() {
    if (!this.ok()) return;
    const o = this.out(null, 0.32, 0);
    this.tone(o, { type: 'square', f0: 220, f1: 140, dur: 0.05, vol: 0.09 });
    this.burst(o, { type: 'highpass', f0: 4200, f1: 2600, dur: 0.1, vol: 0.12 });
  }
  refill(pos) {
    if (!this.ok()) return;
    const o = this.out(pos, 0.48, 0.28, 26);
    this.burst(o, { type: 'bandpass', f0: 2000, f1: 4400, q: 4, dur: 0.4, vol: 0.4, att: 0.05 });
    this.tone(o, { type: 'sine', f0: 880, f1: 1320, dur: 0.3, vol: 0.09, att: 0.02 });
  }
  heartbeat() {
    if (!this.ok()) return;
    const o = this.out(null, 0.65, 0.05);
    this.tone(o, { type: 'sine', f0: 62, f1: 34, dur: 0.15, vol: 0.75, att: 0.002 });
    this.tone(o, { type: 'sine', f0: 55, f1: 30, dur: 0.13, vol: 0.55, att: 0.002, delay: 0.17 });
  }

  update(rdt, active = true) {
    this.dialogue.update();
    if (!this.ok()) return;
    const p = this.game.player, t = this.ctx.currentTime;
    const s = active ? p.speed : 0;
    const ch = active && !p.dead ? p.charge || 0 : 0;
    const impact = this.game.hitstopT > 0;
    const level = flightBed(active && !p.dead, s, this.samples.speaking, impact, p.gasOn, p.reeling, ch);
    this.wind.g.gain.setTargetAtTime(level.wind, t, impact ? 0.012 : 0.09);
    this.wind.f.frequency.setTargetAtTime(245 + s * 16, t, 0.1);
    this.gasL.g.gain.setTargetAtTime(level.gas, t, impact ? 0.012 : 0.052);
    this.thrust.g.gain.setTargetAtTime(level.jet, t, 0.048);
    this.winchL.g.gain.setTargetAtTime(level.reel, t, 0.046);
    this.winchL.f.frequency.setTargetAtTime(1160 + s * 25, t, 0.06);
    this.spinL.g.gain.setTargetAtTime(level.spin, t, 0.065);
    this.spinL.f.frequency.setTargetAtTime(650 + ch * 2400, t, 0.08);
    if (active && !p.dead && p.hp < 30 && p.hp > 0) {
      this.heartAcc = (this.heartAcc || 0) + rdt;
      if (this.heartAcc >= 0.55 + (p.hp / 30) * 0.55) { this.heartAcc = 0; this.heartbeat(); }
    } else this.heartAcc = 0;
    this.groanT = (this.groanT ?? 10) - rdt;
    if (this.groanT <= 0) {
      this.groanT = 9 + Math.random() * 9;
      const ts = this.game.titans;
      if (active && ts.length) {
        const far = ts[(Math.random() * ts.length) | 0];
        if (far.alive && !far.bell && far.root.position.distanceTo(p.pos) > 55) this.roar(far.root.position, far.height, 0.13);
      }
    }

    this.samples.update(active);
  }
}
