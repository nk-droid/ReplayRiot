import type { BloomDef } from '../blooms';
import type { RiftZoneDef } from '../corruption';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Every floor and petal top (doc y 12). */
const FLOOR = 480;
/** Petal width (doc 80). */
const PETAL = 80;

/** Bloom centres: the teaching row (doc spacing), then 200 px apart. */
const A = [300, 460, 620, 780];
const B = [1140, 1340, 1540, 1740, 1940];
const D = [3120, 3320, 3520, 3720, 3920];

const G1 = { x: 840, w: 200 };
const G2 = { x: 2100, w: 520 };
/** The pit under bridge G3 (doc 200 px wide). */
const PIT = { x: G2.x + G2.w, w: 300 };
const G4 = { x: PIT.x + PIT.w, w: 100 };
/** The exit ground, 170 px past D5's petals. */
const G5 = { x: 4130, w: 150 };

const BEACON_X = 2150;
/** H1, the always-open bloom that holds crate CR. */
const H1_X = 2400;
const H1_Y = 300;
/** The cup under H1's east petals: CR drops in flush with the floor, on P3. */
const CUP = { x: H1_X + 18, w: 44, depth: 40 };
/** Spiked post SP between D4 and D5. */
const SP_X = D[3]! + 80;

const bloom = (
  id: string,
  x: number,
  cycle: number,
  openTicks: number,
  phase: number,
  y = FLOOR
): BloomDef => ({ id, x, y, cycle, openTicks, phase, width: PETAL });

/**
 * Grey Stall static over a bloom's petals, 36 px tall: an echo standing on
 * the petals is inside (centre y 461), one standing on a stalled echo's
 * head is not (centre 423). The node is sealed under the petals.
 */
const grey = (id: string, x: number): RiftZoneDef => ({
  id,
  rect: { x: x - PETAL / 2, y: FLOOR - 36, w: PETAL, h: 36 },
  strain: 'stall',
  mode: 'static',
  nodeAt: { x, y: FLOOR + 40 },
  nodeCoverable: false,
  nodeShielded: true,
});

/**
 * Bloom clocks. Every segment is a fresh run from tick 0, so segment 2's
 * clocks start at the commit. Each off-beat pair shares a cycle and the
 * second opens 80 ticks after the first shuts (the longest jump, a coyote
 * leap off a 2-high stack, is airborne 63).
 */
const B1_PHASE = 120;
const B2_PHASE = 60;
const B4_PHASE = 180;
const D1_PHASE = 50;
const D2_PHASE = 40;
const D4_PHASE = 140;
/** B2 / D2 open 120 of 300; B3 / D3 open 90 from 200 later. */
const OFF_A = { cycle: 300, open: 120, next: 200, nextOpen: 90 };
/** B4 / D4 open 96 of 240; B5 / D5 open 60 from 176 later. */
const OFF_B = { cycle: 240, open: 96, next: 176, nextOpen: 60 };

