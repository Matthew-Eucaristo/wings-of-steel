import * as THREE from 'three';
import { mulberry32 } from './util.js';

const tau = 2 * Math.PI;

// Build a cutout from small, connected leaf sprays. The holes between them
// let skylight through the outer crown and break up its silhouette.
function sprigMap() {
  const rnd = mulberry32(1706);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  function sprout(x, y, heading, len, depth) {
    const endX = x + len * Math.sin(heading);
    const endY = y - len * Math.cos(heading);
    ctx.strokeStyle = '#846b4f';
    ctx.lineWidth = 0.86 + depth * 0.95;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    if (depth > 0) {
      for (let j = 0; j < 5; j++) {
        const t = 0.24 + j * 0.186;
        const a = heading + (j === 4 ? 0 : (j % 2 === 0 ? -1 : 1) * (0.54 + rnd() * 0.67));
        sprout(x + (endX - x) * t, y + (endY - y) * t, a, len * (0.43 + rnd() * 0.3), depth - 1);
      }
      return;
    }
    const e = 0.25 + 0.5 * rnd();
    for (let j = 0; j < 15; j++) {
      const t = 0.08 + 0.92 * rnd(),
        a = heading + (j % 2 ? 1 : -1) * (0.28 + rnd() * 0.91);
      const r = 5 + rnd() * 9,
        value = Math.floor(112 + e * 97 + t * 47);
      ctx.fillStyle = 'rgb(' + value + ',' + Math.min(255, value + 14) + ',' + Math.floor(0.68 * value) + ')';
      ctx.beginPath();
      ctx.ellipse(
        x + (endX - x) * t + Math.sin(a) * r * 0.58,
        y + (endY - y) * t - Math.cos(a) * r * 0.58,
        r * 0.42,
        r,
        a,
        0,
        tau,
      );
      ctx.fill();
    }
  }
  for (let i = 0; i < 8; i++) sprout(128, 158, (i - 3.5) * 0.57, 39 + rnd() * 30, 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

// The structural canopy and the collision tree never disappear. Group the
// extra sprays by spatial cell, with denser near LODs drawn as larger prefixes.
export class Grove {
  constructor(world) {
    this.world = world;
    this.rng = mulberry32(19192);
    this.cells = new Map();
    this.batches = [];
  }
  crown(geometry) {
    const random = this.rng;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const { position, normal, color, uv } = geometry.attributes;
    const tint = new THREE.Color().fromBufferAttribute(color, 0).multiplyScalar(1.9);
    const phase = random() * tau;
    // Distort duplicate seam vertices with the same function to keep the shell closed.
    const vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).sub(center).divide(radius);
      const { x, y, z } = vertex;
      const k =
        0.84 + 0.14 * Math.sin(x * 6 + phase) * Math.cos(z * 6 + phase) + 0.105 * Math.sin(y * 9 + x * 4);
      vertex.y -= 0.12 * Math.cos(phase + x * 4);
      vertex.multiplyScalar(k).multiply(radius);
      position.setXYZ(i, center.x + vertex.x, center.y + vertex.y, center.z + vertex.z);
      vertex.normalize();
      normal.setXYZ(i, vertex.x, vertex.y, vertex.z);
      const v = (0.76 + 0.3 * y) * k;
      color.setXYZ(i, tint.r * v, tint.g * v, tint.b * v);
      uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2);
    }
    geometry.boundingBox = null;
    geometry.boundingSphere = null;
    const key = Math.floor(center.x / 86) + ':' + Math.floor(center.z / 86);
    if (!this.cells.has(key)) this.cells.set(key, []);
    const cell = this.cells.get(key);
    const dir = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      size = new THREE.Vector3();
    // First ring wraps every crown. Subsequent rings fill in at close range.
    for (let j = 0; j < 18; j++) {
      const ring = Math.floor(j / 6);
      const a = phase + (j * tau) / 6 + ring * 0.58 + random() * 0.35;
      const elevation = [-0.15, 0.58, -0.65][ring] + (random() - 0.5) * 0.5;
      dir.set(Math.cos(a), elevation, Math.sin(a)).normalize();
      vertex
        .copy(dir)
        .multiply(radius)
        .multiplyScalar(0.73 + random() * 0.21)
        .add(center);
      const pitch = random() * 0.78 - 0.51;
      q.setFromEuler(new THREE.Euler(pitch, -a, (random() - 0.5) * 1.46, 'YXZ'));
      const width = radius.x * (1.2 + random() * 0.55);
      size.set(width, width * (0.68 + random() * 0.35), 1);
      cell.push({
        layer: ring,
        matrix: new THREE.Matrix4().compose(vertex, q, size),
        color: tint.clone().multiplyScalar(1.35 + elevation * 0.57 + random() * 0.64),
      });
    }
    return geometry;
  }
  build() {
    const mat = new THREE.MeshLambertMaterial({
      map: sprigMap(),
      side: THREE.DoubleSide,
      alphaTest: 0.32,
      forceSinglePass: true,
      shadowSide: THREE.DoubleSide,
    });
    mat.customProgramCacheKey = () => 'crown-breeze';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.wind = this.world.uniformsTime;
      shader.uniforms.storm = this.world.wet;
      shader.vertexShader =
        'uniform float wind, storm;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 anchor = instanceMatrix[3].xyz;
          float w = wind*(1.7+storm*.9) + dot(anchor.xz,vec2(.079,.051));
          transformed.x += (.018+storm*.021)*uv.y*(sin(w)+.36*cos(w*2.7+position.y*3.));
          transformed.y += .016*cos(w*1.4+uv.x)*uv.y;`,
        );
      shader.fragmentShader = nearFade(shader.fragmentShader).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += .20 * diffuseColor.rgb;`,
      );
    };
    const quad = new THREE.PlaneGeometry(1, 1);
    for (const cell of this.cells.values()) {
      cell.sort((a, b) => a.layer - b.layer);
      const mesh = new THREE.InstancedMesh(quad, mat, cell.length);
      cell.forEach((entry, i) => {
        mesh.setMatrixAt(i, entry.matrix);
        mesh.setColorAt(i, entry.color);
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      this.world.scene.add(mesh);
      this.batches.push({ mesh, max: mesh.count });
    }
    this.cells.clear();
  }
  update(eye, game) {
    const quality = game.quality;
    const enabled = game.prefs.foliage;
    const range = (this.world.viewRange || 1) * [0.62, 0.83, 1][quality];
    for (const { mesh, max } of this.batches) {
      const sphere = mesh.boundingSphere;
      const d = sphere.center.distanceTo(eye) - sphere.radius;
      mesh.visible = enabled && d < 250 * range;
      if (!mesh.visible) continue;
      const layers = d < 45 * range ? 3 : d < 119 * range ? 2 : 1;
      mesh.count = (max * Math.min(layers, quality + 1)) / 3;
    }
  }
}

// Fade foliage in front of the lens with a stable ordered screen mask.
// Alpha-tested leaves can still write depth and sort alongside opaque geometry.
export function nearFade(source) {
  return source.replace(
    '#include <alphatest_fragment>',
    `
    #include <alphatest_fragment>
    if (vViewPosition.z < 5.75) {
      float noise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if (noise >= smoothstep(1.85,5.75,vViewPosition.z)) discard;
    }
  `,
  );
}
