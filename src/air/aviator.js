import * as T from 'three';
import { lockOfHair } from '../entities/portrait.js';

const gold = 0xe8ac54;
function finish(color, metalness = 0, roughness = 0.52) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}

// Hero costume for the three close-ups. Built only once per visit to the
// chapter. Everything follows the same animated head joint as the gaze.
export function aviator(a) {
  const head = a.head;
  const brass = finish(gold, 0.76, 0.27);
  const steel = finish(0x644028, 0.55, 0.38);
  const leather = finish(0x4b281e);
  const leatherTrim = finish(0x9f6337);
  const lens = finish(0x18495b, 0.65, 0.18);
  const silk = finish(0x96a6bf, 0.09);
  const enamel = finish(0x327f81, 0.2, 0.24);
  const hair = [];
  const mk = (parent, g, m, x, y, z) => {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const dome = new T.SphereGeometry(1, 18, 12);
  const stud = (parent, m, x, y, z, r) => mk(parent, dome, m, x, y, z).scale.setScalar(r);
  const strap = (m, r, h, y) =>
    mk(head, new T.CylinderGeometry(r, r + 0.003, h, 48, 1, true), m, 0, y, -0.007).scale.set(0.986, 1, 1.117);
  strap(leather, 0.109, 0.024, 0.169);
  strap(leatherTrim, 0.111, 0.0021, 0.16);
  strap(leatherTrim, 0.11, 0.0014, 0.178);
  a.browMat.color.setHex(0x624d4a);
  a.sheenMat.color.setHex(0xb3c2d3);
  for (let i = -5; i <= 5; i++) {
    const side = i < 1 ? -1 : 1;
    const t = i * 0.253;
    const l = mk(
      head,
      lockOfHair(
        0.033,
        0.041 + 0.049 * Math.pow(Math.abs(i / 5), 2) + 0.014 * Math.sin(i * 5.75),
        0.015,
        side * 1.8,
      ),
      i % 4 === 2 ? silk : i % 2 ? a.hairMat : a.sheenMat,
      Math.sin(t) * 0.092,
      0.171 - 0.014 * Math.abs(i / 5),
      Math.cos(t) * 0.096,
    );
    l.rotation.set(-0.02, t, 0.62 * side, 'YXZ');
    if (Math.abs(i) >= 4) hair.push(l);
  }
  // Windblown tendrils, alternating colours give the silver braid a soft edge.
  for (const side of [-1, 1]) {
    const lock = mk(
      head,
      lockOfHair(0.015, side < 0 ? 0.116 : 0.098, 0.012, -side * 0.7),
      silk,
      side * 0.076,
      0.147,
      0.05,
    );
    lock.rotation.set(-0.028, side * 0.52, 0.11 * side, 'YXZ');
    hair.push(lock);
    const cup = new T.Group();
    head.add(cup);
    cup.position.set(side * 0.043, 0.173, 0.099);
    cup.rotation.set(-0.38, side * 0.4, -0.07 * side, 'YXZ');
    const rim = (r, h, m, z) => mk(cup, new T.TorusGeometry(r, h, 10, 42), m, 0, 0, z);
    rim(0.032, 0.008, leather, 0);
    rim(0.031, 0.0053, steel, 0.009);
    rim(0.031, 0.0028, brass, 0.014);
    rim(0.026, 0.0014, brass, 0.013);
    mk(cup, dome, lens, 0, 0, 0.01).scale.set(0.029, 0.029, 0.009);
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      stud(cup, steel, Math.sin(t) * 0.031, Math.cos(t) * 0.031, 0.016, 0.0013);
    }
    const temple = new T.Group();
    head.add(temple);
    temple.position.set(side * 0.09, 0.166, 0.059);
    temple.rotation.y = side * 1.09;
    mk(temple, new T.BoxGeometry(0.028, 0.021, 0.012), steel, 0, 0, 0);
    mk(temple, new T.BoxGeometry(0.013, 0.028, 0.013), brass, 0, 0, 0.002);
    stud(temple, enamel, 0, 0, 0.008, 0.0048);
    stud(head, brass, side * 0.095, 0.061, 0.01, 0.0042);
    mk(head, dome, enamel, side * 0.096, 0.05, 0.011).scale.set(0.0047, 0.0091, 0.0047);
  }
  mk(head, new T.BoxGeometry(0.028, 0.012, 0.011), steel, 0, 0.171, 0.113);
  mk(head, new T.BoxGeometry(0.011, 0.014, 0.012), brass, 0, 0.171, 0.114);
  // Eye darts lead the turn of the head. Close the lids on each shift
  // between the letter, the listener, and the horizon.
  return (t, read, smile, open, alert = 0) => {
    const glint = Math.sin(t * 2.5) * 0.045;
    const shift = Math.tanh(5.4 * Math.sin(t * 2.11));
    const blink = Math.pow(Math.max(0, Math.cos(1.87 * t - 0.82)), 225);
    a.eyes.set(
      -1.17 * read + shift * 0.73 + alert * 2.65,
      0.4 - 3.8 * read + 2.81 * alert,
      (1 - 0.21 * smile - 0.085 * read + 0.079 * alert) * (1 - blink),
      smile * 0.7,
    );
    a.say(open, 0.84 * smile - 0.28 * alert, 0.24 + 0.24 * Math.cos(t * 19.14));
    hair.forEach(
      (lock, i) =>
        (lock.rotation.x = -0.019 + 0.076 * Math.sin(t * 6 + i * 1.48) + 0.027 * Math.cos(11 * t + i * 0.71)),
    );
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      a.brows[i].rotation.z = side * (0.095 - 0.268 * read - 0.11 * smile);
      a.brows[i].position.y = 0.117 + 0.003 * read + 0.0035 * smile + glint * 0.016;
      a.brows[i].position.y += 0.003 * open + 0.003 * alert;
      a.brows[i].rotation.z += side * 0.13 * alert;
    }
  };
}
