import { terrainState } from './terrain.js';
import { overlook } from './perch.js';

// A checkpoint belongs to one sortie on one map. Never serialize Three
// objects, actor references or credit for kills into the user's preferences.
function crossing(ride) {
  if (!ride) return null;
  if (ride.bellMode) return ride.path.snapshot();
  const { phase, age, saved, strikes, integrity, signals, lastSignal, distance } = ride.path;
  const state = { phase, age, saved, strikes, integrity };
  return ride.railMode
    ? { state: { ...state, signals, lastSignal, distance }, wheels: travel(ride.signals) }
    : { state, station: ride.path.origin.z };
}
const travel = (rig) => rig?.posts.map((p) => p.travel);
function wind(rig, values) {
  if (!rig) return;
  rig.posts.forEach((post, i) => (post.travel = values[i]));
  rig.count = values.filter((t) => t >= 1).length;
  rig.priority = rig.posts.find((p) => p.travel < 1);
}

export function checkpoint(g, plan = null) {
  if (
    !g.wave ||
    g.wave >= g.maxWave ||
    g.mode !== 'campaign' ||
    g.net.active ||
    g.story.school ||
    g.won ||
    g.player.dead
  )
    return null;
  const p = g.player,
    e = g.engineers;
  if (e.dispatch && !e.dispatch.path.docked) return null;
  const { gas, gasCylinders, blade, bladeSets, spears } = p;
  const { ammo, maxAmmo, reserveMags, interval, reloadTime } = p.pistols;
  return {
    phase: g.wave + 1,
    chapter: g.chapterIdx,
    level: g.prefs.difficulty,
    arena: g.arena,
    kills: g.kills,
    squadKills: g.squadKills,
    stats: { ...g.stats },
    mods: { ...p.mods },
    supply: { gas, gasCylinders, blade, bladeSets, spears },
    pistols: { ammo, maxAmmo, reserveMags, interval, reloadTime },
    damage: terrainState(g.world),
    district: e.districtHP,
    convoy: e.convoyHP,
    seal: e.sealProgress,
    z: e.convoyPos.z,
    rescued: e.rescue?.delivered,
    catches: e.rescue?.catches,
    farthest: e.rescue?.farthest,
    beacons: e.signals?.lit,
    flight: e.signals?.school?.trial.save(),
    shortcut: e.signals?.school?.shortcut,
    forest: e.hunt?.snapshot(),
    guns: e.batteries?.posts.map((p) => p.hp),
    wheels: travel(e.winches),
    route: crossing(e.dispatch),
    plan: plan && { ...plan, types: plan.types.slice(), file: 0, leader: null },
  };
}
export function available(g) {
  const mark = g.checkpoint;
  return !!(
    mark &&
    g.started &&
    !g.won &&
    !g.net.active &&
    g.mode === 'campaign' &&
    mark.chapter === g.chapterIdx &&
    mark.arena === g.arena &&
    mark.level === g.prefs.difficulty &&
    mark.phase > 1 &&
    mark.phase <= g.maxWave
  );
}
export function showCheckpoint(g, mark) {
  g.checkpoint = mark;
  const enabled = available(g);
  const local = g.prefs.language === 'id';
  for (const el of document.querySelectorAll('[data-checkpoint]')) {
    el.classList.toggle('hidden', !enabled);
    el.textContent = enabled ? (local ? 'ULANGI FASE ' : 'RETRY PHASE ') + mark.phase : '';
  }
  document.getElementById('prestart').textContent = enabled
    ? local
      ? 'ULANGI BAB'
      : 'RESTART CHAPTER'
    : local
      ? 'ULANGI'
      : 'RESTART';
  const retry = document.getElementById('retry');
  retry.classList.toggle('ghost', enabled);
  retry.classList.toggle('primary-btn', !enabled);
  retry.textContent = enabled ? (local ? 'ULANGI BAB' : 'RESTART CHAPTER') : local ? 'COBA LAGI' : 'RETRY';
}

export function regroup(g, mark, elapsed, restarts) {
  const p = g.player,
    e = g.engineers;
  g.wave = mark.phase - 1;
  g.kills = mark.kills;
  g.countedKills = mark.kills;
  g.squadKills = mark.squadKills;
  // Keep the real mission clock across failed attempts. Chain, targeting,
  // wounds, tension and every other transient effect start clean.
  g.stats = { ...mark.stats, time: Math.max(elapsed, mark.stats.time), restarts: restarts + 1 };
  Object.assign(p.mods, mark.mods);
  Object.assign(p, mark.supply);
  Object.assign(p.pistols, mark.pistols);
  e.districtHP = mark.district;
  e.convoyHP = mark.convoy;
  e.sealProgress = mark.seal;
  e.convoyPos.z = mark.z;
  e.wagon.position.copy(e.convoyPos);
  if (e.dispatch) {
    const r = e.dispatch;
    Object.assign(r.path, mark.route.state);
    if (r.bellMode) r.restore();
    else if (r.railMode) wind(r.signals, mark.route.wheels);
    else {
      r.path.origin.z = mark.route.station;
      r.ship.place(r.path.origin);
    }
  } else if (e.mode === 'campaign') {
    g.world.setSealProgress(mark.seal, !!e.winches);
    p.pos.copy(
      mark.z > 151
        ? g.world.rampartsSpawn
        : overlook(
            g.world.houses.filter((h) => !h.dead),
            g.world.playerSpawn,
          ),
    );
    if (e.winches) {
      wind(e.winches, mark.wheels);
      e.winches.pose(0);
    }
  } else if (e.hunt) {
    e.hunt.restore(mark.forest);
    p.pos.copy(g.world.forestSpawn);
  } else if (e.rescue) {
    e.rescue.delivered = mark.rescued;
    e.rescue.catches = mark.catches ?? 0;
    e.rescue.farthest = mark.farthest ?? 0;
    e.rescue.wave = g.wave;
    e.rescue.position(g, 0);
    p.pos.copy(e.rescue.home);
  } else if (e.signals) {
    e.signals.lit = mark.beacons;
    e.signals.wave = g.wave;
    e.signals.updateLights(0);
    const last = e.signals.points[mark.beacons - 1];
    if (last) {
      // Keep the starting camera boom clear of the tall central beacon.
      const west = mark.beacons === 1;
      p.pos.set(last.x + (west ? 6.2 : -5.8), last.y - 4.66, last.z - 1.45);
    }
  } else if (e.batteries) {
    const line = e.batteries;
    line.posts.forEach((post, i) => (post.hp = mark.guns[i]));
    line.priority = line.posts.find((post) => post.hp > 0);
    line.sync(0);
  }
  g.cam.target.copy(p.pos);
  showCheckpoint(g, mark);
}

// Mark only new kills for the lifetime total, even on a repeat death
// callback or after continuing a successful campaign into endless mode.
export function claimKills(g) {
  const count = Math.max(0, g.kills - (g.countedKills || 0));
  g.countedKills = g.kills;
  return count;
}
