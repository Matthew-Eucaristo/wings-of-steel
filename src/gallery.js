import { capeTexture } from './textures.js';
import * as THREE from 'three';
import { mergeStaticMeshes, mulberry32 } from './util.js';
import { PLATE_RADIUS } from './rangeModel.js';

// Vary branch size and tint in vertex data so the grove stays one draw.
// Three tiers with irregular skirts break up the silhouette in stereo.
function cedar(rng) {
  const g = new THREE.ConeGeometry(1, 1, 10, 2, true);
  const v = g.attributes.position;
  const rgb = [];
  const a = rng() * Math.PI * 2;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i),
      z = v.getZ(i);
    const phase = Math.atan2(z, x);
    const jag = Math.sin(phase * 4 + a) * 0.23 + Math.sin(phase * 3 + 1.1 - y) * 0.16;
    const radius = 1 + jag + (y === 0 ? 0.24 : 0);
    v.setXYZ(i, x * radius, y + (y < 0.4 ? jag * 0.23 : 0), z * radius);
    const k = Math.max(0.07, 0.64 + y * 0.69 + jag * 0.25);
    rgb.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}

function walnut(rng) {
  const wood = document.createElement('canvas');
  wood.width = 1024;
  wood.height = 128;
  const ctx = wood.getContext('2d');
  const fill = ctx.createLinearGradient(0, 0, 0, 128);
  fill.addColorStop(0, '#b8733f');
  fill.addColorStop(0.43, '#93532c');
  fill.addColorStop(1, '#5f301e');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 280; i++) {
    const y = rng() * 128,
      k = rng() * 6;
    ctx.strokeStyle = i % 3 ? '#33160931' : '#ffa56a2d';
    ctx.lineWidth = 0.25 + rng() * 0.86;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 8)
      ctx.lineTo(x, y + Math.sin(x * 0.012 + k) * 2 + Math.cos(x * 0.029 - 0.2 * k) * 1.6);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(wood);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Shadows for permanent scenery are baked into the stable ground plane.
// No shadow map renders or dependent depth reads in the headset.
function shadeYard(material) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 yardPosition;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      yardPosition=(modelMatrix*vec4(transformed,1.)).xyz;
    `,
      );
    sh.fragmentShader =
      'varying vec3 yardPosition;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 p=yardPosition.xz;
      float d=abs(p.x);
      float edge=1.-smoothstep(.1,1.6,abs(d-6.1));
      float wall=1.-smoothstep(.1,3.,abs(p.y+16.5));
      float fold=abs(fract((p.y+.5*p.x+.5)/5.)-.5);
      float shade=(1.-smoothstep(.13,.19,fold))*smoothstep(.1,1.8,7.3-p.x);
      shade*=smoothstep(-3.,-.9,p.x)*(1.-smoothstep(9.4,10.,p.x));
      float frame=1.-smoothstep(.08,.27,abs(abs(p.x)-4.45)+abs(p.y+11.65));
      float light=exp(-.46*dot(vec2(d-6.5,mod(p.y+2.5,5.)-2.5),vec2(d-6.5,mod(p.y+2.5,5.)-2.5)));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.33,.42,.59),clamp(.7*shade+.64*wall+.75*edge+frame,0.,1.));
      diffuseColor.rgb+=vec3(.34,.124,.026)*light;
    `,
      );
  };
}

