import type { SkinId, RelicId } from './api';
import type { BossDef, BossPlacement } from './bosses';
import { CAMPAIGN_CHAMBERS } from './campaign';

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
  /**
   * Glass that holds only some bodies: echo glass holds only your clones
   * (a failed run that falls onto it becomes a step); now glass holds only
   * you. Arrows and crates pass through either.
   */
  solidFor?: 'echoes' | 'runner';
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
  /** Hangs on a rope from this anchor until an arrow cuts it. */
  hangFrom?: Point;
};

export type SentinelDef = {
  id: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
  /** Drawn as a chained gear hound instead of the spiked sentinel. */
  look?: 'gear-hound';
  /**
   * Follows you onto passes above its lane: after a growl it leaps onto a
   * surface up to `up` px higher and `across` px away where it sees someone
   * standing, never past its patrol band (gear hounds: 120 / 200). Without
   * it, it keeps to its lane.
   */
  leap?: { up: number; across: number };
};

export type KeyDef = {
  id: string;
  x: number;
  y: number;
};

/**
 * An ankle-height wire between two posts. A body walking through it fires
 * its traps; jumping over it doesn't.
 */
export type TripwireDef = {
  id: string;
  x1: number;
  x2: number;
  /** Height of the wire (usually the floor's top minus 10). */
  y: number;
  trapIds: string[];
};

/** A gargoyle that fires an arrow from its mouth at (x, y) when tripped. */
export type ArrowTrapDef = {
  id: string;
  x: number;
  y: number;
  dir: 1 | -1;
  /** px/s, default 420. */
  speed?: number;
};

/** A wooden panel: arrows that hit it stick out as one-way steps. */
export type PanelDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** How long a stuck arrow stays before it drops out (default 300). */
  stuckTicks?: number;
};

/**
 * A bridge standing upright on its hinge, held by a rope from its top to an
 * anchor. When an arrow cuts the rope it falls flat across the gap toward
 * `side` and stays down.
 */
export type DrawbridgeDef = {
  id: string;
  hingeX: number;
  /** Top of the deck once it's down (flush with the floors it joins). */
  y: number;
  length: number;
  side: 1 | -1;
  anchor: Point;
};

/** A bell: any arrow that hits it rings it. Its peal purifies corrupted
 * echoes and dissolves counterfeits within `radius`. */
export type BellDef = {
  id: string;
  x: number;
  y: number;
  radius: number;
};

/**
 * A bullseye: an arrow lights it for `ticks` (a timer target), or for good
 * (a latch). While lit it holds its id like a pressed plate, so doors and
 * shutters can be wired to it.
 */
export type TargetDef = {
  id: string;
  x: number;
  y: number;
  ticks: number;
  latch?: boolean;
};

/** A haste field: anyone moving inside it runs faster (1.5× unless `boost`). */
export type HasteFieldDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  boost?: number;
};

/**
 * A drifting rift wake: a carriage of static that slides along its rail
 * between the centres `fromX` and `toX`, resting `dwellTicks` at each end.
 * A clean echo it touches is corrupted with its strain. A crate in its path
 * halts it, and it smothers for good.
 */
export type RiftFieldDef = {
  id: string;
  strain: 'stall' | 'feral';
  /** Top of the carriage. */
  y: number;
  width: number;
  height: number;
  fromX: number;
  toX: number;
  /** px/s */
  speed: number;
  dwellTicks: number;
};

/** A lift: rises to `topY` while its plate is held and sinks back when released. */
export type LiftDef = {
  id: string;
  x: number;
  width: number;
  bottomY: number;
  topY: number;
  /** px/s */
  speed: number;
  switchId: string;
};

/**
 * A clarity lamp. Its cone points from (x, y) at an aim point that sweeps
 * back and forth between `fromX` and `toX` on the line `aimY`. A corrupted
 * echo inside the lit cone for 30 ticks is purified. The cone is a ratio
 * (half-width / distance), so the test needs no trigonometry and replays
 * identically on every JavaScript engine.
 */
export type LampDef = {
  id: string;
  x: number;
  y: number;
  length: number;
  halfWidthRatio: number;
  aimY: number;
  sweep: { fromX: number; toX: number; periodTicks: number };
  /** Lit only while this timer target is lit (always lit without one). */
  targetId?: string;
};

/** Water. Time-sand kills the runner and shatters echoes. */
export type WaterDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  lethal?: 'timesand';
};

/** One phase of a multi-phase chamber: a fresh two-clone puzzle of its own. */
export type SegmentDef = {
  id: string;
  /** Shown on the segment's title card and the HUD. */
  title?: string;
  spawn: Point;
  maxClones: number;
  /** Its own backdrop (else the chamber's). */
  backdrop?: { key: string; url: string };
  /**
   * A beacon: reaching it commits this segment (beacon stages). Without
   * one the segment ends the chamber's own way (the exit, or a boss).
   */
  beacon?: Point;
};

/** Arrows each actor (you and every clone) spawns with. */
export type QuiverDef = {
  stun: number;
  resonance: number;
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
  /** The relic a first clear unlocks (some chambers give none). */
  rewardRelicId?: RelicId;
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
  /** Clone powers or hazards this chamber introduces (briefing cards). */
  teaches?: MechanicId[];
  /** World width: chambers wider than one screen (960) scroll. */
  width?: number;
  tripwires?: TripwireDef[];
  arrowTraps?: ArrowTrapDef[];
  panels?: PanelDef[];
  drawbridges?: DrawbridgeDef[];
  /** World height: chambers taller than one screen (540) scroll vertically. */
  height?: number;
  /** Multi-phase chambers: each phase is committed separately (stage 150). */
  segments?: SegmentDef[];
  /** The Meridian Bow, when this chamber hands it out. */
  quiver?: QuiverDef;
  bells?: BellDef[];
  targets?: TargetDef[];
  lamps?: LampDef[];
  water?: WaterDef[];
  hasteFields?: HasteFieldDef[];
  rifts?: RiftFieldDef[];
  lifts?: LiftDef[];
  /** Stage 150: the Last Echo runs this chamber (`lastEcho.ts`). */
  lastEcho?: boolean;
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
  | 'pulse-laser'
  | 'tripwire'
  | 'arrow-steps'
  | 'counterfeit'
  | 'undertow'
  | 'purifying-echo'
  | 'echo-glass'
  | 'haste-field'
  | 'rift-wake'
  | 'lift';

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;

/** A chamber's world width (one screen unless it scrolls). */
export const levelWidth = (level: LevelDef): number =>
  Math.max(WORLD_WIDTH, level.width ?? WORLD_WIDTH);

/** A chamber's world height (one screen unless it scrolls vertically). */
export const levelHeight = (level: LevelDef): number =>
  Math.max(WORLD_HEIGHT, level.height ?? WORLD_HEIGHT);

/** Where a phase starts (the chamber spawn for ordinary chambers). */
export const segmentSpawn = (level: LevelDef, segment: number): Point =>
  level.segments?.[segment]?.spawn ?? level.spawn;

/** Clone slots in a phase (the chamber's maxClones for ordinary chambers). */
export const segmentMaxClones = (level: LevelDef, segment: number): number =>
  Math.min(
    level.maxClones,
    level.segments?.[segment]?.maxClones ?? level.maxClones
  );

/**
 * The campaign, in play order (`campaign.ts`). It is being rebuilt; with no
 * chambers the game still runs and the chamber picker says so.
 */
export const LEVELS: LevelDef[] = CAMPAIGN_CHAMBERS;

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
