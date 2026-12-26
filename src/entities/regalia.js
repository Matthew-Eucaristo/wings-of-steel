// Relief cut into a helmet, a breastplate or a back plate. Coordinates are
// joint-local. Keeping the inlay on the same surface as its fasteners avoids
// projecting decals across the pilot, or across armour that came off.
const dark = 0x1b2028,
  bone = 0xf8d18c,
  oxide = 0x56291d;

// A rolled crown with a darker liner. Each blade crosses the brim before
// tapering out to a fine point. The rear stays low above the weak spot.
export function coronet(h, siege, iron, trim, cloth) {
  const base = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i * Math.PI) / 18,
      x = Math.sin(a),
      z = Math.cos(a);
    const lift = 0.16 * Math.max(0, z) ** 3;
    base.push([
      [x * 0.652, 1.198, z * 0.763 - 0.031, dark],
      [x * 0.748, 1.237, z * 0.858 - 0.031, trim, 0.74],
      [x * 0.746, 1.286, z * 0.85 - 0.031, trim, 1.2],
      [x * 0.733, 1.314 + lift * 0.21, z * 0.838 - 0.031, dark],
      [x * 0.701, 1.395 + lift * 0.54, z * 0.8 - 0.031, cloth],
      [x * 0.704, 1.43 + lift * 0.64, z * 0.802 - 0.031, trim],
      [x * 0.681, 1.477 + lift * 0.72, z * 0.782 - 0.031, trim, 1.21],
      [x * 0.425, 1.471 + lift * 0.69, z * 0.451 - 0.031, iron, 0.74],
    ]);
  }
  h.ridge(1, base);
  const count = siege ? 4 : 5;
  for (let i = -count; i <= count; i++) {
    const centre = i * (siege ? 0.363 : 0.33),
      x = Math.sin(centre),
      z = Math.cos(centre);
    const end = 1.82 + (i % 2 === 0 ? 0.318 : 0) + 0.21 * z + (i === 0 ? 0.115 : 0);
    const point = (along, spread, y, metal, shine = 1) => [
      x * (0.705 + along) + z * spread,
      y,
      z * (0.799 + along) - x * spread - 0.031,
      metal,
      shine,
    ];
    const rows = [];
    const bright = siege ? 0xcde8ef : trim,
      deep = siege ? 0x28495b : oxide;
    for (const [rise, width, offset] of [
      [1.309, 0.119, -0.031],
      [1.452, 0.129, 0.018],
      [1.542, 0.097, 0.056],
      [1.638, 0.076, 0.099],
      [end, 0.002, 0.183],
    ]) {
      const w = width;
      rows.push([
        point(offset, -w, rise, bright, 0.68),
        point(offset + 0.018, -0.69 * w, rise, bright, 1.22),
        point(offset + 0.039, -0.38 * w, rise, deep),
        point(offset + 0.053, 0, rise, bright, 1.3),
        point(offset + 0.016, 0.76 * w, rise, bright, 0.71),
        point(offset, w, rise, bright, 1.12),
        point(offset - 0.048, 0, rise, iron, 0.55),
        point(offset, -w, rise, bright, 0.73),
      ]);
    }
    h.ridge(1, rows);
  }
}

