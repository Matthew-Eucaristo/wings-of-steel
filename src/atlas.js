import { CALL } from './city/curfew.js';
import { place } from './locale/archive.js';
import { ui } from './locale/interface.js';
// Cartography is rebuilt from the current collision world only on opening
// the map. During flight the HUD tracks one projected pin and one radar dot.
import { Vector3 } from 'three';
import { ARENAS } from './progression.js';
import { AIRYARD, CITY, WATERWORKS, inSector, sector } from './field.js';
import { VIADUCT, RUNS, onRail } from './rail/service.ts';
import { moorings } from './yardPlan.js';
import { buttonName } from './input/prompts.js';
import { thumb } from './input/gamepad.ts';

const size = 840,
  half = size / 2,
  border = 59;
const gold = '#ffcc75',
  cream = '#fff4d9',
  ally = '#76d7eb',
  danger = '#ff6855',
  depot = '#68e9ac',
  mark = '#cab1ff';
const el = (id) => document.getElementById(id);
const v = new Vector3(),
  down = new Vector3(0, -1, 0);

export function projection(zone) {
  const scale = (half - border) / zone.radius;
  return {
    scale,
    // North is -Z. Game yaw zero faces south.
    toMap: ({ x, z }) => [half + (x - zone.x) * scale, half + (z - zone.z) * scale],
    toWorld: (u, v) => new Vector3(zone.x + (u - half) / scale, 0, zone.z + (v - half) / scale),
  };
}
function objective(g) {
  const e = g.engineers;
  if (e.trial?.goal && g.mode === 'training')
    return [e.trial.goal, e.trial.bladesOnly ? 'Target' : 'Next gate'];
  if (e.hunt?.goal) return [e.hunt.goal,e.hunt.name];
  if (e.rescue?.goal) return [e.rescue.goal, e.rescue.name];
  if (e.dispatch?.bellMode) return [e.dispatch.deck, e.dispatch.id ? 'Benteng' : 'Bellwalker'];
  if (e.dispatch)
    return [e.dispatch.deck, e.dispatch.railMode ? (e.dispatch.id ? 'Kereta' : 'Valley Line') : 'Oriel'];
  if (e.batteries?.goal) return [e.batteries.goal, e.batteries.name];
  if (e.signals?.goal) return [e.signals.goal, 'Signal tower'];
  if (e.winches?.goal) return [e.winches.goal, e.winches.name];
  if (e.wagon.visible) return [e.convoyPos, 'Engineer convoy'];
  const boss = g.titans.find((t) => t.alive && t.isBoss);
  if (boss) return [boss.nape.c, 'Boss'];
}
function fixes(g) {
  const points = g.world.depots
    .filter((d) => inSector(d.pos, g.arena))
    .map((d) => ({ pos: d.pos, name: d.name, color: depot }));
  if (g.engineers.batteries)
    for (const post of g.engineers.batteries.posts) {
      if (post.hp && post !== g.engineers.batteries.priority)
        points.push({ pos: post.pos, name: post.name + ' gun', color: gold });
    }
  if (sector(g.arena) === CITY && g.world.curfew.enabled)
    points.push({
      pos: g.world.curfew.origin,
      name: g.prefs.language === 'id' ? 'Lonceng Halvard' : 'Halvard Bell',
      color: '#e5b980',
      curfew: true,
    });
  const bell = g.engineers.dispatch;
  if (bell?.bellMode) {
    for (const b of bell.signals.posts)
      if (b.travel < 1)
        points.push({
          pos: b.point,
          name: (bell.id ? 'Perlindungan ' : 'Shelter ') + (b.index + 1),
          color: '#70dafa',
          shelter: b,
        });
  }
  const drive = g.engineers.winches;
  if (drive?.goal) {
    for (const post of drive.posts)
      if (post.travel < 1 && post !== drive.priority)
        points.push({ pos: post.point, name: post.name, color: gold });
    points.push({ pos: g.engineers.convoyPos, name: 'Engineer convoy', color: gold });
  }
  for (const m of g.squad.members)
    if (m.downed) points.unshift({pos:m.pos,patient:m,color:ally,name:m.name});
  const goal = objective(g);
  if (goal) points.unshift({ pos: goal[0], name: goal[1], color: gold, mission: true });
  for (const t of g.titans)
    if (t.alive) points.push({ pos: t.nape.c, name: t.isBoss ? 'Boss' : 'Titan', color: danger, enemy: t });
  return points;
}

