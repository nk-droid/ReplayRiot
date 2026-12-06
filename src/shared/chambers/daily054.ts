import type { LevelDef, WaterDef } from '../levels';
import type { CurrentDef } from '../water';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The pylon tops (the dock, P1-P5), the channel's water and its bed. */
const TOP = 380;
const SURFACE = 460;
const BED = 520;
/** The arch's underside: every ring but the last is set here. */
const ARCH = 140;

/** The pylons' west edges (P1-P5); each is 140 wide, the gaps 320. */
const PYLONS: readonly number[] = [620, 1080, 1540, 2000, 2460];
/**
 * The lips: where you stand (your centre) to loose an Anchor 45° and to
 * throw the chain 45° after it, 10 px short of the dock's / P1-P5's edge.
 */
const LIPS: readonly number[] = [290, 750, 1210, 1670, 2130, 2590];

/** A gap's water: electric (it kills) or a tide-race. */
const gap = (
  n: number,
  x: number,
  width: number,
  electric: boolean
): WaterDef => {
  const water: WaterDef = {
    id: `ap-g${n}`,
    x,
    y: SURFACE,
    width,
    height: BED - SURFACE,
  };
  if (electric) water.lethal = 'electric';
  return water;
};

/** A tide-race: it sweeps a swimmer west, faster than anyone swims. */
const race = (x: number, width = 320): CurrentDef => ({
  id: `ap-race-${x}`,
  x,
  y: SURFACE,
  width,
  height: BED - SURFACE,
  vx: -200,
});

/**
 * Daily 54 · Anchor Points (plans/daily/challenges/daily_054.md), Week 8
 * day 5. Five gaps under a smooth stone arch with no rings in it, and a
 * wooden lamp-post over the exit landing, 140 px above the last pylon:
 * six anchor points, and every actor carries two Anchor Arrows. So the
 * rings are a relay. Each crossing is the same move: stand at the lip,
 * loose an Anchor 45° into the arch, throw the chain 45° from the same
 * spot (it flies the arrow's line and bites the ring), reel half a second
 * to haul yourself off the lip, and let go on the far side.
 *
 * - Echo 1 rings gaps 1 and 2 from the dock's and P1's lips (rings born
 *   at 103 and 261) and rides them to P2.
 * - Echo 2 rides echo 1's rings (hooks at 169 and 314), rings gaps 3 and
 *   4 from P2's and P3's lips (born 483 and 641) and rides them to P4.
 * - You follow inside the rings' 6 s: you hook ring 1 at 299 (it rusts at
 *   463), ring 2 at 424, ring 3 at 559 (76 ticks after echo 2 set it) and
 *   ring 4 at 684 (43 after). On P4 you ring gap 5 (born 853) and on P5
 *   you loose the last Anchor into the post (1002), reel up the landing's
 *   face onto it, hop the post and walk out (1130, 18.8 s).
 *
 * Six anchor points at two per actor needs all three actors: with one
 * echo you stand on P4 with an empty quiver. Nothing else over the gaps
 * takes a hook (the chain clanks off the arch's stone), you can't jump or
 * swim a gap, and no echo gets past the rings it and the older echo set,
 * so nobody can stand in for a ring.
 *
 * Changes from the doc:
 * - Every crossing reels half a second before it swings (doc: hook, step
 *   off, release). A swing you let go of rises 22 px at most, so from the
 *   doc's 45° start it never got onto P1 (tested over dry stone: let go
 *   0-30° past the bottom, all short), and its low point (feet at 472) is
 *   in the water, which kills in gaps 1 and 4 (tested: dead at 159).
 *   Reeled 30 ticks, a release anywhere from the bottom to 40° past it
 *   lands on the next pylon: a half-second window.
 * - Where you loose: a ring set from anywhere in the dock's last 80 px
 *   (220-305) carries you over, but a chain thrown more than about 15 px
 *   from where the Anchor was loosed misses the ring (tested: 275-305
 *   bite a ring loosed at 290; from 270 the hook clanks off the arch). So
 *   "fire from where you'll pull" is the rule every rider lives by: the
 *   rings are set from the lips, and the riders hook from the lips.
 * - The water is 80 px under the pylon tops (surface 460, bed 520; doc:
 *   40). A swimmer breaching the surface is out of the current, and with
 *   the doc's 40 px lip a swimmer crossed the tide-race of gap 2 and
 *   climbed onto P2 (tested). Now a faller in a tide-race (gaps 2, 3, 5
 *   and the strip under the landing) is swept against the pylon's foot
 *   and stays in the water. No culvert back to the dock: the doc's soft
 *   reset came back with every ring rusted anyway.
 * - The exit landing starts at 2720 (doc 2700) and the post is 80 px tall
 *   (y 160-240, doc 180-240). From P5's lip a 45° line meets x 2700 at
 *   y 253, so the doc's last Anchor struck the landing's face under its
 *   top and the haul stalled there (tested). Now it clears the corner and
 *   strikes the post 37 px above the landing (loosed from 2550-2596; from
 *   2600 on it strikes the landing's face); you reel up the face, over
 *   the corner onto the landing, tap the chain home and hop the post.
 * - Actors don't block each other (newer ones stand on older ones, that's
 *   all), so the doc's 1.5 s stagger isn't a rule. The relay's window is
 *   the rings' life and echo 2's lead: set off at 340 and ring 1 rusts
 *   under you over gap 1; set off at 150, right behind echo 2, and your
 *   45° hook bites echo 2's body (an older echo is a moving anchor)
 *   instead of the ring, and it drags you into the tide-race (tested).
 *   Setting off anywhere in 195-325 gets you out.
 * - A level Anchor flies over the next pylon (your hand is 19 px over its
 *   top), so the doc's level-shot trap doesn't exist.
 * - Missing: the Anchor's crack at 5 s (its collar already drains over the
 *   6 s), the chalk tick-marks on the arch, the bump spark, and the Spare
 *   Quiver reward.
 */
