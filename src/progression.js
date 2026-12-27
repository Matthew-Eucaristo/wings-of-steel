import { phaseSize } from './campaign/rules.js';

export const STORY_CHAPTERS = [
  {
    id: 'ch1',
    num: 'I',
    title: 'Breach of Halvard',
    arena: 'town',
    weather: 'dusk',
    waves: 3,
    convoy: true,
    boss: false,
    subtitle: 'Escort the engineers and raise a temporary barricade.',
    unlockReward: { type: 'cloak', id: 'crimson', label: 'Garrison Crimson Cloak' },
    loreTitle: 'Year 850 — The Sky Splits Open',
    loreDate: '14th of Autumn, 16:40',
    loreQuote: '“For a hundred years the stones kept watch. Then the thunder came without clouds.”',
    loreBody: 'When the Colossal silhouette rose above the southern masonry of Halvard District, the bells of the central clocktower rang three times before falling silent. Survey Corps Wing 4 scrambled from HQ rooftop with twelve minutes before the first Titans crossed the outer plaza. The engineers have enough timber to hold the breach for a night, if their wagon can make it past the market.',
  },
  {
    id: 'ch2',
    num: 'II',
    title: 'Shadow of the Clocktower',
    arena: 'town',
    weather: 'storm',
    waves: 4,
    convoy: false,
    rescue: true,
    boss: false,
    mix: { crawler: 0.18, abnormal: 0.12 },
    subtitle: 'Carry three stranded couriers from the market to HQ.',
    unlockReward: { type: 'accessory', id: 'goggles', label: 'Aviator Storm Goggles' },
    loreTitle: 'Rain on Cobblestones',
    loreDate: '14th of Autumn, 17:15',
    loreQuote: '“Never drop below the eaves when Abnormals hunt in the rain.”',
    loreBody: 'A sudden squall swept off the northern ridge, turning the half-timbered roofs slick and cloaking the avenues in mist. Fast low-slung Stalkers began vaulting onto the lower terraces while Abnormals ignored the garrison barricades altogether. Orrin, June and Kit climbed to the market roofs, each carrying a page from the register of families outside the wall. Veya lit three blue lamps to guide them home. She had lent her little sister a red coat that morning.',
  },
  {
    id: 'ch3',
    num: 'III',
    title: 'Canopy of Giants',
    hunt: true,
    arena: 'forest',
    weather: 'dawn',
    waves: 4,
    convoy: false,
    boss: 'beast',
    mix: { tank: 0.14, sprinter: 0.2 },
    subtitle: 'Free two stranded scouts. Snare the Siege Hurler on the forest road.',
    unlockReward: { type: 'rigFinish', id: 'obsidian', label: 'Night-Forged ODM Rig' },
    loreTitle: 'The Ninety-Meter Redwoods',
    loreDate: '15th of Autumn, 06:05',
    loreQuote: '“Between trunks that thick, a single cable swing can cross a hundred meters.”',
    loreBody: 'A boulder tore down the signal mast before dawn. Elsa and Pip cut the burning cable free and went over the edge with it. They have a flare each and one spare line apiece. Down on the western road, Dax has strung a length of the old cable between two redwoods. The next time the Hurler comes this way, he means to bring it to its knees.',
  },
  {
    id: 'ch4',
    num: 'IV',
    title: 'Bastion Under Siege',
    arena: 'ramparts',
    weather: 'moon',
    waves: 4,
    convoy: false,
    batteries: true,
    boss: 'warhammer',
    subtitle: 'Keep one of the two gate batteries firing against the Forge Sentinel.',
    unlockReward: { type: 'bladeAura', id: '#ffcc55', label: 'Solar Gold Alloy' },
    loreTitle: 'Lanterns Along the Breach',
    loreDate: '15th of Autumn, 21:30',
    loreQuote: '“When the cannons reload, the blades hold the line.”',
    loreBody: 'Night fell over the shattered southern wall. Only two gun crews remained on the road. The Forge Sentinel hammered at their platforms as the last engineer team dragged a stack of timber out of the flames. Every Thunder Spear and squad focus order counted as steel clashed against hardened bone plating under a pale moon.',
  },
  {
    id: 'ch5',
    num: 'V',
    title: 'Seal of Steel',
    arena: 'town',
    weather: 'dusk',
    waves: 5,
    convoy: true,
    boss: 'founder',
    winches: true,
    subtitle: 'Reel both gate winches and stop the Sovereign.',
    unlockReward: { type: 'crest', id: 'wings_gold', label: 'Commander Gold Wing Crest' },
    loreTitle: 'The Final Masonry Block',
    loreDate: '16th of Autumn, 17:50',
    loreQuote: '“Dedicate your momentum. Lock the gate.”',
    loreBody: 'The first barricade lasted one night. Now the engineers have a permanent iron seal, and no steam left to power the winding gear. A scout can still reach those wheels with a pair of hooks. Across the avenue, Dax threads a fresh spool and offers to race you.',
  },
  {
    id: 'ch6',
    num: 'VI',
    title: 'The Light We Owe',
    arena: 'aqueduct',
    weather: 'dawn',
    waves: 3,
    convoy: false,
    signals: true,
    boss: 'armored',
    mix: { sprinter: 0.18, crawler: 0.1 },
    subtitle: 'Light the three towers and clear a path for the refugees.',
    unlockReward: { type: 'cloak', id: 'sunrise', label: 'Beacon Keeper’s Cloak' },
    loreTitle: 'A Coat on the Bridge',
    loreDate: '17th of Autumn, 05:12',
    loreQuote: '“I told her to pack light. She took my good coat.”',
    loreBody: 'The last cart through the gate carried a ledger with thirty names still uncrossed. Veya spotted her sister’s name halfway down the page. She climbed the old waterworks to watch for a column of lanterns. In the fog she could see only one. Three signal towers once guided the canal boats home. With a fast pilot and a little fuel, their lamps could mark the way across the high bridge.',
  },
  {
    id:'ch7',
    num:'VII',
    title:'The Last Post',
    arena:'airyard',
    weather:'dusk',
    convoy:false,
    waves:3,
    dispatch:true,
    boss:'armored',
    subtitle:'Escort the Oriel. Protect the mail from winged raiders.',
    unlockReward:{type:'rigFinish',id:'brasswing',label:'Aster Postmaster Rig'},
    loreTitle:'A Seat on the Train',
    loreDate:'17th of Autumn, 17:18',
    loreQuote:'“I wrote the addresses on both sides. In case it rains.”',
    loreBody:'The rescue train pulled out of Aster just before noon. No one noticed the mailbag under the bench until Rhea came back to sweep the platform. Now the last of the day’s light is catching on the brass fittings of a little blue post ship. There are three moorings between the Oriel and the mountain pass. Something with wings is circling the first.',
  },
  {
    id: 'ch8',
    num: 'VIII',
    title: 'The Window Seat',
    arena: 'airyard',
    weather: 'dawn',
    convoy: false,
    waves: 3,
    dispatch: 'express',
    boss: 'armored',
    subtitle: 'Ride the Valley Line. Cut down the giants racing the train.',
    unlockReward: {type:'bladeAura',id:'#5ef6ea',label:'Valley Ice Blades'},
    loreTitle: 'Two Whistles',
    loreDate: '18th of Autumn, 05:44',
    loreQuote: '“You can tell it’s her by the way she knocks. Twice, then once more.”',
    loreBody: 'At dawn Rhea found the same train ticket in her coat for the third time. She kept checking the number. Car six. Seat twelve. Out on the loop the engine was still burning good winter coal, waiting for the signal to take the pass. From the roof of the mail shed she could see a little face at a window. Then she saw what was keeping pace with the train.',
  },
  {
    id: 'ch9',
    num: 'IX',
    title: 'The Ninth Bell',
    arena: 'spire',
    weather: 'aurora',
    convoy: false,
    waves: 3,
    dispatch: 'bell',
    boss: 'bell',
    subtitle: 'Disable three drives. Turn blue wheels to shelter villagers.',
    unlockReward: {type:'cloak',id:'aurora',label:'Northern Lights Cloak'},
    loreTitle: 'One Too Many',
    loreDate: '18th of Autumn, 21:06',
    loreQuote: '“Mum, that one’s walking.”',
    loreBody: 'The last light was gone when we stepped off the train. From the platform you could see all eight clock towers. My daughter pointed to each in turn. Then a ninth bell rang, low enough to shake snow out of the pines. I took her hand. Through the bars in the iron carriage, I saw someone lift a lantern.',
  },
];

