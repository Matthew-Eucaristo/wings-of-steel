import { ui } from './locale/interface.js';
import { napeInstruction } from './locale/mission.js';
import { rankRun } from './combat/runScore.js';
import { Vector3 } from 'three';
import { clockTime } from './trials.js';
import { formatKey, savePrefs } from './util.js';

// Surveyed lanes. The first pair is the launch position. The five
// positions each leave room for a full orbit and a line toward the next one.
export const lanes = {
  town: [
    [1, 96],
    [-1, 130],
    [0, 177],
    [0, 206],
    [0, 241],
    [-1, 270],
  ],
  ramparts: [
    [0, 158],
    [-1, 206],
    [0, 243],
    [0, 289],
    [0, 324],
    [0, 362],
  ],
  spire: [
    [-697,-66],
    [-697,-28],
    [-667,-2],
    [-690,33],
    [-728,10],
    [-719,-30],
  ],
  airyard: [
    [666, -151],
    [665, -118],
    [665, -68],
    [665, -8],
    [665, 51],
    [665, 109],
  ],
  aqueduct: [
    [3, 446],
    [-6, 493],
    [0, 543],
    [0, 592],
    [0, 645],
    [0, 696],
  ],
  forest: [
    [-110, -319],
    [-77, -322],
    [-44, -326],
    [-11, -329],
    [22, -332],
    [55, -335],
  ],
};

const lineup = [
  ['normal', 14, 0],
  ['normal', 16, 0.38],
  ['sprinter', 11.2, -0.58],
  ['tank', 18, 0.76],
  ['abnormal', 13, -0.87],
];

export class NapeRun {
  constructor(g) {
    const points = lanes[g.arena];
    this.arena = g.arena;
    this.points = [];
    this.targets = [];
    this.started = this.finished = false;
    this.index = this.time = 0;
    this.record = g.prefs.napeBests?.[this.arena];
    this.last = '';
    this.kind = 'nape';
    this.bladesOnly = true;
    this.route = { name: 'Nape Run', gold: 14 };
    this.start = new Vector3(points[0][0], 0.92, points[0][1]);
    const p = g.player;
    // A uniform blade rig keeps the event and its records comparable.
    // The selected class remains unchanged for every other operation.
    p.pos.copy(this.start);
    p.vel.setScalar(0);
    p.applyClass('balanced', true);
    p.spears = 0;
    for (let i = 0; i < lineup.length; i++) {
      const [type, height, turn] = lineup[i];
      const [x, z] = points[i + 1];
      const [px, pz] = points[i];
      const t = new g.TitanClass(g, new Vector3(x, 0, z), {
        type,
        height,
        instant: true,
        passive: true,
        seed: 12749 + i,
      });
      const yaw = Math.atan2(px - x, pz - z) + turn;
      t.exercise = { yaw, phase: i * 2.24 };
      t.heading = t.root.rotation.y = yaw;
      t.setState('wander');
      t.update(0.001);
      this.targets.push(t);
      this.points.push(t.nape.c);
      g.titans.push(t);
    }
    g.cam.target.copy(p.pos);
  }
  get goal() {
    return this.targets.find((t) => t.alive)?.nape.c;
  }
  update(g, dt) {
    if (this.finished) return;
    const p = g.player;
    if (!this.started) {
      this.started = !!(
        p.run.target ||
        p.hooked ||
        p.slashT >= 0 ||
        p.gasOn ||
        p.pos.distanceToSquared(this.start) > 0.01
      );
    }
    if (this.started) this.time += dt;
    let down = 0;
    for (const t of this.targets) if (!t.alive) down++;
    const changed = down !== this.index;
    this.index = down;
    this.finished = down === this.targets.length;
    if (this.finished) {
      const result = rankRun(this.time, p.run.best, p.run.perfects);
      this.result = result;
      this.medal = result.medal;
      this.improved = !this.record || this.record.score > result.score;
      if (this.improved) {
        g.prefs.napeBests = { ...g.prefs.napeBests, [this.arena]: result };
        this.record = result;
        savePrefs(g.prefs);
      }
      g.audio.samples?.play('bell', null, 1.3);
      g.hud.toast(
        ui(g, result.medal) +
          ' · ' +
          clockTime(result.score) +
          '<br><span>' +
          (this.improved ? ui(g, 'New best · ') : '') +
          ui(g, 'Five napes cleared') +
          '</span>',
        4,
      );
    }
    this.prompt(g, changed);
  }
  prompt(g, changed = false) {
    const p = g.player;
    const orbit = g.input.usingPad ? 'L3' : formatKey(g.prefs.binds.orbit);
    const sides = formatKey(g.prefs.binds.left) + ' / ' + formatKey(g.prefs.binds.right);
    const retry = g.input.usingPad ? 'R3' : formatKey(g.prefs.binds.retryTrial);
    let next;
    if (g.prefs.language === 'id') {
      next = napeInstruction(this, p, changed, orbit, retry, sides, g.input.usingPad);
    } else if (this.finished) {
      const result = this.result;
      next =
        'Chain ×' +
        p.run.best +
        ' · ' +
        p.run.perfects +
        ' perfect · −' +
        result.bonus.toFixed(2) +
        ' s  ·  [' +
        retry +
        '] Retry';
    } else if (changed || p.run.next) {
      next = 'Release and press ' + orbit + ' again for the next Titan. Stay airborne!';
    } else if (p.run.target) {
      next =
        (g.input.usingPad ? 'Press X' : 'Click LMB') + ' on gold. Wait for the full ring for a perfect cut.';
    } else {
      next = g.input.usingPad
        ? 'Aim at a Titan. Hold L3 to orbit. Steer with the left stick.'
        : 'Aim at a Titan. Hold ' + orbit + ' or middle mouse to orbit. ' + sides + ' choose a side.';
    }
    if (next !== this.last) document.getElementById('obj').textContent = this.last = next;
  }
}
