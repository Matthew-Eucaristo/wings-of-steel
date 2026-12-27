import {
  FramebufferTexture,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { fullscreen } from './transport.js';

// Centred base-2, base-3 Halton samples. Each pair is in pixels. The
// sequence has no mean shift, even when the viewport is an odd size.
const pattern = [
  [1 / 16, -3 / 18],
  [-3 / 16, 3 / 18],
  [5 / 16, -7 / 18],
  [-5 / 16, -1 / 18],
  [3 / 16, 5 / 18],
  [-1 / 16, -5 / 18],
  [7 / 16, 1 / 18],
  [-7 / 16, 7 / 18],
];
export const sequence = Object.freeze(pattern.map((p) => Object.freeze(p)));

// Keep history out of HUD projections, cable aim and first-person gear.
// The alpha channel on the atmosphere result carries view depth (metres),
// after wet-surface reflections have finished using the material mask.
const resolve = /* glsl */ `
 varying vec2 vUv;
 uniform sampler2D sceneColor, history;
 uniform mat4 currentToLast,invProjection;
 uniform vec2 pixel,offset;
 uniform bool valid;
 // Bound the influence of a hot specular reflection in scene-linear HDR.
 vec3 encode(vec3 rgb){
   vec3 c=rgb/(1.+dot(rgb,vec3(.25,.5,.25)));
   return vec3(dot(c,vec3(.25,.5,.25)),.5*(c.r-c.b),.5*c.g-.25*(c.r+c.b));
 }
 vec3 decode(vec3 yc){
   float y=yc.x,co=yc.y,cg=yc.z;
   return max(vec3(0.),vec3(y+co-cg,y+cg,y-co-cg))/max(.03,1.-y);
 }
 // Separable cubic reconstruction collapses to nine bilinear reads. Integer
 // positions take one tap, including a stationary camera.
 vec3 fetchColour(vec2 uv){
   vec2 st=uv/pixel-.5;
   vec2 f=fract(st);
   if(all(lessThan(min(f,1.-f),vec2(.002))))
     return texture2D(history,uv).rgb;
   vec2 base=(floor(st)+.5)*pixel;
   vec2 a=-.73*f*(1.-f)*(1.-f);
   vec2 d=-.73*f*f*(1.-f);
   // Keep the first moment equal to f, even as the filter sharpens.
   vec2 c=f+a-2.*d;
   vec2 bc=1.-a-d;
   vec2 mid=base+(c/bc)*pixel;
   vec2 left=base-pixel,right=base+2.*pixel;
   vec3 col=a.y*(
      a.x*texture2D(history,left).rgb+
      bc.x*texture2D(history,vec2(mid.x,left.y)).rgb+
      d.x*texture2D(history,vec2(right.x,left.y)).rgb)
    +bc.y*(
      a.x*texture2D(history,vec2(left.x,mid.y)).rgb+
      bc.x*texture2D(history,mid).rgb+
      d.x*texture2D(history,vec2(right.x,mid.y)).rgb)
    +d.y*(
      a.x*texture2D(history,vec2(left.x,right.y)).rgb+
      bc.x*texture2D(history,vec2(mid.x,right.y)).rgb+
      d.x*texture2D(history,right).rgb);
   return max(col,vec3(0.));
 }
 void main(){
   vec4 sampleNow=texture2D(sceneColor,vUv);
   gl_FragColor=sampleNow;
   if(!valid || !(sampleNow.a>.01)) return;

   vec4 ray=invProjection*vec4(vUv*2.-1.,-1.,1.);
   vec4 clip=currentToLast*vec4(ray.xyz*(-sampleNow.a/ray.z),1.);
   if(clip.w<=0.) return;
   vec2 prev=clip.xy*(.5/clip.w)+.5;
   if(any(lessThan(prev,pixel*.49))||any(greaterThan(prev,1.-pixel*.49)))return;
   float oldZ=texture2D(history,(floor(prev/pixel)+.5)*pixel).a;
   float motion=length((prev-vUv)/pixel);
   float mismatch=abs(clip.w-oldZ);
   float tolerance=.046+clip.w*.018;
   float validZ=1.-smoothstep(tolerance*.6,tolerance,mismatch);
   vec3 now=encode(sampleNow.rgb);
   vec3 slopeX=vec3(0.),slopeY=vec3(0.);
   vec3 lo=now,hi=now,sum=now,sq=now*now;
   float support=validZ;
   for(int y=-1;y<=1;++y)for(int x=-1;x<=1;++x){
     if(x==0&&y==0)continue;
     vec4 tap=texture2D(sceneColor,vUv+pixel*vec2(float(x),float(y)));
     support=max(support,1.-smoothstep(tolerance,3.*tolerance,abs(tap.a-sampleNow.a+clip.w-oldZ)));
     vec3 s=encode(tap.rgb);
     if(y==0)slopeX+=float(x)*s;
     if(x==0)slopeY+=float(y)*s;
     lo=min(lo,s);hi=max(hi,s);sum+=s;sq+=s*s;
   }
   vec3 avg=sum/9.;
   vec3 spread=sqrt(max(vec3(0.),sq/9.-avg*avg));
   float speed=smoothstep(.5,28.,motion);
   vec3 clampExtent=spread*mix(2.25,1.25,speed)+.002;
   lo=max(lo,avg-clampExtent);
   hi=min(hi,avg+clampExtent);
   vec3 centre=.5*(lo+hi),bounds=.5*(hi-lo)+.0001;
   vec3 past=encode(fetchColour(prev));
   vec3 delta=past-centre;
   vec3 distanceToBox=abs(delta)/bounds;
   float outside=max(max(distanceToBox.r,distanceToBox.g),distanceToBox.b);
   // A single clip factor preserves hue on coloured smoke and capes.
   vec3 clipped=centre+delta/max(1.,outside);
   // Centre this frame's sample where an oblique feature is smooth.
   // Bound the correction near a disocclusion or specular edge.
   vec3 shift=.44*(offset.x*slopeX+offset.y*slopeY);
   now=clamp(now-shift,lo,hi);
   float confidence=mix(support,validZ,.05+speed*.72);
   float weight=mix(.877,.77,smoothstep(.03,.8,motion))*confidence;
   weight*=1.-.42*speed;
   weight*=1.-.74*smoothstep(1.,2.75,outside);
   vec3 result=mix(now,clipped,weight);
   gl_FragColor=vec4(min(decode(result),vec3(32.)),sampleNow.a);
 }
`;

export class TemporalPass extends Pass {
  constructor(camera) {
    super();
    this.enabled = false;
    this.camera = camera;
    this.texture = null;
    this.position = new Vector3();
    this.orientation = new Quaternion();
    this.projection = new Matrix4();
    this.inverse = new Matrix4();
    this.previous = new Matrix4();
    this.historyValid = false;
    this.index = 0;
    this.time = -1;
    this.active = false;
    this.width = 0;
    this.height = 0;
    this.material = new ShaderMaterial({
      name: 'Halvard temporal resolve',
      vertexShader: fullscreen,
      fragmentShader: resolve,
      uniforms: {
        sceneColor: { value: null },
        history: { value: null },
        valid: { value: false },
        currentToLast: { value: new Matrix4() },
        invProjection: { value: new Matrix4() },
        pixel: { value: new Vector2() },
        offset: { value: new Vector2() },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.u = this.material.uniforms;
    this.fs = new FullScreenQuad(this.material);
  }
  invalidate() {
    this.historyValid = false;
    this.time = -1;
    this.index = 0;
    this.u.valid.value = false;
  }
  release() {
    this.invalidate();
    this.texture?.dispose();
    this.texture = null;
    this.u.history.value = null;
    this.u.sceneColor.value = null;
  }
  setSize(w, h) {
    if (w === this.width && h === this.height) return;
    this.release();
    this.width = w;
    this.height = h;
    this.u.pixel.value.set(1 / w, 1 / h);
  }
  configure(enable) {
    this.enabled = !!enable;
    if (!this.enabled) this.release();
    else this.invalidate();
  }
  // Check projection jumps before applying the next sample. Cuts, retries
  // and scene changes cannot borrow the last picture from the old shot.
  begin(time, mode) {
    const c = this.camera;
    c.updateMatrixWorld();
    if (
      this.mode !== mode ||
      time < this.time ||
      time - this.time > 0.1334 ||
      c.position.distanceToSquared(this.position) > 81 ||
      Math.abs(c.quaternion.dot(this.orientation)) < 0.986 ||
      Math.abs(c.fov - this.fov) > 5.5 ||
      this.near !== c.near
    )
      this.invalidate();
    this.mode = mode;
    this.time = time;
    this.near = c.near;
    this.fov = c.fov;
    this.projection.copy(c.projectionMatrix);
    this.inverse.copy(c.projectionMatrixInverse);
    this.active = true;
    const [x, y] = sequence[this.index];
    this.u.offset.value.set(x, y);
    c.projectionMatrix.elements[8] += (2 * x) / this.width;
    c.projectionMatrix.elements[9] += (2 * y) / this.height;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    // History lives on the unshifted output grid. Only the new sample
    // uses jitter. Reprojecting one jittered frame onto the next filters
    // even a stationary view on every pass and quickly erases thin lines.
    this.u.invProjection.value.copy(this.inverse);
    this.u.currentToLast.value.multiplyMatrices(this.previous, c.matrixWorld);
    this.u.valid.value = this.historyValid;
  }
  finish(success) {
    if (!this.active) return;
    this.active = false;
    const c = this.camera;
    if (success) {
      this.previous.multiplyMatrices(this.projection, c.matrixWorldInverse);
      this.orientation.copy(c.quaternion);
      this.position.copy(c.position);
      this.index = (this.index + 1) % sequence.length;
      this.historyValid = true;
    } else this.invalidate();
    c.projectionMatrix.copy(this.projection);
    c.projectionMatrixInverse.copy(this.inverse);
  }
  render(renderer, write, read) {
    if (!this.texture) {
      const history = new FramebufferTexture(this.width, this.height);
      history.type = HalfFloatType;
      history.minFilter = history.magFilter = LinearFilter;
      history.name = 'Halvard temporal history';
      this.texture = history;
    }
    this.u.sceneColor.value = read.texture;
    this.u.history.value = this.texture;
    renderer.setRenderTarget(write);
    this.fs.render(renderer);
    // Capture the resolved HDR image before the equipment, glare, tone
    // curve, grain and UI. The target is never sampled while it is bound.
    renderer.copyFramebufferToTexture(this.texture);
  }
  dispose() {
    this.release();
    this.material.dispose();
    this.fs.dispose();
  }
}
