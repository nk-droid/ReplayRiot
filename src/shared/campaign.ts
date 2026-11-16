import { THE_LAST_ECHO } from './bosses';
import type { LevelDef, PlatformDef, Point } from './levels';

/**
 * Campaign chambers. Each one is a plain LevelDef; geometry is in world
 * px (a screen is 960 × 540, wider chambers scroll).
 */

const BOTTOM = 540;

/** A stone block from y down to the bottom of the world (or a set height). */
const block = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = BOTTOM - y
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

const ledge = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({ id, x, y, width, height: 24, style: 'ledge' });

const spawnOn = (x: number, floorY: number): Point => ({ x, y: floorY - 38 });

/**
 * Stage 9 · The Celestial Observatory. Tripwires fire gargoyles; the
 * ladder volley sticks in wood for 4 s, so a clone has to trip it while you
 * wait below; an arrow drops the drawbridge; the sentinel has to eat a
 * clone right before you cross.
 */
export const CELESTIAL_OBSERVATORY: LevelDef = {
  id: 'starlight-observatory',
  dayLabel: 'Lv 9 • Observatory',
  title: 'The Celestial Observatory',
  subtitle:
    'Tripwires fire the gargoyles. Their arrows build a ladder, but only for a moment.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 27000,
  parMoves: 20,
  rewardRelicId: 'astral-compass',
  teaches: ['tripwire', 'arrow-steps', 'sentinel-feed'],
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the corridor, with the ladder wire at the bottom of a pit
    // too deep to climb out of (whoever trips it stays there).
    block('ob-floor1', 25, 420, 235),
    block('ob-wire-pit', 260, 530, 80, 10),
    block('ob-floor1b', 340, 420, 620),
    // Screen 2: the ladder gallery and the chasm's near side.
    block('ob-floor2', 960, 340, 540),
    block('ob-column-left', 1000, 60, 40, 220),
    block('ob-column-right', 1300, 60, 40, 230),
    block('ob-bridge-mount', 1420, 20, 40, 60),
    ledge('ob-key-ledge', 1104, 110, 100),
    // Screen 3: far side, sentinel walkway, exit.
    block('ob-floor3', 1800, 340, 300),
    block('ob-walkway', 2100, 340, 500, 40),
    block('ob-ceiling', 2100, 240, 500, 40),
    block('ob-exit', 2600, 340, 255),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      id: 'ob-sentinel',
      x: 2350,
      y: 314,
      minX: 2150,
      maxX: 2550,
      speed: 110,
      radius: 22,
    },
  ],
  key: { id: 'ob-key', x: 1154, y: 86 },
  tripwires: [
    {
      id: 'ob-wire-ladder',
      x1: 266,
      x2: 334,
      y: 520,
      trapIds: ['ob-gargoyle-low', 'ob-gargoyle-mid', 'ob-gargoyle-high'],
    },
    {
      id: 'ob-wire-corridor',
      x1: 560,
      x2: 600,
      y: 410,
      trapIds: ['ob-gargoyle-corridor'],
    },
    {
      id: 'ob-wire-bridge',
      x1: 1400,
      x2: 1440,
      y: 330,
      trapIds: ['ob-gargoyle-bridge'],
    },
  ],
  arrowTraps: [
    { id: 'ob-gargoyle-corridor', x: 940, y: 395, dir: -1 },
    { id: 'ob-gargoyle-low', x: 1290, y: 260, dir: -1 },
    { id: 'ob-gargoyle-mid', x: 1290, y: 210, dir: -1 },
    { id: 'ob-gargoyle-high', x: 1290, y: 160, dir: -1 },
    { id: 'ob-gargoyle-bridge', x: 1460, y: 60, dir: 1 },
  ],
  panels: [
    { id: 'ob-panel-corridor', x: 25, y: 330, width: 20, height: 90 },
    {
      id: 'ob-panel-ladder',
      x: 1040,
      y: 140,
      width: 24,
      height: 140,
      stuckTicks: 240,
    },
  ],
  drawbridges: [
    {
      id: 'ob-drawbridge',
      hingeX: 1800,
      y: 340,
      length: 300,
      side: -1,
      anchor: { x: 1720, y: 78 },
    },
  ],
  exit: {
    x: 2760,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'Jump over tripwires, unless you want the trap to fire.',
    'The arrow ladder only lasts a few seconds. Have a clone trip it while you wait below.',
  ],
};

