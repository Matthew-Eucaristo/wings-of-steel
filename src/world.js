import { Spires } from './bell/district.js';
import { frost } from './bell/winter.js';
import { rewindBuilding } from './campaign/terrain.js';
import { overlook } from './campaign/perch.js';
import { StreetVisibility } from './city/visibility.js';
import { Lanterns } from './city/lanterns.js';
import { WorksLight, paving, spill } from './city/worksLight.js';
import { foundryDetails, millUV } from './city/factory.js';
import { Market } from './city/market.js';
import { compassRose, inlay } from './paving.js';
import { armoredShutter } from './winches.js';
import {address,glaze} from './windows.js';
import {applyProbes} from './irradiance.js';
import { illuminate } from './climate.js';
import { Ramparts, sealCollider, setSealHeight } from './ramparts.js';
import { Navigation } from './navigation.js';
import { Sunfield } from './sunfield.js';
import { Shelter, shelterGLSL } from './shelter.js';
import { Airyard } from './airyard.js';
import { TOWN_R, inSector } from './field.js';
import { buildAqueduct } from './aqueduct.js';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Convex, VCylinder, Capsule, boxPlanes, prismPlanes, CollisionWorld } from './collision.js';
import { compileSection, distanceToHouse, DamageMarks, DebrisBatch, debrisShapes, stepDebris, dressChunk, fractureSurface } from './destruction.js';
import { Grove, nearFade } from './foliage.js';
import { ridge, alpineMaterial } from './horizon.js';
import { landmarks, houseDetails, gateway } from './district.js';
import { paintSky, Weather } from './weather.js';
import * as TX from './textures.js';
import { mulberry32, clamp, mergeStaticMeshes } from './util.js';

export const WALL_R = 380;
export const WALL_T = 14;
export const WALL_H = 58;
export const GAP_HALF = 0.05;
export { TOWN_R } from './field.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _shadowVec = new THREE.Vector3();

function boxGeo(w, h, d, uS, vS, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * dims[f][0] / uS, uv.getY(i) * dims[f][1] / vS);
    }
  }
  return colorize(g, color);
}

