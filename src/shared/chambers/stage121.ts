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

/**
 * A crystal lantern round a small bell centred on (x, y): four 12 px walls
 * with the bell showing inside. Arrows, hooks and bodies can't reach it; a
 * chime bat flies straight through.
 */
const lantern = (id: string, x: number, y: number): PlatformDef[] => [
  crystal(`${id}-t`, x - 32, y - 36, 64, 12),
  crystal(`${id}-b`, x - 32, y + 24, 64, 12),
  crystal(`${id}-l`, x - 32, y - 24, 12, 48),
  crystal(`${id}-r`, x + 20, y - 24, 12, 48),
];

/** A glass pane in the lift shaft (a bell's ring breaks it). */
const pane = (id: string, y: number): PlatformDef => ({
  id,
  x: 1260,
  y,
  width: 80,
  height: 20,
  style: 'glass',
});

/**
 * Stage 121 · Pollinators (plans/campaign/stages/stage_121.md).
 * Chime bats, bells and a bloom: steer the bell-ringers. Built on the
 * existing bat rules (a chain can't hook or bind a bat), so a bat is
 * steered by its swoop instead: it dives at whoever is in the air under it,
 * and a dive that crosses a bell rings it.
 *
 * - Echo 1 (the courier) climbs onto CS1, walks into the loft and stands
 *   under BL1 until static field F1 stalls it, then walks on to TS1 and
 *   stays there (TS1 holds while it stands on it, so G1 stays open).
 * - Echo 2 (the ringer) climbs onto bloom BM1 while it's open and hops as
 *   BT1 reaches its east turn: BT1's dive runs back through BL1, the ring
 *   wakes the courier, and G1 opens. Then it goes through the corridor, up
 *   the chapel ledges and drops into the basket N2 (a 140 px pit it can't
 *   leave). The drop draws BT2's dive through BL2: all three panes break.
 * - You follow echo 2 through G1, board M2 at the bottom and ride it up
 *   through the empty frames to the gallery and the portal.
 *
 * Changes from the doc (the bat chain isn't built):
 * - The drag-ring of BT1 is a lure: BT1 swoops (zone band y 40–250, so
 *   only a hop from BM1's petals draws it; the stair and floor hops don't),
 *   and the hop has to come as BT1 turns at x 840 with a low bob for the
 *   dive to cross BL1. BT1's lane is x 560–840 at y 160 (doc 200–760 at
 *   210) and BL1 hangs at (740, 230) in the loft roof (doc (600, 320)), off
 *   BT1's flight band so it never rings by itself.
 * - The bound bat is the basket: BT2 hovers at x 1724 (a 1 px lane), swoops
 *   at anyone in the air with their centre at y 200–285 over x 1144+, and
 *   only N2 puts you there (floor hops peak at 295, and the 60 px gaps
 *   between panes stop a rider's hop at 299). Each hop in N2 is one ring;
 *   hops 90 ticks apart (one per bob) ring BL2 every 90 ticks, so the
 *   360-tick regrow always lands on a ring and the panes stay gone (the
 *   gold route uses this). One ring already clears the intended ride.
 * - Bells sit in hollow crystal lanterns: no arrow, hook or body reaches
 *   them, only bats. The loft (doc UP) is a crystal box 80 px tall over the
 *   corridor (floor 330, flush with CS1's top); F1 fills it (x 640–900) and
 *   TS1 (900–940) lies past it, so a courier always stalls before TS1.
 * - TS1 runs 60 ticks after a body leaves it (doc 240): with 240 you could
 *   press it yourself and still reach G1. Resonance Arrows are taken out
 *   of the quiver (doc ×2): one shot from inside the loft woke the courier
 *   with no bat at all.
 * - LE is gone (no bind perch) and the gallery has an east wall (x 1660,
 *   to the top), so an Echo Vault from the chapel floor can't reach it.
 *   M2 waits at the bottom until tick 640 (startTick 580) and the floor is
 *   continuous under it (its deck sinks flush into the floor).
 * - The gold sits on a bouquet shelf by BT2 (doc: over the aisle at 300):
 *   stun BT2, it drops to the floor as a 20 px step, hop from it onto the
 *   shelf (1760–1840, y 300). A floor hop beside the shelf misses it.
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
    ledge('po-step', 370, 380, 40),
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
    crystal('po-roof', 660, 236, 48, 14),
    crystal('po-roof2', 772, 236, 168, 14),
    ...lantern('po-bl1', 740, 230),
    crystal('po-east', 940, 0, 20, 350),
    // Screen 2: the Lift Chapel.
    ledge('po-a', 1030, 340, 60),
    ledge('po-b', 1030, 260, 60),
    crystal('po-n2w', 1110, 190, 40, 160),
    crystal('po-n2f', 1150, 330, 90, 20),
    crystal('po-shw', 1240, 0, 20, 360),
    crystal('po-she', 1340, 120, 20, 240),
    crystal('po-tb', 1340, 100, 320, 20),
    crystal('po-tbe', 1660, 0, 20, 120),
    ...lantern('po-bl2', 1420, 250),
    // The bouquet shelf: the gold sits 40 px in from either end.
    crystal('po-shelf', 1760, 300, 80, 20),
    pane('gp1', 340),
    pane('gp2', 260),
    pane('gp3', 180),
  ],
  bats: [
    {
      id: 'bt1',
      minX: 560,
      maxX: 840,
      y: 160,
      startX: 780,
      dir: -1,
      swoop: { margin: 130, above: 120, below: 90 },
    },
    {
      id: 'bt2',
      minX: 1724,
      maxX: 1725,
      y: 250,
      startX: 1724,
      swoop: { margin: 580, above: 50, below: 35 },
    },
  ],
  bells: [sanctumBell('bl1', 740, 230), sanctumBell('bl2', 1420, 250)],
  blooms: [
    { id: 'bm1', x: 490, y: 320, cycle: 300, phase: 180, hanging: true },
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
        { x: 1300, y: 430 },
        { x: 1300, y: 110 },
      ],
      speed: 60,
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
  goldFragment: { x: 1800, y: 280 },
  exit: {
    x: 1560,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A swooping bat dives at whoever hops under it. Hop from the bloom as it turns, and its dive crosses the bell.',
    'A bell wakes a frozen echo. Leave the courier standing under the bell.',
    'An echo in the basket calls the chapel bat through its bell. One hop per bob keeps the glass from growing back.',
  ],
};

type Route = LevelSolutionScript['finalPlayer'];

/** Echo 1, the courier: into the loft under BL1, frozen, then onto TS1. */
const COURIER: Route = [
  { kind: 'runTo', x: 600 },
  { kind: 'jumpTo', x: 650 },
  { kind: 'runTo', x: 760 },
  { kind: 'wait', ticks: 14 },
  { kind: 'runTo', x: 920 },
  { kind: 'wait', ticks: 5 },
];

