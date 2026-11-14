import type { SkinId, RelicId } from './api';
import { LAGWARDEN, type BossDef, type BossPlacement } from './bosses';
import { CLONE_POWER_CHAMBERS } from './chambers';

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

const HANDCRAFTED_LEVELS: LevelDef[] = [
  {
    id: 'clocktower-tutorial',
    dayLabel: 'Tutorial • Courtyard',
    title: 'Moonlit Switch Run',
    subtitle:
      'Your past attempt replays alongside you. Hold the switch first, then escape together!',
    bgKey: 'clocktower-bg',
    bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
    maxClones: 2,
    parAttempts: 2,
    parTimeMs: 14000,
    parMoves: 6,
    rewardRelicId: 'echo-hourglass',
    spawn: { x: 110, y: 372 },
    platforms: [
      { id: 'p-start', x: 30, y: 410, width: 250, height: 115, style: 'stone' },
      {
        id: 'p-mid-island',
        x: 330,
        y: 340,
        width: 150,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'p-pit-floor',
        x: 280,
        y: 465,
        width: 250,
        height: 60,
        style: 'stone',
      },
      {
        id: 'p-switch-ledge',
        x: 530,
        y: 365,
        width: 200,
        height: 160,
        style: 'stone',
      },
      {
        id: 'p-exit-ledge',
        x: 730,
        y: 295,
        width: 200,
        height: 230,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-main',
        x: 605,
        y: 365,
        width: 48,
        color: 'amber',
        label: 'Holds portal switch',
        wirePoints: [
          { x: 629, y: 368 },
          { x: 629, y: 405 },
          { x: 765, y: 405 },
          { x: 765, y: 330 },
          { x: 825, y: 330 },
          { x: 825, y: 298 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-pit',
        x1: 405,
        y1: 368,
        x2: 405,
        y2: 465,
        controlledBySwitchIds: ['sw-main'],
      },
    ],
    spikes: [],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 825,
      y: 295,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-main'],
      requiresKey: false,
    },
    hints: [
      'Jump across the center stone slab to the golden switch and stand on it, then press Record Clone (R).',
      'Your cyan time-clone will run to the switch and unlock the portal while you jump straight through the exit!',
    ],
  },
];

type BiomeTheme = {
  region: string;
  bgKey: string;
  bgAssetUrl: string;
  relicId: RelicId;
};

const BIOME_THEMES: BiomeTheme[] = [
  {
    region: 'Courtyard',
    bgKey: 'clocktower-bg',
    bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
    relicId: 'echo-hourglass',
  },
  {
    region: 'Bell Sanctum',
    bgKey: 'bg-bell-sanctum',
    bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
    relicId: 'time-shard',
  },
  {
    region: 'Arcane Archives',
    bgKey: 'bg-arcane-archives',
    bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
    relicId: 'arcane-grimoire',
  },
  {
    region: 'Gearwork Foundry',
    bgKey: 'bg-gearwork-foundry',
    bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
    relicId: 'foundry-core',
  },
  {
    region: 'Crystal Caverns',
    bgKey: 'bg-crystal-caverns',
    bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
    relicId: 'clockwork-key',
  },
  {
    region: 'Observatory',
    bgKey: 'bg-starlight-observatory',
    bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
    relicId: 'astral-compass',
  },
  {
    region: 'Catacombs',
    bgKey: 'bg-phantom-catacombs',
    bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
    relicId: 'phantom-lantern',
  },
  {
    region: 'Spirit Aqueduct',
    bgKey: 'bg-neon-aqueduct',
    bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
    relicId: 'alchemical-vial',
  },
  {
    region: 'Void Causeway',
    bgKey: 'bg-rift-bridge',
    bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
    relicId: 'starlight-lens',
  },
  {
    region: 'Sovereign Throne',
    bgKey: 'bg-sovereign-throne',
    bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
    relicId: 'sovereign-crown',
  },
];

const buildTier2Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 10;
  const dx = (v % 4) * 10;
  const startTop = 420 - dy;
  const midTop = 355 - dy;
  const upperTop = 282 - dy;
  const exitTop = 295 - dy;
  const swX = 378 + dx;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Hold the elevated terrace plate with a clone to cut the sanctum laser.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 18000,
    parMoves: 10,
    rewardRelicId: theme.relicId,
    spawn: { x: 75, y: startTop - 38 },
    platforms: [
      {
        id: 't2-start',
        x: 25,
        y: startTop,
        width: 205,
        height: 105 + dy,
        style: 'stone',
      },
      {
        id: 't2-step1',
        x: 245 + dx,
        y: midTop,
        width: 120,
        height: 24,
        style: 'ledge',
      },
      {
        id: 't2-pit',
        x: 230,
        y: 475,
        width: 205 + dx,
        height: 50,
        style: 'stone',
      },
      {
        id: 't2-mid',
        x: 435 + dx,
        y: midTop,
        width: 185,
        height: 170 + dy,
        style: 'stone',
      },
      {
        id: 't2-upper',
        x: 340 + dx,
        y: upperTop,
        width: 130,
        height: 24,
        style: 'ledge',
      },
      {
        id: 't2-ceil',
        x: 525 + dx,
        y: 120,
        width: 110,
        height: 26,
        style: 'ledge',
      },
      {
        id: 't2-exit',
        x: 685 + Math.floor(dx / 2),
        y: exitTop,
        width: 245 - Math.floor(dx / 2),
        height: 230 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t2-1',
        x: swX,
        y: upperTop,
        width: 48,
        color: 'cyan',
        label: 'Cuts Sanctum Laser',
        wirePoints: [
          { x: swX + 24, y: upperTop + 12 },
          { x: swX + 80, y: upperTop + 12 },
          { x: swX + 80, y: midTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t2-1',
        x1: 575 + dx,
        y1: 146,
        x2: 575 + dx,
        y2: midTop,
        controlledBySwitchIds: ['sw-t2-1'],
      },
    ],
    spikes: [
      { id: 'sp-t2-1', x: 242, y: 475, width: 170 + dx, orientation: 'up' },
    ],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 825,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t2-1'],
      requiresKey: false,
    },
    hints: [
      'Climb the floating step to hold the cyan switch above the laser pit.',
      'Once your clone cuts the laser, leap across the mid terrace into the exit!',
    ],
  };
};

