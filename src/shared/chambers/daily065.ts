import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { rayLaser } from '../prisms';
import { block, ledge, spawnOn } from './build';

/** The shaft is two screens tall. */
const H = 1080;
const FLOOR = 1040;

/** The tick echo 1 turns the key (P1 N → NW). */
const KEY_TICK = 1100;

/**
 * Daily 65 · Prism Lock (plans/daily/challenges/daily_065.md), Week 10
 * day 2. A ruby lamp in the roof throws one column of light down the
 * middle of the shaft onto P1, which folds it (P1 points N, back up the
 * beam). Five prisms climb the west half; the lens socket `rx` and the exit
 * are east of the column at the top. Set the beam roof → P1 → P2 → P3 → P4
 * → P5 → rx (`LevelDef.receivers`: a lit lens holds `rx`, the exit's
 * switch). The column never moves, so you cross it only in the 2 s a
 * shattered echo darkens the laser; and a lit prism is a weapon, so the
 * lock is set from the far end and P1, the key, is turned last.
 *
 * - Echo 2, the fuse: three 45° arrows from LB turn P2 W → NE (2.4–3.6 s,
 *   from its SW side, which no step of its sweep points at), then it climbs
 *   through the throat to CL and jumps into the column: shattered at 668,
 *   the laser is dark until 788.
 * - You reel P3 N → NW from brace B3 (5.0 s) and shoot P4 SE → N with five
 *   level arrows from L10 (7.6–9.7 s; lit, its W step would fire back along
 *   y 300 into L10). You wait on CL, jump the column in the blackout onto
 *   the east bulk, climb R1 to B5 and reel P5 NE → E from brace B5
 *   (14.7 s), drop back and climb onto X east of the lens.
 * - Echo 1, the key, has stood on brace B1 since 2 s. At 18.5 s it reels P1
 *   N → NW: the beam runs the whole lock in one tick, rx lights and you
 *   walk into the exit at 1123 (18.7 s).
 *
 * Changes from the doc:
 * - The lamp hangs in the roof and P1 folds its beam (doc: on the floor,
 *   firing up through P1). With the doc's lamp the curtain above P1 lasts
 *   only while P1 points N: one floor arrow turned P1 to NE and you walked
 *   the shaft with no echo shattered (tested). Now the column from the roof
 *   to P1 is there whatever P1 does.
 * - P5 starts NE (doc SE) and wears an iron sheath (`sealed`), and P4 turns
 *   SE → N with P5 straight above it (doc S → NE, P5 up a diagonal). A
 *   chain turns a prism toward the reeler's side (from the east:
 *   clockwise), so the doc's SE → E reel from the right is NE → E here;
 *   the sheath keeps it a chain job (from NE one arrow would do). P4 keeps
 *   its five arrows and its fire-back at W.
 * - The top is sealed: two stone shelves (P4's beam rises through the 20 px
 *   slot between them) under a low roof make a gallery no body enters,
 *   holding P5's collar and the lens line (y 140). So P5's collar is hooked
 *   only from the east along y 140: from B5, under the roof, where every
 *   body is in the final beam. That is the lock's logic: you set P5 only
 *   while the lock below is broken, so someone alive in the west must turn
 *   the last prism after you cross, and someone else must shatter for the
 *   crossing. With one echo (it keys P1, then shatters) you cross, but even
 *   a flat-out dash reaches the B5 brace 139 ticks after the short begins,
 *   and P5's turn lights the beam through you (tested).
 * - East of the column there is only the top: the bulk under it is solid
 *   (doc: the right ladder R1–R10, decoy brace D and its floor). Every east
 *   spot is above P4 (feet ≤ 270) and arrows and hooks fly level or up, so
 *   nothing east reaches P1–P4 (a sweep of spots, jumps, facings and tools,
 *   tested); the doc's lower right had lines to P1 and P4, so you could
 *   turn the last prism yourself and stay east. The lens sits in front of a stone
 *   housing up to the roof (doc: a 42 px pedestal to hop): it shuts out
 *   hooks thrown at P5 from X, east of the beam.
 * - The throat: a stone bulge on the west wall at P2's height (x 40–250,
 *   y 600–680). The way up runs by L4 and T1 past P2's vertex, which is lit
 *   whenever P1 points NW. Without it you could turn P1 yourself, cross the
 *   lit lock in echo 2's short (from L9 in 74 ticks, tested) and reel P5 in
 *   echo 1's: now whoever turns P1 is shut below the throat.
 * - The crossing is CL (y 330) up onto the east bulk (y 270) over the
 *   column, a 145–170 px jump (doc: CL → CR at y 600). Brace plates mark
 *   B1, B3 and B5 (no decoy). B1, B3 and B5 sit level with their collars
 *   (doc: 22 px below the prisms' centres; the engine's collar is 20 px
 *   above the centre). P2 and P4 have no collar (doc: all hookable): arrows
 *   are their turns, as the doc's costs say.
 * - Alternative (allowed): echo 1 keys P1 early while you wait on CL's east
 *   end, out of the lit lock; echo 2's short takes you across and echo 1
 *   then shatters too, and you reel P5 in that blackout. Two shards, both
 *   echoes still needed.
 * - Left out: the arrow budget (the K5 quiver holds 11 arrows an actor and
 *   every kind turns a prism, so it forces nothing), the reel-hold timing
 *   (a taut reel turns a prism at once), the relight flicker art and the
 *   Spark Arrow reward.
 */