/**
 * Echo 2 in the aisle: up onto the open bloom, then a hop as BT1 reaches
 * its east turn. Its dive runs back through BL1 and wakes the courier.
 */
const LURE: Route = [
  { kind: 'runTo', x: 360 },
  { kind: 'jumpTo', x: 390 },
  { kind: 'waitForBloom', id: 'bm1', until: 'open' },
  { kind: 'jumpTo', x: 444 },
  { kind: 'waitUntil', tick: 227 },
  { kind: 'jump' },
  { kind: 'runTo', x: 600 },
  { kind: 'waitForSwitch', switchId: 'ts1' },
];

/** Echo 2 in the chapel: up the ledges and down into the basket N2. */
const TO_BASKET: Route = [
  { kind: 'runTo', x: 1000 },
  { kind: 'jumpTo', x: 1060 },
  { kind: 'jumpTo', x: 1060 },
  { kind: 'jumpTo', x: 1130 },
  { kind: 'runTo', x: 1195 },
];

/**
 * Bell pulls: a hop in the basket on every BT2 bob (90 ticks apart). Each
 * hop draws a dive through BL2, and the panes' 360-tick regrow always
 * lands on a ring, so they stay gone for as long as the echo keeps it up.
 */
const bellPulls = (count: number): Route => [
  { kind: 'wait', ticks: 70 },
  ...Array.from({ length: count }, (_, i): Route =>
    i === 0
      ? [{ kind: 'jump' }]
      : [{ kind: 'wait', ticks: 39 }, { kind: 'jump' }]
  ).flat(),
];

/** The runner up to the shaft, behind echo 2 through G1. */
const TO_SHAFT: Route = [
  { kind: 'runTo', x: 600 },
  { kind: 'waitForSwitch', switchId: 'ts1' },
  { kind: 'runTo', x: 1230 },
];

/** Board M2 at its next bottom pause, ride it up and walk to the portal. */
const RIDE: Route = [
  { kind: 'waitForMover', moverId: 'm2', at: 'start', maxTicks: 900 },
  { kind: 'runTo', x: 1300 },
  { kind: 'waitForMover', moverId: 'm2', at: 'end' },
  { kind: 'runTo', x: 1590, maxTicks: 300 },
];

export const STAGE_121_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The courier: freezes under BL1, then holds TS1',
      actions: COURIER,
    },
    {
      roleLabel: 'The ringer: lures BT1 through BL1, then baits BT2 from N2',
      actions: [...LURE, ...TO_BASKET, { kind: 'wait', ticks: 10 }],
    },
  ],
  finalPlayer: [
    ...TO_SHAFT,
    { kind: 'waitForGlass', platformId: 'gp1', phase: 'broken' },
    { kind: 'runTo', x: 1300 },
    { kind: 'waitForMover', moverId: 'm2', at: 'end' },
    { kind: 'runTo', x: 1590, maxTicks: 300 },
  ],
};

/**
 * Routes for the tests (`src/server/chamberSecrets121.test.ts`):
 * - `gold`: the runner stuns BT2 (it drops to the floor as a 20 px step),
 *   hops from it onto the bouquet shelf for the fragment, and takes the next
 *   lift while echo 2 keeps pulling the bell from the basket.
 */
export const STAGE_121_ROUTES = {
  courier: COURIER,
  lure: LURE,
  toBasket: TO_BASKET,
  bellPulls,
  toShaft: TO_SHAFT,
  ride: RIDE,
};
