import { Vector3 } from 'three';
import { Match, avenue, close, width } from './race.ts';
import { createRayHit } from '../collision.js';
import { Crown } from './crown.js';
import { Arches } from './arches.js';
import { LastApple } from './film.js';
import { foundry } from '../bell/ironwork.js';
import { savePrefs, formatKey, clamp } from '../util.js';
const south = new Vector3(0, 0, 1),
  pull = new Vector3(),
  hip = new Vector3(),
  fixed = { dynamics: false },
  ray = createRayHit();
const hundredths = (t) => t.toFixed(2) + ' s';
export class Challenge extends Match {
  constructor(g, drive) {
    super();
    this.game = g;
    this.drive = drive;
    this.mats = foundry();
    this.crown = new Crown(drive.group);
    this.arches = new Arches(drive.group, g.world.col, this.mats);
    this.spoken = new Set();
    this.inFlight = false;
  }
  movie(end) {
    this.scene ??= new LastApple(this);
    return this.scene.begin(end);
  }
  prepare(enabled) {
    this.crown.reset();
    this.arches.mount(enabled);
    this.inFlight = false;
    if (!enabled) return;
    this.spoken.clear();
    this.arches.animate(0, 0, true);
  }
  begin(mark) {
    const g = this.game;
    this.cpl = g.squad.members[2];
    this.reset(g.player.pos, this.cpl.pos, !!mark);
    this.arches.animate(0, 0, this.open);
    this.inFlight = true;
    this.cooldown = 0;
    this.transfer = null;
    this.until = 0;
    this.kick = 0;
    this.lastCog = null;
    this.lastLine = '';
    this.message = '';
    this.display = 0;
    this.reply = null;
    if (this.goal) {
      g.cam.yaw = Math.atan2(-g.player.pos.x, this.goal.z - g.player.pos.z + 39);
      g.cam.pitch = -0.07;
      g.cam.computeAxes();
      g.cam.camera.position.copy(g.player.pos).y += 0.55;
      g.cam.camera.lookAt(g.player.pos.clone().addScaledVector(g.cam.forward, 70));
      g.cam.camera.updateMatrixWorld();
    }
  }
  get racingMate() {
    return this.inFlight && this.open && this.cpl && !this.cpl.downed;
  }
  get marked() {
    return this.inFlight && this.open && this.goal;
  }
  say(cue, force = false) {
    const voice = this.game.audio.dialogue;
    if (!cue || this.spoken.has(cue) || this.cpl?.downed) return;
    if (!force && (this.cooldown > 0 || (voice.key && voice.time < voice.until))) return;
    this.spoken.add(cue);
    voice.say(cue, true);
    this.cooldown = 3.29;
  }
  // Dax flies the course with the same collision, cable and banking solver
  // that the squad uses in combat. Stay on his starting side until the GO.
  rival(goal) {
    const t = this.dax.target,
      p = this.cpl.pos;
    if (!t) return false;
    if (!this.pilot.index && !this.dax.index && this.game.player.pos.z < 82) {
      goal.set(4, 27 + Math.sin(this.clock * 2.5), t.z - 12.5);
    } else {
      const d = t.z - p.z;
      const dir = d >= 0 ? 1 : -1;
      if (Math.abs(d) < 10 && Math.abs(p.x) > width) goal.set(0, t.y, t.z - 12 * dir);
      else goal.set(this.dax.index % 2 ? -3.3 : 3.3, t.y - 1.1, t.z + dir * 12);
    }
    return true;
  }
  get speed() {
    const diff = this.game.prefs.difficulty;
    return diff === 'veteran' ? 85 : diff === 'cadet' ? 53 : 73;
  }
  // On an assisted finish the outboard drum takes up the slack. A
  // targeted wheel must still be in range and visible to both launchers.
  relay(post, from, range) {
    if (this.transfer !== post || !post || this.until <= 0 || post.travel >= 1) return false;
    const len = pull.subVectors(post.point, from).length();
    if (
      len > 0.5 &&
      len < range &&
      !this.game.world.col.raycast(from, pull.multiplyScalar(1 / len), len - 0.23, fixed, ray)
    )
      return true;
    return false;
  }
  land(p, dt) {
    const post = this.transfer;
    if (!post) return;
    const I = this.game.input;
    // advance() has already locked this wheel. Let switchWheel consume
    // the transfer after both hands have retracted.
    if (post.travel >= 1) return;
    if (
      !I.action('reel') ||
      p.hookMode !== 'auto' ||
      this.until <= 0 ||
      p.run.target ||
      p.grabbedBy ||
      p.dead ||
      !p.hooks.some((h) => h.winch === post)
    ) {
      this.transfer = null;
      return;
    }
    this.until -= dt;
    if (!p.hooks.some((h) => h.state === 'attached' && h.winch === post)) return;
    // Arrest the forward velocity over the remaining swing while still
    // carrying momentum across the face of the wall.
    const d = pull.subVectors(post.point, p.pos).length();
    const speed = clamp((d - 4) * 1.32, 14, 52);
    pull.setLength(speed);
    if (I.action('left') || I.action('right')) return;
    p.vel.lerp(pull, 1 - Math.exp(-dt * 10.5));
  }
  transition(p) {
    const g = this.game,
      I = g.input;
    if (
      !I.action('reel') ||
      p.hookMode !== 'auto' ||
      g.prefs.autoCycle === false ||
      g.cam.forward.z < 0.74 ||
      p.vel.z < 10 ||
      !p.hooks.every((h) => h.avenue === avenue.length && (h.state === 'attached' || h.state === 'fly'))
    )
      return;
    const sign = I.action('left') ? 1 : I.action('right') ? -1 : p.pos.x + g.cam.forward.x * 32;
    const post = this.drive.posts[sign > 0 ? 1 : 0];
    this.transfer = post;
    this.until = 1.05;
    if (!p.hooks.every((h) => this.relay(post, p.model.gearPos(h.side, hip), p.maxRange))) {
      this.transfer = null;
      return;
    }
    for (const h of p.hooks) {
      h.reset();
      p.fire(h, null, true);
      h.cool = true;
      h.retry = 0.21;
    }
    p.vel.multiplyScalar(0.66);
    g.cam.shake(0.063);
  }
  switchWheel(post) {
    const g = this.game,
      p = g.player;
    if (this.transfer === post && !this.drive.ready) {
      // The first locking pawl returns the stored travel as a kick
      // across the gate. It must pull clear of the stone buttress even
      // when the pilot keeps both triggers down.
      const side = -Math.sign(post.point.x);
      p.vel.x = side * 32;
      p.vel.y = Math.max(11, p.vel.y);
      p.vel.z = Math.min(-26, p.vel.z);
      this.kick = p.towerKick = 0.51;
      p.slingSide = -side;
      p.slingAnim = 0.4;
      p.slingGold = true;
      p.grounded = false;
      this.transfer = null;
      g.audio.jump();
      g.input.pulse('parry');
      if (!g.prefs.comfort) g.cam.impactFov = Math.max(g.cam.impactFov, 3.54);
    }
    this.sound(post.point, 0.83, 22.78, 0.57);
    if (this.drive.ready) this.reply = 'gateUp';
    else if (!this.racingMate) this.say('gateHalf');
  }
  warning(cast) {
    this.crown.cast = cast;
    this.spoken.add('kingAwake');
    this.reply = null;
    this.say('kingCall', true);
    return this.sound(cast.caster.nape.c, 0.73, 15.153, 3.11, 3.11 / cast.windup);
  }
  silence(cast) {
    if (this.crown.cast !== cast) return;
    this.crown.reset();
    const g = this.game,
      at = cast.caster.nape.c;
    g.stats.silenced = (g.stats.silenced || 0) + 1;
    g.vfx.impactRing(at, g.cam.forward, 7.5, 0x7afff6, 0.42);
    this.sound(at, 0.75, 7.42, 2.33, 1.24);
    this.reply = 'kingFail';
  }
  sound(pos, gain, at, len, pitch = 1) {
    return this.game.audio.samples?.play('rattle', pos, gain, pitch, at, len);
  }
  pass() {
    const g = this.game,
      p = g.player,
      i = this.pilot.index,
      at = avenue[i - 1];
    const last = !this.pilot.target;
    p.gas = Math.min(100, p.gas + (last ? 26 : 10));
    p.dashCD = 0;
    this.sound(null, 0.61, 3.32, 1.91, 0.88 + i * 0.087);
    if (last) this.sound(at, 0.83, 11.19, 2.83);
    g.input.pulse('latch');
    g.cam.impactFov = Math.max(g.cam.impactFov, last ? 4.3 : 2.2);
    g.vfx.impactRing(at, south, 8.8, 0x73dfff, 0.42);
    for (const arm of this.arches.gates[i - 1].hooks) g.vfx.sparks(arm, 13);
    if (i === 1) this.say(this.dax.index ? 'offMark' : 'upGate', true);
    if (last) {
      this.transition(p);
      const t = this.pilot.time;
      const best = g.prefs.avenueBest;
      // Persist only a hundredth-split finish. Never credit a phase retry.
      if (!best || Math.round(100 * t) < Math.round(100 * best)) {
        g.prefs.avenueBest = Math.max(0.01, Math.round(100 * t) * 0.01);
        savePrefs(g.prefs);
      }
    }
  }
  finish() {
    const g = this.game,
      win = this.result === 'win',
      id = g.prefs.language === 'id';
    if (this.pilot.time >= 0) {
      const you = hundredths(this.pilot.time);
      const rival = this.dax.time >= 0 ? '   ·   DAX ' + hundredths(this.dax.time) : '';
      this.message =
        (win
          ? id
            ? 'MENANG'
            : 'VICTORY'
          : this.result === 'tie'
            ? id
              ? 'SERI'
              : 'TIE'
            : id
              ? 'WAKTU'
              : 'TIME') +
        ' ' +
        you +
        rival;
      this.display = 3.7;
      this.sound(null, 0.61, 7.29, 2.3, win ? 1.13 : 0.91);
      if (win || this.result === 'lose') this.reply = win ? 'gateWon' : 'gateLost';
      g.stats.avenue = this.pilot.time;
      g.stats.duel = this.result;
    }
    this.drive.last = '';
  }
  wheelHint(g) {
    const left = this.drive.priority;
    if (
      this.marked ||
      this.drive.count !== 1 ||
      !left ||
      this.drive.link ||
      g.player.pos.distanceToSquared(left.point) > 92 * 92
    )
      return '';
    const id = g.prefs.language === 'id';
    const keys = g.input.usingPad
      ? 'LT + RT + A'
      : (id ? 'KLIK KANAN' : 'RMB') + ' + ' + formatKey(g.prefs.binds.reel);
    return (
      (g.player.cand.some((c) => c.winch === left) ? (id ? 'TARIK  ' : 'PULL  ') : id ? 'BIDIK  ' : 'AIM  ') +
      keys
    );
  }
  cue(g) {
    if (!this.marked) return '';
    const id = g.prefs.language === 'id';
    if (this.racing) {
      const progress = this.pilot.index + '/' + avenue.length;
      const rival = this.dax.time >= 0 ? hundredths(this.dax.time) : this.dax.index + '/' + avenue.length;
      return progress + '   ' + hundredths(this.pilot.elapsed(this.clock)) + '   ·   DAX  ' + rival;
    }
    const keys = g.input.usingPad
      ? 'LT + RT + A'
      : (id ? 'Klik kanan' : 'RMB') + ' + ' + formatKey(g.prefs.binds.reel);
    const best = g.prefs.avenueBest;
    return keys + (best ? '  ·  ' + (id ? 'REKOR ' : 'BEST ') + hundredths(best) : '');
  }
  prompt(g) {
    const id = g.prefs.language === 'id';
    let line = '';
    if (this.display > 0) line = this.message;
    else if (this.marked) {
      const left = Math.max(0, Math.ceil(close - this.clock));
      if (this.racing) line = (id ? 'KAMU   ' : 'YOU   ') + this.cue(g);
      else
        line = (id ? 'Balap Dax · Opsional' : 'Race Dax · Optional') + '   ' + left + ' s   ·   ' + this.cue(g);
    }
    if (!line) return false;
    const el = document.getElementById('obj');
    if (this.lastLine !== line || el.textContent !== line) {
      this.lastLine = line;
      el.textContent = line;
      this.drive.last = '';
    }
    return true;
  }
  update(dt) {
    if (!this.inFlight) return;
    const g = this.game,
      p = g.player;
    this.cooldown -= dt;
    // Avoid cutting the last word off a fast rider's previous cue.
    // In particular a rapid counter can take less than a second.
    const voice = g.audio.dialogue;
    if (this.reply && (!voice.key || voice.time >= voice.until)) {
      this.say(this.reply, true);
      this.reply = null;
    }
    this.kick = Math.max(0, this.kick - dt);
    this.display -= dt;
    this.land(p, dt);
    if (this.open) {
      this.clock += dt;
      const alive = !this.cpl.downed,
        command = g.squad.rallyT > 0 || !!g.squad.focusTarget?.alive;
      if (
        this.pilot.update(p.pos, this.clock, dt, !p.dead && !p.grabbedBy && !p.run.target && !g.cannon.mounted)
      )
        this.pass();
      this.dax.update(this.cpl.pos, this.clock, dt, alive);
      this.judge(command, !alive || (this.pilot.time < 0 && (!!this.drive.count || !!this.drive.link)));
      if (!this.open) this.finish();
    }
    this.arches.animate(g.elapsed, this.pilot.index, this.open);
    const e = g.engineers;
    if (this.drive.link && this.drive.link !== this.lastCog && g.input.action('reel')) {
      this.sound(this.drive.link.point, 0.56, 20, 0.66);
      this.lastCog = this.drive.link;
    }
    if (e.atGate && !this.drive.ready) this.say('shortRide');
    if (e.pinned) this.say('gateRush');
    if (g.wave >= g.maxWave && g.titans.some((t) => t.type === 'founder' && t.alive && !t.invocation))
      this.say('kingAwake');
  }
}