export const DAILY_065: LevelDef = {
  id: 'daily-065-prism-lock',
  dayLabel: 'Daily 66 • Hall of Glass',
  title: 'Prism Lock',
  subtitle: 'The order is the key.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 960,
  height: H,
  maxClones: 2,
  parAttempts: 15,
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
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('pl-wall-w', 0, 0, 40, H),
    block('pl-wall-e', 920, 0, 40, H),
    block('pl-roof', 40, 0, 880, 40),
    block('pl-roof-low', 40, 40, 704, 60),
    block('pl-floor', 40, FLOOR, 460, 40),
    block('pl-fill', 500, 270, 420, H - 270),
    block('pl-shelf-w', 40, 156, 190, 20),
    block('pl-shelf-e', 250, 156, 220, 20),
    block('pl-housing', 704, 100, 40, 62),
    // The left ladder.
    ledge('pl-l1', 40, 950, 160),
    ledge('pl-b1', 160, 860, 140),
    ledge('pl-lb', 40, 790, 160),
    ledge('pl-l4', 100, 720, 200),
    // The throat: the way up passes P2's vertex.
    block('pl-throat', 40, 600, 210, 80),
    ledge('pl-t1', 290, 650, 70),
    ledge('pl-l6', 80, 540, 120),
    ledge('pl-b3', 200, 500, 120),
    ledge('pl-l8', 40, 430, 160),
    ledge('pl-l9', 100, 380, 120),
    ledge('pl-l10', 40, 330, 140),
    ledge('pl-cl', 260, 330, 80),
    // The east side.
    ledge('pl-r1', 650, 210, 150),
    ledge('pl-b5', 500, 150, 170),
    ledge('pl-x', 744, 162, 176),
  ],
  switches: [],
  lasers: [rayLaser('beam', 480, 100, 90)],
  prisms: [
    { id: 'p1', x: 480, y: 860, angle: 270 },
    { id: 'p2', x: 280, y: 660, angle: 180, hookable: false },
    { id: 'p3', x: 440, y: 500, angle: 270 },
    { id: 'p4', x: 240, y: 300, angle: 45, hookable: false },
    { id: 'p5', x: 240, y: 140, angle: 315, sealed: true },
  ],
  receivers: [{ id: 'rx', x: 700, y: 140, facing: 'west' }],
  braces: [
    { id: 'br-b1', x: 260, y: 860, width: 40 },
    { id: 'br-b3', x: 280, y: 500, width: 40 },
    { id: 'br-b5', x: 500, y: 150, width: 40 },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 840,
    y: 162,
    width: 68,
    height: 86,
    requiredSwitchIds: ['rx'],
    requiresKey: false,
  },
  hints: [
    'A prism only shines while the beam reaches it. Turn the far ones first, while they are dark.',
    'Arrows turn a prism clockwise; a chain turns it toward you.',
    'The beam never leaves the middle of the shaft. Only a shattered echo darkens it, for two seconds.',
    'Turn the bottom prism last, from the left, when nobody is in the light’s path.',
  ],
};

/** The tick echo 2 jumps into the beam from CL. */
const FUSE_TICK = 620;

/** From the floor to B1. */
const toB1: WaypointAction[] = [
  { kind: 'jumpTo', x: 120 },
  { kind: 'jumpTo', x: 200 },
];

/** From LB through the throat (L4, T1 beside P2) to L6. */
const throat: WaypointAction[] = [
  { kind: 'jumpTo', x: 180 },
  { kind: 'runTo', x: 272 },
  { kind: 'jumpTo', x: 310 },
  { kind: 'jumpTo', x: 160 },
];

/** From B1 to L6. */
const b1ToL6: WaypointAction[] = [{ kind: 'jumpTo', x: 150 }, ...throat];

/** From B3 to L10. */
const b3ToL10: WaypointAction[] = [
  { kind: 'jumpTo', x: 160 },
  { kind: 'jumpTo', x: 160 },
  { kind: 'jumpTo', x: 120 },
];

/** Hook a collar level and reel one step. */
const reel: WaypointAction[] = [
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 2 },
];

export const DAILY_065_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The key: waits on B1 and reels P1 N → NW, last',
      actions: [
        ...toB1,
        { kind: 'runTo', x: 280 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: KEY_TICK },
        ...reel,
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'The fuse: turns P2 W → NE from LB, then shorts the beam',
      actions: [
        ...toB1,
        { kind: 'jumpTo', x: 169 },
        { kind: 'runTo', x: 169 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
        ...throat,
        { kind: 'jumpTo', x: 260 },
        ...b3ToL10,
        { kind: 'runTo', x: 166 },
        { kind: 'jumpTo', x: 280 },
        { kind: 'waitUntil', tick: FUSE_TICK },
        { kind: 'jumpTo', x: 560 },
      ],
    },
  ],
  finalPlayer: [
    ...toB1,
    ...b1ToL6,
    { kind: 'jumpTo', x: 260 },
    { kind: 'runTo', x: 300 },
    { kind: 'face', dir: 1 },
    ...reel,
    ...b3ToL10,
    { kind: 'runTo', x: 60 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 30 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 30 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 30 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 30 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 10 },
    { kind: 'runTo', x: 166 },
    { kind: 'jumpTo', x: 316 },
    { kind: 'runTo', x: 330 },
    { kind: 'waitForLaser', laserId: 'beam', on: false, maxTicks: 600 },
    { kind: 'jumpTo', x: 530 },
    { kind: 'runTo', x: 668 },
    { kind: 'jumpTo', x: 668 },
    { kind: 'jumpTo', x: 668 },
    { kind: 'runTo', x: 515 },
    { kind: 'face', dir: -1 },
    ...reel,
    { kind: 'runTo', x: 772 },
    { kind: 'jumpTo', x: 800 },
    { kind: 'runTo', x: 800 },
    { kind: 'waitForSwitch', switchId: 'rx', maxTicks: 900 },
    { kind: 'runTo', x: 840 },
  ],
};
