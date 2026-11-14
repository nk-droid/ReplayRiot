import type { SkinId, RelicId } from './api';
import { LAGWARDEN, type BossDef, type BossPlacement } from './bosses';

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
  /** Bodies needed on the plate at once (you, clones, crates). Default 1. */
  weight?: number;
};

export type LaserDef = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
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
};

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
  {
    id: 'clocktower-day1',
    dayLabel: 'Day 1 • Bell Sanctum',
    title: 'The Clocktower Exit',
    subtitle:
      'Two security lasers guard the sanctum. Coordinate your time-clones to clear the path!',
    bgKey: 'bg-bell-sanctum',
    bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 22000,
    parMoves: 12,
    rewardRelicId: 'time-shard',
    rewardSkinId: 'cyber-cat',
    spawn: { x: 95, y: 382 },
    platforms: [
      // Left starting foundation
      { id: 'p-left', x: 30, y: 420, width: 220, height: 105, style: 'stone' },
      // Upper-left switch walkway slab (Switch 1)
      {
        id: 'p-upper-left',
        x: 170,
        y: 335,
        width: 175,
        height: 26,
        style: 'ledge',
      },
      // Center lower stone foundation past Laser 1
      {
        id: 'p-center-low',
        x: 345,
        y: 420,
        width: 260,
        height: 105,
        style: 'stone',
      },
      // Spike pit floor
      {
        id: 'p-spike-pit',
        x: 250,
        y: 476,
        width: 95,
        height: 49,
        style: 'stone',
      },
      // Upper-middle walkway slab leading to bridge
      {
        id: 'p-upper-mid',
        x: 470,
        y: 335,
        width: 195,
        height: 26,
        style: 'ledge',
      },
      // Extendable energy bridge activated by Switch 2
      {
        id: 'p-bridge',
        x: 665,
        y: 335,
        width: 90,
        height: 18,
        style: 'bridge',
        controlledBySwitchId: 'sw-2',
        behavior: 'extend',
      },
      // Lower stone conduit connecting center to right citadel
      {
        id: 'p-conduit-floor',
        x: 605,
        y: 476,
        width: 150,
        height: 49,
        style: 'stone',
      },
      // Right exit citadel platform
      {
        id: 'p-right-exit',
        x: 755,
        y: 280,
        width: 175,
        height: 245,
        style: 'stone',
      },
      // Ceiling beam housing Laser 1 & Laser 2 turrets
      {
        id: 'p-ceiling',
        x: 320,
        y: 125,
        width: 345,
        height: 32,
        style: 'ledge',
      },
    ],
    switches: [
      {
        id: 'sw-1',
        x: 230,
        y: 335,
        width: 48,
        color: 'cyan',
        label: 'Disables Laser 1',
        wirePoints: [
          { x: 254, y: 348 },
          { x: 332, y: 348 },
        ],
      },
      {
        id: 'sw-2',
        x: 435,
        y: 420,
        width: 48,
        color: 'amber',
        label: 'Powers Bridge & Exit',
        wirePoints: [
          { x: 459, y: 424 },
          { x: 459, y: 495 },
          { x: 835, y: 495 },
          { x: 835, y: 284 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-1',
        x1: 380,
        y1: 157,
        x2: 380,
        y2: 420,
        controlledBySwitchIds: ['sw-1'],
      },
      {
        id: 'laser-2',
        x1: 580,
        y1: 157,
        x2: 580,
        y2: 335,
        controlledBySwitchIds: ['sw-2'],
      },
    ],
    spikes: [{ id: 'sp-1', x: 256, y: 476, width: 82, orientation: 'up' }],
    crates: [{ id: 'crate-1', x: 535, y: 382, size: 38 }],
    sentinels: [],
    key: null,
    exit: {
      x: 835,
      y: 280,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-2'],
      requiresKey: false,
    },
    hints: [
      'Jump onto the upper-left walkway and stand on the first switch to shut off the left laser, then press Record Clone (R).',
      'Run past the first laser onto the lower-center floor and stand on the second switch to disable the upper laser & extend the bridge.',
      'With both time-clones holding their switches, jump across the upper walkways and bridge to reach the exit!',
    ],
  },
  {
    id: 'relay-tower',
    dayLabel: 'Day 2 • Gearwork Foundry',
    title: 'The Relay Tower',
    subtitle:
      'Ascend the terraced bell-chamber by chaining switches and a laser barrier.',
    bgKey: 'bg-gearwork-foundry',
    bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 24000,
    parMoves: 14,
    rewardRelicId: 'arcane-grimoire',
    rewardSkinId: 'chrono-mage',
    spawn: { x: 90, y: 402 },
    platforms: [
      {
        id: 'rt-start',
        x: 30,
        y: 440,
        width: 290,
        height: 85,
        style: 'stone',
      },
      {
        id: 'rt-step1',
        x: 205,
        y: 360,
        width: 115,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'rt-mid',
        x: 360,
        y: 300,
        width: 170,
        height: 225,
        style: 'stone',
      },
      {
        id: 'rt-low-right',
        x: 530,
        y: 440,
        width: 225,
        height: 85,
        style: 'stone',
      },
      {
        id: 'rt-gate',
        x: 595,
        y: 215,
        width: 34,
        height: 95,
        style: 'bridge',
        controlledBySwitchId: 'sw-gate',
        behavior: 'retract',
      },
      {
        id: 'rt-upper-pass',
        x: 565,
        y: 310,
        width: 175,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'rt-exit',
        x: 755,
        y: 245,
        width: 175,
        height: 280,
        style: 'stone',
      },
      {
        id: 'rt-ceiling',
        x: 580,
        y: 95,
        width: 140,
        height: 30,
        style: 'ledge',
      },
    ],
    switches: [
      {
        id: 'sw-laser',
        x: 240,
        y: 440,
        width: 48,
        color: 'cyan',
        label: 'Cuts Relay Laser',
        wirePoints: [
          { x: 264, y: 444 },
          { x: 264, y: 485 },
          { x: 650, y: 485 },
          { x: 650, y: 444 },
        ],
      },
      {
        id: 'sw-gate',
        x: 680,
        y: 440,
        width: 48,
        color: 'magenta',
        label: 'Lifts Gate & Unlocks Exit',
        wirePoints: [
          { x: 704, y: 444 },
          { x: 704, y: 485 },
          { x: 835, y: 485 },
          { x: 835, y: 248 },
        ],
      },
    ],
    lasers: [
      {
        id: 'rt-laser-main',
        x1: 650,
        y1: 125,
        x2: 650,
        y2: 440,
        controlledBySwitchIds: ['sw-laser'],
      },
    ],
    spikes: [],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 835,
      y: 245,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-gate'],
      requiresKey: false,
    },
    hints: [
      'Hold the first switch on the lower-left floor so the vertical security laser powers down.',
      'Climb over the center terrace, drop into the lower-right chamber past the disabled laser, and hold the second switch.',
      'Climb the steps across the upper terrace—now with both the laser off and the gate lifted—to reach the exit!',
    ],
  },
  {
    id: 'clocktower-vault',
    dayLabel: 'Day 3 • Forbidden Archives',
    title: 'Clocktower Clone Puzzle',
    subtitle:
      'Hold the circuit switch, use a second clone to distract the Spiky Sentinel, and snatch the Golden Key!',
    bgKey: 'bg-arcane-archives',
    bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 26000,
    parMoves: 15,
    rewardRelicId: 'foundry-core',
    rewardSkinId: 'void-knight',
    spawn: { x: 85, y: 372 },
    platforms: [
      {
        id: 'cv-left',
        x: 25,
        y: 410,
        width: 245,
        height: 115,
        style: 'stone',
      },
      {
        id: 'cv-mid-bridge',
        x: 240,
        y: 330,
        width: 350,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'cv-bottom-floor',
        x: 270,
        y: 455,
        width: 450,
        height: 70,
        style: 'stone',
      },
      {
        id: 'cv-high-step',
        x: 585,
        y: 260,
        width: 135,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-vault',
        behavior: 'extend',
      },
      {
        id: 'cv-key-ledge',
        x: 745,
        y: 205,
        width: 185,
        height: 30,
        style: 'ledge',
      },
      {
        id: 'cv-exit-floor',
        x: 720,
        y: 410,
        width: 215,
        height: 115,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-vault',
        x: 155,
        y: 410,
        width: 50,
        color: 'amber',
        label: 'Holds switch',
        wirePoints: [
          { x: 180, y: 414 },
          { x: 180, y: 485 },
          { x: 840, y: 485 },
          { x: 840, y: 414 },
        ],
      },
    ],
    lasers: [],
    spikes: [],
    crates: [],
    sentinels: [
      {
        id: 'sentinel-1',
        x: 465,
        y: 304,
        minX: 270,
        maxX: 555,
        speed: 105,
        radius: 22,
      },
    ],
    key: {
      id: 'vault-key',
      x: 825,
      y: 170,
    },
    exit: {
      x: 840,
      y: 410,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-vault'],
      requiresKey: true,
    },
    hints: [
      'Step onto the golden switch on the bottom-left platform to power the high bridge and exit circuit, then press Record Clone.',
      'Jump onto the left side of the middle bridge so the Spiky Sentinel charges left and stays distracted by your ghost!',
      'Run across the middle bridge behind the distracted Sentinel, leap up to grab the Golden Key, and drop down into the unlocked exit door!',
    ],
  },
  {
    id: 'crystal-caverns',
    dayLabel: 'Day 4 • Crystal Caverns',
    title: 'Echo Crystal Caverns',
    subtitle:
      'Power the luminous crystal bridge from the cavern floor, then shut off the upper laser beam.',
    bgKey: 'bg-crystal-caverns',
    bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 22000,
    parMoves: 12,
    rewardRelicId: 'clockwork-key',
    spawn: { x: 80, y: 372 },
    platforms: [
      {
        id: 'p-cry-start',
        x: 30,
        y: 410,
        width: 210,
        height: 115,
        style: 'stone',
      },
      {
        id: 'p-cry-low',
        x: 240,
        y: 470,
        width: 220,
        height: 55,
        style: 'stone',
      },
      {
        id: 'p-cry-bridge',
        x: 240,
        y: 350,
        width: 220,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-cry-1',
        behavior: 'extend',
      },
      {
        id: 'p-cry-mid',
        x: 460,
        y: 350,
        width: 170,
        height: 175,
        style: 'stone',
      },
      {
        id: 'p-cry-right-low',
        x: 630,
        y: 470,
        width: 110,
        height: 55,
        style: 'stone',
      },
      {
        id: 'p-cry-step',
        x: 640,
        y: 280,
        width: 90,
        height: 24,
        style: 'ledge',
      },
      {
        id: 'p-cry-ceiling',
        x: 635,
        y: 120,
        width: 100,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'p-cry-exit',
        x: 740,
        y: 280,
        width: 190,
        height: 245,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-cry-1',
        x: 325,
        y: 470,
        width: 48,
        color: 'cyan',
        label: 'Extends Crystal Bridge',
        wirePoints: [
          { x: 349, y: 474 },
          { x: 349, y: 500 },
          { x: 475, y: 500 },
          { x: 475, y: 356 },
        ],
      },
      {
        id: 'sw-cry-2',
        x: 525,
        y: 350,
        width: 48,
        color: 'amber',
        label: 'Cuts Laser & Unlocks Exit',
        wirePoints: [
          { x: 549, y: 354 },
          { x: 549, y: 495 },
          { x: 840, y: 495 },
          { x: 840, y: 284 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-cry',
        x1: 685,
        y1: 148,
        x2: 685,
        y2: 280,
        controlledBySwitchIds: ['sw-cry-2'],
      },
    ],
    spikes: [{ id: 'sp-cry-1', x: 645, y: 470, width: 80, orientation: 'up' }],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 840,
      y: 280,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-cry-2'],
      requiresKey: false,
    },
    hints: [
      'Drop onto the lower cavern floor and hold the cyan switch so your clone extends the bridge overhead.',
      'Cross the bridge onto the center pillar and hold the golden switch to power down the exit laser.',
      'Leap across the stone step past the disabled laser straight into the cavern portal!',
    ],
  },
  {
    id: 'starlight-observatory',
    dayLabel: 'Day 5 • Observatory',
    title: 'The Celestial Observatory',
    subtitle:
      'Scale the astral terrace to disable the starlight laser and push the crate onto the dome switch.',
    bgKey: 'bg-starlight-observatory',
    bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 24000,
    parMoves: 13,
    rewardRelicId: 'astral-compass',
    spawn: { x: 85, y: 372 },
    platforms: [
      {
        id: 'p-obs-start',
        x: 30,
        y: 410,
        width: 220,
        height: 115,
        style: 'stone',
      },
      {
        id: 'p-obs-step',
        x: 245,
        y: 340,
        width: 115,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-obs-top',
        x: 85,
        y: 265,
        width: 135,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-obs-pit',
        x: 250,
        y: 476,
        width: 120,
        height: 49,
        style: 'stone',
      },
      {
        id: 'p-obs-mid',
        x: 370,
        y: 410,
        width: 265,
        height: 115,
        style: 'stone',
      },
      {
        id: 'p-obs-upper-mid',
        x: 430,
        y: 325,
        width: 145,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-obs-bridge',
        x: 575,
        y: 325,
        width: 165,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-obs-2',
        behavior: 'extend',
      },
      {
        id: 'p-obs-ceiling',
        x: 380,
        y: 120,
        width: 110,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'p-obs-exit',
        x: 740,
        y: 295,
        width: 190,
        height: 230,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-obs-1',
        x: 130,
        y: 265,
        width: 48,
        color: 'cyan',
        label: 'Disables Dome Laser',
        wirePoints: [
          { x: 105, y: 278 },
          { x: 205, y: 278 },
        ],
      },
      {
        id: 'sw-obs-2',
        x: 465,
        y: 410,
        width: 48,
        color: 'amber',
        label: 'Extends Astral Bridge',
        wirePoints: [
          { x: 489, y: 414 },
          { x: 489, y: 495 },
          { x: 845, y: 495 },
          { x: 845, y: 298 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-obs',
        x1: 420,
        y1: 148,
        x2: 420,
        y2: 410,
        controlledBySwitchIds: ['sw-obs-1'],
      },
    ],
    spikes: [{ id: 'sp-obs-1', x: 268, y: 476, width: 84, orientation: 'up' }],
    crates: [{ id: 'crate-obs', x: 545, y: 372, size: 38 }],
    sentinels: [],
    key: null,
    exit: {
      x: 845,
      y: 295,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-obs-2'],
      requiresKey: false,
    },
    hints: [
      'Climb onto the upper-left balcony to stand on the cyan switch and turn off the observatory laser.',
      'Push the wooden crate onto the lower golden switch (or hold it with a second clone) to extend the astral bridge.',
      'Climb the middle steps across the extended bridge into the starlit exit!',
    ],
  },
  {
    id: 'phantom-catacombs',
    dayLabel: 'Day 6 • Catacombs',
    title: 'The Phantom Catacombs',
    subtitle:
      'Lower the crypt barrier gate, lure the patrolling sentinel away from the key, and escape!',
    bgKey: 'bg-phantom-catacombs',
    bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 25000,
    parMoves: 14,
    rewardRelicId: 'phantom-lantern',
    spawn: { x: 80, y: 382 },
    platforms: [
      {
        id: 'p-cat-start',
        x: 25,
        y: 420,
        width: 255,
        height: 105,
        style: 'stone',
      },
      {
        id: 'p-cat-step',
        x: 150,
        y: 345,
        width: 115,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-cat-mid',
        x: 315,
        y: 345,
        width: 325,
        height: 180,
        style: 'stone',
      },
      {
        id: 'p-cat-low',
        x: 640,
        y: 465,
        width: 115,
        height: 60,
        style: 'stone',
      },
      {
        id: 'p-cat-gate',
        x: 665,
        y: 215,
        width: 34,
        height: 115,
        style: 'bridge',
        controlledBySwitchId: 'sw-cat-1',
        behavior: 'retract',
      },
      {
        id: 'p-cat-high',
        x: 640,
        y: 330,
        width: 115,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-cat-exit',
        x: 755,
        y: 290,
        width: 175,
        height: 235,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-cat-1',
        x: 200,
        y: 420,
        width: 48,
        color: 'magenta',
        label: 'Opens Crypt Gate',
        wirePoints: [
          { x: 224, y: 424 },
          { x: 224, y: 495 },
          { x: 845, y: 495 },
          { x: 845, y: 294 },
        ],
      },
    ],
    lasers: [],
    spikes: [],
    crates: [],
    sentinels: [
      {
        id: 'sentinel-cat',
        x: 490,
        y: 319,
        minX: 340,
        maxX: 610,
        speed: 110,
        radius: 22,
      },
    ],
    key: { id: 'cat-key', x: 565, y: 280 },
    exit: {
      x: 845,
      y: 290,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-cat-1'],
      requiresKey: true,
    },
    hints: [
      'Hold the magenta switch on the left crypt floor to lower the stone barrier gate and power the exit.',
      'Use a second clone to step onto the left edge of the middle hall and lure the Spiky Sentinel toward it.',
      'Rush behind the distracted sentinel to snatch the Golden Key and slip past the lowered gate!',
    ],
  },
  {
    id: 'neon-aqueduct',
    dayLabel: 'Day 7 • Spirit Cistern',
    title: 'The Spirit Ink Cistern',
    subtitle:
      'Channel two cistern pressure plates to cross the glowing viaducts above the spirit-ink basin.',
    bgKey: 'bg-neon-aqueduct',
    bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 24000,
    parMoves: 13,
    rewardRelicId: 'alchemical-vial',
    spawn: { x: 85, y: 312 },
    platforms: [
      {
        id: 'p-aq-start',
        x: 30,
        y: 350,
        width: 180,
        height: 175,
        style: 'stone',
      },
      {
        id: 'p-aq-basin',
        x: 210,
        y: 465,
        width: 210,
        height: 60,
        style: 'stone',
      },
      {
        id: 'p-aq-bridge',
        x: 210,
        y: 350,
        width: 210,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-aq-1',
        behavior: 'extend',
      },
      {
        id: 'p-aq-pillar',
        x: 420,
        y: 350,
        width: 140,
        height: 175,
        style: 'stone',
      },
      {
        id: 'p-aq-right-low',
        x: 560,
        y: 430,
        width: 175,
        height: 95,
        style: 'stone',
      },
      {
        id: 'p-aq-upper',
        x: 565,
        y: 300,
        width: 150,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-aq-ceiling',
        x: 435,
        y: 120,
        width: 220,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'p-aq-exit',
        x: 735,
        y: 270,
        width: 195,
        height: 255,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-aq-1',
        x: 295,
        y: 465,
        width: 48,
        color: 'cyan',
        label: 'Powers Bridge & Laser 1',
        wirePoints: [
          { x: 319, y: 469 },
          { x: 319, y: 495 },
          { x: 485, y: 495 },
          { x: 485, y: 354 },
        ],
      },
      {
        id: 'sw-aq-2',
        x: 625,
        y: 430,
        width: 48,
        color: 'amber',
        label: 'Cuts Laser 2 & Unlocks Exit',
        wirePoints: [
          { x: 649, y: 434 },
          { x: 649, y: 495 },
          { x: 840, y: 495 },
          { x: 840, y: 274 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-aq-1',
        x1: 485,
        y1: 148,
        x2: 485,
        y2: 350,
        controlledBySwitchIds: ['sw-aq-1'],
      },
      {
        id: 'laser-aq-2',
        x1: 615,
        y1: 148,
        x2: 615,
        y2: 300,
        controlledBySwitchIds: ['sw-aq-2'],
      },
    ],
    spikes: [],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 840,
      y: 270,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-aq-2'],
      requiresKey: false,
    },
    hints: [
      'Drop into the cistern basin to hold the cyan plate, extending the first viaduct and disabling the center laser.',
      'Cross the viaduct into the lower-right chamber and hold the golden switch to cut the second laser.',
      'In your final run, leap along the upper viaducts straight through the unlocked exit!',
    ],
  },
  {
    id: 'rift-bridge',
    dayLabel: 'Day 8 • Void Causeway',
    title: 'Shattered Rift Causeway',
    subtitle:
      'Bridge the cosmic time-rift by chaining both disappearing stone causeways over spike chasms.',
    bgKey: 'bg-rift-bridge',
    bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 25000,
    parMoves: 14,
    rewardRelicId: 'starlight-lens',
    spawn: { x: 75, y: 362 },
    platforms: [
      {
        id: 'p-rf-start',
        x: 25,
        y: 400,
        width: 170,
        height: 125,
        style: 'stone',
      },
      {
        id: 'p-rf-low',
        x: 195,
        y: 470,
        width: 195,
        height: 55,
        style: 'stone',
      },
      {
        id: 'p-rf-b1',
        x: 195,
        y: 345,
        width: 195,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-rf-1',
        behavior: 'extend',
      },
      {
        id: 'p-rf-island',
        x: 390,
        y: 345,
        width: 165,
        height: 180,
        style: 'stone',
      },
      {
        id: 'p-rf-pit2',
        x: 555,
        y: 475,
        width: 190,
        height: 50,
        style: 'stone',
      },
      {
        id: 'p-rf-b2',
        x: 555,
        y: 345,
        width: 190,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-rf-2',
        behavior: 'extend',
      },
      {
        id: 'p-rf-ceiling',
        x: 375,
        y: 120,
        width: 180,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'p-rf-exit',
        x: 745,
        y: 265,
        width: 190,
        height: 260,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-rf-1',
        x: 270,
        y: 470,
        width: 48,
        color: 'cyan',
        label: 'Extends Rift Bridge 1',
        wirePoints: [
          { x: 294, y: 474 },
          { x: 294, y: 500 },
          { x: 425, y: 500 },
          { x: 425, y: 350 },
        ],
      },
      {
        id: 'sw-rf-2',
        x: 455,
        y: 345,
        width: 48,
        color: 'magenta',
        label: 'Extends Bridge 2 & Exit',
        wirePoints: [
          { x: 479, y: 349 },
          { x: 479, y: 500 },
          { x: 850, y: 500 },
          { x: 850, y: 269 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-rf-1',
        x1: 425,
        y1: 148,
        x2: 425,
        y2: 345,
        controlledBySwitchIds: ['sw-rf-1'],
      },
    ],
    spikes: [{ id: 'sp-rf-1', x: 575, y: 475, width: 150, orientation: 'up' }],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 850,
      y: 265,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-rf-2'],
      requiresKey: false,
    },
    hints: [
      'Hold the cyan plate in the first chasm so Clone 1 stabilizes the first bridge and cuts the island laser.',
      'Step onto the floating center island and hold the magenta plate to summon the second sky-bridge.',
      'Dash across both materialized bridges over the crystal spikes into the void portal!',
    ],
  },
  {
    id: 'sovereign-throne',
    dayLabel: 'Day 9 • Final Sanctum',
    title: "The Sovereign's Hourglass",
    subtitle:
      'Unite 3 time-clones to breach the final sanctum: stabilize the bridge, distract the sentinel, lift the gate, and claim the key!',
    bgKey: 'bg-sovereign-throne',
    bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 32000,
    parMoves: 18,
    rewardRelicId: 'sovereign-crown',
    rewardSkinId: 'void-knight',
    spawn: { x: 75, y: 372 },
    platforms: [
      {
        id: 'p-th-start',
        x: 25,
        y: 410,
        width: 200,
        height: 115,
        style: 'stone',
      },
      {
        id: 'p-th-low',
        x: 225,
        y: 465,
        width: 255,
        height: 60,
        style: 'stone',
      },
      {
        id: 'p-th-b1',
        x: 225,
        y: 345,
        width: 150,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-th-1',
        behavior: 'extend',
      },
      {
        id: 'p-th-terrace',
        x: 375,
        y: 290,
        width: 300,
        height: 26,
        style: 'ledge',
      },
      {
        id: 'p-th-key-ledge',
        x: 475,
        y: 210,
        width: 105,
        height: 22,
        style: 'ledge',
      },
      {
        id: 'p-th-gate',
        x: 690,
        y: 185,
        width: 32,
        height: 105,
        style: 'bridge',
        controlledBySwitchId: 'sw-th-2',
        behavior: 'retract',
      },
      {
        id: 'p-th-ceiling',
        x: 235,
        y: 115,
        width: 110,
        height: 28,
        style: 'ledge',
      },
      {
        id: 'p-th-exit',
        x: 735,
        y: 275,
        width: 200,
        height: 250,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-th-1',
        x: 155,
        y: 410,
        width: 48,
        color: 'cyan',
        label: 'Powers Bridge & Cuts Laser',
        wirePoints: [
          { x: 179, y: 414 },
          { x: 179, y: 495 },
          { x: 285, y: 495 },
          { x: 285, y: 465 },
        ],
      },
      {
        id: 'sw-th-2',
        x: 335,
        y: 465,
        width: 48,
        color: 'amber',
        label: 'Opens Final Gate & Exit',
        wirePoints: [
          { x: 359, y: 469 },
          { x: 359, y: 500 },
          { x: 845, y: 500 },
          { x: 845, y: 279 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-th-1',
        x1: 285,
        y1: 143,
        x2: 285,
        y2: 465,
        controlledBySwitchIds: ['sw-th-1'],
      },
    ],
    spikes: [],
    crates: [],
    sentinels: [
      {
        id: 'sentinel-throne',
        x: 560,
        y: 264,
        minX: 395,
        maxX: 645,
        speed: 120,
        radius: 22,
      },
    ],
    key: { id: 'sovereign-key', x: 527, y: 175 },
    exit: {
      x: 845,
      y: 275,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-th-1', 'sw-th-2'],
      requiresKey: true,
    },
    hints: [
      'Attempt 1: Hold the cyan switch on the starting ledge to disable the vault laser and stabilize the bridge.',
      'Attempt 2: Drop into the lower sanctum past the disabled laser and hold the golden switch to retract the final barrier.',
      'Attempt 3: Distract the terrace Sentinel with a clone, leap up to snatch the Sovereign Key, and enter the Throne Portal!',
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

const buildTier3Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 10;
  const pitW = 165 + (v % 4) * 14;
  const mainTop = 390 - dy;
  const hopTop = 335 - dy;
  const exitTop = 295 - dy;
  const swX = 305 + (v % 3) * 14;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Power the disappearing stone causeway over the spike pit and clear the beam.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 20000,
    parMoves: 11,
    rewardRelicId: theme.relicId,
    spawn: { x: 75, y: mainTop - 38 },
    platforms: [
      {
        id: 't3-start',
        x: 25,
        y: mainTop,
        width: 195,
        height: 135 + dy,
        style: 'stone',
      },
      { id: 't3-low', x: 220, y: 470, width: 230, height: 55, style: 'stone' },
      {
        id: 't3-bridge',
        x: 220,
        y: mainTop,
        width: 230,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t3-1',
        behavior: 'extend',
      },
      {
        id: 't3-mid',
        x: 450,
        y: mainTop,
        width: 135,
        height: 135 + dy,
        style: 'stone',
      },
      {
        id: 't3-pit2',
        x: 585,
        y: 475,
        width: pitW,
        height: 50,
        style: 'stone',
      },
      {
        id: 't3-hop',
        x: 605,
        y: hopTop,
        width: 100,
        height: 24,
        style: 'ledge',
      },
      { id: 't3-ceil', x: 475, y: 120, width: 100, height: 26, style: 'ledge' },
      {
        id: 't3-exit',
        x: 585 + pitW,
        y: exitTop,
        width: 935 - (585 + pitW),
        height: 230 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t3-1',
        x: swX,
        y: 470,
        width: 48,
        color: 'amber',
        label: 'Extends Bridge & Cuts Laser',
        wirePoints: [
          { x: swX + 24, y: 474 },
          { x: swX + 24, y: 500 },
          { x: 515, y: 500 },
          { x: 515, y: mainTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t3-1',
        x1: 525,
        y1: 146,
        x2: 525,
        y2: mainTop,
        controlledBySwitchIds: ['sw-t3-1'],
      },
    ],
    spikes: [
      { id: 'sp-t3-1', x: 598, y: 475, width: pitW - 26, orientation: 'up' },
    ],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 845,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t3-1'],
      requiresKey: false,
    },
    hints: [
      'Drop into the lower alcove and hold the amber switch.',
      'Your clone materializes the bridge and cuts the laser—cross the floating step to the exit!',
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

const buildTier5Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 8;
  const crateX = 165 + (v % 4) * 14;
  const startTop = 415 - dy;
  const midTop = 365 - dy;
  const exitTop = 300 - dy;
  const sw2X = 548 + (v % 3) * 10;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Push the arcane crate onto the lower switch while your clone lowers the barrier gate.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 24000,
    parMoves: 14,
    rewardRelicId: theme.relicId,
    spawn: { x: 65, y: startTop - 38 },
    platforms: [
      {
        id: 't5-start',
        x: 25,
        y: startTop,
        width: 350,
        height: 110 + dy,
        style: 'stone',
      },
      { id: 't5-pit', x: 375, y: 475, width: 90, height: 50, style: 'stone' },
      {
        id: 't5-mid',
        x: 465,
        y: midTop,
        width: 225,
        height: 160 + dy,
        style: 'stone',
      },
      { id: 't5-ceil', x: 585, y: 120, width: 120, height: 26, style: 'ledge' },
      {
        id: 't5-gcap',
        x: 690,
        y: 179 - dy,
        width: 70,
        height: 26,
        style: 'ledge',
      },
      {
        id: 't5-gate',
        x: 710,
        y: 205 - dy,
        width: 30,
        height: 95,
        style: 'bridge',
        controlledBySwitchId: 'sw-t5-2',
        behavior: 'retract',
      },
      {
        id: 't5-exit',
        x: 690,
        y: exitTop,
        width: 245,
        height: 225 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t5-1',
        x: 305,
        y: startTop,
        width: 48,
        color: 'amber',
        label: 'Cuts Guard Laser',
        wirePoints: [
          { x: 329, y: startTop + 4 },
          { x: 329, y: 500 },
          { x: 645, y: 500 },
          { x: 645, y: midTop + 4 },
        ],
      },
      {
        id: 'sw-t5-2',
        x: sw2X,
        y: midTop,
        width: 48,
        color: 'cyan',
        label: 'Retracts Portal Gate',
        wirePoints: [
          { x: sw2X + 24, y: midTop + 4 },
          { x: sw2X + 24, y: 496 },
          { x: 845, y: 496 },
          { x: 845, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t5-1',
        x1: 645,
        y1: 146,
        x2: 645,
        y2: midTop,
        controlledBySwitchIds: ['sw-t5-1'],
      },
    ],
    spikes: [{ id: 'sp-t5-1', x: 385, y: 475, width: 70, orientation: 'up' }],
    crates: [{ id: 'crate-t5-1', x: crateX, y: startTop - 38, size: 38 }],
    sentinels: [],
    key: null,
    exit: {
      x: 845,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t5-1', 'sw-t5-2'],
      requiresKey: false,
    },
    hints: [
      'Push the brass crate right onto the amber switch so it stays held across replays.',
      'Hold the cyan switch with a clone to retract the barrier gate before dashing into the exit!',
    ],
  };
};

const buildTier6Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 8;
  const keyX = 480 + (v % 4) * 18;
  const startTop = 415 - dy;
  const midTop = 350 - dy;
  const perchTop = 274 - dy;
  const exitTop = 290 - dy;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Shut down the security beam, claim the hovering Chrono-Key, and synchronize both switches.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 25000,
    parMoves: 15,
    rewardRelicId: theme.relicId,
    spawn: { x: 70, y: startTop - 38 },
    platforms: [
      {
        id: 't6-start',
        x: 25,
        y: startTop,
        width: 215,
        height: 110 + dy,
        style: 'stone',
      },
      {
        id: 't6-step1',
        x: 255,
        y: midTop,
        width: 115,
        height: 24,
        style: 'ledge',
      },
      { id: 't6-pit', x: 240, y: 475, width: 155, height: 50, style: 'stone' },
      {
        id: 't6-mid',
        x: 395,
        y: midTop,
        width: 280,
        height: 175 + dy,
        style: 'stone',
      },
      {
        id: 't6-perch',
        x: 445,
        y: perchTop,
        width: 130,
        height: 24,
        style: 'ledge',
      },
      { id: 't6-ceil', x: 525, y: 115, width: 120, height: 26, style: 'ledge' },
      {
        id: 't6-exit',
        x: 725,
        y: exitTop,
        width: 210,
        height: 235 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t6-1',
        x: 412,
        y: midTop,
        width: 48,
        color: 'cyan',
        label: 'Disables Vault Laser',
        wirePoints: [
          { x: 436, y: midTop + 4 },
          { x: 436, y: 495 },
          { x: 585, y: 495 },
          { x: 585, y: midTop + 4 },
        ],
      },
      {
        id: 'sw-t6-2',
        x: 612,
        y: midTop,
        width: 48,
        color: 'magenta',
        label: 'Unlocks Vault Portal',
        wirePoints: [
          { x: 636, y: midTop + 4 },
          { x: 636, y: 498 },
          { x: 840, y: 498 },
          { x: 840, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t6-1',
        x1: 585,
        y1: 141,
        x2: 585,
        y2: midTop,
        controlledBySwitchIds: ['sw-t6-1'],
      },
    ],
    spikes: [{ id: 'sp-t6-1', x: 255, y: 475, width: 125, orientation: 'up' }],
    crates: [],
    sentinels: [],
    key: { id: `key-${num}`, x: keyX, y: perchTop - 36 },
    exit: {
      x: 840,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t6-1', 'sw-t6-2'],
      requiresKey: true,
    },
    hints: [
      'Hold the cyan switch with Clone 1, then send Clone 2 past the disabled laser onto the magenta switch.',
      'Climb onto the middle perch to snatch the Chrono-Key before jumping to the exit!',
    ],
  };
};

const buildTier7Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 8;
  const spd = 95 + (v % 5) * 12;
  const startTop = 415 - dy;
  const terTop = 345 - dy;
  const bypassTop = 272 - dy;
  const exitTop = 300 - dy;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Bait the Clockwork Sentinel with a clone, cut the vault beam, and slip past the gate.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 26000,
    parMoves: 15,
    rewardRelicId: theme.relicId,
    spawn: { x: 65, y: startTop - 38 },
    platforms: [
      {
        id: 't7-start',
        x: 25,
        y: startTop,
        width: 225,
        height: 110 + dy,
        style: 'stone',
      },
      {
        id: 't7-step1',
        x: 130,
        y: terTop,
        width: 110,
        height: 24,
        style: 'ledge',
      },
      {
        id: 't7-ter',
        x: 290,
        y: terTop,
        width: 355,
        height: 180 + dy,
        style: 'stone',
      },
      {
        id: 't7-bypass',
        x: 400,
        y: bypassTop,
        width: 165,
        height: 24,
        style: 'ledge',
      },
      { id: 't7-ceil', x: 565, y: 115, width: 95, height: 26, style: 'ledge' },
      {
        id: 't7-gcap',
        x: 675,
        y: 179 - dy,
        width: 60,
        height: 26,
        style: 'ledge',
      },
      {
        id: 't7-gate',
        x: 690,
        y: 205 - dy,
        width: 30,
        height: 95,
        style: 'bridge',
        controlledBySwitchId: 'sw-t7-2',
        behavior: 'retract',
      },
      {
        id: 't7-exit',
        x: 690,
        y: exitTop,
        width: 245,
        height: 225 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t7-1',
        x: 165,
        y: startTop,
        width: 48,
        color: 'amber',
        label: 'Cuts Exit Beam',
        wirePoints: [
          { x: 189, y: startTop + 4 },
          { x: 189, y: 498 },
          { x: 605, y: 498 },
          { x: 605, y: terTop + 4 },
        ],
      },
      {
        id: 'sw-t7-2',
        x: 310,
        y: terTop,
        width: 48,
        color: 'cyan',
        label: 'Lifts Gate & Baits Sentinel',
        wirePoints: [
          { x: 334, y: terTop + 4 },
          { x: 334, y: 495 },
          { x: 845, y: 495 },
          { x: 845, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t7-1',
        x1: 605,
        y1: 141,
        x2: 605,
        y2: terTop,
        controlledBySwitchIds: ['sw-t7-1'],
      },
    ],
    spikes: [],
    crates: [],
    sentinels: [
      {
        id: `sen-${num}`,
        x: 500,
        y: terTop - 26,
        minX: 355,
        maxX: 590,
        speed: spd,
        radius: 22,
      },
    ],
    key: null,
    exit: {
      x: 845,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t7-1', 'sw-t7-2'],
      requiresKey: false,
    },
    hints: [
      'Hold the starting amber plate with Clone 1, then send Clone 2 onto the terrace cyan switch.',
      'Clone 2 retracts the exit gate and lures the Sentinel left—leap across the overhead bypass to escape!',
    ],
  };
};

const buildTier8Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 8;
  const shift = (v % 4) * 8;
  const startTop = 405 - dy;
  const islandTop = 350 - dy;
  const bridge2Top = 330 - dy;
  const exitTop = 285 - dy;
  const sw2X = 455 + shift;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Chain twin disappearing bridges across the abyss while silencing the center beam.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 26000,
    parMoves: 15,
    rewardRelicId: theme.relicId,
    spawn: { x: 68, y: startTop - 38 },
    platforms: [
      {
        id: 't8-start',
        x: 25,
        y: startTop,
        width: 170,
        height: 120 + dy,
        style: 'stone',
      },
      { id: 't8-pit1', x: 195, y: 475, width: 190, height: 50, style: 'stone' },
      {
        id: 't8-b1',
        x: 195,
        y: islandTop,
        width: 190,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t8-1',
        behavior: 'extend',
      },
      {
        id: 't8-island',
        x: 385,
        y: islandTop,
        width: 165,
        height: 175 + dy,
        style: 'stone',
      },
      { id: 't8-ceil', x: 390, y: 120, width: 120, height: 26, style: 'ledge' },
      { id: 't8-pit2', x: 550, y: 475, width: 190, height: 50, style: 'stone' },
      {
        id: 't8-b2',
        x: 550,
        y: bridge2Top,
        width: 190,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t8-2',
        behavior: 'extend',
      },
      {
        id: 't8-exit',
        x: 740,
        y: exitTop,
        width: 195,
        height: 240 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t8-1',
        x: 265,
        y: 475,
        width: 48,
        color: 'cyan',
        label: 'Extends Bridge 1 & Cuts Beam',
        wirePoints: [
          { x: 289, y: 479 },
          { x: 289, y: 500 },
          { x: 425, y: 500 },
          { x: 425, y: islandTop + 4 },
        ],
      },
      {
        id: 'sw-t8-2',
        x: sw2X,
        y: islandTop,
        width: 48,
        color: 'magenta',
        label: 'Extends Bridge 2 & Exit',
        wirePoints: [
          { x: sw2X + 24, y: islandTop + 4 },
          { x: sw2X + 24, y: 498 },
          { x: 845, y: 498 },
          { x: 845, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t8-1',
        x1: 425,
        y1: 146,
        x2: 425,
        y2: islandTop,
        controlledBySwitchIds: ['sw-t8-1'],
      },
    ],
    spikes: [{ id: 'sp-t8-1', x: 565, y: 475, width: 160, orientation: 'up' }],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 845,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t8-1', 'sw-t8-2'],
      requiresKey: false,
    },
    hints: [
      'Drop into the first chasm to stabilize Bridge 1 and silence the island laser.',
      'Send Clone 2 across Bridge 1 to the magenta plate so both bridges materialize for your final dash!',
    ],
  };
};

const buildTier9Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 3) * 8;
  const startTop = 415 - dy;
  const mid1Top = 365 - dy;
  const mid2Top = 345 - dy;
  const exitTop = 285 - dy;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title,
    subtitle:
      'Triple-clone relay: unite three switches to stabilize two bridges and cut two lasers.',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 30000,
    parMoves: 18,
    rewardRelicId: theme.relicId,
    spawn: { x: 65, y: startTop - 38 },
    platforms: [
      {
        id: 't9-start',
        x: 25,
        y: startTop,
        width: 165,
        height: 110 + dy,
        style: 'stone',
      },
      { id: 't9-pit1', x: 190, y: 475, width: 165, height: 50, style: 'stone' },
      {
        id: 't9-b1',
        x: 190,
        y: mid1Top,
        width: 165,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t9-1',
        behavior: 'extend',
      },
      {
        id: 't9-mid1',
        x: 355,
        y: mid1Top,
        width: 170,
        height: 160 + dy,
        style: 'stone',
      },
      { id: 't9-ceil1', x: 365, y: 120, width: 95, height: 26, style: 'ledge' },
      { id: 't9-pit2', x: 525, y: 475, width: 165, height: 50, style: 'stone' },
      {
        id: 't9-b2',
        x: 525,
        y: mid2Top,
        width: 165,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t9-2',
        behavior: 'extend',
      },
      {
        id: 't9-mid2',
        x: 690,
        y: mid2Top,
        width: 110,
        height: 180 + dy,
        style: 'stone',
      },
      { id: 't9-ceil2', x: 660, y: 120, width: 95, height: 26, style: 'ledge' },
      {
        id: 't9-exit',
        x: 800,
        y: exitTop,
        width: 135,
        height: 240 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t9-1',
        x: 248,
        y: 475,
        width: 48,
        color: 'cyan',
        label: 'Bridge 1 & Laser 1',
        wirePoints: [
          { x: 272, y: 479 },
          { x: 272, y: 500 },
          { x: 405, y: 500 },
          { x: 405, y: mid1Top + 4 },
        ],
      },
      {
        id: 'sw-t9-2',
        x: 445,
        y: mid1Top,
        width: 48,
        color: 'amber',
        label: 'Bridge 2 & Laser 2',
        wirePoints: [
          { x: 469, y: mid1Top + 4 },
          { x: 469, y: 500 },
          { x: 705, y: 500 },
          { x: 705, y: mid2Top + 4 },
        ],
      },
      {
        id: 'sw-t9-3',
        x: 742,
        y: mid2Top,
        width: 48,
        color: 'magenta',
        label: 'Unlocks Final Portal',
        wirePoints: [
          { x: 766, y: mid2Top + 4 },
          { x: 766, y: 498 },
          { x: 870, y: 498 },
          { x: 870, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t9-1',
        x1: 405,
        y1: 146,
        x2: 405,
        y2: mid1Top,
        controlledBySwitchIds: ['sw-t9-1'],
      },
      {
        id: 'laser-t9-2',
        x1: 705,
        y1: 146,
        x2: 705,
        y2: mid2Top,
        controlledBySwitchIds: ['sw-t9-2'],
      },
    ],
    spikes: [{ id: 'sp-t9-1', x: 538, y: 475, width: 140, orientation: 'up' }],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 870,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t9-1', 'sw-t9-2', 'sw-t9-3'],
      requiresKey: false,
    },
    hints: [
      'Send Clone 1 to the cyan switch, Clone 2 across Bridge 1 to the amber switch, and Clone 3 across Bridge 2 to the magenta switch.',
      'With all three clones locking the relays open, sprint straight across into the exit portal!',
    ],
  };
};

const buildTier10Level = (
  num: number,
  v: number,
  theme: BiomeTheme,
  title: string
): LevelDef => {
  const dy = (v % 2) * 8;
  const spd = 100 + v * 5;
  const startTop = 415 - dy;
  const midTop = 365 - dy;
  const rightTop = 345 - dy;
  const bypassTop = 292 - dy;
  const exitTop = 280 - dy;

  return {
    id: `chamber-${num}`,
    dayLabel: `Lv ${num} • ${theme.region}`,
    title: num === 100 ? 'The Sovereign Singularity' : title,
    subtitle:
      'Grandmaster trial: unite 3 clones across bridges, laser beams, a Sentinel, a gate, and the Chrono-Key!',
    bgKey: theme.bgKey,
    bgAssetUrl: theme.bgAssetUrl,
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 36000,
    parMoves: 20,
    rewardRelicId: theme.relicId,
    spawn: { x: 60, y: startTop - 38 },
    platforms: [
      {
        id: 't10-start',
        x: 25,
        y: startTop,
        width: 155,
        height: 110 + dy,
        style: 'stone',
      },
      {
        id: 't10-pit1',
        x: 180,
        y: 475,
        width: 145,
        height: 50,
        style: 'stone',
      },
      {
        id: 't10-b1',
        x: 180,
        y: midTop,
        width: 145,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t10-1',
        behavior: 'extend',
      },
      {
        id: 't10-mid',
        x: 325,
        y: midTop,
        width: 250,
        height: 160 + dy,
        style: 'stone',
      },
      {
        id: 't10-bypass',
        x: 415,
        y: bypassTop,
        width: 135,
        height: 24,
        style: 'ledge',
      },
      { id: 't10-ceil', x: 365, y: 120, width: 85, height: 26, style: 'ledge' },
      {
        id: 't10-pit2',
        x: 575,
        y: 475,
        width: 150,
        height: 50,
        style: 'stone',
      },
      {
        id: 't10-b2',
        x: 575,
        y: rightTop,
        width: 150,
        height: 22,
        style: 'bridge',
        controlledBySwitchId: 'sw-t10-2',
        behavior: 'extend',
      },
      {
        id: 't10-right',
        x: 725,
        y: rightTop,
        width: 95,
        height: 180 + dy,
        style: 'stone',
      },
      {
        id: 't10-gcap',
        x: 808,
        y: 159 - dy,
        width: 52,
        height: 26,
        style: 'ledge',
      },
      {
        id: 't10-gate',
        x: 820,
        y: 185 - dy,
        width: 28,
        height: 95,
        style: 'bridge',
        controlledBySwitchId: 'sw-t10-3',
        behavior: 'retract',
      },
      {
        id: 't10-exit',
        x: 820,
        y: exitTop,
        width: 115,
        height: 245 + dy,
        style: 'stone',
      },
    ],
    switches: [
      {
        id: 'sw-t10-1',
        x: 228,
        y: 475,
        width: 48,
        color: 'cyan',
        label: 'Bridge 1 & Laser',
        wirePoints: [
          { x: 252, y: 479 },
          { x: 252, y: 500 },
          { x: 398, y: 500 },
          { x: 398, y: midTop + 4 },
        ],
      },
      {
        id: 'sw-t10-2',
        x: 342,
        y: midTop,
        width: 48,
        color: 'amber',
        label: 'Bridge 2 & Decoy',
        wirePoints: [
          { x: 366, y: midTop + 4 },
          { x: 366, y: 500 },
          { x: 650, y: 500 },
          { x: 650, y: rightTop + 4 },
        ],
      },
      {
        id: 'sw-t10-3',
        x: 748,
        y: rightTop,
        width: 48,
        color: 'magenta',
        label: 'Retracts Final Gate',
        wirePoints: [
          { x: 772, y: rightTop + 4 },
          { x: 772, y: 498 },
          { x: 882, y: 498 },
          { x: 882, y: exitTop + 4 },
        ],
      },
    ],
    lasers: [
      {
        id: 'laser-t10-1',
        x1: 398,
        y1: 146,
        x2: 398,
        y2: midTop,
        controlledBySwitchIds: ['sw-t10-1'],
      },
    ],
    spikes: [{ id: 'sp-t10-1', x: 590, y: 475, width: 120, orientation: 'up' }],
    crates: [],
    sentinels: [
      {
        id: `sen-${num}`,
        x: 505,
        y: midTop - 26,
        minX: 395,
        maxX: 550,
        speed: spd,
        radius: 22,
      },
    ],
    key: { id: `key-${num}`, x: 482, y: bypassTop - 36 },
    exit: {
      x: 882,
      y: exitTop,
      width: 68,
      height: 86,
      requiredSwitchIds: ['sw-t10-1', 'sw-t10-2', 'sw-t10-3'],
      requiresKey: true,
    },
    hints: [
      'Clone 1 holds cyan (Bridge 1 & Laser); Clone 2 holds amber (Bridge 2 & lures the Sentinel); Clone 3 vaults over to hold magenta (Gate).',
      'On your final run, snatch the Chrono-Key above the bypass ledge and sprint through the unlocked portal!',
    ],
  };
};

const themeAt = (idx: number): BiomeTheme =>
  BIOME_THEMES[idx % BIOME_THEMES.length]!;

/**
 * One chamber per distinct layout archetype. Each archetype plays differently
 * (no near-duplicate variants), so every level teaches or combines a mechanic.
 */
const ARCHETYPE_LEVELS: LevelDef[] = [
  {
    ...buildTier2Level(11, 0, themeAt(0), 'Moonlit Terrace'),
    id: 'moonlit-terrace',
  },
  {
    ...buildTier3Level(12, 0, themeAt(1), 'Bell Chasm Causeway'),
    id: 'bell-chasm',
  },
  {
    ...buildTier4Level(13, 0, themeAt(2), "The Lagwarden's Archive"),
    id: 'archive-relay',
    subtitle:
      'Boss: the Lagwarden holds every clone for 1.5s. Time your run around the delay.',
    parTimeMs: 24000,
    hints: [
      'Your clones still do their jobs, just 1.5s later than you recorded them.',
      'Clone 1 holds the cyan plate to cut the laser; clone 2 holds the amber plate for the bridge.',
      'On the final run, wait at the laser until it drops, then cross once the bridge is solid.',
    ],
    boss: { boss: LAGWARDEN, x: 648, y: 322, height: 236, faceLeft: true },
  },
  {
    ...buildTier5Level(14, 0, themeAt(3), 'Foundry Crate Lift'),
    id: 'foundry-crate-lift',
  },
  {
    ...buildTier6Level(15, 0, themeAt(4), 'Crystal Key Vault'),
    id: 'crystal-key-vault',
  },
  {
    ...buildTier7Level(16, 0, themeAt(5), 'Sentinel Observatory'),
    id: 'sentinel-observatory',
  },
  {
    ...buildTier8Level(17, 0, themeAt(6), 'Twin Crypt Bridges'),
    id: 'twin-crypt-bridges',
  },
  {
    ...buildTier9Level(18, 0, themeAt(7), 'Triple Aqueduct Relay'),
    id: 'triple-aqueduct-relay',
  },
  {
    ...buildTier10Level(19, 0, themeAt(9), 'The Sovereign Singularity'),
    id: 'sovereign-singularity',
    title: 'The Sovereign Singularity',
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
  const pool = [...HANDCRAFTED_LEVELS, ...ARCHETYPE_LEVELS];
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
