import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { spawnOn } from './build';

/** A stone slab (top-left x, y). */
const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/**
 * A sealed glass case: stone floor, clear glass walls and roof. `x`/`w` are
 * the interior, `floorY` its floor's top and `roofY` the roof's underside.
 */
const glassCase = (
  id: string,
  x: number,
  w: number,
  floorY: number,
  roofY: number
): PlatformDef[] => [
  { id: `${id}-floor`, x, y: floorY, width: w, height: 20, style: 'stone' },
  {
    id: `${id}-glass-l`,
    x: x - 20,
    y: roofY,
    width: 20,
    height: floorY + 20 - roofY,
    style: 'stone',
    skin: 'glass-case',
  },
  {
    id: `${id}-glass-r`,
    x: x + w,
    y: roofY,
    width: 20,
    height: floorY + 20 - roofY,
    style: 'stone',
    skin: 'glass-case',
  },
  {
    id: `${id}-glass-top`,
    x: x - 20,
    y: roofY - 20,
    width: w + 40,
    height: 20,
    style: 'stone',
    skin: 'glass-case',
  },
];

/**
 * Stage 77 · Ink and Static (plans/campaign/stages/stage_077.md). A shaft
 * of pan lifts with no engines: an echo looping on and off a pan works its
 * lift forever (`onSwitch` movers, the Loop strain, rift motes).
 *
 * - Echo 1 walks off the cellar floor into amber pit K1, presses the pan's
 *   wall, steps left 0.4 s and waits 0.3 s: the field loops it on that
 *   rhythm, ~1.4 s on PK1 in every 2 s. L1 rises, waits ~0.85 s at the top,
 *   sinks and rests.
 * - Echo 2 rides L1 up to A, waits for the grey mote M1 to drift past,
 *   jumps to B and shoots it (dispersed 4 s), climbs C and D and drops into
 *   pit K2 (no field). It presses PK2, steps left, and the amber mote M2
 *   sinks into the pit and touches it: it loops on its last 2 s, all of
 *   them pan rhythm. L2 works forever.
 * - You follow (immune to both motes), ride L2 on echo 2's loop to E,
 *   climb F and G, fire level from G into ring R3: the arrow comes out of
 *   R4 in the sealed glass case and latches bullseye TB, raising GX. Jump
 *   to H, walk into ring R1, out of R2 on the top gallery still walking
 *   left, through GX to the exit.
 * - Secret: at the top of L2's stroke, jump straight up through the slot's
 *   one-way ledge for the gold.
 *
 * Changes from the doc:
 * - D ends at x 720 (doc 800) and C is x 760–840 (doc 840–935). In the doc
 *   L2's deck, parked at home beside D, sits right over C: every climb from
 *   C to D bonked its underside while L2 was down, and it is down when
 *   echo 2 climbs (L2 has no engine yet). Now C → D is a plain jump through
 *   the gap; from D you hop the gap onto L2's deck.
 * - A small grey field at L1's foot (x 760–840, y 1400–1500, node shielded).
 *   The cellar slab can't cover L1's own column, and an echo parked on L1's
 *   deck at home was a vault mount that put you on A: echo 1's loop was
 *   optional. A mount in live static gives no vault; echo 2 rides through
 *   it in ~15 ticks (it fractures after 60).
 * - M2 drifts at x 330 (doc 340), 2 ticks into its path, so its low pass
 *   meets echo 2's first left-step in K2 (it touches an echo at the pit's
 *   west wall, never one pressed on the pan).
 * - Echo 2's rhythm is ~1.2 s on, ~0.8 s off (doc 1.4/0.6): L2 needs 0.65 s
 *   to come down, so the doc's rhythm left no rest at the bottom to board.
 * - You ride L2 after echo 2's recording ends (on its loop). Hopping onto
 *   L2's deck at home before echo 2 first presses PK2 also works: a single
 *   timed press, no loop. Echo 1 has no such out (its pit is in a field).
 * - Spawn centre at x 160 (440 px from K1's lip, as the doc's table says).
 * - Left out: the stepping-silhouette grilles and ink-well dressing.
 */
