import { HalfFloatType, WebGLRenderTarget, Vector2, RawShaderMaterial, ShaderMaterial } from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { fullscreen } from './transport.js';

const common = /* glsl */ `
 varying vec2 vUv;
 uniform sampler2D image;
 uniform vec2 texel;
 vec3 corners(sampler2D map, vec2 delta) {
   vec2 flip=vec2(-delta.x,delta.y);
   return (texture2D(map,vUv-delta).rgb+texture2D(map,vUv+delta).rgb
         + texture2D(map,vUv-flip).rgb+texture2D(map,vUv+flip).rgb)*.25;
 }
`;

// Sample HDR before the display transform. A soft threshold avoids a binary
// change when a subpixel highlight crosses the cutoff during a fast pan.
const extract = /* glsl */ `
 ${common}
 void main(){
   vec3 color=max(texture2D(image,vUv).rgb,vec3(0.));
   float light=dot(color,vec3(.2126,.7152,.0722));
   float gain=smoothstep(1.047,1.063,light);
   gl_FragColor=vec4(min(color,vec3(28.))*gain,1.);
 }
`;
const reduce = /* glsl */ `
 ${common}
 void main(){
   vec3 c=texture2D(image,vUv).rgb;
   gl_FragColor=vec4(c*.2+corners(image,texel)*.8,1.);
 }
`;
const expand = /* glsl */ `
 ${common}
 uniform sampler2D small;
 uniform vec2 smallTexel;
 uniform float mixWeight;
 void main(){
   vec3 lo=corners(small,smallTexel)*.7+texture2D(small,vUv).rgb*.3;
   vec3 hi=corners(image,texel)*.78+texture2D(image,vUv).rgb*.22;
   gl_FragColor=vec4(mix(hi,lo,mixWeight),1.);
 }
`;

function filter(fragmentShader, uniforms = {}) {
  return new ShaderMaterial({
    vertexShader: fullscreen,
    fragmentShader,
    uniforms: { image: { value: null }, texel: { value: new Vector2() }, ...uniforms },
    depthTest: false,
    depthWrite: false,
  });
}
function hdr(name) {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, stencilBuffer: false });
  target.texture.name = name;
  return target;
}
export const levels = 5;
export function bloomLayout(width, height) {
  const sizes = [];
  for (let i = 0; i < levels; i++) {
    width = Math.max(1, Math.ceil(width / 2));
    height = Math.max(1, Math.ceil(height / 2));
    sizes.push([width, height]);
  }
  return sizes;
}

// Four reductions and four expansions after the prefilter. Each band
// contributes equally to the final halo, independent of the window size.
export class RadiancePyramid extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.down = Array.from({ length: levels }, (_, i) => hdr('Radiance · ' + i));
    this.up = Array.from({ length: levels - 1 }, (_, i) => hdr('Scatter · ' + i));
    this.targets = [...this.down, ...this.up];
    this.extract = filter(extract);
    this.reduce = filter(reduce);
    this.expand = filter(expand, {
      small: { value: null },
      smallTexel: { value: new Vector2() },
      mixWeight: { value: 0 },
    });
    this.fs = new FullScreenQuad(null);
  }
  setSize(width, height) {
    bloomLayout(width, height).forEach(([w, h], i) => {
      this.down[i].setSize(w, h);
      this.up[i]?.setSize(w, h);
    });
  }
  draw(renderer, material, target) {
    renderer.setRenderTarget(target);
    this.fs.material = material;
    this.fs.render(renderer);
  }
  render(renderer, write, read) {
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      this.extract.uniforms.image.value = read.texture;
      this.draw(renderer, this.extract, this.down[0]);
      const r = this.reduce.uniforms;
      for (let i = 1; i < levels; i++) {
        const source = this.down[i - 1],
          spread = 0.8 + i * 0.46;
        r.image.value = source.texture;
        r.texel.value.set(spread / source.width, spread / source.height);
        this.draw(renderer, this.reduce, this.down[i]);
      }
      let small = this.down[levels - 1];
      const u = this.expand.uniforms;
      for (let i = levels - 2; i >= 0; i--) {
        const detail = this.down[i],
          spread = 1.3 + i * 0.29;
        u.image.value = detail.texture;
        u.texel.value.set(spread / detail.width, spread / detail.height);
        u.small.value = small.texture;
        u.smallTexel.value.set(spread / small.width, spread / small.height);
        u.mixWeight.value = 1 - 1 / (levels - i);
        this.draw(renderer, this.expand, this.up[i]);
        small = this.up[i];
      }
    } finally {
      renderer.autoClear = clear;
    }
  }
  dispose() {
    for (const t of this.targets) t.dispose();
    this.extract.dispose();
    this.reduce.dispose();
    this.expand.dispose();
    this.fs.dispose();
  }
}

// Fold the additive blend into the existing HDR-to-sRGB conversion. Applying
// ACES after the light has been summed preserves highlight colour. Keep this
// pass separate from the lens blur which samples neighbouring display pixels.
export class DisplayTransform extends Pass {
  constructor(bloom) {
    super();
    this.bloom = bloom;
    this.material = new RawShaderMaterial({
      name: 'Halvard display transform',
      depthTest: false,
      depthWrite: false,
      uniforms: {
        hdr: { value: null },
        glow: { value: null },
        toneMappingExposure: { value: 1 },
        scatter: { value: false },
      },
      vertexShader: 'precision highp float;attribute vec3 position;attribute vec2 uv;' + fullscreen,
      fragmentShader: /* glsl */ `
      precision highp float;
      #include <tonemapping_pars_fragment>
      #include <colorspace_pars_fragment>
      uniform sampler2D hdr,glow;
      uniform bool scatter;
      varying vec2 vUv;
      void main(){
       vec3 light=texture2D(hdr,vUv).rgb;
       if(scatter)light+=texture2D(glow,vUv).rgb*.72;
       gl_FragColor=sRGBTransferOETF(vec4(ACESFilmicToneMapping(light),1.));
      }
     `,
    });
    this.fs = new FullScreenQuad(this.material);
  }
  render(renderer, write, read) {
    const u = this.material.uniforms;
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    u.hdr.value = read.texture;
    u.glow.value = this.bloom.enabled ? this.bloom.up[0].texture : null;
    u.scatter.value = this.bloom.enabled;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.fs.render(renderer);
  }
  dispose() {
    this.fs.dispose();
    this.material.dispose();
  }
}
