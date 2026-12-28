// The aqueduct is modelled around its actual openings. Every arch has a
// segmented underside, a walkable deck and matching hookable collision.
import * as THREE from 'three';
import { Grove } from './foliage.js';
import { Undergrowth } from './forest/undergrowth.js';
import { spillways, meadow } from './sail/river.js';
import { mulberry32 } from './util.js';
import { Masonry } from './district.js';
import { boxPlanes, Convex, VCylinder } from './collision.js';
import { WATERWORKS, SIGNAL_ROOFS } from './field.js';
import { distanceToHouse } from './destruction.js';

const sandstone = 0xc7aa80,
  dark = 0x746249,
  chalk = 0xe3c99f,
  teal = 0x336063,
  rust = 0x914530;
const stoneColors = [0xa08666, 0xc5a985, 0x967a57, 0x98866d, 0x896848, 0xb89975];
const rngPick = (arr, r) => arr[Math.floor(arr.length * r())];

export function buildAqueduct(world) {
  const rnd = mulberry32(62314);
  const masonry = new Masonry(),
    props = new Masonry();
  const trig = Math.PI;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  // World-space triplanar detail does not stretch across tapered stonework.
  material.customProgramCacheKey = () => 'aqueduct_lime_v2';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.lime = { value: world.textures.stone.map };
    sh.uniforms.relief = { value: world.textures.stone.normalMap };
    sh.uniforms.wet = world.wet;
    sh.vertexShader =
      'varying vec3 locale,face;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      locale=position;
      face=normal;
    `,
      );
    sh.fragmentShader =
      'varying vec3 locale,face; uniform float wet; uniform sampler2D lime,relief;\n' +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 wt=pow(abs(face),vec3(3.));
      wt/=max(.0001,wt.x+wt.y+wt.z);
      vec3 dirt=texture2D(lime,locale.zy/6.5).rgb*wt.x + texture2D(lime,locale.xz/6.5).rgb*wt.y+texture2D(lime,locale.xy/6.5).rgb*wt.z;
      float edge=smoothstep(0.,6.,locale.y+sin(locale.x*2.6+locale.z)*.34);
      diffuseColor.rgb *= (.29 + 1.32*dirt) * mix(vec3(.28,.37,.23),vec3(1.),edge)*(1.-.21*wet);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec2 yz=2.*texture2D(relief,locale.zy/6.5).xy-1.;
      vec2 xz=2.*texture2D(relief,locale.xz/6.5).xy-1.;
      vec2 xy=2.*texture2D(relief,locale.xy/6.5).xy-1.;
      vec3 detail=wt.x*vec3(0.,yz.yx)+wt.y*vec3(xz.x,0.,xz.y)+wt.z*vec3(xy,0.);
      normal=normalize(normal+mat3(viewMatrix)*detail*.71);
    `,
        );
  };
  const solids = [];
  function solid(x, y, z, w, h, d, angle = 0) {
    const block = new Convex(
      new THREE.Vector3(x, y, z),
      angle,
      boxPlanes(w / 2, h / 2, d / 2),
      Math.hypot(w, h, d) / 2,
      { surface: 'stone' },
    );
    solids.push(world.col.add(block));
    return block;
  }
  function structure(x, z, w, h, d, stone) {
    masonry.box(x, h / 2, z, w, h, d, stone);
    solid(x, h / 2, z, w, h, d);
    world.obstacles.push({ x, z, r: Math.max(w, d) * 0.59, h });
  }

  function arcade(cx, cz, yaw, n, base) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      spacing = 36;
    const xform = (u, v = 0) => [cx + c * u + s * v, cz - s * u + c * v];
    masonry.basis(cx, cz, yaw);
    props.basis(cx, cz, yaw);
    const top = base + 20;
    const depth = 7;
    for (let k = 0; k <= n; k++) {
      const u = (k - n / 2) * spacing;
      const [x, z] = xform(u);
      world.obstacles.push({ x, z, r: 5.8, h: top });
      masonry.box(u, top / 2, 0, 7.9, top, depth, sandstone);
      solid(x, top / 2, z, 7.9, top, depth, yaw);
      for (const [y, w, h, d, col] of [
        [1.3, 10, 2.6, 9, dark],
        [3.1, 9.6, 1, 8.6, chalk],
        [base - 1, 8.5, 1, 7.8, dark],
        [base - 0.23, 9, 0.55, 8.3, chalk],
        [base + 1, 8.3, 0.87, 7.9, dark],
      ]) {
        masonry.box(u, y, 0, w, h, d, col);
      }
      solid(x, 1.8, z, 9.7, 3.6, 8.85, yaw);
      for (const side of [-1, 1]) {
        for (const dx of [-2.65, 2.65]) {
          masonry.box(u + dx, base / 2 + 1, side * 3.56, 1.24, base - 4, 0.83, chalk);
          props.box(u + dx, base + 8, side * 3.79, 0.76, 14, 0.85, 0x745e43);
        }
        masonry.box(u, base + 9, side * 3.8, 3.24, 13, 0.46, 0x433a35);
        props.box(u, base + 9, side * 4.06, 2.64, 12.55, 0.2, k % 3 === 0 ? rust : teal);
        props.box(u, base + 10, side * 4.24, 1.18, 1.18, 0.14, 0xf7bf6f, 0, trig / 4);
        props.box(u, base + 9, side * 4.27, 0.22, 7.1, 0.14, 0xffdb90);
        for (const f of [-1, 1])
          props.box(u + f * 0.66, base + 10.8, side * 4.25, 0.2, 2, 0.12, 0xf7ce87, 0, -f * 0.88);
      }
      if (k === n) continue;
      const mid = u + spacing / 2;
      const [x0, z0] = xform(mid);
      const segments = 20;
      // An upper infill seals the gap between the curved arch and the flat
      // parapet. Use eight sloped half-spaces to match its lower silhouette.
      for (let j = 0; j < segments; j++) {
        const a = (trig * (j + 0.5)) / segments,
          r = 15.65;
        const dx = r * Math.cos(a),
          dy = r * Math.sin(a);
        masonry.box(mid + dx, base + dy, 0, 3.45, 2.8, 7.36, rngPick(stoneColors, rnd), 0, a);
        props.box(mid + dx, base + dy, 0, 2.65, 2.35, 7.88, j % 2 === 0 ? chalk : sandstone, 0, a);
        const px = 14 * ((j * 2) / segments - 1) + 14 / segments;
        const h = base + Math.sqrt(Math.max(0, 196 - px * px)) + 0.56;
        masonry.box(mid + px, (top + h) / 2, 0, 28 / segments + 0.01, top - h, 6.86, sandstone);
      }
      for (let j = 0; j < 10; j++) {
        const a = (trig * j) / 10,
          b = (trig * (j + 1)) / 10;
        const left = Math.cos(b) * 14,
          right = Math.cos(a) * 14;
        const lower = base + 14 * (Math.sin(a) + Math.sin(b)) * 0.5;
        const dx = (left + right) / 2;
        const [x, z] = xform(mid + dx);
        const height = top - base;
        const planes = boxPlanes((right - left) / 2, height * 0.5, 3.62);
        const slope = (14 * (Math.sin(a) - Math.sin(b))) / (right - left);
        const norm = 1 / Math.hypot(slope, 1);
        planes[3] = [slope * norm, -norm, 0, (base + height * 0.5 - lower) * norm];
        const block = new Convex(new THREE.Vector3(x, base + height * 0.5, z), yaw, planes, 22, {
          surface: 'stone',
        });
        solids.push(world.col.add(block));
      }
      for (const [y, h, d, color] of [
        [top - 2, 1, 8.3, dark],
        [top - 1, 0.84, 9.17, chalk],
        [top - 0.37, 0.74, 9.64, dark],
      ]) {
        masonry.box(mid, y, 0, spacing, h, d, color);
      }
      solid(x0, top - 1, z0, spacing, 2, 9.6, yaw);
      for (const side of [-1, 1]) {
        masonry.box(mid, top + 0.6, side * 4, spacing, 1.25, 1.25, sandstone);
        masonry.box(mid, top + 1.31, side * 4, spacing, 0.19, 1.42, chalk);
        const [xx, zz] = xform(mid, side * 4);
        solid(xx, top + 0.66, zz, spacing, 1.36, 1.31, yaw);
        for (let j = 0; j < 8; j++) props.box(u + j * 4.5, top - 2.74, side * 3.64, 1.04, 1.3, 1.15, dark);
      }
    }
    masonry.basis(0, 0, 0);
    props.basis(0, 0, 0);
  }
  arcade(0, 578, 0, 9, 22);
  arcade(-133, 668, Math.PI / 2, 4, 14);
  arcade(65, 733, 0, 3, 7);

  const towers = [[-42, 451, 31], [65, 477, 52], ...SIGNAL_ROOFS, [-27, 660, 50], [6, 755, 38], [171, 636, 33]];
  for (const [x, z, h] of towers) {
    structure(x, z, 13, h, 13, sandstone);
    for (const side of [-1, 1])
      for (const dir of [-1, 1]) {
        const dx = x + 6 * side,
          dz = z + 6 * dir;
        masonry.box(dx, h * 0.5, dz, 2.7, h, 2.7, chalk);
        props.box(dx, h + 0.4, dz, 2.64, 0.82, 2.64, teal);
        for (let j = 0; j < 4; j++) props.box(dx, h * 0.19 * (j + 1), dz, 3.34, 0.55, 3.34, dark);
      }
    for (let k = 0; k < 4; k++) {
      const a = (k * trig) / 2;
      props.basis(x, z, a);
      for (let j = 0; j < 3; j++) {
        const y = h * (0.33 + 0.19 * j);
        props.box(0, y, 6.61, 3.5, 5, 0.36, 0x292322);
        props.box(0, y + 2.36, 6.65, 2.44, 2.44, 0.43, 0x292322, 0, trig / 4);
        props.box(0, y, 6.93, 0.19, 5.4, 0.21, 0xcfa25e);
        props.box(0, y - 2.5, 6.75, 4.12, 0.48, 0.92, chalk);
      }
    }
    props.basis(0, 0, 0);
    masonry.box(x, h - 1, z, 15.4, 1.9, 15.4, dark);
    masonry.box(x, 3, z, 15.4, 5.8, 15.4, dark);
    solid(x, h - 1, z, 15.4, 2, 15.4);
    solid(x, 3, z, 15.4, 6, 15.4);
  }
  world.aqueductSpawn = new THREE.Vector3(-42.7, 32.35, 455);
  world.addDepot(new THREE.Vector3(-45, 31.04, 449), 'AQUEDUCT OVERLOOK');

  // Short fragments are deliberately scattered outside the racing line.
  for (let i = 0; i < 47; i++) {
    const a = rnd() * 2 * trig,
      r = 167 + 50 * rnd(),
      x = r * Math.sin(a),
      z = WATERWORKS.z + r * Math.cos(a);
    if (Math.abs(x) < 29 || towers.some((t) => Math.hypot(x - t[0], z - t[1]) < 19)) continue;
    const h = 5 + rnd() * 18;
    const color = rngPick(stoneColors, rnd);
    if (world.houses.some((house) => house.z > 400 && distanceToHouse({ x, y: 1, z }, house) < 6)) continue;
    structure(x, z, 5, h, 6, color);
    masonry.box(x, h - 0.42, z, 6.61, 1.13, 7.45, dark);
  }
  // The public baths, settling pond and channel all have dressed coping.
  for (const [x, z, w, l, yaw] of [
    [0, 578, 84, 20, 0],
    [64, 701, 82, 21, 0.34],
    [-112, 668, 102, 18, Math.PI / 2],
  ]) {
    props.basis(x, z, yaw);
    for (const side of [-1, 1]) {
      props.box(side * w * 0.5, 0.07, 0, 1.3, 0.21, l + 1.38, dark);
      props.box(0, 0.07, side * l * 0.5, w, 0.21, 1.3, dark);
      for (let i = -6; i <= 6; i++) {
        const width = w / 13;
        props.box(i * width, 0.16, side * l * 0.5, width - 0.06, 0.19, 1.12, i % 3 ? chalk : sandstone);
      }
    }
  }
  props.basis(0, 0, 0);
  const falls = spillways(world, props);
  const walls = new THREE.Mesh(masonry.geometry(), material);
  walls.castShadow = walls.receiveShadow = true;
  const ornaments = new THREE.Mesh(
    props.geometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
  );
  ornaments.receiveShadow = true;
  world.scene.add(walls, ornaments);
  const water = cistern(world);
  water.add(falls);
  const grove = new Grove(world);
  const trees = plant(world, rnd, grove);
  let meadowBeds;
  let near = false;
  const eye = new THREE.Vector3(0, 22, WATERWORKS.z);
  return {
    walls,
    ornaments,
    solids,
    trees,
    water,
    update(camera, settings) {
      const d = eye.distanceTo(camera);
      ornaments.visible = d < 350 * (settings.range || 1);
      water.visible = d < 450 * (settings.range || 1);
      falls.visible = d < 370;
      if (d < 426 && settings.foliage) {
        if (!meadowBeds) {
          grove.build();
          meadowBeds = new Undergrowth(world, [], meadow());
        }
        grove.update(camera, world.gameRef);
        for (const { mesh } of grove.batches) {
          const sphere = mesh.boundingSphere;
          mesh.visible = camera.distanceTo(sphere.center) - sphere.radius < 248 * world.viewRange;
        }
        meadowBeds.update(camera, world.gameRef);
        near = true;
      } else if (near) {
        for (const { mesh } of grove.batches) mesh.visible = false;
        for (const { mesh } of meadowBeds.cells) mesh.visible = false;
        near = false;
      }
      for (const batch of trees)
        batch.visible = camera.distanceToSquared(batch.position) < Math.pow(385 * (settings.range || 1), 2);
    },
  };
}

