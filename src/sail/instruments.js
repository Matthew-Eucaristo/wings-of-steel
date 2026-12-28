import { buttonName } from '../input/prompts.js';
import { SAIL, wind } from './flight.ts';
import { Vector3 } from 'three';

const $ = (id) => document.getElementById(id);
const ray = new Vector3();
const alive = (pilot) => !pilot.dead && !pilot.grabbedBy && !pilot.run.target && pilot.execLungeT <= 0;

export function windMarker(g) {
  const course = g.engineers.flight?.school;
  if (!course || !alive(g.player)) return null;
  const { trial, canopy } = course;
  if (!canopy.open || trial.chain === wind.length) return null;
  const p = g.player.pos;
  let target = null,
    record = 122;
  for (let i = 0; i < wind.length; i++) {
    if (trial.mask & (1 << i) || course.cooling[i] > 0) continue;
    const d = ray.subVectors(wind[i], p).length();
    if (d >= record || d < 0.1 || ray.dot(g.cam.forward) / d < 0.37) continue;
    target = wind[i];
    record = d;
  }
  return target;
}

export class Clinometer {
  constructor() {
    this.panel = $('sail-meter');
    this.roll = $('sail-roll');
    this.title = $('sail-title');
    this.key = $('sail-bind');
    this.height = $('sail-height');
    this.speed = $('sail-speed');
    this.cue = $('sail-cue');
    this.spark = $('sail-spark');
    this.dots = Array.from($('sail-wind').children);
    this.tutorial = $('sail-launch');
  }
  hide() {
    this.panel.hidden = this.tutorial.hidden = true;
  }
  update(g) {
    const course = g.engineers.flight?.school,
      p = g.player;
    if (!course || !alive(p) || !g.started || g.won || g.story.active || g.story.school || g.cannon.mounted) {
      if (!this.panel.hidden || !this.tutorial.hidden) this.hide();
      return;
    }
    const id = g.prefs.language === 'id',
      { trial, canopy: c } = course;
    const ready = !c.open && course.canLaunch(p);
    const flying = c.open,
      stall = c.stalled,
      excited = trial.charged > 0 && p.combatStyle !== 'pistols';
    const out = p.gas < SAIL.launchCost && p.speed < 16;
    const waiting = !flying && !ready && !excited && !course.scrape && !course.hint;
    const high =
      p.pos.y > 6 && !p.grounded && !p.climbing && !p.wallRun && !p.hooked && !p.impactT && !p.gasReload;
    const show = !waiting || (high && p.airTime > 0.32 && !out && !p.slashBuffer && p.slashT < 0);
    this.panel.hidden = !show;
    const k = buttonName(g, 'interact');
    const tut = ready && !course.opened && course.towers.lit === 1;
    this.tutorial.hidden = !tut;
    if (tut) {
      this.tutorial.querySelector('kbd').textContent = k;
      this.tutorial.querySelector('span').textContent = id ? 'BUKA SAYAP' : 'UNFURL WINGS';
      this.tutorial.querySelector('small').textContent = course.towers.freeFlight
        ? id
          ? 'Terbang melalui tiga kincir. Tukik untuk menembus zirah.'
          : 'Ride the three updrafts. Dive to split armor.'
        : id
          ? 'Lewati tiga kincir untuk menyalakan suar timur lebih awal.'
          : 'Ride three updrafts to light the east tower early.';
    }
    if (!show) return;
    const set = (el, text) => {
      if (el.textContent !== text) el.textContent = text;
    };
    const wheels = trial.chain === 3;
    const urgent = stall || !!course.scrape;
    const state = urgent ? 'low' : excited || ready || course.hint ? 'gold' : wheels && flying ? 'gold' : '';
    if (this.panel.dataset.state !== state) this.panel.dataset.state = state;
    const label = urgent
      ? stall
        ? id
          ? 'HILANG DAYA'
          : 'STALL'
        : id
          ? 'SAYAP TERLIPAT'
          : 'FOLDED'
      : course.hint
        ? id
          ? 'TEBASAN TUKIK'
          : 'DIVE CUT'
        : excited
          ? id
            ? 'TUKIK SIAP'
            : 'DIVE ARMED'
          : ready
            ? id
              ? 'PELONTAR'
              : 'CATAPULT'
            : flying
              ? wheels
                ? id
                  ? 'ARUS PENUH'
                  : 'SLIPSTREAM'
                : id
                  ? 'MELAYANG'
                  : 'GLIDING'
              : id
                ? 'SAYAP'
                : 'WINGS';
    set(this.title, label);
    set(this.key, excited ? (g.input.usingPad ? 'X' : 'LMB') : flying ? k + (id ? ' · Lipat' : ' · Fold') : k);
    set(this.height, Math.max(0, Math.round(p.pos.y)) + ' m');
    set(this.speed, Math.round(p.speed) + ' m/s');
    let text;
    if (urgent)
      text = stall
        ? id
          ? 'Turunkan hidung'
          : 'Nose down'
        : id
          ? 'Tepi sayap membentur batu'
          : 'Wingtip caught the stone';
    else if (course.hint) text = id ? 'Gas pulih · Hindar siap' : 'Fuel restored · Dash ready';
    else if (excited) text = id ? 'Tebas tengkuk sekarang' : 'Cut the nape now';
    else if (ready) text = id ? 'Luncurkan sayap' : 'Launch wings';
    else if (flying)
      text =
        p.combatStyle === 'pistols'
          ? id
            ? 'Bidik lalu tembak'
            : 'Aim and fire'
          : c.speed < SAIL.rush
            ? id
              ? 'Tukik hingga 43 m/s'
              : 'Dive to 43 m/s'
            : id
              ? 'Tukik untuk menebas'
              : 'Dive to arm blades';
    else text = id ? 'Buka sayap' : 'Spread wings';
    set(this.cue, text);
    for (let i = 0; i < this.dots.length; i++)
      this.dots[i].classList.toggle('lit', i < (flying ? trial.chain : trial.best));
    this.roll.style.transform = 'rotate(' + (-c.bank * (flying ? 51 : 0)).toFixed(1) + 'deg)';
    const fill = excited
      ? trial.charged / SAIL.rushTime
      : ready
        ? course.towers.freeFlight
          ? 1
          : course.spring / 5.8
        : stall
          ? c.speed / SAIL.stall
          : Math.min(1, p.speed / SAIL.rush);
    this.spark.style.transform = 'scaleX(' + fill.toFixed(3) + ')';
  }
}
