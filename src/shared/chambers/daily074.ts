import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { iceFloor } from '../ice';
import { block, spawnOn } from './build';

/** The lane's top everywhere (doc y 12). */
const FLOOR = 480;

/** A metal slab: Anchor Arrows snap on it, hooks clank off it. */
const metal = (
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

/** A low roof: metal, its underside 110 px over the lane. */
const roof = (id: string, x: number, width: number): PlatformDef =>
  metal(id, x, FLOOR - 140, width, 30);

/** Now glass: only you stand on it (echoes, blocks and boulders pass). */
const nowGlass = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 12,
  style: 'stone',
  solidFor: 'runner',
});

// Segment 1: the plug.
/** BO1's chute (its east face) and the wire 20 px in front of it. */
const BO1_FACE = 100;
const TW1_X = BO1_FACE + 20;
/** The curb: a 10 px kerb with crystal on top (a boulder climbs it). */
const CURB_X = 600;
const CURB_TOP = FLOOR - 10;
/** W1 rides 2 px over a block's top, so a block slides under your feet. */
const W1_TOP = FLOOR - 42;
/** IB1's bracket over the runway, its east face shielded by a metal fin. */
const SH1_X = 759;
/** The runway's east end and CV1. */
const RIM1 = 1300;
const KS_X = RIM1 + 54;
const FAR1 = RIM1 + 250;

// Segment 2: the shield step.
const PB2_X = 1960;
const IB2_X = 2600;
/** The pit IB2 can't cross; the stopped boulder wedges over it. */
const PIT_X = 3080;
const PIT_W = 50;
/** The cliff face and the high ground's top. */
const CLIFF_X = 3300;
const HIGH = 320;

// Segment 3: the swing.
/** The shaft from the high ground down onto TW3. */
const SHAFT_X = 3720;
/** CV3's rim, the stance before it and the beam's panel. */
const RIM3 = 4600;
const CV3_W = 300;
const CV4_X = 5260;
const CV4_W = 180;

