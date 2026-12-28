import { wrapLoop, bootCue, encounterMix, railMix } from './mix.js';
import { underCanopy, wildlifeVolume, startle } from './forest/canopy.js';
import { asset } from './assets.js';

const forgeCues = { wind: [0, 1.14], rise: [1.2, 1.95], break: [3.3, 1.56], roar: [5, 1.94] };

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.buffers = new Map();
    this.beds = new Map();
    this.quietUntil = 0;
    this.stepIndex = 0;
    this.nextClick = 0;
    this.sources = new Map();
    this.combat = false;
    this.lineMix = { gain: 0, pan: 0 };
    for (const id of [
      'command',
      'operations',
      'flight',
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
  // Stream chapter-specific audio on selection. A silent or offline
  // audio context never holds up play or the timeline of the subtitles.
  forest() {
    if (this.forestLoading) return;
    this.forestLoading = true;
    this.load('redwood').catch(() => console.warn('Unavailable game audio: redwood'));
  }
  waterworks() {
    if (this.waterworksLoading) return;
    this.waterworksLoading = true;
    for (const id of ['veya', 'sundial', 'rigging', 'spillway'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  avenue() {
    if (this.avenueLoading) return;
    this.avenueLoading = true;
    for (const id of ['apple', 'avenue', 'rattle'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  bastion() {
    if (this.bastionLoading) return;
    this.bastionLoading = true;
    for (const id of ['garrison', 'foundry', 'knocks'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  couriers() {
    if (this.courierLoading) return;
    this.courierLoading = true;
    for (const id of ['ledger', 'eaves'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  hunters() {
    this.forest();
    if (this.canopyLoading) return;
    this.canopyLoading = true;
    for (const id of ['lookout', 'woodcalls', 'venery'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  disturbance(distance, height) {
    if (!this.forestLoading) return;
    const s = startle(distance, height);
    if (s > 0) this.quietUntil = Math.max(this.quietUntil, this.audio.ctx.currentTime + 4.8 * s);
  }
  southGate() {
    if (this.gateLoading) return;
    this.gateLoading = true;
    this.load('south').catch(() => console.warn('Unavailable game audio: south'));
  }
  airmail() {
    if (this.postLoading) return;
    this.postLoading = true;
    for (const id of ['airmail', 'propeller'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  express() {
    if(this.expressLoading)return;
    this.expressLoading=true;
    for(const id of ['express','valley','pursuit'])this.load(id).catch(()=>console.warn('Unavailable game audio:',id));
  }
  carillon() {
    if (this.chimesLoading) return;
    this.chimesLoading = true;
    for (const id of ['toll', 'founder', 'carillon'])
      this.load(id).catch(() => console.warn('Unavailable game audio:', id));
  }
  primeForge() {
    if (this.forgeLoading || this.forgeBuffer) return;
    this.forgeLoading = true;
    this.load('forge').catch(() => {}).finally(() => { this.forgeLoading = false; });
  }
  forgeCue(name, point, gain, pitch = 1) {
    if (!this.audio.ok()) return;
    if (!this.forgeBuffer) {
      this.primeForge();
      return;
    }
    const [start, duration] = forgeCues[name];
    const s = this.audio.ctx.createBufferSource();
    s.buffer = this.forgeBuffer;
    s.playbackRate.value = pitch;
    s.connect(this.audio.out(point, gain, .16, 45));
    s.start(0, start, duration);
    return s;
  }
  async load(id) {
    const ctx = this.audio.ctx;
    const response = await fetch(asset('audio/' + id + '.mp3'));
    if (!response.ok) return;
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (id === 'forge') { this.forgeBuffer = buffer; return; }
    if(id==='valley'){
      this.buffers.set(id,buffer);
      const s=ctx.createBufferSource(),bus=ctx.createGain();
      bus.gain.value=0;
      s.buffer=buffer;
      s.loop=true;
      s.loopStart=6.23;
      s.loopEnd=14.87;
      s.connect(bus).connect(this.audio.master);
      s.start(0,s.loopStart);
      this.wheels={s,gain:bus.gain};
      return;
    }
    if (id === 'propeller') {
      this.buffers.set(id, buffer);
      const { start, end } = wrapLoop(id, buffer, 9.17);
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.loopStart = start;
      s.loopEnd = end;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      s.connect(gain).connect(pan).connect(this.audio.master);
      s.start(0, start);
      this.motor = { s, gain: gain.gain, pan: pan.pan };
      return;
    }
    if (!['rain', 'redwood', 'venery', 'eaves', 'foundry', 'avenue', 'sundial', 'wind', 'score', 'vigil', 'market', 'viaduct', 'spillway', 'pursuit', 'carillon'].includes(id)) {
      this.buffers.set(id, buffer);
      this.resumeVoice(id);
      return;
    }
    const { start, end } = wrapLoop(id, buffer);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    if (id === 'viaduct' || id === 'spillway') {
      const pan = ctx.createStereoPanner();
      gain.connect(pan);
      pan.connect(this.audio.master);
      if (id === 'viaduct') this.linePan = pan.pan;
      else this.waterPan = pan.pan;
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
  startEncounter(cue='vigil') {
    const row = this.sources.get(cue);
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
    return source;
  }
  get speaking() {
    return !!this.speaker && this.audio.voiceVol > 0;
  }
  stopVoice() {
    this.pendingLine = null;
    this.speaker?.stop();
    this.speaker = null;
  }
  voice(line) {
    if (!this.audio.ok()) return;
    // Keep one pending take. Decode can finish after the first subtitle,
    // particularly if the player deploys directly on a slow connection.
    this.pendingLine = { line, at: this.audio.ctx.currentTime };
    this.resumeVoice(line.track);
  }
  resumeVoice(track) {
    const cue = this.pendingLine;
    const buffer = this.buffers.get(track);
    if (!cue || cue.line.track !== track || !buffer) return;
    this.pendingLine = null;
    const { start, duration } = cue.line;
    const offset = Math.max(0, this.audio.ctx.currentTime - cue.at);
    if (!this.audio.ok() || offset + 0.12 >= duration) return;
    const source = this.audio.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.voice);
    source.start(0, start + offset, duration - offset);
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
    const r = g.engineers.dispatch;
    const chase = r?.railMode && r.track.active && g.started && !g.won && !g.player.dead && bed.has('pursuit');
    const carillon = r?.bellMode && g.started && !g.won && !g.player.dead && !r.delivered && bed.has('carillon');
    if (carillon && r.path !== this.toll) {
      this.startEncounter('carillon');
      this.toll = r.path;
    } else if (!carillon) this.toll = null;
    if (chase && r.path !== this.chase) {
      this.startEncounter('pursuit');
      this.chase=r.path;
    } else if(!chase) this.chase=null;
    const hunt = g.engineers.hunt;
    const tracking = hunt && (active || g.story.active) && !g.won && !g.player.dead && bed.has('venery');
    if (tracking && this.outing !== hunt.outing) {
      this.startEncounter('venery');
      this.outing = hunt.outing;
    }
    const team = g.engineers.rescue;
    const saving = team && (active || g.story.active) && !g.player.dead && !g.won && bed.has('eaves');
    if (saving && this.rooftops !== team.sortie) {
      this.startEncounter('eaves');
      this.rooftops = team.sortie;
    }
    const line = g.engineers.batteries;
    const siege = line && (active || g.story.active) && !g.player.dead && !g.won && bed.has('foundry');
    if (siege && this.garrison !== line.watch) {
      this.startEncounter('foundry');
      this.garrison = line.watch;
    }
    const run = g.engineers.winches?.race;
    const duelling = run && (active || g.story.active) && !g.player.dead && !g.won && bed.has('avenue');
    if (duelling && this.match !== run.match) {
      this.startEncounter('avenue');
      this.match = run.match;
    }
    const river = g.engineers.flight;
    const soaring = river && (active || g.story.active) && !g.player.dead && (!g.won || g.story.active) && bed.has('sundial');
    if (soaring && river.sortie !== this.waterway) {
      this.startEncounter('sundial');
      this.waterway = river.sortie;
    }
    const combat = !soaring && !duelling && !siege && !saving && !tracking && !chase && !carillon && encounterMix(g, active) && bed.has('vigil');
    if (combat !== this.combat) {
      this.combat = combat;
      if (combat) this.startEncounter();
    }
    const level = active ? (combat ? 1.62 : 1.05 + g.intensity * 0.49) : g.story.active ? 0.6 : 0.43;
    const music = a.musicOn ? level * a.musicVol * (this.speaking ? 0.52 : 1) : 0;
    const rain = g.drill?.active ? 0 : g.world.rainfall.value;
    const amb = g.prefs.ambience * (active ? 1 : 0.49) * (this.speaking ? 0.72 : 1);
    const city = active && g.arena === 'town' ? (1 - rain) * (1 - g.world.moonlight.value) : 0;
    bed.get('pursuit')?.setTargetAtTime(chase?music*1.21:0,t,.25);
    bed.get('carillon')?.setTargetAtTime(carillon ? music*1.34 : 0,t,.31);
    const chaseVolume = tracking ? (g.story.active ? .89 : g.wave >= 3 ? 1.35 : 1.1) : 0;
    bed.get('venery')?.setTargetAtTime(chaseVolume * music, t, .26);
    const rescueGain = saving ? (g.story.active ? .85 : team.carrying ? 1.44 : 1.16) : 0;
    bed.get('eaves')?.setTargetAtTime(rescueGain * music, t, .3);
    const guns = siege ? (g.story.active ? .91 : line.incoming ? 1.45 : 1.24) : 0;
    bed.get('foundry')?.setTargetAtTime(guns * music, t, .26);
    const sprint = duelling ? (g.story.active ? .93 : run.racing ? 1.46 : 1.17) : 0;
    bed.get('avenue')?.setTargetAtTime(sprint * music, t, .28);
    const sunrise = soaring ? (g.story.active ? .93 : river.school.canopy.open ? 1.32 : 1.08) : 0;
    bed.get('sundial')?.setTargetAtTime(sunrise * music, t, .32);
    bed.get('score')?.setTargetAtTime(combat || soaring || duelling || siege || saving || chase || carillon || tracking ? 0 : music, t, 0.22);
    bed.get('vigil')?.setTargetAtTime(combat ? music : 0, t, 0.22);
    bed.get('market')?.setTargetAtTime(city * amb * 1.38, t, 0.56);
    if (this.waterPan) {
      // Treat each sheet of falling water as a vertical line. Sum both
      // contributions so the stereo image stays continuous over the middle.
      let power = 0, side = 0;
      if (g.arena === 'aqueduct' && (active || g.story.active)) {
        const {x,y,z} = g.cam.camera.position, right = g.cam.rightFlat;
        for (let i = -1; i <= 1; i += 2) {
          const dx = 18 * i - x, dz = 570 - z;
          const d2 = dx * dx + dz * dz + Math.max(0, y - 41, -y) ** 2;
          const strength = 900 / (900 + d2);
          power += strength;
          side += strength * (right.x * dx + right.z * dz) / Math.sqrt(81 + d2);
        }
      }
      bed.get('spillway')?.setTargetAtTime(amb * power * .8, t, .24);
      this.waterPan.setTargetAtTime(.82 * side / Math.max(power, .001), t, .086);
    }
    if (this.linePan) {
      const rail = railMix(g, active, this.lineMix);
      bed.get('viaduct')?.setTargetAtTime(rail.gain * amb * (chase ? .29 : combat ? 0.38 : 0.82), t, 0.28);
      this.linePan.setTargetAtTime(rail.pan, t, 0.08);
    }
    if(this.wheels){
      const car=r?.railMode && (active || g.story.active) && r.track.active;
      const speed=car?(g.story.active?r.letters?.speed||0:r.path.speed):0;
      const d=car?r.deck.distanceTo(g.cam.camera.position):0;
      const volume=Math.min(1,speed/12)*Math.max(0,1-d/110);
      this.wheels.s.playbackRate.setTargetAtTime(.51+Math.min(1.15,speed/36),t,.16);
      this.wheels.gain.setTargetAtTime(volume*amb*.84,t,.24);
    }
    if (this.motor) {
      let strength = 0,
        pan = 0,
        rate = 1;
      if (r?.ship && (active || g.story.active)) {
        const c = g.cam.camera.position,
          p = r.ship.deck;
        const d = Math.max(22, p.distanceTo(c));
        const relative = ((p.x - c.x) * g.cam.right.x + (p.z - c.z) * g.cam.right.z) / d;
        strength = Math.min(0.46, 12 / (d + 8)) * amb;
        pan = Math.max(-0.86, Math.min(0.86, relative));
        rate = (r.path.integrity < 60 ? 0.79 : 0.91) + Math.min(0.31, r.path.speed / 69);
      }
      this.motor.pan.setTargetAtTime(pan, t, 0.094);
      this.motor.gain.setTargetAtTime(strength, t, 0.24);
      this.motor.s.playbackRate.setTargetAtTime(rate, t, 0.33);
    }
    const woods = active || g.story.active ? underCanopy(g.cam.camera.position) : 0;
    if (woods > .01) this.forest();
    const hush = Math.max(0, Math.min(1, (this.quietUntil - t) * .8));
    const birds = wildlifeVolume(woods, rain, g.world.moonlight.value, hush, g.intensity);
    bed.get('redwood')?.setTargetAtTime(amb * birds * .89, t, hush > .3 ? .085 : .42);
    bed.get('rain')?.setTargetAtTime(rain * amb * 1.9, t, 0.42);
    bed.get('wind')?.setTargetAtTime(amb * (21 - 17 * rain) * (1 - woods * .42), t, 0.45);
  }
}