export const BOSS_TYPES = ['armored', 'beast', 'warhammer', 'founder'];

export function waveDifficulty(mode, chapterIdx, wave, maxWave) {
  if (mode === 'endless') return (wave - 1) * 0.55;
  return chapterIdx + (wave - 1) / Math.max(1, maxWave - 1);
}

export function buildWavePlan(mode, chapterIdx, wave, maxWave, rnd = Math.random, level = null) {
  const d = waveDifficulty(mode, chapterIdx, wave, maxWave);
  const ch = mode === 'campaign' ? STORY_CHAPTERS[chapterIdx] : null;
  const size = ch ? phaseSize(chapterIdx, wave, level, ch.boss && wave === maxWave) : null;
  const count = size?.count ?? Math.round(Math.min(18, 5 + d * 1.6 + wave - 1));
  const weights = {
    normal: 1,
    sprinter: 0.15 + d * 0.05,
    crawler: d >= 0.5 ? 0.1 + d * 0.04 : 0,
    abnormal: d >= 0.8 ? 0.08 + d * 0.06 : 0,
    tank: d >= 1.5 ? 0.05 + d * 0.05 : 0,
  };
  for (const [k, v] of Object.entries(ch?.mix || {})) weights[k] += v;
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const types = [];
  for (let i = 0; i < count; i++) {
    let r = rnd() * total;
    for (const [k, v] of Object.entries(weights)) {
      r -= v;
      if (r <= 0) { types.push(k); break; }
    }
    if (types.length === i) types.push('normal');
  }
  if (size && wave === 1) {
    // Lead each new enemy family into view without hiding it in a crowd.
    types[0] = ['normal', 'crawler', 'sprinter', 'tank', 'abnormal', 'sprinter'][chapterIdx];
    if (chapterIdx === 0) types[1] = 'normal';
  }
  let boss = null;
  if (mode === 'campaign' && wave === maxWave && typeof ch?.boss === 'string') boss = ch.boss;
  else if (mode === 'endless' && wave % 3 === 0) boss = BOSS_TYPES[(wave / 3 - 1) % BOSS_TYPES.length];
  return {
    types,
    boss,
    file: 0,
    leader: null,
    aliveCap: size?.cap ?? Math.round(Math.min(10, 4 + d * 1.1)),
    groupGap: size?.gap ?? Math.max(2.2, 4.2 - d * 0.35),
  };
}

