import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { sweepLamp } from '../corruption';
import { ledge, spawnOn } from './build';

/** The world: three screens wide, two tall. */
const WIDTH = 2880;
const HEIGHT = 1080;
/** The Crown row's floor (top of the slab between the rows). */
const CROWN = 480;
/** The slab's underside: the Undercroft's ceiling. */
const SLAB = 600;
/** The Undercroft's floor. */
const UF = 880;

// Screen 4, the Cistern.
const SUMP_X = 560;
const SUMP_W = 240;
const SUMP_FLOOR = 920;

// Screen 5, the Crane: the well and its counterweight.
const WELL_X = 1190;
const WELL_W = 105;
const WELL_FLOOR = 1070;
/** W2's track (centre x), its rest and its drawn-down centre. */
const W2_X = 1265;
const W2_REST = 990;
const W2_DOWN = WELL_FLOOR - 20;
/** Crusher K2's column. */
const K2_X = 1640;

// Screen 6, the Reliquary.
const LEDGE_X = 2024;
/** Where the step echo stands, just west of the gallery. */
const STEP_X = 1995;
const LEDGE_Y = 760;
const MIRROR_X = 2200;
const PANE_X = 2360;
const BEACON_X = 2560;

// The shaft and the Crown.
const SHAFT_X = 2600;
const SHAFT_E = 2840;
const PIT_X = 1500;
const PIT_E = 1820;
const GATE_X = 1200;
/** The rift node, between the pit and the Gate (doc: by the shaft). */
const NODE_X = 1380;

/** Iron: Anchor Arrows snap on it, so nobody anchors a way up or out. */
const iron = (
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
  material: 'metal',
});

