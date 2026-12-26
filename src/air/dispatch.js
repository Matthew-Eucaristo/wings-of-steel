import { Letters } from './letters.js';
import { Vector3, MathUtils } from 'three';
import { formatKey } from '../util.js';
import { Ribbon } from '../particles.js';
import { clearLine } from '../physics/orbit.ts';
import { Packet } from './packet.js';
import { Kite } from './kite.js';
import { FLIGHT as F, Passage, SORTIES, winchVelocity } from './route.ts';

const v = (...args) => new Vector3(...args);
const probe = v(),
  ankle = v();
const $ = (key) => document.getElementById(key);

function line(g, color, steel = false) {
  const mesh = new Ribbon(g.scene, 10, {
    color,
    color2: 0xfff9b5,
    steel,
    opacity: 1,
    additive: !steel,
    fog: g.scene.fog,
  });
  mesh.points = Array.from({ length: 10 }, () => v());
  mesh.mesh.visible = false;
  return mesh;
}
function draw(r, g, a, b, width, bend = 0, alpha = 1) {
  r.mesh.visible = true;
  for (let i = 0; i < r.points.length; i++) {
    const u = i / (r.points.length - 1);
    const p = r.points[i].lerpVectors(a, b, u);
    p.y += bend * 4 * u * (1 - u);
  }
  r.set(r.points, g.cam.camera.position, width, alpha);
}

