import { Vector3, Quaternion } from 'three';

const inverse = new Quaternion(),
  left = new Vector3();
export function siegeHud(hud) {
  const g = hud.game,
    e = hud.el;
  const s = g.engineers.batteries?.salvo;
  const mounted = g.cannon.mounted;
  const visible = s?.post?.hp > 0 && !!(s.pending || s.giant) && !g.player.dead;
  e.watch.classList.toggle('hidden', !visible);
  if (!visible) return;
  const id = g.prefs.language === 'id';
  const live = !!s.active;
  const post = s.post.name === 'West' ? (id ? 'BARAT' : 'WEST') : id ? 'TIMUR' : 'EAST';
  const time = s.remaining;
  const align = mounted && live && s.time > 0 && s.clear;
  const snap = align && s.snap;
  const key = g.input.usingPad ? 'X' : id ? 'KLIK KIRI' : 'LMB';
  const label = !live
    ? id
      ? 'LEMPARAN'
      : 'WIND-UP'
    : snap
      ? (id ? 'TEMBAK' : 'FIRE') + ' ' + key
      : align
        ? id
          ? 'BIDIK CINCIN'
          : 'AIM AT RING'
        : mounted
          ? id
            ? 'PROYEKTIL'
            : 'SHELL'
          : id
            ? 'CEGAT'
            : 'INTERCEPT';
  const pos = s.active?.pos || s.giant.nape.c;
  e.wire.classList.toggle('hot', !!snap);
  e.wire.classList.toggle('amber', !live);
  hud.setText(e.signal, 'salvo', post + '   ·   ' + label + '   ·   ' + Math.max(0.1, time).toFixed(1) + ' s');
  e.watchBar.style.transform =
    'scaleX(' + Math.max(0.01, Math.min(1, time / (live ? s.active.siege.time : 0.95))) + ')';
  const point = align ? s.mark : pos;
  const cam = g.cam.camera,
    eye = cam.position;
  const marker = hud.project(point);
  const w = innerWidth,
    h = innerHeight;
  const inside =
    marker.z > 0 &&
    marker.z < 1 &&
    marker.x > w * 0.16 &&
    marker.x < w * 0.84 &&
    marker.y > h * 0.23 &&
    marker.y < h * 0.765;
  e.guidance.classList.toggle('edge', !inside);
  e.guidance.classList.toggle('ready', !!snap);
  e.guidance.classList.toggle('lead', !!align);
  if (!inside) {
    left.subVectors(point, eye).applyQuaternion(inverse.copy(cam.quaternion).invert());
    const beta = Math.atan2(-left.y, left.x);
    marker.x = w * (0.5 + 0.289 * Math.cos(beta));
    marker.y = h * (0.5 + 0.208 * Math.sin(beta));
    e.guidance.style.setProperty('--turn', beta + 'rad');
  }
  e.guidance.style.left = marker.x + 'px';
  e.guidance.style.top = marker.y + 'px';
  const showRock = align && s.active;
  e.coal.classList.toggle('hidden', !showRock);
  if (showRock) {
    const rock = hud.project(pos);
    e.coal.style.left = rock.x + 'px';
    e.coal.style.top = rock.y + 'px';
    e.coal.classList.toggle('hidden', rock.z < 0 || rock.z > 1);
  }
}