/**
 * Daily 74 · Avalanche (plans/daily/challenges/daily_074.md), Week 11
 * day 4. Three beacon segments, one boulder each, and each time the
 * boulder's stop is what you need: a block you park stops it dead and flies
 * on with its speed (the doc's proposed cradle, already in `boulders.ts` /
 * `ice.ts`). A wire springs on whoever walks into it with its boulder at
 * their back, so twice an echo is the one the boulder finds first.
 *
 * - The Plug: the echo walks west into TW1 (tick 70) and BO1 crushes it.
 *   You hop the crystal curb onto W1, a now-glass walk over the crystal
 *   runway, and tug IB1 down from its bracket with a 45° hook (119). BO1
 *   climbs the curb, strikes IB1 (252) and stops; IB1 skates under your
 *   feet, off the rim and onto the keystone KS. Step off W1's end onto it
 *   and jump to the far rim (beacon 648).
 * - The Shield Step: the echo hops PB2 and pushes IB2 over the long ice to
 *   the stone brink, over the pit's edge. You press PB2 (294); BO2 rolls
 *   off the high ground, drops off the cliff, rolls back west and stops
 *   against IB2 (432), wedged over the pit. Climb IB2, BO2, then the cliff
 *   top (beacon 794 of a 900-tick sundial).
 * - The Swing: the echo drops onto TW3 first (41) and runs BO3 down the
 *   lane into CV3. In their wake you walk to the stance, hang an Anchor
 *   ring in the beam, swing across CV3 and jump CV4 from its stone lip
 *   (917). 2359 ticks in all (39.3 s).
 *
 * Changes from the doc:
 * - Echoes are recordings of you: a wire you can't avoid springs in each
 *   echo's recording too, and a wire you can hop lets one runner park the
 *   block first and spring it after. So TW1 lies 20 px in front of BO1's
 *   chute, under a 110 px roof, on ice: walking into it, easing onto it or
 *   leaping it is fatal (tested), and the echo springs it while you place
 *   IB1 (doc: the echo tugs, you trip TW1 and outrun BO1).
 * - IB1 hangs on a bracket over a crystal runway sealed under the
 *   now-glass walk W1 (doc: a shelf in the lane, a stone strip, ledges W0
 *   and W1). On an open runway a lone push sent IB1 onto the keystone at a
 *   walk (tested), and a stone strip stops a cradled block too (a loose
 *   block stops on stone). A metal fin shields the bracket's east face, so
 *   IB1 only comes west: a diagonal or walking reel from the east set it
 *   sliding at any speed. A 10 px crystal curb catches it; BO1 climbs it.
 * - KS is crystal-topped (bare, it was a stepping stone) and sits just
 *   east of where a falling BO1's centre would land. CV1 is 250 px (doc
 *   240) with a lintel over W1's end: from W1, 42 px up, a coyote jump
 *   reached the far rim at 220 and at 250 px (tested).
 * - IB2 lies on the ice and is pushed to the brink of a 50 px pit that a
 *   stopped BO2 wedges over (doc: a tug from SH2 against an echo on a
 *   stone strip). Without the pit an echo standing on IB2 at the cliff foot
 *   lifted you 78 px, as good as BO2's 80; a 12 px lip stops a chain
 *   hauling IB2 across (it crossed without one, tested). The sundial
 *   closes the lone round trip (it escapes in 1156 ticks without one,
 *   tested). The cliff and the high ground are metal; the ramp is flat.
 * - BO3 rolls 220 px/s (doc 200) out of a corridor under the high ground,
 *   and a shaft drops you onto a 120 px TW3 (doc: a wire you hop). Alone,
 *   BO3 is a third of a second behind you at the stance and crushes you
 *   before your ring forms (tested); in the shaft it rolls under any jump.
 *   So the echo runs BO3 down the lane and you hang your own ring. The
 *   doc's decoy IB3 is gone: an ice block in BO3's lane stopped it for a
 *   lone runner, which made the echo optional.
 * - One echo per segment (doc 1, 1, 2). The beam is a wooden panel.
 * - Missing: the Aegis Pip reward (no daily reward field), the roll lines
 *   and the frost-burst art, the Primer card, the decoy IB3 and its Heavy
 *   Arrow.
 */
