import * as THREE from 'three';
import { VIADUCT } from './rail/service.ts';
import { AIRYARD, RAILWAY, sector } from './field.js';
import { moorings } from './yardPlan.js';

// The inner 250 m shadow covers moving actors and contact detail. This
// wider projection covers an entire sector and the horizon-facing wall.
// It contains only simplified architectural solids. Sky rotation, edits to
// buildings and a change of sector invalidate it. Camera motion is free.
const { clamp } = THREE.MathUtils;
const light = new THREE.Vector3(),
  target = new THREE.Vector3();
const m = new THREE.Matrix4(),
  extent = new THREE.Vector3();
const north = new THREE.Vector3(0, 1, 0);

export function placeCaster(f, matrix) {
  const h = f.house?.top ?? f.top;
  if (f.house?.dead || !(h > 2)) return false;
  matrix.makeRotationY(Math.atan2(f.sin, f.cos));
  // Slightly shorten chimney and gable heights so the coarse proxy
  // neither paints the roof itself nor expands above a collapsed floor.
  const top = h - (f.house?.h ? Math.max(0, h - f.house.h) * 0.36 : 0);
  matrix.scale(extent.set(2 * f.w - 0.09, top, 2 * f.d - 0.09));
  matrix.setPosition(f.worldX, top * 0.5, f.worldZ);
  return true;
}

const vertex = `
varying vec3 vOuterSun;
uniform mat4 uSunSpace;
`;
const fragment = `
varying vec3 vOuterSun;
uniform highp sampler2DShadow uLandDepth;
uniform float uSunStep;
uniform float uOutdoor;
uniform vec4 uPostShadow;
uniform vec3 uSkyRay;
float districtSun(float inner,vec3 nearSun) {
 if(uOutdoor<=.0) return inner;
 float edge=max(abs(.5-nearSun.x),abs(.5-nearSun.y));
 float fade=smoothstep(.422,.498,edge);
 vec3 uv=vOuterSun;
 float limit=max(abs(uv.x-.5),abs(uv.y-.5));
 fade*=1.-smoothstep(.449,.497,limit);
 if(fade<=.001 || uv.z<=.0 || uv.z>=1.)return inner;
 uv.z-=.00057;
 vec2 tap=vec2(1.33,.69)*uSunStep;
 float a=texture(uLandDepth,uv+vec3(tap,0.));
 a+=texture(uLandDepth,uv-vec3(tap,0.));
 a+=texture(uLandDepth,uv+vec3(tap.y,-tap.x,0.));
 a+=texture(uLandDepth,uv-vec3(tap.y,-tap.x,0.));
 float farSun=.108+.223*a;
 // Analytic ray on the moving envelope in unit-sphere space.
 // This avoids rerendering the district whenever the ship moves.
 if(uPostShadow.w>.0){
   vec3 p=cameraPosition-mat3(transpose(viewMatrix))*vViewPosition;
   vec3 origin=(p-uPostShadow.xyz)/vec3(14.8,14.8,43.8);
   float t=max(0.,dot(-origin,uSkyRay));
   float penumbra=smoothstep(.79,1.24,length(origin+t*uSkyRay));
   farSun=min(farSun,.15+.85*penumbra);
 }
 return mix(inner,farSun*uOutdoor+(1.-uOutdoor),fade);
}
`;

// Keep Three's native PCF lookup and shadow receiver test. Replace just
// the directional sample so distant coverage cross-fades without overlap.
const mask = /getShadow\( directionalShadowMap[^;]+?vDirectionalShadowCoord\[ i \] \)/;
export const combineSun = THREE.ShaderChunk.lights_fragment_begin.replace(
  mask,
  (sample) => 'districtSun(' + sample + ',vDirectionalShadowCoord[ i ].xyz/vDirectionalShadowCoord[ i ].w)',
);

