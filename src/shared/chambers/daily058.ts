import type { LevelDef, Point } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The mite's dais: its top, its west end and its width (doc 680–900). */
const DAIS_Y = 400;
const DAIS_X = 620;
const DAIS_W = 160;
/** The chain post, on a plinth level with the dais, a crack west of it. */
const POST_X = DAIS_X - 30;
/** The exit gate: four locks wired to its lintel. */
const GATE_X = 1660;

/** A plate's wire: up to a rail under the ceiling, across, down to the gate. */
const wire = (fromX: number, fromY: number, railY: number): Point[] => [
  { x: fromX, y: fromY },
  { x: fromX, y: railY },
  { x: GATE_X + 10, y: railY },
  { x: GATE_X + 10, y: 300 },
];

/**
 * Daily 58 · Zero Echo (plans/daily/challenges/daily_058.md), Week 9 day 2.
 * No echoes at all (`maxClones: 0`): the exit gate has four locks and every
 * one is held by something that isn't you, each for its own time. The
 * crate on Pc holds forever, a mite tied to the post strains on Pm for 6 s
 * until it chews free, the bullseye holds 4 s, a stunned sentinel on Ps
 * holds 2 s. Read backward from the gate: longest first, shortest last,
 * which is also the room's order, west to east.
 *
 * - Push the crate off ledge L1: it drops onto Pc (82).
 * - Hop onto the post's plinth and wait for the mite's second visit. Let it
 *   turn at the dais's west end and hook it as it comes back east, close to
 *   the post (258); tie at once (260): it strains on Pm.
 * - One running jump from the plinth's edge clears the mite, the dais and
 *   its lip. Loose a 45° arrow from x 944 at the bullseye (lit 402).
 * - Wait at x 1220, just outside the sentinel's patrol, and shoot it from
 *   behind as it walks east over Ps (472). Follow the arrow in: it turns to
 *   charge you and the arrow takes it on Ps (495). All four locks are on
 *   from 496 to 614. Walk through the gate; exit at 602 (10.0 s). The guard
 *   wakes at 614, the mite chews free at 619, the bullseye goes out at 641.
 *
 * Changes from the doc:
 * - Pm feels only a restrained mite (`enemyWeight: 'restrained'`: tied or
 *   stunned). On the doc's plain plate the patrolling mite holds Pm on its
 *   visits (101 of every 181 ticks) and a runner who never threw the chain
 *   escaped by walking through the gate during one (tested, 602 ticks).
 * - The post stands on a 20 px plinth level with the dais, 8 px west of it
 *   (doc: on the floor). From the floor your hand, and your arrows, fly at
 *   y 401, just under a mite on the 20 px dais (its key spans 376–400), so
 *   nothing from the floor could hook it. The crack keeps the mite on the
 *   dais and out of your feet at the post.
 * - The dais is 160 px (x 620–780; doc 220 at 680–900) with a 24 px lip at
 *   its east end, so a stunned mite (3 s) never does a tied one's job. A
 *   level arrow at mite height comes only from the dais or the plinth; the
 *   lip stops one loosed at the first tick of a jump from the floor east of
 *   it (without the lip that stunned the mite on Pm from x 1100). Stunned
 *   from the dais's east end (x 761), the walk alone to the gate is 3.8 s:
 *   it wakes before you get there even with the bullseye and the guard
 *   skipped (tested). Tied from the post, it holds long enough.
 * - Hook the mite late in its visit, after its west turn (tie 4.3 s): tied as
 *   it first heads into Pm (3.2 s) it chews free before the sentinel's next
 *   pass over Ps (tested: no wait at x 1220 makes it).
 * - The sentinel is shot from outside its patrol: in the engine it charges
 *   anyone at its height inside its band, so the doc's walk to x 1380
 *   behind it is fatal. You wait at 1220 (its west turn is 1262) and shoot
 *   it from behind as it heads east over Ps. Its band, speed and start are
 *   the doc's.
 * - Pc is 20 px east (x 280–360; doc 260–340): a crate pushed off L1 at a
 *   run flies. Pushed slowly it lands centred at x 289, at a run at 356, and
 *   the doc's plate missed the run by 8 px.
 * - A stone lintel fills the doorway above the 120 px gate up to the
 *   ceiling, so nothing you stand on lifts you over it (from a crate set
 *   against the open-topped gate a jump cleared it, tested).
 * - Walls close both ends of the floor. Spent arrows aren't recovered: three
 *   Stun Arrows, one spare (a miss, or a second bullseye hit).
 * - Left out: the four-segment lock dial over the gate (the bullseye's own
 *   timer and the mite's chew ring show two of the clocks), the sentinel's
 *   eye tracking you, and the Lull Feather reward (no engine field).
 */