// One reusable hull. Only the current two flight leads, the reel and the
// active board are consulted during the simulation. Reset unindexes the hull.
export class Dispatch {
  constructor(g) {
    this.game = g;
    this.startZ = F.start;
    this.endZ = F.end;
    this.ship = new Packet(g.world.airyard);
    this.cable = line(g, 0x83ebff, true);
    this.sights = [line(g, 0xff581b), line(g, 0xff581b)];
    this.hoist = v();
  }
  reset() {
    this.game.audio.samples?.airmail?.();
    this.path = new Passage();
    this.kites = [];
    this.returning = false;
    this.timer = 0;
    this.speedup = 1;
    this.announced = new Set();
    this.supplyT = 0;
    this.smoke = 0;
    this.tow = null;
    this.liftCD = 0;
    this.last = '';
    this.ship.launch(this.path.origin);
  }
  stop() {
    this.tow = null;
    this.letters?.stop();
    this.ship.berth();
    this.cable.mesh.visible = false;
    for (const r of this.sights) r.mesh.visible = false;
    this.kites = [];
  }
  movie(end) {
    this.letters ??= new Letters(this.game);
    this.letters.begin(end);
    return this.letters;
  }
  get id() {
    return this.game.prefs.language === 'id';
  }
  get goal() {
    if (!this.path.phase || this.game.won || (this.returning && this.onDeck)) return null;
    const p = this.game.player;
    if (this.tow || this.returning || p.pos.y < this.ship.deck.y - 30) return this.tow?.aim ?? this.ship.deck;
    const foe = this.target;
    return foe && p.lock !== foe && p.run.target !== foe ? foe.nape.c : null;
  }
  get name() {
    if (this.tow || this.returning || this.game.player.pos.y < this.ship.deck.y - 30) return 'Oriel';
    return this.target?.label || '';
  }
  get target() {
    let first = null,
      weight = Infinity;
    for (const k of this.kites) {
      if (!k.host.alive) continue;
      const w = k.charging ? -k.focus : k.host.nape.c.distanceToSquared(this.game.player.pos);
      if (w < weight) {
        first = k.host;
        weight = w;
      }
    }
    return first;
  }
  get status() {
    const threat = this.kites.find((k) => k.charging && k.host.alive);
    if (threat)
      return (
        (this.id ? 'TEMBAKAN DALAM ' : 'FIRES IN ') +
        Math.max(0, threat.windup - threat.timeOfShot).toFixed(1) +
        's'
      );
    if (this.incoming) return this.id ? 'PROYEKTIL MELUNCUR' : 'SHOT AWAY';
    const active = this.kites.reduce((n, k) => n + Number(k.host.alive), 0);
    if (active) return this.id ? active + ' PENYERANG' : active + (active > 1 ? ' RAIDERS' : ' RAIDER');
    if (this.returning && this.onDeck) return this.id ? 'MENUJU DERMAGA' : 'APPROACHING PORT';
    return this.returning
      ? this.id
        ? 'KEMBALI KE ORIEL'
        : 'RETURN TO ORIEL'
      : this.id
        ? 'JALUR AMAN'
        : 'PASSAGE CLEAR';
  }
  get pending() {
    return (
      !!this.path.phase &&
      (!this.path.docked || this.incoming || (this.path.phase === SORTIES.length && !this.delivered))
    );
  }
  get incoming() {
    return this.game.boulders.some((b) => b.source?.flight && !b.returned);
  }
  say(key, priority = false) {
    if (this.announced.has(key)) return;
    const voice = this.game.audio.dialogue;
    voice.say(key, priority);
    if (voice.key === key) this.announced.add(key);
  }
  warn() {
    if (!this.announced.has('redTrace')) this.say('redTrace');
    else this.say('spar');
    this.game.audio.wireChime();
  }
  placePilot() {
    const g = this.game,
      p = g.player;
    p.pos.copy(this.ship.deck);
    p.pos.y += 0.921;
    p.vel.setScalar(0);
    p.grounded = true;
    p.platform = this.ship.root;
    g.cam.target.copy(p.pos);
    p.animate(0);
  }
  begin() {
    const g = this.game;
    this.delivered = false;
    this.placePilot();
    this.launch(1);
    const a = this.target.nape.c,
      p = g.player.pos;
    g.cam.yaw = Math.atan2(a.x - p.x, a.z - p.z);
    g.cam.pitch = Math.atan2(a.y - p.y, Math.hypot(a.x - p.x, a.z - p.z));
    g.cam.computeAxes();
    g.cam.target.copy(p);
    g.waveT = 1.7;
    g._waveDone = false;
  }
  waveLabel() {
    $('wave').textContent = (this.id ? 'POS UDARA' : 'AIR MAIL') + '   ·   ' + this.game.wave + ' / ' + SORTIES.length;
  }
  launch(wave) {
    const g = this.game;
    if (!this.path.start(wave)) return;
    g.wave = wave;
    this.speedup = 1;
    this.kites = this.path.leg.escorts.map((spec) => new Kite(this, spec, g));
    g.spawnQueue.length = 0;
    g.wavePlan = { types: [], boss: null, aliveCap: this.kites.length };
    this.waveLabel();
    this.say(['', 'offBow', 'twoMore', 'ironBird'][wave], true);
    if (wave > 1) {
      const f = this.target;
      if (f) g.player.run.next = f;
      g.audio.horn();
    }
    this.prompt();
  }
  damage(amount, where) {
    const g = this.game;
    if (g.player.dead || g.won || !this.path.hit(amount)) return;
    g.engineers.districtHP = this.path.integrity;
    g.audio.samples?.play('boom', where, 0.9, 0.79);
    g.vfx.sparks(where, 27);
    g.vfx.flash(where, 3.55, 0xff8337);
    g.hud.toast('ORIEL   −' + amount + '%', 1.2);
    if (!this.path.intact) {
      this.release();
      g.player.die('airship');
    } else if (this.path.integrity <= 26) this.say('mayday', true);
    else if (this.path.integrity <= 59) this.say('motor', true);
  }
  // A centre ray can clear the lip by centimetres while the pilot's
  // legs are still underneath it. Keep a clear approach for the whole
  // harness, and prefer a high fairlead to a lower roller.
  approach(exclude = null) {
    const col = this.game.world.col,
      pos = this.game.player.pos;
    ankle.copy(pos);
    ankle.y -= Math.min(0.75, Math.max(0, pos.y - 0.27));
    const clear = (point) => point !== exclude && clearLine(col, pos, point);
    if (pos.y >= this.ship.deck.y + 1 && clear(this.hoist) && clearLine(col, ankle, this.hoist))
      return this.hoist;
    for (const group of [this.ship.braces, this.ship.lower]) {
      let best = null,
        range = Infinity;
      for (const candidate of group) {
        const d = candidate.distanceToSquared(pos);
        if (d < range && d > 3.3 * 3.3 && clear(candidate)) {
          best = candidate;
          range = d;
        }
      }
      if (best) return best;
    }
    return null;
  }
  grab() {
    const g = this.game,
      p = g.player;
    if (this.tow) {
      this.release();
      return;
    }
    if (this.liftCD > 0 || !this.path.intact || g.won || !g.story.allowWaves()) return;
    if (this.onDeck) {
      this.supply();
      return;
    }
    this.hoist.copy(this.ship.deck);
    this.hoist.y += 2.8;
    const aim = this.approach();
    if (!aim) {
      g.hud.toast(this.id ? 'KATROL TERHALANG · CARI SISI TERBUKA' : 'LINE BLOCKED · MOVE INTO THE OPEN', 1.1);
      g.audio.click();
      return;
    }
    p.cancelStrike();
    p.run.end();
    p.run.forget();
    for (const h of p.hooks) p.release(h);
    p.vaultTime = p.wallT = 0;
    this.tow = { aim, age: 0 };
    g.audio.samples?.play('propeller', null, 0.48, 1.08, 14.82, 2.82);
    this.say('haul');
  }
  release() {
    this.tow = null;
    this.cable.mesh.visible = false;
    this.liftCD = F.towCooldown;
  }
  get onDeck() {
    const p = this.game.player;
    return p.grounded && p.platform === this.ship.root && p.pos.y >= this.ship.deck.y;
  }
  supply() {
    const p = this.game.player;
    if (this.supplyT <= 0) {
      const needed = p.gas < 90 || p.blade < 93 || p.hp < 94 || p.spears < p.maxSpears;
      p.gas = 100;
      p.gasCylinders = p.maxCylinders;
      p.blade = 100;
      p.bladeSets = Math.max(p.bladeSets, 3);
      p.spears = p.maxSpears;
      p.pistols.reserveMags = Math.max(5, p.pistols.reserveMags);
      p.hp = Math.min(100, p.hp + 25);
      p.treat();
      p.gasReload = 0;
      this.supplyT = 3.25;
      if (needed) this.game.audio.positive?.();
    }
  }
  before(dt) {
    const g = this.game,
      p = g.player;
    if (g.won || p.dead || !g.story.allowWaves()) return;
    this.timer += dt;
    this.liftCD = Math.max(0, this.liftCD - dt);
    this.supplyT -= dt;
    const lead = this.target;
    const quiet = !lead && !this.incoming;
    this.speedup = MathUtils.damp(this.speedup, quiet ? (this.onDeck ? 4.15 : 2.36) : 1, 2.4, dt);
    this.path.step(dt * this.speedup);
    this.path.speed *= this.speedup;
    this.ship.place(this.path.origin);
    this.ship.prop.rotation.z += dt * (this.path.integrity < 52 ? 3.4 : 10.6);
    if (this.onDeck) {
      p.pos.add(this.path.delta);
      this.supply();
    }
    this.hoist.copy(this.ship.deck);
    this.hoist.y += 2.8;
    if (this.tow) {
      const reel = this.tow;
      reel.age += dt;
      if (p.hooked || p.run.target || g.input.actionPressed('boost') || reel.age > 8) {
        this.release();
        return;
      }
      const blocked = !clearLine(g.world.col, p.pos, reel.aim);
      if (blocked || winchVelocity(p.vel, p.pos, reel.aim, dt, this.path.speed)) {
        const landing = reel.aim === this.hoist && !blocked;
        const next = landing ? null : this.approach(reel.aim);
        if (next) {
          reel.aim = next;
          p.vel.multiplyScalar(0.38);
        } else {
          p.vel.multiplyScalar(0.24);
          p.vel.z += this.path.speed;
          this.release();
        }
      }
      p.grounded = false;
    }
  }
  update() {
    const g = this.game,
      p = g.player;
    if (g.won || p.dead || !g.story.allowWaves()) return;
    const path = this.path;
    g.engineers.districtHP = path.integrity;
    if (this.tow) draw(this.cable, g, p.model.gearPos(1, probe), this.tow.aim, 0.067, -0.32);
    for (let i = 0; i < 2; i++) {
      const k = this.kites[i];
      if (k?.host.alive && k.charging) {
        const length = k.muzzle.distanceTo(k.shotAt);
        draw(
          this.sights[i],
          g,
          k.muzzle,
          k.shotAt,
          0.052 + 0.112 * k.focus,
          2.25 * (length / 46) ** 2,
          0.28 + 0.55 * k.focus,
        );
      } else this.sights[i].mesh.visible = false;
    }
    if (path.integrity < 60 && this.timer >= this.smoke) {
      this.smoke = this.timer + 0.073;
      g.vfx.steam(this.ship.motors[0], 2.4, 4);
      if (path.integrity < 30) g.vfx.steam(this.ship.motors[1], 2.4, 4);
    }
    if (!this.target && !this.incoming) {
      if (path.phase === SORTIES.length) {
        this.returning = true;
        this.say('board');
        if (this.onDeck && path.docked) this.delivered = true;
      } else this.say('breath');
    }
    this.prompt();
  }
  prompt() {
    const g = this.game,
      p = g.player,
      b = g.prefs.binds;
    const pad = g.input.usingPad;
    const lift = pad ? 'R3' : formatKey(b.interact);
    const orbit = pad ? 'L3' : formatKey(b.orbit);
    const attack = pad ? 'X' : 'LMB';
    const gun = p.combatStyle === 'pistols';
    const id = this.id;
    const help = '[' + lift + '] ' + (id ? 'Naik ke kapal' : 'Return to deck');
    const t = this.target;
    let text;
    if (this.tow)
      text = id ? 'Ditarik ke atas. Tekan lagi untuk melepas.' : 'Line taut. Press again to release.';
    else if (this.returning)
      text = this.onDeck
        ? id
          ? 'Bertahan di geladak sampai pelabuhan.'
          : 'Stay aboard until the quay.'
        : (id ? 'Mendarat di Oriel. ' : 'Land on Oriel. ') + help;
    else if (p.pos.y < this.ship.deck.y - 29) text = help;
    else if (!t)
      text = this.onDeck ? (id ? 'Isi ulang selesai. Awasi langit.' : 'Refitted. Watch the horizon.') : help;
    else if (t.flight.charging && !p.run.target)
      text = (id ? 'Hentikan tembakan ke kapal! ' : 'Stop the broadside! ') + help;
    else if (p.run.opening) text = (id ? 'Lepas lalu tahan lagi ' : 'Release and rehook ') + '[' + orbit + ']';
    else if (p.run.target)
      text = gun
        ? (id ? 'Bidik tengkuk · ' : 'Aim for the nape · ') + attack
        : (id ? 'Cincin emas · ' : 'Gold ring · ') + attack;
    else
      text =
        '[' +
        orbit +
        '] ' +
        (id ? 'Kait musuh · ' : 'Orbit a raider · ') +
        (this.onDeck ? (id ? 'Tebas saat emas' : 'Strike on gold') : help);
    if (this.last !== text) {
      this.last = text;
      $('obj').textContent = text;
    }
  }
}