export class Atlas {
  constructor(game) {
    this.g = game;
    this.canvas = el('atlas-sheet');
    this.ctx = this.canvas.getContext('2d');
    this.panel = el('atlas');
    this.pin = el('route-pin');
    this.open = false;
    this.pointer = el('atlas-cursor');
    this.stick = { x: 0, y: 0 };
    this.canvas.onclick = (e) => {
      const box = this.canvas.getBoundingClientRect();
      this.markAt(((e.clientX - box.left) * size) / box.width, ((e.clientY - box.top) * size) / box.height);
    };
    this.canvas.oncontextmenu = (e) => {
      e.preventDefault();
      this.clearPin();
    };
    el('atlas-clear').onclick = () => this.clearPin();
    el('atlas-next').onclick = () => {
      const fix = this.fixes.find((item) => item.color === gold) || this.closest;
      if (!fix) return;
      this.select(fix);
    };
    el('atlas-depot').onclick = () => {
      if (!this.closest) return;
      this.select(this.closest);
    };
    el('atlas-resume').onclick = () => this.hide(true);
    el('atlas-close').onclick = () => this.hide(false);
    el('pmap').onclick = () => this.show(false);
    addEventListener('keydown', (e) => {
      if (game.departure || game.input.rebinding || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      if (this.open && e.code === 'Tab' && (game.prefs.binds.map !== 'Tab' || e.shiftKey)) {
        const keys = [...this.panel.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetWidth);
        const i = keys.indexOf(document.activeElement);
        e.preventDefault();
        keys[(i + keys.length + (e.shiftKey ? -1 : 1)) % keys.length]?.focus();
        return;
      }
      if (this.open && e.code === 'Escape') {
        e.preventDefault();
        this.hide(false);
        return;
      }
      if (e.code !== game.prefs.binds.map || e.repeat || e.shiftKey) return;
      if (!this.open && !game.locked) return;
      e.preventDefault();
      if (this.open) this.hide(this.autoResume);
      else this.show(true);
    });
  }
  markAt(u, v) {
    const game = this.g;
    const pos = this.proj.toWorld(u, v);
    if (!inSector(pos, this.region)) return;
    let selected = null,
      snap = 14 / this.proj.scale;
    for (const item of this.fixes) {
      const d = Math.hypot(item.pos.x - pos.x, item.pos.z - pos.z);
      if (d >= snap) continue;
      snap = d;
      selected = item;
    }
    if (!selected) {
      pos.y = 250;
      const hit = game.world.col.raycast(pos, down, 260, { dynamics: false });
      pos.y = hit ? hit.point.y + 1.5 : 1.5;
      selected = { pos, name: 'Waypoint' };
    }
    this.select(selected);
  }
  positionCursor(u, v) {
    // Limit the reticle to the same round playable area used for pinning.
    const dx = u - half,
      dy = v - half;
    const scale = Math.min(1, (half - border - 0.1) / Math.max(1, Math.hypot(dx, dy)));
    this.u = half + dx * scale;
    this.v = half + dy * scale;
    this.pointer.style.left = (this.u * 100) / size + '%';
    this.pointer.style.top = (this.v * 100) / size + '%';
  }
  moveCursor(pad, dt) {
    const { x, y } = thumb(this.stick, pad.axes[2], pad.axes[3], true, this.g.prefs.deadZone);
    if (!(x || y)) return false;
    const speed = dt * size * 0.62;
    this.positionCursor(this.u + x * speed, this.v + y * speed);
    return true;
  }
  markCursor() {
    if (this.open) this.markAt(this.u, this.v);
  }
  show(autoResume) {
    const g = this.g;
    if (!g.started || g.player.dead || g.story.active || (g.won && !g.endless) || g.contextLost) return;
    this.open = true;
    this.autoResume = autoResume;
    this.region = g.engineers.dispatch?.railMode ? 'rail' : g.arena;
    this.zone = sector(this.region);
    this.proj = projection(this.zone);
    this.positionCursor(...this.proj.toMap(this.target || g.player.pos));
    this.fixes = fixes(g);
    const options = this.fixes.filter((f) => f.color === depot);
    options.sort((a, b) => a.pos.distanceToSquared(g.player.pos) - b.pos.distanceToSquared(g.player.pos));
    this.closest = options[0];
    el('atlas-next').classList.toggle('hidden', !this.fixes.some((f) => f.color === gold));
    el('atlas-depot').classList.toggle('hidden', !this.closest);
    g.unlock();
    this.panel.classList.remove('hidden');
    el('atlas-resume').focus({ preventScroll: true });
    this.draw();
  }
  hide(resume = false) {
    if (!this.open) return;
    this.open = false;
    this.panel.classList.add('hidden');
    if (resume) this.g.lock();
    this.g.syncPause();
  }
  select(fix) {
    this.fix = fix;
    this.target = fix.pos;
    this.label = fix.name;
    this.positionCursor(...this.proj.toMap(fix.pos));
    this.draw();
  }
  clearPin() {
    this.fix = null;
    this.target = null;
    this.pin.classList.add('hidden');
    if (this.open) this.draw();
  }
  reset() {
    this.hide();
    this.clearPin();
    this.fixes = [];
    this.closest = null;
  }
  update() {
    if (!this.target) return;
    const { player, cam } = this.g;
    if ((this.fix.enemy && !this.fix.enemy.alive)||(this.fix.patient&&!this.fix.patient.downed)) {
      this.clearPin();
      return;
    }
    if (this.fix.shelter?.travel >= 1) {
      this.clearPin();
      return;
    }
    if (this.fix.mission) {
      const goal = objective(this.g);
      if (!goal) {
        this.clearPin();
        return;
      }
      [this.target, this.label] = goal;
    }
    const d = this.target.distanceTo(player.pos);
    if ((d < 6 && !this.fix.mission && !this.fix.enemy && !this.fix.patient) || player.dead) {
      this.clearPin();
      return;
    }
    const hide = !!this.fix.patient || d < 6 || (this.fix.curfew && player.aim?.collider?.curfew);
    this.pin.classList.toggle('hidden', !!hide);
    if (hide) return;
    const dy = this.target.y - player.pos.y;
    v.copy(this.target).project(cam.camera);
    let x = v.x,
      y = -v.y;
    if (v.z > 1 || !Number.isFinite(x) || !Number.isFinite(y)) {
      const a = Math.atan2(this.target.x - player.pos.x, this.target.z - player.pos.z) - cam.yaw;
      x = -Math.sin(a) * 4;
      y = -Math.cos(a) * 4;
    }
    const m = Math.max(1, Math.abs(x) / 0.8, Math.abs(y) / 0.62);
    this.pin.style.left = 50 + (50 * x) / m + '%';
    this.pin.style.top = 50 + (50 * y) / m + '%';
    this.pin.lastElementChild.textContent =
      Math.round(d) + ' m' + (Math.abs(dy) > 8 ? (dy > 0 ? ' ↑' : ' ↓') : '');
  }
  draw() {
    const g = this.g,
      ctx = this.ctx,
      zone = this.zone,
      { scale, toMap } = this.proj;
    const circle = (x, y, r, fill, stroke, width = 1) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    };
    const line = (x, y, u, v, color, w = 1) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    const text = (x, y, word, color = cream, font = '600 16px Rajdhani') => {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(word, x, y);
    };
    const rectangle = (x, z, w, d, a, color, stroke) => {
      ctx.save();
      ctx.translate(...toMap({ x, z }));
      ctx.rotate(-a);
      ctx.fillStyle = color;
      ctx.fillRect((-w * scale) / 2, (-d * scale) / 2, w * scale, d * scale);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.8;
        ctx.strokeRect((-w * scale) / 2, (-d * scale) / 2, w * scale, d * scale);
      }
      ctx.restore();
    };
    ctx.clearRect(0, 0, size, size);
    const r = half - border;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, r);
    grad.addColorStop(0, '#263c45');
    grad.addColorStop(1, '#15232e');
    circle(half, half, r, grad, '#a58a5c', 1.5);
    ctx.save();
    ctx.clip();
    const spacing = zone === CITY ? 100 : 50;
    for (let i = -5; i <= 5; i++) {
      const t = half + spacing * scale * i;
      line(0, t, size, t, '#b7d5d42e');
      line(t, 0, t, size, '#b7d5d42e');
      if (i > 0) circle(half, half, spacing * scale * i, null, '#b7d5d415');
    }
    if (zone === CITY) {
      circle(half, half, 207 * scale, '#324147', '#dbc48560', 2);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        line(half, half, half + Math.sin(a) * 210 * scale, half + Math.cos(a) * 210 * scale, '#1a2931', 9);
      }
      rectangle(0, 291, 13, 177, 0, '#243136');
      for (const pier of g.world.ramparts.piers) {
        if (!pier.standing) continue;
        rectangle(
          pier.x,
          pier.z,
          pier.width + 0.5,
          pier.depth,
          pier.yaw,
          pier.standing === 4 ? '#c6b48c' : '#976d51',
        );
      }
      if (g.world.breachPlug.visible || g.world.gateCollision.planes[2][3] > 0)
        rectangle(0, 380, 39, 12, 0, '#d6c9ae');
    } else if (zone === WATERWORKS) {
      for (const [x, z, w, d, angle] of [
        [0, 578, 324, 7, 0],
        [-133, 668, 144, 7, Math.PI / 2],
        [65, 733, 108, 7, 0],
        [0, 578, 84, 20, 0],
        [64, 701, 82, 21, 0.34],
        [-112, 668, 102, 18, Math.PI / 2],
      ])
        rectangle(x, z, w, d, angle, '#316077', '#54859b');
    } else {
      for (let k of [-1, 1]) rectangle(zone.x + k * 5, 15, 3.2, 355, 0, '#583a2f', '#a5785e');
    }
    for (const c of g.world.col.statics) {
      if (c.rampart || c === g.world.gateCollision) continue;
      if (c.kind === 'cyl') {
        if (c.r > 1 && c.y0 < 1 && inSector(c, g.arena))
          circle(...toMap(c), Math.max(2.2, c.r * scale), '#31554c', '#468269');
      } else if (
        c.kind === 'convex' &&
        c.planes.length === 6 &&
        c.planes[2][1] === 1 &&
        c.c.y - c.planes[3][3] < 1 &&
        inSector(c.c, g.arena)
      ) {
        const p = c.planes;
        if (p[0][3] < 0.7 || p[4][3] < 0.7) continue;
        const high = c.c.y + p[2][3] > 22;
        rectangle(
          c.c.x,
          c.c.z,
          p[0][3] * 2,
          p[4][3] * 2,
          c.yaw,
          c.house ? (high ? '#ac9369' : '#736653') : '#8b816a',
          '#dac39699',
        );
      }
    }
    if (g.engineers.dispatch?.bellMode) {
      const r = g.engineers.dispatch;
      for (const b of r.signals.posts) {
        const [x, y] = toMap(b.point);
        const done = b.travel >= 1;
        circle(x, y, 11, done ? '#61d592' : '#96e4ff', '#1c373e', 2);
        text(x, y + 4, done ? '✓' : String(b.index + 1), '#142132', 'bold 14px Rajdhani');
      }
    }
    if (g.engineers.dispatch?.railMode) {
      const ride = g.engineers.dispatch;
      circle(half, half, VIADUCT.radius * scale, null, '#d5bd86', 7);
      circle(half, half, VIADUCT.radius * scale, null, '#464146', 4);
      for (const [j, signal] of RUNS.entries()) {
        const [x, y] = toMap(onRail(new Vector3(), signal.marker));
        circle(
          x,
          y,
          8,
          j + 1 < ride.path.phase ? '#51d897' : j + 1 === ride.path.phase ? gold : '#c3755d',
          '#131c27',
          2,
        );
        text(x, y + 4, String(j + 1), '#142132', 'bold 13px Rajdhani');
      }
      for (const [i, at] of ride.track.deck.entries()) {
        const color = i === 0 ? '#fbca6c' : '#79e5e7';
        rectangle(at.x, at.z, 14, 7, ride.track.frames[i].rotation.y, color, '#121819');
      }
    }
    if (g.arena === 'airyard')
      for (const [x, , z, a, s] of moorings) {
        ctx.save();
        ctx.translate(...toMap({ x: x + zone.x, z: z + zone.z }));
        ctx.rotate(-a);
        ctx.beginPath();
        ctx.ellipse(0, 0, 16 * s * scale, 48 * s * scale, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#85aabc4f';
        ctx.fill();
        ctx.strokeStyle = '#8fc8d9';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 3]);
        ctx.stroke();
        ctx.restore();
      }
    if (g.mode === 'training') {
      const route = g.engineers.trial;
      for (let i = 1; i < route.points.length; i++)
        line(...toMap(route.points[i - 1]), ...toMap(route.points[i]), i <= route.index ? '#558e92' : gold, 2);
      for (const [i, pt] of route.points.entries()) {
        const [x, y] = toMap(pt);
        const past = route.bladesOnly ? !route.targets[i].alive : i < route.index;
        circle(x, y, 10, '#16202b', past ? '#558e92' : gold, 2);
        text(x, y + 5, i + 1);
      }
    }
    ctx.restore();
    for (let i = 0; i < 120; i++) {
      const a = (i * Math.PI) / 60;
      const x = Math.sin(a),
        y = Math.cos(a);
      const t = i % 5 === 0 ? 19 : 11;
      line(
        half + x * (r + 6),
        half + y * (r + 6),
        half + x * (r + t),
        half + y * (r + t),
        '#ddbc8799',
        i % 5 === 0 ? 1.8 : 1,
      );
    }
    for (const [x, y, n] of [
      [half, 25, 'N'],
      [half, size - 7, 'S'],
      [18, half + 9, 'W'],
      [size - 18, half + 9, 'E'],
    ])
      text(x, y, n, gold, 'bold 25px Cinzel');
    text(75, size - 25, spacing + ' m', cream, '600 20px Rajdhani');
    line(75 - spacing * scale * 0.5, size - 16, 75 + spacing * scale * 0.5, size - 16, cream, 3);

    if (this.target) {
      ctx.save();
      ctx.setLineDash([7, 6]);
      line(...toMap(g.player.pos), ...toMap(this.target), mark, 3);
      ctx.restore();
    }
    for (const m of g.squad.members)
      if (m.model.root.visible) circle(...toMap(m.pos), 4.5, ally, '#061622', 1.7);
    for (const peer of g.net.peers.values())
      if (peer.ready && !peer.dead && peer.age < 4)
        circle(...toMap(peer.pos), 6, g.net.dueling ? danger : ally, '#061622', 2);
    for (const f of this.fixes) {
      const [x, y] = toMap(f.pos);
      if (f.curfew) {
        const ready = !g.world.curfew.remaining;
        const color = ready ? gold : '#a9a499';
        ctx.save();
        if (this.fix?.curfew || g.world.curfew.listeners.size) {
          ctx.setLineDash([7, 5]);
          circle(x, y, CALL.range * scale, '#ffcf6814', color + 'b5', 2);
          ctx.setLineDash([]);
        }
        circle(x, y, 14, '#182028', color, 2);
        ctx.translate(x, y);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-8, 5);
        ctx.quadraticCurveTo(-6, 3, -6, -1);
        ctx.bezierCurveTo(-6, -12, 6, -12, 6, -1);
        ctx.quadraticCurveTo(6, 3, 8, 5);
        ctx.closePath();
        ctx.fill();
        circle(0, 7, 2, color);
        circle(0, -8, 2, color);
        ctx.restore();
        continue;
      }
      if(f.patient){
        circle(x,y,10,'#172033',gold,2);
        line(x-5,y,x+5,y,gold,3);
        line(x,y-5,x,y+5,gold,3);
        text(x,y-17,f.patient.name.split(' ').pop(),cream,'bold 17px Rajdhani');
        continue;
      }
      if (f.shelter) continue;
      if (f.color === danger) {
        circle(x, y, 6, danger, '#311615', 2);
        if (g.world.curfew.listeners.has(f.enemy)) circle(x, y, 10, null, gold, 2);
        continue;
      }
      if (g.mode === 'training' && f.color === gold) {
        circle(x, y, 15, null, gold, 2.6);
        continue;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#0a1721';
      ctx.lineWidth = 2;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
    }
    if (this.target) circle(...toMap(this.target), 19, null, mark, 3);
    ctx.save();
    ctx.translate(...toMap(g.player.pos));
    ctx.rotate(Math.PI - g.cam.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 11);
    ctx.lineTo(0, 7);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fillStyle = cream;
    ctx.fill();
    ctx.strokeStyle = '#161c21';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    this.legend();
  }
  legend() {
    const g = this.g,
      zone = this.zone,
      pad = g.input.usingPad,
      id = g.prefs.language === 'id';
    const arena = ARENAS.find((a) => a.id === g.arena);
    el('atlas-name').textContent = arena ? place(arena, g.prefs.language).name : 'Halvard';
    el('atlas-mode').textContent = g.net.active
      ? ui(g, 'ROOM SNAPSHOT  /  ONLINE')
      : zone === AIRYARD
        ? g.prefs.language === 'id'
          ? 'KODE ' + g.world.airyard.seed + '  /  JEDA'
          : 'SEED ' + g.world.airyard.seed + '  /  PAUSED'
        : ui(g, 'FIELD SURVEY  /  PAUSED');
    el('atlas-legend').textContent = this.fix?.curfew
      ? id
        ? 'Kait atau tembak lonceng untuk memancing raksasa hingga ' + CALL.duration + ' detik. Bos kebal.'
        : 'Hook or shoot the bell to draw giants for up to ' + CALL.duration + ' seconds. Bosses resist.'
      : el('obj').textContent;
    el('atlas-status').textContent = this.target
      ? ui(g, this.label) +
        ' · ' +
        Math.round(this.target.distanceTo(g.player.pos)) +
        ' m' +
        (this.fix?.curfew && g.world.curfew.remaining ? ' · ' + Math.ceil(g.world.curfew.remaining) + ' s' : '')
      : pad
        ? id
          ? 'Geser stik kanan dan tekan X.'
          : 'Use right stick and X to mark.'
        : ui(g, 'Click the map to place a waypoint.');
    el('atlas-clear').disabled = !this.target;
    el('atlas-back').textContent =
      (pad ? (id ? 'X Tandai · Y Hapus · ' : 'X Mark · Y Clear · ') : '') +
      buttonName(g, 'map') +
      ' · ' +
      ui(g, this.autoResume ? 'Return to flight' : 'Back to pause');
  }
}