/**
 * Daily 73 · Bloom Rhythm (plans/daily/challenges/daily_073.md), Week 11
 * "Frost & Bloom" day 3. Four screens of 80 px moonblooms over the pit,
 * each on its own clock, with off-beats: pairs of neighbours that are never
 * open in turn, so no hop between them exists, live or recorded. Arrows
 * only shut a bloom. The missing beats are bodies: an echo standing a
 * second on an open bloom in grey static stalls and stays in the air when
 * the petals fold; on the last off-beat a spiked post takes an echo as a
 * statue instead. (The doc's grey fields G1–G3 are `grey-b2`, `grey-b4`
 * and `grey-d2`; G3 is the bridge.)
 *
 * Segment 1, the Off-Beats (bloom clocks from spawn):
 * - Echo 1 hops the teaching row A1–A4, takes B1 and lands on B2 at 398,
 *   38 ticks into its opening, and stands still: it stalls in grey-b2 at
 *   455, 26 ticks before B2 folds.
 * - Echo 2 waits on G1 for that stall, takes B1, hops onto echo 1's head
 *   (above the static), takes B3 as it opens (561), leaps for B4 before it
 *   opens and lands at 676, 15 ticks in: it stalls in grey-b4 at 733, 24
 *   before B4 folds.
 * - You take B1 onto echo 1's head, wait for B3's next opening (861), hop
 *   onto echo 2's head, leave it just before B5 opens (1076) and run to the
 *   beacon: 1146.
 * Segment 2, the Coda (clocks from the commit):
 * - Echo 1 looses a 45° Stun Arrow from x 2246 into always-open H1 (62):
 *   it snaps shut, crate CR slides off the bud into the cup on P3 (98) and
 *   bridge G3 spans the pit. It crosses, takes D1 and D2 and stalls in
 *   grey-d2 at 435.
 * - Echo 2 crosses D2 on echo 1's head, takes D3 and D4 and drops onto
 *   SP's spikes: a statue at 690.
 * - You follow to echo 1's head, take D3 and D4 on their next beat, the
 *   statue, D5 and the exit: 1110 (both segments 2256 ticks, 37.6 s).
 *
 * Changes from the doc:
 * - The off-beats are 80 ticks long (doc 30). A full jump is airborne 50
 *   ticks, coyote time adds 4 and a leap off a two-body stack is airborne
 *   63: with the doc's clocks you hopped B2 → B3 and B4 → B5 alone, leaving
 *   as one folded and landing as the next opened (tested). So B2 / D2 open
 *   120 of 300 ticks (doc 240) and B3 / D3 open 200 later; B4 / D4 open 96
 *   of 240 (doc 90 of 180) and B5 / D5 open 176 later, for 60.
 * - B3 / D3 open 90 (doc 72): B3 still overlaps B4's opening, so echo 2
 *   leaps over and lands early enough to stall. With 72, B3 folded under
 *   the scripted echo 2 before B4 opened (lost at 661).
 * - Blooms 200 px apart in rows B and D (doc 160): at 160 a coyote leap
 *   from B1 cleared B2 onto B3 (and B3 onto B5), skipping both stalls; at
 *   180 a leap off an echo standing on B1's east lip did it (both tested).
 *   At 200 neither does. The teaching row keeps 160 (a skip there costs
 *   nothing). G2 starts 320 px past B4 and G5 170 px past D5, so no leap
 *   off an echo on B4 / D4, nor off a statue anywhere on SP, skips B5 / D5.
 *   The chamber is 4280 px wide (doc 3840).
 * - The pit under G3 is 300 px (doc 200, which a running jump cleared; a
 *   crate pushed out over the lip is no step across 300).
 * - P3 is in a cup under H1's east petals (doc: a plate on the floor): on
 *   the floor the bodies walking east to the bridge shoved CR off the plate
 *   and G3 retracted under the next (tested). CR sits on the petals beside
 *   the bud, slides off it when H1 snaps and drops flush into the cup, and
 *   walkers cross on top of it. An echo standing in the cup holds G3 too,
 *   but that is an echo D2 or SP needs.
 * - No engine change: per-bloom `openTicks` already exists, and every
 *   segment's bloom clocks start at its own tick 0 (`phaseFrom` 'segment'
 *   is the default), so segment 2's phases are set for that clock.
 * - Hop timings are the engine's: echo 1 lands on B2 at 398 (doc 584),
 *   echo 2 stalls at 733 (doc 814), the beacon at 1146 (doc 1150).
 * - Left out: the Hourglass Grain reward (no `riftReward` field), the ring
 *   clocks on the petals and the floor chart of off-beats (art).
 */
