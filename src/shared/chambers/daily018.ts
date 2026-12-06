import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The cannon's bolt lane (y of every bolt). */
const LANE = 341;

/**
 * Daily 18 · Chained Lightning (plans/daily/challenges/daily_018.md). Three
 * circuits, three chains. S1 bridges the live node N1 for good (gate G1).
 * S2 and S3 feed the exit portcullis Gx together, and each is live only for
 * 2 s after a cannon bolt crosses its chain. Only the inner posts (P2e,
 * P3w) make the two chains cross the lane close enough (x 1100 and 1400):
 * both sockets are on for 45 ticks per bolt. No other pair overlaps at all.
 * The stone weight W corks the lane until an arrow cuts its rope.
 *
 * Echo 1 ties N1 → S1 and cuts W from x 1580. Echo 2 ties S2 → P2e. You tie
 * S3 → P3w, wait at Gx, and go as S2 lights.
 *
 * Changes from the doc:
 * - S3 and its posts sit 40 px further east (S3 x 1500, P3w 1359, P3e
 *   1641). S2 to S3 was 460 px, a 115-tick bolt flight, so the doc's
 *   "unusable" pairs still overlapped for 5 ticks. In the engine a gate that
 *   closes on you while you press back the way you came puts you on its far
 *   side, so 2 open ticks are enough to pass. At 500 px those pairs never
 *   overlap, even with one chain held instead of tied.
 * - The bolt lane is y 341, not 380. The sockets sit at hand height
 *   (y 441), so this is where the 45° chains cross 300 px apart (1100 and
 *   1400), the doc's spread and its 45-tick window. The cannon and W move
 *   with it.
 * - The cannon fires every 320 ticks (bolts at 100, 420, 740 …), not 180.
 *   A charge lasts 120 ticks. With a 180-tick cycle one bolt's S2 charge
 *   overlaps the next bolt's S3 charge, so every post pair opens Gx. At 320
 *   only one bolt counts, as in the doc's table.
 * - Gx is a stone lintel (y 160–329) over a portcullis (353–460). The 24 px
 *   slot between them is the bolt's way through (a closed gate would snap
 *   every bolt), and nobody fits through it.
 * - The exit portal is centred at x 1845 (the engine's exit x is the
 *   portal's centre), behind Gx and clear of it.
 * - The node needs no `live` flag (live unless wired to a switch), W is a
 *   hung stone crate, and the posts are bracket posts.
 */
export const DAILY_018: LevelDef = {
  id: 'daily-018-chained-lightning',
  dayLabel: 'Daily 14 • Links of Iron',
  title: 'Chained Lightning',
  subtitle: 'One bolt. Two circuits. Cross the lane together.',
  bgKey: 'bg-the-long-way-round',
  bgAssetUrl: 'assets/backgrounds/the-long-way-round.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 11500,
  parMoves: 14,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(60, 460),
  platforms: [
    block('cl-floor-a', 25, 460, 1675),
    // W drops into this slot and lies flush with the floor.
    block('cl-slot', 1700, 500, 40, 40),
    block('cl-floor-b', 1740, 460, 155),
    {
      id: 'G1',
      x: 520,
      y: 160,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'S1',
      behavior: 'retract',
    },
    // Gx: a lintel and a portcullis with the bolt slot between them.
    block('gx-lintel', 1760, 160, 40, LANE - 12 - 160),
    {
      id: 'Gx',
      x: 1760,
      y: LANE + 12,
      width: 40,
      height: 460 - (LANE + 12),
      style: 'bridge',
      controlledBySwitchId: 'Gx-and',
      behavior: 'retract',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    // The stone weight W hangs in the lane: bolts snap on it.
    {
      id: 'W',
      x: 1700,
      y: LANE - 20,
      size: 40,
      hangFrom: { x: 1720, y: 0 },
      material: 'stone',
    },
  ],
  sentinels: [],
  key: null,
  arcNodes: [{ id: 'N1', x: 319, y: 300 }],
  sockets: [
    { id: 'S1', x: 460, y: 441, targets: ['G1'] },
    { id: 'S2', x: 1000, y: 441, targets: ['Gx-and'] },
    { id: 'S3', x: 1500, y: 441, targets: ['Gx-and'] },
  ],
  // Each 45° from its socket's knot (dx = dy = 141).
  posts: [
    { id: 'P2w', x: 859, y: 300, bracket: true },
    { id: 'P2e', x: 1141, y: 300, bracket: true },
    { id: 'P3w', x: 1359, y: 300, bracket: true },
    { id: 'P3e', x: 1641, y: 300, bracket: true },
  ],
  cannons: [
    {
      id: 'C',
      x: 1880,
      y: LANE,
      dir: -1,
      periodTicks: 320,
      offsetTicks: 100,
      boltSpeed: 240,
    },
  ],
  exit: {
    x: 1845,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'From the first socket, hook the live node at 45°, then tie off at the socket.',
    'Bolts snap on the stone weight. An arrow cuts its rope.',
    'A bolt charges a chain for 2 s. Cross the lane close together.',
    'Wait at the gate. Go as the middle socket lights.',
  ],
};

/**
 * The bolt fired at 420 is the first past W (cut at 435, clear of the lane
 * by 446; the bolt gets there at 455). It crosses P3w's chain at 540 (S3 on
 * 540–659) and P2e's at 615 (S2 on 615–734): Gx is open 615–659 and you
 * escape at 633. Echo 2 throws from x 1003–1009 (P2e is in reach from hand
 * x 999–1022). You let echo 1 run past before throwing west, and the
 * falling W stops you at its slot for a moment.
 */
export const DAILY_018_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Bridges the live node to S1, then cuts the weight’s rope',
      actions: [
        { kind: 'runTo', x: 464 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1580, maxTicks: 400 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Ties S2 to the inner post P2e',
      actions: [
        { kind: 'runTo', x: 500 },
        { kind: 'waitForSwitch', switchId: 'S1' },
        { kind: 'runTo', x: 1006, maxTicks: 300 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 500 },
    { kind: 'waitForSwitch', switchId: 'S1' },
    { kind: 'runTo', x: 1494, maxTicks: 400 },
    // Echo 1 runs past behind you: let it by before you throw west.
    { kind: 'waitUntil', tick: 385 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 1744, maxTicks: 200 },
    { kind: 'waitForSwitch', switchId: 'Gx-and', maxTicks: 400 },
    { kind: 'runTo', x: 1850, maxTicks: 120 },
  ],
};
