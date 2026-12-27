import { polarLights, snowField } from './bell/winter.js';
import { trackShader } from './forest/tracks.js';
import { floorFunctions } from './forest/duff.js';
import { shelterGLSL } from './shelter.js';
import { asset } from './assets.js';
import * as THREE from 'three';
import { mulberry32 } from './util.js';

// Preserve the physical sun and PMREM lighting. A panorama replaces the
// separate billboard clouds and is blended across the longitude seam.
export function paintSky(world) {
  // Keep the live sky shader separate from the source used for reflections.
  const sky = world.sky.material;
  sky.needsUpdate = true;
  const map = new THREE.TextureLoader().load(asset('sky.webp'), () => {
    sky.uniforms.cloudMix.value = 1;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  sky.uniforms.cloudMap = { value: map };
  sky.uniforms.cloudMix = { value: 0 };
  sky.uniforms.winter = world.winter;
  sky.uniforms.storm = world.overcast;
  sky.uniforms.nightMix = world.moonlight;
  sky.uniforms.skyOffset = world.skyOffset;
  sky.uniforms.skyTime = world.uniformsTime;
  sky.fragmentShader =
    `
    uniform sampler2D cloudMap;
    uniform float storm, skyTime, cloudMix, nightMix, skyOffset;
    ${polarLights}
    float starHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
    vec3 moonSky(vec3 d, float md) {
      vec3 col=mix(vec3(.10,.14,.19),vec3(.012,.02,.045),smoothstep(-.02,.55,d.y));
      float h=starHash(floor(d*224.));
      vec3 delta=fract(d*224.)-.5;
      float star=smoothstep(.992,1.,h)*(1.-smoothstep(.04,.41,length(delta)))*smoothstep(.01,.2,d.y);
      float tw=.6+.4*sin(skyTime*(1.5+h*4.)+h*40.);
      col+=vec3(.9,.95,1.)*star*tw*1.72;
      col+=vec3(.95,.97,1.)*smoothstep(.99955,.99985,md)*2.4;
      col+=vec3(.55,.62,.8)*pow(max(md,0.),60.)*.35;
      col+=vec3(.3,.38,.55)*pow(max(md,0.),8.)*.1;
      return col;
    }
    ` +
    sky.fragmentShader.replace(
      'gl_FragColor = vec4( retColor, 1.0 );',
      `
      float u = fract(uv.x + skyOffset);
      float v = .516 + (.5 - uv.y) * 1.34;
      vec3 clouds = texture2D(cloudMap,vec2(u,v)).rgb;
      float seam = smoothstep(.436,.5,abs(u-.5));
      clouds = mix(clouds,texture2D(cloudMap,vec2(1.-u,v)).rgb,seam*.5);
      float haze = 1.-smoothstep(.02,.3,direction.y);
      vec3 dusk = clouds * (1.16 + .28 * haze);
      vec3 rain = vec3(.5,.64,.79) * (.08 + .44 * dot(clouds, vec3(.3,.6,.1)));
      vec3 skyColor = mix(dusk,rain,storm);
      float blend = cloudMix * (1.-smoothstep(.85,1.,direction.y)) * (1.-.6*smoothstep(.957,1.,cosTheta));
      vec3 dayColor=mix(retColor,skyColor,blend*.87);
      if(nightMix>0.) dayColor=mix(dayColor,moonSky(direction,cosTheta),nightMix);
      if(winter>.5) dayColor=aurora(direction,dayColor,clouds);
      gl_FragColor=vec4(dayColor,1.);
    `,
    );
}

function precipitation(random, time, rainfall) {
  const count = 4600;
  const positions = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = random() * 56,
      y = random() * 36,
      z = random() * 56;
    positions.set([x, y, z, x, y, z], i * 6);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, rainfall, uShelter: { value: null } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time,rainfall;
      ${shelterGLSL}
      varying float alpha;
      void main() {
        float end = float(gl_VertexID % 2);
        vec3 wind = vec3(3.6+sin(time*.8),-27.,1.7);
        vec3 halfBox = vec3(28.,18.,28.);
        vec3 d = mod(position+vec3(time*3.6,time*wind.y,time*1.7)-cameraPosition+halfBox,2.*halfBox)-halfBox;
        alpha = (.14 + .14 * end) * (1.-smoothstep(10.,27.,length(d))) * smoothstep(.5,2.,length(d));
        vec3 q = cameraPosition + d + wind * (end*.029);
        float roof = textureLod(uShelter,shelterUV(q.xz),0.).g*127.5;
        alpha *= smoothstep(roof-.2,roof+.3,q.y)*rainfall;
        gl_Position = projectionMatrix*viewMatrix*vec4(q,1.);
      }`,
    fragmentShader: `varying float alpha; void main(){gl_FragColor=vec4(.63,.8,1.,alpha);}`,
  });
  const rain = new THREE.LineSegments(geom, mat);
  rain.frustumCulled = false;
  return rain;
}

// Place blades on a wrapping grid in world space. Only the outer edge
// recycles, under a smooth height fade, with no per-frame instance uploads.
function meadow(random, time, wet, world) {
  const g = new THREE.InstancedBufferGeometry();
  // A tuft is a bent centre blade plus four leaner leaves. World-space
  // wrapping gives a fixed memory cost regardless of the playable area.
  const blades = [
    -0.037, 0, 0, 0.037, 0, 0, 0.014, 0.62, 0.035, -0.014, 0.62, 0.035, 0, 1, 0.145, -0.095, 0, 0.02, -0.01, 0,
    0.02, -0.27, 0.78, 0.09, 0.01, 0, -0.06, 0.09, 0, -0.06, 0.24, 0.67, -0.15, 0.02, 0, -0.09, 0.02, 0, -0.01,
    0.13, 0.82, -0.32, -0.035, 0, 0.01, -0.035, 0, 0.085, -0.087, 0.69, 0.24,
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  const count = 36000,
    seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++)
    seeds.set([random() * 76, random() * 76, random() * 6.28, 0.15 + random() * 0.48], i * 4);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { time, wet, harness:{value:new THREE.Vector3()}, uTracks:{value:world.tracks.texture},uTrails:{value:world.trails.texture}, uShelter: { value: null }, light: { value: new THREE.Color() } },
    vertexShader: `
      ${shelterGLSL}
      ${floorFunctions}
      ${trackShader}
      uniform vec3 harness;
      attribute vec4 seed;
      uniform float time, wet;
      uniform vec3 light;
      varying vec3 tint;
      void main() {
        vec2 delta = mod(seed.xy-cameraPosition.xz+38.,76.)-38.;
        vec2 xz = delta+cameraPosition.xz;
        float r = length(xz);
        bool outer = distance(xz,vec2(0.,604.)) < 230. && xz.y>401.;
        vec2 yard=xz-vec2(665.,0.);
        float depotR=length(yard);
        bool verge=depotR>167. && depotR<426. && (abs(yard.x)>26.||depotR>227.);
        outer=outer||verge;
        bool pool = (abs(xz.y-578.)<11. && abs(xz.x)<42.) || (abs(xz.x+112.)<9. && abs(xz.y-668.)<51.) || length(xz-vec2(64.,701.))<42.;
        if((!outer && (r<213. || r>375. || (xz.y>0. && abs(xz.x)<14.))) || (outer && pool)){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 shade = textureLod(uShelter,shelterUV(xz),0.).rg;
        vec2 aq = xz - vec2(0.,604.);
        float road = min(abs(length(aq)-115.),min(abs(aq.y+31.),abs(aq.x-5.+sin(aq.y*.03)*9.)));
        float wear = verge ? smoothstep(.8,4.2,abs(abs(depotR-324.)-13.4)) : outer ? smoothstep(1.65,5.1,road) : 1.;
        float gust = sin(xz.x*.35)*cos(xz.y*.62);
        float grove=groveFade(xz);
        if(grove>.0){
          float pressure=textureLod(uTracks,trackUV(xz),0.).r;
          wear*=mix(1.,smoothstep(1.39,3.4,groundData(xz).x+.65*gust)*(1.-pressure*.94),grove);
        }
        if(shade.g>.01 || wear<.01){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float h = seed.w * (1.-smoothstep(21.,37.,length(delta))) * (.83+.5*gust);
        vec3 p = position;
        p.xz *= seed.w*1.44;
        p.xz = mat2(cos(seed.z),sin(seed.z),-sin(seed.z),cos(seed.z))*p.xz;
        p.x += p.y*p.y*.12*(.36+wet+sin(time*2.5+xz.x*.64+xz.y*.41));
        vec2 brush=xz-harness.xz;
        float force=(1.-smoothstep(.02,1.62,dot(brush,brush)))*(1.-smoothstep(.78,2.5,harness.y));
        p.xz+=force*p.y*p.y*brush*.64;
        p.y *= h * wear * (1.-force*.83);
        float slope = mix(.55,1.,smoothstep(-209.,-178.,xz.y));
        vec3 tip = mix(vec3(.097,.35,.032),vec3(.22,.44,.08),seed.w+gust*.43);
        tint = mix(vec3(.032,.089,.012),tip,position.y)*light*vec3(.85,1.18,1.)*slope*(.69+gust*.2+seed.w*.3);
        tint *= 1.-.76*shade.r;
        tint+=vec3(.083,.117,.026)*grove*(.48+1.12*position.y)*(.35+.76*light.r)*(.78+.39*gust);
        tint*=mix(vec3(1.),vec3(1.23,.84,1.44),grove);
        if(verge)tint*=.65+.35*smoothstep(1.,16.,abs(depotR-324.));
        gl_Position=projectionMatrix*viewMatrix*vec4(p+vec3(xz.x,0.,xz.y),1.);
      }`,
    fragmentShader: `varying vec3 tint; void main(){gl_FragColor=vec4(tint,1.);}`,
  });
  const grass = new THREE.Mesh(g, mat);
  grass.frustumCulled = false;
  return grass;
}

export class Weather {
  constructor(world) {
    const random = mulberry32(4511);
    this.rain = precipitation(random, world.uniformsTime, world.rainfall);
    this.fill = new THREE.Color();
    this.grass = meadow(random, world.uniformsTime, world.wet,world);
    for (const mesh of [this.rain, this.grass]) mesh.material.uniforms.uShelter.value = world.shelter.texture;
    world.scene.add(this.rain, this.grass);
    this.rain.visible = this.grass.visible = false;
  }
  update(world, game) {
    if (!game) return;
    const p = game.cam.camera.position;
    const density = [0.25, 0.62, 1][game.quality];
    this.rain.visible = world.rainfall.value > 0.003 && !game.cam.customizing;
    this.rain.geometry.setDrawRange(0, 2 * Math.floor(4600 * density));
    const snow = world.winter.value > 0 && !game.cam.customizing;
    if (snow) {
      const flakes = this.snow ??= snowField(world);
      flakes.geometry.setDrawRange(0, Math.floor(8400 * density));
      flakes.material.uniforms.pixels.value = world.renderer.domElement.height;
    }
    if (this.snow) this.snow.visible = snow;
    this.grass.visible = !snow && game.prefs.foliage && Math.hypot(p.x, p.z) > 172 && p.y < 42;
    this.grass.geometry.instanceCount = Math.floor(36000 * density);
    this.grass.material.uniforms.harness.value.copy(game.player.pos);
    const light = this.grass.material.uniforms.light.value;
    light.copy(world.sun.color).multiplyScalar(world.sun.intensity * 0.18);
    light.add(this.fill.copy(world.hemi.color).multiplyScalar(0.36));
  }
}
