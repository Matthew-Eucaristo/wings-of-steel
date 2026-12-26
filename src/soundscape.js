import { wrapLoop, bootCue, encounterMix } from './mix.js';
import { asset } from './assets.js';
// All cues share one decoded file. Cut on silence, independently of frame rate.
const signalLines = {
  sealed: [0.13, 3.61],
  family: [3.78, 7.58],
  torches: [7.72, 11.48],
  first: [11.9, 14.92],
  second: [15.3, 18.79],
  last: [18.99, 22.52],
  crossing: [22.7, 26.28],
  sister: [26.48, 30.91],
};
const reports = {
  couriers:[.18,3.65],extract:[3.9,7.57],
  trees:[8,11.66],stones:[11.82,15.75],
  crews:[16,19.79],lastWave:[19.9,23.7],
  timber:[23.96,27.84],lastLoad:[28,31.84],
  sling:[32,35.11],safe:[35.23,38.65],guns:[38.81,42.51],lastGun:[42.65,46.23],
};
const cues = {
  home: [0.3, 3.55],
  gate: [4.96, 7.86],
  engineers: [8.34, 11.23],
  blades: [11.57, 14.22],
  incoming: [15.08, 17.62],
  hit: [18.05, 20.55],
  rally: [21.02, 23.7],
  armor: [24.02, 26.64],
  clear: [27.08, 29.9],
};

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.buffers = new Map();
    this.beds = new Map();
    this.nextCue = 0;
    this.stepIndex = 0;
    this.nextClick = 0;
    this.sources = new Map();
    this.combat = false;
    for (const id of [
      'command',
      'veya',
      'operations',
      'bell',
      'hook',
      'blade',
      'jet',
      'boom',
      'boots',
      'buckles',
      'rain',
      'wind',
      'market',
      'score',
      'vigil',
    ]) {
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
    }
  }
  async load(id) {
    const ctx = this.audio.ctx;
    const response = await fetch(asset('audio/' + id + '.mp3'));
    if (!response.ok) return;
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (!['rain', 'wind', 'score', 'vigil', 'market'].includes(id)) {
      this.buffers.set(id, buffer);
      return;
    }
    const { start, end } = wrapLoop(id, buffer);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.audio.master);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = end;
    source.connect(gain);
    source.start();
    this.beds.set(id, gain.gain);
    this.sources.set(id, { source, gain });
  }
  startEncounter() {
    const row = this.sources.get('vigil');
    if (!row) return;
    const src = this.audio.ctx.createBufferSource(),
      old = row.source;
    src.buffer = old.buffer;
    src.loop = true;
    src.loopStart = old.loopStart;
    src.loopEnd = old.loopEnd;
    src.connect(row.gain);
    old.stop();
    old.disconnect();
    src.start();
    row.source = src;
  }
  step(surface, speed) {
    const index = this.stepIndex++,
      cue = bootCue(surface, index);
    const strength = cue.volume * Math.min(1, 0.3 + speed * 0.069);
    this.play('boots', null, strength, 0.89 + Math.random() * 0.13, cue.offset, 0.438);
  }
  menuSound(accept) {
    const now = this.audio.ctx.currentTime;
    if (this.nextClick > now && !accept) return;
    this.nextClick = now + 0.11;
    if (accept) this.play('buckles', null, 0.22, 1.11, 2.455, 0.82);
    else this.play('buckles', null, 0.08, 1.23, 0.44, 0.245);
  }
  play(id, pos = null, volume = 1, rate = 1, offset = 0, duration = null) {
    const buffer = this.buffers.get(id);
    if (!buffer || !this.audio.ok()) return;
    const source = this.audio.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(this.audio.out(pos, volume, 0.16, 45));
    if (duration) source.start(0, offset, duration);
    else source.start(0, offset);
  }
  get speaking() {
    return !!this.speaker && this.audio.voiceVol > 0;
  }
  stopVoice() {
    this.speaker?.stop();
    this.speaker = null;
    this.nextCue = 0;
  }
  say(id, priority = false) {
    const a = this.audio,
      ctx = a.ctx,
      buffer = this.buffers.get(reports[id] ? 'operations' : signalLines[id] ? 'veya' : 'command');
    if (!buffer || !a.ok() || (!priority && ctx.currentTime < this.nextCue)) return;
    this.stopVoice();
    const [start, end] = reports[id] || signalLines[id] || cues[id];
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(a.voice);
    source.start(0, start, end - start);
    this.nextCue = ctx.currentTime + (priority ? end - start : 6);
    this.speaker = source;
    source.onended = () => {
      if (source === this.speaker) this.speaker = null;
    };
  }
  update(active) {
    const a = this.audio,
      g = a.game;
    const t = a.ctx.currentTime;
    const bed = this.beds;
    const combat = encounterMix(g, active) && bed.has('vigil');
    if (combat !== this.combat) {
      this.combat = combat;
      if (combat) this.startEncounter();
    }
    const level = active ? (combat ? 1.62 : 1.05 + g.intensity * 0.49) : g.story.active ? 0.6 : 0.43;
    const music = a.musicOn ? level * a.musicVol * (this.speaking ? 0.52 : 1) : 0;
    const rain = g.drill?.active ? 0 : g.world.rainfall.value;
    const amb = g.prefs.ambience * (active ? 1 : 0.49) * (this.speaking ? 0.72 : 1);
    const city = active && g.arena === 'town' ? (1 - rain) * (1 - g.world.moonlight.value) : 0;
    bed.get('score')?.setTargetAtTime(combat ? 0 : music, t, 0.22);
    bed.get('vigil')?.setTargetAtTime(combat ? music : 0, t, 0.22);
    bed.get('market')?.setTargetAtTime(city * amb * 1.38, t, 0.56);
    bed.get('rain')?.setTargetAtTime(rain * amb * 1.9, t, 0.42);
    bed.get('wind')?.setTargetAtTime(amb * (21 - 17 * rain), t, 0.45);
  }
}
