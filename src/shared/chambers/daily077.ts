import { gearHound } from '../hounds';
import { iceFloor } from '../ice';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

const FLOOR = 480;
/** The long bloom's petals: 25 px over the floor line (a level shot hits them). */
const BL_Y = 455;
/** The bloom bridge and the shelf beyond it. */
const SLOT = 330;
/** The roof's underside over the bridge: a 64 px doorway. */
const ROOF = 266;
/** The rook's terrace: the runner walks the floor under it. */
const DECK = 340;
/** How long the toppled rook lies (doc 300; see "Changes from the doc"). */
const ROOK_DOWN = 180;
/** The kite mark: hook the post's ring from here and you hang at the doorway. */
const MARK_X = 2403;

/**
 * Daily 77 · Frost & Bloom (plans/daily/challenges/daily_077.md), Week 11
 * day 7, the capstone. Every helper in the frozen greenhouse is temporary:
 * the toppled rook stands up after 3 s, the anchor ring rusts after 6 s and
 * the bloom bridge is open 1.6 s of every 4 s. The glasshouse door needs all
 * three at once, from three actors, so you plan backwards from your step
 * onto the bridge.
 *
 * - Echo 1 slides to the stone strip and tugs IB1 out of its nook by the
 *   west wall: the block skates east and stops dead on the strip's edge, on
 *   P1 (tick 104), and G1 stays out. From the garden's floor it fires level
 *   at the long bloom BL while the hound walks it off its bud: BL snaps shut
 *   (350), the hound drops into the pit, and BL is back at 471. It crosses
 *   on the blooms' beat, climbs onto the rook's terrace and braces at
 *   x 2000.
 * - Echo 2 follows and braces at x 2040. On the rook's third pass east both
 *   hook its back ring (931, 933) and reel: it topples onto PH (956) and the
 *   portcullis EG is up until 1136.
 * - You follow, walk the floor under the terrace to the "165" chalk mark,
 *   fire an Anchor Arrow into the post in the vent (902), hook it and walk
 *   into the draft. The chain holds you with your feet at 316, over the post
 *   and under the doorway's lintel. When the rook is down and BB opens
 *   (1001), drift east onto it, let go of the chain and walk through EG
 *   (escape at 1073, 17.9 s).
 *
 * Changes from the doc:
 * - Screen 1: IB1 sits in a nook against the west wall and the stone strip
 *   is at x 320–360 beside P1 (doc: IB1 on a shelf at 360–400, P1 at
 *   560–620, strip 620–660). A block stops the tick it reaches stone, so the
 *   strip is the stopper; nobody gets behind the block to shove it, so only
 *   the chain moves it. On a shelf over the walkway a level tug lifted the
 *   block off and it hung on the chain at hand height instead of sliding.
 * - BL's petals are at y 455, 25 px over the floor line (doc 480). A level
 *   shot flies at chest height (y 461 from the floor): over the doc's petals
 *   and into the hound. Now one from anywhere on the floor west of BL snaps
 *   it. A hound over BL's bud (x 1580–1620) stays up: shoot when it's off
 *   it.
 * - The hound is braced (`HoundDef.minFlight`): arrows glance off it. On the
 *   doc's hound a Stun from BL's west end slept it for 2 s (this also closes
 *   the doc's Heavy Arrow knock). Baiting its charge off BL's west end while
 *   BG2 is shut still drops it: an equal alternative.
 * - Echo 1 snaps BL (doc: you). Echoes are recorded first and cross BL
 *   before you exist; you and echo 2 cross the reopened bloom behind it.
 * - The rook walks a raised terrace (y 340, x 1960–2280, a stair ledge up
 *   at 1900) and you walk the floor under it (doc: all on the floor). On a
 *   floor like the doc's the standing rook blocks the only path: no running
 *   jump from the reelers' step got past it in a sweep (90 timings × 5
 *   take-off points, all crushed), so you could only pass it lying, after
 *   the topple, too late to rise before the door shut.
 * - The rook topples where it stands (no sliding rook in the engine), so PH
 *   spans its east-going band (x 2100–2240, band 2150–2240) and the bump is
 *   left out. PH is a block plate (`blocksOnly`): only the fallen rook
 *   weighs it. On the doc's weight-2 plate both echoes stood on its west end
 *   behind the rook as it walked away and held EG up 947–1064, and you went
 *   through at 1073 with no topple.
 * - The rook lies 180 ticks (doc 300). With 300 you reeled beside echo 1,
 *   hopped the fallen rook, dropped off the terrace, anchored the post,
 *   kited and got through EG just before it rose at 1256 (BB held open in
 *   the test): one echo. Now you must already hang at the doorway when it
 *   falls.
 * - Engine: `RookDef.riseGuardTicks` (150). Under the stage 105 rule a rook
 *   still pulled as it would stand is down again at once: two echoes
 *   holding their reels kept it down for good (re-topples at 1136, 1316).
 *   Guarded, it stands at 1136 and their held chains snap at 1256.
 * - The vent is a chimney: an iron wall west of it (x 2460–2480, y 0–340),
 *   the iron roof east of it down to the doorway (y 266), and the wooden
 *   post PK3 (x 2570–2600, y 320–480) inside the column under the doorway.
 *   Riding the draft free you rise at 220 px/s past the 16 px band where you
 *   clear the post and fit under the lintel, too fast to cross the post's
 *   30 px. Without the post, pressing east pinned you under the roof and you
 *   slid in (1008 of 3920 timings swept; 0 with it). Only a kite holds you
 *   there.
 * - EG stands at BB's east end (doc: on the shelf, 80 px further east), so
 *   there's no ledge to wait on in front of the door: BB and EG must be open
 *   together. BB is 120 px wide (x 2600–2720; doc 80), phase 40 as the doc.
 * - The anchor ring is the post's west face at chest height (2570, 461);
 *   hook it from x 2388–2418 and you hang in the band (the "165" mark at
 *   2403; doc "170" at 2360). The roof, the shelf and the chimney wall are
 *   iron, so no ring beyond the column hauls you over the bridge.
 * - The reelers' stand is a brace (stage 105). Unbraced, echo 1 reeling
 *   alone in its own recording was hauled toward the rook, drifted off its
 *   path in the final run and snagged into Stall.
 * - Timing: the topple at 956 (doc ≈ 1620), through at 1073 (doc ≈ 1800).
 * - Left out: the Frost Arrow ×2 reward (no engine field) and the S3 step
 *   and bump. The petal clocks, the rook's count and the ring's fade are
 *   the renderer's usual tells; one chalk mark stands in for the altitude
 *   ticks.
 */