function colorize(g, color) {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function place(g, x, y, z, yaw = 0, rx = 0, rz = 0) {
  _e.set(rx, yaw, rz, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  return g;
}

function roofGeo(w, rh, d, over, color) {
  const hx = w / 2 + over, hz = d / 2 + over;
  const dropY = -(over * rh) / (d / 2);
  const pos = [], uv = [], idx = [];
  const slopeLen = Math.hypot(hz, rh - dropY);
  const quad = (a, b, c, dd, uvs) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c, ...dd);
    uv.push(...uvs);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  quad([-hx, dropY, hz], [hx, dropY, hz], [hx, rh, 0], [-hx, rh, 0], [0, 0, (2 * hx) / 4, 0, (2 * hx) / 4, slopeLen / 4, 0, slopeLen / 4]);
  quad([hx, dropY, -hz], [-hx, dropY, -hz], [-hx, rh, 0], [hx, rh, 0], [0, 0, (2 * hx) / 4, 0, (2 * hx) / 4, slopeLen / 4, 0, slopeLen / 4]);
  quad([-hx, dropY - 0.15, -hz], [hx, dropY - 0.15, -hz], [hx, dropY - 0.15, hz], [-hx, dropY - 0.15, hz], [0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return colorize(g, color);
}

function gableGeo(w, rh, d, color) {
  const hx = w / 2, hz = d / 2;
  const pos = [hx, 0, hz, hx, 0, -hz, hx, rh, 0, -hx, 0, -hz, -hx, 0, hz, -hx, rh, 0];
  const uv = [0, 0, d / 8, 0, d / 16, rh / 6.4, 0, 0, d / 8, 0, d / 16, rh / 6.4];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 3, 4, 5]);
  g.computeVertexNormals();
  return colorize(g, color);
}

function pyramidGeo(s, h, color) {
  const g = new THREE.ConeGeometry(s * Math.SQRT2, h, 4, 1);
  g.rotateY(Math.PI / 4);
  g.translate(0, h / 2, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * (h / 4));
  return colorize(g, color);
}

function pyramidPlanes(s, h) {
  const L = Math.hypot(h, s);
  return [
    [h / L, s / L, 0, (s * h) / L], [-h / L, s / L, 0, (s * h) / L],
    [0, s / L, h / L, (s * h) / L], [0, s / L, -h / L, (s * h) / L],
    [0, -1, 0, 0],
  ];
}

const PLASTER = ['#e3dcc6', '#e1c388', '#d69b78', '#dfc2a5', '#a3bdb9', '#daac7b', '#b7bca5', '#c78f7c', '#c8c1b0'].map((c) => new THREE.Color(c));
const ROOFC = ['#b5583a', '#a5492f', '#9a5a3a', '#5d6674', '#6c4c3c', '#b86a45', '#8d3f2c'].map((c) => new THREE.Color(c));

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.col = new CollisionWorld();
    this.depots = [];
    this.cannonMounts = [];
    this.titanSpawns = [];
    this.obstacles = [];
    this.houses = [];
    this.houseSections = [];
    this.standards = [];
    this.marks = new DamageMarks(scene);
    this.chunks = [];
    this.chunkPool = [];
    this.maxChunks = 220;
    this.sealBlocks = [];
    this.time = 0;
    this.wet = { value: 0 };
    this.overcast = {value:0};
    this.rainfall = {value:0};
    this.moonlight = {value:0};
    this.skyOffset = {value:.16};
    this.winter = { value: 0 };
    this.weatherClock = 0;
    this.lampPower = { value: .28 };
    this.uniformsTime = { value: 0 };
    this.rng = mulberry32(1337);
    this.windDir = new THREE.Vector3(0.6, 0, 0.3);
  }

  async build(loader) {
    this.prefilteredSky = await loader.sky;
    this.buildSky();
    this.workersPainted = await loader.surfaces();
    await loader.frame(3);
    this.textures = {
      facade: TX.facadeTextures(),
      roof: TX.roofTextures(),
      cobble: TX.cobbleTextures(),
      compass: compassRose(),
      grass: TX.grassTextures(),
      stone: TX.stoneWallTextures(),
      bark: TX.barkTextures(),
      leaf: TX.leafTextures(),
    };
    this.shelter = new Shelter();
    this.sunfield = new Sunfield(this);
    this.loadingLight = new WorksLight();
    this.buildGround();
    this.buildWall();
    await loader.frame(4);
    await this.buildTown(loader);
    this.escortSpawn = overlook(this.houses,this.playerSpawn);
    await loader.frame(5);
    this.grove = new Grove(this);
    this.buildForest();
    await loader.part(.45);
    this.buildCountryside();
    await loader.part(.82);
    this.grove.build();
    await loader.frame(6);
    this.aqueduct = buildAqueduct(this);
    await loader.part(.17);
    this.shelter.bake(this.col.statics);
    await loader.part(.51);
    this.routes = {city:new Navigation(this,'town'),waterworks:new Navigation(this,'aqueduct')};
    this.buildMountains();
    await loader.part(.84);
    this.weatherFX = new Weather(this);
    this.ensureChunkAssets();
    this.col.build();
  }

  bakeEnvironment() {
    if(this.prefilteredSky){
      this.scene.environment=this.prefilteredSky;
      this.prefilteredSky.needsUpdate=true;
      return;
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const lighting = new THREE.Scene();
    // Use the unpainted scattering shader for a consistent light probe.
    const probe = new Sky();
    probe.scale.copy(this.sky.scale);
    for (const [name, uniform] of Object.entries(probe.material.uniforms)) {
      const value = this.sky.material.uniforms[name]?.value;
      if (value !== undefined) uniform.value = value;
    }
    lighting.add(probe);
    try {
      this.envRT = pmrem.fromScene(lighting, .02);
      this.scene.environment = this.envRT.texture;
    } finally {
      pmrem.dispose();
      probe.geometry.dispose();
      probe.material.dispose();
    }
  }

  buildSky() {
    const scene = this.scene;
    const sky = new Sky();
    sky.scale.setScalar(20000);
    const u = sky.material.uniforms;
    u.turbidity.value = 7;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.0045;
    u.mieDirectionalG.value = 0.86;
    const elevation = 13, azimuth = 205;
    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    u.sunPosition.value.copy(this.sunDir);
    this.sky = sky;

    this.lightMatrix = new THREE.Matrix4().lookAt(new THREE.Vector3(), this.sunDir.clone().negate(), new THREE.Vector3(0, 1, 0));
    this.invLightMatrix = this.lightMatrix.clone().invert();

    this.bakeEnvironment();
    scene.environmentIntensity = 0.55;
    paintSky(this);
    scene.add(sky);

    scene.fog = new THREE.FogExp2(new THREE.Color('#c9b9a4'), 0.00135);

    const sun = new THREE.DirectionalLight(new THREE.Color('#ffd7a8'), 3.2);
    sun.position.copy(this.sunDir).multiplyScalar(300);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -125; sc.right = 125; sc.top = 125; sc.bottom = -125;
    sc.near = 10; sc.far = 850;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.16;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;

    const hemi = new THREE.HemisphereLight(new THREE.Color('#bcd2ff'), new THREE.Color('#6b5a44'), 0.55);
    scene.add(hemi);
    this.hemi = hemi;
    this.atmosphere = 'dusk';

    this.lightningT = 4;
    this.lightningFlash = 0;
  }

  applyAtmosphere(preset = 'dusk') {
    this.atmosphere = preset;
    this.weatherClock = 0;
    this.lightningT = 4;
    this.lightningFlash = 0;
    this.lightningStruck = false;
    illuminate(this,preset,0);
  }

  advanceWeather(dt) {
    this.weatherClock += dt;
    if(this.atmosphere==='cycle') illuminate(this,'cycle',this.weatherClock);
    this.skyOffset.value = (this.skyOffset.value + dt * (.00038+this.overcast.value*.001)) % 1;
    this.sky.position.copy(this.gameRef.cam.camera.position);
    if (this.rainfall.value > .35 && this.baseSunI) {
      this.lightningT -= dt;
      if (this.lightningT <= 0) {
        this.lightningFlash = 0.55 + Math.random() * 0.5;
        this.lightningStruck = true;
        this.lightningT = 3.5 + Math.random() * 7;
        if (Math.random() < 0.4) this.lightningT *= 0.18;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.6);
        const f = this.lightningFlash;
        this.sun.intensity = this.baseSunI + f * f * this.rainfall.value * (this.gameRef?.prefs?.comfort ? .5 : 5.5) * (0.6 + Math.random() * 0.4);
      } else if (this.baseSunI) {
        this.sun.intensity = this.baseSunI;
      }
    }
  }

  get navigation() {
    if (this.gameRef?.arena==='spire' && this.routes.spire) return this.routes.spire;
    if (this.gameRef?.arena==='airyard' && this.routes.airyard) return this.routes.airyard;
    return this.gameRef?.arena==='aqueduct' ? this.routes.waterworks : this.routes.city;
  }
  setViewRange(factor) {
    this.viewRange = factor;
    this.scene.fog.density = (this.baseFog || .00135) / factor;
  }

  prepareArena(arena, seed) {
    const west = arena === 'spire';
    if (this.spires) this.spires.group.visible = west;
    else if (west) {
      this.spires = new Spires(this);
      this.col.build();
      this.routes.spire = new Navigation(this,'spire');
      this.shelter.bake(this.col.statics);
    }
    const yard = arena==='airyard';
    if (this.airyard) this.airyard.group.visible = yard;
    if (!yard || this.airyard?.seed === seed) {
      this.matchDebris();
      return;
    }
    this.airyard ??= new Airyard(this);
    this.airyard.rebuild(seed);
    this.loadingLight.rebuild(this.airyard.sections);
    this.matchDebris();
    this.col.build();
    this.shelter.bake(this.col.statics);
    this.routes.airyard = new Navigation(this,'airyard');
  }

  getArenaSpawn(arena = 'town') {
    if (arena === 'spire' && this.spires) return this.spires.spawn;
    if (arena === 'forest' && this.forestSpawn) return this.forestSpawn;
    if (arena === 'ramparts' && this.rampartsSpawn) return this.rampartsSpawn;
    if (arena === 'airyard' && this.airyard) return this.airyard.spawn;
    if (arena === 'aqueduct') return this.aqueductSpawn;
    return this.playerSpawn;
  }

  followShadow(center) {
    this.shelter.probes.lighting(this);
    this.windows.value=this.gameRef?.quality!==0&&this.gameRef?.prefs.rooms!==false;
    const eye = this.gameRef?.cam?.camera.position ?? center;
    if (this.gameRef) {
      if (this.airyard?.group.visible) this.airyard.update(this.time,this.gameRef.quality);
      const camera = this.gameRef.cam.camera;
      this.street.prepare(camera, this.sunDir, this.sun.castShadow);
      const range = [61,92,115,132][this.gameRef.quality] ?? 115;
      const zoom = Math.max(.76, Math.min(2.15, camera.projectionMatrix.elements[5]*.88));
      const detailRange = range * zoom * (this.viewRange ?? 1);
      for (const section of this.houseSections) {
        const mesh = section.detail;
        if (mesh?.parent.visible) mesh.userData.select(eye, detailRange, this.street.volume);
      }
      this.market.update(eye, this.gameRef.quality, this.viewRange);
      this.lanterns.update(eye, this.gameRef.quality);
      if(this.spires?.group.visible) {
        this.spires.update(eye,this.gameRef);
        this.gameRef.engineers?.dispatch?.detail?.(eye,this.gameRef.quality,zoom);
      }
      this.grove.update(eye, this.gameRef);
      this.aqueduct.update(eye,this.gameRef.prefs);
    }
    const sun = this.sun;
    const texel = 250 / sun.shadow.mapSize.x;
    _shadowVec.copy(center).applyMatrix4(this.invLightMatrix);
    _shadowVec.x = Math.round(_shadowVec.x / texel) * texel;
    _shadowVec.y = Math.round(_shadowVec.y / texel) * texel;
    _shadowVec.applyMatrix4(this.lightMatrix);
    sun.target.position.copy(_shadowVec);
    sun.position.copy(_shadowVec).addScaledVector(this.sunDir, 420);
    sun.target.updateMatrixWorld();
  }

  buildGround() {
    const t = this.textures;
    const mat = new THREE.MeshStandardMaterial({ map: t.grass.map, normalMap: t.grass.normalMap, roughness: 0.95, metalness: 0 });
    mat.normalScale.set(0.6, 0.6);
    const uniforms = {
      winter: this.winter,
      uWet: this.wet,
      uLamp: this.lampPower,
      uCobble: { value: t.cobble.map },
      uRose: { value: t.compass },
      uSiding: { value: this.loadingLight.texture },
      uCobbleN: { value: t.cobble.normalMap },
      uTownR: { value: TOWN_R },
      uShelter: { value:this.shelter.texture },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vWPos;
${shelterGLSL}
uniform sampler2D uSiding;
uniform float uLamp, uWet, winter; uniform sampler2D uRose; uniform sampler2D uCobble; uniform sampler2D uCobbleN; uniform float uTownR;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm2(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5;} return s; }
float townMask(){ float r = length(vWPos.xz); float road = (1.-smoothstep(7.0,14.0,abs(vWPos.x))) * step(0.0, vWPos.z) * step(vWPos.z, 390.0); return max(road * 0.85, 1.0 - smoothstep(uTownR-6.0, uTownR+4.0, r + (fbm2(vWPos.xz*0.05)-0.5)*14.0)); }
`)
        .replace('#include <map_fragment>', `
  vec2 guv = vWPos.xz / 9.0;
  vec4 grassC = texture2D(map, guv);
  vec4 grassC2 = texture2D(map, vWPos.xz / 41.0 + 0.37);
  vec4 cob = texture2D(uCobble, vWPos.xz / 4.6);
  cob.rgb *= vec3(1.15, 1.02, 0.86);
  float macro = fbm2(vWPos.xz * 0.012);
  float tm = townMask();
  vec2 yard=vWPos.xz-vec2(665.,0.);
  float rail=1.-smoothstep(15.,29.,abs(yard.x));
  float siding=1.-smoothstep(4.,14.,abs(mod(yard.y+17.,34.)-17.));
  float apron=1.-smoothstep(167.,222.,length(yard)+macro*9.);
  tm=max(tm,(.63+.37*max(rail,siding))*apron);
  cob.rgb=mix(cob.rgb,cob.rgb*vec3(.62,.59,.57),apron);
  // Two pairs of worn tracks connect the exterior hamlets to the aqueduct.
  vec2 aq=vWPos.xz-vec2(0.,604.);
  float lane=abs(length(aq)-115.);
  float spill=min(abs(aq.y+31.),abs(aq.x-5.+sin(aq.y*.03)*9.));
  float ways=1.-smoothstep(2.2,5.7,min(lane,spill)+macro*1.7);
  tm=max(tm,ways*(1.-smoothstep(144.,202.,length(aq)))*.94);
  vec3 g = mix(grassC.rgb, grassC2.rgb, 0.45) * mix(0.75, 1.2, macro);
  float dirt = smoothstep(0.55, 0.75, fbm2(vWPos.xz * 0.03 + 7.0));
  g = mix(g, vec3(0.42, 0.34, 0.22) * (0.8 + macro*0.4), dirt * 0.6);
  float ang = atan(vWPos.x, vWPos.z);
  float forest = (1.-smoothstep(0.6,0.9,abs(abs(ang)-3.14159))) * smoothstep(TOWN_EDGE, TOWN_EDGE + 30.0, length(vWPos.xz));
  // Pine shade under the outer line. The soft margin follows its tree belt.
  float depotR=length(yard);
  float yardAngle=atan(yard.x,yard.y);
  float pines=min(abs(depotR-275.-5.*sin(14.*yardAngle)),abs(depotR-404.-6.*sin(11.*yardAngle)));
  g *= mix(vec3(.42,.56,.45),vec3(1.),smoothstep(7.,25.,pines+macro*4.));
  // Distance to the nearest of the sixty masonry footings. A broad
  // penumbra under the deck fades into a short contact shadow at the stone.
  float across=abs(depotR-324.);
  if(across<28.){
    float along=abs(fract(yardAngle*9.54929659)-.5)*33.9292;
    float pier=length(max(vec2(0.),vec2(along-3.91,across-5.25)));
    g*=(.45+.55*smoothstep(.04,6.8,pier))*(.72+.28*smoothstep(1.,21.,across));
    g=mix(g,vec3(.27,.185,.097)*(.55+macro),.65*(1.-smoothstep(1.,4.,abs(across-13.4)+macro*2.)));
  }
  g = mix(g, g * vec3(0.55, 0.62, 0.45), forest);
  vec3 cb = cob.rgb * mix(0.8, 1.15, macro) * vec3(1.3, 1.22, 1.1);
  float puddles = uWet * smoothstep(.28,.64,fbm2(vWPos.xz*.27)) * tm;
  ${inlay}
  ${paving}
  // Contact shade stays attached to the world beyond the shadow camera.
  float curb = texture2D(uShelter,shelterUV(vWPos.xz)).r;
  if(apron>.01) {
    float bank=abs(yard.x);
    float trackside=abs(bank-5.);
    float ruts=abs(trackside-1.38);
    cb*=1.-.39*apron*(1.-smoothstep(1.2,2.6,trackside));
    cb*=1.-.43*apron*(1.-smoothstep(.15,.9,ruts));
    float dash=1.-smoothstep(.96,1.05,abs(mod(yard.y,3.5)-1.75));
    float paint=(1.-smoothstep(.15,.19+fwidth(bank),abs(bank-8.)))*dash;
    cb=mix(cb,vec3(.81,.39,.046),apron*paint*max(0.,macro*1.4-.17));
    curb=max(curb,.37*apron*(1.-smoothstep(.05,.65,ruts)));
  }
  ${frost}
  puddles *= 1.-.92*curb;
  diffuseColor.rgb *= mix(g, cb, tm) * (1.-.4*puddles);
  diffuseColor.rgb *= mix(vec3(1.),vec3(.72,.68,.62),curb);
`.replace(/TOWN_EDGE/g, (TOWN_R + 10).toFixed(1)))
        .replace('#include <normal_fragment_maps>', `
  {
    float tmN = tm;
    vec3 nG = texture2D(normalMap, vWPos.xz / 9.0).xyz * 2.0 - 1.0;
    vec3 nC = texture2D(uCobbleN, vWPos.xz / 4.6).xyz * 2.0 - 1.0;
    vec3 mapN = normalize(mix(nG * vec3(0.6,0.6,1.0), nC * vec3(.35,.35,1.), tmN));
    normal = normalize(mix(tbn * mapN,normal,.87*puddles));
  }
`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.20,.17,.12), curb);
        reflectedLight.indirectSpecular *= 1.-curb*.64;
      `);
      sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        // The lamp layout is periodic. Evaluate just the nearest fixture
        // in polar space and the nearest pair on the avenue, in constant time.
        vec2 pos=vWPos.xz;
        if(winter>.5) {
          vec2 court=pos+vec2(697.,0.);
          float a=atan(court.x,court.y);
          float b=floor(a*1.27323954+.5)*.78539816;
          vec2 nearest=abs(vec2(dot(court,vec2(cos(b),-sin(b))),dot(court,vec2(sin(b),cos(b)))));
          float d=abs(nearest.y-56.);
          d=min(d,abs(nearest.y-115.));
          vec2 foot=vec2(nearest.x-5.85,d);
          float pool=exp(-dot(foot,foot)*.057);
          totalEmissiveRadiance += vec3(1.,.393,.078)*pool*(.71+1.2*puddles);
        }
        float angle=atan(pos.x,pos.y)-.13;
        float q=floor(angle/.5235987756+.5)*.5235987756+.13;
        vec2 offset=pos-32.*vec2(sin(q),cos(q));
        float dist2=dot(offset,offset);
        vec2 row=vec2(abs(pos.x)-6.2,pos.y-(56.+28.*clamp(floor((pos.y-56.)/28.+.5),0.,10.)));
        dist2=min(dist2,dot(row,row));
        vec2 post=vec2(abs(yard.x)-24.,yard.y-25.*clamp(floor(yard.y/25.+.5),-6.,6.));
        dist2=min(dist2,dot(post,post));
        vec3 lamplight=vec3(1.,.43,.12)*uLamp;
        totalEmissiveRadiance+=lamplight*diffuseColor.rgb*(2.38*exp(-dist2*.063)+.51*exp(-dist2*.018));
        totalEmissiveRadiance+=lamplight*puddles*exp(-dist2*.035)*.16;
        ${spill}
      `);
      // Only opaque terrain and water write the smooth surface mask. It
      // lives in spare HDR alpha until the first compositing pass.
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        #include <opaque_fragment>
        gl_FragColor.a = 1. - .5*puddles;
      `);
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.92 - .58*brass, .13, puddles);');
    };
    applyProbes(mat,this.shelter.probes);
    this.sunfield.receive(mat);
    const g = new THREE.PlaneGeometry(9000, 9000, 1, 1);
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.ground = mesh;
  }

  wallMaterial() {
    const t = this.textures.stone;
    return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: 0.92, color: new THREE.Color('#d6cfc2') });
  }

  buildWall() {
    const R = WALL_R, T = WALL_T, H = WALL_H;
    const mat = this.wallMaterial();
    this.ramparts = new Ramparts(this,mat,R,T,H,GAP_HALF);

    const gw = 2 * R * Math.sin(GAP_HALF) + 4;
    const stoneColor = new THREE.Color(0xffffff);
    this.breachPlug = new THREE.Mesh(boxGeo(gw, H, T, 8, 8, stoneColor), mat);
    this.breachPlug.position.set(0, H / 2, R + T / 2);
    this.breachPlug.visible = false;
    this.breachPlug.castShadow = this.breachPlug.receiveShadow = true;
    this.scene.add(this.breachPlug);

    this.sealGroup = new THREE.Group();
    const sealMat = mat.clone();
    sealMat.color = new THREE.Color('#b8afa0');
    const timberMat = new THREE.MeshStandardMaterial({ color: '#583e28', roughness: 0.88 });
    const tiers = 5;
    // One adjustable collider covers the completed courses and the moving
    // top course. The grid uses its maximum bounds for the entire session.
    this.gateCollision = this.col.add(sealCollider(R,gw,T,H*.52));
    for (let t = 0; t < tiers; t++) {
      const th = (H * 0.52) / tiers;
      const block = new THREE.Mesh(boxGeo(gw - t * 0.6, th, T * 0.92, 8, 8, stoneColor), sealMat);
      block.position.set(0, th * (t + 0.5), R + T / 2);
      block.castShadow = block.receiveShadow = true;
      block.visible = false;
      this.sealGroup.add(block);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(gw + 1.2, 0.7, T + 1.2), timberMat);
      brace.position.set(0, th * (t + 1) - 0.3, R + T / 2);
      brace.visible = false;
      this.sealGroup.add(brace);
      this.sealBlocks.push({ block, brace, targetY: th * (t + 0.5), braceY: th * (t + 1) - 0.3 });
    }
    this.shutter = armoredShutter(gw, H * .52, T, R);
    this.scene.add(this.sealGroup, this.shutter);

    gateway(this);
    for(const sign of [-1,1]) {
      this.col.add(new Convex(new THREE.Vector3(sign*25,29,379),0,boxPlanes(5.2,29,4.25),31,{surface:'stone'}));
    }
    const shadowParts = [];
    const detailParts = [];
    const white = new THREE.Color('#ffffff');
    const n = 40;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.08;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < GAP_HALF + 0.08) continue;
      const r = R - 3;
      const x = r * Math.sin(a), z = r * Math.cos(a);
      const bw = 12, bd = 8, bh = H + 6;
      const offset = R - 7.85;
      this.standards.push([offset * Math.sin(a), H - 5.7, offset * Math.cos(a), a+Math.PI, 7.2, 20]);
      detailParts.push(place(boxGeo(13.4,1.26,9.22,8,8,white),x,bh-.47,z,a));
      detailParts.push(place(boxGeo(13,1.4,9.04,8,8,white),x,bh-10,z,a));
      for (let j=-1; j<=1; j++) {
        const xx = x+Math.cos(a)*j*4.8, zz = z-Math.sin(a)*j*4.8;
        detailParts.push(place(boxGeo(2.8,2.4,1.84,8,8,white),xx-Math.sin(a)*3.5,bh+1.19,zz-Math.cos(a)*3.5,a));
      }
      shadowParts.push(place(boxGeo(bw, bh, bd, 8, 8, white), x, bh / 2, z, a));
      this.col.add(new Convex(new THREE.Vector3(x, bh / 2, z), a, boxPlanes(bw / 2, bh / 2, bd / 2), Math.hypot(bw, bh, bd) / 2, { surface: 'stone' }));
    }
    const rr = this.rng;
    for (let i = 0; i < 26; i++) {
      const a = (rr() - 0.5) * GAP_HALF * 2.6;
      const r = R - 6 + rr() * (T + 18);
      const s = 2 + rr() * 6;
      const x = r * Math.sin(a), z = r * Math.cos(a);
      const g2 = boxGeo(s, s * 0.8, s * 1.2, 8, 8, white);
      place(g2, x, s * 0.3, z, rr() * 6, rr() - 0.5, rr() - 0.5);
      detailParts.push(g2);
      if (s > 4) this.col.add(new Convex(new THREE.Vector3(x, s * 0.25, z), 0, boxPlanes(s * 0.45, s * 0.35, s * 0.45), s, { surface: 'stone' }));
    }
    for (const side of [-1, 1]) {
      const a = side * GAP_HALF;
      for (let k = 0; k < 6; k++) {
        const r = R + 1 + k * 2.2;
        const hgt = H * (0.55 + rr() * 0.45);
        const x = r * Math.sin(a + side * 0.004), z = r * Math.cos(a + side * 0.004);
        shadowParts.push(place(boxGeo(3, hgt, 2.4, 8, 8, white), x, hgt / 2, z, a));
      }
    }
    const mShadow = new THREE.Mesh(mergeGeometries(shadowParts), mat);
    mShadow.castShadow = mShadow.receiveShadow = true;
    const mDetail = new THREE.Mesh(mergeGeometries(detailParts), mat);
    mDetail.receiveShadow = true;
    this.scene.add(mShadow, mDetail);

    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.03;
      this.titanSpawns.push(new THREE.Vector3((R - 25) * Math.sin(a), 0, (R - 25) * Math.cos(a)));
    }
  }

  setSealProgress(p, steel = this.gateArmored) {
    const prog = clamp(p, 0, 1);
    this.gateArmored = !!steel;
    this.shutter.visible = this.gateArmored && prog > 0;
    this.shutter.position.y = prog * WALL_H * .52;
    this.sealGroup.visible = !this.gateArmored;
    const n = this.sealBlocks.length;
    for (let i = 0; i < n; i++) {
      const sb = this.sealBlocks[i];
      const local = clamp((prog * n) - i, 0, 1);
      sb.block.visible = local > 0;
      sb.brace.visible = local > 0.65;
      sb.block.scale.y = Math.max(0.001, local);
      sb.block.position.y = sb.targetY - (1 - local) * WALL_H * .52 / (n*2);
    }
    setSealHeight(this.gateCollision, prog*WALL_H*.52);
  }

  async buildTown(loader) {
    const t = this.textures;
    const _townWalls = [], _townRoofs = [], _townTrim = [], _townStones = [];
    const walls = _townWalls, roofs = _townRoofs, trim = _townTrim, stones = _townStones;
    const rr = this.rng;
    const avenues = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4];
    const wood = new THREE.Color('#4a3424');
    const stoneC = new THREE.Color('#cfc8bb');
    const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    const addBuilding = (x, z, yaw, w, d, h, opts = {}) => {
      const roll=opts.random||rr;
      const mill = opts.siding != null;
      const plaster = opts.plaster || PLASTER[Math.floor(roll() * PLASTER.length)];
      const roofC = opts.roofC || ROOFC[Math.floor(roll() * ROOFC.length)];
      const maxHp = Math.round(72 + h * 4);
      const own = opts.destructible === false ? null : { x, z, yaw, w, d, h, hp: maxHp, maxHp, damaged: false, plaster: plaster.clone(), roofC: roofC.clone(), cols: [], lists: { walls: [], roofs: [], trim: [], stones: [] }, dead: false };
      const wallsL = own ? own.lists.walls : _townWalls, roofsL = own ? own.lists.roofs : _townRoofs, trimL = own ? own.lists.trim : _townTrim, stonesL = own ? own.lists.stones : _townStones;
      const addCol = (cc) => { if (own) cc.house = own; const col = this.col.add(cc); if (own) own.cols.push(col); return col; };
      stonesL.push(place(boxGeo(w + 0.3, 1.2, d + 0.3, 8, 8, stoneC), x, 0.6, z, yaw));
      const wallG = boxGeo(w, h - 1.2, d, 8, 6.4, plaster);
      {
        const uvA = wallG.attributes.uv;
        const ou = Math.floor(roll() * 2) * 0.5, ov = Math.floor(roll() * 2) * 0.5;
        const flipU = roll() < 0.5 ? -1 : 1;
        if (mill) millUV(wallG, w, d, h);
        else {
          // Align complete window bays to each facade and darken the base.
          const color = wallG.attributes.color;
          for (let i = 0; i < uvA.count; i++) {
            const span = i < 8 ? d : w;
            const scale = Math.max(2, Math.round(span / 3.9)) * 4 / span;
            uvA.setXY(i, uvA.getX(i) * scale * flipU + ou, uvA.getY(i) + ov);
            if (wallG.attributes.position.getY(i)<0) {
              color.setXYZ(i, color.getX(i)*.62, color.getY(i)*.58, color.getZ(i)*.54);
            }
          }
        }
      }
      const doorNumber=Math.round((x+1100)*13+(z+1100)*103)%1097;
      address(wallG,doorNumber);
      wallsL.push(place(wallG, x, 1.2 + (h - 1.2) / 2, z, yaw));
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const toW = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
      if (!mill) for (const [lx, lz] of [[w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]) {
        const [px, pz] = toW(lx, lz);
        trimL.push(place(boxGeo(0.45, h - 1.2, 0.45, 1, 1, wood), px, 1.2 + (h - 1.2) / 2, pz, yaw));
      }
      if (!mill) trimL.push(place(boxGeo(w + 0.5, 0.35, d + 0.5, 1, 1, wood), x, h - 0.1, z, yaw));
      const bodyR = Math.hypot(w, h, d) / 2;
      addCol(new Convex(new THREE.Vector3(x, h / 2, z), yaw, boxPlanes(w / 2, h / 2, d / 2), bodyR, { surface: mill ? 'stone' : 'wood' }));
      let top = h;
      if (opts.flat) {
        for (const [lx, lz, pw, pd] of [[0, d / 2 - 0.3, w, 0.6], [0, -d / 2 + 0.3, w, 0.6], [w / 2 - 0.3, 0, 0.6, d], [-w / 2 + 0.3, 0, 0.6, d]]) {
          const [px, pz] = toW(lx, lz);
          stonesL.push(place(boxGeo(pw, 1.1, pd, 8, 8, stoneC), px, h + 0.55, pz, yaw));
        }
        roofsL.push(place(boxGeo(w - 0.2, 0.2, d - 0.2, 4, 4, mill ? roofC : new THREE.Color('#8a7d6a')), x, h + 0.05, z, yaw));
        top = h + 0.2;
        addCol(new Convex(new THREE.Vector3(x, h + 0.1, z), yaw, boxPlanes(w / 2, 0.1, d / 2), Math.hypot(w, d) / 2, { surface: 'stone' }));
        if (!opts.plaster) {
          const hr = (k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k) * 43758.5453; return v - Math.floor(v); };
          const cx = (hr(1) - 0.5) * (w - 3), cz = (hr(2) - 0.5) * (d - 3);
          const [px, pz] = toW(cx, cz);
          stonesL.push(place(boxGeo(1.2, 2.4, 1.2, 2, 4, stoneC), px, h + 1.4, pz, yaw));
          addCol(new Convex(new THREE.Vector3(px, h + 1.4, pz), yaw, boxPlanes(0.6, 1.2, 0.6), 1.5, { surface: 'stone' }));
          const [qx, qz] = toW(-cx * 0.8, -cz * 0.8);
          roofsL.push(place(boxGeo(1.8, 0.5, 1.8, 2, 2, new THREE.Color('#5a4a3a')), qx, h + 0.45, qz, yaw));
        }
      } else {
        const rh = opts.rh ?? d * (0.32 + roll() * 0.18);
        roofsL.push(place(roofGeo(w, rh, d, 0.6, roofC), x, h, z, yaw));
        if (mill) stonesL.push(place(gableGeo(w, rh, d, stoneC), x, h, z, yaw));
        else wallsL.push(place(address(gableGeo(w, rh, d, plaster),-1), x, h, z, yaw));
        addCol(new Convex(new THREE.Vector3(x, h, z), yaw, prismPlanes(w / 2 + 0.3, rh, d / 2 + 0.3), Math.hypot(w, rh, d) / 2 + 1, { surface: 'roof' }));
        top = h + rh;
        if (roll() < 0.6) {
          const [px, pz] = toW((roll() - 0.5) * w * 0.6, (roll() - 0.5) * d * 0.3);
          const cy = h + (rh + 1.6) / 2;
          stonesL.push(place(boxGeo(1.0, rh + 1.6, 1.0, 6, 5, stoneC), px, cy, pz, yaw));
          trimL.push(place(boxGeo(1.33, .24, 1.33, 1, 1, wood), px, top+1.6, pz, yaw));
          addCol(new Convex(new THREE.Vector3(px,cy,pz),yaw,boxPlanes(.52,(rh+1.72)*.5,.52),rh+2,{surface:'stone'}));
        }
      }
      const ob = { x, z, r: Math.max(w, d) * 0.55, h: top, house: own };
      this.obstacles.push(ob);
      if (own) {
        own.ob = ob; own.top = top;
        if (mill) own.siding = opts.siding;
        const rise = opts.flat ? 0 : top-h;
        trimL.push(mill ? foundryDetails(own, rise, opts.siding, addCol) : houseDetails(own,rise));
        let sec = this.houseSections[this.houseSections.length - 1];
        if (!sec || sec.houses.length >= 8) { sec = { houses: [], meshes: [] }; this.houseSections.push(sec); }
        own.sec = sec; sec.houses.push(own);
        this.houses.push(own);
      }
      return top;
    };

    {
      const s = 10, h = 42;
      stones.push(place(boxGeo(s, h, s, 8, 8, stoneC), 0, h / 2, 0, 0));
      stones.push(place(boxGeo(s + 1.4, 1.2, s + 1.4, 8, 8, stoneC), 0, h + 0.6, 0, 0));
      for (const [ox, oz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) stones.push(place(boxGeo(1.4, 7, 1.4, 8, 8, stoneC), (ox * s) / 2, h + 4.7, (oz * s) / 2, 0));
      stones.push(place(boxGeo(s, 1, s, 8, 8, stoneC), 0, h + 8.6, 0, 0));
      roofs.push(place(pyramidGeo(s / 2 + 0.6, 20, new THREE.Color('#4f5a66')), 0, h + 9, 0, 0));
      this.col.add(new Convex(new THREE.Vector3(0, h / 2, 0), 0, boxPlanes(s / 2, h / 2, s / 2), h, { surface: 'stone' }));
      this.col.add(new Convex(new THREE.Vector3(0, h + 4.6, 0), 0, boxPlanes(s / 2 + 0.7, 4.6, s / 2 + 0.7), 10, { surface: 'stone' }));
      this.col.add(new Convex(new THREE.Vector3(0, h + 9, 0), 0, pyramidPlanes(s / 2 + 0.6, 20), 24, { surface: 'roof' }));
      this.obstacles.push({ x: 0, z: 0, r: 7, h: h + 29 });
      landmarks(this, this.standards);
    }

    {
      const x = 0, z = -54, w = 26, d = 18, h = 20;
      addBuilding(x, z, Math.PI, w, d, h, { flat: true, plaster: new THREE.Color('#d9cfbc'), destructible: false });
      this.playerSpawn = new THREE.Vector3(x + 5, h + 1.4, z + 4);
      this.addDepot(new THREE.Vector3(x - 8, h + 0.2, z - 3), 'HQ ROOFTOP');
    }

    const ringRadii = [50, 74, 98, 122, 146, 170, 194];
    for(const [ri,r] of ringRadii.entries()) {
      await loader.part(.09+ri*.065);
      let a = rr() * 0.2;
      const end = a + Math.PI * 2 - 0.02;
      while (a < end) {
        const w = 8 + rr() * 7;
        const gap = rr() < 0.25 ? 2 + rr() * 3 : 0.2;
        const span = w / r;
        const mid = a + span / 2;
        let blocked = false;
        for (const av of avenues) if (angDiff(mid, av) < (span / 2 + 8 / r)) blocked = true;
        if (ri === 0 && angDiff(mid, Math.PI) < 0.42) blocked = true;
        if (!blocked) {
          const d = 11 + rr() * 5;
          const floors = Math.max(2, Math.round(5.6 - ri * 0.55 + (rr() - 0.4) * 3));
          const h = 1.2 + floors * 3.2;
          const x = r * Math.sin(mid), z = r * Math.cos(mid);
          if (rr() < 0.05 && ri > 1) {
            const s = 7, th = 30 + rr() * 12;
            stones.push(place(boxGeo(s, th, s, 8, 8, stoneC), x, th / 2, z, mid));
            roofs.push(place(pyramidGeo(s / 2 + 0.8, 8, ROOFC[3]), x, th, z, mid));
            this.col.add(new Convex(new THREE.Vector3(x, th / 2, z), mid, boxPlanes(s / 2, th / 2, s / 2), th, { surface: 'stone' }));
            this.col.add(new Convex(new THREE.Vector3(x, th, z), mid, pyramidPlanes(s / 2 + 0.8, 8), 10, { surface: 'roof' }));
            this.obstacles.push({ x, z, r: 5, h: th + 8 });
          } else {
            addBuilding(x, z, mid, w, d, h, { flat: rr() < 0.12 });
          }
        }
        a += span + gap / r;
      }
    }
    await loader.part(.56);

    {
      const a = Math.PI / 2 + 0.2, r = 86;
      const x = r * Math.sin(a), z = r * Math.cos(a);
      addBuilding(x, z, a + Math.PI / 2, 12, 30, 16, { plaster: new THREE.Color('#e9e4d8'), roofC: ROOFC[3], rh: 8, destructible: false });
      const s = 8, th = 46;
      const ox = x - Math.sin(a) * 19, oz = z - Math.cos(a) * 19;
      stones.push(place(boxGeo(s, th, s, 8, 8, stoneC), ox, th / 2, oz, a));
      roofs.push(place(pyramidGeo(s / 2 + 0.5, 22, ROOFC[3]), ox, th, oz, a));
      this.col.add(new Convex(new THREE.Vector3(ox, th / 2, oz), a, boxPlanes(s / 2, th / 2, s / 2), th, { surface: 'stone' }));
      this.col.add(new Convex(new THREE.Vector3(ox, th, oz), a, pyramidPlanes(s / 2 + 0.5, 22), 24, { surface: 'roof' }));
      this.obstacles.push({ x: ox, z: oz, r: 6, h: th + 22 });
    }

    {
      const a = -Math.PI / 2 + 0.12, r = 112;
      const x = r * Math.sin(a), z = r * Math.cos(a);
      const s = 12, th = 26;
      stones.push(place(boxGeo(s, th, s, 8, 8, stoneC), x, th / 2, z, a));
      this.col.add(new Convex(new THREE.Vector3(x, th / 2, z), a, boxPlanes(s / 2, th / 2, s / 2), th, { surface: 'stone' }));
      this.obstacles.push({ x, z, r: 8, h: th });
      this.addDepot(new THREE.Vector3(x, th, z), 'WEST TOWER');
    }

    {
      const fx = -22, fz = 252, fw = 12, fd = 12, fh = 18;
      stones.push(place(boxGeo(fw, fh, fd, 8, 8, stoneC), fx, fh / 2, fz, 0));
      this.col.add(new Convex(new THREE.Vector3(fx, fh / 2, fz), 0, boxPlanes(fw / 2, fh / 2, fd / 2), Math.hypot(fw, fh, fd) / 2, { surface: 'stone' }));
      this.obstacles.push({ x: fx, z: fz, r: 8.5, h: fh });
      this.addDepot(new THREE.Vector3(fx, fh, fz), 'SOUTH BASTION');
      this.rampartsSpawn = new THREE.Vector3(fx + 2, fh + 1.4, fz - 2);
    }

    const bastions = [
      [-34, 336, 22],
      [34, 336, 22],
      [-44, 214, 19],
      [44, 214, 19],
    ];
    for (const [bx, bz, bh] of bastions) {
      const bs = 9.5;
      stones.push(place(boxGeo(bs, bh, bs, 8, 8, stoneC), bx, bh / 2, bz, 0));
      stones.push(place(boxGeo(bs + 1.2, 1.0, bs + 1.2, 8, 8, stoneC), bx, bh + 0.5, bz, 0));
      this.col.add(new Convex(new THREE.Vector3(bx, bh / 2, bz), 0, boxPlanes(bs / 2, bh / 2, bs / 2), Math.hypot(bs, bh, bs) / 2, { surface: 'stone' }));
      this.obstacles.push({ x: bx, z: bz, r: 6.5, h: bh + 1 });
      this.cannonMounts.push(new THREE.Vector3(bx, bh + 1.0, bz));
    }

    // Isolate this seed so a change to the hamlets does not move the trees
    // or the established training courses inside the city.
    const village=mulberry32(94012);
    for(const [x,z,angle] of [[-49,514,.37],[34,460,-.67],[130,511,1.18],[-124,540,.51],[141,682,-.9],[-37,749,.21],[-87,624,.91],[51,670,.22]]) {
      const sec={houses:[],meshes:[]};
      this.houseSections.push(sec);
      for(let j=0;j<6;j++){
        const side=j<3?-1:1;
        const u=14*((j%3)-1),v=side*11;
        const ox=x+u*Math.cos(angle)+v*Math.sin(angle);
        const oz=z-u*Math.sin(angle)+v*Math.cos(angle);
        addBuilding(ox,oz,angle,9+village()*3,8+village()*2,7.6+Math.floor(village()*3)*3.2,{random:village});
      }
    }
    this.addBuilding=addBuilding;
    const facadeMat = new THREE.MeshStandardMaterial({
      map: t.facade.map, normalMap: t.facade.normalMap,
      vertexColors: true, roughness: 0.88,
    });
    facadeMat.normalScale.set(0.8, 0.8);
    glaze(facadeMat,this);
    const roofMat = new THREE.MeshStandardMaterial({ map: t.roof.map, normalMap: t.roof.normalMap, vertexColors: true, roughness: 0.75 });
    const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const stoneMat = this.wallMaterial();
    stoneMat.vertexColors = true;
    this.townMats = { walls: facadeMat, roofs: roofMat, trim: trimMat, stones: stoneMat };
    for(const mat of Object.values(this.townMats)){
      applyProbes(mat,this.shelter.probes);
      this.sunfield.receive(mat);
    }
    for (const [list, mat, shadow] of [[walls, facadeMat, true], [roofs, roofMat, true], [trim, trimMat, false], [stones, stoneMat, true]]) {
      const g = mergeGeometries(list);
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
    for (let i=0;i<this.houseSections.length;i++) {
      if((i&3)===0) await loader.part(.62+.31*i/this.houseSections.length);
      this.compileDistrict(this.houseSections[i],this.scene);
    }
    await loader.part(.96);
    this.buildProps();
  }

  compileDistrict(sec, parent, materials = this.townMats) {
      sec.center = new THREE.Vector3();
      for (const home of sec.houses) sec.center.add(_p.set(home.x, home.h/2, home.z));
      sec.center.divideScalar(sec.houses.length);
      sec.radius = Math.max(...sec.houses.map(h => sec.center.distanceTo(_p.set(h.x,h.h/2,h.z)))) + 14;
      compileSection(sec,materials,parent);
  }

  buildProps() {
    const rr = this.rng;
    const crateG = new THREE.BoxGeometry(1.2, 1.2, 1.2);
    const barrelG = new THREE.CylinderGeometry(0.5, 0.55, 1.2, 10);
    const crateM = new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: 0.9 });
    const barrelM = new THREE.MeshStandardMaterial({ color: '#6a4a30', roughness: 0.8 });
    const N = 220;
    const crates = new THREE.InstancedMesh(crateG, crateM, N);
    const barrels = new THREE.InstancedMesh(barrelG, barrelM, N);
    const m = new THREE.Matrix4();
    const yAxis = new THREE.Vector3(0, 1, 0);
    let ci = 0, bi = 0;
    for (let i = 0; i < N * 2; i++) {
      const r = 40 + rr() * 165;
      const a = rr() * Math.PI * 2;
      const x = r * Math.sin(a), z = r * Math.cos(a);
      if (Math.abs(x) < 11 && z > 0) continue;
      let ok = true;
      for (const o of this.obstacles) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 1) ** 2) { ok = false; break; }
      if (!ok) continue;
      _q.setFromAxisAngle(yAxis, rr() * 6);
      if (rr() < 0.5 && ci < N) { m.compose(_p.set(x, 0.6, z), _q, _s.set(1, 1, 1)); crates.setMatrixAt(ci++, m); }
      else if (bi < N) { m.compose(_p.set(x, 0.6, z), _q, _s.set(1, 1, 1)); barrels.setMatrixAt(bi++, m); }
    }
    crates.count = ci; barrels.count = bi;
    crates.receiveShadow = barrels.receiveShadow = true;
    this.scene.add(crates, barrels);

    this.street = new StreetVisibility();
    this.lanterns = new Lanterns(this);
    this.market = new Market(this);
  }

  addDepot(pos, name) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const crateM = new THREE.MeshStandardMaterial({ color: '#6f5235', roughness: 0.85 });
    const tankM = new THREE.MeshStandardMaterial({ color: '#8d969c', roughness: 0.35, metalness: 0.8 });
    const crateGeo = new THREE.BoxGeometry(1.4, 1.1, 1.0);
    const tankGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.3, 10);
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(crateGeo, crateM);
      c.position.set((i % 3) * 1.5 - 1.5, 0.55 + Math.floor(i / 3) * 1.1, Math.floor(i / 3) * 0.2);
      c.castShadow = true;
      g.add(c);
    }
    for (let i = 0; i < 6; i++) {
      const tnk = new THREE.Mesh(tankGeo, tankM);
      tnk.position.set(-1.8 + i * 0.5, 0.65, 1.3);
      tnk.castShadow = true;
      g.add(tnk);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 9, 8), tankM);
    pole.position.set(2.5, 4.5, -0.5);
    g.add(pole);
    const flagGeo = new THREE.PlaneGeometry(3.2, 2.0, 14, 6);
    flagGeo.translate(1.6, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({ map: TX.capeTexture(), side: THREE.DoubleSide, roughness: 0.9 });
    const tu = this.uniformsTime;
    flagMat.customProgramCacheKey = () => 'depot-flag-v1';
    flagMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = tu;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float k = position.x / 3.2;
          transformed.z += sin(position.x * 2.2 - uTime * 6.0) * 0.28 * k + sin(position.y*3.0 - uTime*4.0)*0.06*k;
          transformed.y += sin(position.x * 1.3 - uTime * 3.0) * 0.08 * k;`);
    };
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(2.5, 7.8, -0.5);
    g.add(flag);
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: tu },
      vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv;}',
      fragmentShader: 'varying vec2 vUv; varying float vD; uniform float uTime; void main(){ float om = 1.0 - vUv.y; float a = om * om * (0.3 + 0.1*sin(uTime*3.0 + vUv.y*20.0)) * smoothstep(3.0, 25.0, vD); gl_FragColor = vec4(vec3(0.35,1.0,0.6)*a, a);}',
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 60, 20, 1, true), beamMat);
    beam.position.set(0, 30, 0);
    g.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.6, 40), new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);
    mergeStaticMeshes(g,new Set([ring]));
    this.scene.add(g);
    this.depots.push({ pos: pos.clone(), name, radius: 6.5, group: g, ring });
  }

  buildHouseSection(sec) {
    for (const mesh of sec.meshes) mesh.userData.rebuild();
  }

  // Blocks occupy disjoint sectors. Retarget the existing two debris
  // materials when deploying, keeping the same instanced pools and shaders.
  matchDebris() {
    if (!this.chunkMats) return;
    const mill = this.airyard?.group.visible && this.airyard.materials;
    const { wall, roof, wood } = this.chunkMats;
    const paint = mill ? mill.walls : this.textures.facade;
    const tile = mill ? mill.roofs : this.textures.roof;
    wall.map = paint.map;
    wall.normalMap = paint.normalMap;
    roof.map = tile.map;
    roof.normalMap = tile.normalMap;
    roof.metalness = mill ? .58 : 0;
    roof.roughness = mill ? .56 : .8;
    wood.metalness = mill ? .44 : 0;
    wood.roughness = mill ? .58 : .9;
  }

  ensureChunkAssets() {
    if (this.chunkGeo) return;
    this.chunkGeo = debrisShapes();
    const t = this.textures;
    this.chunkMats = {
      wall: fractureSurface(new THREE.MeshStandardMaterial({ vertexColors: true, map: t.facade.map, normalMap: t.facade.normalMap, roughness: 0.9 })),
      roof: new THREE.MeshStandardMaterial({ vertexColors: true, map: t?.roof?.map || null, normalMap: t?.roof?.normalMap || null, roughness: 0.8 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      stone: new THREE.MeshStandardMaterial({ vertexColors: true, map: t?.stone?.map || null, normalMap: t?.stone?.normalMap || null, roughness: 0.92 }),
    };
    this.matchDebris();
    this.debris = new DebrisBatch(this.scene,this.chunkGeo,this.chunkMats,this.maxChunks);
  }

  spawnChunk(px, py, pz, sx, sy, sz, vx, vy, vz, rvx, rvy, rvz, kind = 'wall', yaw = 0, house = null) {
    this.ensureChunkAssets();
    let c = this.chunkPool.pop();
    if (!c && this.chunks.length >= this.maxChunks) {
      let recycleIdx = this.chunks.findIndex((it) => it.sleep);
      if (recycleIdx < 0) recycleIdx = 0;
      c = this.chunks.splice(recycleIdx, 1)[0];
    }
    if (!c) {
      const m = new THREE.Object3D();
      c = { m, v: new THREE.Vector3(), rv: new THREE.Vector3(), halfH: 0.5, sleep: false, age: 0, dustCd: 0 };
    }
    c.kind = kind;
    c.m.visible = true;
    c.m.position.set(px, py, pz);
    c.m.scale.set(sx, sy, sz);
    c.m.rotation.set((Math.random() - 0.5) * 0.25, yaw, (Math.random() - 0.5) * 0.25);
    c.v.set(vx, vy, vz);
    c.rv.set(rvx, rvy, rvz);
    c.halfH = Math.max(0.16, Math.min(sx, sy, sz) * 0.36);
    c.sleep = false;
    c.age = 0;
    c.dustCd = 0;
    dressChunk(c,house);
    this.chunks.push(c);
    return c;
  }

  spawnBreachDebris() {
    for (let i = 0; i < 18; i++) {
      const sx = 1.6 + Math.random() * 2.6;
      const sy = 1.2 + Math.random() * 2.0;
      const sz = 1.4 + Math.random() * 2.4;
      this.spawnChunk(
        (Math.random() - 0.5) * 28,
        8 + Math.random() * 34,
        WALL_R - 2 + Math.random() * 10,
        sx, sy, sz,
        (Math.random() - 0.5) * 18,
        4 + Math.random() * 12,
        -(12 + Math.random() * 22),
        (Math.random() - 0.5) * 3.5,
        (Math.random() - 0.5) * 3.5,
        (Math.random() - 0.5) * 3.5,
        'stone',
        Math.random() * 6,
      );
    }
  }

  damageHouse(h, impactPos, impulseDir, amount = 50) {
    if (!h || h.dead) return false;
    if (h.market) return this.market.damage(h, impactPos, impulseDir, amount);
    h.hp -= amount;
    const ix = impactPos ? impactPos.x : h.x;
    const iy = impactPos ? clamp(impactPos.y, 1.5, h.h) : h.h * 0.5;
    const iz = impactPos ? impactPos.z : h.z;
    const dx = impulseDir ? impulseDir.x : (h.x - ix);
    const dz = impulseDir ? impulseDir.z : (h.z - iz);
    const dl = Math.hypot(dx, dz) || 1;
    const ndx = dx / dl, ndz = dz / dl;

    if (h.hp > 0) {
      h.damaged = true;
      this.marks.place(h,ix,iy,iz);
      for (let i = 0; i < 4; i++) {
        const kind = i === 0 ? 'wood' : i === 1 ? 'stone' : 'wall';
        this.spawnChunk(
          ix + (Math.random() - 0.5) * 2.5,
          iy + (Math.random() - 0.5) * 2.0,
          iz + (Math.random() - 0.5) * 2.5,
          0.6 + Math.random() * 1.1,
          0.4 + Math.random() * 0.9,
          0.4 + Math.random() * 0.8,
          ndx * (5 + Math.random() * 9) + (Math.random() - 0.5) * 6,
          2 + Math.random() * 6,
          ndz * (5 + Math.random() * 9) + (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5,
          kind,
          h.yaw, h,
        );
      }
      if (this.gameRef) {
        this.gameRef.vfx.dust(_p.set(ix, iy, iz), 3.2, 7);
        this.gameRef.audio.structureCrack?.(_p.set(ix, iy, iz));
      }
      return false;
    }
    return this.collapseHouse(h, impactPos, impulseDir);
  }

  collapseHouse(h, impactPos = null, impulseDir = null) {
    if (!h || h.dead) return false;
    h.dead = true;
    this.shelter.invalidate(h);
    this.loadingLight.invalidate(h);
    if (h.x < -400 && this.routes.spire) this.routes.spire.dirty=true;
    else if (h.x>400) this.routes.airyard.dirty=true;
    else if (h.z>400) this.routes.waterworks.dirty=true;
    else this.routes.city.dirty=true;
    h.hp = 0;
    if (h.ob) h.ob.dead = true;
    this.gameRef?.onHouseCollapse?.(h);
    for (const c of h.cols) this.col.remove(c);
    this.marks.hide(h);
    if (this.dirtySections) this.dirtySections.add(h.sec);
    else this.buildHouseSection(h.sec);

    const cYaw = Math.cos(h.yaw), sYaw = Math.sin(h.yaw);
    const toW = (lx, lz) => [h.x + cYaw * lx + sYaw * lz, h.z - sYaw * lx + cYaw * lz];
    const ix = impactPos ? impactPos.x : h.x;
    const iz = impactPos ? impactPos.z : h.z;
    const pushX = impulseDir ? impulseDir.x : (h.x - ix);
    const pushZ = impulseDir ? impulseDir.z : (h.z - iz);
    const pushL = Math.hypot(pushX, pushZ) || 1;
    const bx = pushX / pushL, bz = pushZ / pushL;

    const iy = impactPos ? impactPos.y : h.h*.45;
    const launch = (lx, ly, lz, sx, sy, sz, kind, extraUp = 0, angle=0) => {
      const [wx, wz] = toW(lx, lz);
      let ox = wx - ix, oz = wz - iz;
      const ol = Math.hypot(ox, oz) || 1;
      const weight = 1/(1+Math.hypot(ol,ly-iy)*.098);
      ox /= ol; oz /= ol;
      const spd = (3.1 + Math.random()*8.6)*weight;
      const spin=(1.8+4.9*weight);
      const c=this.spawnChunk(
        wx, ly, wz, sx, sy, sz,
        ox*spd+bx*weight*9+(Math.random()-.5)*2,
        (extraUp+Math.random()*5.5)*weight - (kind==='wall' ? 2.85 : 1.21),
        oz*spd+bz*weight*9+(Math.random()-.5)*2,
        (Math.random()-.5)*spin,
        (Math.random()-.5)*spin,
        (Math.random()-.5)*spin,
        kind,h.yaw+angle,h
      );
      c.m.rotateZ((Math.random()-.5)*.5);
      return c;
    };

    const roofHeight=h.top-h.h;
    const slant=Math.atan2(roofHeight,.5*h.d);
    for(const side of [-1,1]) {
      for(let band=-1;band<=1;band++) {
        const tile=launch(band*h.w*.307, h.h+roofHeight*.52, side*h.d*.25,
          h.w*(.27+Math.random()*.16), .34, Math.hypot(h.d*.5,roofHeight), 'roof', 1.36);
        tile.m.rotateX(side*slant);
      }
      // Split each face along uneven courses. Side panels share the same
      // profile and texture orientation as the front and back walls.
      const levels=Math.max(2,Math.min(5,Math.round(h.h/4.3)));
      for(let band=0;band<levels;band++){
        const y=1.1+(h.h-1.1)*((band+.5+Math.random()*.18)/levels);
        const height=(h.h-1.1)/levels;
        for(const turn of [0,Math.PI/2]){
          const length=turn?h.d:h.w;
          const split=(Math.random()-.5)*.30;
          for(const dir of [-1,1]){
            const lengthPart=length*(.5-dir*split);
            const offset=dir*.5*(length-lengthPart);
            const panel=launch(turn?side*h.w*.479:offset,y,turn?offset:side*h.d*.479,
              lengthPart*(.72+Math.random()*.26),height*(.79+Math.random()*.27),.32+Math.random()*.26,'wall',.48,turn);
            if(side<0)panel.m.rotateY(Math.PI);
            if(Math.random()<.23)panel.m.rotateZ(Math.PI);
            panel.m.rotateX((Math.random()-.5)*.46);
            if(Math.abs(y-iy)<4)panel.rv.multiplyScalar(1.28);
          }
        }
      }
    }

    for (let i = 0; i < 4; i++) {
      const lx = (i % 2 ? 1 : -1) * h.w * 0.4;
      const lz = (i < 2 ? 1 : -1) * h.d * 0.4;
      launch(lx, h.h * (0.35 + (i % 2) * 0.35), lz, 0.55, Math.min(5.2, h.h * 0.48), 0.55, 'wood', 1.4);
    }

    for (let i = 0; i < 4; i++) {
      launch((Math.random() - 0.5) * h.w * 0.65, 1.0 + Math.random() * 1.4, (Math.random() - 0.5) * h.d * 0.65, 1.5 + Math.random() * 1.2, 1.0 + Math.random() * 0.8, 1.4 + Math.random() * 1.1, 'stone', 0.6);
    }

    if (this.gameRef) {
      const center = _p.set(h.x, h.h * 0.45, h.z);
      this.gameRef.vfx.wreck(h,ix,iy,iz,bx,bz);
      this.gameRef.audio.buildingCollapse?.(center);
      this.gameRef.onDistrictDamage?.(2.2);
    }
    return true;
  }

  destroyHouse(h, impactPos = null, impulseDir = null) {
    return this.collapseHouse(h, impactPos, impulseDir);
  }

  destroyNear(p, r, force = 150, impulseDir = null) {
    this.market.blast(p, r, force, impulseDir);
    let n = this.ramparts.blast(p,r,force);
    const dirty = this.dirtySections = new Set();
    for (const h of this.houses) {
      if (h.dead) continue;
      const dx = p.x - h.x, dz = p.z - h.z;
      const rr = Math.hypot(h.w, h.d) / 2 + r;
      if (dx*dx+dz*dz > rr*rr) continue;
      const dist = distanceToHouse(p,h);
      if (dist>r) continue;
      const falloff = 1 - .75 * dist / Math.max(.01,r);
      if (this.damageHouse(h,p,impulseDir,force*falloff)) n++;
    }
    this.dirtySections = null;
    for (const sec of dirty) this.buildHouseSection(sec);
    return n;
  }

  resetDestruction(damage = null) {
    const dirtySecs = new Set();
    let changed = this.ramparts.reset(damage);
    if (this.market.reset(damage)) changed = true;
    for (const h of this.houses) {
      if (!rewindBuilding(h, this, damage)) continue;
      this.loadingLight.invalidate(h);
      dirtySecs.add(h.sec);
      changed = true;
    }
    if (changed) {
      this.col.build();
      for(const map of Object.values(this.routes))map.rebuild();
      for (const sec of dirtySecs) this.buildHouseSection(sec);
    }
    this.shelter.flush();
    this.loadingLight.flush();
    this.marks.reset();
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.m.visible = false;
      this.chunkPool.push(c);
    }
    this.chunks.length = 0;
    this.debris.sync(this.chunks);
    this.setSealProgress(0, false);
  }

  buildForest() {
    const rr = this.rng;
    const t = this.textures;
    const trunks = [], canopies = [];
    const brown = new THREE.Color('#ffffff');
    const leafC = [new THREE.Color('#3d5a2a'), new THREE.Color('#4b6a30'), new THREE.Color('#36522a'), new THREE.Color('#56723a')];
    let placed = 0;
    for (let tries = 0; tries < 2000 && placed < 70; tries++) {
      const a = Math.PI + (rr() - 0.5) * 2.3;
      const r = TOWN_R + 26 + rr() * (WALL_R - TOWN_R - 50);
      const x = r * Math.sin(a), z = r * Math.cos(a);
      let ok = true;
      for (const o of this.obstacles) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 22) ** 2) { ok = false; break; }
      if (!ok) continue;
      placed++;
      const h = 72 + rr() * 30;
      const rad = 2.8 + rr() * 2.4;
      const tg = new THREE.CylinderGeometry(rad * 0.55, rad, h, 14, 8);
      const p = tg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const ang = Math.atan2(p.getX(i), p.getZ(i));
        const k = 1 + Math.sin(ang * 5 + y * 0.12) * 0.06 + Math.sin(ang * 3 - y * 0.05) * 0.05;
        p.setX(i, p.getX(i) * k + Math.sin(y * 0.04 + x) * 0.8);
        p.setZ(i, p.getZ(i) * k + Math.cos(y * 0.035 + z) * 0.8);
      }
      const uv = tg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * h / 10);
      tg.computeVertexNormals();
      trunks.push(place(colorize(tg, brown), x, h / 2, z, rr() * 6));
      for (let k = 0; k < 5; k++) {
        const ra = (k / 5) * Math.PI * 2 + rr();
        const rg = new THREE.CylinderGeometry(0.4, rad * 0.55, 10, 7);
        rg.translate(0, 5, 0);
        place(rg, x + Math.sin(ra) * rad * 0.6, 0, z + Math.cos(ra) * rad * 0.6, ra, 0, 0);
        trunks.push(colorize(rg, brown));
      }
      this.col.add(new VCylinder(x, z, rad * 0.85, 0, h, { surface: 'wood' }));
      this.obstacles.push({ x, z, r: rad + 1, h });
      const nb = 4 + Math.floor(rr() * 4);
      for (let b = 0; b < nb; b++) {
        const by = h * (0.38 + rr() * 0.42);
        const ba = rr() * Math.PI * 2;
        const len = 12 + rr() * 10;
        const up = 0.25 + rr() * 0.4;
        const dir = new THREE.Vector3(Math.sin(ba) * Math.cos(up), Math.sin(up), Math.cos(ba) * Math.cos(up));
        const br = 0.6 + rr() * 0.5;
        const bg = new THREE.CylinderGeometry(br * 0.4, br, len, 7, 1);
        bg.translate(0, len / 2, 0);
        _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        _m.compose(_p.set(x, by, z), _q, _s.set(1, 1, 1));
        bg.applyMatrix4(_m);
        trunks.push(colorize(bg, brown));
        const a3 = new THREE.Vector3(x, by, z).addScaledVector(dir, rad * 0.8);
        const b3 = new THREE.Vector3(x, by, z).addScaledVector(dir, len);
        this.col.add(new Capsule(a3, b3, br * 0.85, { surface: 'wood' }));
        const cg = new THREE.IcosahedronGeometry(6 + rr() * 4, 1);
        cg.scale(1.2, 0.7, 1.2);
        canopies.push(place(colorize(cg, leafC[Math.floor(rr() * 4)]), b3.x, b3.y + 2, b3.z, rr() * 6));
      }
      for (let k = 0; k < 5; k++) {
        const cg = new THREE.IcosahedronGeometry(9 + rr() * 6, 1);
        cg.scale(1.3, 0.75, 1.3);
        const ca = rr() * Math.PI * 2, cr = rr() * 9;
        canopies.push(place(colorize(cg, leafC[Math.floor(rr() * 4)]), x + Math.sin(ca) * cr, h - 4 + rr() * 10, z + Math.cos(ca) * cr, rr() * 6));
      }
    }
    const barkMat = new THREE.MeshStandardMaterial({ map: t.bark.map, normalMap: t.bark.normalMap, roughness: 0.95, vertexColors: true, color: '#c7b8a6' });
    barkMat.normalScale.set(.94, .92);
    this.canopyMat = this.leafMaterial();
    const chunked = (geos, mat, cast) => {
      const cells = new Map();
      for (const g of geos) {
        g.computeBoundingSphere();
        const c = g.boundingSphere.center, key = Math.floor(c.x / 90) + ':' + Math.floor(c.z / 90);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(g);
      }
      for (const list of cells.values()) {
        const m = new THREE.Mesh(mergeGeometries(list), mat);
        m.castShadow = cast; m.receiveShadow = true;
        this.scene.add(m);
      }
    };
    chunked(trunks, barkMat, true);
    for (const g of canopies) this.grove.crown(g);
    chunked(canopies, this.canopyMat, true);

    const fx = 0, fz = -280, fh = 26;
    const platMat = new THREE.MeshStandardMaterial({ map: t.bark.map, normalMap: t.bark.normalMap, vertexColors: true, roughness: 0.82 });
    const platTop = boxGeo(14, 1.4, 14, 3, 3, new THREE.Color('#8a6a48'));
    const plat = new THREE.Mesh(platTop, platMat);
    plat.position.set(fx, fh, fz);
    plat.castShadow = plat.receiveShadow = true;
    this.scene.add(plat);
    const railMat = new THREE.MeshStandardMaterial({ map: t.bark.map, vertexColors: true, roughness: 0.85, color: '#a88a68' });
    const railParts = [];
    for (const [rx, rz, rw, rd] of [[0, 6.8, 14, 0.3], [0, -6.8, 14, 0.3], [6.8, 0, 0.3, 14], [-6.8, 0, 0.3, 14]]) {
      railParts.push(place(boxGeo(rw, 0.18, rd, 2, 1, new THREE.Color('#6a4c30')), fx + rx, fh + 1.75, fz + rz, 0));
      const posts = Math.round((rw + rd) / 2.8);
      for (let pi = 0; pi <= posts; pi++) {
        const f = pi / posts - 0.5;
        railParts.push(place(boxGeo(0.22, 1.1, 0.22, 1, 1, new THREE.Color('#5a402c')), fx + rx + (rw > rd ? f * rw : 0), fh + 1.15, fz + rz + (rd > rw ? f * rd : 0), 0));
      }
    }
    const railing = new THREE.Mesh(mergeGeometries(railParts), railMat);
    railing.castShadow = railing.receiveShadow = true;
    this.scene.add(railing);
    for (const [lx, lz] of [[6.2, 6.2], [-6.2, 6.2], [6.2, -6.2], [-6.2, -6.2]]) {
      const leg = new THREE.Mesh(boxGeo(0.65, fh, 0.65, 2, 6, new THREE.Color('#4e3826')), platMat);
      leg.position.set(fx + lx, fh / 2 - 0.5, fz + lz);
      leg.castShadow = leg.receiveShadow = true;
      this.scene.add(leg);
    }
    this.col.add(new Convex(new THREE.Vector3(fx, fh, fz), 0, boxPlanes(7, 0.7, 7), 10, { surface: 'wood' }));
    this.addDepot(new THREE.Vector3(fx - 3.5, fh + 0.7, fz - 2), 'CANOPY OUTPOST');
    this.forestSpawn = new THREE.Vector3(fx + 3, fh + 2.2, fz + 2);
  }

  leafMaterial() {
    const t = this.textures.leaf;
    const mat = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: 0.85 });
    mat.normalScale.set(.7, .7);
    const tu = this.uniformsTime;
    mat.customProgramCacheKey = () => 'leaf-sway-v1';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = tu;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp0 = modelMatrix * vec4(position,1.0);
          float sw = sin(uTime*1.3 + wp0.x*0.05 + wp0.z*0.04) * 0.5 + sin(uTime*2.7 + wp0.y*0.3)*0.2;
          transformed.x += sw * 0.6; transformed.z += sw * 0.4;
          transformed += normal * (sin(wp0.x*0.9)*sin(wp0.y*1.1)*sin(wp0.z*0.8)) * .36;`);
      sh.fragmentShader = nearFade(sh.fragmentShader).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.32, 0.4, 0.18);`);
    };
    return mat;
  }

  buildCountryside() {
    const rr = this.rng;
    const t = this.textures;
    const walls = [], roofs = [], hay = [], trunks = [], canopies = [];
    const white = new THREE.Color('#ffffff');
    const hayC = new THREE.Color('#c9a95a');
    const leafVs = ['#3d5a2a', '#4b6a30', '#36522a', '#56723a', '#5d7a34', '#2f4a26'].map((c) => new THREE.Color(c));
    let n = 0;
    for (let tries = 0; tries < 900 && n < 60; tries++) {
      const a = (rr() - 0.5) * 3.6;
      const r = TOWN_R + 20 + rr() * (WALL_R - TOWN_R - 40);
      const x = r * Math.sin(a), z = r * Math.cos(a);
      if (Math.abs(a) < 0.14) continue;
      let ok = true;
      for (const o of this.obstacles) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 16) ** 2) { ok = false; break; }
      if (!ok) continue;
      n++;
      const k = rr();
      if (k < 0.35) {
        const w = 9 + rr() * 5, d = 8 + rr() * 3, h = 5 + rr() * 3;
        const yaw = rr() * Math.PI;
        walls.push(place(boxGeo(w, h, d, 8, 6.4, PLASTER[Math.floor(rr() * PLASTER.length)]), x, h / 2, z, yaw));
        const rh = d * 0.5;
        roofs.push(place(roofGeo(w, rh, d, 0.6, ROOFC[Math.floor(rr() * ROOFC.length)]), x, h, z, yaw));
        walls.push(place(gableGeo(w, rh, d, PLASTER[0]), x, h, z, yaw));
        this.col.add(new Convex(new THREE.Vector3(x, h / 2, z), yaw, boxPlanes(w / 2, h / 2, d / 2), Math.hypot(w, h, d) / 2, { surface: 'wood' }));
        this.col.add(new Convex(new THREE.Vector3(x, h, z), yaw, prismPlanes(w / 2 + 0.3, rh, d / 2 + 0.3), Math.hypot(w, rh, d) / 2 + 1, { surface: 'roof' }));
        this.obstacles.push({ x, z, r: w * 0.55, h: h + rh });
      } else if (k < 0.65) {
        for (let j = 0; j < 4; j++) {
          const hg = new THREE.ConeGeometry(1.8, 3.2, 8);
          hg.translate(0, 1.6, 0);
          hay.push(place(colorize(hg, hayC), x + (rr() - 0.5) * 12, 0, z + (rr() - 0.5) * 12, rr() * 6));
        }
      } else {
        const h = 9 + rr() * 7;
        const lean = (rr() - 0.5) * 0.14;
        const tg = new THREE.CylinderGeometry(0.35 + rr() * 0.15, 0.65 + rr() * 0.25, h, 8);
        tg.translate(0, h / 2, 0);
        const uv = tg.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h / 8);
        trunks.push(place(colorize(tg, white), x, 0, z, rr() * 6, lean, (rr() - 0.5) * 0.1));
        const leafV = leafVs[Math.floor(rr() * leafVs.length)];
        const blobs = 2 + Math.floor(rr() * 3);
        for (let b = 0; b < blobs; b++) {
          const br = 3.2 + rr() * 3.2;
          const cg = new THREE.IcosahedronGeometry(br, 1);
          cg.scale(1 + rr() * 0.5, 0.62 + rr() * 0.4, 1 + rr() * 0.5);
          const bx = x + (rr() - 0.5) * 4.5, bz = z + (rr() - 0.5) * 4.5;
          const by = h - 1 + rr() * 3.5 + (b === 0 ? 1.5 : 0);
          canopies.push(place(colorize(cg, leafV), bx, by, bz, rr() * 6));
        }
        this.col.add(new VCylinder(x, z, 0.6, 0, h, { surface: 'wood' }));
      }
    }
    {
      const a = 0.9, r = 290;
      const x = r * Math.sin(a), z = r * Math.cos(a);
      const tg = new THREE.CylinderGeometry(4, 6, 22, 12);
      tg.translate(0, 11, 0);
      walls.push(place(colorize(tg, PLASTER[2]), x, 0, z, 0));
      const rg = new THREE.ConeGeometry(4.8, 6, 12);
      rg.translate(0, 25, 0);
      roofs.push(place(colorize(rg, ROOFC[4]), x, 0, z, 0));
      this.col.add(new VCylinder(x, z, 5, 0, 22, { surface: 'stone' }));
      this.obstacles.push({ x, z, r: 7, h: 28 });
      const blades = new THREE.Group();
      const bm = new THREE.MeshStandardMaterial({ color: '#7a6248', roughness: 0.9 });
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 14, 0.3), bm);
        b.position.y = 7.5;
        const holder = new THREE.Group();
        holder.rotation.z = (i * Math.PI) / 2;
        holder.add(b);
        blades.add(holder);
      }
      blades.position.set(x - Math.sin(a) * 5.2, 21, z - Math.cos(a) * 5.2);
      blades.rotation.y = a;
      this.scene.add(blades);
      this.windmill = blades;
    }
    const facadeMat = new THREE.MeshStandardMaterial({ map: t.facade.map, normalMap: t.facade.normalMap, vertexColors: true, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ map: t.roof.map, normalMap: t.roof.normalMap, vertexColors: true, roughness: 0.75 });
    const hayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: t.grass.map });
    const barkMat = new THREE.MeshStandardMaterial({ map: t.bark.map, normalMap: t.bark.normalMap, vertexColors: true, roughness: 0.95 });
    for (const g of canopies) this.grove.crown(g);
    for (const [list, mat, cast] of [[walls, facadeMat, true], [roofs, roofMat, true], [hay, hayMat, false], [trunks, barkMat, true], [canopies, this.canopyMat, true]]) {
      if (!list.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = cast; mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = TOWN_R + 40 + (i % 3) * 30;
      this.titanSpawns.push(new THREE.Vector3(r * Math.sin(a), 0, r * Math.cos(a)));
    }
  }

  buildMountains() {
    const parts = [ridge(0), ridge(1)];
    const mat = alpineMaterial(this);
    const mesh = new THREE.Mesh(mergeGeometries(parts), mat);
    this.scene.add(mesh);
    this.mtnMat = mat;
    if (this.atmosphere) this.applyAtmosphere(this.atmosphere);
  }

  nearestDepot(p) {
    let best = null, bd = Infinity;
    for (const d of this.depots) {
      if (!inSector(d.pos,this.gameRef?.arena)) continue;
      const dd = d.pos.distanceTo(p);
      if (dd < bd) { bd = dd; best = d; }
    }
    return { depot: best, dist: bd };
  }

  update(dt) {
    this.shelter.flush();
    this.loadingLight.flush();
    if(this.navigation.dirty)this.navigation.rebuild();
    this.time += dt;
    this.uniformsTime.value = this.time;
    this.advanceWeather(dt);
    if (this.windmill) this.windmill.rotation.z += dt * 0.4;
    for (const d of this.depots) {
      d.ring.scale.setScalar(1 + Math.sin(this.time * 3) * 0.05);
    }
    this.weatherFX.update(this, this.gameRef);
    if (dt > 0 && this.chunks.length) {
      let moving = false;
      for (let i = 0; i < this.chunks.length; i++) {
        const c = this.chunks[i];
        if (c.sleep) continue;
        moving = true;
        const speed = stepDebris(c, dt, this.col);
        if (speed > 5.5 && c.dustCd <= 0 && this.gameRef) {
          c.dustCd = .25;
          this.gameRef.vfx.dust(c.m.position, clamp(speed*.25,1.5,4.5), 4);
        }
      }
      if (moving) this.debris.sync(this.chunks);
    }
  }
}
