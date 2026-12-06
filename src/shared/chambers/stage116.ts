import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { spawnOn } from './build';

/**
 * Stage 116 · The Spire Stair (plans/campaign/stages/stage_116.md). A
 * four-screen climb (960 × 2160) up the Frozen Spire's crystal core, one
 * beacon. Ice (`ice.ts`), binds (`bind.ts`), two counterweight lifts
 * (`lifts.ts`: pull the weight down and its platform goes up, 1:1) and
 * Anchor Arrow swings. Everything is crystal (no hook, no anchor) except
 * the two stone lintels SL-A and SL-C.
 *
 * Segment A, the Cistern (y 2160–1540):
 * - Echo 1, the stepmaker: run the ice, jump the pit, anchor SL-A from the
 *   far side and swing back onto L2. From the chalk mark it hooks IB-A and
 *   binds it to R-A3 (309 px), hops over IB-A with echo 2 riding its head,
 *   and pushes it east, under the icefall to the lip, where the link stops
 *   it dead half over the drop. Echo 1 is left behind the block with its
 *   chain spent.
 * - Echo 2, the counterweight: the same swing, onto echo 1's head; it
 *   vaults off echo 1's hop over the icefall onto L3, hooks CW1 45° from
 *   the reel sill, and once you stand on P1 reels it down (P1 rises 251 px
 *   to L4) and binds it to FR1.
 * - You: a three-pump swing from your own ring lands on the bound block;
 *   up through L3, onto the sill and P1, ride it to L4 and the beacon.
 *
 * Segment B, the Core and the Crown (y 1540–0):
 * - All three ride lift M-B to L5. Echo 1, the coupler, crosses P2 to W5,
 *   hooks CW2 45° and reels it down (P2 rises 280 px with you and echo 2
 *   aboard), then binds it to FR2.
 * - Echo 2, the springboard: waits on P2 while you climb onto its head,
 *   sprints west over the L6 ice and jumps at the lip; you vault off it at
 *   its apex onto L7 (230 px up).
 * - You: anchor SL-C 45° from L7's east end, reel, pump three times and let
 *   go on the east rise onto L8; walk to the choir door.
 * - Gold, over P2: echo 2 jumps once on P2 and you vault straight up off
 *   it (`STAGE_116_SECRET_ROUTES`, `chamberSecrets116.test.ts`).
 *
 * Changes from the doc (its layout could not be swung, and had open routes):
 * - **Swing heights.** A swing tops out at about ring + L/2, so the doc's
 *   L2 (20 px under SL-A's ring) and L8 (40 px under SL-C's) were out of
 *   reach. The far side is raised to 2080 (doc 2120), SL-A is x 510–570
 *   with its underside at 1811 (doc 520–600 at 1880), L2 is at 2000 (doc
 *   1900) and ends at x 330, L3 at 1860 (doc 1760; x 380–520, one-way so
 *   you jump up through it from the block), and L8 is x 640–935 at 500
 *   (doc 560–935 at 380), 90 px above L7 and 400 px across.
 * - **No self-lift.** A runner standing on a lift's platform can reel its
 *   counterweight down and ride up alone, so each counterweight hangs more
 *   than a chain's length (360 px) from its platform: CW1 over L2's west
 *   end (x 144–184; P1 x 640–760), CW2 by the west wall (x 62–102; P2 x
 *   500–620). Their rings hang 10 px under the weights (a hook clanks on a
 *   weight's own body), and P1 rests at the sill's height (1791).
 * - **One echo can't make the step and still reel CW1.** A crystal icefall
 *   (x 311–327, y 1840–1934) hangs 66 px over L2 near its lip, so a body
 *   riding the unbound block is scraped off, and L2 ends 3 px past it:
 *   whoever pushed the block can't clear the icefall before it falls, and
 *   a block tugged into a body at the lip stops under the icefall. The
 *   binder ends up behind the block; R-A3 is 170 px up, out of every hand's
 *   untie reach. IB-A starts at x 140 (doc 60), R-A3 is at (90, 1811), the
 *   chalk mark is x 260.
 * - **The L2→L3 vault is echo 2's route** (the doc accepts it). You and
 *   echo 2 can't both swing in on the block: a ring lives 6 s and two
 *   swings on one arc collide. Echo 2 rides echo 1's head instead.
 * - **The lift coupling is not built.** Movers carry no ring, and a bind
 *   can't drag a counterweight lift (its ring is Fixed to the link). Echo 1
 *   reels CW2 by hand and binds it, as echo 2 does CW1; P2 no longer rises
 *   on M-B's rhythm. M-B runs 240 px/s (doc 60) with an equal 0.75 s pause
 *   at both ends (per-end pauses aren't built): the ride is under 3 s.
 * - **The R-S ring is left out**: the doc's swing from it reaches L7 with
 *   no echo 2, so segment B would need one echo.
 * - L4 is x 760–840 with the beacon at (800, 1540) and M-B x 840–935 (the
 *   doc's beacon sat on the lift's path); segment B spawns by the beacon.
 * - Measured 28.1 s (par 44 s kept). No actor stands still over 2.8 s.
 * - Left out: hymn-glyph decals, wooden pulley platforms with bridles (the
 *   lifts draw as a cage and a bell), counterweight stops, the brass flash.
 */