/**
 * Daily 90 · The Rift Crown (plans/daily/challenges/daily_090.md), Week 13
 * day 6, the capstone of the cycle. Six screens (3 × 2), one beacon. Five
 * brass crown lamps (`LevelDef.crownPoints`, `crownPoints.ts`) flicker
 * amber when a point is only **held** (an echo's body, a timer, a chain in
 * a hand) and burn white when it is **kept** (the world alone holds it).
 * B1 lights only on three white lamps, and the Crown Gate opens while all
 * five are lit.
 *
 * - The Undercroft (1066 ticks): echo 1 wades the sump, hooks the iron
 *   crate from the reel mark (212) and lets go as it tips over the lip; it
 *   sinks onto P-T: Tide kept (264). It then jumps the well, passes K2 in
 *   its gap and stands under the gallery's west end. Echo 2 drops into the
 *   well, hooks W2 at 45° from the braced mark, reels it onto P-I and ties
 *   it to R2: Iron kept (422). It stays down there. You follow, hop echo
 *   1's head, jump up through the one-way gallery and fire a Heavy Arrow
 *   through the two-mirror fold (the pane breaks at 831), then a Stun: L-G
 *   latched behind it, Glass kept (871). B1 at 1066.
 * - The Crown (1172 ticks): the draft now blows up the shaft. Echo A rides
 *   it between the Feral motes at 80, walks west, crosses on the bloom's
 *   second opening and stalls on the node past the pit: Static (651). The
 *   lamp erases the Stall at 733; it stalls again at 792. Echo B rides to
 *   the perch at 200 and fires at 722: Hours rings 791–1030. You ride up,
 *   cross on the third opening, jump echo A's Stall and walk through the
 *   Gate (≈ 905), then run the Hall without stopping: KH1 and KH2 are up
 *   as you pass. Exit at 1172; 2238 ticks in all (37.3 s).
 *
 * Changes from the doc:
 * - Beacon carry-over is static, as for gate seals: B1's `requires.kept`
 *   names the three points, and the Crown segment starts with them kept
 *   (the engine replays each segment from its spawn, so the crate, the tie
 *   and the latch aren't there in the Crown; they needn't be, B1 can't
 *   light without them). Kept is judged per circuit (`crownPoints.ts`):
 *   crates on a plate, a counterweight on a plate held by a world-owned
 *   tie or bind, a latched bullseye. The doc's crusher-severed post T2 is
 *   left out: the well layout makes any tie that holds W2 down end at R2.
 * - Iron is a plate (P-I) under W2's track at the bottom of a well 190 px
 *   deep (doc: W2 drawn ≥ 120 px, no well). Whoever ties W2 is stuck down
 *   there, so one echo can't tie it and then be the gallery's step, and
 *   you can't tie it and go on to B1: the tie and the step take two
 *   echoes (a tie anyone could walk away from would leave one echo doing
 *   Iron and the step, you Tide and Glass). Standing on the
 *   tied-down W2 your jump stops 47 px under the rim (with an echo on it
 *   as a step, 10 px); Quick-Release lets you climb W2 out, but Iron goes
 *   dark (tested). The hook mark is braced, so reeling on never hauls you
 *   out of R2's tie reach. A tie at R2, not the doc's Bind: in the build's
 *   first layout (R2 61 px off) the Bind formed a few px over-long, since
 *   the reel had drawn W2 to the end of its track, and snapped after the
 *   Tempered 2 s. A Bind is still kept wherever it holds W2 down.
 * - Glass: you fire from a one-way gallery 120 px up (doc: from an echo's
 *   head), reached only off an echo's head (your floor jump tops out
 *   17.6 px short). M-a's face spans y 708–748, so a shot from the gallery
 *   (centre 741) turns and one from a floor jump (centre ≥ 758.6) passes
 *   under it at every tick (tested). Every Undercroft surface is iron:
 *   Anchor Arrows snap on it (tested), so nobody anchors up to the gallery.
 * - The node sits between the pit and the Gate (doc: by the shaft, a short
 *   walk from the perch). With the doc's node one echo lit Hours from the
 *   perch, walked on and stalled while it still rang, and you escaped with
 *   that one echo (975 ticks, tested). Past the pit a lone echo waits for
 *   a bloom, and Hours (the doc's 240) is out at least 49 ticks before it
 *   stalls (tested). The Gate is at x 1200, the Hall's crushers at 900 and
 *   500 (doc 1400, 1000, 560). Bloom 1 is ruled out because echo A itself
 *   needs bloom 2 (doc: the lamp's blackout).
 * - Spawn x 200 and the wooden decoy against the west wall (doc 80 and
 *   x 300, in the walk); the iron crate is jumped. The sump's water is
 *   36 px over its floor 40 px down; the decoy floats 16 px proud of the
 *   bank and a hook from the bank flies over it, so it never leaves.
 * - The rift under the bloom is time-sand (kills you, shatters echoes: no
 *   statue to step on), in the slab.
 * - Left out: the Frost Arrow reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`, `capstone`, `cycleFinale`: no
 *   engine fields), the Crown of Echoes grant, the beacon's dotted gnomon
 *   lines, gold wires from the points to the lamps, the Crown Hall mural,
 *   and a per-row backdrop (the Undercroft segment uses the vault backdrop,
 *   the Crown the throne).
 */
