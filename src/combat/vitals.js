// One source for the single-player rigs and target-hunt relay.
export const BOSS_HIT_CAP = 0.4;
export function napeHealth(type) {
  switch (type) {
    case 'founder':
      return 920;
    case 'beast':
    case 'warhammer':
    case 'armored':
      return 680;
    case 'tank':
      return 560;
    case 'sprinter':
      return 160;
    case 'crawler':
      return 140;
    case 'abnormal':
      return 280;
    default:
      return 250;
  }
}
export function napeArmor(type) {
  return type === 'armored' ? 620 : type === 'warhammer' ? 420 : 0;
}