/** Smooth crystal: hooks skid off it and Anchor Arrows snap. */
const crystal = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 20
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'crystal',
});

/** A crystal ice floor (`ice.ts`). */
const ice = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 20
): PlatformDef => ({ ...crystal(id, x, y, width, height), surface: 'ice' });

/** A stone lintel: Anchor Arrows embed in its underside. */
const stone = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 20
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/** A one-way crystal shelf: you jump up through it. */
const shelf = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({ ...crystal(id, x, y, width), style: 'ledge' });

export const STAGE_116: LevelDef = {
  id: 'spire-stair',
  dayLabel: 'Lv 116 • Frozen Spire',
  title: 'The Spire Stair',
  subtitle: 'Leave your chain where it does the climbing.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 960,
  height: 2160,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 44000,
  parMoves: 46,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 2120),
  segments: [
    {
      id: 'cistern',
      title: 'The Cistern',
      spawn: spawnOn(60, 2120),
      maxClones: 2,
      beacon: { x: 800, y: 1540 },
    },
    {
      id: 'core',
      title: 'The Core',
      spawn: spawnOn(786, 1540),
      maxClones: 2,
    },
  ],
  platforms: [
    crystal('ss-wl', 0, 0, 25, 2160),
    crystal('ss-wr', 935, 0, 25, 2160),
    // Segment A: the Cistern.
    crystal('ss-b0', 25, 2120, 175, 40),
    ice('ss-run', 200, 2120, 400, 40),
    crystal('ss-far', 780, 2080, 155, 80),
    ice('ss-l2', 25, 2000, 305),
    crystal('ss-fall', 311, 1840, 16, 94),
    shelf('ss-l3', 380, 1860, 140),
    stone('ss-sla', 510, 1791, 60),
    crystal('ss-sill', 570, 1791, 70),
    crystal('ss-l4', 760, 1540, 80),
    // Segment B: the Core and the Crown.
    crystal('ss-w5', 140, 1100, 360),
    ice('ss-l5', 620, 1100, 220),
    ice('ss-l6', 300, 820, 180),
    shelf('ss-l7', 25, 590, 215),
    stone('ss-slc', 440, 320, 80),
    crystal('ss-l8', 640, 500, 295),
  ],
  iceBlocks: [{ id: 'ib-a', x: 140, y: 1960 }],
  rings: [
    { id: 'r-a3', x: 90, y: 1811 },
    { id: 'fr1', x: 432, y: 1841 },
    { id: 'fr2', x: 378, y: 1081 },
  ],
  bindMarks: [{ x: 260, y: 2000, label: '309' }],
  cageLifts: [
    {
      id: 'pu1',
      cage: {
        x: 144,
        w: 40,
        h: 40,
        topY: 1563,
        bottomY: 1814,
        ring: { dx: 20, dy: 10 },
      },
      bell: { x: 640, w: 120, h: 20, restY: 1791, weight: 2 },
      pulleys: [
        { x: 164, y: 1480 },
        { x: 700, y: 1480 },
      ],
    },
    {
      id: 'pu2',
      cage: {
        x: 62,
        w: 40,
        h: 40,
        topY: 777,
        bottomY: 1057,
        ring: { dx: 20, dy: 10 },
      },
      bell: { x: 500, w: 120, h: 20, restY: 1100, weight: 2 },
      pulleys: [
        { x: 82, y: 700 },
        { x: 560, y: 700 },
      ],
    },
  ],
  movers: [
    {
      id: 'ss-mb',
      width: 95,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 887.5, y: 1550 },
        { x: 887.5, y: 1110 },
      ],
      speed: 240,
      pauseTicks: 45,
    },
  ],
  goldFragment: { x: 514, y: 600 },
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 860,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Bind the ice block from the chalk mark and push it: the link stops it at the lip. A jumping echo vaults you over the icefall.',
    'Board the platform, then let an echo haul its weight down. Ride an echo’s jump off the ice to the summit.',
    'The crown’s only stone is its lintel: anchor it from the summit’s edge and swing east.',
  ],
};

type Segment = NonNullable<LevelSolutionScript['segments']>[number];
type Actions = WaypointAction[];

/** Run the ice, jump the pit, walk to a mark on the far side. */
const gap = (mark: number): Actions => [
  { kind: 'walk', dir: 1, ticks: 132 },
  { kind: 'jumpTo', x: 800 },
  { kind: 'runTo', x: mark },
];

/** Anchor 45° into SL-A, hook it, reel, pump and let go westward. */
const swing = (reel: number, pumps: number, angle: number): Actions => [
  { kind: 'face', dir: -1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 20 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: pumps, dir: -1 },
  { kind: 'waitForSwing', dir: -1, angleDeg: angle },
  { kind: 'chain', action: 'release' },
];