// A self-contained courtyard for stationary target practice. No shadow maps,
// main-scene passes, screen-space UI or per-eye CPU simulation in the headset.
export function gallery(world) {
  const scene = new THREE.Scene(),
    stage = new THREE.Group();
  const rng = mulberry32(808);
  scene.fog = new THREE.FogExp2(0xd8c4b1, 0.017);
  scene.background = scene.fog.color;
  scene.environment = world.scene.environment;
  scene.environmentIntensity = 0.44;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(280, 44, 16),
    new THREE.MeshBasicMaterial({
      map: world.sky.material.uniforms.cloudMap.value,
      side: THREE.BackSide,
      fog: false,
      toneMapped: false,
    }),
  );
  sky.scale.x = -1;
  sky.rotation.y = 1.7;
  const sun = new THREE.DirectionalLight(0xffd994, 2.6);
  sun.position.set(-18, 15, 6);
  scene.add(stage, sky, new THREE.HemisphereLight(0xd3e2ff, 0xffc780, 1.45), sun);

  const mat = (color, metalness = 0, roughness = 0.86) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const rock = world.wallMaterial(),
    stone = mat(0xb3a28e),
    pine = mat(0x1b4138),
    leaf = mat(0x476040),
    brass = mat(0xe1a957, 0.55, 0.28),
    oak = mat(0xefcc9a, 0, 0.68),
    iron = mat(0x292631, 0.39, 0.58),
    red = mat(0x8e2027);
  oak.map = walnut(mulberry32(3092));
  pine.vertexColors = leaf.vertexColors = true;
  const pennant = mat(0xffffff);
  pennant.map = capeTexture('crimson', 'wings_gold');
  const lit = new THREE.MeshBasicMaterial({ color: 0xffdd8b });
  const box = new THREE.BoxGeometry(),
    spire = new THREE.ConeGeometry(1, 1, 4);
  function add(m, x, y, z, w, h, d, mesh = box, parent = stage) {
    const o = new THREE.Mesh(mesh, m);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    parent.add(o);
    return o;
  }
  const tile = world.textures.cobble.map.clone();
  tile.repeat.set(10, 12);
  const yard = mat(0xc6b39e);
  yard.map = tile;
  shadeYard(yard);
  add(yard, 0, -0.18, -2, 56, 0.35, 56);
  function turret(x, z, h) {
    add(rock, x, h / 2, z, 4, h, 4);
    add(stone, x, h, z, 4.6, 0.58, 4.6);
    add(iron, x, h + 2.85, z, 3.4, 5.6, 3.4, spire).rotation.y = 0.7854;
    add(brass, x, h + 5.8, z, 0.12, 2, 0.12);
    add(red, x - 0.78, h + 6.4, z, 1.6, 0.68, 0.06);
    for (const i of [-1, 0, 1]) add(iron, x + i, h - 1.6, z + 2, 0.38, 1.4, 0.14);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    turret(Math.sin(a) * 48, Math.cos(a) * 48, 9 + 13 * rng());
    add(rock, Math.sin(a) * 46, 3.6, Math.cos(a) * 46, 19, 7.2, 5).rotation.y = a;
  }
  const peaks = Array.from({ length: 8 }, () => cedar(rng));
  for (let i = 0; i < 86; i++) {
    const a = rng() * Math.PI * 2;
    const r = 22 + 21 * rng(),
      h = 5 + rng() * 10;
    const m = rng() > 0.5 ? pine : leaf;
    for (let j = 0; j < 3; j++) {
      add(
        m,
        Math.sin(a) * r,
        h * (0.33 + j * 0.19),
        Math.cos(a) * r,
        h * (0.23 - j * 0.045),
        h * 0.58,
        h * (0.23 - j * 0.045),
        peaks[(i + j) % 8],
      ).rotation.y = rng() * 6;
    }
  }
  // The backstop and its two flanking pavilions provide a stable horizon.
  for (let i = -6; i <= 6; i++) {
    add(rock, 2.5 * i, 1.24, -17, 2.5, 2.5, 1.2);
    add(stone, 2.5 * i, 2.48, -17, 2.54, 0.18, 1.42);
    add(stone, 2.5 * i, 2.85, -17, 1.1, 0.61, 1.1);
  }
  for (const s of [-1, 1]) {
    turret(s * 14, -21, 10);
    add(rock, s * 13, 1.2, 0, 1.35, 2.4, 38);
    for (let i = -1; i <= 3; i++) {
      const x = s * 9.5,
        z = -11 + i * 5;
      add(rock, x, 2.96, z, 1.4, 6, 1.4);
      for (const y of [0.5, 5.69]) add(stone, x, y, z, 1.77, 0.64, 1.77);
      add(iron, x, 6.5, z, 2.7, 1.45, 2.7, spire).rotation.y = 0.7854;
      add(brass, x, 7.3, z, 0.09, 1.1, 0.09);
    }
    for (let i = -6; i <= 7; i++) {
      add(oak, s * 6.6, 0.28, i * 1.8, 1, 0.55, 1.75);
      add(brass, s * 6.07, 0.28, i * 1.8, 0.08, 0.22, 1.75);
    }
    const x = s * 6.5;
    add(oak, x, 3, -11, 0.34, 6, 0.35);
    add(brass, x, 5.96, -11, 1.77, 0.12, 0.14);
    add(pennant, x, 4.12, -10.87, 1.49, 3.54, 0.084);
    for (const dir of [-1, 1]) add(brass, x + dir * 0.811, 5.97, -11, 0.14, 0.23, 0.21);
    for (const z of [-10, -5, -0.5, 4]) {
      add(iron, x, 1.36, z, 0.78, 1.6, 0.78);
      add(lit, x, 2.37, z, 0.48, 0.6, 0.48);
      for (const side of [-0.24, 0.24])
        for (const edge of [-0.24, 0.24]) add(iron, x + side, 2.37, z + edge, 0.048, 0.6, 0.048);
      add(iron, x, 2.93, z, 0.56, 0.36, 0.56, spire).rotation.y = Math.PI / 4;
      add(brass, x, 1.88, z, 0.82, 0.046, 0.82);
      for (const y of [2.04, 2.72]) add(brass, x, y, z, 0.76, 0.12, 0.76);
    }
    // Low shooting platform, never attached to the viewer.
    add(oak, s * 3, 0.65, 0, 0.22, 1.35, 5);
    add(brass, s * 3, 1.3, 0, 0.26, 0.09, 5);
    add(oak, s * 4.45, 2.97, -11.65, 0.29, 5.94, 0.2);
    add(brass, s * 4.45, 5.58, -11.65, 0.36, 2.1, 0.3);
  }
  for (let i = -9; i <= 9; i++) {
    add(i % 2 ? oak : iron, i * 0.305, 0.067, 0.15, 0.299, 0.15, 4.96);
  }
  // Keep the rail below the sight line to the lowest plate.
  for (let i = 0; i < 4; i++) add(oak, 0, 0.105 + 0.202 * i, -2.68, 6, 0.197, 0.23);
  add(brass, 0, 0.782, -2.68, 6.1, 0.049, 0.287);
  add(iron, 0, 0.862, -2.68, 6.06, 0.106, 0.36);
  for (let i = -4; i <= 4; i++) {
    add(iron, i * 0.7, 0.36, -2.538, 0.104, 0.71, 0.081);
    for (const y of [0.14, 0.424, 0.661])
      add(brass, i * 0.7, y, -2.486, 0.047, 0.047, 0.042).rotation.z = Math.PI / 4;
  }
  for (let j = -6; j <= 6; j++) {
    const x = 0.75 * j;
    add(stone, x, 0.027, -13.08, 0.688, 0.026, 0.065);
    add(brass, x, 0.031, -8.32, 0.688, 0.026, 0.075);
    if (j !== 0) add(brass, x, 0.041, -6.08, 0.051, 0.025, j % 2 === 0 ? 0.44 : 0.18);
  }
  for (const s of [-1, 1]) {
    const x = s * 4.45;
    add(iron, x, 0.28, -11.65, 0.56, 0.72, 0.45);
    add(brass, x, 0.62, -11.65, 0.67, 0.14, 0.51);
    add(oak, x - s * 0.53, 4.11, -11.7, 0.2, 1.63, 0.18).rotation.z = -s * 0.72;
    add(brass, s * 4.17, 5.57, -11.45, 0.11, 0.11, 0.078).rotation.z = 0.7854;
  }
  add(iron, 0, 5.55, -11.7, 8.67, 1.78, 0.31);
  for (const y of [4.72, 6.38]) add(brass, 0, y, -11.51, 8.62, 0.05, 0.075);
  mergeStaticMeshes(stage, null, false);

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(8.48, 1.59),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  sign.position.set(0, 5.55, -11.5);
  scene.add(sign);

  const plate = new THREE.Group();
  scene.add(plate);
  const face = (radius, color, depth, metallic = false) => {
    const o = new THREE.Mesh(
      new THREE.CircleGeometry(PLATE_RADIUS * radius, 64),
      metallic ? brass : new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    o.position.z = depth;
    plate.add(o);
  };
  const body = new THREE.Mesh(new THREE.CylinderGeometry(PLATE_RADIUS, PLATE_RADIUS, 0.16, 48), oak);
  body.position.z = -0.104;
  body.rotation.x = Math.PI / 2;
  plate.add(body);
  face(1, 0, -0.02, true);
  face(0.94, 0x231b21, -0.018);
  face(0.85, 0xffe8ac, -0.016);
  face(0.78, 0xc43e2d, -0.014);
  face(0.58, 0x4e1920, -0.012);
  face(0.54, 0xffedc8, -0.01);
  face(0.32, 0xde311f, -0.008);
  face(0.12, 0xffdf91, 0);
  const arc = new THREE.Mesh(new THREE.RingGeometry(0.625, 0.664, 64), lit);
  arc.rotation.z = Math.PI * 0.5;
  plate.add(arc);
  const ping = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.618, 48),
    new THREE.MeshBasicMaterial({
      transparent: true,
      color: 0xffe187,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  scene.add(ping);
  // A small ground shadow tracks the floating plate at no texture cost.
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(1.74, 0.88),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v; void main(){gl_FragColor=vec4(.05,.04,.06,.52*(1.-smoothstep(.03,.48,length(v-.5))));}',
    }),
  );
  shade.rotation.x = -Math.PI * 0.5;
  scene.add(shade);
  return { scene, plate, arc, ping, shade, canvas, texture, ctx };
}
