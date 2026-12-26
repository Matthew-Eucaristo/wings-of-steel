import { wrapLoop, bootCue, encounterMix, railMix } from './mix.js';
import { asset } from './assets.js';

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.buffers = new Map();
    this.beds = new Map();
    this.stepIndex = 0;
    this.nextClick = 0;
    this.sources = new Map();
    this.combat = false;
    this.lineMix = { gain: 0, pan: 0 };
    for (const id of [
      'command',
      'veya',
      'operations',
      'coach',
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
      'viaduct',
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
    if (!['rain', 'wind', 'score', 'vigil', 'market', 'viaduct'].includes(id)) {
      this.buffers.set(id, buffer);
      return;
    }
    const { start, end } = wrapLoop(id, buffer);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    if (id === 'viaduct') {
      const pan = ctx.createStereoPanner();
      gain.connect(pan);
      pan.connect(this.audio.master);
      this.linePan = pan.pan;
    } else gain.connect(this.audio.master);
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
  }
  voice({ track, start, duration }) {
    const buffer = this.buffers.get(track);
    if (!buffer || !this.audio.ok()) return;
    const source = this.audio.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.voice);
    source.start(0, start, duration);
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
    if (this.linePan) {
      const rail = railMix(g, active, this.lineMix);
      bed.get('viaduct')?.setTargetAtTime(rail.gain * amb * (combat ? 0.38 : 0.82), t, 0.28);
      this.linePan.setTargetAtTime(rail.pan, t, 0.08);
    }
    bed.get('rain')?.setTargetAtTime(rain * amb * 1.9, t, 0.42);
    bed.get('wind')?.setTargetAtTime(amb * (21 - 17 * rain), t, 0.45);
  }
}