export const DAILY_054: LevelDef = {
  id: 'daily-054-anchor-points',
  dayLabel: 'Daily 43 • Deep Water',
  title: 'Anchor Points',
  subtitle: 'Six rings to set. Two arrows each.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 19000,
  parMoves: 30,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, bind: true, quickRelease: true, showArc: true },
  spawn: spawnOn(80, TOP),
  platforms: [
    {
      id: 'ap-arch',
      x: 300,
      y: ARCH - 40,
      width: 2160,
      height: 40,
      style: 'stone',
    },
    block('ap-dock', 25, TOP, 275),
    ...PYLONS.map((x, i) => block(`ap-p${i + 1}`, x, TOP, 140)),
    block('ap-bed', 300, BED, 2420),
    block('ap-landing', 2720, 240, 160),
    // The lamp-post: wood, so the last Anchor bites it.
    {
      id: 'ap-post',
      x: 2750,
      y: 160,
      width: 20,
      height: 80,
      style: 'stone',
      material: 'wood',
    },
  ],
  water: [
    gap(1, 300, 320, true),
    gap(2, 760, 320, false),
    gap(3, 1220, 320, false),
    gap(4, 1680, 320, true),
    gap(5, 2140, 320, false),
    gap(6, 2600, 120, false),
  ],
  currents: [race(760), race(1220), race(2140), race(2600, 120)],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 2826,
    y: 240,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Six crossings and two Anchor Arrows each. An echo that rings its own way across leaves its rings for whoever comes next.',
    'Loose the Anchor 45° from the lip, throw the chain 45° from the same spot, reel, then let go on the far side.',
    'A ring rusts through 6 s after it strikes. Stay close behind, but not ahead.',
    'The last ring goes in the lamp-post: 45° from the last pier’s lip, then reel up onto the landing.',
  ],
};

/** Reel ticks before each swing: it lifts you off the lip. */
const REEL = 30;

/** Hook the ring over gap k+1 from lip k (45°), reel, swing, let go. */
const swing = (k: number): WaypointAction[] => [
  { kind: 'runTo', x: LIPS[k]! },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: REEL },
  { kind: 'waitForSwing', dir: 1, angleDeg: 20 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 20 },
];

/** Loose an Anchor 45° from lip k, then cross on it. */
const ring = (k: number): WaypointAction[] => [
  { kind: 'runTo', x: LIPS[k]! },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'anchor' },
  // The arrow takes 31 ticks to the arch, the hook 19.
  { kind: 'wait', ticks: 14 },
  ...swing(k),
];

/** Wait for a ring someone older set, then cross on it. */
const ride = (k: number, tick: number): WaypointAction[] => [
  { kind: 'waitUntil', tick },
  ...swing(k),
];

export const DAILY_054_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Rings gaps 1 and 2, rides them to P2',
      actions: [...ring(0), ...ring(1), { kind: 'runTo', x: 1100 }],
    },
    {
      roleLabel: 'Rides rings 1 and 2, rings gaps 3 and 4, rides them to P4',
      actions: [
        // Ring 1 is born at 103, ring 2 at 261.
        ...ride(0, 100),
        ...ride(1, 280),
        ...ring(2),
        ...ring(3),
        { kind: 'runTo', x: 2020 },
      ],
    },
  ],
  finalPlayer: [
    // Behind echo 2 (it set ring 3 at 483, ring 4 at 641), ahead of ring
    // 1's rust (463). Setting off anywhere in 195-325 works.
    ...ride(0, 230),
    ...swing(1),
    ...swing(2),
    ...swing(3),
    ...ring(4),
    // The last Anchor into the post, a reel up the landing's face.
    { kind: 'runTo', x: LIPS[5]! },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true, arrow: 'anchor' },
    { kind: 'wait', ticks: 10 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 60 },
    // A tap on the landing: the Clasp's second hook clanks off the post
    // and the chain comes home. Then hop the post.
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 10 },
    { kind: 'jumpTo', x: 2800 },
    { kind: 'runTo', x: 2820, maxTicks: 200 },
  ],
};