export const DAILY_073: LevelDef = {
  id: 'daily-073-bloom-rhythm',
  dayLabel: 'Daily 77 • Frost & Bloom',
  title: 'Bloom Rhythm',
  subtitle: 'Hold the beat the garden skips.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: G5.x + G5.w,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 40000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(60, FLOOR),
  segments: [
    {
      id: 'the-off-beats',
      title: 'The Off-Beats',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
      beacon: { x: BEACON_X, y: FLOOR },
    },
    {
      id: 'the-coda',
      title: 'The Coda',
      spawn: spawnOn(BEACON_X - 14, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('br-g0', 0, FLOOR, 200),
    block('br-g1', G1.x, FLOOR, G1.w),
    block('br-g2', G2.x, FLOOR, CUP.x - G2.x),
    block('br-cup', CUP.x, FLOOR + CUP.depth, CUP.w),
    block('br-g2e', CUP.x + CUP.w, FLOOR, G2.x + G2.w - CUP.x - CUP.w),
    {
      id: 'g3',
      x: PIT.x,
      y: FLOOR,
      width: PIT.w,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p3',
      behavior: 'extend',
    },
    block('br-g4', G4.x, FLOOR, G4.w),
    block('br-sp', SP_X, FLOOR, 40),
    block('br-g5', G5.x, FLOOR, G5.w),
  ],
  blooms: [
    bloom('a1', A[0]!, 120, 72, 0),
    bloom('a2', A[1]!, 120, 72, 60),
    bloom('a3', A[2]!, 120, 72, 0),
    bloom('a4', A[3]!, 120, 72, 60),
    bloom('b1', B[0]!, 180, 108, B1_PHASE),
    bloom('b2', B[1]!, OFF_A.cycle, OFF_A.open, B2_PHASE),
    bloom('b3', B[2]!, OFF_A.cycle, OFF_A.nextOpen, B2_PHASE + OFF_A.next),
    bloom('b4', B[3]!, OFF_B.cycle, OFF_B.open, B4_PHASE),
    bloom('b5', B[4]!, OFF_B.cycle, OFF_B.nextOpen, B4_PHASE + OFF_B.next),
    bloom('h1', H1_X, 6000, 6000, 0, H1_Y),
    bloom('d1', D[0]!, 120, 72, D1_PHASE),
    bloom('d2', D[1]!, OFF_A.cycle, OFF_A.open, D2_PHASE),
    bloom('d3', D[2]!, OFF_A.cycle, OFF_A.nextOpen, D2_PHASE + OFF_A.next),
    bloom('d4', D[3]!, OFF_B.cycle, OFF_B.open, D4_PHASE),
    bloom('d5', D[4]!, OFF_B.cycle, OFF_B.nextOpen, D4_PHASE + OFF_B.next),
  ],
  riftFields: [
    grey('grey-b2', B[1]!),
    grey('grey-b4', B[3]!),
    grey('grey-d2', D[1]!),
  ],
  switches: [
    {
      id: 'p3',
      x: CUP.x + 2,
      y: FLOOR + CUP.depth,
      width: CUP.w - 4,
      color: 'amber',
      label: 'P3',
      wirePoints: [
        { x: CUP.x + CUP.w / 2, y: FLOOR + CUP.depth },
        { x: CUP.x + CUP.w / 2, y: FLOOR + CUP.depth + 10 },
        { x: PIT.x, y: FLOOR + CUP.depth + 10 },
      ],
    },
  ],
  lasers: [],
  spikes: [{ id: 'sp-s', x: SP_X, y: FLOOR, width: 40, orientation: 'up' }],
  crates: [{ id: 'cr', x: H1_X, y: H1_Y - 40, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: G5.x + 60,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Some neighbours are never open in turn: no hop between them exists. Make the beat the garden skips.',
    'An echo that stands a second in the grey static on an open bloom stalls, and stays when the petals fold. Stand on its head, not in the static.',
    'Arrows only close a bloom. Close the one that holds the crate. Where there is no static, a spiked post makes a statue.',
  ],
};

/** Hop for a bloom once it is open. */
const hop = (
  id: string,
  x: number,
  holdJumpTicks: number
): WaypointAction[] => [
  { kind: 'waitForBloom', id, until: 'open' },
  { kind: 'jumpTo', x, holdJumpTicks },
];

/** The teaching row A1–A4, to G1's east end. */
const teachingRow: WaypointAction[] = [
  { kind: 'runTo', x: 186 },
  ...hop('a1', A[0]!, 6),
  { kind: 'runTo', x: A[0]! + 26 },
  ...hop('a2', A[1]!, 6),
  { kind: 'runTo', x: A[1]! + 26 },
  ...hop('a3', A[2]!, 6),
  { kind: 'runTo', x: A[2]! + 26 },
  ...hop('a4', A[3]!, 6),
  { kind: 'runTo', x: A[3]! + 26 },
  { kind: 'jumpTo', x: G1.x + 30, holdJumpTicks: 6 },
  { kind: 'runTo', x: G1.x + G1.w - 14 },
];

/** Echo 1 stands 22 px west of B2's (D2's) centre: in reach from B1 (D1). */
const REST_DX = -22;

/** From G1 (G4) onto B1 (D1) and to its east lip. */
const ontoFirst = (id: string, x: number): WaypointAction[] => [
  ...hop(id, x + 10, 6),
  { kind: 'runTo', x: x + 44 },
];

/** From the first bloom onto echo 1's head on the second. */
const ontoRest = (x: number): WaypointAction[] => [
  { kind: 'jumpTo', x: x + REST_DX, holdJumpTicks: 18 },
  { kind: 'runTo', x: x + REST_DX + 10 },
];

/** Echo 1: onto the second bloom early in its opening, and stand still. */
const stall = (id: string, x: number): WaypointAction[] => [
  ...hop(id, x + REST_DX, 6),
  { kind: 'runTo', x: x + REST_DX },
  { kind: 'wait', ticks: 200 },
];

/** Segment 2: from the beacon over bridge G3 to G4's east end. */
const overTheBridge: WaypointAction[] = [
  { kind: 'waitForSwitch', switchId: 'p3' },
  { kind: 'runTo', x: G4.x + G4.w - 14, maxTicks: 400 },
];

export const DAILY_073_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Stands on B2 in the static: the frozen beat',
          actions: [
            ...teachingRow,
            ...ontoFirst('b1', B[0]!),
            ...stall('b2', B[1]!),
          ],
        },
        {
          roleLabel: 'Crosses on echo 1, stalls on B4: the second beat',
          actions: [
            ...teachingRow,
            { kind: 'waitForClone', clone: 0, strain: 'stall' },
            ...ontoFirst('b1', B[0]!),
            ...ontoRest(B[1]!),
            ...hop('b3', B[2]! - 10, 6),
            { kind: 'runTo', x: B[2]! + 36 },
            { kind: 'jumpTo', x: B[3]!, holdJumpTicks: 7 },
            { kind: 'wait', ticks: 200 },
          ],
        },
      ],
      finalPlayer: [
        ...teachingRow,
        { kind: 'waitForClone', clone: 0, strain: 'stall' },
        ...ontoFirst('b1', B[0]!),
        ...ontoRest(B[1]!),
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        ...hop('b3', B[2]! - 10, 6),
        { kind: 'runTo', x: B[2]! + 36 },
        { kind: 'jumpTo', x: B[3]! + 14, holdJumpTicks: 10 },
        { kind: 'runTo', x: B[3]! + 14 },
        // Leave the head just before B5 opens (1076).
        { kind: 'waitUntil', tick: 1046 },
        { kind: 'jumpTo', x: B[4]! + 10, holdJumpTicks: 4 },
        { kind: 'runTo', x: B[4]! + 26 },
        { kind: 'jumpTo', x: G2.x + 30, holdJumpTicks: 18 },
        { kind: 'runTo', x: BEACON_X },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Snaps H1 (the crate drops on P3), then stalls on D2',
          actions: [
            { kind: 'runTo', x: 2260 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            ...overTheBridge,
            ...ontoFirst('d1', D[0]!),
            ...stall('d2', D[1]!),
          ],
        },
        {
          roleLabel: 'Crosses on echo 1, a statue on SP',
          actions: [
            ...overTheBridge,
            { kind: 'waitForClone', clone: 0, strain: 'stall' },
            ...ontoFirst('d1', D[0]!),
            ...ontoRest(D[1]!),
            ...hop('d3', D[2]! - 10, 6),
            { kind: 'runTo', x: D[2]! + 36 },
            { kind: 'jumpTo', x: D[3]!, holdJumpTicks: 10 },
            { kind: 'runTo', x: D[3]! + 20 },
            { kind: 'jumpTo', x: SP_X + 20, holdJumpTicks: 6 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        ...overTheBridge,
        { kind: 'waitForClone', clone: 0, strain: 'stall' },
        ...ontoFirst('d1', D[0]!),
        ...ontoRest(D[1]!),
        // D3's next beat, once the statue stands.
        { kind: 'waitUntil', tick: 700 },
        ...hop('d3', D[2]! - 10, 6),
        { kind: 'jumpTo', x: D[3]! + 10, holdJumpTicks: 10 },
        { kind: 'runTo', x: D[3]! + 20 },
        { kind: 'jumpTo', x: SP_X + 14, holdJumpTicks: 6 },
        // Off the statue just before D5 opens (1036).
        { kind: 'waitUntil', tick: 1016 },
        { kind: 'jumpTo', x: D[4]! + 10, holdJumpTicks: 2 },
        { kind: 'runTo', x: D[4]! + 26 },
        { kind: 'jumpTo', x: G5.x + 30, holdJumpTicks: 18 },
        { kind: 'runTo', x: G5.x + 90, maxTicks: 200 },
      ],
    },
  ],
};
