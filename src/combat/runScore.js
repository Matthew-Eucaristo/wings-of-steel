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
