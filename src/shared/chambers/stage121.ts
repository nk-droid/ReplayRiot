import { sanctumBell } from '../bells';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A crystal block (not hookable, not anchorable). */
const crystal = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'crystal',
});

/** A glass pane in the lift shaft (a bell's ring breaks it). */
const pane = (id: string, y: number): PlatformDef => ({
  id,
  x: 1294,
  y,
  width: 80,
  height: 20,
  style: 'glass',
});

/**
 * Stage 121 · Pollinators (plans/campaign/stages/stage_121.md).
 * Chime bats on the chain (`BAT_CHAIN_API.md`): hook a bat, drag it through
 * a bell, bind it to a bell so it rings on every flutter.
 *
 * - Echo 1 (the courier) climbs onto CS1 and stands in the loft until static
 *   field F1 stalls it, 149 px from BL1. Woken, it walks on to TS1 and stays
 *   there, so G1 stays open.
 * - Echo 2 (the ringer) waits on the chalk mark until bloom BM1 opens, hooks
 *   BT1 at 45° through the open bloom head, walks under BL1's lantern, and
 *   reels when BT1 turns back over it: the bat is dragged down through the
 *   lantern's grille and rings BL1, which wakes the courier. It lets go,
 *   passes G1, climbs into the pulpit LE, hooks BT2 level through LE's west
 *   slot, turns and binds it to BL2 through the massif's slot. BT2 then
 *   yanks BL2 on every slack-to-taut turn of its link, one ring every 90
 *   ticks, so the shaft's panes break and never get the 360 ticks they need
 *   to grow back.
 * - You follow through G1, board lift M2 and ride through the empty frames to
 *   the gallery and the portal.
 *
 * Changes from the doc (each one closes a route with fewer echoes or a ring
 * that skips the bat chain):
 * - Bells are sealed against arrows, hooks and bodies (any of those rings a
 *   sanctum bell). BL1 (540, 320; doc 600, 320) sits in a crystal cup whose
 *   top is a one-way grille: only a bat dragged down through it reaches the
 *   bell. Its back wall rises as a fin to y 200 so the grille can't be
 *   reached from CS1. BL2 (1214, 231; doc 1380, 260) is embedded in a crystal
 *   massif west of the shaft with one level slot (24 px, 28 long) facing LE.
 * - The doc's 45° line through BL1 would hook the bell itself, so the drag
 *   is hook-then-walk: the throw from the mark passes beside the lantern and
 *   BM1 gates it (width 40 petals, so the open head lets the hook through;
 *   the closed bud blocks it). BT1's lane is x 200–620 (doc 200–760): it
 *   turns just past the lantern, so it hovers over it for a long window.
 * - The binder's perch is a trap: LE is a crystal pulpit entered by jumping
 *   up through a one-way section of its floor (y 250), walls to y 100. Binding
 *   spends your chain, so the runner can't bind BT2 and still reach the lift
 *   (doc: LE is a plain ledge, and its "runner binds BT2" alternative needed
 *   only one echo). BT2 (doc lane x 1420–1660) flies a 90 px lane in a
 *   crystal cage west of LE, hookable only through LE's slot; with a lane
 *   period of 90 ticks its link goes taut once per bob.
 * - The shaft (deck and panes x 1294–1374; doc 1260–1340) stands 34 px
 *   clear of the massif, so a rider an intact pane squeezes off the deck
 *   drops through open air instead of finding a foothold to climb back on
 *   above the pane. M2 runs at 120 px/s (doc 60), so the ride is 2.7 s.
 * - TS1 runs 60 ticks after a body leaves it (doc 240): with 240 you could
 *   press it yourself and still reach G1. Resonance Arrows are out of the
 *   quiver (doc ×2) as before. The loft has no roof now; the region east of
 *   the shaft is sealed decor (the altar).
 * - The gold floats over the aisle at (455, 255) (doc: on a shelf at 300):
 *   stun BT1 as it flies home from the lantern, it drops to the floor as a
 *   20 px step, and a jump from it takes the fragment. A floor jump misses.
 */
