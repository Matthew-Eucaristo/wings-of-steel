import { Vector3, MathUtils } from 'three';
import { buttonName } from '../input/prompts.js';
import { clearPassage } from '../physics/wingman.ts';
import { RESCUE } from './squadRescue.ts';
const point = new Vector3();
const clamp = MathUtils.clamp;

// Show one line prompt at a time. A marked patient takes precedence
// when looking around. The pilot actually in reach wins on B or R3.
export function showLifeline(game, el, visible = true) {
  const { player: p, cam, squad, atlas, prefs } = game;
  const hide = () => {
    if (!el.hidden) el.hidden = true;
  };
  if (!visible || p.dead || !squad || game.cannon.mounted || p.grabbedBy || game.story.school) return hide();
  let m = squad.casualty();
  const inReach = !!m;
  if (!m) {
    const tag = atlas?.fix?.patient;
    let best = Infinity;
    for (const other of squad.members) {
      if (!other.downed) continue;
      const d = other === tag ? -1 : other.pos.distanceToSquared(p.pos);
      if (d < best) {
        m = other;
        best = d;
      }
    }
  }
  if (!m) return hide();
  const id = prefs.language === 'id';
  const d = m.pos.distanceTo(p.pos);
  const blocked = !inReach && d <= RESCUE.reach && !clearPassage(game.world.col, p.pos, m.pos);
  const near = d < RESCUE.onFoot;
  const meter = el.lastElementChild,
    key = el.firstElementChild;
  point.copy(m.pos);
  point.y += 1.3;
  point.project(cam.camera);
  let x = point.x,
    y = -point.y;
  if (point.z > 1 || !Number.isFinite(x + y)) {
    const a = Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z) - cam.yaw;
    x = -Math.sin(a) * 3;
    y = -Math.cos(a) * 3;
  }
  const k = Math.max(1, Math.abs(x) / 0.67, Math.abs(y) / 0.6);
  const w = innerWidth,
    h = innerHeight;
  // Keep the aiming point free even when the patient is underfoot.
  const below = near || m.tether;
  const top = below ? h * 0.63 : clamp(h * (0.5 + (0.5 * y) / k) - 30, h * 0.23, h * 0.73);
  const left = below
    ? w * 0.5
    : clamp(w * (0.5 + (0.5 * x) / k), 109, Math.max(109, w - (w > 915 ? 276 : 120)));
  const code = inReach && !m.tether ? buttonName(game, 'interact') : '+';
  const action = m.tether
    ? near
      ? id
        ? 'MENOLONG'
        : 'REVIVING'
      : id
        ? 'MENARIK'
        : 'TOWING'
    : inReach
      ? near
        ? id
          ? 'BANTU'
          : 'REVIVE'
        : id
          ? 'TARIK'
          : 'TOW'
      : blocked
        ? id
          ? 'TERHALANG'
          : 'BLOCKED'
        : d > RESCUE.reach
          ? id
            ? 'DEKATI'
            : 'CLOSE IN'
          : id
            ? 'BIDIK'
            : 'AIM';
  const name = m.name.split(' ').pop().toUpperCase();
  const text =
    action +
    ' ' +
    name +
    ' · ' +
    (near && m.reviveProg > 0 ? Math.round(m.reviveProg * 100) + '%' : Math.ceil(d) + ' m');
  if (key.textContent !== code) key.textContent = code;
  if (meter.textContent !== text) meter.textContent = text;
  el.style.left = Math.round(left) + 'px';
  el.style.top = Math.round(top) + 'px';
  el.classList.toggle('ready', inReach);
  el.style.setProperty('--filled', Math.round(m.reviveProg * 100) + '%');
  el.hidden = false;
}