export const DAILY_074: LevelDef = {
  id: 'daily-074-avalanche',
  dayLabel: 'Daily 82 • Frost & Bloom',
  title: 'Avalanche',
  subtitle: 'Hand the boulder your block.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 5760,
  maxClones: 1,
  parAttempts: 25,
  parTimeMs: 44000,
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
  spawn: spawnOn(400, FLOOR),
  segments: [
    {
      id: 'plug',
      title: 'The Plug',
      spawn: spawnOn(400, FLOOR),
      maxClones: 1,
      beacon: { x: 1880, y: FLOOR },
    },
    {
      id: 'shield-step',
      title: 'The Shield Step',
      spawn: spawnOn(1866, FLOOR),
      maxClones: 1,
      beacon: { x: 3690, y: HIGH },
      budgetTicks: 900,
    },
    {
      id: 'swing',
      title: 'The Swing',
      spawn: spawnOn(3676, HIGH),
      maxClones: 1,
    },
  ],
  platforms: [
    metal('av-wall-w', 0, 0, 20, 540),
    // Segment 1: BO1's chute and the wire under the low roof, the curb, the
    // spiked runway under the now-glass walk W1, IB1's bracket, CV1.
    iceFloor('av-lane-1', 20, FLOOR, CURB_X - 20, 60),
    roof('av-roof-1', 20, 520),
    block('av-curb', CURB_X, CURB_TOP, 20),
    iceFloor('av-runway', CURB_X + 20, FLOOR, RIM1 - CURB_X - 20, 60),
    nowGlass('av-w1', CURB_X + 20, W1_TOP, RIM1 - CURB_X - 20),
    // A lintel over W1's last stretch: from its end you step off, not leap.
    metal('av-lintel-1', RIM1 - 160, W1_TOP - 70, 200, 20),
    metal('av-sh1', SH1_X, 380, 46, 10),
    metal('av-sh1-fin', SH1_X + 40, 330, 6, 50),
    metal('av-ks', KS_X, 520, 40, 20),
    block('av-far-1', FAR1, FLOOR, 2000 - FAR1),
    // Segment 2: the long ice to the pit, the cliff and the high ground
    // (BO3's corridor runs under its east end).
    iceFloor('av-lane-2', 2000, FLOOR, 2960 - 2000, 60),
    block('av-brink', 2960, FLOOR, PIT_X - 2960),
    block('av-cliff-foot', PIT_X + PIT_W, FLOOR, CLIFF_X - PIT_X - PIT_W),
    block('av-pit-lip', PIT_X + PIT_W, FLOOR - 12, 12),
    metal('av-high', CLIFF_X, HIGH, SHAFT_X - CLIFF_X, 400 - HIGH),
    metal('av-high-low', CLIFF_X, 400, 3560 - CLIFF_X, 140),
    block('av-corridor', 3560, FLOOR, SHAFT_X - 3560),
    // Segment 3: the shaft onto TW3, the lane to CV3 under its roof, the
    // beam, CV4 and the exit ledge.
    block('av-shaft-floor', SHAFT_X, FLOOR, 80),
    iceFloor('av-lane-3', SHAFT_X + 80, FLOOR, RIM3 - 60 - SHAFT_X - 80, 60),
    block('av-stance-3', RIM3 - 60, FLOOR, 60),
    metal(
      'av-roof-3',
      SHAFT_X + 40,
      200,
      RIM3 - SHAFT_X - 40,
      FLOOR - 110 - 200
    ),
    iceFloor('av-landing', RIM3 + CV3_W, FLOOR, CV4_X - 20 - RIM3 - CV3_W, 60),
    block('av-lip-4', CV4_X - 20, FLOOR, 20),
    block('av-exit-floor', CV4_X + CV4_W, FLOOR, 5760 - CV4_X - CV4_W),
    metal('av-wall-e', 5740, 0, 20, FLOOR),
  ],
  panels: [{ id: 'av-beam', x: 4700, y: 260, width: 100, height: 20 }],
  switches: [
    {
      id: 'pb2',
      x: PB2_X,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'PB2',
      wirePoints: [
        { x: PB2_X + 30, y: FLOOR },
        { x: PB2_X + 30, y: 200 },
        { x: 3600, y: 200 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    {
      id: 'av-curb-spikes',
      x: CURB_X,
      y: CURB_TOP,
      width: 20,
      orientation: 'up',
    },
    {
      id: 'av-runway-spikes',
      x: CURB_X + 20,
      y: FLOOR,
      width: RIM1 - CURB_X - 20,
      orientation: 'up',
    },
    { id: 'av-ks-spikes', x: KS_X, y: 520, width: 40, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  tripwires: [
    { id: 'tw1', x1: TW1_X, x2: TW1_X + 8, y: FLOOR - 10, trapIds: [] },
    { id: 'tw3', x1: SHAFT_X, x2: SHAFT_X + 120, y: FLOOR - 10, trapIds: [] },
  ],
  boulders: [
    {
      id: 'bo1',
      x: BO1_FACE - 80,
      y: FLOOR - 80,
      dir: 1,
      trigger: 'tw1',
      segment: 0,
    },
    {
      id: 'bo2',
      x: 3560,
      y: HIGH - 80,
      dir: -1,
      trigger: 'pb2',
      segment: 1,
    },
    {
      id: 'bo3',
      x: SHAFT_X - 80,
      y: FLOOR - 80,
      dir: 1,
      trigger: 'tw3',
      segment: 2,
      speed: 220,
    },
  ],
  iceBlocks: [
    { id: 'ib1', x: SH1_X, y: 340 },
    { id: 'ib2', x: IB2_X, y: FLOOR - 40 },
  ],
  exit: {
    x: 5700,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Whoever walks into a wire with its boulder at their back is crushed. Let an echo spring it.',
    'A boulder that strikes a resting ice block stops dead, and the block flies on with its speed.',
    'From the glass walk, hook the ice block off its bracket so it lies on the runway ice: the boulder sends it on to the keystone.',
    'Push the next ice block to the brink of the pit: the boulder that stops against it is your step to the cliff.',
    'Follow the third boulder down the lane, then hang your own ring in the beam.',
  ],
};

/** Segment 1, you: over the curb onto W1, tug IB1 down to the curb. */
const plugRunner: WaypointAction[] = [
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 660 },
  { kind: 'runTo', x: SH1_X - 59 },
  { kind: 'wait', ticks: 10 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 20 },
  // A bind kit lets go with a second hook that bites nothing.
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 30 },
  { kind: 'runTo', x: RIM1 - 14 },
  { kind: 'waitForBoulder', id: 'bo1', until: 'stopped', maxTicks: 900 },
  // IB1 skates under W1 and drops onto the keystone.
  { kind: 'wait', ticks: 170 },
  { kind: 'runTo', x: KS_X + 22 },
  { kind: 'jumpTo', x: FAR1 + 40 },
  { kind: 'runTo', x: 1880 },
];

/** Segment 2, you: wait for IB2 to be at the brink, then PB2. */
const stepRunner: WaypointAction[] = [
  { kind: 'runTo', x: 1940 },
  { kind: 'waitUntil', tick: 290 },
  { kind: 'runTo', x: PB2_X + 30, stopOnSwitch: 'pb2' },
  { kind: 'runTo', x: 3000, maxTicks: 500 },
  { kind: 'waitForBoulder', id: 'bo2', until: 'stopped', maxTicks: 400 },
  { kind: 'runTo', x: 3040 },
  { kind: 'jumpTo', x: 3080 },
  { kind: 'jumpTo', x: 3150 },
  { kind: 'runTo', x: 3160 },
  { kind: 'jumpTo', x: CLIFF_X + 30 },
  { kind: 'runTo', x: 3690 },
];

/** Segment 3, you: in BO3's wake to the stance, the ring, the swing, CV4. */
const swingRunner: WaypointAction[] = [
  { kind: 'waitUntil', tick: 60 },
  { kind: 'runTo', x: SHAFT_X + 20, maxTicks: 120 },
  { kind: 'waitForBoulder', id: 'bo3', until: 'stopped', maxTicks: 600 },
  { kind: 'runTo', x: RIM3 - 34, maxTicks: 400 },
  { kind: 'wait', ticks: 20 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'anchor' },
  { kind: 'wait', ticks: 30 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 20 },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 20 },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: CV4_X - 10, maxTicks: 300 },
  { kind: 'wait', ticks: 10 },
  { kind: 'jumpTo', x: CV4_X + CV4_W + 60 },
  { kind: 'runTo', x: 5700 },
];

export const DAILY_074_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Walks into TW1: BO1 crushes it and rolls on to IB1',
          actions: [{ kind: 'runTo', x: 60, maxTicks: 300 }],
        },
      ],
      finalPlayer: plugRunner,
    },
    {
      clones: [
        {
          roleLabel: 'Hops PB2 and pushes IB2 over the ice to the brink',
          actions: [
            { kind: 'runTo', x: 1940 },
            { kind: 'jumpTo', x: 2060 },
            { kind: 'slideTo', x: IB2_X - 60 },
            { kind: 'runTo', x: 2930, maxTicks: 200 },
            { kind: 'runTo', x: PIT_X - 34 },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: stepRunner,
    },
    {
      clones: [
        {
          roleLabel: 'Drops onto TW3 and runs BO3 down the lane into CV3',
          actions: [
            { kind: 'runTo', x: SHAFT_X + 20, maxTicks: 120 },
            { kind: 'runTo', x: RIM3 + 40, maxTicks: 400 },
          ],
        },
      ],
      finalPlayer: swingRunner,
    },
  ],
};
