import type { SkinId, RelicId } from './api';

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
};

export type SwitchDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  color: 'amber' | 'cyan' | 'magenta';
  label: string;
  wirePoints: Point[];
};

export type LaserDef = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  controlledBySwitchIds: string[];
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
    bgAssetUrl: 'assets/clocktower-bg.png',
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
    bgAssetUrl: 'assets/bg-bell-sanctum.jpg',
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
    bgAssetUrl: 'assets/bg-gearwork-foundry.jpg',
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
    bgAssetUrl: 'assets/bg-arcane-archives.jpg',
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
    bgAssetUrl: 'assets/bg-crystal-caverns.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 22000,
    parMoves: 12,
    rewardRelicId: 'clockwork-key',
    spawn: { x: 80, y: 372 },
    platforms: [
      { id: 'p-cry-start', x: 30, y: 410, width: 210, height: 115, style: 'stone' },
      { id: 'p-cry-low', x: 240, y: 470, width: 220, height: 55, style: 'stone' },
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
      { id: 'p-cry-mid', x: 460, y: 350, width: 170, height: 175, style: 'stone' },
      { id: 'p-cry-right-low', x: 630, y: 470, width: 110, height: 55, style: 'stone' },
      { id: 'p-cry-step', x: 640, y: 280, width: 90, height: 24, style: 'ledge' },
      { id: 'p-cry-ceiling', x: 635, y: 120, width: 100, height: 28, style: 'ledge' },
      { id: 'p-cry-exit', x: 740, y: 280, width: 190, height: 245, style: 'stone' },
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
    bgAssetUrl: 'assets/bg-starlight-observatory.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 24000,
    parMoves: 13,
    rewardRelicId: 'astral-compass',
    spawn: { x: 85, y: 372 },
    platforms: [
      { id: 'p-obs-start', x: 30, y: 410, width: 220, height: 115, style: 'stone' },
      { id: 'p-obs-step', x: 245, y: 340, width: 115, height: 26, style: 'ledge' },
      { id: 'p-obs-top', x: 85, y: 265, width: 135, height: 26, style: 'ledge' },
      { id: 'p-obs-pit', x: 250, y: 476, width: 120, height: 49, style: 'stone' },
      { id: 'p-obs-mid', x: 370, y: 410, width: 265, height: 115, style: 'stone' },
      { id: 'p-obs-upper-mid', x: 430, y: 325, width: 145, height: 26, style: 'ledge' },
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
      { id: 'p-obs-ceiling', x: 380, y: 120, width: 110, height: 28, style: 'ledge' },
      { id: 'p-obs-exit', x: 740, y: 295, width: 190, height: 230, style: 'stone' },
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
    bgAssetUrl: 'assets/bg-phantom-catacombs.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 25000,
    parMoves: 14,
    rewardRelicId: 'phantom-lantern',
    spawn: { x: 80, y: 382 },
    platforms: [
      { id: 'p-cat-start', x: 25, y: 420, width: 255, height: 105, style: 'stone' },
      { id: 'p-cat-step', x: 150, y: 345, width: 115, height: 26, style: 'ledge' },
      { id: 'p-cat-mid', x: 315, y: 345, width: 325, height: 180, style: 'stone' },
      { id: 'p-cat-low', x: 640, y: 465, width: 115, height: 60, style: 'stone' },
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
      { id: 'p-cat-high', x: 640, y: 330, width: 115, height: 26, style: 'ledge' },
      { id: 'p-cat-exit', x: 755, y: 290, width: 175, height: 235, style: 'stone' },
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
    bgAssetUrl: 'assets/bg-neon-aqueduct.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 24000,
    parMoves: 13,
    rewardRelicId: 'alchemical-vial',
    spawn: { x: 85, y: 312 },
    platforms: [
      { id: 'p-aq-start', x: 30, y: 350, width: 180, height: 175, style: 'stone' },
      { id: 'p-aq-basin', x: 210, y: 465, width: 210, height: 60, style: 'stone' },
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
      { id: 'p-aq-pillar', x: 420, y: 350, width: 140, height: 175, style: 'stone' },
      { id: 'p-aq-right-low', x: 560, y: 430, width: 175, height: 95, style: 'stone' },
      { id: 'p-aq-upper', x: 565, y: 300, width: 150, height: 26, style: 'ledge' },
      { id: 'p-aq-ceiling', x: 435, y: 120, width: 220, height: 28, style: 'ledge' },
      { id: 'p-aq-exit', x: 735, y: 270, width: 195, height: 255, style: 'stone' },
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
    bgAssetUrl: 'assets/bg-rift-bridge.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 25000,
    parMoves: 14,
    rewardRelicId: 'starlight-lens',
    spawn: { x: 75, y: 362 },
    platforms: [
      { id: 'p-rf-start', x: 25, y: 400, width: 170, height: 125, style: 'stone' },
      { id: 'p-rf-low', x: 195, y: 470, width: 195, height: 55, style: 'stone' },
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
      { id: 'p-rf-island', x: 390, y: 345, width: 165, height: 180, style: 'stone' },
      { id: 'p-rf-pit2', x: 555, y: 475, width: 190, height: 50, style: 'stone' },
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
      { id: 'p-rf-ceiling', x: 375, y: 120, width: 180, height: 28, style: 'ledge' },
      { id: 'p-rf-exit', x: 745, y: 265, width: 190, height: 260, style: 'stone' },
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
    bgAssetUrl: 'assets/bg-sovereign-throne.jpg',
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 32000,
    parMoves: 18,
    rewardRelicId: 'sovereign-crown',
    rewardSkinId: 'void-knight',
    spawn: { x: 75, y: 372 },
    platforms: [
      { id: 'p-th-start', x: 25, y: 410, width: 200, height: 115, style: 'stone' },
      { id: 'p-th-low', x: 225, y: 465, width: 255, height: 60, style: 'stone' },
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
      { id: 'p-th-terrace', x: 375, y: 290, width: 300, height: 26, style: 'ledge' },
      { id: 'p-th-key-ledge', x: 475, y: 210, width: 105, height: 22, style: 'ledge' },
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
      { id: 'p-th-ceiling', x: 235, y: 115, width: 110, height: 28, style: 'ledge' },
      { id: 'p-th-exit', x: 735, y: 275, width: 200, height: 250, style: 'stone' },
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

/** Campaign order, from gentlest to hardest. */
const CAMPAIGN_ORDER: string[] = [
  'clocktower-tutorial',
  'crystal-caverns',
  'clocktower-day1',
  'rift-bridge',
  'neon-aqueduct',
  'relay-tower',
  'starlight-observatory',
  'clocktower-vault',
  'phantom-catacombs',
  'sovereign-throne',
];

const regionOf = (lvl: LevelDef): string => {
  const parts = lvl.dayLabel.split('•');
  const region = parts[parts.length - 1];
  return region ? region.trim() : 'Clocktower';
};

const buildCampaign = (): LevelDef[] => {
  const pool = [...HANDCRAFTED_LEVELS];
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
