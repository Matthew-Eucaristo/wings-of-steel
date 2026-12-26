import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { CollisionWorld, Capsule } from '../src/collision.js';
import { Embers, ashDistance, emberTime } from '../src/entities/embers.js';

function actor(armor = new T.MeshStandardMaterial()) {
  const root = new T.Group(),
    mat = new T.MeshStandardMaterial();
  const mesh = new T.Mesh(undefined, mat);
  const plate = new T.Mesh(undefined, armor);
  const distanceMesh = new T.Mesh(undefined, armor);
  mesh.castShadow = plate.castShadow = true;
  root.add(mesh, plate, plate.clone(), distanceMesh);
  const hits = [];
  const capture = (p) => hits.push(p.clone().toArray());
  const nape = { c: new T.Vector3(29, 12, -36) };
  const t = {
    root,
    mat,
    distanceMesh,
    s: 2,
    deadT: 0,
    nape,
    seed: 500,
    game: { vfx: { steam: capture, wisp: capture, add: { spawn: capture } } },
    parts: [],
  };
  return { t, plate, mesh, hits, fx: new Embers(t) };
}
test('Dissolve timing follows the ragdoll without cutting the initial impact short', () => {
  assert.equal(emberTime(-1), 0);
  assert.equal(emberTime(2.05), 0);
  assert.equal(emberTime(8), 1);
  assert.equal(emberTime(12), 1);
  const { t, fx } = actor();
  t.deadT = 1.251;
  fx.update();
  assert.ok(!fx.detached(t.nape.c));
  t.deadT = 3.24;
  fx.update();
  const p = t.nape.c.clone();
  assert.ok(Math.abs(fx.radius - 3.2) < 1e-8 && fx.detached(p));
  t.nape.c.x += 12;
  fx.update();
  assert.ok(!fx.detached(p) && fx.detached(t.nape.c));
  assert.equal(fx.channels.uAshX.value, t.nape.c.x);
  const offset = new T.Vector3(-1.2, -4.5, 1.33);
  assert.ok(
    Math.abs(
      ashDistance(offset, new T.Vector3(), 1) -
        ashDistance(t.nape.c.clone().addScaledVector(offset, 2), t.nape.c, 2),
    ) < 1e-8,
  );
});
test('A half-burnt limb stays solid while the cable is released at its own point', () => {
  const { t, fx } = actor();
  const limb = { a: t.nape.c.clone(), b: t.nape.c.clone(), r: 0.85 };
  limb.b.x += 12;
  t.deadT = 3.5;
  fx.update();
  assert.ok(fx.detached(limb.a) && !fx.detached(limb.b));
  assert.equal(fx.gone(limb), false);
  t.deadT = 6.23;
  fx.update();
  assert.ok(fx.gone(limb));
});
test('Death material clones belong to one actor and share one masked depth pass', () => {
  const armor = new T.MeshStandardMaterial();
  const { plate, mesh, t, fx } = actor(armor);
  const other = actor(armor);
  fx.ignite();
  fx.ignite();
  assert.equal(fx.surfaces.size, 1);
  assert.equal(t.distanceMesh.material, armor);
  assert.equal(mesh.material, t.mat);
  assert.equal(t.root.children[2].material, plate.material);
  assert.notEqual(plate.material, other.plate.material);
  assert.equal(other.plate.material, armor);
  assert.equal(mesh.customDepthMaterial, plate.customDepthMaterial);
  for (const [source, mat] of [
    [T.ShaderLib.standard, plate.material],
    [T.ShaderLib.depth, mesh.customDepthMaterial],
  ]) {
    const sh = { ...source, uniforms: {} };
    mat.onBeforeCompile(sh);
    assert.ok(sh.vertexShader.indexOf('vAshPoint=') > sh.vertexShader.indexOf('#include <skinning_vertex>'));
    assert.match(sh.fragmentShader, /heatline.*discard/);
    assert.equal(sh.uniforms.uCinder, fx.channels.uCinder);
  }
  const disposed = [];
  for (const m of [armor, plate.material, fx.depth, t.mat])
    m.addEventListener('dispose', () => disposed.push(m));
  fx.dispose();
  assert.deepEqual(disposed, [mesh.customDepthMaterial, plate.material]);
});
test('The vent follows a seeded surface and ignores disabled colliders', () => {
  const { hits, t, fx } = actor(),
    again = actor();
  t.parts.push({ a: new T.Vector3(0, -999, 0), b: new T.Vector3(), r: 0.55 });
  t.deadT = 1.5;
  fx.update();
  assert.equal(hits.length, 0);
  again.t.parts = t.parts;
  again.t.deadT = 1.5;
  again.fx.update();
  t.parts.push({ a: t.nape.c.clone(), b: t.nape.c.clone(), r: 0.55 });
  for (let i = 1; i <= 60; i++) {
    t.deadT = again.t.deadT = 1.5 + i / 30;
    fx.update();
    again.fx.update();
  }
  assert.ok(hits.length > 15 && hits.every((p) => p[1] > 10));
  assert.deepEqual(hits, again.hits);
});
test('A partially consumed arm no longer blocks a grapple or projectile through the empty region', () => {
  const { t, fx } = actor();
  t.cinders = fx;
  const front = new T.Vector3(0, 5, 2),
    back = new T.Vector3(0, 5, 8);
  const raise = new T.Vector3(0, 10, 0),
    look = new T.Vector3(0, 0, 1);
  const arm = new Capsule(front, front.clone().add(raise), 0.55, { owner: t });
  const post = new Capsule(back, back.clone().add(raise), 0.66);
  const world = new CollisionWorld();
  world.dynamics.push(post, arm);
  const ray = (y) => world.raycast(new T.Vector3(0, y, 0), look, 50);
  assert.equal(ray(6).collider, arm);
  t.nape.c.copy(front);
  t.deadT = 3.24;
  fx.update();
  assert.equal(ray(6).collider, post);
  assert.equal(ray(14).collider, arm);
  world.dynamics.reverse();
  assert.equal(ray(6).collider, post);
});
