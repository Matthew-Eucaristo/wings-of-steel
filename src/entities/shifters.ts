import { Vector3 } from 'three';
import { reinforcementSite } from '../field.js';
import { clamp, rand } from '../util.js';
import { FORGE, impulse } from '../combat/crystal.ts';
import { clearStrike } from '../combat/evade.ts';
import { ForgeField } from './forgeField.ts';

const hand = new Vector3(),
  centre = new Vector3(),
  aim = new Vector3(),
  up = new Vector3(0, 1, 0);
const timings = {
  crystal: {
    windup: FORGE.warn,
    release: FORGE.delay * 3,
    recover: 0.46,
    cooldown: 7.5,
    banner: 'SPIRES · STRIKE THE RAISED ARM',
  },
  barrage: {
    windup: 1.19,
    release: 0.54,
    recover: 0.64,
    cooldown: 8.5,
    banner: 'BARRAGE · CUT THE THROWING ARM',
  },
  call: { windup: 1.57, release: 0, recover: 0.74, cooldown: 13.5, banner: 'ROAR · STRIKE THE EYES' },
  vent: { windup: 1.04, release: 0, recover: 0.82, cooldown: 8.5, banner: 'STEAM · CLEAR THE BLAST' },
} as const;
export type Invocation = keyof typeof timings;
const shots = [0, -7, 7, 0];
type Cast = {
  caster: any;
  kind: Invocation;
  target: Vector3;
  hp: number;
  armor: number;
  clock: number;
  fired: number;
  windup: number;
  banner: string;
  source?: AudioBufferSourceNode;
};
const saturate = (v: number) => clamp(v, 0, 1);

export class ShifterAbilities {
  game: any;
  forge: ForgeField;
  casts: Cast[] = [];
  get spikes() {
    return this.forge.spikes;
  }
  constructor(game: any) {
    this.game = game;
    this.forge = new ForgeField(game);
  }
  clear() {
    for (const cast of this.casts) {
      cast.source?.stop();
      if (cast.caster.alive && cast.caster.state === 'invoke') cast.caster.setState('chase');
      cast.caster.invocation = null;
    }
    this.casts.length = 0;
    this.forge.clear();
  }

  // Commit to one location before telegraphing it. Fast riders can escape
  // the entire volley by changing direction, without a timed dodge.
  start(caster: any, p: any, dist: number) {
    if (caster.invocation || caster.blind > 0 || caster.lunge > 0 || caster.guardT > 0 || caster.flight)
      return false;
    switch (caster.type) {
      case 'warhammer':
        if (caster.armCut[1] > 1.2) return false;
        return this.castWarhammerSpikes(caster, aim.copy(p.pos).addScaledVector(p.vel, 0.35));
      case 'beast':
        if (dist <= 32 || caster.armCut[1] > 1.2) return false;
        return this.castBeastBarrage(caster, aim.copy(p.pos).addScaledVector(p.vel, 0.43));
      case 'founder':
        return this.castFounderSummon(caster);
      case 'armored':
        if (dist > caster.s * 10.7 || !clearStrike(this.game.world.col, caster, p)) return false;
        return this.begin(caster, 'vent', p.pos);
      default:
        return false;
    }
  }
  private begin(caster: any, kind: Invocation, position: Vector3) {
    if (caster.invocation || !caster.alive) return false;
    const g = this.game;
    const { banner, cooldown } = timings[kind];
    // The chapter encounter opens with a call. Leave an extra second
    // for the spoken counter, the turn towards the gate and spear travel.
    const avenue = kind === 'call' ? g.engineers?.winches?.race : null;
    const windup = avenue ? 2.83 : timings[kind].windup;
    const cast: Cast = {
      caster,
      kind,
      hp: caster.hp,
      armor: caster.armor,
      clock: 0,
      fired: 0,
      windup,
      banner,
      target: position.clone(),
    };
    caster.setState('invoke');
    caster.invocation = cast;
    caster.specialCD = rand(cooldown, cooldown + 2.5);
    this.casts.push(cast);
    if (kind === 'crystal') this.forge.start(caster, cast.target);
    const at = kind === 'crystal' ? position : caster.nape.c;
    cast.source = avenue?.warning(cast) ?? g.audio.samples?.forgeCue('wind', at, 0.46, 1.1 / windup);
    if (!cast.source) g.audio.fuseBeep?.(at, 0.83);
    return true;
  }
  castWarhammerSpikes(caster: any, target: Vector3) {
    return this.begin(caster, 'crystal', target);
  }
  castBeastBarrage(caster: any, target: Vector3) {
    return this.begin(caster, 'barrage', target);
  }
  castFounderSummon(caster: any) {
    return this.begin(caster, 'call', this.game.player.pos);
  }