export const STAGE_121: LevelDef = {
  id: 'pollinators',
  dayLabel: 'Lv 121 • Conservatory',
  title: 'Pollinators',
  subtitle: 'Bats ring bells. You decide which, and when.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 30000,
  parMoves: 26,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the Aisle.
    block('po-floor', 0, 420, 1920),
    // BL1's lantern: a crystal cup (its back a tall fin) with a one-way
    // grille for a lid: only a bat dragged down through it reaches the bell.
    crystal('po-cup-w', 480, 286, 10, 72),
    crystal('po-cup-e', 590, 200, 10, 158),
    crystal('po-cup-b', 490, 348, 100, 10),
    ledge('po-cup-lid', 490, 286, 100),
    crystal('po-cs1', 640, 330, 20, 20),
    {
      id: 'g1',
      x: 640,
      y: 350,
      width: 20,
      height: 70,
      style: 'bridge',
      controlledBySwitchId: 'ts1',
      behavior: 'retract',
    },
    crystal('po-loft', 660, 330, 280, 20),
    crystal('po-east', 940, 0, 20, 350),
    // Screen 2: the Lift Chapel. BT2's cage, then the pulpit LE (a slot at
    // hand height each side; in through the one-way floor, never out).
    crystal('po-cage-t', 960, 120, 90, 20),
    crystal('po-cage-b', 960, 330, 110, 20),
    ledge('po-step', 1130, 360, 36),
    ledge('po-step2', 1130, 305, 36),
    crystal('po-le-f', 1070, 250, 60, 20),
    ledge('po-le', 1130, 250, 36),
    crystal('po-le-w', 1050, 100, 20, 116),
    crystal('po-le-w2', 1050, 246, 20, 84),
    // The massif round BL2 (LE's east wall), solid to the top beside the
    // shaft, with one slot from LE to the bell.
    crystal('po-ms-t', 1166, 0, 74, 219),
    crystal('po-ms-e', 1198, 219, 42, 24),
    crystal('po-ms-b', 1166, 243, 74, 97),
    crystal('po-shw', 1274, 0, 20, 360),
    crystal('po-she', 1374, 120, 20, 300),
    crystal('po-tb', 1374, 100, 286, 20),
    crystal('po-tbe', 1660, 0, 20, 120),
    pane('gp1', 340),
    pane('gp2', 260),
    pane('gp3', 180),
  ],
  bats: [
    {
      id: 'bt1',
      minX: 200,
      maxX: 620,
      y: 210,
      startX: 250,
      dir: 1,
      phaseDeg: 100,
    },
    {
      id: 'bt2',
      minX: 960,
      maxX: 1050,
      y: 231,
      startX: 970,
      dir: -1,
    },
  ],
  bells: [sanctumBell('bl1', 540, 320), sanctumBell('bl2', 1214, 231)],
  blooms: [
    {
      id: 'bm1',
      x: 410,
      y: 296,
      width: 40,
      cycle: 300,
      phase: 110,
      hanging: true,
    },
  ],
  riftFields: [
    {
      id: 'f1',
      rect: { x: 640, y: 250, w: 260, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 895, y: 256 },
      nodeCoverable: false,
    },
  ],
  timerSwitches: [{ id: 'ts1', x: 900, y: 330, width: 40, durationTicks: 60 }],
  movers: [
    {
      id: 'm2',
      width: 80,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 1334, y: 430 },
        { x: 1334, y: 110 },
      ],
      speed: 120,
      pauseTicks: 60,
      startTick: 580,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 455, y: 255 },
  exit: {
    x: 1560,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  bindMarks: [{ x: 355, y: 420, label: 'hook' }],
  hints: [
    'Hook the bat, walk under the lantern and reel it in when it flies over: a bat dragged through a bell rings it.',
    'The bell wakes the frozen courier, who holds the gate open.',
    'From the pulpit, hook the chapel bat and bind it to the bell: every flutter rings it, and the glass never grows back.',
  ],
};