const buildTier4Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 8;
  const off = (v % 4) * 10;
  const baseTop = 410 - dy;
  const highTop = 338 - dy;
  const bridgeTop = 335 - dy;
  const exitTop = 300 - dy;
  const sw1X = 148 + off;
  const sw2X = 468 + Math.floor(off / 2);

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Chain two clones: cut the laser on the upper terrace, then power the phase bridge.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 22000,
    parMoves: 13,
    rewardRelicId: theme.relicId,
    spawn: { x: 70, y: baseTop - 38 },
    platforms: [
      {
        id: 't4-start',
        x: 25,
        y: baseTop,
        width: 190,
        height: 115 + dy,
        style: 'stone',
      },
      {
        id: 't4-lhigh',
        x: 115 + off,
        y: highTop,
        width: 120,
        height: 24,
        style: 'ledge',
      },
      { id: 't4-pit1', x: 215, y: 475, width: 115, height: 50, style: 'stone' },
      {
        id: 't4-mid',
        x: 330,
        y: baseTop,
        width: 225,
        height: 115 + dy,
        style: 'stone',
      },
      {
        id: 't4-mhigh',
        x: 455,
        y: bridgeTop,
        width: 100,
        height: 24,
        style: 'ledge',
      },
      { id: 't4-ceil', x: 335, y: 120, width: 120, height: 26, style: 'ledge' },
      { id: 't4-pit2', x: 555, y: 475, width: 185, height: 50, style: 'stone' },
      {
        id: 't4-bridge',
        x: 555,
        y: bridgeTop,
        width: 185,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t4-2',
        behavior: 'extend',
      },
      {
        id: 't4-exit',
        x: 740,
        y: exitTop,
        width: 195,
        height: 225 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t4-1',
        x: sw1X,
        y: highTop,
        width: 48,
        color: 'cyan',
        label: 'Disables Relay Laser',
        wirePoints: [
          { x: sw1X + 24, y: highTop + 12 },
          { x: sw1X + 75, y: highTop + 12 },
        ],
      },
      {
        id: 'sw-t4-2',
        x: sw2X,
        y: baseTop,
        width: 48,
        color: 'amber',
        label: 'Extends Causeway & Exit',
        wirePoints: [
          { x: sw2X + 24, y: baseTop + 4 },
          { x: sw2X + 24, y: 498 },
          { x: 845, y: 498 },
          { x: 845, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t4-1',
        x1: 385,
        y1: 146,
        x2: 385,
        y2: baseTop,
        controlledBySwitchIds: ['sw-t4-1'],
      },
    ],
    spikes: [
      { id: 'sp-t4-1', x: 228, y: 475, width: 88, orientation: 'up' },
      { id: 'sp-t4-2', x: 570, y: 475, width: 155, orientation: 'up' },
    ],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 845,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t4-1', 'sw-t4-2'],
      requiresKey: false,
    },
    hints: [
      'Clone 1 holds the cyan upper-left plate to shut off the center laser.',
      'Clone 2 runs past the laser to hold the amber plate, extending the phase bridge to the exit!',
    ],
  };
};