export const DAILY_077: LevelDef = {
  id: 'daily-077-frost-and-bloom',
  dayLabel: 'Daily 85 • Frost & Bloom',
  title: 'Frost & Bloom',
  subtitle: 'Three short helpers, one long moment.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 32000,
  parMoves: 55,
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
  spawn: spawnOn(100, FLOOR),
  platforms: [
    block('fb-wall-w', 0, 0, 20),
    // Screen 1, the cold frame.
    iceFloor('fb-ice1', 20, FLOOR, 300, 60),
    block('fb-strip', 320, FLOOR, 40),
    iceFloor('fb-ice2', 360, FLOOR, 380, 60),
    {
      id: 'g1',
      x: 740,
      y: FLOOR,
      width: 220,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p1',
      behavior: 'extend',
    },
    // Screen 2, the garden path.
    block('fb-f2', 960, FLOOR, 240),
    // Screen 3, the glasshouse.
    block('fb-f3', 1700, FLOOR, 900),
    ledge('fb-stair', 1900, 410, 60),
    block('fb-deck', 1960, DECK, 320, 20),
    { ...block('fb-chw', 2460, 0, 20, 340), material: 'metal' },
    { ...block('fb-post', 2570, 320, 30, 160), material: 'wood' },
    { ...block('fb-roof', 2600, 0, 140, ROOF), material: 'metal' },
    // Past the portcullis the roof steps up, clear of the door's arch.
    { ...block('fb-roof-e', 2740, 0, 140, ROOF - 56), material: 'metal' },
    { ...block('fb-es', 2720, SLOT, 160), material: 'metal' },
    {
      id: 'eg',
      x: 2720,
      y: ROOF,
      width: 20,
      height: SLOT - ROOF,
      style: 'bridge',
      controlledBySwitchId: 'ph',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'p1',
      x: 260,
      y: FLOOR,
      width: 60,
      color: 'cyan',
      label: 'G1',
      wirePoints: [
        { x: 290, y: 484 },
        { x: 750, y: 484 },
      ],
    },
    {
      id: 'ph',
      x: 2100,
      y: DECK,
      width: 140,
      color: 'amber',
      label: 'EG',
      weight: 2,
      blocksOnly: true,
      wirePoints: [
        { x: 2170, y: 344 },
        { x: 2730, y: 344 },
      ],
    },
  ],
  iceBlocks: [{ id: 'ib1', x: 20, y: 440 }],
  blooms: [
    { id: 'bg1', x: 1280, y: FLOOR, cycle: 120, openTicks: 72, width: 80 },
    {
      id: 'bg2',
      x: 1440,
      y: FLOOR,
      cycle: 120,
      openTicks: 72,
      phase: 60,
      width: 80,
    },
    { id: 'bl', x: 1600, y: BL_Y, cycle: 6000, openTicks: 6000, width: 200 },
    { id: 'bb', x: 2660, y: SLOT, cycle: 240, openTicks: 96, phase: 40 },
  ],
  rooks: [
    {
      id: 'r',
      x: 2150,
      y: DECK,
      dir: 1,
      speed: 60,
      ringY: DECK - 20,
      minX: 2150,
      maxX: 2240,
      downTicks: ROOK_DOWN,
      riseGuardTicks: 150,
    },
  ],
  braces: [{ id: 'fb-brace', x: 1980, y: DECK, width: 80 }],
  bindMarks: [{ x: MARK_X, y: FLOOR, label: '165' }],
  vents: [{ id: 'v3', rect: { x: 2480, y: 60, w: 120, h: 420 }, force: 220 }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      ...gearHound({
        id: 'h',
        x: 1640,
        y: BL_Y,
        minX: 1510,
        maxX: 1690,
        dir: 1,
      }),
      // Braced past any shot in the chamber: every arrow glances off it.
      hound: { dir: 1, minFlight: 9999 },
    },
  ],
  key: null,
  exit: {
    x: 2830,
    y: SLOT,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Tug the ice block out of its nook from the stone strip: ice stops dead on stone, right on the cyan plate.',
    'The hound shrugs off arrows. A level shot at the long bloom snaps it shut under the hound (not over its bud).',
    'Two chains from the braced terrace topple the rook onto the amber plate. The door stays up 3 s.',
    'Anchor the post, hook it from the 165 mark and walk into the draft: you hang at the doorway. Go when the rook is down and the bridge is open.',
  ],
};