// The same curve defines buckles and strapping across the tapered cuirass.
// Positive z faces the enemy. The two sides of each ridge share seam vertices.
function breast(back, g, heavy) {
  const dir = back ? -1 : 1;
  const radius = heavy ? 1.34 : 1.22;
  return (u, y, h, c, light = 1) => {
    const f = Math.sqrt(1 - (u / radius) ** 2);
    // Roll both straps over the shoulder at the top edge.
    const curl = Math.max(0, y - (heavy ? 2.41 : 2.338));
    const z = (heavy ? 0 : 0.066) + dir * ((1.08 + 0.026 * (2.1 - y)) * g * f + h - curl * curl * 2.85 * g);
    return [u * g, y, z, c, light];
  };
}
export function harness(m, g, heavy, iron, trim, cloth) {
  for (const back of [false, true]) {
    const lift = heavy ? -0.128 : 0;
    for (const side of [-1, 1]) {
      const at = breast(back, g, heavy);
      const belt = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12,
          y = 1.705 + lift + 0.91 * t;
        const x = 0.014 + 1.003 * t - 0.093 * t * t;
        const w = 0.11 * (0.74 + 0.26 * t);
        const fastener = i === 5 || i === 9;
        const lining = back ? dark : cloth;
        belt.push([
          at(x - w, y + 0.038, -0.105, iron, 0.61),
          at(x - w, y + 0.038, 0.019, dark),
          at(x - w * 0.71, y + 0.024, 0.048, fastener ? (back ? iron : trim) : lining, 1.24),
          at(x, y, 0.071, fastener ? (back ? trim : bone) : lining, 0.88),
          at(x + w * 0.7, y - 0.031, 0.049, fastener ? (back ? iron : trim) : lining),
          at(x + w, y - 0.054, 0.014, dark, 0.8),
          at(x + w, y - 0.054, -0.105, iron, 0.8),
        ]);
      }
      m.ridge(side, belt);
      if (back) continue;
      // The chevrons point down to the centre locking boss.
      for (let j = 0; j < 3; j++) {
        const wing = [];
        const h0 = 2.065 + 0.147 * j + lift;
        for (let i = 0; i <= 7; i++) {
          const t = i / 7,
            x = 0.11 + (0.29 + j * 0.108) * t;
          const y = h0 + (0.174 + j * 0.012) * t + 0.078 * t * t;
          const w = 0.074 * (1 - t * t) + 0.002;
          wing.push([
            at(x, y - w, -0.031, dark),
            at(x, y - w, 0.023, iron),
            at(x, y - w * 0.5, 0.046, trim, 0.47),
            at(x, y + 0.002, 0.078, trim, 1.27),
            at(x, y + w * 0.62, 0.046, j === 1 ? cloth : trim),
            at(x, y + w, -0.035, dark),
          ]);
        }
        m.ridge(side, wing);
      }
    }
    const at = breast(back, g, heavy);
    if (back) {
      // No gold disc on the back: at speed the nape must be the only target.
      for (const side of [-1, 1]) {
        const rows = [];
        for (const [y, w, depth, c] of [
          [0.245, 0.181, 0.022, dark],
          [0.142, 0.259, 0.082, iron],
          [0.115, 0.267, 0.109, iron],
          [0.086, 0.241, 0.095, cloth],
          [-0.108, 0.193, 0.083, cloth],
          [-0.141, 0.165, 0.069, iron],
          [-0.254, 0.005, 0.052, dark],
        ]) {
          rows.push([
            at(0, 1.804 + y + lift, depth + 0.04, c, 0.97),
            at(w * 0.82, 1.804 + y + lift, depth, c, 0.88),
            at(w, 1.804 + y + lift, depth - 0.045, dark, 0.78),
            at(w, 1.804 + y + lift, depth - 0.19, iron, 0.52),
          ]);
        }
        m.ridge(side, rows);
      }
      continue;
    }
    const ring = [];
    for (let i = 0; i <= 16; i++) {
      const angle = (i * Math.PI) / 8,
        x = Math.sin(angle),
        y = Math.cos(angle);
      const line = [];
      for (const [r, z, col, l] of [
        [0.26, -0.063, iron, 0.44],
        [0.253, 0.05, dark, 0.83],
        [0.23, 0.079, trim, 0.67],
        [0.202, 0.125, trim, 1.22],
        [0.18, 0.091, oxide, 0.8],
        [0.155, 0.097, cloth, 0.92],
        [0.135, 0.129, dark, 1],
        [0.117, 0.153, trim, 0.87],
        [0.002, 0.207, bone, 1.12],
      ])
        line.push(at((x * r) / g, 1.824 + lift + y * r, z, col, l));
      ring.push(line);
    }
    m.ridge(1, ring);
  }
}
