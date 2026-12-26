// The worker owns the draft once. Only typed arrays, local transforms and
// joint references cross the boundary. In particular, no Three runtime IDs,
// random UUIDs, DOM textures, WebGL resources or live combat state cross it.
import { packStream } from './packed.js';
import { createRig, sharedMetals } from './forge.js';

const branches = [
  'root',
  'body',
  'hips',
  'spine',
  'chest',
  'neck',
  'napeScar',
  'napePlateMesh',
  'head',
  'jaw',
  'gullet',
  'heldRock',
  'distanceMesh',
];
const chains = ['shoulders', 'elbows', 'wrists', 'stumps', 'thighs', 'knees', 'ankles', 'batches'];

export function bakeRig(spec) {
  const model = createRig(spec);
  const nodes = [],
    ids = new Map(),
    transfer = [];
  model.root.traverse((o) => {
    ids.set(o, nodes.length);
    nodes.push(o);
  });
  const id = (o) => {
    if (!ids.has(o)) throw Error('Unattached joint in ' + spec.type);
    return ids.get(o);
  };
  const slots = new Map(Object.entries(sharedMetals()).map(([name, mat]) => [mat, name]));
  slots.set(model.mat, 'skin');
  slots.set(model.distanceMesh.material, 'far');
  function stream(a, name = 'index') {
    const stored = packStream(name, a);
    transfer.push(stored.array.buffer);
    return stored;
  }
  const parts = nodes.map((o) => {
    const part = {
      parent: o === model.root ? -1 : id(o.parent),
      name: o.name,
      pose: [...o.position, ...o.quaternion, ...o.scale],
      visible: o.visible,
    };
    if (!o.isMesh) return part;
    const g = o.geometry;
    part.slot = slots.get(o.material);
    if (!part.slot) throw Error('Missing material for ' + spec.type);
    part.cast = o.castShadow;
    part.receive = o.receiveShadow;
    if (g.index) part.index = stream(g.index);
    part.attributes = Object.entries(g.attributes).map(([name, a]) => [name, stream(a, name)]);
    // Skin indices address joints directly in local space. The inverse
    // bind matrices of both the close mesh and far impostor are identity.
    if (o.isSkinnedMesh) {
      part.bones = o.skeleton.bones.map(id);
      part.sphere = [...o.boundingSphere.center, o.boundingSphere.radius];
    }
    return part;
  });
  const joints = {},
    lists = {};
  for (const name of branches) if (model[name]) joints[name] = id(model[name]);
  for (const name of chains) lists[name] = model[name].map(id);
  const eyes = model.eyes.map(({ iris, lid, side }) => ({ iris: id(iris), lid: id(lid), side }));
  const finger = (f) => ({ base: id(f.base), hinge: id(f.hinge), j: f.j });
  const hands = model.hands.map((h) => ({
    side: h.side,
    close: h.close,
    splay: h.splay,
    thumb: finger(h.thumb),
    fingers: h.fingers.map(finger),
  }));
  const { jawY0, jawDrop, gape, blinkT, blinkInterval, prop, tone } = model;
  return {
    recipe: {
      parts,
      joints,
      lists,
      hands,
      eyes,
      traits: { jawY0, jawDrop, gape, blinkT, blinkInterval, prop, tone },
    },
    transfer: [...new Set(transfer)],
  };
}
