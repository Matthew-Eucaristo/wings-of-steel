import { BufferGeometry, Camera, Group, HalfFloatType, Mesh, Scene, WebGLRenderTarget } from 'three';

// Compile against the exact fog, sun, shadow settings and HDR output of
// RenderPass. No draws, readbacks, shadow renders or actor updates here.
// The real material retains the program for subsequent WebGLRenderer draws.
// Work only in small synchronous groups on otherwise idle menu frames.
export class ShaderPrimer {
  constructor(g) {
    this.g = g;
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    this.items = [];
    this.done = false;
    this.armed = false;
    this.count = 0;
    this.group = new Group();
    this.presentation = new Scene();
    this.camera = new Camera();
    this.quad = new BufferGeometry();
  }
  add(item, scene, camera, target) {
    this.items.push({ item, scene, camera, target });
  }
  collect() {
    this.armed = true;
    const { scene, cam, post } = this.g;
    const passes = post.composer.passes.filter((p) => p.enabled);
    const flat = (material, final = false) => {
      if (material)
        this.add(new Mesh(this.quad, material), this.presentation, this.camera, final ? null : this.target);
    };
    // Submit the most expensive image effects first. The last post pass
    // targets the display; earlier passes output linear colour.
    for (const pass of passes) {
      if (pass === post.air && post.air.balanced) flat(pass.integrator.material);
      if (pass === post.bloom) {
        flat(pass.extract);
        flat(pass.reduce);
        flat(pass.expand);
      }
      if (pass === post.smaa) {
        flat(pass.materialEdges);
        flat(pass.materialWeights);
        flat(pass.materialBlend, true);
      }
      flat(pass.material, pass === passes[passes.length - 1]);
    }
    const seen = new Set();
    const visit = (o) => {
      if ((!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) || !o.material || o.material.visible === false)
        return;
      // Parent meshes with children can recursively compile an entire
      // character. Use a non-owning leaf to prevent unbounded traversal.
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!material) return;
      const attr = o.geometry?.attributes;
      const key = [
        material.id,
        !!o.isSkinnedMesh,
        !!o.isInstancedMesh,
        !!o.instanceColor,
        !!attr?.color,
        !!attr?.tangent,
        !!o.morphTargetInfluences,
      ].join('/');
      if (seen.has(key)) return;
      seen.add(key);
      const leaf = Object.create(o);
      leaf.children = [];
      this.add(leaf, scene, cam.camera, this.target);
    };
    scene.traverseVisible(visit);
    this.g.story?.breachScene?.prewarm(visit);
  }
  step(loading = false) {
    if (this.done || document.hidden || this.g.contextLost) return;
    const r = this.g.renderer;
    const previous = r.getRenderTarget();
    try {
      if (!this.armed) this.collect();
      const start = performance.now();
      // Enough submissions to keep parallel GLSL compilers busy without
      // starving keyboard, gamepad polling or menu transitions.
      const limit = loading ? 48 : 12;
      for (let i = 0; i < limit && this.items.length; ) {
        const { scene, camera, target } = this.items[0];
        // One light traversal per batch, even when a district has thousands
        // of meshes. Post passes must retain their own output targets.
        const members = this.group.children;
        members.length = 0;
        while (i < limit && this.items.length) {
          const first = this.items[0];
          if (scene !== first.scene || camera !== first.camera || target !== first.target) break;
          members.push(this.items.shift().item);
          i++;
        }
        if (r.getRenderTarget() !== target) r.setRenderTarget(target);
        r.compile(this.group, camera, scene);
        this.count += members.length;
        if (performance.now() - start >= (loading ? 6 : 3)) break;
      }
    } catch {
      // This optimisation is optional on constrained renderers. All draws
      // retain the standard Three.js on-demand shader path.
      this.items.length = 0;
      this.fallback = true;
    } finally {
      if (r.getRenderTarget() !== previous) r.setRenderTarget(previous);
      this.group.children.length = 0;
      if (!this.items.length) this.dispose();
    }
  }
  dispose() {
    if (this.done) return;
    this.done = true;
    this.items.length = 0;
    this.quad.dispose();
    this.target.dispose();
  }
}

// Three.js r170 starts GLSL compilation in compile(), but defers discovery
// of uniforms and attributes to the first draw. Spread that reflection over
// loading frames. KHR_parallel_shader_compile lets us skip unfinished work.
export class LinkQueue {
  constructor(renderer) {
    this.pending = renderer.info.programs?.filter((p) => p.program) ?? [];
    this.total = this.pending.length;
    this.until = performance.now() + 8000;
  }
  get done() {
    return !this.pending.length;
  }
  get fraction() {
    return 1 - this.pending.length / Math.max(1, this.total);
  }
  step() {
    const start = performance.now();
    if (start >= this.until) {
      this.pending.length = 0;
      return;
    }
    for (let n = this.pending.length; n; --n) {
      const p = this.pending.shift();
      if (!p.program) continue;
      if (p.isReady?.()) p.getUniforms();
      else this.pending.push(p);
      if (performance.now() - start > 5) break;
    }
  }
}
