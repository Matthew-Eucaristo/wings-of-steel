import { MathUtils } from 'three';

export const LOCKS = [
  { label: 'West bell', local: 'Lonceng barat', hp: 630, shell: 420 },
  { label: 'East bell', local: 'Lonceng timur', hp: 860, shell: 530 },
  { label: 'Crown drive', local: 'Penggerak mahkota', hp: 1640, shell: 680 },
] as const;

type Attack = 'alarm' | 'volley' | 'fist';
const charts: Attack[][] = [
  ['volley', 'alarm', 'fist'],
  ['alarm', 'volley', 'fist', 'volley'],
  ['fist', 'volley', 'alarm', 'volley'],
];
const { clamp } = MathUtils;
export class Siege {
  // pressure is the campaign modifier (-1, 0, +1).
  pressure: number;
  phase = 0;
  docked = true;
  age = 0;
  saved = 0;
  strikes = 0;
  integrity = 100;
  bells = 0;
  pins = 0;
  shelters = 0;
  get sheltered() {
    let n = 0;
    for (let mask = this.shelters; mask; mask &= mask - 1) n++;
    return n;
  }
  isSafe(tower: number) {
    return !!(this.shelters & (1 << tower));
  }
  shelter(tower: number) {
    if (
      !this.intact ||
      !this.phase ||
      this.docked ||
      !Number.isInteger(tower) ||
      tower < 0 ||
      tower > 7 ||
      this.isSafe(tower)
    )
      return 0;
    this.shelters |= 1 << tower;
    const net = Math.min(100 - this.integrity, 16 + this.pressure * 4);
    this.integrity += net;
    return net;
  }
  evades = 0;
  clock = 0;
  step = 0;
  tension = 0;
  recovery = 0;
  windup = 0;
  attack: Attack | null = null;
  constructor(pressure = 0) {
    this.pressure = pressure;
  }
  get intact() {
    return this.integrity > 0;
  }
  start(phase: number) {
    if (!this.intact || !this.docked || phase !== this.phase + 1 || phase > 3) return false;
    this.phase = phase;
    this.docked = false;
    this.clock = this.tension = this.step = 0;
    this.attack = null;
    this.recovery = (phase === 1 ? 1.08 : phase === 2 ? 0.65 : 0.44) - this.pressure * 0.32;
    return true;
  }
  tick(dt: number, near: boolean): Attack | null {
    if (dt <= 0 || !this.intact || this.docked || !this.phase) return null;
    this.age += dt;
    if (this.attack) {
      this.clock += dt;
      this.tension = clamp(this.clock / this.windup, 0, 1);
      if (this.clock + 0.000001 < this.windup) return null;
      const result = this.attack;
      this.recovery = Math.max(1.32, 3.24 - this.pressure * 0.59 - this.phase * 0.31);
      this.attack = null;
      this.clock = this.tension = 0;
      return result;
    }
    this.recovery -= dt;
    if (this.recovery > 0) return null;
    const chart = charts[this.phase - 1];
    const signal = chart[this.step++ % chart.length];
    this.attack = signal === 'fist' && !near ? 'volley' : signal;
    this.windup = { alarm: 2.23, volley: 1.58, fist: 1.31 }[this.attack] - 0.13 * this.pressure;
    return null;
  }
  // Stagger on a broken plate or a successful return. Once an attack is
  // committed, the shock front or projectile must still be avoided.
  interrupt() {
    if (this.attack) this.saved++;
    this.clock = this.tension = 0;
    this.attack = null;
    this.recovery = Math.max(1.55, this.recovery);
  }
  toll() {
    this.bells++;
    this.integrity = Math.max(0, this.integrity - (16 + this.pressure * 4));
  }
  clear() {
    this.interrupt();
    this.docked = true;
    this.strikes++;
  }
  snapshot() {
    const { phase, saved, strikes, age, bells, evades, integrity, pins, shelters } = this;
    return { state: { phase, saved, strikes, age, bells, evades, integrity, pins, shelters } };
  }
  rank(time: number, air: number) {
    const score =
      100 -
      Math.max(0, time - 30 - 8 * this.sheltered) * 0.53 -
      1.85 * (100 - this.integrity) +
      Math.min(12, this.sheltered * 2) +
      Math.min(6, this.evades * 3) +
      Math.min(4, Math.max(0, air - 1) * 2);
    return score >= 88 ? 'S' : score >= 71 ? 'A' : score >= 46 ? 'B' : 'C';
  }
}

type Hit = { heavy?: boolean; explosive?: boolean; pistol?: boolean; reflected?: boolean; direct?: boolean };
export class Escapement {
  index: number;
  napeHP: number;
  maxArmor: number;
  hp: number;
  armor: number;
  alive = true;
  cooldown = 0;
  pulling = false;
  flying = false;
  constructor(index: number, pressure = 0) {
    const spec = LOCKS[index];
    this.index = index;
    this.hp = this.napeHP = Math.round(spec.hp * (1 + pressure * 0.16));
    this.maxArmor = this.armor = spec.shell;
  }
  get ratio() {
    return 1 - this.armor / this.maxArmor;
  }
  get takesOff() {
    return this.index === 2 && !this.flying && this.hp <= this.napeHP * 0.51 && this.alive;
  }
  get limit() {
    return this.index === 2 ? 0.51 : 1;
  }
  reel(hands: number, dt: number) {
    this.pulling = this.alive && this.armor > 0 && hands > 0 && dt > 0;
    if (!this.pulling) return false;
    const seconds = (this.index === 2 ? 1.38 : 1.07) * (hands > 1 ? 0.61 : 1);
    this.armor = Math.max(0, this.armor - (this.maxArmor * dt) / seconds);
    if (this.armor < 1e-6) this.armor = 0;
    return this.armor === 0;
  }
  strike(raw: number, opts: Hit, exposed: boolean) {
    if (!this.alive || this.cooldown > 0 || !(raw > 0)) return { result: 'deflect', dealt: 0 };
    const { explosive, heavy, reflected, pistol, direct } = opts;
    if (this.armor > 0) {
      // Explosives at the rim still do splash damage. Only a direct
      // stick or a well timed return ejects the entire pin in one shot.
      const forced = (explosive && direct) || reflected;
      const armorDmg = Math.min(
        this.armor,
        forced ? this.armor : Math.max(1, Math.round(raw * (pistol ? 0.36 : heavy ? 1 : 0.45))),
      );
      this.armor -= armorDmg;
      if (this.armor <= 1e-6) this.armor = 0;
      if (!this.armor) this.cooldown = 0.106;
      return { result: this.armor ? 'armor' : 'armor-break', armorDmg: Math.ceil(armorDmg) };
    }
    // Bullets and rockets strike the rotor from its back or overhead.
    // A rooted front-on volley cannot bypass the flanking manoeuvre.
    if ((pistol || explosive) && !exposed && !reflected) return { result: 'deflect', dealt: 0 };
    const stop = this.index === 2 && !this.flying ? Math.floor(this.napeHP * 0.49) : 0;
    const dealt = Math.min(
      this.hp - stop,
      Math.round(this.limit * this.napeHP),
      Math.round(raw * (explosive ? 0.72 : 1)),
    );
    this.hp -= dealt;
    this.alive = this.hp > 0;
    if (this.takesOff) this.flying = true;
    this.cooldown = pistol ? 0.04 : 0.134;
    return { result: this.alive ? 'nape' : 'kill', dealt };
  }
}