export const DAILY_058: LevelDef = {
  id: 'daily-058-zero-echo',
  dayLabel: 'Daily 58 • Scarcity',
  title: 'Zero Echo',
  subtitle: 'Four locks, no echoes. Count backward from the door.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 0,
  // Both of Week 9's sockets show sealed brass in the HUD.
  sealedSlots: 2,
  parAttempts: 10,
  parTimeMs: 11000,
  parMoves: 16,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0, recover: false },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(80, 420),
  platforms: [
    block('ze-wall-w', 0, 0, 25),
    block('ze-floor', 25, 420, 1870),
    block('ze-l1', 160, 340, 100, 80),
    block('ze-plinth', POST_X - 50, DAIS_Y, 72, 420 - DAIS_Y),
    block('ze-dais', DAIS_X, DAIS_Y, DAIS_W, 420 - DAIS_Y),
    // The dais's lip: no arrow from the east floor reaches the mite.
    block('ze-lip', DAIS_X + DAIS_W, 376, 20, 44),
    // The bullseye's pillar (TT on its west face).
    block('ze-pillar', 1200, 60, 40, 200),
    // The doorway above the gate is stone to the ceiling.
    block('ze-lintel', GATE_X, 0, 20, 300),
    {
      id: 'EG',
      x: GATE_X,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'Pc',
      controlledBySwitchIds: ['Pc', 'Pm', 'TT', 'Ps'],
    },
    block('ze-wall-e', 1895, 0, 25),
  ],
  switches: [
    {
      id: 'Pc',
      x: 280,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Crate',
      wirePoints: wire(320, 416, 16),
    },
    {
      id: 'Pm',
      x: DAIS_X,
      y: DAIS_Y,
      width: 80,
      color: 'cyan',
      label: 'Mite',
      // Only a tied (or stunned) mite: a passing one just walks over it.
      enemyWeight: 'restrained',
      wirePoints: wire(DAIS_X + 40, DAIS_Y - 4, 24),
    },
    {
      id: 'Ps',
      x: 1440,
      y: 420,
      width: 80,
      color: 'magenta',
      label: 'Guard',
      wirePoints: wire(1480, 416, 32),
    },
  ],
  targets: [{ id: 'TT', x: 1200, y: 140, ticks: 240 }],
  lasers: [],
  spikes: [],
  crates: [{ id: 'C', x: 200, y: 300, size: 40 }],
  posts: [{ id: 'T', x: POST_X, y: DAIS_Y }],
  mites: [{ id: 'M', x: DAIS_X + 80, y: DAIS_Y, dir: -1 }],
  sentinels: [
    {
      id: 'S',
      x: 1262,
      y: 398,
      minX: 1262,
      maxX: 1538,
      speed: 100,
      radius: 22,
    },
  ],
  key: null,
  exit: {
    x: 1760,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Four locks, and none of them can be you. The crate holds forever; the mite, the bullseye and the guard each hold for a while.',
    'Count backward from the gate: a stunned guard gives 2 s, the bullseye 4 s, a mite tied to the post 6 s. Set the longest first.',
    'Hook the mite close to the post, after it turns back toward you, and tie at once. Shoot the guard from outside its patrol, from behind, as it walks over its plate.',
  ],
};

export const DAILY_058_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [
    // The crate: onto L1, push it off; it drops onto Pc.
    { kind: 'runTo', x: 130 },
    { kind: 'jumpTo', x: 185 },
    { kind: 'runTo', x: 250, maxTicks: 120 },
    // To the post. Tie the mite as it comes back east from its west turn.
    { kind: 'runTo', x: POST_X - 70, maxTicks: 200 },
    { kind: 'jumpTo', x: POST_X },
    { kind: 'face', dir: 1 },
    { kind: 'waitForMite', id: 'M', x: DAIS_X + 50, dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    // Over the mite, the dais and its lip in one jump; the bullseye.
    { kind: 'runTo', x: POST_X + 30 },
    { kind: 'jumpTo', x: 870, holdJumpTicks: 30 },
    { kind: 'runTo', x: 944 },
    { kind: 'fire', up: true },
    // The guard, from behind, as it walks east over Ps. Then the gate.
    { kind: 'runTo', x: 1220 },
    { kind: 'waitForSentinel', sentinelId: 'S', x: 1490, dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1860, maxTicks: 300 },
  ],
};
