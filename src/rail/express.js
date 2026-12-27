import { impactDamage } from '../campaign/rules.js';
import { Vector3, MathUtils } from 'three';
import { Escort, line, draw } from '../air/escort.js';
import { Runner } from './runner.js';
import { Signals } from './signals.js';
import { Track } from './track.js';
import { WindowSeat } from './film.js';
import { Service, carIndex, VIADUCT as rail, DEPARTURE, ROOF, RUNS, onRail, railVelocity } from './service.ts';
import { formatKey } from '../util.js';
import { AIRYARD } from '../field.js';
import { clearLine, ORBIT } from '../physics/orbit.ts';

const v = () => new Vector3(),
  probe = v(),
  guide = v(),
  targetSpeed = v(),
  aim = v(),
  rungs = v();
const { clamp } = MathUtils;
const carLength = rail.length,
  top = rail.height + ROOF;
export class Express extends Escort {
  constructor(g) {
    super(g);
    this.railMode = true;
    this.signals = new Signals(g);
    this.track = new Track(g.world.col, g.world.airyard.line);
    this.cable = line(g, 0x7ef7ff, true);
    this.arcs = [line(g, 0xf34426), line(g, 0xf34426)];
    this.haul = v();
    this.drift = v();
  }
  preload() {
    this.game.audio.samples?.express?.();
  }
  reset() {
    this.preload();
    this.path = new Service();
    this.runners = [];
    this.liftCD = this.supplyT = this.timer = this.smoke = 0;
    this.announced = new Set();
    this.returning = this.delivered = this.airborne = false;
    this.tow = null;
    this.last = '';
    this.signals.open(this.game.world.col);
    this.track.open(DEPARTURE);
    this.signals.pose(this);
    this.braking = false;
  }
  stop() {
    this.letters?.stop();
    this.signals.close(this.game.world.col);
    this.track.close();
    this.runners = [];
    this.release();
    for (const r of this.arcs) r.mesh.visible = false;
  }
  movie(end) {
    this.letters ??= new WindowSeat(this.game, this);
    this.letters.begin(end);
    return this.letters;
  }
  get progress() {
    return (this.path.distance - DEPARTURE) / (RUNS.at(-1).marker - DEPARTURE);
  }
  get pending() {
    return !!this.path.phase && (!this.path.docked || (this.path.phase === RUNS.length && !this.delivered));
  }
  get deck() {
    return this.track.deck[carIndex(this.path.distance, this.game.player.pos)];
  }
  get onDeck() {
    const p = this.game.player;
    return p.grounded && this.track.frames.includes(p.platform) && p.pos.y >= top - 0.3;
  }
  get target() {
    let best = null,
      distance = Infinity;
    for (const r of this.runners) {
      if (!r.host.alive) continue;
      const weight = r.charging ? -r.focus : r.host.nape.c.distanceToSquared(this.game.player.pos);
      if (weight < distance) {
        best = r.host;
        distance = weight;
      }
    }
    return best;
  }
  get needCable() {
    if (this.tow) return true;
    if (this.onDeck) return false;
    const g = this.game,
      p = g.player,
      t = this.target;
    if (p.run.target || p.run.opening) return false;
    return (
      this.returning ||
      p.pos.y < top - 11 ||
      !t ||
      t.nape.c.distanceToSquared(p.pos) > ORBIT.reach ** 2 ||
      !clearLine(g.world.col, p.pos, t.nape.c)
    );
  }
  get goal() {
    if (!this.path.phase || this.game.won || this.game.player.dead) return null;
    if (this.needCable) return this.deck;
    if (this.switchInRange) return this.signals.goal;
    const p = this.game.player,
      t = this.target;
    return t && t !== p.lock && t !== p.run.target ? t.nape.c : null;
  }
  get switchInRange() {
    return (
      this.onDeck &&
      !this.target &&
      this.signals.goal &&
      this.signals.goal.distanceToSquared(this.game.player.pos) < 164 * 164
    );
  }
  get name() {
    return this.switchInRange
      ? this.id
        ? 'Tuas'
        : 'Switch'
      : this.needCable
        ? this.id
          ? 'Kereta'
          : 'Valley Line'
        : this.target?.label || '';
  }
  get status() {
    const t = this.target?.runner;
    if (t?.charging) {
      const remaining = ((1 - t.focus) * t.windup).toFixed(1);
      return (
        (t.spec.car ? (this.id ? 'GERBONG ' : 'CAR ') + t.spec.car : this.id ? 'LOKOMOTIF' : 'ENGINE') +
        ' · ' +
        remaining +
        's'
      );
    }
    if (this.returning)
      return this.onDeck
        ? this.id
          ? 'JALUR AMAN'
          : 'ALL CLEAR'
        : this.id
          ? 'KEMBALI KE KERETA'
          : 'GET ABOARD';
    const left = Math.round(this.path.leg?.marker - this.path.distance);
    if (!left) return this.id ? 'DI SINYAL' : 'AT SIGNAL';
    return (this.id ? 'SINYAL · ' : 'SIGNAL · ') + left + ' m';
  }
  placePilot() {
    const g = this.game,
      p = g.player;
    this.track.place(this.path.distance);
    p.pos.copy(this.track.deck[2]);
    p.pos.y += 0.921;
    p.vel.setScalar(0);
    p.grounded = true;
    p.platform = this.track.frames[2];
    g.cam.target.copy(p.pos);
    p.animate(0);
  }
  launch(wave) {
    const g = this.game;
    if (!this.path.start(wave)) return;
    g.wave = wave;
    this.braking = false;
    this.runners = this.path.leg.runners.map((spec) => new Runner(this, spec));
    g.spawnQueue.length = 0;
    g.wavePlan = { types: [], boss: null, aliveCap: this.runners.length };
    this.waveLabel();
    if (wave > 1) {
      g.player.run.next = this.target;
      this.whistle(0.43);
    }
    this.say(['', 'east', 'rush', 'warden'][wave], true);
    this.prompt();
  }
  waveLabel() {
    document.getElementById('wave').textContent =
      (this.id ? 'KERETA' : 'VALLEY LINE') + '   ·   ' + this.game.wave + ' / ' + RUNS.length;
  }
  whistle(volume = 0.72) {
    this.game.audio.samples?.play('valley', null, volume, 0.91, 0.24, 4.18);
  }
  warn(r) {
    this.game.audio.wireChime();
    this.say(r.spec.car === 6 ? 'lastCar' : r.host.isBoss ? 'bell' : 'fist');
  }
  damage(amount, where) {
    const g = this.game;
    amount = impactDamage(g, amount);
    if (g.player.dead || g.won || !this.path.hit(amount)) return;
    const remaining = this.path.integrity;
    g.engineers.districtHP = remaining;
    g.audio.samples?.play('boom', where, 1.1, 0.86);
    g.vfx.sparks(where, 36);
    g.vfx.steam(where, 2.5, 7);
    g.vfx.flash(where, 3.6, 0xff8f36);
    g.cam.shake(0.34);
    g.hud.toast((this.id ? 'KERETA' : 'VALLEY LINE') + '   −' + amount + '%', 1.23);
    if (!remaining) {
      this.release();
      g.player.die('train');
    } else if (remaining <= 33) this.say('bent', true);
  }
  grab() {
    const g = this.game,
      p = g.player;
    if (this.tow) return this.release();
    if (this.liftCD > 0 || !this.path.intact || g.won || p.dead || !g.story.allowWaves()) return;
    if (this.onDeck) {
      this.supply();
      return;
    }
    p.cancelStrike();
    p.run.end();
    p.run.forget();
    for (const h of p.hooks) p.release(h);
    p.vaultTime = p.wallT = 0;
    const car = carIndex(this.path.distance, p.pos);
    const from = Math.hypot(p.pos.x - AIRYARD.x, p.pos.z - AIRYARD.z) - rail.radius;
    this.tow = { age: 0, car, side: Math.sign(from) || 1, moveIn: p.pos.y >= top + 3 };
    g.audio.samples?.play('valley', null, 0.53, 1.24, 15.93, 2.88);
    this.say('wire');
  }
  release() {
    this.tow = null;
    this.cable.mesh.visible = false;
    this.liftCD = 0.34;
  }
  // Pull clear of the fascia first, then bank onto the moving roof.
  // Feed forward rail speed until the boot actually touches the train.
  winch(dt) {
    const g = this.game,
      p = g.player,
      q = this.tow;
    if (!q) return;
    q.age += dt;
    if (this.onDeck || p.hooked || p.run.target || g.input.actionPressed('boost') || q.age > 9) {
      this.release();
      return;
    }
    if (p.pos.y >= top + 3) q.moveIn = true;
    const station = this.path.distance - carLength * q.car;
    const rim = q.side * 7.6;
    onRail(this.haul, station, q.side * 2.46, ROOF);
    railVelocity(targetSpeed, station, this.path.speed);
    const at = this.track.deck[q.car];
    const d = Math.hypot(at.x - p.pos.x, at.z - p.pos.z);
    if (q.moveIn) {
      aim.copy(at);
      aim.y += 0.64 + clamp((d - 1.3) * 0.82, 0, 5.7);
    } else {
      // When below an arch, lead the pilot out through the open side
      // before adding lift. Sliding along the stone keeps collision live.
      const angle = Math.atan2(p.pos.x - AIRYARD.x, p.pos.z - AIRYARD.z);
      const off = Math.abs(Math.hypot(p.pos.x - AIRYARD.x, p.pos.z - AIRYARD.z) - rail.radius);
      const low = p.pos.y < rail.height - 2.6 && off < 6.1;
      onRail(aim, low ? angle * rail.radius : station, rim, low ? p.pos.y - rail.height : ROOF + 7.4);
    }
    const distance = guide.subVectors(aim, p.pos).length();
    guide.multiplyScalar(Math.min(4.4, 74 / Math.max(0.01, distance)));
    guide.addScaledVector(targetSpeed, aim.y < rail.height ? 0 : 1);
    guide.y += 1.8;
    if (q.moveIn && d < 1.9) guide.y = Math.min(guide.y, -2.4);
    p.vel.lerp(guide, 1 - Math.exp(-dt * 13.8));
    p.grounded = false;
  }
  before(dt) {
    const g = this.game,
      p = g.player,
      path = this.path;
    if (g.won || p.dead || !g.story.allowWaves()) return;
    this.timer += dt;
    this.liftCD -= dt;
    this.supplyT -= dt;
    const riding = (this.aboard = this.onDeck);
    const nearest = this.deck.distanceTo(p.pos);
    path.step(dt, !!this.target, riding, nearest);
    this.track.place(path.distance, p);
    if (riding) {
      this.drift.copy(this.track.carry).multiplyScalar(1 / Math.max(dt, 0.0001));
      g.cam.yaw += (path.speed * dt) / rail.radius;
      this.supply();
    }
    if (!this.braking && path.leg.marker - path.distance < 14 && path.speed > 3) {
      this.braking = true;
      g.audio.samples?.play('valley', null, 0.34, 0.94, 19.42, 3.37);
    }
    this.signals.update(this, dt);
    this.winch(dt);
  }
  update() {
    const g = this.game,
      p = g.player,
      path = this.path;
    if (!path.phase || g.won || p.dead || !g.story.allowWaves()) return;
    if (!this.aboard && this.onDeck) {
      const c = carIndex(path.distance, p.pos);
      railVelocity(this.drift, path.distance - c * carLength, path.speed);
      p.vel.sub(this.drift);
      // Wheels absorb fore-aft slip. Preserve a deliberate sprint.
      p.vel.x = clamp(p.vel.x, -9, 9);
      p.vel.z = clamp(p.vel.z, -9, 9);
      this.supply();
    } else if (this.aboard && !this.onDeck && !p.run.target && !p.hooked) {
      p.vel.add(this.drift);
    }
    if (this.tow) {
      if (this.onDeck) this.release();
      else draw(this.cable, g, p.model.gearPos(1, probe), this.haul, 0.069, -0.15);
    }
    for (let i = 0; i < this.arcs.length; i++) {
      const r = this.runners[i];
      if (r?.host.alive && r.charging)
        draw(this.arcs[i], g, r.hand, r.impact, 0.058 + 0.076 * r.focus, 1.52, 0.45 + 0.37 * r.focus);
      else this.arcs[i].mesh.visible = false;
    }
    g.engineers.districtHP = path.integrity;
    if (path.integrity <= 58 && this.timer >= this.smoke) {
      this.smoke = this.timer + 0.1;
      g.vfx.steam(rungs.copy(this.track.deck[0]).setY(top + 0.48), 1.9, 4);
      if (path.integrity < 33) g.vfx.sparks(this.track.deck[0], 3);
    }
    if (!this.target) {
      if (path.phase === RUNS.length) {
        this.returning = true;
        if (!this.onDeck) this.say('clearLine');
        if (this.onDeck && path.docked) this.delivered = true;
      } else this.say('breakfast');
    } else if (path.phase === 3 && path.age > 4.2 && this.target.armor) this.say('bell');
    this.prompt();
  }
  prompt() {
    const g = this.game,
      p = g.player,
      pad = g.input.usingPad,
      b = g.prefs.binds;
    const orbit = '[' + (pad ? 'L3' : formatKey(b.orbit)) + '] ';
    const cable =
      '[' + (pad ? 'R3' : formatKey(b.interact)) + '] ' + (this.id ? 'Naik ke atap' : 'Back to roof');
    const id = this.id,
      t = this.target,
      r = p.run;
    const gun = p.combatStyle === 'pistols';
    const attack = pad ? 'X' : 'LMB';
    let text;
    if (this.tow) text = id ? 'Kabel tertaut. Tekan lagi untuk lepas.' : 'Cable taut. Press again to release.';
    else if (r.opening) text = (id ? 'Lepas lalu tahan lagi ' : 'Release and rehook ') + orbit;
    else if (r.target)
      text =
        (gun
          ? id
            ? 'Bidik tengkuk · '
            : 'Aim for the nape · '
          : id
            ? 'Cincin emas · Tebas dengan '
            : 'Gold ring · Cut with ') + attack;
    else if (this.needCable) text = cable;
    else if (this.switchInRange) {
      const key = pad ? 'LT + A' : formatKey(b.hookL) + ' + ' + formatKey(b.reel);
      const pull = this.signals.link;
      text =
        '[' +
        key +
        '] ' +
        (pull
          ? (id ? 'Tarik ' : 'Pull ') + Math.round(pull.travel * 100) + '%'
          : id
            ? 'Tuas emas · Perbaiki kereta'
            : 'Gold switch · Repair train');
    } else if (this.returning)
      text = id ? 'Tetap di atap sampai melewati celah.' : 'Stay aboard through the pass.';
    else if (!t) text = id ? 'Bekal terisi. Awasi kedua sisi.' : 'Refitted. Watch both sides.';
    else if (gun) text = orbit + (id ? 'Kait dan tembak tengkuk · ' : 'Orbit and shoot the nape · ') + attack;
    else if (t.runner.charging)
      text = id ? 'Potong lengan atau tebas tengkuk!' : 'Cut the raised arm or take the nape!';
    else
      text =
        orbit +
        (id ? 'Kait tengkuk · ' : 'Orbit the nape · ') +
        (this.onDeck ? (id ? 'Tebas saat emas' : 'Strike on gold') : cable);
    if (text !== this.last) {
      this.last = text;
      document.getElementById('obj').textContent = text;
    }
  }
}