/**
 * Stage 150 · The Last Echo (plans/campaign/stages/stage_150.md). Two
 * screens wide and two tall: the Hall of the Overwritten above (phases 1
 * and 2) and the Undertime Sea below (phase 3). Each phase is committed on
 * its own; the boss's rules live in `lastEcho.ts`.
 */
export const THE_LAST_ECHO_CHAMBER: LevelDef = {
  id: 'the-last-echo',
  dayLabel: 'Lv 150 • The Undertime',
  title: 'The Last Echo',
  subtitle: 'Everything you overwrote is still here.',
  bgKey: 'bg-last-echo-hall',
  bgAssetUrl: 'assets/backgrounds/the-last-echo-hall.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  parAttempts: 20,
  parTimeMs: 50000,
  parMoves: 95,
  rewardRelicId: 'sovereign-crown',
  rewardSkinId: 'crowned-sovereign',
  teaches: ['counterfeit', 'undertow', 'purifying-echo'],
  // Drawn near the sheet's native size so the art stays crisp: it floats
  // behind the hall with the hourglass in its chest.
  boss: { boss: THE_LAST_ECHO, x: 960, y: 420, height: 220 },
  lastEcho: true,
  spawn: spawnOn(80, 480),
  segments: [
    { id: 'what-you-kept', spawn: spawnOn(80, 480), maxClones: 2 },
    { id: 'what-you-threw-away', spawn: spawnOn(80, 480), maxClones: 2 },
    {
      id: 'the-last-echo',
      spawn: spawnOn(80, 880),
      maxClones: 1,
      backdrop: {
        key: 'bg-last-echo-sea',
        url: 'assets/backgrounds/the-last-echo-sea.jpg',
      },
    },
  ],
  quiver: { stun: 5, resonance: 2 },
  platforms: [
    // Upper half: the glass floor of the Hall of the Overwritten, a stair
    // of floating ledges up each side to the hourglass's height, and the
    // two plinths beside the colossus that its hands rest on.
    block('le-floor', 20, 480, 1880, 60),
    ledge('lg-l1', 220, 410, 120),
    ledge('lg-l2', 400, 330, 140),
    ledge('lg-r2', 1380, 330, 140),
    ledge('lg-r1', 1580, 410, 120),
    block('pl-l', 660, 420, 120, 60),
    block('pl-r', 1140, 420, 120, 60),
    // Lower half: the west shore, three stones, the isle and the far shore.
    block('sh-l', 20, 880, 220, 200),
    block('s1', 360, 880, 80, 60),
    block('s2', 560, 880, 80, 60),
    block('s3', 760, 880, 40, 60),
    block('isle', 880, 880, 160, 200),
    block('sh-r', 1600, 880, 300, 200),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  bells: [
    { id: 'bell-a', x: 400, y: 760, radius: 160 },
    { id: 'bell-b', x: 780, y: 760, radius: 160 },
  ],
  targets: [{ id: 'tg-lamp', x: 100, y: 760, ticks: 240 }],
  lamps: [
    {
      id: 'lamp-sea',
      x: 600,
      y: 600,
      length: 340,
      halfWidthRatio: 0.21,
      aimY: 900,
      sweep: { fromX: 380, toX: 820, periodTicks: 360 },
      targetId: 'tg-lamp',
    },
  ],
  water: [
    { id: 'sea', x: 240, y: 940, width: 1680, height: 140, lethal: 'timesand' },
  ],
  // No door: each phase ends when its four seals break.
  exit: {
    x: 960,
    y: 880,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Phase 1: the Grasp locks onto your echo nearest the hourglass. Step away before it lands and it crushes the copy walking 2 s behind.',
    'Phase 2: when a hand seizes your corrupted echo, hit it with Resonance (Q to swap, F to fire) and the hand burns.',
    'Phase 3: the Undertow stalls your echo on the stones. Free it fast so it reaches the core while it breathes.',
  ],
};

/** Glass that holds only some bodies (`PlatformDef.solidFor`). */
const glass = (
  id: string,
  x: number,
  y: number,
  width: number,
  holds: 'echoes' | 'runner'
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 20,
  style: 'ledge',
  solidFor: holds,
});

/** A floor-to-ceiling gate on the lower deck, open while `switchId` holds. */
const deckGate = (id: string, x: number, switchId: string): PlatformDef => ({
  id,
  x,
  y: 160,
  width: 40,
  height: 260,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior: 'retract',
});

/** A vertical pulse beam on the lower deck (ceiling to floor) or the upper one. */
const pulseBeam = (
  id: string,
  x: number,
  deck: 'lower' | 'upper',
  onTicks: number,
  offTicks: number,
  offsetTicks = 0
) => ({
  id,
  x1: x,
  y1: deck === 'lower' ? 160 : 8,
  x2: x,
  y2: deck === 'lower' ? 420 : 140,
  controlledBySwitchIds: [],
  pulse: { onTicks, offTicks, offsetTicks },
});

