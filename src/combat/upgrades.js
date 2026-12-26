const UPGRADE_POOL = [
  {
    id: 'blade',
    title: 'Ultrahard Steel',
    desc: 'Blade wear −28% & slash damage +15%',
    apply: (p) => {
      p.mods.bladeSaver *= 0.72;
      p.mods.damageBonus *= 1.15;
    },
  },
  {
    id: 'turbine',
    title: 'Dual Vector Turbine',
    desc: 'Momentum boost & reel speed +18%',
    apply: (p) => {
      p.mods.thrustBonus *= 1.18;
    },
  },
  {
    id: 'hook',
    title: 'High-Torque Winch',
    desc: 'Cable speed +28% & grapple range +25m',
    apply: (p) => {
      p.mods.hookSpeedBonus *= 1.28;
      p.mods.hookRangeBonus += 25;
    },
  },
  {
    id: 'spear',
    title: 'Ordnance Rack',
    desc: '+2 Thunder Spear capacity & full restock',
    apply: (p) => {
      p.mods.maxSpearBonus += 2;
      p.spears = p.maxSpears;
    },
  },
  {
    id: 'valve',
    title: 'Pressure Regulator',
    desc: 'Gas consumption -25% & +1 spare canister',
    apply: (p) => {
      p.mods.gasSaver *= 0.75;
      p.mods.cylinderBonus = Math.min(6 - p.classDef.cylinders, p.mods.cylinderBonus + 1);
      p.gasCylinders = p.maxCylinders;
      p.gas = 100;
    },
  },
  {
    id: 'spin',
    title: 'Spiral Mastery',
    desc: 'Spiral Slash charge rate +45%',
    apply: (p) => {
      p.mods.spinRateBonus *= 1.45;
    },
  },
  {
    id: 'medic',
    title: 'Field Medic Kit',
    desc: 'Full heal now & vitals recover 2× faster',
    apply: (p) => {
      p.mods.regenBonus *= 2;
      p.hp = 100;
    },
  },
  {
    id: 'reach',
    title: 'Lunge Harness',
    desc: 'Nape execution lock-on range +8m',
    apply: (p) => {
      p.mods.execRangeBonus += 8;
    },
  },
];

const weaponPerks = new Set(['spin', 'reach', 'blade']);
const sidearms = [
  {
    id: 'drum',
    title: 'Extended Magazines',
    desc: '+4 rounds per magazine and a full refill',
    apply: (p) => {
      const st = p.pistols;
      st.maxAmmo += 4;
      st.ammo = st.maxAmmo;
      st.reserveMags = 8;
      st.reloadT = 0;
    },
  },
  {
    id: 'breech',
    title: 'Quick Breech',
    desc: 'Reload time −25% and shorter firing delay',
    apply: (p) => {
      const st = p.pistols;
      st.reloadTime = Math.max(0.24, st.reloadTime * 0.75);
      st.interval = Math.max(0.085, st.interval * 0.86);
      st.reloadT = Math.min(st.reloadTime, st.reloadT);
    },
  },
  {
    id: 'rounds',
    title: 'Hardened Rounds',
    desc: 'Pistol damage +20%',
    apply: (p) => {
      p.mods.damageBonus *= 1.2;
    },
  },
];

// Only offer perks that the equipped weapon can use, including in a
// long-running endless defense where the magazine perks can reach their caps.
export function upgradesFor(player) {
  const pistol = player.combatStyle === 'pistols';
  const available = UPGRADE_POOL.filter((item) => !pistol || !weaponPerks.has(item.id));
  if (pistol) {
    for (const item of sidearms) {
      if (item.id === 'breech' && player.pistols.reloadTime <= 0.24) continue;
      if (item.id === 'drum' && player.pistols.maxAmmo >= 28) continue;
      available.push(item);
    }
  }
  return available;
}
