// Only the current sortie retains a checkpoint. Use the original owners as
// keys so a reloaded section can never inherit a neighbour's hit points.
export function terrainState(world) {
  const damage = new Map();
  for (const h of world.houses) if (h.hp < h.maxHp) damage.set(h, h.hp);
  for (const h of world.market.stalls) if (h.hp < h.maxHp) damage.set(h, h.hp);
  for (const pier of world.ramparts.changed) {
    for (const block of pier.blocks) if (block.hp < block.maxHp) damage.set(block, block.hp);
  }
  return damage;
}

// Rewind colliders and meshes together. No second collapse, blast damage,
// debris or scoring events when revisiting an already destroyed street.
export function rewindBuilding(h, world, damage) {
  h.hp = damage?.get(h) ?? h.maxHp;
  h.damaged = h.hp < h.maxHp;
  const fallen = h.hp <= 0;
  if (fallen === h.dead) return false;
  h.dead = fallen;
  if (h.ob) h.ob.dead = fallen;
  for (const c of h.cols) {
    if (fallen) world.col.remove(c);
    else world.col.add(c);
  }
  world.shelter.invalidate(h);
  return true;
}
