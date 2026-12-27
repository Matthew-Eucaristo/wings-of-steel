import type { FallContacts } from '../combat/fall.ts';
import * as THREE from 'three';

export type CombatStyle = 'blades' | 'pistols' | 'siege';
export type CorpsFaction = 'survey' | 'anti_personnel' | 'garrison';
export type GameMode = 'campaign' | 'endless' | 'training' | 'network';
export type ArenaId = 'town' | 'forest' | 'ramparts' | 'aqueduct' | 'airyard' | 'spire';
export type WeatherId = 'dusk' | 'storm' | 'dawn' | 'moon' | 'aurora' | 'cycle';
export type TitanArchetype = 'normal' | 'sprinter' | 'crawler' | 'abnormal' | 'tank' | 'armored' | 'beast' | 'warhammer' | 'founder';
export type LimbZone = 'leftLeg' | 'rightLeg' | 'leftArm' | 'rightArm' | 'eyes' | 'torso' | 'nape';

export interface LimbStatus {
  leftLeg: number;
  rightLeg: number;
  leftArm: number;
  rightArm: number;
  eyes: number;
  torso: number;
}

export interface RagdollState {
  contacts?: FallContacts;
  active: boolean;
  t: number;
  hipVel: THREE.Vector3;
  axis: THREE.Vector3;
  angle: number;
  angularSpeed: number;
  restHeight: number;
  limbVels: number[];
  settled: boolean;
}

export interface ChapterDef {
  id: string;
  num: string;
  title: string;
  arena: ArenaId;
  weather: WeatherId;
  waves: number;
  convoy: boolean;
  boss: TitanArchetype | false;
  subtitle: string;
  unlockReward: { type: string; id: string; label: string };
  loreTitle: string;
  loreDate: string;
  loreQuote: string;
  loreBody: string;
}

export interface ScoreBreakdown {
  total: number;
  rank: 'S' | 'A' | 'B' | 'C';
  combatScore: number;
  speedBonus: number;
  styleBonus: number;
  survivalBonus: number;
  districtBonus: number;
}

export interface KeyBinds {
  forward: string;
  back: string;
  left: string;
  right: string;
  hookL: string;
  hookR: string;
  orbit: string;
  reel: string;
  boost: string;
  reloadBlade: string;
  reloadGas: string;
  spear: string;
  command: string;
  interact: string;
  roll: string;
  hookMode: string;
  viewToggle: string;
  help: string;
  retryTrial: string;
}