// Poplars are clustered in instanced rows. Each silhouette has a varied
// crown, shadowed base, and a small physical trunk for cables.
function plant(world, random, grove) {
  const groups = new Map();
  const green = new THREE.Color(),
    dummy = new THREE.Object3D();
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.96, vertexColors: true });
  const canopy = new THREE.IcosahedronGeometry(1, 1);
  const parts = [];
  for (let i = 0; i < 240; i++) {
    const a = random() * Math.PI * 2,
      r = 164 + random() * 105;
    const x = r * Math.cos(a),
      z = 604 + r * Math.sin(a);
    if (z < 430 || Math.abs(x) < 28 || world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 5))
      continue;
    const key = Math.round(x / 127) * 100 + Math.round(z / 127);
    if (!groups.has(key)) groups.set(key, []);
    const h = 9 + random() * 19;
    groups.get(key).push({ x, z, h });
    world.col.add(new VCylinder(x, z, 0.49, 0, h * 0.88));
    world.obstacles.push({ x, z, h, r: 1.2 });
  }
  const geo = new Masonry();
  geo.piece(new THREE.CylinderGeometry(0.026, 0.04, 0.8, 6), 0, 0.4, 0, 1, 1, 1, 0x63402b);
  geo.piece(canopy, 0, 0.49, 0, 0.164, 0.27, 0.14, 0x496534);
  geo.piece(canopy, 0.03, 0.69, 0, 0.119, 0.26, 0.128, 0x799148);
  geo.piece(canopy, -0.017, 0.863, 0, 0.084, 0.17, 0.082, 0x96a758);
  const geometry = geo.geometry();
  for (const list of groups.values()) {
    const mesh = new THREE.InstancedMesh(geometry, wood, list.length);
    const ref = list[0];
    mesh.position.set(ref.x, 0, ref.z);
    for (let i = 0; i < list.length; i++) {
      const { x, z, h } = list[i];
      dummy.position.set(x - ref.x, 0, z - ref.z);
      dummy.rotation.y = random() * 6.283;
      dummy.scale.set(h * 0.81, h, h * 0.81);
      const orchard = new THREE.Color(i % 7 === 3 ? 0xe29a3f : i % 3 === 2 ? 0x909849 : 0x6f8634);
      for (const height of [0.47, 0.661, 0.839]) {
        grove.crown({
          center: new THREE.Vector3(x, h * height, z),
          size: h * (0.288 - height * 0.128),
          spin: dummy.rotation.y + height,
          high: true,
          orchard,
        });
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, green.setHSL(0.09 + random() * 0.12, 0.18 + random() * 0.23, 0.54 + random() * 0.25));
    }
    mesh.receiveShadow = mesh.castShadow = true;
    world.scene.add(mesh);
    parts.push(mesh);
  }
  return parts;
}

