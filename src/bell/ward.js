import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cirque, glacier, seedSlopes } from './glacier.js';
import { SPIRE } from '../field.js';
import { needles } from '../conifers.js';
import { Masonry } from '../district.js';
import { mulberry32 } from '../util.js';
import { VCylinder } from '../collision.js';
import { Lanterns } from '../city/lanterns.js';
import { towerDecks } from './layout.js';

const tau = Math.PI * 2;
const warm = new T.Color(3.57, 1.32, 0.29);
const lamp = new T.CylinderGeometry(0.34, 0.23, 1.24, 6);
const q = new T.Vector3();

// From balcony to balcony. Loose spans sit high over the central launch
// points and entirely outside the sweep of the bellwalker's arms.
function garland(posts) {
  const iron = new Masonry(),
    bulbs = new Masonry();
  const points = [];
  for (const t of towerDecks) {
    const x = SPIRE.x - 96 * Math.sin(t.yaw),
      z = SPIRE.z - 96 * Math.cos(t.yaw);
    points.push(new T.Vector3(x, t.deck + 12.12, z));
    const s = Math.sin(t.yaw),
      c = Math.cos(t.yaw);
    for (const distance of [56, 115]) {
      const x = SPIRE.x - s * distance,
        z = SPIRE.z - c * distance;
      for (const side of [-1, 1]) posts.push([x + c * 5.85 * side, z - s * 5.85 * side, t.yaw]);
    }
  }
  const pipe = new T.CylinderGeometry(0.043, 0.043, 1, 5, 1, true);
  for (let j = 0; j < points.length; j++) {
    const a = points[j],
      b = points[(j + 1) % points.length];
    const dx = b.x - a.x,
      dz = b.z - a.z;
    // Match an apex on the stained glass tower. Curved spans are only
    // decoration. A thin string must never stop a body or a blade.
    const yaw = Math.atan2(dx, dz);
    const length = Math.hypot(dx, dz);
    const height = (u) => a.y + (b.y - a.y) * u - 32 * u * (1 - u);
    const slices = 20;
    iron.basis(a.x, a.z, yaw);
    bulbs.basis(a.x, a.z, yaw);
    for (let k = 0; k < slices; k++) {
      const z0 = (length * k) / slices,
        z1 = (length * (k + 1)) / slices;
      const y0 = height(k / slices),
        y1 = height((k + 1) / slices);
      iron.piece(
        pipe,
        0,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
        1,
        Math.hypot(y1 - y0, z1 - z0),
        1,
        0x202333,
        Math.atan2(z1 - z0, y1 - y0),
      );
      if (k < 2 || k >= 19) continue;
      const drop = k % 5 === 0 ? 1.4 : 0.78;
      iron.piece(pipe, 0, y0 - drop / 2, z0, 1, drop, 1, 0x364857);
      iron.piece(lamp, 0, y0 - drop + 0.13, z0, 1.17, 0.26, 1.17, 0x6a4224);
      bulbs.piece(lamp, 0, y0 - drop - 0.62, z0, 1, 1, 1, k % 5 === 0 ? new T.Color(3, 0.33, 0.055) : warm);
      iron.piece(lamp, 0, y0 - drop - 1.21, z0, 1.12, 0.21, 1.12, 0xa96323);
    }
  }
  return [
    new T.Mesh(
      iron.geometry(),
      new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.38 }),
    ),
    new T.Mesh(bulbs.geometry(), new T.MeshBasicMaterial({ vertexColors: true })),
  ];
}