export function suggestedChapter(progress) {
  for (let i = 0; i < STORY_CHAPTERS.length; i++) {
    if (!isChapterUnlocked(progress, i)) return Math.max(0, i - 1);
    if (!progress.chaptersCleared.includes(STORY_CHAPTERS[i].id)) return i;
  }
  return STORY_CHAPTERS.length - 1;
}

export const ARENAS = [
  { id: 'town', name: 'Halvard Inner District', desc: 'Dense half-timbered avenues, clocktower & destructible rooftops.' },
  { id: 'forest', name: 'Forest of Giant Trees', desc: '90m towering redwoods built for high-altitude pendulum swings.' },
  { id: 'ramparts', name: 'South Gate Ramparts', desc: 'Open wall breach, cannon bastions & heavy siege sightlines.' },
  { id: 'airyard', name: 'Aster Airyard', desc: 'Race the cranes. Ride the fleet above a seeded foundry district.' },
  { id: 'aqueduct', name: 'The Lost Aqueduct', desc: 'Beyond the wall. Dive through the arches or run along the spillway.' },
  { id:'spire', name:'Carillon Hill', desc:'Swing over an ice plaza between eight high belfries.' },
];

export const WEATHERS = [
  { id: 'dusk', name: 'Golden Dusk' },
  { id: 'storm', name: 'Stormfront' },
  { id: 'dawn', name: 'Dawn Mist' },
  { id: 'moon', name: 'Moonlit Siege' },
  { id:'aurora', name:'Aurora' },
  { id: 'cycle', name: 'Dynamic · 4 min' },
];

