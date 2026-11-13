export type InputBitmask = number;

export const INPUT_NONE = 0;
export const INPUT_LEFT = 1;
export const INPUT_RIGHT = 2;
export const INPUT_JUMP = 4;

export type GhostKeyframe = {
  tick: number;
  x: number;
  y: number;
};

export type GhostRun = {
  id: string;
  author: string;
  levelId: string;
  attemptNumber: number;
  inputs: number[];
  keyframes: GhostKeyframe[];
  durationTicks: number;
  moves: number;
  roleLabel: string;
  skinId: string;
};

export type SkinId = 'hooded-runner' | 'cyber-cat' | 'chrono-mage' | 'void-knight';

export type RelicId =
  | 'echo-hourglass'
  | 'time-shard'
  | 'astral-compass'
  | 'clockwork-key'
  | 'arcane-grimoire'
  | 'foundry-core'
  | 'starlight-lens'
  | 'phantom-lantern'
  | 'alchemical-vial'
  | 'sovereign-crown';
