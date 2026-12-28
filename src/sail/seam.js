import * as T from 'three';
import { spool } from '../avenue/keepsakes.js';
import { station } from '../couriers/station.js';
import { Rivets, hinge, iron, brass, gild, steel, night, brassDark } from '../bell/ironwork.js';
import { cloth, fabric, pin } from './silk.js';

const { smootherstep: ease } = T.MathUtils;
const red = 0xb91b1d;
const a = new T.Vector3(),
  b = new T.Vector3();
const identity = new T.Vector3(0, 1, 0);
const template = new T.CylinderGeometry(1, 1, 1, 9);
const normal = new T.Vector3();
const rim = new T.Color(2.7, 0.97, 0.34);

function cotton(group, mats) {
  const m = new Rivets(),
    wood = new Rivets();
  m.flat = wood.flat = true;
  m.drum(0, 0, 0, 0.046, 0.145, 0x6c342a);
  for (let j = 0; j < 22; j++) {
    const angle = j * 0.039;
    m.ring(
      0,
      (j - 10.5) * 0.0052,
      0,
      0.049 + 0.00046 * Math.cos(31 * angle),
      j % 4 === 0 ? 0xb52816 : 0x831015,
      Math.PI / 2 + 0.012 * Math.sin(angle * 9),
    );
  }
  for (const d of [-1, 1]) {
    wood.drum(0, d * 0.066, 0, 0.062, 0.012, 0x6e3522);
    m.drum(0, d * 0.073, 0, 0.062, 0.004, brass);
    wood.drum(0, d * 0.077, 0, 0.044, 0.003, 0x462125);
    m.drum(0, d * 0.078, 0, 0.013, 0.006, night);
  }
  const node = hinge(group);
  node.add(
    m.finish(mats.metal),
    wood.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.71 })),
  );
  return node;
}

function shears(mats) {
  const blades = [];
  for (const d of [-1, 1]) {
    const m = new Rivets();
    m.flat = true;
    // Hinge at the origin. The tiny brass rings are the finger grips.
    m.box(0, d * 0.007, -0.018, 0.127, 0.009, 0.006, steel, 0, d * 0.096);
    m.spike(-0.108, d * 0.012, -0.018, 0.011, 0.111, 0xb5c8d7, 0, Math.PI / 2);
    m.box(0.067, d * 0.014, -0.018, 0.043, 0.009, 0.007, gild, 0, d * 0.36);
    m.ring(0.097, d * 0.026, -0.018, 0.023, brass);
    m.disc(0, 0, -0.021, 0.011, 0.023, gild);
    blades.push(m.finish(mats.metal));
  }
  return blades;
}