export const DAILY_090: LevelDef = {
  id: 'daily-090-the-rift-crown',
  dayLabel: 'Daily 88 • The Rift Crown',
  title: 'The Rift Crown',
  subtitle: 'Everything they do must outlast them.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: WIDTH,
  height: HEIGHT,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 41000,
  parMoves: 90,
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
  spawn: spawnOn(186, UF),
  segments: [
    {
      id: 'undercroft',
      title: 'The Undercroft',
      spawn: spawnOn(186, UF),
      maxClones: 2,
      backdrop: {
        key: 'bg-shattered-hourglass-vault',
        url: 'assets/backgrounds/shattered-hourglass-vault.jpg',
      },
      beacon: { x: BEACON_X, y: UF },
      requires: { kept: ['cp-tide', 'cp-iron', 'cp-glass'] },
    },
    {
      id: 'crown',
      title: 'The Crown',
      spawn: spawnOn(BEACON_X - 14, UF),
      maxClones: 2,
    },
  ],
  platforms: [
    iron('rc-wall-w', 0, 0, 20, HEIGHT),
    iron('rc-wall-e', SHAFT_E, 0, WIDTH - SHAFT_E, HEIGHT),
    // The Crown row: the Hall, the Gate, the pit and the node floor (the
    // slab between the rows), the perch over the shaft's west lip.
    iron('rc-crown-w', 20, CROWN, PIT_X - 20, SLAB - CROWN),
    iron('rc-pit', PIT_X, 560, PIT_E - PIT_X, SLAB - 560),
    iron('rc-crown-e', PIT_E, CROWN, SHAFT_X - PIT_E, SLAB - CROWN),
    iron('rc-perch', 2540, 300, SHAFT_X - 2540, 20),
    {
      id: 'cg',
      x: GATE_X,
      y: 0,
      width: 40,
      height: CROWN,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'cp-tide',
      controlledBySwitchIds: [
        'cp-tide',
        'cp-iron',
        'cp-glass',
        'cp-static',
        'cp-hours',
      ],
      behavior: 'retract',
    },
    // The Undercroft: the Cistern and its sump, the Crane and its well,
    // the Reliquary's gallery, mirrors and sealed alcove.
    iron('rc-u-w', 20, UF, SUMP_X - 20, HEIGHT - UF),
    iron('rc-sump', SUMP_X, SUMP_FLOOR, SUMP_W, HEIGHT - SUMP_FLOOR),
    iron('rc-u-m', SUMP_X + SUMP_W, UF, WELL_X - SUMP_X - SUMP_W, HEIGHT - UF),
    iron('rc-well', WELL_X, WELL_FLOOR, WELL_W, HEIGHT - WELL_FLOOR),
    iron('rc-u-e', WELL_X + WELL_W, UF, SHAFT_E - WELL_X - WELL_W, HEIGHT - UF),
    // The gallery: a one-way iron ledge you jump up through.
    {
      ...ledge('rc-gallery', LEDGE_X, LEDGE_Y, MIRROR_X - LEDGE_X),
      material: 'metal',
    },
    iron('rc-pane-lintel', PANE_X, SLAB, 20, 20),
    iron('rc-alcove-sill', PANE_X, 660, 140, 40),
    iron('rc-alcove-e', PANE_X + 120, SLAB, 20, 60),
    {
      id: 'pane',
      x: PANE_X,
      y: 620,
      width: 20,
      height: 40,
      style: 'glass',
    },
  ],
  mirrors: [
    { id: 'ma', x: MIRROR_X, y: 708, angle: 45 },
    { id: 'mb', x: MIRROR_X, y: 620, angle: 45 },
  ],
  water: [
    { id: 'sump', x: SUMP_X, y: 884, width: SUMP_W, height: SUMP_FLOOR - 884 },
    // The rift under the bloom: sand that kills you and shatters echoes.
    {
      id: 'rift',
      x: PIT_X,
      y: 520,
      width: PIT_E - PIT_X,
      height: 40,
      lethal: 'timesand',
    },
  ],
  switches: [
    {
      id: 'p-tide',
      x: SUMP_X,
      y: SUMP_FLOOR,
      width: 80,
      color: 'cyan',
      label: 'Tide',
      wirePoints: [],
    },
    {
      id: 'p-iron',
      x: W2_X - 26,
      y: WELL_FLOOR,
      width: 52,
      color: 'amber',
      label: 'Iron',
      wirePoints: [],
    },
  ],
  crates: [
    { id: 'wc', x: 100, y: UF - 40, size: 40 },
    { id: 'ic1', x: 480, y: UF - 40, size: 40, material: 'iron' },
  ],
  counterweights: [
    {
      id: 'w2',
      x: W2_X,
      top: W2_REST,
      bottom: W2_DOWN,
      rest: W2_REST,
      pulleys: [{ x: W2_X, y: SLAB + 20 }],
    },
  ],
  rings: [{ id: 'r2', x: WELL_X + 4, y: WELL_FLOOR - 19, mount: 'wall' }],
  // The hook mark: braced, so reeling on never hauls you off the ring.
  braces: [{ id: 'br2', x: WELL_X, y: WELL_FLOOR, width: 30 }],
  crushers: [
    {
      id: 'k2',
      x: K2_X,
      topY: SLAB + 40,
      bottomY: UF,
      periodTicks: 150,
      firstSlamTick: 110,
      slamTicks: 40,
      telegraphTicks: 30,
    },
    {
      id: 'kh1',
      x: 900,
      topY: 200,
      bottomY: CROWN,
      periodTicks: 150,
      firstSlamTick: 110,
      slamTicks: 40,
      telegraphTicks: 30,
    },
    {
      id: 'kh2',
      x: 500,
      topY: 200,
      bottomY: CROWN,
      periodTicks: 150,
      firstSlamTick: 80,
      slamTicks: 40,
      telegraphTicks: 30,
    },
  ],
  targets: [
    { id: 'l-g', x: 2440, y: 640, ticks: 240, latch: true, facing: 'left' },
    { id: 't-g', x: 2500, y: UF - 19, ticks: 240, facing: 'left' },
    { id: 'th', x: 1860, y: 278, ticks: 240, facing: 'right' },
  ],
  vents: [
    {
      id: 'v',
      rect: { x: 2640, y: 280, w: 160, h: UF - 280 },
      force: 220,
      activeInSegments: [1],
    },
  ],
  motes: [
    {
      id: 'm1',
      strain: 'feral',
      path: [
        { x: 2620, y: 780 },
        { x: 2820, y: 780 },
      ],
      speed: 60,
    },
    {
      id: 'm2',
      strain: 'feral',
      path: [
        { x: 2820, y: 560 },
        { x: 2620, y: 560 },
      ],
      speed: 60,
    },
  ],
  riftFields: [
    {
      id: 'f-s',
      rect: { x: NODE_X - 80, y: CROWN - 120, w: 160, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: NODE_X, y: CROWN },
    },
  ],
  lamps: [
    sweepLamp({
      id: 'ls',
      x: NODE_X,
      y: 120,
      cone: { lengthPx: 380, halfAngleDeg: 6 },
      sweep: { fromDeg: 90, toDeg: 150, periodTicks: 360 },
    }),
  ],
  blooms: [
    { id: 'bl', x: 1660, y: CROWN, cycle: 240, openTicks: 60, width: 80 },
  ],
  crownPoints: [
    {
      id: 'cp-tide',
      label: 'Tide',
      switchIds: ['p-tide'],
      lamp: { x: 1100, y: 250 },
    },
    {
      id: 'cp-iron',
      label: 'Iron',
      switchIds: ['p-iron'],
      lamp: { x: 1160, y: 230 },
    },
    {
      id: 'cp-glass',
      label: 'Glass',
      switchIds: ['l-g', 't-g'],
      lamp: { x: 1220, y: 220 },
    },
    {
      id: 'cp-static',
      label: 'Static',
      smotheredIds: ['f-s'],
      lamp: { x: 1280, y: 230 },
    },
    {
      id: 'cp-hours',
      label: 'Hours',
      switchIds: ['th'],
      lamp: { x: 1340, y: 250 },
    },
  ],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  exit: {
    x: 160,
    y: CROWN,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The beacon keeps the world, not your echoes: a lamp that flickers amber is only held. It wants three white lamps.',
    'Iron sinks, wood floats: let the iron crate go as it tips over the lip.',
    'Whoever ties the counterweight in the well stays in the well.',
    'The gallery is a jump off an echo’s head: Heavy through the fold, then Stun before the pane grows back.',
    'At the Crown, an echo has to cross the bloom to reach the node. Light Hours for the moment you walk through the Gate.',
  ],
};

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

