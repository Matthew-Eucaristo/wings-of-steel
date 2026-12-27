import * as T from 'three';
import { front } from './face.js';

function cable(points, radius = 0.0016, count = 26) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), count, radius, 6);
}

function veil(visor) {
  const p = [],
    uv = [],
    index = [],
    edges = [[], []];
  const n = 32,
    m = 10;
  for (let j = 0; j <= m; j++) {
    for (let i = 0; i <= n; i++) {
      const v = j / m,
        a = (i / n - 0.5) * (visor ? 2.82 : 3.07);
      const w = Math.sin(a),
        d = Math.cos(a);
      const fold = Math.cos(3 * Math.PI * v) ** 2;
      const x = w * (visor ? 0.105 : 0.083 + 0.01 * v);
      const z = visor ? 0.114 * d + 0.002 : 0.003 + d * (0.083 + 0.01 * v + 0.014 * d * d + 0.003 * fold);
      const y = visor
        ? 0.073 + 0.043 * v + 0.003 * w * w
        : 0.004 + 0.029 * w * w + v * (0.062 - 0.019 * w * w + 0.014 * d ** 7);
      p.push(x, y, z);
      uv.push(i / n, v);
      if (j === 0 || j === m) edges[j === m ? 1 : 0].push([x, y, z]);
      if (i && j) {
        const k = j * (n + 1) + i,
          r = k - n - 2;
        index.push(r, r + 1, k, k, k - 1, r);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return { geo, edges };
}

// Fit the bridge, seam and eyepiece to the head in local space. Keep the
// material count bounded so each option can be merged as one group.
export function fitAccessories(model, head, group, mk, M) {
  const groups = (model.accGroups = {});
  const scar = (groups.scar = group(head));
  const line = [];
  for (let j = 0; j <= 15; j++) {
    const t = j / 15,
      x = 36 + 15 * t + Math.sin(t * 7) * 1.16,
      y = 47 + 33 * t;
    line.push([x * 0.001, y * 0.001, front(x, y) * 0.001 + 0.0013]);
  }
  mk(cable(line, 0.00136), M.scar, scar);
  for (let i = 3; i < 14; i += 4) {
    const [x, y, z] = line[i];
    mk(
      cable(
        [
          [x - 0.003, y + 0.001, z + 0.002],
          [x, y, z + 0.001],
          [x + 0.003, y - 0.001, z - 0.0009],
        ],
        0.0007,
        5,
      ),
      M.scar,
      scar,
    );
  }
  const goggles = (groups.goggles = group(head));
  mk(new T.CylinderGeometry(0.113, 0.115, 0.021, 32, 1, true), M.strap, goggles, 0, 0.157, -0.008).scale.z =
    1.11;
  mk(new T.BoxGeometry(0.028, 0.01, 0.013), model.sheathMat, goggles, 0, 0.156, 0.134);
  for (const s of [-1, 1]) {
    const frame = group(goggles, s * 0.041, 0.156, 0.121);
    frame.rotation.set(-0.34, s * 0.31, -s * 0.09, 'YXZ');
    mk(new T.CylinderGeometry(0.032, 0.033, 0.019, 22), M.strap, frame).rotation.x = Math.PI / 2;
    mk(new T.TorusGeometry(0.029, 0.0052, 8, 22), model.trimMat, frame, 0, 0, 0.009);
    mk(new T.SphereGeometry(0.027, 18, 10), M.glass, frame, 0, 0, 0.01).scale.z = 0.2;
    mk(new T.BoxGeometry(0.015, 0.025, 0.023), M.strap, goggles, s * 0.074, 0.155, 0.102);
    mk(new T.BoxGeometry(0.011, 0.024, 0.021), model.trimMat, goggles, s * 0.089, 0.155, 0.077);
  }
  const patch = (groups.eyepatch = group(head));
  const cover = group(patch, -0.037, 0.094, 0.093);
  cover.rotation.y = -0.39;
  mk(new T.SphereGeometry(0.024, 18, 10), M.strap, cover).scale.set(1.33, 1, 0.52);
  mk(new T.TorusGeometry(0.021, 0.0013, 6, 26), model.sheathMat, cover, 0, 0, 0.006).scale.x = 1.29;
  // Rise over the other eyebrow, then tuck under the hair near the temple.
  const strap = mk(new T.TorusGeometry(0.106, 0.0045, 8, 44), M.strap, patch, 0, 0.117, 0.001);
  strap.rotation.set(Math.PI / 2, 0.468, 0);
  strap.scale.z = 1.12;
  for (const s of [-1, 1]) {
    mk(new T.SphereGeometry(0.0024, 8, 6), model.trimMat, cover, s * 0.025, s * 0.009, 0.007);
  }
  for (const isGlass of [false, true]) {
    const k = isGlass ? 'visor' : 'mask';
    const root = (groups[k] = group(head));
    const { geo, edges } = veil(isGlass);
    mk(geo, isGlass ? M.glass : M.strap, root);
    for (const rim of edges) mk(cable(rim, 0.002, 38), isGlass ? model.sheathMat : model.bootsMat, root);
    for (const s of [-1, 1]) {
      if (isGlass) {
        mk(new T.BoxGeometry(0.013, 0.036, 0.031), model.sheathMat, root, s * 0.1, 0.096, 0.027);
        mk(new T.BoxGeometry(0.014, 0.008, 0.024), model.trimMat, root, s * 0.101, 0.096, 0.028);
      } else {
        mk(
          cable(
            [
              [s * 0.079, 0.052, 0.051],
              [s * 0.088, 0.07, 0.04],
              [s * 0.092, 0.094, 0.019],
            ],
            0.0033,
            9,
          ),
          M.strap,
          root,
        );
        for (let i = 0; i < 3; i++) {
          const vent = mk(
            new T.BoxGeometry(0.0035, 0.016, 0.003),
            model.sheathMat,
            root,
            s * (0.049 + 0.006 * i),
            0.044,
            0.092 - 0.006 * i,
          );
          vent.rotation.set(-0.14, s * 0.7, -s * 0.09);
        }
      }
    }
  }
}