function frostedFirs(world, terrain) {
  const rng = mulberry32(26812);
  const slots = [];
  // Close trees are planted in pairs on the far side of each balcony.
  for (let k = 0; k < 8; ++k)
    for (const side of [-1, 1]) {
      const y = (k * tau) / 8;
      for (const d of [48, 70, 111, 118, 150]) {
        const w = (d === 48 ? 9.1 : d === 70 ? 5.4 : d === 150 ? 3.2 : 9.8) * side;
        const x = SPIRE.x + Math.cos(y) * w - Math.sin(y) * d;
        const z = SPIRE.z - Math.sin(y) * w - Math.cos(y) * d;
        const size = (d === 48 ? 0.42 : 0.65) + rng() * 0.59;
        slots.push([x, z, size, y]);
        world.col.add(new VCylinder(x, z, 0.24 * size, 0, size * 11.24, { surface: 'wood' }));
      }
    }
  const close = slots.length;
  for (let j = 0; j < 1080; j++) {
    const rad = 224 + Math.pow(rng(), 1.3) * 74;
    const turn = (j * 2.3999632297) % tau;
    const size = 0.53 + rng() * 1.14;
    slots.push([SPIRE.x + Math.sin(turn) * rad, SPIRE.z + Math.cos(turn) * rad, size, turn]);
  }
  seedSlopes(terrain, slots, rng, 2980);
  // Interleave both tree lines before taking a quality prefix. The first
  // 80 avenue trunks retain their physical identity at every setting.
  for (let i = slots.length - 1; i > close; --i) {
    const j = close + Math.floor(rng() * (i + 1 - close));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const geo = [];
  for (let i = 0; i < 3; i++)
    geo.push(
      new T.PlaneGeometry(9.65, 16, 1, 2)
        .rotateX(0.043)
        .translate(0, 7.65, 0)
        .rotateY((tau * i) / 3),
    );
  const needlesMat = new T.MeshLambertMaterial({ map: needles(), side: T.DoubleSide, alphaTest: 0.29 });
  needlesMat.customProgramCacheKey = () => 'shivering-fir';
  needlesMat.onBeforeCompile = (s) => {
    s.uniforms.time = world.uniformsTime;
    s.vertexShader =
      'uniform float time;varying vec2 fTree;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      fTree=uv;
      vec2 root=instanceMatrix[3].xz;
      transformed.x+=.004*position.y*position.y*(.25+.18*sin(time*.84+root.y)+.08*cos(2.42*time+root.x));`,
      );
    s.fragmentShader =
      'varying vec2 fTree;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float cap=smoothstep(.038,.11,diffuseColor.g+.042*fTree.y);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.48,.74,.77),vec3(.6,.74,.95),cap*.58);
      diffuseColor.rgb*=.36+.84*fTree.y;`,
      );
  };
  const trees = new T.InstancedMesh(mergeGeometries(geo), needlesMat, slots.length);
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.15, 0.31, 10, 7),
    new T.MeshStandardMaterial({ color: 0x453434 }),
    close,
  );
  const matrix = new T.Matrix4();
  const tint = new T.Color();
  for (const [i, [x, z, k, yaw, height = 0]] of slots.entries()) {
    matrix.makeRotationY(yaw + rng() * tau).scale(q.set(k, k * (0.93 + rng() * 0.21), k));
    matrix.setPosition(x, height, z);
    trees.setMatrixAt(i, matrix);
    const gray = 0.62 + 0.59 * rng();
    trees.setColorAt(i, tint.setRGB(0.86 * gray, 0.99 * gray, gray));
    if (i < close) {
      matrix.setPosition(x, 4.98 * k, z);
      trunks.setMatrixAt(i, matrix);
    }
  }
  trunks.computeBoundingSphere();
  trees.computeBoundingSphere();
  trees.receiveShadow = true;
  trees.name = 'Carillon · silver fir';
  return { trees, trunks, close };
}

export class Ward {
  constructor(world, parent) {
    const posts = [];
    parent.add(...garland(posts));
    this.lamps = new Lanterns(world, posts, parent);
    const field = cirque();
    parent.add(glacier(field));
    const { trunks, trees, close } = frostedFirs(world, field);
    this.planted = trees.count - close;
    Object.assign(this, { trees, close });
    parent.add(trunks, trees);
  }
  update(eye, game) {
    this.lamps.update(eye, game.quality);
    const amount = game.prefs.foliage ? [0.38, 0.64, 1][game.quality] : 0;
    this.trees.count = this.close + Math.round(this.planted * amount);
  }
}
