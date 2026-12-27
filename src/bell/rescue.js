import { Vector3, MathUtils } from 'three';
import { Escort } from '../air/escort.js';
import { formatKey } from '../util.js';
import { clearLine, ORBIT } from '../physics/orbit.ts';
import { metalDetail } from './ironwork.js';
import { Walker } from './walker.js';
import { Hull } from './hull.js';
import { Seal } from './lock.js';
import { Siege } from './siege.ts';
import { Battery } from './battery.js';
import { Updraft } from './updraft.js';
import { towerDecks } from './layout.js';
import { Wreckage } from './wreckage.js';
import { Refuge } from './refuge.js';
import { LastKnock } from './film.js';

const { damp, smootherstep } = MathUtils;
const hit = new Vector3(),
  plume = new Vector3(),
  up = new Vector3(0, 1, 0);
const probe = new Vector3(),
  goal = new Vector3();
function balcony(deck, out) {
  return out.set(deck.x + Math.sin(deck.yaw) * 14.16, deck.deck + 0.81, deck.z + Math.cos(deck.yaw) * 14.16);
}

export class BellRescue extends Escort {
  constructor(g) {
    super(g);
    this.bellMode = true;
    this.machine = new Walker(g);
    this.hull = new Hull(this.machine);
    this.battery = new Battery(this);
    this.signals = new Refuge(this);
    this.rubble = new Wreckage(this);
    this.lift = new Updraft(this);
    this.chassisDetail = metalDetail(this.machine.root);
    this.doorDetail = metalDetail(this.signals.group);
    this.scrapDetail = this.rubble.all.map((f) => ({ root: f.root, select: metalDetail(f.root) }));
  }
  detail(eye, quality, zoom) {
    this.chassisDetail(eye, quality, zoom);
    this.doorDetail(eye, quality, zoom);
    for (const item of this.scrapDetail) if (item.root.visible) item.select(eye, quality, zoom);
  }
  preload() {
    this.game.audio.samples?.carillon?.();
  }
  reset() {
    this.preload();
    this.path = new Siege(this.game.campaignRules?.pressure);
    this.target = null;
    this.delivered = false;
    this.timer = this.broken = this.supplyT = this.smoke = this.age = 0;
    this.last = '';
    this.announced = new Set();
    this.rubble.reset();
    this.machine.reset();
    this.hull.enable();
    this.signals.open();
    this.battery.reset();
    this.lift.reset();
  }
  stop() {
    this.letters?.stop();
    this.rubble.reset();
    this.hull.close();
    this.signals.close();
    this.battery.reset();
    this.target = null;
  }
  movie(end) {
    this.letters ??= new LastKnock(this.game, this);
    this.letters.begin(end);
    return this.letters;
  }
  get progress() {
    const t = this.target;
    return (this.path.strikes + (t?.alive ? (t.ratio + 1 - t.hp / t.napeHP) * 0.5 : 0)) / 3;
  }
  get deck() {
    return this.machine.center;
  }
  get pending() {
    return this.path.phase > 0 && (!this.path.docked || (this.path.phase === 3 && !this.delivered));
  }
  get name() {
    return this.target?.label || '';
  }
  get goal() {
    const g = this.game,
      t = this.target;
    if (!t?.alive || g.won || g.player.dead || g.player.run.target === t || g.player.lock === t) return null;
    return t.nape.c;
  }
  get warning() {
    const id = this.id;
    switch (this.path.attack) {
      case 'fist':
        return id ? 'SAPUAN' : 'SWEEP';
      case 'alarm':
        return id ? 'GELOMBANG' : 'SHOCKWAVE';
      case 'volley':
        return id ? 'TEMBAKAN' : 'BARRAGE';
      default:
        return '';
    }
  }
  get status() {
    if (this.warning)
      return this.warning + ' · ' + Math.max(0, this.path.windup - this.path.clock).toFixed(1) + 's';
    const id = this.id;
    if (this.signals.hint) return (id ? 'MENARA AMAN · ' : 'SAFE · ') + this.path.sheltered + '/8';
    if (this.lift.cooldown > 0) return (id ? 'UAP · ' : 'LIFT · ') + this.lift.cooldown.toFixed(1) + 's';
    if (!this.target) return id ? 'PENGUNCI LEPAS' : 'DRIVE CUT';
    if (this.target.flying) return id ? 'KEJAR MAHKOTA' : 'CROWN IN FLIGHT';
    return this.target.armor ? (id ? 'CABUT PASAK' : 'PULL PIN') : id ? 'TEBAS' : 'CUT DRIVE';
  }
  get onDeck() {
    const p = this.game.player;
    if (!p.grounded || p.platform) return false;
    return towerDecks.some(
      (deck) => balcony(deck, probe).distanceToSquared(p.pos) < 63 && Math.abs(probe.y - p.pos.y) < 0.72,
    );
  }
  // Restore physical state from the same phase boundary as the clock.
  restore() {
    const m = this.machine;
    const { age, phase } = this.path;
    this.timer = age;
    this.signals.restore();
    for (let i = 0; i < phase; i++) m.fallen[i] = m.opening[i] = 1;
    m.index = phase;
    if (phase === 2) m.lift = 1;
    m.animate(age);
    this.hull.sync();
  }
  placePilot() {
    const g = this.game,
      p = g.player;
    const m = this.machine;
    m.index = this.path.phase;
    m.animate(this.timer, this.path.age);
    this.hull.sync();
    balcony(towerDecks[0], p.pos);
    // After a retry the seal can be on the far side of the walker. Use
    // the closest launch with a clear line, even if the clock has turned.
    if (this.path.phase) {
      m.locks[m.index].box.getWorldPosition(goal);
      let best = Infinity;
      for (const deck of towerDecks) {
        const d = balcony(deck, probe).distanceTo(goal);
        if (d < best && clearLine(g.world.col, probe, goal)) {
          best = d;
          p.pos.copy(probe);
        }
      }
    }
    p.vel.setScalar(0);
    p.grounded = true;
    p.platform = null;
    p.animate(0);
  }
  launch(phase) {
    const g = this.game,
      m = this.machine;
    if (!this.path.start(phase)) return;
    m.index = phase - 1;
    this.broken = this.age = 0;
    m.lift = phase === 3 ? 1 : 0;
    m.animate(this.timer, this.path.age);
    this.hull.sync();
    const t = (this.target = new Seal(this, m.index));
    g.titans.push(t);
    g.wave = phase;
    g.spawnQueue.length = 0;
    g.wavePlan = { types: [], boss: null, aliveCap: 1 };
    if (phase > 1) g.player.run.next = t;
    this.waveLabel();
    this.say(['', 'brassPin', 'nextTower', 'engineRoom'][phase], true);
    this.prompt();
  }
  waveLabel() {
    document.getElementById('wave').textContent =
      (this.id ? 'BENTENG' : 'BELLWALKER') + '   ·   ' + this.game.wave + ' / 3';
  }
  grab() {
    if (this.onDeck) this.supply();
    this.lift.launch();
  }
  feedback(t, result, dmg, point, source, cut) {
    if (t !== this.target) return;
    const m = this.machine,
      g = this.game,
      p = g.player;
    const heavy = result === 'kill' || result === 'armor-break';
    const blocked = result === 'armor' || result === 'deflect';
    const melee = source === 'blade';
    const id = this.id;
    const direction = hit.subVectors(point, p.pos).normalize();
    m.flash = heavy ? 1 : 0.52;
    m.hurt = heavy ? 1 : Math.max(0.4, m.hurt);
    g.vfx.sparks(point, heavy ? 38 : 13);
    g.vfx.flash(point, heavy ? 4 : 2, blocked ? 0xff9644 : 0xfff5b1);
    g.hud.hitmarker(heavy ? 'kill' : blocked ? 'armor' : 'hit');
    if (heavy) {
      g.vfx.armorShatter(point, direction);
      g.vfx.steam(point, 3.36, 2.13);
      g.audio.armorShatter(point);
      g.triggerImpact(melee ? 0.106 : 0.066, 0.045, 0.27, 0.23, 0.79);
      g.flash = 0.14;
      g.cam.hitJolt(0.85, 0.11);
    } else {
      g.audio.steelClash(point);
      g.triggerImpact(0.037, 0.16, 0.126, 0.56, 0.39);
      g.cam.hitJolt(0.33, 0.08);
    }
    if (result === 'kill') {
      this.target = null;
      this.rubble.fracture(t);
      if (t.flying) m.kite.stop();
      this.path.clear();
      t.playerKill = true;
      g.kills++;
      p.combo++;
      p.comboT = 9;
      g.stats.bestCombo = Math.max(g.stats.bestCombo, p.combo);
      g.stats.bestAir = Math.max(g.stats.bestAir || 0, p.run.chain);
      g.vfx.impactRing(point, up, 17, 0xffc764, 0.48);
      g.vfx.doubleCrossSlash(point, g.cam.camera.quaternion, 6.16);
      g.cam.shake(0.41);
      if (melee) g.cam.triggerExecution(point);
      g.hud.pop(point, dmg, 'kill');
      g.hud.combo(p.combo);
      g.hud.killFeed(id ? 'KAMU' : 'YOU', t.label, p.combo);
      const headline = cut?.perfect
        ? id
          ? 'TEBASAN SEMPURNA'
          : 'PERFECT CUT'
        : source === 'counter'
          ? id
            ? 'SERANGAN BALIK'
            : 'RETURN TO SENDER'
          : id
            ? 'PENGUNCI LEPAS'
            : 'DRIVE CUT';
      g.hud.toast(headline + ' · ' + this.path.strikes + ' / 3', 0.95);
      this.battery.reset();
      this.broken = 0.001;
      if (t.index === 2) {
        this.say('bentKnee', true);
        // The fight has ended. No stray projectile or landing during the
        // collapse can turn the rescue into a death between the two shots.
        p.invuln = 5;
        g.audio.samples?.play('founder', null, 1.38, 0.93, 19.96, 5.4);
      } else {
        g.audio.samples?.play('founder', point, 1.78, 1.37, 19.99, 2.74);
      }
    } else if (result === 'armor-break') {
      this.rubble.eject(t);
      this.path.interrupt();
      m.opening[t.index] = 1;
      this.say('pinFree', true);
      g.hud.pop(point, id ? 'PASAK LEPAS' : 'PIN FREE', 'kill');
      g.hud.toast(
        (id ? 'PASAK LEPAS' : 'PIN FREE') +
          '<br><span>' +
          (id ? 'Serang penggerak dari belakang' : 'Strike the drive from behind') +
          '</span>',
        1.26,
      );
    } else if (blocked) {
      g.hud.pop(point, result === 'deflect' ? (id ? 'TERTANGKIS' : 'GUARDED') : '−' + dmg, 'small');
    } else {
      g.hud.pop(point, dmg);
      g.vfx.impactRing(point, direction, 4.4, 0xffc35d, 0.215);
      if (t.flying && !m.kite.active) {
        m.kite.launch(Math.sign(p.vel.x) || 1, this.path.pressure);
        this.path.recovery = Math.min(this.path.recovery, 0.44);
        g.audio.samples?.play('founder', t.nape.c, 1.29, 1.48, 15.08, 2.64);
        g.vfx.burst(t.nape.c, up, 27);
        g.vfx.flash(t.nape.c, 5.6, 0xffc451);
        g.audio.whoosh(t.nape.c, 1.54);
        g.hud.toast(id ? 'KEJAR MAHKOTA' : 'PURSUE THE CROWN', 1.06);
      } else if (cut?.cross) g.hud.toast(id ? 'TEBASAN SILANG' : 'CROSS CUT', 0.61);
    }
  }
  before(dt) {
    const g = this.game,
      p = g.player,
      m = this.machine;
    if (g.won || p.dead || !this.path.phase || !g.story.allowWaves()) return;
    this.timer += dt;
    this.age += dt;
    this.supplyT -= dt;
    this.lift.update(dt);
    this.hull.board(p);
    if (this.target) this.battery.advance(dt);
    if (this.broken) {
      const i = this.path.phase - 1;
      this.broken += dt;
      m.fallen[i] = smootherstep(this.broken, 0, 0.83);
      m.tension = damp(m.tension, 0, 9, dt);
      m.sweep = damp(m.sweep, 0, 9, dt);
      m.aimPitch = damp(m.aimPitch, 0, 5, dt);
      m.aimYaw = damp(m.aimYaw, 0, 5, dt);
      m.sound = damp(m.sound, 0, 7, dt);
      if (i === 1) m.lift = smootherstep(this.broken, 0.21, 0.93);
      if (i === 2) {
        m.kneel = smootherstep(this.broken, 0.29, 3.42);
        m.rage = 1 - m.kneel;
        if (this.broken > 3.91) this.delivered = true;
      }
    }
    m.flash = damp(m.flash, 0, 16, dt);
    m.hurt = damp(m.hurt, 0, 6, dt);
    m.animate(this.timer, this.path.age, dt);
    if (this.target?.flying) m.kite.exhaust();
    this.hull.sync(p);
    this.rubble.update(dt);
    if (this.target) {
      this.target.sync(dt);
      this.target.haul(dt);
      this.battery.resolve(dt);
      if (!p.dead) this.signals.update(dt);
      g.engineers.districtHP = this.path.integrity;
    }
  }
  update() {
    const g = this.game,
      p = g.player,
      m = this.machine,
      t = this.target;
    if (!this.path.phase || g.won || p.dead || !g.story.allowWaves()) return;
    if (this.onDeck) this.supply();
    if (t?.armor && this.age > 5.8 && t.index === 0 && !t.pulling) this.say('pinSpear');
    if (t && !p.hooked && p.pos.y < 18) this.say('liftOff');
    if (this.timer > this.smoke) {
      this.smoke = this.timer + 0.127;
      for (const side of [-1, 1]) {
        plume.set(side * 9.26, 25, -5.51).applyMatrix4(m.torso.matrixWorld);
        g.vfx.steam(plume, 1.64 + m.rage, 3.75);
      }
      if (t && !t.armor && t.hp <= t.napeHP * 0.62) g.vfx.sparks(t.nape.c, 4);
      if (m.kneel > 0.84 && !this.delivered) {
        g.vfx.dust(m.root.position, 8.23, 16);
        g.cam.shake(0.13 * (1 - m.kneel));
      }
    }
    this.prompt();
  }
  prompt() {
    const g = this.game,
      p = g.player,
      pad = g.input.usingPad,
      b = g.prefs.binds;
    const key = (name, button) => '[' + (pad ? button : formatKey(b[name])) + ']';
    const orbit = key('orbit', 'L3'),
      reel = key('reel', 'A'),
      lift = key('interact', 'R3');
    const spear = key('spear', '↓');
    const id = this.id,
      t = this.target,
      r = p.run;
    const strike = pad ? 'X' : 'LMB',
      gun = p.combatStyle === 'pistols';
    let hint;
    if (t && this.signals.hint && !r.target)
      hint =
        key('hookL', 'LT') +
        ' + ' +
        reel +
        (id ? ' Buka pintu · ' : ' Open shelter · ') +
        Math.round(this.signals.hint.travel * 100) +
        '%';
    else if (!t)
      hint =
        this.path.phase === 3
          ? id
            ? 'Benteng berlutut'
            : 'The walker kneels'
          : id
            ? 'Bersiap pindah kabel'
            : 'Get ready to rehook';
    else if (r.opening) hint = (id ? 'Lepas lalu tahan lagi ' : 'Release and rehook ') + orbit;
    else if (t.pulling)
      hint = reel + (id ? ' Tarik pasak · ' : ' Pull pin · ') + Math.floor(t.ratio * 100) + '%';
    else if (!p.hooked && !r.target && this.path.integrity < 69 && !this.signals.ready && this.age % 8 > 5.81)
      hint =
        (id ? 'Roda biru · Selamatkan warga ' : 'Blue wheels · Shelter villagers ') +
        key('hookL', 'LT') +
        ' + ' +
        reel;
    else if (!p.hooked && !r.target && (p.pos.y < 29 || !clearLine(g.world.col, p.pos, t.nape.c)))
      hint = lift + (id ? ' Naik dengan uap · ' : ' Catch the updraft · ') + orbit;
    else if (!r.target && t.nape.c.distanceToSquared(p.pos) > ORBIT.reach ** 2)
      hint = id ? 'Dekati sasaran hingga 100 m' : 'Get within 100 m of the drive';
    else if (t.armor)
      hint =
        (r.target || p.hooks.some((h) => h.owner === t) ? '' : orbit + ' + ') +
        reel +
        (id ? ' Tarik pasak · ' : ' Pull pin · ') +
        spear +
        (id ? ' Tombak' : ' Spear');
    else if (t.flying && !r.target) hint = orbit + (id ? ' Kejar mahkota' : ' Chase the crown');
    else if (!r.target) hint = orbit + (id ? ' Ayun ke belakang penggerak' : ' Swing behind the drive');
    else
      hint = gun
        ? (id ? 'Tembak penggerak dari belakang · ' : 'Shoot the drive from behind · ') + strike
        : (id ? 'Cincin emas · Tebas dengan ' : 'Gold ring · Cut with ') + strike;
    if (hint !== this.last) {
      this.last = hint;
      document.getElementById('obj').textContent = hint;
    }
  }
}