  // Arms are solved by the same IK used for the swipes and grabs. The
  // collision capsules therefore travel with the interruptible limbs.
  pose(caster: any) {
    const c: Cast = caster.invocation;
    if (!c) return 0;
    const spec = timings[c.kind];
    const t = c.clock / c.windup,
      s = caster.s;
    const strength = saturate(t * 4) * saturate(1 - (c.clock - c.windup - spec.release) / spec.recover);
    const f = Math.sin(caster.heading),
      z = Math.cos(caster.heading);
    const arm = (index: number, lateral: number, height: number, forward: number) => {
      hand.copy(caster.root.position);
      hand.x += s * (z * lateral + f * forward);
      hand.z += s * (z * forward - f * lateral);
      hand.y += height * s;
      caster.aimArm(index, hand, strength, true);
    };
    const strike = saturate((t - 0.78) * 4.55);
    if (c.kind === 'barrage') {
      const pulse = Math.sin(((c.clock - c.windup) * Math.PI) / 0.18);
      arm(1, 2, 11.8 - 4 * strike + 0.63 * pulse * strike, -1.7 + strike * (6 + 0.65 * pulse));
      arm(0, -2, 7.5, 3.4 - strike * 4);
      if (caster.heldRock) caster.heldRock.visible = t > 0.14 && c.fired < shots.length;
    } else if (c.kind === 'crystal') {
      arm(1, 2.5, 12.1 - 8.25 * strike, 1 + strike * 3);
      arm(0, -3.4, 6.3 + strike * 1.4, 1.4);
    } else if (c.kind === 'call') {
      // Draw a breath close to the chest, lift the hands at different
      // times and pitch forwards into the shock front.
      const open = saturate((t - 0.23) * 1.74);
      const sweep = open * open * (3 - 2 * open);
      const drop = saturate((t - 0.94) * 8);
      arm(0, -1.54 - 2.37 * sweep, 6.95 + 3.8 * sweep - 4.73 * drop, 2.37 - 2.14 * sweep + 3.16 * drop);
      arm(1, 1.94 + 2.44 * sweep, 6.58 + 3.47 * sweep - 4.53 * drop, 2.69 - 2.15 * sweep + 3.54 * drop);
      return strength * (0.117 - 0.39 * sweep + 0.66 * drop);
    } else {
      arm(0, -1 - strike * 4.7, 6.5 + strike * 1.5, 2.6 - strike * 3);
      arm(1, 1 + strike * 4.7, 6.5 + strike * 1.5, 2.6 - strike * 3);
    }
    return strength * (c.kind === 'vent' ? 0.32 - 0.55 * strike : -0.12 + 0.54 * strike);
  }

