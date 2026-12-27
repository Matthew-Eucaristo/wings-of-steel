// Local missions only. Ranked trials, survival and the network share fixed rules.
export const LEVELS = Object.freeze({
  cadet: { pressure: -1, injury: 0.56, collision: 0.35, gas: 0.68, reserve: 42, rest: 9, supply: 2, heal: 46 },
  scout: { pressure: 0, injury: 1, collision: 0.72, gas: 1, reserve: 24, rest: 5, supply: 1, heal: 20 },
  veteran: { pressure: 1, injury: 1.24, collision: 1, gas: 1.12, reserve: 0, rest: 0, supply: 0, heal: 0 },
});
export const LEVEL_IDS = Object.freeze(Object.keys(LEVELS));
export function rules(game) {
  if (game.mode !== 'campaign' || game.story?.school) return null;
  const key = game.prefs?.difficulty;
  return Object.hasOwn(LEVELS, key) ? LEVELS[key] : LEVELS.scout;
}

export function impactDamage(game, damage, crash = false) {
  const level = rules(game);
  if (!level || damage <= 0 || !Number.isFinite(damage)) return damage;
  // A straight-on impact at maximum boost still costs more than half
  // the scout's health. A second one before recovery can end the run.
  const scaled = crash ? damage * level.collision : damage * level.injury;
  return Math.max(1, Math.round(scaled));
}

// A low-pressure hand pump makes a return to the depot possible even after
// spending the very last cylinder. It only runs at rest on solid ground.
export function pump(player, level, dt) {
  if (
    !level?.reserve ||
    player.dead ||
    player.grabbedBy ||
    !player.grounded ||
    player.platform ||
    player.gasCylinders !== 1 ||
    player.gas >= level.reserve ||
    player.gasReload > 0 ||
    player.speed > 9 ||
    player.gasOn ||
    player.hooked ||
    player.hurtAgo < 2 ||
    !(dt > 0)
  )
    return;
  player.gas = Math.min(level.reserve, player.gas + level.rest * dt);
}

export function fieldResupply(p, level) {
  if (!level?.supply || p.dead) return;
  p.gasReload = 0;
  p.gas = 100;
  p.gasCylinders = Math.min(p.maxCylinders, p.gasCylinders + level.supply);
  p.hp = Math.min(100, p.hp + level.heal);
  p.spears = Math.min(p.maxSpears, p.spears + 1);
  if (p.combatStyle === 'pistols') {
    p.pistols.reserveMags = Math.min(8, p.pistols.reserveMags + level.supply);
  } else {
    p.bladeSets = Math.min(p.classDef.blades, p.bladeSets + level.supply);
    p.blade = Math.min(100, p.blade + level.heal);
  }
}

const counts = [
  [4, 5, 6], // Barricade
  [4, 5, 6, 4], // Couriers
  [3, 4, 4, 3], // Redwoods · two rescues, an ambush and a running boss
  [6, 7, 8, 6], // Batteries
  [6, 7, 8, 9, 6], // Winches
  [5, 6, 6], // Beacons
];
// Leave space around the boss. The simultaneous attackers cap in Titan
// stays in effect on all three levels, including late reinforcements.
export function phaseSize(chapter, wave, level, boss) {
  const size = counts[chapter]?.[wave - 1];
  if (!size) return null;
  const factor = level?.pressure ?? 0;
  const count = size + (factor === 1 ? 3 : factor === -1 ? -1 : 0);
  const cap = Math.min(count, (boss ? 4 : 3 + Math.floor(chapter / 2) + Math.min(1, wave - 1)) + factor);
  return { count, cap, gap: Math.max(2.3, 4.3 - chapter * 0.18 - factor * 0.59 + (boss ? 0.8 : 0)) };
}
