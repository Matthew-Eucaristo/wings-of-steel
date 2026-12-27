import { Vector3 } from 'three';
import { Ordnance } from '../bell/ordnance.js';
import { cast, solution } from './volley.ts';
import { launch, round, travel } from '../combat/ballistics.ts';

const shot = round();
const target = new Vector3();
const degree = Math.PI / 180;
export const WEST = 'West';

export class Watch {
  constructor(line, game, mats) {
    this.line = line;
    this.game = game;
    this.rounds = new Ordnance(mats);
    this.aim = new Vector3();
    this.mark = new Vector3();
    this.path = new Vector3();
    this.reset();
  }
  reset() {
    this.active = null;
    this.giant = null;
    this.post = null;
    this.boss = null;
    this.hint = null;
    this.wave = 0;
    this.index = 0;
    this.delay = 5;
    this.voiceTime = 0;
    this.turns = 0;
    this.once = new Set();
    this.decline();
  }
  get pending() {
    return !!this.active && !this.active.returned;
  }
  get remaining() {
    const b = this.active;
    if (b) return Math.max(0, b.siege.time - b.age);
    if (this.giant) return Math.max(0, 0.95 - this.giant.stateT);
    return 0;
  }
  say(key, repeat = false, urgent = false) {
    if (!key || (!repeat && this.once.has(key))) return false;
    const a = this.game.audio.dialogue;
    if (!urgent && (this.voiceTime > 0 || (a.key && a.time < a.until))) return false;
    a.say(key, true);
    this.once.add(key);
    this.voiceTime = urgent ? 2.3 : 3.25;
    return true;
  }
  warmUp() {
    const g = this.game;
    const gun = g.cannon.mounted;
    if (!gun && !this.turns && g.cannon.nearCannon && this.wave < 2) this.say('mountBell');
    if (gun && !this.turns) this.say('launchBell');
    if (this.turns && this.hint === 'launch' && this.say('caughtBell')) this.hint = null;
    if (this.boss?.alive) {
      if (!this.boss.armor) this.say('neckBell');
      else this.say('forgeBell');
    }
  }
  release() {
    this.decline();
    this.giant = null;
    this.active = null;
    this.post = null;
    this.delay = this.game.wave === 4 ? 6.4 : 9;
  }
  approach(dt) {
    const g = this.game;
    if (this.wave !== g.wave) {
      this.wave = g.wave;
      this.delay = g.wave <= 1 ? 6.6 : 3;
      this.index = 0;
    }
    this.voiceTime = Math.max(0, this.voiceTime - dt);
    if (this.pending) return;
    if (this.giant) {
      if (!this.post.hp || !this.giant.alive || this.giant.state !== 'throw' || this.giant.armCut[1] > 1.2)
        this.release();
      return;
    }
    if (this.wave === 4 && !this.boss) this.boss = g.titans.find((t) => t.isBoss && t.alive);
    this.warmUp();
    if (this.index > (this.wave < 3 ? 0 : 1) && !this.boss?.alive) return;
    this.delay -= dt;
    if (!this.wave || this.delay > 0) return;
    this.delay = 0.32;
    let giant = null,
      post = null,
      best = -Infinity;
    for (const t of g.titans) {
      if (
        !t.alive ||
        t.state !== 'chase' ||
        t.blind > 0 ||
        t.armCut[1] > 1.2 ||
        t.legCut > 0 ||
        t.invocation ||
        t.type === 'crawler'
      )
        continue;
      const o = t.root.position;
      for (const gun of this.line.posts) {
        if (gun.hp <= 0) continue;
        const d = Math.hypot(o.x - gun.pos.x, o.z - gun.pos.z);
        if (d < 38 || d > 147) continue;
        // Alternate between intact posts. The captain and heavy infantry
        // have priority while their throwing arms remain usable.
        const v = (t.isBoss ? 70 : t.type === 'tank' ? 11 : 0) - Math.abs(d - 97) * 0.17;
        const score = v + ((gun.name === WEST) === ((this.wave + this.index) % 2 === 1) ? 15 : 0);
        if (score > best) {
          giant = t;
          post = gun;
          best = score;
        }
      }
    }
    if (!giant) return;
    this.index++;
    this.post = post;
    this.giant = giant;
    giant.setState('throw');
    this.say(post.name === WEST ? 'smelt' : 'eastCrew', true);
    g.audio.roar(giant.root.position, giant.height, 0.54);
  }
  aimAt(t) {
    return this.giant === t && this.post?.hp > 0 ? this.post.pos : null;
  }
  throw(t, hand) {
    if (t !== this.giant) return false;
    if (!this.post?.hp) {
      this.release();
      return true;
    }
    const g = this.game;
    target.copy(this.post.pos).y += 0.13;
    const b = g.spawnBoulder(hand, target, t.isBoss ? 1.39 : 1.19, t, true);
    const time = cast(b.vel, hand, target);
    b.siege = { destination: this.post, time };
    this.rounds.arm(b);
    if (b.mark) {
      b.mark.position.copy(target);
      b.mark.scale.setScalar(3.93);
    }
    this.active = b;
    this.giant = null;
    g.vfx.flash(hand, 3.2, 0xff8e43);
    g.audio.samples?.play('knocks', null, 0.44, 3.51 / time, 22.7, 3.52);
    if (!g.cannon.mounted && g.player.combatStyle !== 'pistols') this.say(t.isBoss ? 'slagBell' : 'slingBell');
    return true;
  }
  decline() {
    this.time = 0;
    this.snap = false;
    this.clear = false;
  }
  sight(mount, forward, canShoot) {
    this.decline();
    const rock = this.active;
    if (!mount || !rock || !this.post) return;
    const t = solution(this.aim, mount.pos, rock);
    if (!t || this.aim.dot(forward) < 0.5) return;
    this.time = t;
    const g = this.game;
    this.clear = !travel(g.world.col, launch(shot, mount.pos, this.aim), t);
    this.mark.copy(mount.pos).addScaledVector(this.aim, 25).y += 1.26;
    this.path.copy(shot.pos);
    const tolerance = g.input.usingPad ? 7 : 4;
    this.snap = this.clear && canShoot && this.aim.dot(forward) >= Math.cos(degree * tolerance);
  }
  record(rock, parried = false) {
    if (rock !== this.active) return;
    const g = this.game;
    if (parried) this.rounds.color(rock, true);
    g.stats.stopped = (g.stats.stopped || 0) + 1;
    if (!parried) {
      g.hud.hitmarker('armor');
      g.hud.toast(g.prefs.language === 'id' ? 'PROYEKTIL DICEGAT' : 'SHELL INTERCEPTED', 1.2);
      g.input.pulse('parry');
      g.audio.steelClash(rock.pos);
    }
    this.release();
  }
  strike(rock) {
    if (rock !== this.active) return;
    const gun = this.post;
    this.release();
    if (!gun.hp || rock.returned || rock.pos.distanceToSquared(gun.pos) > 32) return;
    const g = this.game;
    gun.hp = Math.max(0, gun.hp - (rock.source?.isBoss ? 35 : 25) * (g.campaignRules?.injury ?? 1));
    g.vfx.sparks(gun.pos, 29);
    g.audio.samples?.play('boom', gun.pos, 1);
    this.line.damage(g, gun);
  }
}