const themeAt = (idx: number): BiomeTheme =>
  BIOME_THEMES[idx % BIOME_THEMES.length]!;

/**
 * Chambers kept from the first campaign: a gentle plate-and-laser warm-up
 * and the Lagwarden's boss fight. Everything else lives in chambers.ts.
 */
const ARCHETYPE_LEVELS: LevelDef[] = [
  {
    ...buildTier2Level(11, 0, themeAt(0), 'Moonlit Terrace'),
    id: 'moonlit-terrace',
    parTimeMs: 8000,
  },
  {
    ...buildTier4Level(13, 0, themeAt(2), "The Lagwarden's Archive"),
    id: 'archive-relay',
    subtitle:
      'Boss: the Lagwarden holds every clone for 1.5s. Time your run around the delay.',
    parTimeMs: 11000,
    hints: [
      'Your clones still do their jobs, just 1.5s later than you recorded them.',
      'Clone 1 holds the cyan plate to cut the laser; clone 2 holds the amber plate for the bridge.',
      'A clone frozen by a time-stop is still solid, even in mid-air.',
    ],
    boss: { boss: LAGWARDEN, x: 648, y: 322, height: 236, faceLeft: true },
  },
];

/** Campaign order, from gentlest to hardest. */
const CAMPAIGN_ORDER: string[] = [
  'clocktower-tutorial',
  'moonlit-terrace',
  'bell-chasm',
  'crystal-caverns',
  'clocktower-day1',
  'rift-bridge',
  'neon-aqueduct',
  'relay-tower',
  'starlight-observatory',
  'archive-relay',
  'foundry-crate-lift',
  'twin-crypt-bridges',
  'clocktower-vault',
  'crystal-key-vault',
  'phantom-catacombs',
  'sentinel-observatory',
  'triple-aqueduct-relay',
  'sovereign-throne',
  'sovereign-singularity',
];

const regionOf = (lvl: LevelDef): string => {
  const parts = lvl.dayLabel.split('•');
  const region = parts[parts.length - 1];
  return region ? region.trim() : 'Clocktower';
};

const buildCampaign = (): LevelDef[] => {
  const pool = [
    ...HANDCRAFTED_LEVELS,
    ...ARCHETYPE_LEVELS,
    ...CLONE_POWER_CHAMBERS,
  ];
  const ordered: LevelDef[] = [];
  CAMPAIGN_ORDER.forEach((id, idx) => {
    const lvl = pool.find((l) => l.id === id);
    if (lvl) {
      ordered.push({ ...lvl, dayLabel: `Lv ${idx + 1} • ${regionOf(lvl)}` });
    }
  });
  return ordered;
};

export const LEVELS: LevelDef[] = buildCampaign();

export const DEFAULT_LEVEL_ID = 'clocktower-tutorial';

export const getLevelById = (levelId: string): LevelDef => {
  const found = LEVELS.find((lvl) => lvl.id === levelId);
  if (found) {
    return found;
  }
  return LEVELS.find((lvl) => lvl.id === DEFAULT_LEVEL_ID) ?? LEVELS[0]!;
};

/** Every distinct boss that appears somewhere in the campaign. */
export const campaignBosses = (): BossDef[] => {
  const seen = new Map<string, BossDef>();
  for (const lvl of LEVELS) {
    if (lvl.boss) seen.set(lvl.boss.boss.id, lvl.boss.boss);
  }
  return [...seen.values()];
};
