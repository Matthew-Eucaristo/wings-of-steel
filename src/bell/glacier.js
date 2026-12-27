import * as T from 'three';
import { mulberry32 } from '../util.js';
import { SPIRE, CITY, WATERWORKS } from '../field.js';
import { geology } from '../textures.js';

const tau = Math.PI * 2;
const { smoothstep, clamp } = T.MathUtils;

// The snowfields start outside the 44 m overshoot. Keep the connecting
// pass below the eastern clock, with an unbroken view back to Halvard.
export function cirque() {
  const rng = mulberry32(874231);
  const n = 254,
    rows = 19;
  const vertices = [],
    colors = [],
    uv = [],
    faces = [];
  const flank = new T.Color(0x515368),
    ridge = new T.Color(0x909eb9),
    powder = new T.Color(0xd7ecf6);
  const shade = new T.Color();
  for (let j = 0; j < n; j++) {
    const a = (tau * j) / n;
    const rise =
      0.42 * Math.sin(5 * a + 0.3) +
      0.16 * Math.cos(14 * a) +
      0.13 * Math.cos(23 * a) +
      0.21 * Math.cos(8 * a);
    const spurs = 0.48 * Math.sin(7 * a + 0.3) + 0.16 * Math.cos(18 * a) + 0.29 * Math.sin(11 * a - 0.43);
    const turn = Math.sin(13 * a) * 8 + Math.cos(19 * a) * 6;
    const floor = SPIRE.radius + 62 + turn;
    const width = 302 + 57 * Math.sin(4 * a) + 27 * Math.sin(17 * a);
    for (let k = 0; k < rows; k++) {
      const t = k / (rows - 1);
      const u = Math.sin(t * Math.PI);
      const d = floor + width * t + u * 12 * (rng() - 0.5);
      const rad = a + u * (0.022 * Math.sin(21 * a + 2 * t) + 0.007 * rng());
      const x = SPIRE.x + d * Math.sin(rad),
        z = SPIRE.z + d * Math.cos(rad);
      const cut =
        smoothstep(Math.hypot(x, z) - CITY.radius, 39, 177) *
        smoothstep(Math.hypot(x - WATERWORKS.x, z - WATERWORKS.z) - WATERWORKS.radius, 59, 151);
      const fold =
        Math.sin(41 * a + 2 * t) + 0.66 * Math.cos(33 * a - 7 * t) + 0.37 * Math.sin(94 * a - 5 * t);
      const cleft = t - 0.36 + 0.13 * spurs;
      const crown = t - 0.67 + 0.16 * rise;
      const erosion = 0.7 * Math.cos(7 * a + t * 3) + 0.17 * Math.sin(35 * a + t * 12) + 0.38 * spurs;
      const shelf = Math.exp(-105 * cleft * cleft);
      const crest = Math.exp(-29 * crown * crown);
      const y =
        -3.1 +
        cut *
          u *
          (38 +
            8 * erosion +
            (34 + 18 * spurs) * shelf +
            (66 + 54 * rise) * crest +
            (8 + 9 * crest) * fold +
            17 * (rng() - 0.5));
      vertices.push(x, y, z);
      uv.push((x + 0.41 * y) / 117, (z - 0.34 * y) / 117);
      shade
        .copy(flank)
        .lerp(ridge, clamp(0.29 + 0.31 * spurs + 0.32 * rng(), 0, 1))
        .lerp(powder, smoothstep(y, 41, 119) * 0.69);
      colors.push(shade.r, shade.g, shade.b);
      if (!k) continue;
      const v = j * rows + k,
        w = ((j + 1) % n) * rows + k;
      faces.push(v - 1, v, w - 1, v, w, w - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function glacier(g) {
  const m = new T.MeshLambertMaterial({ map: geology(), vertexColors: true });
  m.customProgramCacheKey = () => 'carillon-cirque';
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vDrift;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDrift=position;');
    s.fragmentShader =
      'varying vec3 vDrift;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
       vec3 fissure=texture2D(map,vMapUv).rgb;
       vec3 fleck=texture2D(map,vMapUv*4.1).rgb;
       float slope=abs(normalize(cross(dFdx(vDrift),dFdy(vDrift))).y);
       float snowline=smoothstep(.59,1.,slope+.16*fissure.g+.2*fleck.b+.14*smoothstep(35.,136.,vDrift.y));
       float pine=(1.-smoothstep(27.,68.,vDrift.y))*smoothstep(.28,.65,.73*fissure.g+.41*fleck.r);
       float striae=sin(vDrift.y*.69+fissure.r*9.+fleck.g);
       vec3 rock=diffuseColor.rgb*(.41+.58*fissure.r+.41*fleck.g+.064*striae);
       vec3 ice=vec3(.74,.88,1.)*(.55+.33*fissure.b+.12*fleck.r);
       float bank=1.-smoothstep(2.,14.,vDrift.y);
       diffuseColor.rgb=mix(mix(rock,ice,snowline),vec3(.026,.066,.096),.89*pine);
       diffuseColor.rgb=mix(diffuseColor.rgb,ice*.75,bank*.58);
    `,
      );
  };
  const out = new T.Mesh(g, m);
  out.name = 'Carillon · glacial cirque';
  return out;
}

// Barycentric sampling roots each tree in the visible slope. Distribute
// the instance buffer uniformly so the low-detail prefix spans every hill.
export function seedSlopes(geometry, slots, rng, count) {
  const { position: p, normal: n } = geometry.attributes,
    id = geometry.index.array;
  const root = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let i = count * 12; i > 0 && count > 0; i--) {
    const t = Math.floor((rng() * id.length) / 3) * 3;
    const j = id[t];
    if (n.getY(j) < 0.51) continue;
    root.fromBufferAttribute(p, j);
    const h = root.y;
    const noise =
      0.36 * Math.sin(0.071 * root.z + 0.015 * root.x) + 0.41 * Math.cos(0.042 * root.x - 0.022 * root.z);
    if (h < 4 || h > 71 + noise * 21 || noise < -0.41) continue;
    b.fromBufferAttribute(p, id[t + 1]).sub(root);
    c.fromBufferAttribute(p, id[t + 2]).sub(root);
    const u = Math.sqrt(rng()),
      a = rng() * u;
    root.addScaledVector(b, a).addScaledVector(c, u - a);
    if (root.y < 3) continue;
    slots.push([root.x, root.z, 0.54 + 1.04 * rng() + noise * 0.39, rng() * tau, root.y - 1.18]);
    count--;
  }
}
