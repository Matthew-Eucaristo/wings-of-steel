import * as T from 'three';
import { mulberry32 } from '../random.js';

// A single mesh for both overflows, foam rafts and spray. Each strip is
// parametrised by fall time so highlights accelerate with the water.
export function spillways(world, trim) {
  const position = [],
    uv = [],
    face = [],
    indices = [];
  function patch(count, rows, kind, place) {
    const offset = face.length;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= count; i++) {
        const u = i / count,
          v = j / rows,
          a = offset + j * (count + 1) + i;
        position.push(...place(u * 2 - 1, v));
        uv.push(u, v);
        face.push(kind);
        if (i < count && j < rows) indices.push(a, a + 1, a + count + 1, a + 1, a + count + 2, a + count + 1);
      }
  }
  for (const x of [-18, 18]) {
    // Bronze sluice screen, lintel and flanking brackets.
    trim.box(x, 40.8, 573.13, 4.76, 1.31, 0.21, 0x342923);
    trim.box(x, 41.56, 573.07, 5.61, 0.29, 0.45, 0xd9b486);
    trim.box(x, 40.13, 572.98, 5.26, 0.21, 0.67, 0x756049);
    for (let i = -4; i <= 4; i++) trim.box(x + i * 0.545, 40.91, 573, 0.092, 1.1, 0.21, 0x9a6540);
    for (const s of [-1, 1]) {
      trim.box(x + s * 2.52, 40.44, 573.03, 0.574, 2.12, 0.71, 0xad8d62);
      trim.box(x + s * 2.52, 39.45, 573.35, 0.434, 0.46, 0.92, 0x624a39);
    }
    patch(18, 22, 0, (side, t) => [
      x + side * (2.136 + 0.95 * t * t),
      40.77 - 40.78 * t * t,
      573.04 - 2.46 * t - 0.21 * Math.cos(1.57 * side),
    ]);
    patch(1, 1, 1, (s, t) => [x + s * 6.71, 0.098, 570.62 + (t - 0.5) * 4.06]);
    for (const s of [-1, 1])
      patch(1, 1, 2, (u, v) => [x + u * 5.37, 0.15 + v * 5.14, 570.63 + s * (0.38 + v * 1.67) + s * u * 0.37]);
  }
  const geo = new T.BufferGeometry();
  for (const [name, data, n] of [
    ['position', position, 3],
    ['uv', uv, 2],
    ['layer', face, 1],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, n));
  geo.setIndex(indices);
  const shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      clock: world.uniformsTime,
      sky: { value: world.hemi.color },
      direct: { value: world.sun.color },
    },
    vertexShader: `
    uniform float clock;
    attribute float layer;
    varying vec2 st;
    varying float part,seed;
    varying vec3 place;
    void main(){
      st=uv;
      part=layer;
      seed=sign(position.x)*3.;
      vec3 p=position;
      if(layer<.5) {
        p.z+=uv.y*.17*sin(uv.x*18.+uv.y*28.-clock*7.);
        p.x+=uv.y*uv.y*.22*sin(uv.y*14.-clock*5.);
      }
      place=p;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    uniform float clock;
    uniform vec3 sky,direct;
    varying vec3 place;
    varying vec2 st;
    varying float part,seed;
    float hash(vec2 p){
      vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
      a+=dot(a,a.yzx+19.19);
      return fract((a.x+a.y)*a.z);
    }
    float foam(vec2 p) {
      vec2 a=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),f.x),f.y);
    }
    void main(){
      float age=clock*.418+seed;
      float edge=abs(2.*st.x-1.);
      float v=st.y;
      vec3 light=.31*sky+.54*direct+vec3(.08,.164,.185);
      vec3 color=light;
      float a=0.;
      if(part<.5){
        float ripple=foam(vec2(st.x*9.,v*11.-age*9.));
        vec2 p=vec2(st.x*38.+ripple*1.63,(v-age)*15.);
        float ribbon=foam(p);
        float silk=foam(p*vec2(2.,2.7)-vec2(.4,age*3.));
        float white=.52*ribbon+.27*silk+.21*ripple;
        float fade=1.-smoothstep(.82,1.,edge+.18*(ripple-.5));
        a=fade*mix(.89,.62,v)*smoothstep(.06,.39,white);
        color*=mix(vec3(.054,.36,.4),vec3(1.15,1.27,1.23),smoothstep(.23,.83,white+.12*v));
        color+=light*.29*smoothstep(.73,.91,silk);
      } else if(part<1.5){
        vec2 delta=(st-.5)*2.;
        float d=length(delta);
        float n=foam(delta*12.-age);
        float ring=1.-abs(2.*fract(3.*d-age*2.+n*.28)-1.);
        a=(1.-smoothstep(.4,1.,d))*(.44*n+.62*ring+.5);
        color*=.6+.6*n;
      } else {
        float mist=foam(vec2(st.x*6.+age,v*4.-age*1.6));
        a=(1.-smoothstep(.14,.96,length(vec2(edge,v))))*mist*.61;
      }
      gl_FragColor=vec4(color,clamp(a,0.,1.)*(1.-smoothstep(218.,370.,distance(cameraPosition,place))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geo, shader);
  mesh.name = 'Twin overflows';
  return mesh;
}

// Leave the towpaths and pools clear. Separate seed so the planting never
// changes the locations of the hookable trunks or the houses.
export function meadow() {
  const rnd = mulberry32(581996),
    flowers = [];
  for (let i = 0; i < 342; i++) {
    const a = rnd() * Math.PI * 2,
      r = 52 + 148 * rnd(),
      cx = r * Math.cos(a),
      cz = 604 + r * Math.sin(a);
    const flower = rnd() < 0.52 ? 2 : 3;
    for (let j = 0; j < 24; j++) {
      const x = cx + (rnd() - rnd()) * 14,
        z = cz + (rnd() - rnd()) * 14;
      if (
        z < 425 ||
        Math.abs(Math.hypot(x, z - 604) - 115) < 5 ||
        Math.abs(z - 573) < 5 ||
        Math.abs(x - 5 + Math.sin((z - 604) * 0.03) * 9) < 5
      )
        continue;
      if ((Math.abs(x) < 44 && Math.abs(z - 578) < 12) || (Math.abs(x + 112) < 11 && Math.abs(z - 668) < 53))
        continue;
      const dx = x - 64,
        dz = z - 701;
      if (Math.abs(0.943 * dx - 0.333 * dz) < 43 && Math.abs(0.333 * dx + 0.943 * dz) < 12) continue;
      flowers.push({
        x,
        z,
        angle: rnd() * 6.283,
        size: 0.45 + rnd() * 0.71,
        kind: j < 3 ? 0 : rnd() < 0.27 ? flower : 1,
      });
    }
  }
  return flowers;
}
