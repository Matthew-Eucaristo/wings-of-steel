import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPistolState, updatePistols, reloadPistols } from '../src/combat/weapons.ts';
import { upgradesFor } from '../src/combat/upgrades.js';

function makePlayer(mode = 'campaign') {
  const sound = [];
  return {
    combatStyle: 'pistols',
    pistols: createPistolState(),
    mods: { damageBonus: 1 },
    model: { triggerReloadAnim() {} },
    game: {
      mode,
      audio: {
        click() {
          sound.push('out');
        },
        bladeSwap() {
          sound.push('loaded');
        },
      },
      hud: { toast() {} },
    },
    sound,
  };
}
test('weapon upgrades fit the loadout and stop at the cap', () => {
  const p = makePlayer();
  const pool = upgradesFor(p);
  assert.ok(!pool.some((item) => ['blade', 'spin', 'reach'].includes(item.id)));
  const perk = (id) => upgradesFor(p).find((item) => item.id === id);
  assert.ok(perk('breech') && perk('drum'));
  for (let i = 0; i < 7; i++) {
    perk('drum')?.apply(p);
    perk('breech')?.apply(p);
  }
  assert.equal(p.pistols.maxAmmo, 28);
  assert.equal(p.pistols.reloadTime, 0.24);
  assert.equal(perk('breech'), undefined);
  assert.equal(perk('drum'), undefined);
  perk('rounds').apply(p);
  assert.equal(p.mods.damageBonus, 1.2);
  p.combatStyle = 'blades';
  assert.ok(perk('blade') && !perk('rounds'));
});

test('an interrupted reload cannot spend two magazines', () => {
  const p = makePlayer();
  p.pistols.ammo = 2;
  reloadPistols(p);
  updatePistols(p, 0.2);
  reloadPistols(p);
  updatePistols(p, 0.53);
  assert.equal(p.pistols.ammo, 12);
  assert.equal(p.pistols.reserveMags, 7);
  assert.equal(p.pistols.reloadT, 0);
  assert.deepEqual(p.sound, ['out', 'loaded']);
});

test('empty magazines rate-limit feedback and training always allows a reload', () => {
  const p = makePlayer();
  p.pistols.ammo = 0;
  p.pistols.reserveMags = 0;
  for (let i = 0; i < 30; i++) {
    reloadPistols(p);
    updatePistols(p, 1 / 60);
  }
  assert.equal(p.sound.length, 1);
  assert.equal(p.pistols.ammo, 0);
  p.game.mode = 'training';
  reloadPistols(p);
  updatePistols(p, 1);
  assert.equal(p.pistols.ammo, 12);
  assert.equal(p.pistols.reserveMags, 0);
});
