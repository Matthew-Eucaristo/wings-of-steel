import * as THREE from 'three';
import { sharedMetals } from './forge.js';
import { bakeRig } from './rigRecipe.js';
import { HUNT } from '../net/protocol.js';

// All wave heights and AI seeds remain independent. Reuse a bounded wardrobe of
// procedural body shapes instead of rebuilding thousands of triangles in combat.
// Explicit story, hunt and course seeds always select their exact original rig.
const roster = {
  normal: [12749, 12750, 711, 4046],
  sprinter: [12751, 712, 8730],
  tank: [12752, 713],
  abnormal: [12753, 4035, 9740],
  crawler: [715, 4185],
  armored: [274, 714],
  beast: [274, 9354],
  warhammer: [274],
  founder: [274],
};
export function fighterSpec(type, seed, giant = false, tone) {
  return { type, seed, giant, tone };
}
function key({ type, seed, giant, tone }) {
  return type + '/' + seed + '/' + Number(giant) + '/' + (tone || '');
}

function starters() {
  const all = [];
  for (const [type, seeds] of Object.entries(roster)) all.push(fighterSpec(type, seeds[0]));
  all.splice(1, 0, fighterSpec('normal', 12750));
  all.splice(5, 0, fighterSpec('normal', 88109, true, '#7d4438'));
  for (const [type, seeds] of Object.entries(roster))
    for (const s of seeds.slice(1)) all.push(fighterSpec(type, s));
  for (const [i, q] of HUNT.entries()) all.push(fighterSpec(q.type, 711 + i));
  return [...new Map(all.map((spec) => [key(spec), spec])).values()];
}

const identity = new THREE.Matrix4();
const matrixForBone = () => new THREE.Matrix4();
const attr = ({ array, size, normalized }) => new THREE.BufferAttribute(array, size, normalized);

function prepare(recipe) {
  const surfaces = [];
  for (const part of recipe.parts) {
    if (!part.slot) continue;
    const g = (part.geometry = new THREE.BufferGeometry());
    if (part.index) g.setIndex(attr(part.index));
    for (const [name, data] of part.attributes) g.setAttribute(name, attr(data));
    surfaces.push(g);
    delete part.index;
    delete part.attributes;
  }
  return { recipe, surfaces, alive: 0 };
}

// Each instance gets its own animated graph, bone textures, hit feedback and
// distance material. Only immutable geometry and static metalwork are shared.
function assemble(t, recipe, materialFor) {
  const { parts, joints, lists, eyes, hands, traits } = recipe;
  Object.assign(t, traits);
  t.prop = { ...traits.prop };
  const skin = (t.mat = materialFor(traits.tone));
  const metal = sharedMetals();
  const far = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, metalness: 0.09 });
  const nodes = [];
  for (const part of parts) {
    let node;
    if (part.slot) {
      const mat = part.slot === 'skin' ? skin : part.slot === 'far' ? far : metal[part.slot];
      node = part.bones ? new THREE.SkinnedMesh(part.geometry, mat) : new THREE.Mesh(part.geometry, mat);
      node.receiveShadow = part.receive;
      node.castShadow = part.cast;
    } else node = new THREE.Group();
    node.name = part.name;
    node.visible = part.visible;
    node.position.fromArray(part.pose);
    node.quaternion.fromArray(part.pose, 3);
    node.scale.fromArray(part.pose, 7);
    if (part.parent >= 0) nodes[part.parent].add(node);
    nodes.push(node);
  }
  const ref = (id) => nodes[id];
  for (let i = 0; i < parts.length; i++) {
    const { bones, sphere } = parts[i];
    if (!bones) continue;
    const m = nodes[i];
    m.bind(new THREE.Skeleton(bones.map(ref), bones.map(matrixForBone)), identity);
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(sphere), sphere[3]);
  }
  for (const [k, index] of Object.entries(joints)) t[k] = ref(index);
  for (const [k, v] of Object.entries(lists)) t[k] = v.map(ref);
  const finger = ({ base, hinge, j }) => ({ base: ref(base), hinge: ref(hinge), j });
  t.eyes = eyes.map(({ iris, lid, side }) => ({ iris: ref(iris), lid: ref(lid), side }));
  t.hands = hands.map((h) => ({ ...h, thumb: finger(h.thumb), fingers: h.fingers.map(finger) }));
  t.body.scale.setScalar(t.s);
  const bounds = t.distanceMesh.boundingSphere;
  bounds.radius = t.height * 1.18;
  bounds.center.y = t.height * 0.44;
}

export class RigLibrary {
  constructor(limit = 29) {
    this.limit = limit;
    this.entries = new Map();
    this.ready = false;
    this.hits = 0;
    this.misses = 0;
    this.prepared = 0;
  }
  // Keep a few requests in flight even while the main thread renders. The
  // single worker answers in FIFO order. A synchronous fallback can win a
  // race without ever replacing a surface in use by a living character.
  warm(open) {
    if (this.busy || this.ready) return;
    const queue = starters();
    const pending = [];
    let worker;
    const stop = () => {
      worker?.terminate();
      this.busy = false;
      this.ready = true;
    };
    const pump = () => {
      try {
        while (pending.length < 3 && queue.length) {
          const spec = queue.shift();
          const id = key(spec);
          if (this.entries.has(id)) continue;
          pending.push(id);
          worker.postMessage(spec);
        }
        if (!pending.length) stop();
      } catch {
        stop();
      }
    };
    try {
      worker = open();
      this.busy = true;
      worker.onmessage = ({ data }) => {
        if (!this.busy) return;
        const id = pending.shift();
        if (!this.entries.has(id)) {
          this.entries.set(id, prepare(data));
          this.prepared++;
          this.trim();
        }
        pump();
      };
      worker.onmessageerror = stop;
      worker.onerror = (e) => {
        e.preventDefault();
        stop();
      };
      pump();
    } catch {
      stop();
    }
  }
  acquire(t, opts, materialFor) {
    const variants = roster[t.type] || roster.normal;
    const seed = opts.seed ?? variants[t.seed % variants.length];
    const spec = fighterSpec(t.type, seed, t.height > 50, opts.tone);
    const id = key(spec);
    let entry = this.entries.get(id);
    if (entry) {
      this.hits++;
      this.entries.delete(id);
    } else {
      this.misses++;
      entry = prepare(bakeRig(spec).recipe);
    }
    this.entries.set(id, entry);
    entry.alive++;
    t.rigEntry = entry;
    assemble(t, entry.recipe, materialFor);
    this.trim();
  }
  trim() {
    if (this.entries.size <= this.limit) return;
    for (const [id, entry] of this.entries) {
      if (entry.alive) continue;
      this.entries.delete(id);
      for (const g of entry.surfaces) g.dispose();
      if (this.entries.size <= this.limit) break;
    }
  }
  release(t) {
    if (!t.rigEntry) return;
    t.rigEntry.alive--;
    t.rigEntry = null;
    t.distanceMesh.skeleton.dispose();
    t.distanceMesh.material.dispose();
    for (const batch of t.batches) batch.skeleton.dispose();
    t.mat.dispose();
    this.trim();
  }
  collectSurfaces(geometries) {
    for (const entry of this.entries.values()) for (const g of entry.surfaces) geometries.add(g);
  }
}
export function bindFighter(t, opts, materialFor) {
  const store = (t.game.rigs ??= new RigLibrary());
  store.acquire(t, opts, materialFor);
}
export function releaseFighter(t) {
  t.game.rigs.release(t);
}
