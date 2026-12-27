import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { face, front, sculptFace } from '../src/entities/face.js';
import { fitAccessories } from '../src/entities/accessories.js';
import { glove } from '../src/air/gloves.js';
import { assembleUniform } from '../src/entities/tailor.js';

const make = (g, m, p, x = 0, y = 0, z = 0) => {
  const mesh = new T.Mesh(g, m);
  p.add(mesh);
  mesh.position.set(x, y, z);
  return mesh;
};
const group = (p, x = 0, y = 0, z = 0) => {
  const joint = new T.Group();
  joint.position.set(x, y, z);
  p.add(joint);
  return joint;
};
const cloth = () => new T.MeshStandardMaterial({ color: '#dec8a0' });
function pilot() {
  const head = new T.Group();
  const m = {
    skinMat: cloth(),
    irisMat: cloth(),
    bootsMat: cloth(),
    trimMat: cloth(),
    sheathMat: cloth(),
    ownedMats: [],
  };
  face(m, head, make);
  return { m, head };
}
test('the reduced pilot keeps the same cheek, jaw and nose profile', () => {
  const full = sculptFace(),
    lod = sculptFace(true);
  assert.ok(lod.index.count < full.index.count * 0.4);
  for (const g of [full, lod]) {
    const { position: p, color, normal } = g.attributes;
    assert.equal(color.count, p.count);
    for (let i = 0; i < p.count; i++) {
      assert.ok(Number.isFinite(normal.getZ(i)));
      const x = p.getX(i) * 1000,
        y = p.getY(i) * 1000,
        z = p.getZ(i) * 1000;
      if (Math.abs(x) < 67 && y >= 32 && y <= 117 && z > 20) assert.ok(Math.abs(front(x, y) - z) < 0.012);
    }
  }
  assert.ok(front(0, 65) > 104 && front(0, 65) < 110);
  assert.ok(front(34, 94) < front(34, 113));
});
test('speech deforms only the speaker and the inner lips clear the cheek at full travel', () => {
  const a = pilot(),
    b = pilot();
  assert.notEqual(a.m.eyes, b.m.eyes);
  const shader = () => ({ uniforms: {}, fragmentShader: '#include <color_fragment>' });
  const first = shader(),
    second = shader();
  a.m.irisMat.onBeforeCompile(first);
  b.m.irisMat.onBeforeCompile(second);
  a.m.eyes.z = 0.05;
  assert.equal(first.uniforms.faceAct.value.z, 0.05);
  assert.equal(second.uniforms.faceAct.value.z, 1);
  const p = a.m.mouthMesh.geometry.attributes.position;
  const base = b.m.mouthMesh.geometry.attributes.position;
  const still = base.array.slice();
  for (const smile of [-1, -0.27, 0.72, 1])
    for (const open of [0, 0.18, 0.69, 1])
      for (const round of [0, 0.65, 1]) {
        a.m.say(open, smile, round);
        const version = p.version;
        a.m.say(open, smile, round);
        assert.equal(p.version, version);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i) * 1000,
            y = p.getY(i) * 1000,
            z = p.getZ(i) * 1000;
          assert.ok(z > front(x, y) + 0.5);
          assert.ok(
            a.m.mouthMesh.geometry.boundingSphere.containsPoint(new T.Vector3().fromBufferAttribute(p, i)),
          );
        }
      }
  assert.deepEqual(base.array, still);
  assert.notDeepEqual(still, p.array);
  assert.notEqual(a.head.children[0].geometry, b.head.children[0].geometry);
});
test('the fitted mask and eyepiece clear the nose and leave the free eye unobstructed', () => {
  const { m, head } = pilot();
  const strap = cloth();
  fitAccessories(m, head, group, make, { strap, scar: cloth(), glass: cloth() });
  const ray = new T.Raycaster();
  head.updateMatrixWorld(true);
  function hit(root, x, y) {
    ray.set(new T.Vector3(x * 0.001, y * 0.001, 0.25), new T.Vector3(0, 0, -1));
    return ray.intersectObject(root, true)[0]?.point.z * 1000;
  }
  const { eyepatch, mask, visor } = m.accGroups;
  for (const y of [52, 57, 62, 66, 70]) {
    for (const x of [-15, -8, 0, 8, 15]) assert.ok(hit(mask, x, y) > front(x, y) + 0.5, 'mask ' + x + ' ' + y);
  }
  assert.ok(hit(eyepatch, -36, 94) > front(-36, 94) + 5);
  assert.ok(!(hit(eyepatch, 36, 94) > front(36, 94)));
  assert.ok(hit(visor, 0, 83) > front(0, 83));
});
test('the actor points, then regrips the letter using the same uniform and bone palette', () => {
  const root = new T.Group(),
    pelvis = group(root);
  const m = {
    root,
    pelvis,
    ownedMats: [],
    ownedGeos: [],
    bootsMat: cloth(),
    sheathMat: cloth(),
    trimMat: cloth(),
  };
  for (const side of [-1, 1]) glove(m, make, { strap: cloth() }, group(pelvis, side * 0.2, 1, 0), side);
  const { mesh } = assembleUniform(m, new Set());
  const tips = mesh.skeleton.bones;
  assert.ok(tips.length >= 28);
  const vertices = mesh.geometry.attributes.position;
  function pose(point, page) {
    m.gloves.forEach((f) => f(point, page, 1.14));
    root.updateMatrixWorld(true);
    return tips.map((b) => b.getWorldPosition(new T.Vector3()));
  }
  const neutral = pose(0, 0),
    page = pose(0, 1),
    out = pose(1, 0),
    returned = pose(0, 0);
  assert.ok(page.some((v, i) => v.distanceTo(out[i]) > 0.035));
  for (const [i, v] of neutral.entries()) assert.ok(v.distanceTo(returned[i]) < 1e-7);
  assert.equal(vertices, mesh.geometry.attributes.position);
  let meshes = 0;
  root.traverse((o) => {
    if (o.isMesh) meshes++;
  });
  assert.equal(meshes, 1);
});