type Route = LevelSolutionScript['finalPlayer'];

/** Echo 1, the courier: into the loft, frozen in F1, then onto TS1. */
const COURIER: Route = [
  { kind: 'runTo', x: 626 },
  { kind: 'jumpTo', x: 655 },
  { kind: 'runTo', x: 690 },
  { kind: 'wait', ticks: 36 },
  { kind: 'runTo', x: 920 },
  { kind: 'wait', ticks: 5 },
];

/**
 * Echo 2 on the mark: hook BT1 at 45° through the open bloom, walk under
 * the lantern and reel as BT1 turns back over it. The drag pulls it down
 * through the grille (BL1 rings at 238); a tap's second hook clanks off the
 * cup and the chain comes home (letting go in a bind kit).
 */
const DRAG: Route = [
  { kind: 'runTo', x: 355 },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: 128 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'runTo', x: 540 },
  { kind: 'wait', ticks: 20 },
  { kind: 'chain', action: 'reel', ticks: 23 },
  { kind: 'chain', action: 'bind', up: true },
];

/** Echo 2 into the pulpit LE: onto the step, up through LE's one-way floor. */
const TO_PULPIT: Route = [
  { kind: 'runTo', x: 1148 },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'runTo', x: 1100 },
  { kind: 'face', dir: -1 },
];

/**
 * From LE: hook BT2 level through the west slot as its bob crosses hand
 * height, turn and bind it to BL2 through the massif's slot (link 162).
 */
const BIND: Route = [
  { kind: 'waitUntil', tick: 581 },
  { kind: 'chain', action: 'fire' },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'bind' },
  { kind: 'wait', ticks: 5 },
];

/** Through G1 once the courier holds TS1, on to the shaft. */
const THROUGH_G1: Route = [
  { kind: 'waitForSwitch', switchId: 'ts1' },
  { kind: 'runTo', x: 1334 },
];

/** Board M2 once BL2 has broken the panes and ride to the gallery. */
const RIDE: Route = [
  { kind: 'waitForGlass', platformId: 'gp1', phase: 'broken' },
  { kind: 'waitForMover', moverId: 'm2', at: 'start' },
  { kind: 'waitForMover', moverId: 'm2', at: 'end' },
  { kind: 'runTo', x: 1590, maxTicks: 300 },
];

export const STAGE_121_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The courier: frozen under BL1, then holds TS1',
      actions: COURIER,
    },
    {
      roleLabel: 'The ringer: drags BT1 through BL1, binds BT2 to BL2',
      actions: [
        ...DRAG,
        { kind: 'waitForSwitch', switchId: 'ts1' },
        ...TO_PULPIT,
        ...BIND,
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 600 },
    { kind: 'waitForSwitch', switchId: 'ts1' },
    { kind: 'runTo', x: 1000 },
    { kind: 'waitUntil', tick: 550 },
    { kind: 'runTo', x: 1334 },
    ...RIDE,
  ],
};

/** The gold: stun BT1 on its way home, then a jump from the step it makes. */
const GOLD: Route = [
  { kind: 'wait', ticks: 100 },
  { kind: 'runTo', x: 238 },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: 234 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 455 },
  { kind: 'jump' },
  { kind: 'jump' },
];

/**
 * Routes for the tests (`src/server/chamberSecrets121.test.ts`). `gold`:
 * stun BT1 as it flies home from the lantern; it drops at x 455 as a 20 px
 * step, and a jump from it takes the fragment. Then the same lift.
 */
export const STAGE_121_ROUTES = {
  courier: COURIER,
  drag: DRAG,
  toPulpit: TO_PULPIT,
  bind: BIND,
  throughG1: THROUGH_G1,
  ride: RIDE,
  gold: GOLD,
};
