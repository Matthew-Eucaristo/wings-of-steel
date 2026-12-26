// Small movable timber frames. Keep all centre lines open to the wagon,
// and leave the long approach out of the gate free of geometry above head height.
import { Vector3, Color } from 'three';
import { Convex, boxPlanes } from '../collision.js';

const colors = [0xb64531, 0x337875, 0xde8b33, 0x4e568a, 0x8b3545, 0x668742];
export function marketPlan() {
  const stalls = [];
  function offer(x, z, yaw) {
    const id = stalls.length;
    const width = 4.35,
      depth = 2.35;
    const frame = {
      id,
      x,
      z,
      yaw,
      w: width,
      d: depth,
      h: 3.03,
      top: 3.49,
      market: true,
      dead: false,
      hp: 42,
      maxHp: 42,
      plaster: new Color(colors[(id * 5 + 2) % colors.length]),
      cols: [],
    };
    // Separate the counter and sloping canopy so the space in between is
    // usable for a line or a pistol round. Poles are narrow decoration.
    const solid = (y, z0, w, h, d) => {
      const c = new Vector3(x + Math.sin(yaw) * z0, y, z + Math.cos(yaw) * z0);
      const col = new Convex(c, yaw, boxPlanes(w * 0.5, h * 0.5, d * 0.5), Math.hypot(w, h, d) * 0.5, {
        surface: 'wood',
      });
      col.house = frame;
      frame.cols.push(col);
    };
    solid(0.62, 0.02, 4.08, 1.24, 2.05);
    solid(2.98, 0, 4.38, 0.36, 2.59);
    frame.bench = frame.cols[0];
    stalls.push(frame);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI * 0.25;
    for (let k of [-1, 1]) {
      const t = a + k * 0.119,
        r = 26.2 + (i % 2 ? -0.54 : 0.6);
      offer(r * Math.sin(t), r * Math.cos(t), t + Math.PI);
    }
  }
  // The lane between consecutive rings is 24 m centre-to-centre.
  for (let j = 0; j < 5; j++) {
    const z = 62 + j * 24;
    for (const sign of [-1, 1]) offer(sign * 9.4, z, (-sign * Math.PI) / 2);
  }
  return stalls;
}