/** Over the iron crate (or onto it, sunk), through the sump, out east. */
const overSump: WaypointAction[] = [
  { kind: 'runTo', x: 440 },
  { kind: 'jumpTo', x: 640 },
  { kind: 'runTo', x: 760 },
  { kind: 'jumpTo', x: 840 },
];
/** A running jump over the well. */
const overWell: WaypointAction[] = [
  { kind: 'runTo', x: WELL_X - 20, maxTicks: 400 },
  { kind: 'jumpTo', x: WELL_X + WELL_W + 25 },
];
/** Under K2 the moment its hammer lifts. */
const pastK2: WaypointAction[] = [
  { kind: 'runTo', x: K2_X - 30, maxTicks: 400 },
  { kind: 'waitForCrusher', id: 'k2', phase: 'slam' },
  { kind: 'waitForCrusher', id: 'k2', phase: 'up' },
  { kind: 'runTo', x: K2_X + 80, maxTicks: 60 },
];
/** Up the shaft's draft and off it west onto the Crown floor. */
const toCrown: WaypointAction[] = [
  { kind: 'rideVent', x: 2660, feetY: 440, maxTicks: 400 },
  { kind: 'runTo', x: 2560, maxTicks: 100 },
];
/** Lip, bloom, west lip: one opening. */
const bloomHop: WaypointAction[] = [
  { kind: 'jumpTo', x: 1690 },
  { kind: 'jumpTo', x: 1480 },
];