export const UNLOCK_RULES = {
  'cloak:aurora':{req:'Stop the walker in Chapter IX',check:(p)=>p.chaptersCleared.includes('ch9')},
  'bladeAura:#5ef6ea':{req:'Save the train in Chapter VIII',check:(p)=>p.chaptersCleared.includes('ch8')},
  'rigFinish:brasswing':{req:'Deliver the mail in Chapter VII',check:(p)=>p.chaptersCleared.includes('ch7')},
  'cloak:sunrise': { req: 'Complete Chapter VI', check: (p) => p.chaptersCleared.includes('ch6') },
  'cloak:crimson': { req: 'Complete Chapter I (or 8 total kills)', check: (p) => p.chaptersCleared.includes('ch1') || p.totalKills >= 8 },
  'cloak:obsidian': { req: 'Reach 15 total Titan kills', check: (p) => p.totalKills >= 15 },
  'cloak:ivory': { req: 'Reach a 4× kill streak', check: (p) => p.bestStreak >= 4 },
  'accessory:goggles': { req: 'Complete Chapter II (or 12 kills)', check: (p) => p.chaptersCleared.includes('ch2') || p.totalKills >= 12 },
  'accessory:visor': { req: 'Reach 45 m/s peak swing speed', check: (p) => p.peakSpeed >= 45 },
  'rigFinish:obsidian': { req: 'Complete Chapter III (or 20 kills)', check: (p) => p.chaptersCleared.includes('ch3') || p.totalKills >= 20 },
  'rigFinish:gold': { req: 'Earn Rank S on any operation', check: (p) => p.bestRank === 'S' },
  'bladeAura:#ffcc55': { req: 'Complete Chapter IV (or 25 kills)', check: (p) => p.chaptersCleared.includes('ch4') || p.totalKills >= 25 },
  'crest:wings_gold': { req: 'Complete Chapter V (or 35 kills)', check: (p) => p.chaptersCleared.includes('ch5') || p.totalKills >= 35 },
};

export function defaultProgress() {
  return {
    chaptersCleared: [],
    chapterRanks: {},
    totalKills: 0,
    bestStreak: 0,
    peakSpeed: 0,
    bestRank: '',
    unlockAll: false,
  };
}

export function isChapterUnlocked(progress, idx) {
  // A stand-alone sortie is available from a new save. Earlier story
  // chapters still use their original progression and rewards.
  if (idx <= 0 || STORY_CHAPTERS[idx]?.dispatch || progress?.unlockAll) return true;
  const prev = STORY_CHAPTERS[idx - 1];
  return !!(prev && progress?.chaptersCleared?.includes(prev.id));
}

export function isCosmeticUnlocked(progress, key) {
  if (!UNLOCK_RULES[key] || progress?.unlockAll) return true;
  return !!UNLOCK_RULES[key].check(progress || defaultProgress());
}

export function unlockHint(key) {
  return UNLOCK_RULES[key]?.req || '';
}
