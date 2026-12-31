import { TemporalPass } from './temporal.js';
import { Arms } from './arms.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { RadiancePyramid, DisplayTransform } from './bloom.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

import { AtmospherePass } from './atmosphere.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

const clampTime = (time,last) => Math.max(0, Math.min(.05, time-(last??time)));

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uMotion: { value: 1 },
    uGrain: { value: 1 },
    uTime: { value: 0 },
    uTemporal: { value: 0 },
    uSpeed: { value: 0 },
    uHurt: { value: 0 },
    uFlash: { value: 0 },
    uImpact: { value: 0 },
    uBlood: { value: 0 },
    uMood: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uGrain, uMotion, uTemporal, uTime, uSpeed, uHurt, uFlash, uImpact, uBlood, uMood;
    uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 safeSample(vec2 u){
      vec3 s = texture2D(tDiffuse, clamp(u, vec2(0.001), vec2(0.999))).rgb;
      return clamp(s, vec3(0.0), vec3(1.0));
    }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r = length(c);
      float edgeMask = smoothstep(0.14, 0.72, r);
      float blur = (uSpeed * 0.017 + uImpact * 0.017) * edgeMask * uMotion;
      float ca = (0.0007 + uSpeed * 0.0018 + uHurt * 0.004 + uImpact * 0.005) * r * uMotion;
      vec3 col;
      if (uMotion > 0. && (uSpeed > 0.02 || uHurt > 0.02 || uImpact > 0.02)) {
        vec3 s0 = safeSample(uv);
        vec3 s1 = safeSample(uv - c * (blur * 0.35));
        vec3 s2 = safeSample(uv - c * (blur * 0.70));
        vec3 s3 = safeSample(uv - c * blur);
        col = (s0 + s1 + s2 + s3) * 0.25;
        col.r = mix(col.r, safeSample(uv + c * ca).r, 0.72);
        col.b = mix(col.b, safeSample(uv - c * ca).b, 0.72);
      } else {
        col = safeSample(uv);
      }
      if(uTemporal>.5){
        // Sharpen after tone mapping, so that halos never feed back into
        // the history. Restrict excursions near a high-contrast edge.
        vec2 d=1./uRes;
        vec3 a=safeSample(uv-vec2(d.x,0.)),b=safeSample(uv+vec2(d.x,0.));
        vec3 h=safeSample(uv-vec2(0.,d.y)),v=safeSample(uv+vec2(0.,d.y));
        vec3 residual=col-(a+b+h+v)*.25;
        float amount=.18*(1.-smoothstep(.05,.3,max(blur*16.,max(uHurt,uImpact))));
        col=clamp(col+clamp(residual*amount,vec3(-.026),vec3(.026)),vec3(0.),vec3(1.));
      }
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 coolShad = mix(vec3(0.93, 0.98, 1.06), vec3(0.84, 0.92, 1.12), uMood);
      vec3 warmHi = mix(vec3(1.06, 1.0, 0.91), vec3(0.96, 1.0, 1.08), uMood);
      col = mix(col, col * coolShad, (1.0 - smoothstep(0.0, 0.45, l)) * 0.48);
      col = mix(col, col * warmHi, smoothstep(0.5, 1.0, l) * 0.42);
      col = mix(vec3(l), col, 1.08 + uImpact * 0.2);
      col = clamp(col, vec3(0.0), vec3(1.0));
      float contrast = 0.28 + uImpact * 0.16;
      col = col * col * (3.0 - 2.0 * col) * contrast + col * (1.0 - contrast);
      if (uMotion > 0. && (uImpact > 0.01 || uSpeed > 0.38)) {
        float ang = atan(c.y, c.x);
        float layerA = smoothstep(0.89, 0.996, abs(sin(ang * 48.0 + uTime * 7.5)));
        float layerB = smoothstep(0.92, 0.998, abs(sin(ang * 29.0 - uTime * 11.0 + 1.3)));
        float lineMask = max(layerA, layerB * 0.75) * smoothstep(0.32, 0.8, r);
        col += vec3(1.0, 0.96, 0.88) * lineMask * (uImpact * 0.24 + max(0.0, uSpeed - 0.38) * 0.12);
      }
      if (uBlood > 0.01) {
        float ang = atan(c.y, c.x);
        float lobeA = sin(ang * 7.0 + 0.8) * 0.5 + 0.5;
        float lobeB = sin(ang * 13.0 - 1.9) * 0.5 + 0.5;
        float organic = mix(lobeA, lobeB, 0.42);
        float mist = smoothstep(0.32, 0.84, r) * (0.45 + 0.55 * organic) * uBlood;
        float streak = smoothstep(0.68, 0.97, organic) * smoothstep(0.38, 0.76, r) * uBlood;
        col = mix(col, vec3(0.46, 0.035, 0.025), clamp(mist * 0.36 + streak * 0.26, 0.0, 0.58));
      }
      col *= 1.0 - smoothstep(0.56, 1.04, r) * 0.28;
      col += vec3(1.0, 0.93, 0.84) * (uFlash * 0.3);
      col += (hash(uv * uRes + fract(uTime) * 100.0) - 0.5) * 0.013 * uGrain;
      gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }`,
};

// In r170 RenderPass clears depth on the previously bound framebuffer.
// Bind our actual destination before clearing so this also works when
// intermediate post effects are switched off.
class EquipmentPass extends RenderPass {
  render(renderer, write, read, dt, mask) {
    renderer.setRenderTarget(this.renderToScreen ? null : read);
    super.render(renderer, write, read, dt, mask);
  }
}

export class Post {
  constructor(renderer, scene, camera, world) {
    this.renderer = renderer;
    this.maxPR = renderer.getPixelRatio();
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(1);
    this.worldPass = new RenderPass(scene, camera);
    this.composer.addPass(this.worldPass);
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height, THREE.UnsignedIntType);
    }
    this.air = new AtmospherePass(camera, world);
    this.composer.addPass(this.air);
    this.temporal = new TemporalPass(camera);
    this.composer.addPass(this.temporal);
    // Composite first-person equipment after depth-based fog and AO. Its own
    // camera keeps hands clear of walls and stable across gameplay FOV changes.
    this.world = world;
    this.arms = new Arms(world);
    this.view = new EquipmentPass(this.arms.scene,this.arms.camera);
    this.view.clear = false;
    this.view.clearDepth = true;
    this.composer.addPass(this.view);
    this.bloom = new RadiancePyramid();
    this.composer.addPass(this.bloom);
    this.composer.addPass(new DisplayTransform(this.bloom));
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaa);
    this.smaa = new SMAAPass(1, 1);
    this.composer.addPass(this.smaa);
    this.smaa.enabled = false;
    this.u = this.grade.uniforms;
    this.resize();
  }
  bloomTargets() {
    return this.bloom.targets;
  }
  configure(prefs, quality) {
    this.dirty = true;
    const { aa, ao, mist, bloom, motion, grain } = prefs;
    this.air.enabled = quality > 0 && !this.world.gameRef?.cam?.customizing;
    this.air.uniforms.ambient.value = ao !== 'off' ? [0, .7, 1][quality] : 0;
    this.air.uniforms.horizonAO.value = quality>0 && ao==='gtao';
    this.air.reflections = quality > 0 && prefs.reflections;
    this.air.uniforms.volume.value = quality > 0 && mist;
    this.air.configureField(quality > 0 && prefs.airDetail === 'balanced');
    // The GPU allocates a render target only when first used. Drop stale
    // targets on a setting change without throwing away the shader programs.
    if (this.bloom.enabled && !(quality > 0 && bloom)) {
      for (const target of this.bloomTargets()) target.dispose();
    }
    if (this.smaa.enabled && !(aa === 'smaa' && quality > 0)) {
      this.smaa.edgesRT.dispose();
      this.smaa.weightsRT.dispose();
    }
    if (this.air.gtao && !this.air.uniforms.horizonAO.value) {
      this.air.gtao.gtaoRenderTarget.dispose();
      this.air.gtao.pdRenderTarget.dispose();
    }
    this.bloom.enabled = quality > 0 && bloom;
    this.temporal.configure(aa === 'taa' && this.air.enabled);
    this.fxaa.enabled = aa === 'fxaa' || (aa === 'smaa' && quality === 0) || (aa === 'taa' && !this.air.enabled);
    this.smaa.enabled = aa === 'smaa' && quality > 0;
    this.u.uMotion.value = motion && !prefs.comfort ? 1 : 0;
    this.u.uGrain.value = grain ? 1 : 0;
  }
  resize() {
    this.dirty = true;
    this.arms.camera.aspect = innerWidth / innerHeight;
    this.arms.camera.updateProjectionMatrix();

    const w = Math.max(1, this.renderer.domElement.width);
    const h = Math.max(1, this.renderer.domElement.height);
    // The composer uses physical pixels. Fractional dimensions such as
    // 1365 × 0.65 would otherwise resize the depth texture on each frame.
    this.composer.setSize(w, h);
    this.u.uRes.value.set(w, h);
    this.fxaa.material.uniforms.resolution.value.set(1 / w, 1 / h);
  }
  render(t) {
    this.dirty = false;
    this.u.uTime.value = t;
    const g=this.world.gameRef;
    const fp=g.cam.isFP();
    const root=g.player.model.root;
    const visible=root.visible;
    this.view.enabled=fp && !g.cannon.mounted;
    if (this.view.enabled) this.arms.update(g,clampTime(t,this.lastTime));
    this.lastTime=t;
    if (fp) root.visible=false;
    this.renderer.info.reset();
    let completed = false;
    try {
      this.world.sunfield.update(this.renderer);
      if (this.temporal.enabled) {
        const mode = fp ? 'fp' : g.replay?.active ? 'replay' : g.story.phase;
        this.temporal.begin(t, mode);
      }
      this.u.uTemporal.value = this.temporal.enabled && this.temporal.historyValid ? 1 : 0;
      this.composer.render();
      completed = true;
    } finally {
      this.temporal.finish(completed);
      root.visible = visible;
    }
  }
}