function stitch(mats) {
  const desk = station(false);
  const { group, lamp, folio } = desk;
  folio.visible = false;
  lamp.position.set(0.638, 0.937, 0.063);
  const half = fabric(mats).side.clone();
  group.add(half);
  half.scale.setScalar(0.944);
  // Place the trailing hem beside the warden's working hand.
  half.scale.x = -0.944;
  half.position.set(-0.139, 1.087, 0.446);
  half.rotation.set(0.096, 0, 0, 'YXZ');
  const bench = new Rivets();
  bench.flat = true;
  for (let i = 0; i < 8; i++) {
    const z = -0.91 + i * 0.198;
    bench.box(-1.56, 0.879, z, 3.24, 0.085, 0.196, [0x6c422c, 0x89502d, 0x612d24][i % 3]);
    bench.box(-1.56, 0.906, z + 0.081, 3.145, 0.025, 0.019, 0x4a2118);
  }
  for (const x of [-3.06, -1.61, -0.76])
    for (const z of [-0.81, 0.46]) {
      bench.box(x, 0.44, z, 0.119, 0.89, 0.116, 0x523126);
      bench.box(x, 0.63, z, 0.128, 0.081, 0.124, brassDark);
    }
  for (let j = 0; j < 3; j++) {
    bench.drum(-0.91 - j * 0.93, 0.921, 0.541, 0.033, 0.032, brass);
  }
  group.add(bench.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));
  const spool = cotton(group, mats),
    scissors = shears(mats);
  const tool = hinge(group);
  tool.add(...scissors);
  const thread = hinge(group);
  const lengths = [];
  const silk = new T.MeshStandardMaterial({
    color: red,
    roughness: 0.71,
    emissive: 0x451112,
    emissiveIntensity: 0.36,
  });
  for (let i = 0; i < 10; i++) {
    const line = new T.Mesh(template, silk);
    line.scale.set(0.0021, 1, 0.0021);
    line.castShadow = true;
    thread.add(line);
    lengths.push(line);
  }
  const marks = new Rivets();
  marks.flat = true;
  const hole = cloth(0.012, 0.969, new T.Vector3())
    .multiply(half.scale)
    .applyQuaternion(half.quaternion)
    .add(half.position);
  for (let j = 1; j <= 18; j++) {
    const u = 0.012 + j * 0.009;
    cloth(u, 0.969, a);
    cloth(u + 0.0056, 0.969, b);
    a.y += 0.013;
    b.y += 0.013;
    pin(marks, a, b, 0.0038, j % 2 === 0 ? 0xfd5b40 : 0xce2623);
  }
  half.add(marks.finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.54 })));
  const end = new T.Vector3(),
    tip = new T.Vector3();
  function sew(t) {
    const lift = ease(t, 0.38, 1.48) - ease(t, 3.34, 4.63);
    const snip = ease(t, 3.03, 3.23);
    const rest = ease(t, 3.44, 4.34);
    const pull = ease(t, 1.31, 2.87);
    const take = ease(t, 8.1, 9.04) - ease(t, 11.83, 13.44);
    spool.position.set(
      hole.x + 0.364 + 0.092 * pull,
      1.024 + 0.27 * lift + 0.231 * take,
      hole.z - 0.016 + 0.021 * pull - 0.049 * take,
    );
    spool.rotation.set(-0.067 + 0.36 * lift, 0.22 * t, 0.11 + 0.29 * lift - 0.36 * take);
    spool.position.y += Math.sin(t * 4.6) * 0.0033;
    end.set(-0.045, 0.006, 0).applyQuaternion(spool.quaternion).add(spool.position);
    tip.lerpVectors(hole, end, 0.45);
    tip.y -= 0.011;
    tip.y += 0.105 * (1 - ease(t, 2.58, 3.03));
    // The free ends recoil into the shade of the seam after the cut.
    const close = ease(t, 3.09, 3.5);
    const tail = ease(t, 3.19, 3.81);
    const tilt = 1 - close;
    tool.position.copy(tip);
    tool.position.x -= 0.106 + 0.143 * tail;
    tool.position.z -= 0.036 + 0.051 * rest;
    tool.position.y += 0.011 + 0.078 * (1 - ease(t, 1.78, 2.91));
    tool.position.y = T.MathUtils.lerp(tool.position.y, 0.971, rest);
    tool.rotation.set(-0.225 - 1.36 * rest, Math.PI - 0.131, 0.05 - 0.34 * rest);
    tool.visible = t < 13.84;
    scissors[0].rotation.z = 0.27 - 0.269 * snip;
    scissors[1].rotation.z = -0.27 + 0.269 * snip;
    const point = (v, j) => {
      const k = j / lengths.length;
      v.lerpVectors(hole, end, k);
      v.y -= 0.081 * Math.sin(Math.PI * k) * (1.21 - 0.9 * lift);
      if (j < 6) {
        v.lerp(hole, 0.87 * close);
        v.y -= 0.012 * close * k;
      } else v.lerp(end, 0.84 * close);
      v.y += 0.008 + Math.sin(t * 8.1 + k * 3.4) * 0.005 * tilt;
    };
    for (let j = 0; j < lengths.length; j++) {
      const line = lengths[j];
      line.visible = j !== 5 || close < 0.009;
      point(a, j);
      point(b, j + 1);
      line.position.lerpVectors(a, b, 0.5);
      line.scale.y = a.distanceTo(b) + 0.0018;
      line.quaternion.setFromUnitVectors(identity, normal.subVectors(b, a).normalize());
    }
    return { snip, rest, lift, take };
  }
  return { group, spool, tool, half, hole, desk, sew };
}

export function keepsakes(parent, mats) {
  const room = hinge(parent);
  room.name = 'The light we owe';
  const bench = stitch(mats);
  const reel = spool(mats),
    scratch = new Rivets(),
    chisel = hinge(room);
  scratch.flat = true;
  scratch.drum(0, 0.07, 0, 0.011, 0.122, 0x392321);
  scratch.drum(0, 0.019, 0, 0.014, 0.034, brass);
  scratch.drum(0, 0.012, 0, 0.012, 0.032, steel);
  scratch.taper(0, 0.136, 0, 0.012, 0.029, brass);
  chisel.add(scratch.finish(mats.metal));
  const marks = [];
  for (let i = 0; i < 2; i++) {
    const m = new Rivets();
    m.flat = true;
    m.box(0, 0, 0, 0.0027, 0.0018, 0.023, 0x4b190c);
    m.box(0.0017, 0.0005, 0, 0.0014, 0.0019, 0.023, gild);
    const notch = m.finish(mats.metal);
    reel.add(notch);
    const a = -0.487 - i * 0.179;
    notch.position.set(0.075 * Math.sin(a), 0.0634, 0.075 * Math.cos(a));
    notch.rotation.y = a;
    marks.push(notch);
  }
  const glint = new T.Mesh(new T.IcosahedronGeometry(0.0041, 1), new T.MeshBasicMaterial({ color: rim }));
  chisel.add(glint);
  room.add(bench.group, reel);
  return { room, bench, reel, marks, chisel, glint };
}
