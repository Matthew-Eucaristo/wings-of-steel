// The timer is wall time spent in the simulation, including slow motion.
// Best records compare adjusted times within the same district.
export function rankRun(time, chain, perfects) {
  const bonus = (Math.max(1, chain) - 1) * 0.45 + perfects * 0.24;
  const score = Math.max(0.01, time - bonus);
  const medal = chain >= 5 && score <= 14 ? 'GOLD' : chain >= 3 && score <= 24 ? 'SILVER' : 'BRONZE';
  return { time, score, bonus, chain, perfects, medal };
}

export function validResult(record) {
  if (!record || typeof record !== 'object') return false;
  const { time, score, chain, perfects } = record;
  if (
    !Number.isInteger(chain) ||
    chain < 0 ||
    chain > 5 ||
    !Number.isInteger(perfects) ||
    perfects < 0 ||
    perfects > 5
  )
    return false;
  if (!Number.isFinite(time) || time <= 0 || !Number.isFinite(score) || score <= 0) return false;
  return Math.abs(score - rankRun(time, chain, perfects).score) < 0.001;
}

// One live opponent, at most one award per unique return stroke.
// A clean chain and a fast clear both matter for a gold duel.
export const challengers = Object.freeze({
  town: { type: 'armored', height: 20, title: 'Armored', gold: 10 },
  ramparts: { type: 'founder', height: 24, title: 'Sovereign', gold: 9 },
  forest: { type: 'beast', height: 19, title: 'Siege Hurler', gold: 9 },
  aqueduct: { type: 'warhammer', height: 20, title: 'Forge Sentinel', gold: 11 },
  spire: { type: 'warhammer', height: 22, title:'Forge Sentinel', gold: 11 },
  airyard: { type: 'armored', height: 22, title: 'Armored', gold: 11 },
});

export function duelResult(arena, time, crosses) {
  const bonus = Math.min(crosses, 3) * 0.4;
  const score = Math.max(0.01, time - bonus);
  const target = challengers[arena].gold;
  const medal =
    crosses >= 2 && score <= target ? 'GOLD' : crosses >= 1 && score <= target * 2 ? 'SILVER' : 'BRONZE';
  return { time, crosses, bonus, score, medal };
}

export function duelRecord(id, data) {
  if (!Object.hasOwn(challengers, id) || !data || typeof data !== 'object') return;
  const { time, crosses, score } = data;
  if (!Number.isFinite(time) || time <= 0 || !Number.isSafeInteger(crosses) || crosses < 0 || crosses > 999)
    return;
  const result = duelResult(id, time, crosses);
  if (Number.isFinite(score) && Math.abs(result.score - score) < 0.001) return result;
}
