import type { LevelDef, PlatformDef, SpikeStripDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The floor of the shelf room and of the cellar dock. */
const FLOOR = 480;
/** The mite's lane: its floor (U1) and the walkway slab over it. */
const LANE = 320;
const WALK = 220;

/** The lane's slit wall (x) and its east lip, where the mite turns. */
const SLIT_X = 290;
const LANE_END = 870;
/** W1, the cracked tile in the walkway over the lane's east end. */
const W1_X = 827;

/** The crate shelf K and its walls. */
const K_X = 460;
const K_END = 700;
/** The belt's stop block (C2 pins against its west face). */
const STOP_X = 800;

/** The ice cellar: the stone dock ends where the ice starts. */
const ICE_X = 1140;
const S1_X = 1440;
const S2_X = 1680;
const EAST_WALL = 1880;

/** The exit door's centre, on the dock. */
const DOOR_X = 920;

/** Ice floor between stone strips. */
const ice = (id: string, x: number, end: number): PlatformDef => ({
  ...block(id, x, FLOOR, end - x),
  surface: 'ice',
});
/** Frost spikes over the cellar: blocks slide over them, bodies don't. */
const spikes = (id: string, x: number, end: number): SpikeStripDef => ({
  id,
  x,
  y: FLOOR,
  width: end - x,
  orientation: 'up',
});

/**
 * Daily 72 · Bound Together (plans/daily/challenges/daily_072.md), Week 11
 * "Frost & Bloom" day 2. Four binds and three chains. A bind keeps its
 * maker's chain until it ends, and binds end two ways: a blast breaks the
 * link (the chain reforges 3 s later) or its owner recalls it
 * (Quick-Release). The length a bind takes at its second hook is the
 * delivery. Rule spotlight (`ChainKitDef.enemyTow`, new): a walking enemy
 * tows a bound thing of its own class or lighter.
 *
 * - Echo 1, the bomber: on the stand flush against the lane's slit wall it
 *   hooks the barrel BM through the slit, then the tick mite past it as
 *   the mite turns at the barrel (bound at 677, link 102). The mite walks
 *   on and tows BM through the brazier (lit 856) to the lane's lip, and the
 *   blast (1036) breaks W1 in the walkway overhead, destroys the mite and
 *   snaps the link: its chain is back at 1217. It drops through W1 to the
 *   cellar dock, stands in the gap between IB2 and IB1, and as the rook
 *   turns at IB1 it hooks IB1 and binds it to the rook's back ring (1265,
 *   link 123). It recalls as IB1 crosses S2, parking it on P4 (1915).
 * - Echo 2, the tower: from the chalk mark on the floor it hooks C1 at 45°
 *   through K's slit, then C2 riding the belt (bound at 119, link 249).
 *   C2 tows C1 along K until it pins on the stop block (P2 at 327). Its
 *   chain stays in that link for good: P2 is a brake plate.
 * - You: up to the walkway, wait out the blast, drop to the dock. From west
 *   of IB2 hook IB2, then IB1 past it (1311, link 138): IB2 rides behind
 *   IB1 behind the rook. Recall as IB2 crosses S1 (on P3 at 1796, recall
 *   done 1820), step into the door as echo 1 parks IB1 on P4: out at 1923
 *   (32.1 s).
 *
 * Changes from the doc:
 * - P2 is a brake plate (`blocksOnly: 'bound'`): it feels C1 only while a
 *   link holds it, so the tower's chain is spent all run. With the doc's
 *   plain plate the doc's own clone table ran with one echo (you towed C1,
 *   recalled, and took a cellar bind; tested: 1899 ticks), and since the
 *   rook passes again every 23 s, so did a lone actor in turn.
 * - The cellar deliveries share one pass, as a train (rook ← IB1 ← IB2):
 *   the rook walks the cellar floor (not a grating) and turns at the first
 *   block in its way, so IB1 always stands between IB2 and its ring. A
 *   hook at the ring from beside IB2 bites IB1 first, so IB2's only link is
 *   to IB1, and it moves only while the rook tows IB1. Once IB1 is parked,
 *   IB2 can never move again (tested). With both cellar chains and the
 *   tower's chain busy at once, the room needs all three of you; the
 *   bomber's chain, freed by the blast, is the fourth bind's.
 * - IB2 rides behind IB1, so it must be released first: its link must be
 *   shorter than the strips' 240 px spacing. Released over ice, a block
 *   slides to the next stone and stops at its lip, off the plate (the doc's
 *   "stops within 20 px": a free block stops the tick it touches stone);
 *   released over its strip, it stops on the plate. Each window is 1.3 s.
 * - The cellar east of IB1 (ice and both strips) is studded with frost
 *   spikes and the blocks start on a stone dock: on the doc's open floor
 *   bodies push a block to a strip and shove it onto the plate. A block
 *   shoved off the dock slides away short of P3, and a body standing on a
 *   towed block is left behind (tested). The strips are spiked too: an echo
 *   turned to stone in the field was a step onto a bare S1 (tested), where
 *   a body can reel or shove blocks; P3 and P4 feel only blocks, so a
 *   statue weighs neither. The exit is on the dock (doc: the east end).
 * - The mite, barrel and brazier are in a sealed lane: a slit wall at its
 *   west end (hooks and arrows pass, bodies and barrels don't), the walkway
 *   over it, and W1 is a cracked tile in that walkway (doc: a wall at the
 *   shelf's end). On the doc's open shelf a body walks the barrel into the
 *   flame with no chain at all (tested: lit at 151). The walkway is 100 px
 *   over the lane: at 80 the mite sprang through it onto the runner
 *   (tested).
 *   The brazier's flame hangs above the link's height, so the bind never
 *   turns hot (a hot chain stuns the mite on it).
 * - No Heavy or Anchor Arrows (doc: K5's full quiver). Six Heavy Arrows
 *   through the slit, two each, walk the barrel to W1 with no mite (tested:
 *   W1 broke at 495). An Anchor Arrow from the dock roots a ring over the
 *   lane's mouth and a reel hauls you back up into the lane (tested); the
 *   cellar stays the doc's one-way drop. Stun and Resonance remain.
 * - C1 and P2 sit on K, a shelf walled at both ends: the west wall's slit
 *   passes the 45° hook from the chalk mark (a 26 px band of standing
 *   spots). On the doc's open shelf a body could simply shove the wooden
 *   C1. Once C1 leaves the slit nothing can hook it again (the slit is the
 *   only line to it), so its link has to be made on the belt and kept.
 * - Windows (scripted spots): the bomber's second hook between ticks 656
 *   and 680 (links 100–118; longer and the blast falls short of W1); the
 *   tower's second hook between 98 and 138 (0.68 s; earlier, C1 overshoots
 *   P2, later it stops short).
 * - Positions: the belt runs x 400–800 at 60 px/s, K x 460–700, P2
 *   x 520–552; the lane x 300–870 with the brazier at 560–590; the stone
 *   strips S1 x 1440–1520 (P3) and S2 x 1680–1760 (P4); IB2 at 1000, IB1 at
 *   1100. The rook starts at 1298 heading east and turns at IB1 at 1253.
 * - Left out: the Riveted Link reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`); `dayLabel` follows the dailies
 *   (doc: "Rift 72 • Bound Together").
 */
export const DAILY_072: LevelDef = {
  id: 'daily-072-bound-together',
  dayLabel: 'Daily 68 • Frost & Bloom',
  title: 'Bound Together',
  subtitle: 'Four binds, three chains.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  height: 540,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 33000,
  parMoves: 45,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
    enemyTow: true,
  },
  spawn: spawnOn(60, FLOOR),
  platforms: [
    // Screen 1: the shelf room.
    block('bt-floor', 0, FLOOR, STOP_X),
    block('bt-stop', STOP_X, FLOOR - 40, 40, 40),
    ledge('bt-step', 140, 400, 80),
    block('bt-u1', 220, LANE, LANE_END - 220, 20),
    block('bt-mass', STOP_X + 40, LANE + 20, LANE_END - STOP_X - 40),
    // K and its walls: the west one has a slit for a 45° hook at C1.
    block('bt-k', K_X, 400, K_END - K_X, 20),
    {
      ...block('bt-kw', K_X, LANE + 20, 10, 60),
      slit: { y: 362, h: 36 },
    },
    block('bt-ke', K_END - 10, LANE + 20, 10, 60),
    // The mite's lane: sealed by a slit wall, roofed by the walkway.
    {
      ...block('bt-lw', SLIT_X, WALK + 20, 10, LANE - WALK - 20),
      slit: { y: 285, h: 32 },
    },
    block('bt-walk', SLIT_X, WALK, W1_X - SLIT_X, 20),
    block('bt-ww', W1_X + 40, 0, 20, WALK + 40),
    // Screen 2: the ice cellar.
    block('bt-dock', LANE_END, FLOOR, ICE_X - LANE_END),
    ice('bt-ice1', ICE_X, S1_X),
    block('bt-s1', S1_X, FLOOR, 80),
    ice('bt-ice2', S1_X + 80, S2_X),
    block('bt-s2', S2_X, FLOOR, 80),
    ice('bt-ice3', S2_X + 80, EAST_WALL),
    block('bt-ew', EAST_WALL, 0, 40, 540),
  ],
  conveyors: [
    { id: 'bt-cv', x: 400, y: FLOOR, width: STOP_X - 400, speed: 60 },
  ],
  crates: [
    { id: 'c1', x: K_X + 10, y: 360, size: 40 },
    { id: 'c2', x: 400, y: FLOOR - 40, size: 40 },
  ],
  bombs: [{ id: 'bm', x: SLIT_X + 10, y: LANE - 40 }],
  braziers: [{ id: 'br', x: 560, y: 262, w: 30, h: 34 }],
  breakables: [{ id: 'w1', x: W1_X, y: WALK, w: 40, h: 40 }],
  iceBlocks: [
    { id: 'ib2', x: 1000, y: FLOOR - 40 },
    { id: 'ib1', x: 1100, y: FLOOR - 40 },
  ],
  mites: [{ id: 'm', x: SLIT_X + 62, y: LANE, dir: 1 }],
  rooks: [{ id: 'r', x: 1298, y: FLOOR, dir: 1 }],
  spikes: [spikes('bt-spikes', ICE_X, EAST_WALL)],
  bindMarks: [{ x: 384, y: FLOOR, label: '45°' }],
  switches: [
    {
      id: 'p2',
      x: 520,
      y: 400,
      width: 32,
      color: 'amber',
      label: 'Bound',
      blocksOnly: 'bound',
      enemyWeight: 'none',
      wirePoints: [
        { x: 536, y: 400 },
        { x: 536, y: 412 },
        { x: K_END, y: 412 },
      ],
    },
    {
      id: 'p3',
      x: S1_X + 10,
      y: FLOOR,
      width: 60,
      color: 'cyan',
      label: 'P3',
      blocksOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: S1_X + 40, y: FLOOR },
        { x: S1_X + 40, y: FLOOR + 20 },
        { x: DOOR_X, y: FLOOR + 20 },
        { x: DOOR_X, y: FLOOR },
      ],
    },
    {
      id: 'p4',
      x: S2_X + 10,
      y: FLOOR,
      width: 60,
      color: 'magenta',
      label: 'P4',
      blocksOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: S2_X + 40, y: FLOOR },
        { x: S2_X + 40, y: FLOOR + 30 },
        { x: DOOR_X + 10, y: FLOOR + 30 },
        { x: DOOR_X + 10, y: FLOOR },
      ],
    },
  ],
  lasers: [],
  sentinels: [],
  key: null,
  exit: {
    x: DOOR_X,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p2', 'p3', 'p4'],
    requiresKey: false,
  },
  hints: [
    'Four binds, three chains. A bind keeps your chain until it ends: a blast breaks it (back in 3 s) or you recall it (hold {chain} 0.5 s).',
    'The link is the delivery. Bind the barrel to the mite as it turns at the barrel: it drags the barrel through the flame to the cracked tile.',
    'The amber plate feels the shelf crate only while bound. From the chalk mark hook it 45° through the slit, then the belt crate: the length sets where it stops.',
    'The rook turns at the east ice block. Bind it to the rook’s ring, then the west block to it, and release each over its stone strip, west first.',
  ],
};

