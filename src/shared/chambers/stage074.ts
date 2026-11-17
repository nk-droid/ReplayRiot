import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 74 · The Lending Library (plans/campaign/stages/stage_074.md). Four
 * halls of the Arcane Archives linked by chain bridges (`chainBridges.ts`):
 * sagging spans of chain you walk, that fall if their anchor chain is cut.
 *
 * Segment 1 (you alone):
 * - Walk chain bridge CB1 over the reading well (jump at its low point for
 *   the ink cache on the book-ledge).
 * - From the worn tile (x 599) hook lever L1's ball at 45° (199 px, the
 *   chain's limit) and reel: L1 flips, portcullis S1 lifts.
 * - From post T2 hook counterweight W at 45°, reel it down onto pan PW and
 *   tie off at T2. CB2 swings level over the chasm; cross, touch beacon B1.
 * Segment 2 (two echoes):
 * - Echo 1 walks into the grey field round book press P3's lane and stalls
 *   under it on anchor ring R3a: P3's first slam (tick 150) jams on it, so
 *   CB3's anchor chain is never cut. (An echo late into the lane is
 *   crushed and the slam cuts the chain: CB3 drops.)
 * - Echo 2 hops echo 1, crosses CB3 (on it as P3 jams), passes under book
 *   press P4 in its lift, walks through lever L4 (S4a lifts) and stops on
 *   the footstool mark at the Index Wall, then jumps straight up. You
 *   follow it, hop onto its head and jump near its apex (the Echo Vault):
 *   over the 200 px wall and down to the exit.
 * - Secret: the stalled echo is a step. From its head, jump up-left onto the
 *   gold shelf (92 px) for the gold fragment.
 *
 * Changes from the doc:
 * - The engine's crusher head isn't solid, so the "jammed press head" step
 *   is the stalled echo itself (top y 382, doc 342). The gold shelf is 40 px
 *   lower to match (y 290, still 92 px over the step and 130 over the
 *   floor), and the gold sits at (2110, 262): a floor jump's apex passes
 *   34 px under it, out of reach.
 * - S1 and S4a are portcullises (no bookcase skin): S1 lifts when L1 flips
 *   (the doc's 120 px slide right would park it in the corridor), S4a when
 *   L4 does. Both have stone lintels to the ceiling.
 * - L1 stands at y 290 so its ball is at (740, 260); its shelf and the ink
 *   ledge are one-way (a hook flies through, a stone shelf clanked it).
 * - Post T2 stands on the floor (knot at hand height): you throw from its
 *   right side, so the hook never crosses its knot.
 * - P3 has a housing over its column (x 2160–2200, y 0–220), like P4.
 * - Segment 2 doesn't wait for P3's first slam: echo 1 stalls at tick 126,
 *   so echo 2 and you set off at once and are on CB3 as P3 jams at 150
 *   (without echo 1 the slam drops you both). You meet P4 in its first
 *   lift (240–420) instead of the second.
 * - Walls close both ends.
 * - Left out: the lore mural, the reading-silhouette windows, the worn-tile
 *   and footstool decals, the bookcase dressing.
 */
export const STAGE_074: LevelDef = {
  id: 'the-lending-library',
  dayLabel: 'Lv 74 • Archives',
  title: 'The Lending Library',
  subtitle: 'Chains are architecture here. Keep the bridges hanging.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 34000,
  parMoves: 44,
  echoVault: true,
  corruption: true,
  teaches: ['chain-bridge'],
  quiver: { stun: 3, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  segments: [
    {
      id: 'lending-desk',
      title: 'The Lending Desk',
      spawn: spawnOn(60, 420),
      maxClones: 2,
      beacon: { x: 1880, y: 420 },
    },
    {
      id: 'bindery',
      title: 'The Bindery',
      spawn: spawnOn(1866, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ll-wall-l', 0, 0, 25),
    block('ll-wall-r', 3815, 0, 25),
    // Screen 1: the Lending Desk (the reading well is x 320–560).
    block('ll-f1a', 25, 420, 295),
    ledge('ll-ink-ledge', 420, 340, 40),
    block('ll-f1b', 560, 420, 720),
    ledge('ll-high-shelf', 700, 290, 80),
    block('ll-s1-lintel', 760, 0, 40, 180),
    {
      id: 's1',
      x: 760,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'l1',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Screen 2: the Pulley Stacks (the chasm is x 1280–1600).
    block('ll-stack-ceiling', 1080, 200, 200, 40),
    block('ll-f2', 1600, 420, 640),
    // Screen 3: the Bindery (the chasm is x 2240–2560).
    block('ll-gold-shelf', 2080, 290, 60, 20),
    block('ll-p3-housing', 2160, 0, 40, 220),
    block('ll-press-frame', 2200, 200, 40, 40),
    block('ll-f3', 2560, 420, 1255),
    // Screen 4: the Index Vault.
    block('ll-p4-housing', 2960, 0, 40, 220),
    block('ll-s4a-lintel', 3100, 0, 40, 180),
    {
      id: 's4a',
      x: 3100,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'l4',
      behavior: 'extend',
      skin: 'portcullis',
    },
    block('ll-index-wall', 3500, 220, 40, 200),
  ],
  chainBridges: [
    { id: 'cb1', a: { x: 320, y: 420 }, b: { x: 560, y: 420 }, sag: 20 },
    {
      id: 'cb2',
      a: { x: 1280, y: 420 },
      b: { x: 1600, y: 420 },
      sag: 25,
      liftSwitchId: 'pw',
      liftPulley: { x: 1600, y: 120 },
      liftWeightId: 'w',
    },
    {
      id: 'cb3',
      a: { x: 2240, y: 420 },
      b: { x: 2560, y: 420 },
      sag: 25,
      anchorChain: { from: { x: 2180, y: 420 }, to: { x: 2240, y: 420 } },
    },
  ],
  levers: [
    { id: 'l1', x: 740, y: 290, state: 'left', targets: ['s1'] },
    { id: 'l4', x: 3040, y: 420, state: 'right', targets: ['s4a'] },
  ],
  counterweights: [{ id: 'w', x: 1190, top: 280, bottom: 400, rest: 280 }],
  posts: [{ id: 't2', x: 1060, y: 420 }],
  switches: [
    {
      id: 'pw',
      x: 1120,
      y: 420,
      width: 100,
      color: 'amber',
      label: 'PW',
      // Under the floor to CB2's near ring.
      wirePoints: [
        { x: 1220, y: 420 },
        { x: 1220, y: 440 },
        { x: 1280, y: 440 },
        { x: 1280, y: 420 },
      ],
    },
  ],
  crushers: [
    {
      id: 'p3',
      x: 2160,
      topY: 220,
      bottomY: 420,
      periodTicks: 240,
      firstSlamTick: 150,
      slamTicks: 30,
      telegraphTicks: 30,
    },
    {
      id: 'p4',
      x: 2960,
      topY: 220,
      bottomY: 420,
      periodTicks: 240,
      firstSlamTick: 210,
      slamTicks: 30,
      telegraphTicks: 30,
    },
  ],
  riftFields: [
    {
      id: 'fg',
      rect: { x: 2140, y: 300, w: 80, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 2180, y: 240 },
      nodeCoverable: false,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 2110, y: 262 },
  inkCaches: [
    { id: 'll-ink-1', x: 440, y: 320, amount: 10 },
    { id: 'll-ink-2', x: 3180, y: 396, amount: 10 },
  ],
  exit: {
    x: 3760,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Chain bridges hold until their anchor chain is cut.',
    'A counterweight stays down only if you tie it.',
    'Freeze an echo under the press before its first slam.',
    'Ride your echo’s jump over the Index Wall, and jump again near its top.',
  ],
};

/** Segment 2: echo 2 jumps at the Index Wall with you on its head. */
const T_JUMP = 505;

/** Segment 2: from the beacon over echo 1 (stalling under P3) and CB3. */
const OVER_P3: WaypointAction[] = [
  { kind: 'runTo', x: 2140 },
  { kind: 'jumpTo', x: 2180 },
  { kind: 'runTo', x: 2930, maxTicks: 400 },
];

export const STAGE_074_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 605 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 1 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 1069 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'chain', action: 'tie' },
        { kind: 'jumpTo', x: 1240 },
        { kind: 'runTo', x: 1880, maxTicks: 300 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Stalls under book press P3: it jams, CB3 holds',
          actions: [{ kind: 'runTo', x: 2180 }],
        },
        {
          roleLabel: 'Crosses under P4, waits at the Index Wall and jumps',
          actions: [
            ...OVER_P3,
            { kind: 'waitForCrusher', id: 'p4', phase: 'up', maxTicks: 400 },
            { kind: 'runTo', x: 3460, maxTicks: 300 },
            { kind: 'waitUntil', tick: T_JUMP },
            { kind: 'jump', holdJumpTicks: 18 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 40 },
        ...OVER_P3,
        { kind: 'waitForCrusher', id: 'p4', phase: 'up', maxTicks: 400 },
        { kind: 'runTo', x: 3420, maxTicks: 300 },
        { kind: 'jumpTo', x: 3460 },
        { kind: 'waitUntil', tick: T_JUMP + 15 },
        { kind: 'jumpTo', x: 3600 },
        { kind: 'runTo', x: 3794, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
