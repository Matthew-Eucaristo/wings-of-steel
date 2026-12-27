import { Group, Vector3 } from 'three';
import { clearLine } from '../physics/orbit.ts';
import { Whistle } from './film.js';
import { GateDrive } from '../winches.js';
import { formatKey } from '../util.js';
import { Ambush, forestRank } from './pursuit.js';
import { Castaway, Snare } from './rescuers.js';

const at = new Vector3(),
  up = new Vector3(0, 1, 0);
const names = ['Elsa', 'Pip', 'Tripwire'];
const chirps = [
  [0.135, 1.95, 1.04],
  [3.175, 2.22, 1.04],
  [6.173, 2.49, 0.93],
  [9.73, 2.37, 0.29],
  [12.11, 4.27, 1.18],
];

// The clasp and the trap use the same hook acquisition, range and reel
// as the South Gate. A latch stops accumulating as soon as you lose it.
export class Hunt extends GateDrive {
  constructor(game, parent) {
    super();
    this.g = game;
    this.path = new Ambush(game.world.redwoods.trees, game.world.trails.paths[0]);
    this.group = new Group();
    this.group.name = 'Fourth Wing · the whistle';
    parent.add(this.group);
    this.pair = this.path.anchors.map(
      (anchor, i) => new Castaway(game, this.group, anchor, i, this.path.perches[i]),
    );
    this.trap = new Snare(game, this.group, this.path);
    this.outing = 0;
    this.open();
  }
  open() {
    this.outing++;
    this.phase = 0;
    this.phaseT = 0;
    this.time = 0;
    this.found = 0;
    this.foe = null;
    this.stage = 0;
    this.slip = 0;
    this.rush = false;
    this.early = false;
    this.nextHint = 0;
    this.posts = [];
    this.link = null;
    this.count = 0;
    this.clank = 0;
    this.last = '';
    this.path.reset();
    this.trap.reset();
    this.pair.forEach((m) => m.clear());
    this.group.visible = false;
  }
  get id() {
    return this.g.prefs.language === 'id';
  }
  get goal() {
    if (this.current) return this.current.point;
    if (this.foe?.alive) return this.foe.nape.c;
    return null;
  }
  get name() {
    if (this.current) {
      if (this.current === this.trap.post) return this.id ? 'Kawat jebakan' : names[2];
      return names[this.found];
    }
    return this.id ? 'Pelempar Batu' : 'Siege Hurler';
  }
  get intercepted() {
    return this.early || !!(this.foe && !this.foe.alive && !this.path.passed && !this.path.escaped);
  }
  rank(stats) {
    return forestRank(stats, this.found, this.path.sprung || this.intercepted);
  }
  get current() {
    return this.posts[0] ?? null;
  }
  get ready() {
    return this.current === null;
  }
  get pending() {
    return this.phase > 0 && this.found < Math.min(this.phase, 2);
  }
  get objective() {
    const id = this.id,
      pad = this.g.input.usingPad,
      reel = pad ? 'A' : formatKey(this.g.prefs.binds.reel),
      hook = pad ? 'RT' : formatKey(this.g.prefs.binds.hookR);
    if (this.link) return (id ? 'Tahan ' : 'Hold ') + reel + '  ·  ' + Math.floor(100 * this.link.travel) + '%';
    if (this.current === this.trap.post)
      return (
        (id ? 'Jebakan opsional  ·  Bidik roda  ·  ' : 'Optional trap  ·  Aim at wheel  ·  ') +
        hook +
        ' + ' +
        reel
      );
    if (this.current) {
      const count = this.found + '/2  ·  ' + this.name;
      return (
        count + (id ? '  ·  Bidik pengunci  ·  Tahan ' : '  ·  Aim at clasp  ·  Hold ') + hook + ' + ' + reel
      );
    }
    if (this.phase === 4 && this.foe?.alive) {
      if (this.foe.state === 'kneel')
        return id ? 'Dia jatuh · Serang tengkuknya!' : 'He’s down · Strike the nape!';
      if (this.foe.invocation || this.foe.state === 'throw')
        return id ? 'Awas batu · Tangkis atau berlindung' : 'Incoming · Parry or take cover';
      if (this.rush)
        return id ? 'Kejar Pelempar Batu di jalur hutan' : 'Chase the Siege Hurler along the trail';
      return id ? 'Potong urat kaki, lalu sambar tengkuknya' : 'Cut a leg, then swing behind the neck';
    }
    if (this.phase === 3 && this.path.armed)
      return id ? 'Kawat siap · Bersihkan jalan' : 'Tripwire armed · Clear the road';
    if (this.phase === 4) return id ? 'Bersihkan sisa musuh di hutan' : 'Eliminate the remaining attackers';
    return (
      this.found +
      '/2  ·  ' +
      (id ? 'Amankan pengintai dari para raksasa' : 'Protect the scouts from the giants')
    );
  }
  refresh() {
    let next = this.objective;
    if (this.link) next = next + '  ·  ' + this.name;
    if (this.last === next) return;
    this.last = next;
    document.getElementById('obj').textContent = next;
  }
  sfx(index, p = null, pitch = 1) {
    const [time, len, mix] = chirps[index];
    return this.g.audio.samples?.play('woodcalls', p, mix, pitch, time, len);
  }
  movie(end) {
    this.film ??= new Whistle(this.g, this);
    return this.film.begin(end);
  }
  begin(mark) {
    this.group.visible = true;
    this.g.audio.samples?.hunters();
    if (this.found < 2) this.posts = [this.pair[this.found].post];
    else if (!this.path.armed && (mark || this.phase >= 2)) this.posts = [this.trap.post];
    this.pose(0);
    return this.goal ?? this.path.spawn;
  }
  restore(state) {
    this.found = state?.found ?? 0;
    this.slip = state?.slip ?? 0;
    this.pair.forEach((a, i) => {
      if (i < this.found) {
        a.hide();
        a.post.travel = 1;
        a.settle();
      }
    });
    if (this.found < 2) this.pair[this.found].post.travel = state?.pull ?? 0;
    this.trap.post.travel = state?.travel ?? 0;
    this.path.armed = this.trap.post.travel === 1;
  }
  snapshot() {
    return {
      found: this.found,
      travel: this.trap.post.travel,
      slip: this.slip,
      pull: this.pair[this.found]?.post.travel ?? 0,
    };
  }
  // Lure each file to the threatened branch or to the trap approach.
  rally(file, wave, out) {
    const goal = this.pair[wave - 1]?.anchor ?? this.path.wheel;
    return out
      .copy(goal)
      .setY(0)
      .add(at.set((file % 2 ? -1 : 1) * (wave < 2 ? -31 : 34), 0, file % 2 ? -32 : 28));
  }
  launch(phase) {
    this.phase = phase;
    if (this.stage === phase) {
      this.refresh();
      return;
    }
    this.prepare(phase);
  }
  prepare(phase) {
    this.stage = phase;
    this.phaseT = 0;
    this.nextHint = 5.3;
    this.last = '';
    this.link = null;
    this.posts = [];
    if (phase <= 2 && this.found < phase) this.posts.push(this.pair[this.found].post);
    else if (phase >= 3 && !this.path.armed && !this.path.passed) this.posts.push(this.trap.post);
    if (phase > 2 || this.found < phase)
      this.g.audio.dialogue.say(['', 'goldHitch', 'wrongWay', 'snarePost', 'followRuts'][phase], true);
    if (phase <= 2 && this.found < phase) this.sfx(phase - 1, this.pair[phase - 1].pos);
    this.refresh();
  }
  spawn() {
    const g = this.g,
      p = this.path;
    this.rush = true;
    const t = (this.foe = new g.TitanClass(g, p.spawn.clone(), {
      type: 'beast',
      height: 20,
      seed: 9354,
      instant: true,
    }));
    t.heading = t.root.rotation.y = p.direction;
    t.throwCD = 70;
    t.specialCD = 2;
    t.cooldown = 1.8;
    t.setState('chase');
    t.body.position.y = 0;
    t.updateHitboxes();
    if (g.player.pos.distanceTo(p.spawn) < 22) t.cooldown = 3.4;
    return t;
  }
  runner(t) {
    return this.rush && t === this.foe && t.alive;
  }
  trip(t) {
    const p = this.path;
    this.posts = [];
    this.link = null;
    if (!p.sprung) {
      this.g.audio.dialogue.say('dodgedWire', true);
      return;
    }
    const g = this.g;
    this.rush = false;
    t.guardT = 0;
    t.lunge = 0;
    t.speed *= 0.19;
    t.stagger(g.campaignRules?.pressure === 1 ? 3.9 : 5.8);
    t.throwCD = 4;
    t.specialCD = 2;
    g.stats.snared = 1;
    const foot = at.copy(t.root.position).setY(1.15);
    g.vfx.dust(foot, 6.2, 19);
    g.vfx.sparks(foot, 52);
    g.vfx.impactRing(foot, up, 13, 0xffdc79, 0.61);
    g.audio.fall(foot, 23);
    this.sfx(4, foot, 0.82);
    g.audio.dialogue.say('snared', true);
    g.input.pulse('parry');
    g.triggerImpact(0.16, 0.071, 0.17, 0.21, 0.35);
    g.cam.shake(Math.max(0, 0.59 - 0.0037 * g.player.pos.distanceTo(foot)));
  }
  enemy(dt) {
    const t = this.foe,
      g = this.g,
      path = this.path;
    if (!t) return;
    if (!t.alive) {
      if (this.rush && !path.passed) this.early = true;
      this.rush = false;
      this.posts = [];
      this.link = null;
      return;
    }
    if (!this.rush) return;
    path.age += dt;
    // The leading ankle, not the centre of the root, breaks the wire.
    let min = Infinity;
    for (const ankle of t.ankles) {
      ankle.getWorldPosition(at);
      if (at.x < min) {
        min = at.x;
        path.goal.copy(at);
      }
    }
    if (path.advance(path.goal)) this.trip(t);
    if (!this.rush) return;
    if (path.escaped) {
      this.rush = false;
      t.throwCD = 3.6;
      t.specialCD = 2.1;
      this.posts = [];
      this.link = null;
      return;
    }
    if (
      t.state === 'chase' &&
      !t.invocation &&
      !t.blind &&
      t.armCut[1] <= 1.2 &&
      t.specialCD <= 0 &&
      !g.player.dead &&
      !g.player.grabbedBy &&
      g.player.pos.distanceTo(t.root.position) > 27 &&
      g.activeAttackers() < 2
    ) {
      g.shifters.castBeastBarrage(t, at.copy(g.player.pos).addScaledVector(g.player.vel, 0.31));
      g.audio.dialogue.say('hideBark');
    }
  }
  pose(dt, film = false) {
    this.group.visible = true;
    for (const [i, actor] of this.pair.entries()) {
      actor.show(this.time, i === 1 ? this.slip : 0, dt, !film && actor.post === this.current, film);
    }
    this.trap.show(this.time, dt, this.current === this.trap.post);
  }
  secured(event) {
    const g = this.g,
      p = g.player;
    for (const h of p.hooks) if (h.winch === event) p.release(h);
    p.vel.y = Math.max(8, p.vel.y);
    p.gas = Math.min(100, p.gas + 46);
    this.posts = [];
    this.link = null;
    g.vfx.sparks(event.point, 28);
    g.vfx.impactRing(event.point, up, 6.8, 0x65ffcc, 0.4);
    this.sfx(4, event.point, 1.24);
    g.input.pulse('latch');
    if (event === this.trap.post) {
      this.path.armed = true;
      g.audio.dialogue.say('standBy', true);
    } else {
      this.pair[this.found].free();
      this.found++;
      g.stats.recovered = this.found;
      g.audio.dialogue.say(this.found === 1 ? 'freedOne' : 'pipClear', true);
      if (this.found === 2) this.sfx(2, event.point);
    }
  }
  update(dt) {
    const g = this.g,
      p = g.player;
    if (!g.story.allowWaves() || !g.started || p.dead || g.won) return;
    this.time += dt;
    this.phaseT += dt;
    if (this.stage === 2 && this.found === 1) this.slip += dt;
    this.pose(dt);
    this.enemy(dt);
    for (const h of p.hooks)
      if (h.winch?.finder) {
        const from = p.model.gearPos(h.side, at);
        const to = h.winch.point;
        if (
          h.winch !== this.current ||
          from.distanceToSquared(to) > p.maxRange * p.maxRange ||
          !clearLine(g.world.col, from, to, 0.18)
        )
          p.release(h);
      }
    const event = this.advance(dt, p.hooks, g.input.action('reel'));
    if (event) this.secured(event);
    if (this.current && this.phaseT >= this.nextHint && this.phase > 0) {
      const signal = this.current;
      if (this.stage === 2) g.audio.dialogue.say('foundPip');
      if (this.stage === 3) g.audio.dialogue.say('pullCatch');
      this.sfx(this.stage <= 2 ? 1 : 2, signal.point, 0.975);
      this.nextHint = this.phaseT + 12;
    }
    this.clank -= dt;
    if (this.clank <= 0 && this.link && g.input.action('reel')) {
      this.clank = 0.16;
      g.audio.fuseBeep(this.link.point, 0.61 + this.link.travel * 0.67);
    }
    this.refresh();
  }
}
