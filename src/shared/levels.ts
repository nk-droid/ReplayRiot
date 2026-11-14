import type { SkinId, RelicId } from './api';
import type { BossDef, BossPlacement } from './bosses';

export type Point = {
  x: number;
  y: number;
};

export type PlatformDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style: 'stone' | 'ledge' | 'bridge';
  controlledBySwitchId?: string;
  behavior?: 'extend' | 'retract';
  /** Gives way shortly after anyone stands on it, then grows back. */
  crumble?: boolean;
};

export type SwitchDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  color: 'amber' | 'cyan' | 'magenta';
  label: string;
  wirePoints: Point[];
  /** Bodies needed on the plate at once (you, clones, statues, crates). Default 1. */
  weight?: number;
};

export type LaserDef = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Held switches that cut the beam. With none, only a short circuit stops it. */
  controlledBySwitchIds: string[];
  /** The beam cycles on and off by itself (world ticks). */
  pulse?: { onTicks: number; offTicks: number; offsetTicks?: number };
};

export type SpikeStripDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  orientation: 'up' | 'down';
};

export type CrateDef = {
  id: string;
  x: number;
  y: number;
  size: number;
};

export type SentinelDef = {
  id: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
};

export type KeyDef = {
  id: string;
  x: number;
  y: number;
};

export type ExitDoorDef = {
  x: number;
  y: number;
  width: number;
  height: number;
  requiredSwitchIds: string[];
  requiresKey: boolean;
};

export type LevelDef = {
  id: string;
  dayLabel: string;
  title: string;
  subtitle: string;
  bgKey: string;
  bgAssetUrl: string;
  maxClones: number;
  parAttempts: number;
  parTimeMs: number;
  parMoves: number;
  rewardRelicId: RelicId;
  rewardSkinId?: SkinId;
  spawn: Point;
  platforms: PlatformDef[];
  switches: SwitchDef[];
  lasers: LaserDef[];
  spikes: SpikeStripDef[];
  crates: CrateDef[];
  sentinels: SentinelDef[];
  key: KeyDef | null;
  exit: ExitDoorDef;
  hints: string[];
  /** Boss chambers: who looms over the level and bends how clones replay. */
  boss?: BossPlacement;
  /** The clone power or hazard this chamber introduces (briefing card). */
  teaches?: MechanicId;
  /**
   * Player chambers published before clones became solid and mortal keep
   * the original rules (intangible, unkillable clones) so their stored
   * solutions still replay.
   */
  classicClones?: boolean;
};

/** Clone powers and hazards a chamber can introduce. */
export type MechanicId =
  | 'echo-step'
  | 'clone-stack'
  | 'laser-short'
  | 'statue'
  | 'sentinel-feed'
  | 'heavy-plate'
  | 'crumble'
  | 'pulse-laser';

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;

/**
 * The campaign, in play order. It is empty while the campaign is rebuilt:
 * the game still runs (player-made chambers, the editor, community ghosts)
 * and the chamber picker says no chambers are out yet.
 */
export const LEVELS: LevelDef[] = [];

/** A campaign chamber by id, or null if there is none. */
export const getLevelById = (levelId: string): LevelDef | null =>
  LEVELS.find((lvl) => lvl.id === levelId) ?? null;

/** Every distinct boss that appears somewhere in the campaign. */
export const campaignBosses = (): BossDef[] => {
  const seen = new Map<string, BossDef>();
  for (const lvl of LEVELS) {
    if (lvl.boss) seen.set(lvl.boss.boss.id, lvl.boss.boss);
  }
  return [...seen.values()];
};
