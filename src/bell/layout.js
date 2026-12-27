import { SPIRE } from '../field.js';
import { mulberry32 } from '../util.js';

export const towerDecks = [46, 36, 55, 41, 48, 41, 55, 36].map((deck, i) => {
  const yaw = (i * Math.PI) / 4;
  return {
    id: i,
    x: SPIRE.x - Math.sin(yaw) * 96,
    z: SPIRE.z - Math.cos(yaw) * 96,
    yaw,
    deck,
  };
});

// Plan lots in concentric wards. Leave eight continuous aisles to the
// projecting balconies, plus an uninterrupted route between each pair.
export function terraces() {
  const rng = mulberry32(17489);
  const lots = [];
  for (const [r, doors, height, spread, wallDepth] of [
    [65, 2, 10, 6, 14],
    [94, 2, 20, 11, 19],
    [133, 4, 23, 17, 21],
    [164, 5, 15, 23, 20],
    [201, 6, 29, 21, 26],
  ]) {
    const pitch = Math.PI / (doors * 4);
    for (let i = 0; i < 8 * doors; ++i) {
      const row = i % doors;
      if (r > 135 && rng() < 0.15) continue;
      const yaw = (i + 0.5) * pitch;
      const width =
        r === 94 ? 22 : Math.min(25, 2 * (r - wallDepth * 0.5 - 1.8) * Math.tan(0.5 * pitch) - 4.55);
      const setBack = r + (r < 126 ? 2 : r === 201 ? 11 : 6) * (rng() - 0.5);
      lots.push({
        x: SPIRE.x - Math.sin(yaw) * setBack,
        z: SPIRE.z - Math.cos(yaw) * setBack,
        yaw,
        w: width - 3 * rng(),
        d: wallDepth - 2 * rng(),
        h:
          height +
          spread * rng() +
          (r >= 131 ? (Math.sin(4 * yaw + 0.61) + Math.cos(8 * yaw - 0.28)) * 4.7 : 0),
        flat: (r < 100 && row === 1) || rng() < 0.16,
        material: Math.floor(5 * rng()),
      });
    }
  }
  return lots;
}