export class Sunfield {
  constructor(world) {
    this.world = world;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-500, 500, 500, -500, 5, 2400);
    this.solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.box = new THREE.BoxGeometry();
    this.stones = new THREE.InstancedMesh(this.box, this.solid, 2048);
    this.stones.frustumCulled = false;
    this.scene.add(this.stones);
    this.fleet = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), this.solid, moorings.length);
    this.scene.add(this.fleet);
    for (const [i, [x, y, z, yaw, s]] of moorings.entries()) {
      m.makeRotationY(yaw).scale(extent.set(16 * s, 16 * s, 49 * s));
      m.setPosition(AIRYARD.x + x, y, AIRYARD.z + z);
      this.fleet.setMatrixAt(i, m);
    }
    const { radius: r, height: h, spanCount: n } = VIADUCT;
    // Cache static bridge shadows in the district pass. The near sun
    // draws the real arch mesh, complete with all the cut-throughs.
    this.viaduct = new THREE.InstancedMesh(this.box, this.solid, n * 2);
    this.scene.add(this.viaduct);
    const half = Math.PI / n;
    for (let i = 0; i < n; i++) {
      const a = i * 2 * half,
        d = r * Math.cos(half);
      m.makeRotationY(a).scale(extent.set(2 * r * Math.tan(half), 4, 9.4));
      m.setPosition(AIRYARD.x + d * Math.sin(a), h - 2.3, AIRYARD.z + d * Math.cos(a));
      this.viaduct.setMatrixAt(i * 2, m);
      m.makeRotationY(a).scale(extent.set(5.1, h - 3, 9));
      m.setPosition(AIRYARD.x + r * Math.sin(a - half), (h - 3) * 0.5, AIRYARD.z + r * Math.cos(a - half));
      this.viaduct.setMatrixAt(i * 2 + 1, m);
    }
    this.crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), this.solid, 128);
    this.crowns.frustumCulled = false;
    this.scene.add(this.crowns);
    this.direction = new THREE.Vector3();
    this.count = 0;
    this.uniforms = {
      uOutdoor: { value: 0 },
      uSkyRay: { value: new THREE.Vector3() },
      uPostShadow: { value: new THREE.Vector4(0, 0, 0, 0) },
      uLandDepth: { value: null },
      uSunStep: { value: 0 },
      uSunSpace: { value: new THREE.Matrix4() },
    };
  }
  release() {
    this.rt?.dispose();
    this.rt = null;
    this.zone = null;
    this.uniforms.uLandDepth.value = null;
    this.uniforms.uOutdoor.value = 0;
    this.stones.dispose();
    this.fleet.dispose();
    this.viaduct.dispose();
    this.crowns.dispose();
    this.crowns.geometry.dispose();
    this.box.dispose();
    this.fleet.geometry.dispose();
    this.solid.dispose();
  }
  refresh() {
    const atlas = this.world.shelter;
    if (this.stones.instanceMatrix.count < atlas.casters.length) {
      const old = this.stones;
      old.removeFromParent();
      old.dispose();
      this.stones = new THREE.InstancedMesh(
        this.box,
        this.solid,
        THREE.MathUtils.ceilPowerOfTwo(atlas.casters.length),
      );
      this.stones.frustumCulled = false;
      this.scene.add(this.stones);
    }
    let count = 0,
      trees = 0;
    for (const caster of atlas.casters) {
      if (!placeCaster(caster, m)) continue;
      this.stones.setMatrixAt(count++, m);
      if (caster.tree && caster.top > 42 && trees < this.crowns.instanceMatrix.count) {
        const h = caster.top;
        m.makeScale(h * 0.18, h * 0.163, h * 0.18);
        m.setPosition(caster.worldX, h * 0.89, caster.worldZ);
        this.crowns.setMatrixAt(trees++, m);
      }
    }
    this.crowns.count = trees;
    this.crowns.instanceMatrix.needsUpdate = true;
    this.stones.count = count;
    this.stones.instanceMatrix.needsUpdate = true;
    this.revision = atlas.texture.version;
  }
  update(renderer) {
    const w = this.world,
      g = w.gameRef;
    const u = this.uniforms;
    if (!w.sun.castShadow || !g || g.cam.customizing || g.drill?.active || !(g.started || g.story.active)) {
      u.uOutdoor.value = 0;
      return false;
    }
    const zone = sector(g.engineers?.dispatch?.railMode ? 'rail' : g.arena);
    const quality = g.quality;
    const pixels = quality === 2 ? 1536 : 1024;
    u.uOutdoor.value = 1 - 0.53 * w.overcast.value;
    const deck = g.engineers?.dispatch?.ship?.root;
    const shadow = u.uPostShadow.value;
    shadow.w = 0;
    if (deck?.visible) {
      shadow.copy(deck.position);
      shadow.w = 1;
      u.uSkyRay.value.copy(w.sunDir);
      u.uSkyRay.value.z *= 16.2 / 48;
      u.uSkyRay.value.normalize();
    }
    const dirty = this.revision !== w.shelter.texture.version;
    if (this.rt?.width === pixels && !dirty && this.zone === zone && this.direction.dot(w.sunDir) > 0.999991)
      return false;
    if (this.rt?.width !== pixels) {
      this.rt?.dispose();
      const depth = new THREE.DepthTexture(pixels, pixels, THREE.UnsignedIntType);
      depth.magFilter = depth.minFilter = THREE.LinearFilter;
      depth.compareFunction = THREE.LessEqualCompare;
      this.rt = new THREE.WebGLRenderTarget(pixels, pixels, { format: THREE.RedFormat, depthTexture: depth });
      this.rt.texture.name = 'Valley sun';
      u.uSunStep.value = 1 / pixels;
      u.uLandDepth.value = depth;
    }
    if (dirty) this.refresh();
    this.viaduct.visible = this.fleet.visible = zone === AIRYARD || zone === RAILWAY;
    this.direction.copy(w.sunDir);
    const size = clamp(zone.radius + 166, 424, 558);
    const c = this.camera;
    c.left = c.bottom = -size;
    c.top = c.right = size;
    c.updateProjectionMatrix();
    target.set(zone.x, 38, zone.z);
    light.copy(target).addScaledVector(w.sunDir, 1180);
    c.position.copy(light);
    c.up.copy(north);
    c.lookAt(target);
    c.updateMatrixWorld();
    u.uSunSpace.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);
    const current = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.rt);
      renderer.clear();
      renderer.render(this.scene, c);
      this.count++;
      this.zone = zone;
    } finally {
      renderer.setRenderTarget(current);
    }
    return true;
  }
  receive(mat) {
    const prepare = mat.onBeforeCompile,
      key = mat.customProgramCacheKey(),
      map = this;
    mat.customProgramCacheKey = () => key + '-alpine-sun';
    mat.onBeforeCompile = function (sh, renderer) {
      prepare.call(this, sh, renderer);
      Object.assign(sh.uniforms, map.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vertex).replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vOuterSun=(uSunSpace*modelMatrix*vec4(transformed+normal*.57,1.)).xyz;`,
      );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + fragment)
        .replace('#include <lights_fragment_begin>', combineSun);
    };
  }
}