const SEG_A: Segment = {
  clones: [
    {
      roleLabel: 'Stepmaker: binds IB-A, springs echo 2 off its hop, pushes',
      actions: [
        ...gap(782),
        ...swing(17, 1, 45),
        { kind: 'slideTo', x: 260 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'bind', up: true },
        // Echo 2 is on your head: it vaults off your hop over IB-A.
        { kind: 'waitUntil', tick: 458 },
        { kind: 'walk', dir: -1, ticks: 10 },
        { kind: 'jumpTo', x: 110 },
        { kind: 'walk', dir: 1, ticks: 90 },
      ],
    },
    {
      roleLabel: 'Counterweight: vaults off echo 1, reels CW1 down, binds it',
      actions: [
        { kind: 'wait', ticks: 27 },
        ...gap(782),
        ...swing(17, 1, 45),
        { kind: 'wait', ticks: 30 },
        { kind: 'jumpTo', x: 260 },
        { kind: 'waitUntil', tick: 488 },
        { kind: 'jumpTo', x: 470 },
        { kind: 'runTo', x: 392 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        // You are on P1 now.
        { kind: 'waitUntil', tick: 734 },
        { kind: 'chain', action: 'reel', ticks: 42 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 97 },
    ...gap(810),
    ...swing(23, 3, 50),
    { kind: 'jumpTo', x: 440 },
    { kind: 'runTo', x: 492 },
    { kind: 'jumpTo', x: 560 },
    { kind: 'runTo', x: 660 },
    { kind: 'waitForLift', id: 'pu1', min: 251 },
    { kind: 'runTo', x: 800 },
  ],
};

/** Board M-B at the bottom and ride it up to L5. */
const ride = (x: number): Actions => [
  { kind: 'runTo', x },
  { kind: 'waitForMover', moverId: 'ss-mb', at: 'end', maxTicks: 600 },
];

/** Echo 1: cross P2 to W5, reel CW2 down under its riders, bind it. */
const COUPLER: Segment['clones'][number] = {
  roleLabel: 'Coupler: reels CW2 down from W5 (P2 rises), binds it',
  actions: [
    ...ride(854),
    { kind: 'runTo', x: 338 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 47 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'bind' },
  ],
};

/** Echo 2 rides P2 up and waits on its west end. */
const SPRING_RIDE: Actions = [
  ...ride(882),
  { kind: 'runTo', x: 590 },
  { kind: 'waitForLift', id: 'pu2', min: 280, maxTicks: 600 },
  { kind: 'runTo', x: 512 },
];

/** Echo 2's sprint over the L6 ice and its jump at the lip. */
const SPRINT: Actions = [
  { kind: 'walk', dir: -1, ticks: 50 },
  { kind: 'jumpTo', x: 200 },
];

/** You ride P2 up and climb onto echo 2's head. */
const RUNNER_RIDE: Actions = [
  ...ride(908),
  { kind: 'runTo', x: 545 },
  { kind: 'waitForLift', id: 'pu2', min: 280, maxTicks: 600 },
  { kind: 'waitUntil', tick: 393 },
  { kind: 'jumpTo', x: 514, holdJumpTicks: 8 },
];

/** From echo 2's apex onto L7, then the crown swing and the door. */
const crown = (vaultTick: number): Actions => [
  { kind: 'waitUntil', tick: vaultTick },
  { kind: 'jumpTo', x: 150 },
  { kind: 'runTo', x: 239 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 16 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 28 },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 3, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 40 },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: 880 },
];

const SEG_B: Segment = {
  clones: [
    COUPLER,
    {
      roleLabel: 'Springboard: rides P2 up, sprints the L6 ice and jumps',
      actions: [...SPRING_RIDE, { kind: 'waitUntil', tick: 425 }, ...SPRINT],
    },
  ],
  finalPlayer: [...RUNNER_RIDE, ...crown(495)],
};

/**
 * The gold over P2 (segment B): echo 2 jumps once on P2 with you on its
 * head and you vault straight up through the fragment; you land back on
 * its head and the climb goes on as before, 1.7 s later.
 */
const GOLD_ROUTE: Segment = {
  clones: [
    COUPLER,
    {
      roleLabel: 'Springboard: a jump on P2 for the gold, then the sprint',
      actions: [
        ...SPRING_RIDE,
        { kind: 'waitUntil', tick: 435 },
        { kind: 'jump' },
        { kind: 'waitUntil', tick: 525 },
        ...SPRINT,
      ],
    },
  ],
  finalPlayer: [
    ...RUNNER_RIDE,
    { kind: 'waitUntil', tick: 459 },
    { kind: 'jumpTo', x: 514 },
    ...crown(595),
  ],
};

/** Proof that the gold is reachable (segment 1). */
export const STAGE_116_SECRET_ROUTES = { gold: GOLD_ROUTE };

export const STAGE_116_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [SEG_A, SEG_B],
};
