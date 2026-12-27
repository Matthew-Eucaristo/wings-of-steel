import * as T from 'three';

// A pressure front closes on the two eye joints. Its diameter and the
// outer streams encode time to impact without relying on colour. The
// front, countdown, wisps and incoming particles share a single quad.
const vertex = /*glsl*/ `
varying vec2 v;
void main(){
  v=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
const crown = /*glsl*/ `
varying vec2 v;
uniform float phase;
uniform float calm;
void main() {
  const float tau=6.2831853;
  float r=length(v), a=atan(v.y,v.x);
  if(r>1.||r<.13)discard;
  float t=phase;
  float radius=mix(.82,.26,t);
  float d=abs(r-radius);
  float w=max(.003,fwidth(r));
  float pointer=cos(12.*a);
  float light=(.42 + .58*smoothstep(-.75,.9,pointer))*(1.-smoothstep(.003,.007+w,d));
  light+=.38*exp(-42.*d);
  light+=.71*smoothstep(.95,.997,pointer)*(1.-smoothstep(.006,.068,d));
  float sector=fract(a/tau+.75);
  float arc=1.-smoothstep(.004,.017+w,abs(r-radius-.038));
  light+=.83*arc*step(sector,t);
  float sweep=(1.-calm)*t;
  float sparks=0.;
  for(int i=0;i<2;i++){
    float n=float(i);
    float rays=11.+n*8.;
    float wave=a/tau*rays + .315*sin(11.*r-4.*sweep)+n;
    float seed=fract(sin(floor(wave)+.217)*813.94);
    float along=fract(seed+1.23*sweep);
    float strength=sin(along*3.14159);
    float len=(1.-radius)*along;
    float s=fract(wave)-.5;
    float y=r-(1.-len);
    float ember=exp(-120.*s*s-530.*y*y)*strength;
    sparks+=ember*(.62+1.54*seed);
  }
  float k=smoothstep(0.,.096,t)*smoothstep(0.,.08,1.-r);
  gl_FragColor=vec4(k*(light*vec3(1.78,.91,.12)+sparks*vec3(1.8,.38,.03)),1.);
}`;
const flare = /*glsl*/ `
varying vec2 v;
uniform float phase;
uniform float calm;
void main(){
  vec2 q=vec2(v.x, v.y+v.x*v.x*.18);
  float intensity=1.-smoothstep(.82,1.,length(v));
  float core=exp(-9.*dot(q,q));
  float beam=.72*exp(-126.*abs(q.y))*exp(-1.6*abs(q.x));
  float glow=.32*exp(-2.9*length(q));
  float pulse=1.+(1.-calm)*.13*cos(21.*phase);
  float k=smoothstep(0.,.058,phase)*intensity*pulse*(.82+1.28*phase);
  gl_FragColor=vec4(k*((core+beam)*vec3(3.21,1.03,.19)+glow*vec3(2.17,.34,.015)),1.);
}`;
const middle = new T.Vector3();
export class Crown {
  constructor(parent) {
    this.root = new T.Group();
    parent.add(this.root);
    this.root.name = 'Sovereign • Intake';
    this.root.visible = false;
    const geometry = new T.PlaneGeometry(2, 2);
    const uniforms = (this.uniforms = { phase: { value: 0 }, calm: { value: 0 } });
    const material = (fragmentShader) =>
      new T.ShaderMaterial({
        uniforms,
        vertexShader: vertex,
        fragmentShader,
        transparent: true,
        blending: T.AdditiveBlending,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
      });
    this.halo = new T.Mesh(geometry, material(crown));
    const heat = material(flare);
    this.eyes = [new T.Mesh(geometry, heat), new T.Mesh(geometry, heat)];
    this.root.add(this.halo, ...this.eyes);
  }
  reset() {
    this.cast = null;
    this.root.visible = false;
  }
  update(camera, calm) {
    const c = this.cast;
    if (!c) return;
    const t = c.caster;
    if (!t.alive || t.invocation !== c || t.state !== 'invoke' || c.clock >= c.windup) return this.reset();
    const k = c.clock / c.windup;
    this.uniforms.phase.value = k;
    this.uniforms.calm.value = calm ? 1 : 0;
    const size = t.s * t.prop.head;
    for (let i = 0; i < 2; i++) {
      const glow = this.eyes[i],
        joint = t.eyes[i].iris;
      joint.getWorldPosition(glow.position);
      glow.quaternion.copy(camera.quaternion);
      glow.translateZ(0.048 * size);
      glow.scale.set(size * (0.56 + 0.31 * k), size * (0.21 + 0.19 * k), 1);
    }
    const centre = middle.lerpVectors(this.eyes[0].position, this.eyes[1].position, 0.5);
    const d = camera.position.distanceTo(centre);
    this.root.visible = d > 0.55 * size;
    const h = this.halo;
    h.visible = d > 2.67 * size;
    h.position.copy(centre);
    h.quaternion.copy(camera.quaternion);
    h.translateZ(size * 0.33);
    h.scale.setScalar(3.11 * size);
  }
}
