import { ui } from './locale/interface.js';
import { duelInstruction } from './locale/mission.js';
import { Vector3 } from 'three';
import { challengers, duelResult } from './combat/runScore.js';
import { lanes } from './napeRun.js';
import { clockTime } from './trials.js';
import { formatKey, savePrefs } from './util.js';

// The challenger waits at the first open space on the survey route.
// Once the scout gets moving, the regular AI takes over for the whole duel.
export class CrownDuel {
  kind = 'duel';
  bladesOnly = true;
  started = false;
  finished = false;
  time = 0;
  index = 0;
  crosses = 0;
  last = '';
  constructor(g) {
    const arena = (this.arena = g.arena);
    const [[px, pz], [x, z]] = lanes[arena];
    const { type, height, title, gold } = challengers[arena];
    this.route = { name: 'Crown Duel', gold };
    this.record = g.prefs.duelBests?.[arena];
    this.start = new Vector3(px, 0.92, pz);
    const p = g.player;
    p.pos.copy(this.start);
    p.vel.setScalar(0);
    p.applyClass('balanced', true);
    p.spears = 0;
    const t = (this.foe = new g.TitanClass(g, new Vector3(x, 0, z), {
      type,
      height,
      seed: 274,
      instant: true,
    }));
    t.heading = t.root.rotation.y = Math.atan2(px - x, pz - z);
    t.awaitDuel = true;
    t.cooldown = 0.72;
    t.throwCD = 1.8;
    t.specialCD = 7;
    t.update(0);
    g.titans.push(t);
    this.points = [t.nape.c];
    this.targets = [t];
    this.name = title;
    g.cam.target.copy(p.pos);
  }
  get goal() {
    return this.foe.alive ? this.foe.nape.c : undefined;
  }
  update(g, dt) {
    if (this.finished) return;
    const p = g.player,
      t = this.foe;
    if (!this.started) {
      if (
        p.run.target ||
        p.hooked ||
        p.slashT >= 0 ||
        p.gasOn ||
        p.pos.distanceToSquared(this.start) > 0.01 ||
        !t.alive
      ) {
        this.started = true;
        t.awaitDuel = false;
      }
    }
    if (this.started) this.time += dt;
    if (!t.alive) {
      this.finished = true;
      this.index = 1;
      const r = (this.result = duelResult(this.arena, this.time, this.crosses));
      this.medal = r.medal;
      this.improved = !this.record || r.score < this.record.score;
      if (this.improved) {
        g.prefs.duelBests = { ...g.prefs.duelBests, [this.arena]: r };
        this.record = r;
        savePrefs(g.prefs);
      }
      g.audio.samples?.play('bell', null, 1.35);
      g.hud.toast(
        ui(g, r.medal) +
          ' · ' +
          clockTime(r.score) +
          '<br><span>' +
          (this.improved ? ui(g, 'New best · ') : '') +
          ui(g, 'Crown Duel') +
          '</span>',
        4,
      );
    }
    this.prompt(g);
  }
  prompt(g) {
    const p = g.player,
      t = this.foe;
    const z = g.input.usingPad ? 'L3' : formatKey(g.prefs.binds.orbit);
    const slash = g.input.usingPad ? 'X' : 'LMB';
    const retry = g.input.usingPad ? 'R3' : formatKey(g.prefs.binds.retryTrial);
    let text;
    if (g.prefs.language === 'id') {
      text = duelInstruction(this, p, t, z, slash, retry, g);
    } else if (this.finished) {
      const r = this.result;
      text =
        this.name +
        ' down. ' +
        this.crosses +
        ' cross cuts · −' +
        r.bonus.toFixed(2) +
        ' s · [' +
        retry +
        '] Retry';
    } else if (p.execLungeT > 0 && p.execTarget === t) {
      text = 'Release ' + z + ' to prepare the next line.';
    } else if (p.run.opening) {
      text = 'Release ' + z + ' and hold it again at the blue marker to reverse.';
    } else if (p.run.returning) {
      text = 'Cross cut! Tap ' + slash + ' on gold. Re-hook after each perfect hit.';
    } else if (p.run.target) {
      text =
        'Wait for the gold ring. Tap ' +
        slash +
        (t.armor ? ' to shatter the plate.' : ' to strike from behind.');
    } else if (p.grabbedBy) {
      text = 'Struggle free by tapping ' + slash + '!';
    } else {
      text = 'Hold ' + z + ' to circle the ' + this.name + '. Aim for two cross cuts.';
    }
    if (text !== this.last) document.getElementById('obj').textContent = this.last = text;
  }
}