export const DAILY_090_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Tide: sinks the iron crate on the plate, then the step',
          actions: [
            ...overSump,
            { kind: 'runTo', x: 840 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 22 },
            { kind: 'chain', action: 'release' },
            wait(20),
            ...overWell,
            ...pastK2,
            { kind: 'runTo', x: STEP_X, maxTicks: 400 },
          ],
        },
        {
          roleLabel: 'Iron: draws W2 down in the well and ties it to R2',
          actions: [
            { kind: 'waitUntil', tick: 40 },
            ...overSump,
            { kind: 'runTo', x: WELL_X - 40, maxTicks: 400 },
            { kind: 'runTo', x: WELL_X + 24, maxTicks: 60 },
            wait(30),
            { kind: 'runTo', x: WELL_X + 14, maxTicks: 60 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 16 },
            { kind: 'chain', action: 'tie' },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 80 },
        ...overSump,
        ...overWell,
        ...pastK2,
        { kind: 'runTo', x: STEP_X - 45, maxTicks: 400 },
        { kind: 'jumpTo', x: STEP_X },
        { kind: 'jumpTo', x: 2060 },
        { kind: 'runTo', x: 2150 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy' },
        wait(30),
        { kind: 'fire' },
        { kind: 'waitForSwitch', switchId: 'l-g', maxTicks: 120 },
        { kind: 'runTo', x: 2000, maxTicks: 100 },
        { kind: 'runTo', x: 2100, maxTicks: 100 },
        { kind: 'runTo', x: BEACON_X, maxTicks: 400 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Static: crosses on the second bloom, stalls on the node',
          actions: [
            { kind: 'waitUntil', tick: 80 },
            ...toCrown,
            { kind: 'runTo', x: PIT_E + 16, maxTicks: 400 },
            { kind: 'waitForBloom', id: 'bl', until: 'opens', maxTicks: 600 },
            ...bloomHop,
            { kind: 'runTo', x: NODE_X, maxTicks: 100 },
            wait(10),
          ],
        },
        {
          roleLabel: 'Hours: rides to the perch and lights the timer late',
          actions: [
            { kind: 'waitUntil', tick: 200 },
            { kind: 'rideVent', x: 2660, maxTicks: 400 },
            { kind: 'runTo', x: 2575, maxTicks: 100 },
            { kind: 'face', dir: -1 },
            { kind: 'waitUntil', tick: 720 },
            { kind: 'fire' },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        ...toCrown,
        { kind: 'runTo', x: PIT_E + 16, maxTicks: 400 },
        { kind: 'waitUntil', tick: 720 },
        ...bloomHop,
        { kind: 'runTo', x: 1440, maxTicks: 100 },
        { kind: 'jumpTo', x: 1310 },
        { kind: 'runTo', x: 160, maxTicks: 900 },
      ],
    },
  ],
};