/** Echo 1 on screen 1: from the stone strip, tug IB1 out of its nook onto P1. */
const tug: WaypointAction[] = [
  { kind: 'slideTo', x: 340 },
  { kind: 'face', dir: -1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 10 },
  { kind: 'chain', action: 'release' },
];

/** Everyone else on screen 1: slide to the pit's lip and wait for G1. */
const follow: WaypointAction[] = [
  { kind: 'slideTo', x: 700 },
  { kind: 'waitForSwitch', switchId: 'p1' },
  { kind: 'runTo', x: 1100 },
];

/** Echo 1 on screen 2: a level shot snaps BL shut while the hound is off its bud. */
const snap: WaypointAction[] = [
  { kind: 'runTo', x: 1180 },
  { kind: 'face', dir: 1 },
  { kind: 'waitForHound', id: 'h', x: 1630, dir: 1 },
  { kind: 'fire' },
];

/** Screen 2 once BL is back: the two short blooms, then BL to the far floor. */
const garden: WaypointAction[] = [
  { kind: 'waitForBloom', id: 'bl', until: 'open' },
  { kind: 'runTo', x: 1180 },
  { kind: 'waitForBloom', id: 'bg1', until: 'opens' },
  { kind: 'jumpTo', x: 1280 },
  { kind: 'waitForBloom', id: 'bg2', until: 'opens' },
  { kind: 'jumpTo', x: 1440 },
  { kind: 'jumpTo', x: 1560 },
];

/** The topple's tick (the rook's third pass east over PH). */
const TOPPLE_PASS = 900;

/** Up the stair onto the terrace, brace at x, and reel the rook as it walks east. */
const reel = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 1880 },
  { kind: 'jumpTo', x: 1930 },
  { kind: 'jumpTo', x: 1990 },
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: TOPPLE_PASS },
  { kind: 'waitForRook', id: 'r', x: 2165, dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 25 },
];

export const DAILY_077_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Tugs the ice block onto P1, snaps the bloom under the hound, reels the rook',
      actions: [...tug, ...snap, ...garden, ...reel(2000)],
    },
    {
      roleLabel: 'The second chain on the rook',
      actions: [...follow, ...garden, ...reel(2040)],
    },
  ],
  finalPlayer: [
    ...follow,
    ...garden,
    // Under the terrace to the kite mark; the anchor goes in last.
    { kind: 'runTo', x: MARK_X },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: 880 },
    { kind: 'fire', arrow: 'anchor' },
    { kind: 'wait', ticks: 16 },
    { kind: 'chain', action: 'fire' },
    { kind: 'runTo', x: 2556, maxTicks: 80 },
    { kind: 'waitForChain', until: 'taut' },
    // Hang at the doorway until the rook is down and the bridge is open.
    { kind: 'waitForSwitch', switchId: 'ph' },
    { kind: 'waitForBloom', id: 'bb', until: 'open' },
    { kind: 'runTo', x: 2618, maxTicks: 30 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 2830, maxTicks: 120 },
  ],
};
