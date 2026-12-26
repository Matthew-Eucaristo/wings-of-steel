import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const identity = new THREE.Matrix4();

// High-detail fighters retain their original surface attributes. One material
// can draw many rigid limbs when the vertices use the joint as their local
// frame. Keep detachable subtrees in separate batches, and do not absorb a
// mesh with independent animation, visibility or children.
function batch(parent, parts, bounds) {
  const pieces = [];
  const joints = [];
  for (const mesh of parts) {
    const g = mesh.geometry;
    mesh.updateMatrix();
    g.applyMatrix4(mesh.matrix);
    const count = g.attributes.position.count;
    let slot = joints.indexOf(mesh.parent);
    if (slot === -1) slot = joints.push(mesh.parent) - 1;
    const slots = new Uint16Array(count * 4);
    const weights = new Uint8Array(count * 4);
    for (let i = 0; i < count * 4; i += 4) {
      slots[i] = slot;
      weights[i] = 255;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(slots, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    if (!g.index) {
      const indices = new Uint16Array(count);
      for (let j = 0; j < count; j++) indices[j] = j;
      g.setIndex(new THREE.BufferAttribute(indices, 1));
    }
    pieces.push(g);
  }
  const geometry = mergeGeometries(pieces, false);
  const m = new THREE.SkinnedMesh(geometry, parts[0].material);
  m.castShadow = parts[0].castShadow;
  m.receiveShadow = parts[0].receiveShadow;
  m.name = 'Articulated surface';
  m.bind(
    new THREE.Skeleton(
      joints,
      joints.map(() => new THREE.Matrix4()),
    ),
    identity,
  );
  m.boundingSphere = bounds.clone();
  for (const piece of parts) {
    piece.removeFromParent();
    piece.geometry.dispose();
  }
  parent.add(m);
  return m;
}

export function batchRigidSurfaces(parent, keep, branches, bounds) {
  const groups = new Map();
  // Geometry created for a single actor belongs to that actor. Skip reused
  // geometry even inside this hierarchy: transforming it twice would corrupt it.
  const owned = new Set(),
    shared = new Set();
  const visit = (node) => {
    if (branches.has(node)) return;
    if (node.isMesh) {
      const g = node.geometry;
      if (owned.has(g)) shared.add(g);
      owned.add(g);
      if (!node.isSkinnedMesh && !node.children.length && !keep.has(node) && node.visible) {
        const key = [
          node.material.id,
          node.castShadow,
          node.receiveShadow,
          Object.keys(g.attributes).sort().join('/'),
        ].join('.');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(node);
      }
    }
    for (const child of node.children) visit(child);
  };
  visit(parent);
  const batches = [];
  for (const group of groups.values()) {
    const parts = group.filter((m) => !shared.has(m.geometry));
    if (parts.length < 2) continue;
    batches.push(batch(parent, parts, bounds));
  }
  return batches;
}

export function batchSentinel(t, keep) {
  const sockets = new Set(t.elbows);
  const batches = batchRigidSurfaces(
    t.body,
    keep,
    sockets,
    new THREE.Sphere(new THREE.Vector3(0, 4.7, 0), 9.8),
  );
  for (const elbow of sockets) {
    batches.push(
      ...batchRigidSurfaces(elbow, keep, new Set(), new THREE.Sphere(new THREE.Vector3(0, -1.4, 0), 3.2)),
    );
  }
  return batches;
}