function cistern(world) {
  const group = new THREE.Group();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      clock: world.uniformsTime,
      sun: { value: world.sunDir },
      sky: { value: world.hemi.color },
      direct: { value: world.sun.color },
    },
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 location;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        location=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader: `
      uniform float clock;
      uniform vec3 sun,sky,direct;
      varying vec3 location;
      void main() {
        vec2 p=location.xz;
        float a=sin(dot(p,vec2(.61,2.1))+clock*2.24);
        float b=sin(dot(p,vec2(1.4,-.81))-clock*2.76+a*.84);
        float c=sin(dot(p,vec2(-2.4,.29))+clock*1.84+b*.72);
        vec3 n=normalize(vec3((b+c)*.07,1.,(a+c)*.06));
        vec3 v=normalize(cameraPosition-location);
        vec3 rd=reflect(-v,n);
        float gloss=pow(max(0.,dot(rd,sun)),84.);
        float edge=pow(1.-abs(dot(n,v)),3.);
        vec3 bed=vec3(.02,.18,.146)*(.92+b*.13);
        vec3 col=mix(bed,sky*.67,.19+.7*edge);
        col += direct*gloss*3.2;
        col += .31*vec3(.45,.7,.6)*smoothstep(1.56,2.,a*b+c);
        gl_FragColor=vec4(col,.18); // Water mask for the opaque HDR pass.
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  for (const [x, z, w, l, h, yaw] of [
    [0, 578, 324, 6.68, 42.16, 0],
    [-133, 668, 144, 6.68, 34.16, Math.PI / 2],
    [65, 733, 108, 6.68, 27.16, 0],
    [0, 578, 84, 20, 0.06, 0],
    [64, 701, 82, 21, 0.06, 0.34],
    [-112, 668, 102, 18, 0.06, Math.PI / 2],
  ]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), material);
    plane.position.set(x, h, z);
    plane.rotation.y = yaw;
    group.add(plane);
  }
  world.scene.add(group);
  return group;
}