/** A gate across the upper deck, open while its timer target is lit. */
const deckDoor = (id: string, x: number, targetId: string): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 40,
  height: 140,
  style: 'bridge',
  controlledBySwitchId: targetId,
  behavior: 'retract',
});

/** A gear hound on the upper deck (nothing above it to leap to). */
const deckHound = (id: string, minX: number, maxX: number) => ({
  id,
  look: 'gear-hound' as const,
  x: (minX + maxX) / 2,
  y: 118,
  minX,
  maxX,
  speed: 140,
  radius: 22,
});

/**
 * Stage 131 · The Long Way Round. The exit glows right above the spawn on
 * the sealed upper deck; the only way up is a lift eight screens east. Four
 * beacon segments along the lower deck (echo glass, a hasted stair against
 * a 4 s door, a wake yard with a leaping hound and a rope-hung crate, the
 * lift), then the run home along the hasted top, split by a beacon halfway.
 * Every screen, on both decks, holds something to time, jump, shoot or
 * solve.
 */
export const THE_LONG_WAY_ROUND: LevelDef = {
  id: 'rift-long-way-round',
  dayLabel: 'Lv 131 • Rift Bridge',
  title: 'The Long Way Round',
  subtitle: 'The exit is right above you. The only way up is at the far end.',
  bgKey: 'bg-long-way-round',
  bgAssetUrl: 'assets/backgrounds/the-long-way-round.jpg',
  width: 7680,
  maxClones: 2,
  parAttempts: 14,
  parTimeMs: 90000,
  parMoves: 150,
  teaches: ['echo-glass', 'haste-field', 'rift-wake', 'lift'],
  spawn: spawnOn(60, 420),
  segments: [
    {
      id: 'glass-toll',
      title: 'The Glass Toll',
      spawn: spawnOn(60, 420),
      maxClones: 2,
      beacon: { x: 1860, y: 420 },
    },
    {
      id: 'hot-stair',
      title: 'The Hot Stair',
      spawn: spawnOn(1860, 420),
      maxClones: 2,
      beacon: { x: 3780, y: 420 },
    },
    {
      id: 'wake-yard',
      title: 'The Wake Yard',
      spawn: spawnOn(3780, 420),
      maxClones: 2,
      beacon: { x: 5700, y: 420 },
    },
    {
      id: 'lift-shaft',
      title: 'The Lift Shaft',
      spawn: spawnOn(5700, 420),
      maxClones: 2,
      beacon: { x: 3880, y: 140 },
    },
    {
      id: 'processional',
      title: 'The Processional',
      spawn: spawnOn(3880, 140),
      maxClones: 2,
    },
  ],
  quiver: { stun: 5, resonance: 2 },
  platforms: [
    // The upper deck (the sealed processional) is the lower deck's ceiling.
    // Its three skylights are now glass: they hold you, not your echoes.
    block('up-1', 0, 140, 1400, 20),
    glass('sky-1', 1400, 140, 160, 'runner'),
    block('up-2', 1560, 140, 1640, 20),
    glass('sky-2', 3200, 140, 160, 'runner'),
    block('up-3', 3360, 140, 1640, 20),
    glass('sky-3', 5000, 140, 160, 'runner'),
    block('up-4', 5160, 140, 2400, 20),
    block('wall-e', 7640, 0, 40, 540),
    // The processional's gargoyle posts and timer doors.
    block('post-u7', 5880, 70, 40, 70),
    deckDoor('ug-6', 5400, 'T6'),
    block('post-u3', 2160, 70, 40, 70),
    deckDoor('ug-2', 1700, 'T7'),
    // Segment 1 · The Glass Toll: a bottomless gap spanned by echo glass.
    block('lw-1a', 0, 420, 700),
    glass('eg-1', 700, 420, 480, 'echoes'),
    block('lw-1b', 1180, 420, 740),
    deckGate('sh-1', 1600, 'T1'),
    // Segment 2 · The Hot Stair: a hasted lane above the floor, a 4 s door.
    block('lw-2', 1920, 420, 1920),
    ledge('lane-2', 2400, 340, 860),
    deckGate('d-2', 3500, 'T2'),
    // Segment 3 · The Wake Yard: a catwalk the hound leaps onto.
    block('lw-3', 3840, 420, 1920),
    ledge('cat-3', 3880, 330, 520),
    deckGate('g-3', 5600, 'HP3'),
    // Segment 4: a beam, a pit, spikes, the lift plate and the shaft.
    block('lw-4a', 5760, 420, 640),
    block('lw-4b', 6560, 420, 1000),
  ],
  switches: [
    {
      id: 'HP3',
      x: 4840,
      y: 420,
      width: 120,
      color: 'magenta',
      label: 'Heavy plate',
      weight: 2,
      wirePoints: [
        { x: 4960, y: 436 },
        { x: 5620, y: 436 },
      ],
    },
    {
      id: 'PL',
      x: 7400,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Lift plate',
      wirePoints: [
        { x: 7480, y: 436 },
        { x: 7560, y: 436 },
      ],
    },
  ],
  lasers: [
    pulseBeam('lz-6', 5280, 'lower', 45, 75),
    pulseBeam('lz-7', 6000, 'lower', 50, 70),
    pulseBeam('lz-u8', 7200, 'upper', 50, 70),
    pulseBeam('lz-u4', 3480, 'upper', 50, 70, 30),
    pulseBeam('lz-u1', 560, 'upper', 50, 70, 60),
  ],
  spikes: [
    { id: 'sp-1', x: 360, y: 420, width: 80, orientation: 'up' },
    { id: 'sp-8', x: 6960, y: 420, width: 80, orientation: 'up' },
    { id: 'sp-u8', x: 6740, y: 140, width: 80, orientation: 'up' },
    { id: 'sp-u6', x: 4880, y: 140, width: 80, orientation: 'up' },
    { id: 'sp-u4', x: 3000, y: 140, width: 80, orientation: 'up' },
  ],
  crates: [
    { id: 'cr-3', x: 4700, y: 240, size: 40, hangFrom: { x: 4720, y: 160 } },
  ],
  sentinels: [
    {
      id: 'hd-3',
      look: 'gear-hound',
      x: 4100,
      y: 398,
      minX: 3920,
      maxX: 4300,
      speed: 140,
      radius: 22,
      leap: { up: 120, across: 200 },
    },
    deckHound('hd-u5', 4200, 4560),
    deckHound('hd-u2', 980, 1320),
  ],
  key: null,
  tripwires: [
    { id: 'tw-u7', x1: 6300, x2: 6316, y: 130, trapIds: ['ga-u7'] },
    { id: 'tw-u3', x1: 2600, x2: 2616, y: 130, trapIds: ['ga-u3'] },
  ],
  arrowTraps: [
    { id: 'ga-u7', x: 5926, y: 118, dir: 1 },
    { id: 'ga-u3', x: 2206, y: 118, dir: 1 },
  ],
  targets: [
    { id: 'T1', x: 1500, y: 200, ticks: 0, latch: true },
    { id: 'T2', x: 2560, y: 180, ticks: 240 },
    { id: 'T6', x: 5620, y: 40, ticks: 180 },
    { id: 'T7', x: 1920, y: 40, ticks: 180 },
  ],
  hasteFields: [
    { id: 'hf-2', x: 2400, y: 220, width: 860, height: 120 },
    { id: 'hf-up', x: 400, y: 40, width: 7120, height: 100 },
  ],
  rifts: [
    {
      id: 'df-2',
      strain: 'stall',
      y: 280,
      width: 160,
      height: 140,
      fromX: 2180,
      toX: 2420,
      speed: 120,
      dwellTicks: 30,
    },
    {
      id: 'df-3',
      strain: 'feral',
      y: 260,
      width: 160,
      height: 160,
      fromX: 4480,
      toX: 4880,
      speed: 120,
      dwellTicks: 30,
    },
  ],
  lifts: [
    {
      id: 'lift-4',
      x: 7560,
      width: 80,
      bottomY: 420,
      topY: 140,
      speed: 80,
      switchId: 'PL',
    },
  ],
  exit: {
    x: 120,
    y: 140,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Echo glass holds echoes, not you: a run that falls into the gap becomes a step.',
    'The hot lane hastes you. Light the timer from its start and run.',
    'The hound leaps onto the catwalk after you: put it to sleep with an arrow first. Then cut the rope: a crate stops the wake.',
    'An echo holds the lift plate. Ride up; on top, shoot the bullseyes to open the doors and jump the tripwires.',
  ],
};

/** The campaign, in play order. */
export const CAMPAIGN_CHAMBERS: LevelDef[] = [
  CELESTIAL_OBSERVATORY,
  THE_LONG_WAY_ROUND,
  THE_LAST_ECHO_CHAMBER,
];