export const STAGE_077: LevelDef = {
  id: 'ink-and-static',
  dayLabel: 'Lv 77 • Archives',
  title: 'Ink and Static',
  subtitle: 'Lifts with no engines. Teach an echo the rhythm.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 960,
  height: 1620,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 24000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  teaches: [],
  quiver: { stun: 3, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(146, 1500),
  platforms: [
    rect('is-wall-l', 0, 0, 25, 1620),
    rect('is-wall-r', 935, 0, 25, 1620),
    // Tier 1: the ink cellar.
    rect('is-f0a', 25, 1500, 575, 120),
    rect('is-f0b', 720, 1500, 215, 120),
    rect('is-k1-floor', 600, 1610, 120, 10),
    rect('is-cellar-ceiling', 25, 1300, 735, 20),
    rect('is-a', 840, 1320, 95, 20),
    rect('is-b', 680, 1240, 120, 20),
    rect('is-c', 760, 1160, 80, 20),
    // Tier 2: the copyists' landing.
    rect('is-d', 420, 1080, 300, 20),
    rect('is-k2-floor', 300, 1190, 120, 10),
    rect('is-k2-wall-l', 280, 1080, 20, 110),
    rect('is-k2-wall-r', 420, 1100, 20, 90),
    rect('is-e', 640, 800, 160, 20),
    rect('is-slot-l', 780, 640, 20, 80),
    rect('is-slot-r', 880, 640, 20, 80),
    { id: 'is-slot', x: 800, y: 720, width: 80, height: 12, style: 'ledge' },
    rect('is-f', 420, 740, 160, 20),
    rect('is-g', 200, 660, 160, 20),
    rect('is-h', 25, 580, 135, 20),
    // Tier 3: the scriptorium.
    ...glassCase('is-case', 660, 180, 340, 260),
    rect('is-tg', 500, 180, 435, 20),
    {
      id: 'gate-x',
      x: 700,
      y: 60,
      width: 40,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'tb',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  movers: [
    {
      id: 'l1',
      width: 80,
      height: 20,
      mode: 'onSwitch',
      switchId: 'pk1',
      path: [
        { x: 800, y: 1490 },
        { x: 800, y: 1330 },
      ],
      speed: 320,
    },
    {
      id: 'l2',
      width: 80,
      height: 20,
      mode: 'onSwitch',
      switchId: 'pk2',
      path: [
        { x: 840, y: 1070 },
        { x: 840, y: 810 },
      ],
      speed: 400,
    },
  ],
  switches: [
    {
      id: 'pk1',
      x: 660,
      y: 1610,
      width: 60,
      color: 'amber',
      label: 'PK1',
      wirePoints: [
        { x: 690, y: 1610 },
        { x: 690, y: 1616 },
        { x: 728, y: 1616 },
        { x: 728, y: 1510 },
        { x: 800, y: 1510 },
      ],
    },
    {
      id: 'pk2',
      x: 360,
      y: 1190,
      width: 60,
      color: 'amber',
      label: 'PK2',
      wirePoints: [
        { x: 390, y: 1190 },
        { x: 390, y: 1196 },
        { x: 430, y: 1196 },
        { x: 430, y: 1100 },
        { x: 840, y: 1100 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fk1',
      rect: { x: 600, y: 1510, w: 120, h: 100 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 600, y: 1560 },
      nodeCoverable: false,
    },
    {
      id: 'fl1',
      rect: { x: 760, y: 1400, w: 80, h: 100 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 800, y: 1500 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  motes: [
    {
      id: 'm1',
      strain: 'stall',
      path: [
        { x: 600, y: 1210 },
        { x: 935, y: 1210 },
      ],
      mode: 'pingpong',
      speed: 60,
    },
    {
      id: 'm2',
      strain: 'loop',
      path: [
        { x: 330, y: 960 },
        { x: 330, y: 1170 },
      ],
      mode: 'pingpong',
      speed: 60,
      offsetTicks: 2,
    },
  ],
  portals: [
    { id: 'r34', a: { x: 500, y: 641 }, b: { x: 700, y: 300 } },
    { id: 'r12', a: { x: 100, y: 550 }, b: { x: 900, y: 150 } },
  ],
  targets: [{ id: 'tb', x: 800, y: 300, ticks: 240, latch: true }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 840, y: 696 },
  exit: {
    x: 560,
    y: 180,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A pan lift rises while someone stands on it. Teach an echo to stand there most of the time.',
    'An amber mote loops an echo on its last two seconds, whatever they were.',
    'At the top, fire level into the ring: the arrow comes out inside the glass case and lights the bullseye.',
  ],
};

const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/** From spawn over pit K1, onto lift L1 near the bottom, up to ledge A. */
const UP_L1: WaypointAction[] = [
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 742 },
  { kind: 'waitForMover', moverId: 'l1', at: 'start', within: 12 },
  { kind: 'jumpTo', x: 800 },
  { kind: 'waitForMover', moverId: 'l1', at: 'end', within: 2 },
  { kind: 'runTo', x: 880 },
];

/** You board L2 after this (on echo 2's loop). */
const T_RIDE = 625;

/** B → C → D, up through the gap beside L2's column. */
const UP_C_D: WaypointAction[] = [
  { kind: 'runTo', x: 700 },
  { kind: 'jumpTo', x: 800 },
  { kind: 'jumpTo', x: 690 },
];

export const STAGE_077_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Loops on and off pan PK1: L1’s engine',
      actions: [hold(1, 143), hold(-1, 24), { kind: 'wait', ticks: 21 }],
    },
    {
      roleLabel: 'Shoots the grey mote, works pan PK2 until the amber mote',
      actions: [
        ...UP_L1,
        { kind: 'waitUntil', tick: 280 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...UP_C_D,
        hold(-1, 120),
        hold(1, 64),
        hold(-1, 24),
        { kind: 'waitForClone', clone: 1, strain: 'loop', maxTicks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 130 },
    ...UP_L1,
    { kind: 'wait', ticks: 60 },
    { kind: 'jumpTo', x: 760 },
    ...UP_C_D,
    { kind: 'runTo', x: 726 },
    // Ride L2 on echo 2's loop (its recording ends at the amber mote).
    { kind: 'waitUntil', tick: T_RIDE },
    { kind: 'waitForMover', moverId: 'l2', at: 'start', within: 120 },
    { kind: 'jumpTo', x: 830, holdJumpTicks: 6 },
    { kind: 'waitForMover', moverId: 'l2', at: 'end', within: 2 },
    { kind: 'runTo', x: 656 },
    { kind: 'jumpTo', x: 520 },
    { kind: 'runTo', x: 436 },
    { kind: 'jumpTo', x: 300 },
    { kind: 'runTo', x: 340 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 216 },
    { kind: 'jumpTo', x: 120 },
    { kind: 'walk', dir: -1, ticks: 20 },
    { kind: 'runTo', x: 560, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
