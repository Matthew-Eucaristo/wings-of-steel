import { underCanopy } from './forest/canopy.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { fullscreen, fieldShader, compositeShader } from './transport.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Reuse the opaque depth from RenderPass. The composer swaps targets depending
// on enabled passes, so bind the actual read buffer only at render time.
export class AtmospherePass extends ShaderPass {
  constructor(camera, world) {
    super({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tField: { value: null },
        reduced: { value: false },
        focus: { value: 0 },
        tSun: { value: null },
        tAmbient: { value: null },
        reflections: { value: false },
        horizonAO: { value: false },
        invProjection: { value: new THREE.Matrix4() },
        viewToWorld: { value: new THREE.Matrix4() },
        shadowMatrix: { value: new THREE.Matrix4() },
        sunDirection: { value: new THREE.Vector3() },
        fogTint: { value: new THREE.Color() },
        sunTint: { value: new THREE.Color() },
        forest: { value: 0 },
        density: { value: 0 },
        ambient: { value: 0 },
        shafts: { value: false },
        volume: { value: true },
        windTime: { value: 0 },
      },
      vertexShader: fullscreen,
      fragmentShader: compositeShader,
    });
    this.camera = camera;
    this.world = world;
    this.field = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.field.texture.name = 'Fog and contact shading';
    this.integrator = new FullScreenQuad(
      new THREE.ShaderMaterial({
        name: 'Aerial perspective',
        uniforms: this.uniforms,
        vertexShader: fullscreen,
        fragmentShader: fieldShader,
        depthTest: false,
        depthWrite: false,
      }),
    );
  }
  configureField(balanced) {
    this.balanced = balanced;
    const u = this.uniforms;
    if (!balanced || !(u.volume.value || (u.ambient.value > 0 && !u.horizonAO.value))) this.field.dispose();
  }
  evaluate(renderer, read) {
    const u = this.uniforms;
    const active = this.balanced && (u.volume.value || (u.ambient.value > 0 && !u.horizonAO.value));
    u.reduced.value = active;
    u.tField.value = null;
    if (!active) return;
    this.field.setSize(Math.ceil(read.width / 2), Math.ceil(read.height / 2));
    renderer.setRenderTarget(this.field);
    this.integrator.render(renderer);
    u.tField.value = this.field.texture;
  }
  render(renderer, write, read, dt, mask) {
    const u = this.uniforms,
      w = this.world;
    const shadow = w.sun.shadow;
    const game = w.gameRef;
    u.focus.value =
      game?.prefs.cinemaFocus && !game.prefs.comfort
        ? game.story?.breachScene?.focus || game.story?.letters?.focus || game.story?.brief?.focus || 0
        : 0;
    u.tDepth.value = read.depthTexture;
    u.reflections.value =
      !!this.reflections && (w.wet.value > 0 || w.winter?.value > 0 || this.camera.position.z > 365);
    if (u.horizonAO.value) {
      // The optional pass is constructed only on first use. In r170 the
      // constructor requires an internal target. setGBuffer switches it to
      // the already populated world depth without drawing the scene again.
      if (!this.gtao) {
        this.gtao = new GTAOPass(
          w.scene,
          this.camera,
          read.width,
          read.height,
          undefined,
          { radius: 2.35, thickness: 1.12, distanceFallOff: 1, scale: 1.18, samples: 12 },
          { radius: 4, samples: 8, depthPhi: 1.4, normalPhi: 3.2 },
        );
        // Read the denoised texture directly here, prior to fog and bloom.
        this.gtao.output = GTAOPass.OUTPUT.Off;
        this.gtao.gtaoRenderTarget.depthBuffer = false;
        this.gtao.pdRenderTarget.depthBuffer = false;
      }
      const ao = this.gtao;
      if (ao.width !== read.width || ao.height !== read.height) ao.setSize(read.width, read.height);
      ao.setGBuffer(read.depthTexture);
      ao.render(renderer, write, read);
      u.tAmbient.value = ao.gtaoMap;
    } else {
      u.tAmbient.value = null;
    }
    u.invProjection.value.copy(this.camera.projectionMatrixInverse);
    u.viewToWorld.value.copy(this.camera.matrixWorld);
    u.shadowMatrix.value.copy(shadow.matrix);
    u.sunDirection.value.copy(w.sunDir);
    u.tSun.value = shadow.map?.texture ?? null;
    u.shafts.value = w.sun.castShadow && !!shadow.map;
    u.sunTint.value.copy(w.sun.color).multiplyScalar(w.sun.intensity * 0.22);
    u.fogTint.value.copy(w.scene.fog.color).multiplyScalar(0.88 + 0.77 * w.moonlight.value);
    u.forest.value = underCanopy(this.camera.position);
    const mist = u.forest.value * w.moonlight.value;
    u.fogTint.value.r += 0.047 * mist;
    u.fogTint.value.g += 0.091 * mist;
    u.fogTint.value.b += 0.132 * mist;
    u.density.value = w.scene.fog.density * (1.08 + 0.68 * w.overcast.value);
    u.windTime.value = w.time;
    this.evaluate(renderer, read);
    super.render(renderer, write, read, dt, mask);
  }
}
