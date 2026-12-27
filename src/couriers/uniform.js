// Couriers use the shared traveller skeleton. Tailoring, bags, gloves,
// the chest ring and sleeve stripes stay in one skinned draw per courier.
const steel = 0x41464c,
  leather = 0x633520,
  umber = 0x341e13,
  gilt = 0xf0bd65,
  cream = 0xffdfaf;
const cloth = [0xa83a25, 0x16716f, 0xe49a36],
  dark = [0x682619, 0x0c4645, 0x8b4521];
export function courierUniform({
  rig,
  pivot,
  head,
  hips,
  chest,
  arms,
  elbows,
  legs,
  knees,
  hands,
  index,
  color,
}) {
  const i = index === 2 ? 0 : index === 3 ? 1 : 2;
  const scarf = cloth[i];
  const piece = (joint, x, y, z, width, height, depth, c, angle = 0, pitch = 0, n = 8) => {
    const p = pivot(joint, x, y, z);
    p.rotation.set(pitch, 0, angle);
    const h = height * 0.5;
    rig.rings(
      p,
      [
        [-h, 0.0005, 0.0005, c],
        [-h * 0.86, width, depth, c],
        [h * 0.8, width, depth, c],
        [h, 0.0005, 0.0005, c],
      ],
      n,
    );
    return p;
  };
  const stud = (j, x, y, z, r = 0.012) => piece(j, x, y, z, r, r * 2, r * 0.73, gilt, 0, 0, 8);
  rig.rings(
    hips,
    [
      [-0.233, 0.231, 0.181, leather],
      [-0.22, 0.235, 0.186, leather],
      [-0.21, 0.234, 0.184, gilt],
      [-0.204, 0.233, 0.185, leather],
      [-0.202, 0.232, 0.183, color],
      [-0.093, 0.21, 0.164, color],
      [0.032, 0.178, 0.137, color],
      [0.038, 0.189, 0.143, umber],
      [0.08, 0.189, 0.146, leather],
      [0.09, 0.189, 0.145, umber],
    ],
    16,
  );
  piece(hips, 0, 0.066, 0.146, 0.051, 0.058, 0.013, gilt);
  piece(hips, 0, 0.067, 0.159, 0.034, 0.031, 0.006, umber);
  stud(hips, 0, 0.063, 0.163, 0.008);
  for (const s of [-1, 1]) {
    const j = s < 0 ? 0 : 1;
    piece(chest, 0.112 * s, 0.239, 0.111, 0.022, 0.39, 0.021, leather, 0.207 * s, -0.068);
    piece(chest, 0.113 * s, 0.244, 0.132, 0.011, 0.38, 0.009, 0x8c5031, 0.207 * s, -0.068);
    piece(chest, 0.071 * s, 0.235, 0.142, 0.017, 0.157, 0.009, umber, -s * 0.86);
    piece(chest, 0.077 * s, 0.235, 0.149, 0.006, 0.152, 0.004, gilt, -s * 0.86);
    piece(chest, 0.134 * s, 0.358, 0.119, 0.031, 0.05, 0.014, gilt);
    piece(chest, 0.135 * s, 0.358, 0.128, 0.023, 0.026, 0.009, umber);
    piece(chest, 0.082 * s, 0.395, 0.114, 0.037, 0.101, 0.014, dark[i], s * 0.72);
    stud(chest, 0.102 * s, 0.317, 0.148);
    const loop = pivot(chest, 0, 0.183, 0.19);
    for (let k = 0; k < 4; k++) {
      const a = ((k + 0.5) * Math.PI) / 4;
      piece(loop, 0.048 * s * Math.sin(a), 0.046 * Math.cos(a), 0, 0.008, 0.048, 0.013, gilt, -a * s);
    }
    const elbow = elbows[j],
      arm = arms[j];
    rig.rings(
      arm,
      [
        [-0.164, 0.064, 0.065, color],
        [-0.156, 0.068, 0.066, scarf],
        [-0.137, 0.073, 0.073, scarf],
        [-0.128, 0.072, 0.071, cream],
        [-0.12, 0.069, 0.069, color],
        [-0.061, 0.08, 0.076, color],
        [-0.054, 0.087, 0.079, steel],
        [-0.047, 0.088, 0.079, gilt],
        [0.029, 0.077, 0.071, steel],
        [0.053, 0.039, 0.049, steel],
        [0.064, 0.008, 0.008, steel],
      ],
      12,
    );
    rig.rings(elbow, [
      [-0.254, 0.049, 0.048, umber],
      [-0.223, 0.055, 0.052, umber],
      [-0.211, 0.061, 0.054, gilt],
      [-0.194, 0.061, 0.058, leather],
      [-0.138, 0.064, 0.06, leather],
      [-0.127, 0.064, 0.061, umber],
      [-0.122, 0.048, 0.05, color],
    ]);
    const hand = hands[j];
    piece(hand, 0, -0.052, 0, 0.052, 0.139, 0.054, leather);
    piece(hand, -s * 0.044, -0.052, 0.035, 0.019, 0.059, 0.023, leather, -s * 0.43);
    for (let q = 0; q < 4; q++)
      piece(
        hand,
        0.004,
        -0.122 + 0.004 * Math.abs(q - 2),
        0.031 - 0.021 * q,
        0.022,
        0.062,
        0.013,
        umber,
        -s * 0.31,
      );
    rig.rings(legs[j], [
      [-0.341, 0.076, 0.074, leather],
      [-0.319, 0.079, 0.075, umber],
      [-0.309, 0.081, 0.077, leather],
      [-0.279, 0.081, 0.077, leather],
    ]);
    rig.rings(knees[j], [
      [-0.211, 0.089, 0.081, umber],
      [-0.185, 0.089, 0.082, leather],
      [-0.166, 0.086, 0.076, umber],
      [-0.15, 0.084, 0.079, gilt],
      [-0.147, 0.082, 0.078, umber],
    ]);
  }
  piece(hips, 0.194, -0.069, 0.081, 0.08, 0.173, 0.071, leather, -0.12);
  piece(hips, 0.194, -0.041, 0.104, 0.078, 0.089, 0.065, umber, -0.12);
  stud(hips, 0.193, -0.061, 0.168);
  for (let j = 0; j < 4; j++) stud(chest, 0, 0.075 + 0.088 * j, 0.139, 0.009);
  rig.rings(
    chest,
    [
      [0.393, 0.082, 0.08, dark[i]],
      [0.414, 0.16, 0.137, dark[i]],
      [0.444, 0.18, 0.144, scarf],
      [0.466, 0.177, 0.148, scarf],
      [0.475, 0.158, 0.149, dark[i]],
      [0.487, 0.166, 0.154, scarf],
      [0.518, 0.154, 0.137, scarf],
      [0.54, 0.129, 0.122, dark[i]],
      [0.553, 0.092, 0.095, dark[i]],
    ],
    16,
  );
  const tail = piece(chest, -0.14, 0.374, -0.254, 0.064, 0.31, 0.021, scarf, -0.62, 0.22);
  piece(tail, 0, -0.11, 0, 0.064, 0.014, 0.023, cream);
  if (i === 0) {
    rig.rings(
      head,
      [
        [0.146, 0.132, 0.132, umber, 0.038],
        [0.15, 0.142, 0.17, umber, 0.028],
        [0.156, 0.143, 0.169, leather, 0.028],
        [0.163, 0.132, 0.154, leather, 0.012],
        [0.173, 0.134, 0.152, gilt, 0.012],
        [0.19, 0.144, 0.161, umber],
        [0.202, 0.146, 0.164, umber],
        [0.21, 0.141, 0.163, gilt],
      ],
      18,
    );
    piece(head, 0, 0.207, 0.163, 0.032, 0.048, 0.008, cream);
    stud(head, 0, 0.203, 0.171, 0.017);
    for (const s of [-1, 1]) piece(head, s * 0.093, 0.083, 0.061, 0.014, 0.102, 0.025, umber);
  } else {
    piece(head, 0, 0.168, -0.155, 0.091, 0.03, 0.091, scarf);
    for (const s of [-1, 1])
      piece(head, 0.084 * s, 0.112, 0.062, 0.019, 0.164, 0.032, 0x542f1c, s * 0.11, -0.17);
  }
}
