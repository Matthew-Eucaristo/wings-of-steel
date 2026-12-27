import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { shelterGLSL } from '../shelter.js';
import { mulberry32 } from '../util.js';
import { SPIRE } from '../field.js';

// Integrate a folded ribbon of light. Directions are evaluated on the unit
// sphere, so the glow runs uninterrupted across the panorama seam.
export const polarLights = `
uniform float winter;
vec3 aurora(vec3 d, vec3 sky, vec3 clouds) {
  float y = max(0.,d.y);
  float t = skyTime*.12;
  float w = d.x + .27*d.z;
  vec3 color = mix(sky*vec3(.62,.92,1.35),vec3(.13,.29,.43),.79*(1.-smoothstep(.0,.42,y)));
  color += vec3(.14,.06,.04)*exp(-12.*y);
  if(y>.045) {
    float fold = sin(4.7*w+t*.53+d.z)*.11 + sin(9.*d.z+7.*w-t*.4)*.054;
    float along = 4.5*w+fold+.28*d.z;
    float pleat = .014*sin(along*7.+1.7*t) + .004*sin(along*15.-t);
    float glint = .5+.29*sin(29.*along-1.85*t)+.185*sin(88.*along+t);
    float strength = .51+.15*sin(along*6.+t)+.21*cos(4.*along-.7*t)+.24*glint;
    vec3 veil=vec3(0.);
    for(int i=0;i<4;++i) {
      float b = float(i)*.019;
      float h = y-(.32+fold+pleat+b);
      float a = smoothstep(-.027,.025,h)*exp(-max(0.,h)*8.);
      veil += a*mix(vec3(.024,.44,.29),vec3(.225,.084,.37),smoothstep(.025,.195,h));
    }
    float h2=y-(.62-.79*fold+.073*d.x+.02*glint);
    veil += vec3(.075,.16,.34)*smoothstep(-.12,0.,h2)*exp(-abs(h2)*7.);
    color += veil * strength * (.76+.45*sin(2.8*w+.29*t)) * smoothstep(.047,.152,y);
  }
  float density = (1.-smoothstep(.03,.52,y))*smoothstep(.08,.71,clouds.g);
  color = mix(color,vec3(.15,.224,.315)*(.58+clouds.b),.6*density);
  return color;
}
`;

// A toroidal cluster around the eye keeps snow density invariant during a
// fast dive. The atlas includes collapsed roofs on the next terrain flush.
export function snowField(world) {
  const count = 8400,
    rng = mulberry32(710232);
  const geo = new BufferGeometry();
  const p = Float32Array.from({ length: count * 3 }, () => rng() * 64);
  geo.setAttribute('position', new BufferAttribute(p, 3));
  const mat = new ShaderMaterial({
    uniforms: {
      uShelter: { value: world.shelter.texture },
      clock: world.uniformsTime,
      pixels: { value: 600 },
    },
    depthWrite: false,
    transparent: true,
    vertexShader: `
      ${shelterGLSL}
      uniform float clock, pixels;
      varying float alpha;
      void main(){
        float k = fract(.061*position.x+.568*position.z+.235*position.y);
        float t = clock*(.68+.43*k)+position.y;
        vec3 drift=vec3(clock*2.95+.52*sin(t*2.37)+1.21*sin(.67*t),
          -clock*(1.49+2.46*k)+.26*sin(t), clock*1.29+.87*cos(t));
        vec3 d=mod(position+drift-cameraPosition+32.,64.)-32.;
        vec3 q=cameraPosition+d;
        float dist=length(d);
        float roof=textureLod(uShelter,shelterUV(q.xz),0.).g*127.5;
        alpha = (.53+.33*k)*smoothstep(1.7,5.3,dist)*(1.-smoothstep(16.,32.,dist))*smoothstep(roof,roof+.36,q.y);
        float radius = (.019+.031*k)*pixels*projectionMatrix[1].y/max(1.,dist);
        gl_PointSize=clamp(radius,1.12,10.);
        gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(.84,.93,1.,alpha*(1.-smoothstep(.05,.26,dot(p,p))));
      }`,
  });
  const flakes = new Points(geo, mat);
  flakes.frustumCulled = false;
  world.scene.add(flakes);
  return flakes;
}

// Eight radial processional streets and a brass inlay in the worn pave.
// The same material renders the central square and windblown outer banks.
export const frost = `
  if(winter>.5){
    vec2 v = vWPos.xz - vec2(${SPIRE.x}.0, ${SPIRE.z}.0);
    float r = length(v);
    float a = atan(v.x,v.y);
    float radials = abs(sin(4.*a))*r*.25;
    float lanes = min(radials, abs(r-97.));
    float chips=fbm2(v*.4+.5)+.38*cob.r;
    float terrace = 1.-smoothstep(213.,245.,r+macro*13.);
    tm=max(tm,terrace);
    float gutter = smoothstep(2.3,4.35,lanes+macro*1.5);
    float ice = smoothstep(.37,.77, .26*macro+.37*chips+.23*gutter+.18*curb);
    float track = abs(r-41.);
    float antiAlias = clamp(fwidth(r),.045,.65);
    float arc = min(min(track,abs(track-3.6)),min(abs(r-12.),abs(r-5.)));
    float mark = max(abs(sin(24.*a))*.43*r/24.,track-1.69);
    float fillet = 1.-smoothstep(.115,.19+antiAlias,min(arc,mark));
    float paving=1.-smoothstep(.12,.19+antiAlias,abs(lanes-3.74));
    float stripe=max(fillet,paving);
    cb=mix(cob.rgb*vec3(.77,.81,.96),vec3(.62,.39,.136)*(.56+.64*chips),stripe);
    cb*=.67+.36*macro;
    vec3 powder=vec3(.69,.81,.93)*(.64+.45*chips);
    cb=mix(cb,powder,ice*.96);
    float stand = smoothstep(215.,234.,r) * (1.-smoothstep(285.,337.,r+15.*macro));
    float pineShade = smoothstep(.18,.69,.71*macro+.86*chips-.24);
    vec3 woodland = mix(powder, vec3(.062,.113,.152), stand*(.33+.54*pineShade));
    g=mix(g,woodland,smoothstep(-.5,.55,macro));
    puddles=terrace*(1.-ice)*(.34+.51*smoothstep(.26,.54,chips));
  }
`;
