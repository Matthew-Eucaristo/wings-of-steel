import { Film } from './film.js';
import { Pose } from './pose.js';
import { Chase } from './camera.js';
import { Theater, RATES } from './theater.js';

export class Director {
  active = false;
  ready = false;
  chase = new Chase();
  speed = 1;
  pending = [];
  retained = [];
  constructor(game) {
    this.g = game;
    this.ui = new Theater(this);
  }
  reset() {
    this.close(false);
    this.ui.available(false, this.g);
    this.chase.plan = null;
    this.idle = 0;
    for (const t of this.retained) t.dispose();
    this.retained.length = this.pending.length = 0;
    this.ready = false;
    this.film = this.pose = this.course = null;
  }
  // Let the simulation release a dead foe at the normal time. Delay returning
  // its rig to the pool until the clip is gone (at most five in one trial).
  retire(target) {
    if (!this.course?.targets.includes(target)) return false;
    target.root.visible = false;
    this.retained.push(target);
    return true;
  }

  note(target, type, dmg, point, cut) {
    const g = this.g;
    if (
      !g.engineers.trial?.bladesOnly ||
      this.course?.finished ||
      this.active ||
      !g.engineers.trial.targets.includes(target)
    )
      return;
    this.pending.push({
      point: point.clone(),
      type,
      dmg,
      velocity: cut?.speed ?? g.player.speed,
      perfect: !!cut?.perfect,
      cross: !!cut?.cross,
    });
  }
  record(dt) {
    const g = this.g,
      course = g.engineers.trial;
    if (!course?.bladesOnly || g.mode !== 'training' || g.player.dead || this.active) return;
    if (this.course !== course) {
      this.course = course;
      this.pose = new Pose(g, course);
      this.film = new Film(this.pose.width);
      this.film.write(this.pose);
    }
    const film = this.film;
    if (film.complete) return;
    if (!course.started && !this.pending.length) {
      if (!this.idle || this.idle <= 0) {
        this.pose.capture(film.at(0).data);
        this.idle = 0.06;
      }
      this.idle -= dt;
      return;
    }
    film.advance(dt, course.finished, this.pose);
    if (this.pending.length) {
      // Keep the marker on the first sampled frame with impact effects.
      const markTime = film.end === film.time ? film.end : film.due;
      for (const m of this.pending) {
        m.time = markTime;
        film.marks.push(m);
      }
      this.pending.length = 0;
    }
    if (!this.ready && course.finished && film.duration > 0.05 && film.marks.length) {
      this.ready = true;
      this.ui.available(true, g);
    }
  }

  open() {
    const g = this.g;
    if (
      !this.ready ||
      this.active ||
      g.contextLost ||
      g.player.dead ||
      g.atlas.open ||
      g.story.active ||
      !g.started
    )
      return false;
    // An immediate keypress can precede the first post-impact sample.
    this.film.write(this.pose);
    for (const m of this.film.marks) m.time = Math.min(m.time, this.film.end);
    this.pose.save();
    this.fp = g.cam.fp;
    g.cam.fp = false;
    this.active = true;
    this.playing = true;
    this.at = this.film.start;
    this.chase.reset(g.prefs.comfort, this.film, g.world.col);
    this.padMask = -1;
    g.unlock();
    this.ui.open(this);
    this.apply();
    return true;
  }
  close(resume) {
    if (!this.active) return;
    this.active = false;
    const g = this.g;
    this.pose.restore();
    g.cam.fp = this.fp;
    g.world.followShadow(g.player.pos);
    this.ui.close();
    g.input.clear();
    g.post.dirty = true;
    g.staticFrame = false;
    g.hud.stats.reset();
    g.frameBudget.reset();
    if (resume && !g.contextLost) g.lock();
    g.syncPause();
  }
  retry() {
    this.close(false);
    this.g.restart();
    this.g.lock();
  }

  toggle() {
    if (this.at >= this.film.end) {
      this.at = this.film.start;
      this.playing = true;
    } else this.playing = !this.playing;
    this.ui.controls();
    this.apply();
  }
  seek(at) {
    this.g.post.temporal.invalidate();
    this.at = Math.max(this.film.start, Math.min(at, this.film.end));
    this.playing = false;
    this.ui.controls();
    this.apply();
  }
  jump(dir) {
    this.seek(this.film.adjacent(this.at, dir));
  }
  cycle() {
    if (this.chase.mode === 1) this.orbit();
    else this.chase.mode = (this.chase.mode + 1) % 3;
    this.ui.controls();
    this.apply();
  }
  rate(dir = 1) {
    this.speed = RATES[(RATES.indexOf(this.speed) + RATES.length + dir) % RATES.length];
    this.ui.controls();
  }
  orbit() {
    this.chase.orbit(this.pose.camera, this.pose.pilot.root.position);
  }
  rotate(x, y, zoom = 0) {
    if (this.chase.mode !== 2) {
      this.orbit();
      this.ui.controls();
    }
    this.chase.turn(x, y);
    this.chase.distance = Math.max(2.3, Math.min(24, this.chase.distance * Math.exp(zoom * 0.001)));
    this.apply();
  }

  pad(dt) {
    const p = this.g.input.devices.get();
    if (!p) {
      this.padMask = 0;
      return;
    }
    let mask = 0;
    for (let i = 0; i < p.buttons.length; i++) if (p.buttons[i].pressed) mask |= 1 << i;
    const edge = mask & ~this.padMask;
    this.padMask = mask;
    if (edge & (1 << 9)) {
      this.close(false);
      return;
    }
    if (edge & ((1 << 8) | 2)) {
      const input = this.g.input;
      input.controllerClick = true;
      try {
        this.close(true);
      } finally {
        input.controllerClick = false;
      }
      return;
    }
    if (edge & 1) this.toggle();
    if (edge & 4) this.cycle();
    if (edge & 8) this.rate();
    if (edge & (1 << 11)) this.ui.clean();
    if (edge & (1 << 4)) this.jump(-1);
    if (edge & (1 << 5)) this.jump(1);
    const x = p.axes[2] || 0,
      y = p.axes[3] || 0;
    if (Math.abs(x) > 0.2 || Math.abs(y) > 0.2) this.rotate(x * dt * 355, y * dt * 355);
    if (Math.abs(p.axes[0]) > 0.25) this.seek(this.at + p.axes[0] * dt * 2);
  }

  apply() {
    const { left, right, t } = this.film.seek(this.at);
    this.pose.apply(left, right, t);
    this.chase.track(this.film, this.pose, this.at, this.g.world);
    this.ui.update();
    this.dirty = true;
  }
  frame(dt) {
    const g = this.g;
    this.pad(dt);
    if (!this.active) return;
    g.audio.update(dt, false);
    if (this.playing) {
      const prev = this.at;
      this.at = Math.min(this.film.end, this.at + this.speed * dt);
      for (const mark of this.film.marks) {
        if (mark.time > prev && mark.time <= this.at && g.audio.ok()) {
          const rate = 0.56 + 0.43 * Math.sqrt(this.speed);
          g.audio.samples.play('blade', null, 0.53, rate);
          if (mark.type === 'kill' || mark.type === 'armor-break')
            g.audio.samples.play('boom', null, 0.29, rate * 1.22);
        }
      }
      if (this.at >= this.film.end) {
        this.playing = false;
        this.ui.controls();
      }
      this.apply();
    }
    if (this.dirty || g.post.dirty) {
      g.world.followShadow(this.pose.pilot.root.position);
      g.post.render(this.pose.elapsed);
      this.dirty = false;
    }
  }
}
