import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Matrix4, MeshStandardMaterial, ShaderLib } from 'three';
import { Sunfield, combineSun, placeCaster } from '../src/sunfield.js';
import { Shelter } from '../src/shelter.js';
import { VCylinder, Convex, boxPlanes } from '../src/collision.js';

function mockWorld() {
  const world = {
    shelter: new Shelter(),
    sun: { castShadow: true },
    overcast: { value: 0 },
    sunDir: new Vector3(0.89, 0.38, 0.09).normalize(),
    gameRef: { arena: 'town', quality: 2, started: true, cam: { customizing: false } },
  };
  let buffer = 'output';
  const renderer = {
    setRenderTarget(next) {
      buffer = next;
    },
    getRenderTarget() {
      return buffer;
    },
    render() {},
    clear() {},
  };
  const field = new Sunfield(world);
  const house = new Convex(new Vector3(63, 6, -9), 0.3, boxPlanes(6, 6, 4), 12);
  house.house = { h: 12, dead: false, top: 16 };
  const stack = new VCylinder(124, 18, 4, 0, 42, { surface: 'stone' });
  const tree = new VCylinder(24, -284, 4, 0, 79, { surface: 'wood' });
  world.shelter.bake([house, stack, tree]);
  return { world, field, renderer, house: house.house };
}

test('distant sun uses the same centres and heights as standing structures', () => {
  const { world, field, renderer, house } = mockWorld();
  const m = new Matrix4(),
    p = new Vector3();
  field.update(renderer);
  assert.equal(field.stones.count, 3);
  assert.equal(field.crowns.count, 1);
  field.stones.getMatrixAt(0, m);
  p.setFromMatrixPosition(m);
  assert.equal(p.x, 63);
  assert.equal(p.z, -9);
  assert.ok(p.y > 6 && p.y < 8);
  p.applyMatrix4(field.uniforms.uSunSpace.value);
  assert.ok(p.toArray().every((k) => k > 0.05 && k < 0.95));
  const change = (dead) => {
    house.dead = dead;
    world.shelter.invalidate(house);
    assert.ok(world.shelter.flush());
    assert.equal(field.update(renderer), true);
    assert.equal(field.update(renderer), false);
  };
  change(true);
  assert.equal(field.stones.count, 2);
  assert.equal(placeCaster(world.shelter.casters[0], m), false);
  change(false);
  assert.equal(field.stones.count, 3);
  assert.equal(field.count, 3);
  assert.equal(renderer.getRenderTarget(), 'output');
  field.release();
});

test('the outer pass ignores camera motion, tracks sun and quality and rebinds after context loss', () => {
  const { world, field, renderer } = mockWorld(),
    g = world.gameRef;
  assert.ok(field.update(renderer));
  assert.equal(field.rt.width, 1536);
  for (let j = 0; j < 121; j++) {
    g.cam.position = new Vector3(j, j, j);
    assert.equal(field.update(renderer), false);
  }
  world.sunDir.set(0.5, 0.87, 0).normalize();
  assert.ok(field.update(renderer));
  g.quality = 1;
  assert.ok(field.update(renderer));
  assert.equal(field.rt.width, 1024);
  g.arena = 'airyard';
  const root = { visible: true, position: new Vector3(665, 149, -21) };
  g.engineers = { dispatch: { ship: { root } } };
  assert.ok(field.update(renderer));
  assert.ok(field.fleet.visible);
  root.position.z = 45;
  assert.equal(field.update(renderer), false);
  assert.deepEqual(field.uniforms.uPostShadow.value.toArray(), [665, 149, 45, 1]);
  root.visible = false;
  assert.equal(field.update(renderer), false);
  assert.equal(field.uniforms.uPostShadow.value.w, 0);
  assert.equal(field.count, 4);
  g.engineers.dispatch={railMode:true};
  assert.ok(field.update(renderer));
  assert.ok(field.viaduct.visible && field.fleet.visible);
  assert.equal(field.uniforms.uPostShadow.value.w,0);
  assert.ok(field.camera.right>500);
  assert.ok(!field.update(renderer));
  g.started = false;
  g.story = { active: false };
  assert.equal(field.update(renderer), false);
  assert.equal(field.uniforms.uOutdoor.value, 0);
  world.sun.castShadow = false;
  g.started = true;
  assert.equal(field.update(renderer), false);
  field.release();
  assert.equal(field.rt, null);
  assert.equal(field.uniforms.uLandDepth.value, null);
  world.sun.castShadow = true;
  assert.ok(field.update(renderer));
  assert.ok(field.uniforms.uLandDepth.value.isDepthTexture);
  assert.equal(field.count, 6);
  field.release();
});

test('outer shadows hook the r170 directional lookup once and preserve standard material customization', () => {
  const { field } = mockWorld();
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (sh) => {
    sh.uniforms.existing = { value: true };
  };
  const sh = { ...ShaderLib.standard, uniforms: {} };
  field.receive(material);
  material.onBeforeCompile(sh);
  assert.equal(sh.uniforms.existing.value, true);
  assert.ok(sh.vertexShader.includes('uniform mat4 uSunSpace;'));
  assert.equal(combineSun.match(/districtSun\(getShadow/g)?.length, 1);
  assert.ok(sh.fragmentShader.includes(combineSun));
  assert.ok(!sh.fragmentShader.includes('#include <lights_fragment_begin>'));
  field.release();
});