/** From the spawn onto the stand at the lane's slit wall. */
const TO_STAND: WaypointAction[] = [
  { kind: 'runTo', x: 120 },
  { kind: 'jumpTo', x: 185 },
  { kind: 'jumpTo', x: 255 },
  { kind: 'runTo', x: 276 },
  { kind: 'face', dir: 1 },
];

/** Up onto the walkway, wait out the blast, drop through W1 to the dock. */
const TO_DOCK: WaypointAction[] = [
  { kind: 'jumpTo', x: 330 },
  { kind: 'runTo', x: 600 },
  { kind: 'waitForBreakable', id: 'w1', maxTicks: 1200 },
  { kind: 'runTo', x: 860, maxTicks: 200 },
  { kind: 'runTo', x: 900, maxTicks: 200 },
];

export const DAILY_072_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'The bomber: binds the mite to the barrel, then IB1 to the rook, and parks IB1 on P4',
      actions: [
        ...TO_STAND,
        { kind: 'waitUntil', tick: 670 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'bind' },
        ...TO_DOCK,
        { kind: 'runTo', x: 950 },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'runTo', x: 1060 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1256 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'bind' },
        { kind: 'jumpTo', x: 950 },
        { kind: 'runTo', x: 900 },
        { kind: 'waitUntil', tick: 1885 },
        { kind: 'chain', action: 'recall' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'The tower: binds C1 to C2 on the belt, and the link stays',
      actions: [
        { kind: 'runTo', x: 384 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'waitUntil', tick: 110 },
        { kind: 'chain', action: 'bind' },
        { kind: 'runTo', x: 60 },
      ],
    },
  ],
  finalPlayer: [
    ...TO_STAND,
    ...TO_DOCK,
    { kind: 'runTo', x: 982 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: 1300 },
    { kind: 'chain', action: 'fire' },
    { kind: 'wait', ticks: 2 },
    { kind: 'chain', action: 'bind' },
    { kind: 'waitUntil', tick: 1790 },
    { kind: 'chain', action: 'recall' },
    { kind: 'runTo', x: 975 },
    { kind: 'waitUntil', tick: 1916 },
    { kind: 'runTo', x: DOOR_X, maxTicks: 120 },
  ],
};