  private volley(c: Cast) {
    const g = this.game,
      t = c.caster;
    while (c.fired < shots.length && c.clock >= c.windup + c.fired * 0.18) {
      const from = t.handPos(1, hand);
      const lateral = shots[c.fired];
      aim.copy(c.target);
      aim.x += Math.cos(t.heading) * lateral;
      aim.z -= Math.sin(t.heading) * lateral;
      if (c.fired === 3) aim.y += 1.8;
      g.spawnBoulder(from, aim, 1.05 * t.s, t, c.fired > 0);
      if (!c.fired) g.audio.boulderThrow(from);
      c.fired++;
    }
  }
  private shock(c: Cast) {
    const g = this.game,
      t = c.caster,
      p = g.player,
      roar = c.kind === 'call';
    centre.copy(roar ? t.nape.c : t.root.position);
    if (!roar) centre.y += t.height * 0.65;
    const radius = roar ? 32 : 9.1 * t.s;
    g.vfx.impactRing(centre, up, radius, roar ? 0xffe49c : 0xff8b45, 0.48);
    g.vfx.impactRing(t.root.position, up, radius * 0.95, 0xffcf91, 0.54);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      hand.copy(centre);
      hand.x += Math.sin(a) * t.s * 1.7;
      hand.z += Math.cos(a) * t.s * 1.7;
      g.vfx.steam(hand, 4.8, 1.7);
    }
    const d = centre.distanceTo(p.pos);
    g.cam.shake(0.58 * saturate(1 - d / 82));
    if (!g.audio.samples?.forgeCue('roar', centre, 0.84, roar ? 0.92 : 1.15))
      g.audio.roar(t.root.position, t.height, 1.15);
    if (!p.dead && !p.grabbedBy && !g.cannon.mounted && d < radius && clearStrike(g.world.col, t, p, centre)) {
      p.knockback(impulse(p.pos, centre, aim), roar ? 16 : 24, roar ? 9 : 15);
    }
    if (roar && (g.mode === 'campaign' || g.mode === 'endless')) this.summon(t);
    c.fired++;
  }
  private summon(t: any) {
    const g = this.game,
      pos = t.root.position;
    const room = Math.min(2, 22 - g.titans.filter((o: any) => o.alive).length);
    for (let i = 0; i < room; i++) {
      const a = t.heading + (i === 0 ? 1 : -1) * rand(0.83, 1.68);
      const site = reinforcementSite(
        g.world,
        g.arena,
        new Vector3(pos.x + Math.sin(a) * 26, 0, pos.z + Math.cos(a) * 26),
        g.titans,
      );
      g.titans.push(new g.TitanClass(g, site, { type: i === 0 ? 'sprinter' : 'crawler' }));
    }
    if (room > 0) g.hud.radio('The Sovereign called reinforcements!');
  }
  private interrupt(c: Cast) {
    const t = c.caster;
    c.source?.stop();
    if (c.kind === 'crystal') this.forge.cancel(t);
    if (c.kind === 'call') this.game.engineers?.winches?.race?.silence(c);
    if (!t.alive) return;
    if (t.state === 'invoke') t.stagger(1.65);
    t.guardT = 0;
    this.game.hud.pop(t.nape.c, 'INTERRUPTED', 'small');
  }
  update(dt: number) {
    for (let i = this.casts.length - 1; i >= 0; i--) {
      const c = this.casts[i],
        t = c.caster;
      const { release, recover } = timings[c.kind];
      const cancelled =
        t.state !== 'invoke' ||
        !t.alive ||
        t.blind > 0 ||
        t.hp < c.hp ||
        t.armor < c.armor ||
        ((c.kind === 'crystal' || c.kind === 'barrage') && t.armCut[1] > 1.2);
      if (cancelled) {
        if (c.clock < c.windup + release) this.interrupt(c);
        else if (t.alive && t.state === 'invoke') t.finishAttack(1.2);
      } else {
        c.clock += dt;
        if (c.clock >= c.windup) {
          if (c.kind === 'barrage') this.volley(c);
          else if (!c.fired && c.kind !== 'crystal') this.shock(c);
        }
        if (c.clock < c.windup + release + recover) continue;
        t.throwCD = Math.max(t.throwCD, 3.8);
        t.finishAttack(1.46);
      }
      t.invocation = null;
      this.casts.splice(i, 1);
    }
    this.forge.update(dt);
  }
}
