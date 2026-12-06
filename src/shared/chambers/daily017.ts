import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 17 · Swing Set (plans/daily/challenges/daily_017.md), Week 3 day 3.
 * Three pits, too few rings: your echoes hang in the gaps.
 *
 * - Pit A: echo 1 swings from R1 and hooks R2 as it lets go, then hangs
 *   below R2 beside a stone pillar. You swing from R1, let go, throw level
 *   into echo 1's body and swing on it under the pillar onto lip A.
 * - Pit B: echo 2 crosses on echo 1, swings from R3, hooks R4 and hangs low
 *   (L 78). You hang above it on a short chain (L 34), let go onto its head
 *   and jump from it (a still-hanging echo is a grounded mount) to the
 *   perch.
 * - Pit C: latch bullseye B with a 45° arrow from the perch's end (gate G
 *   rises), swing from R6, hook R7 as you let go, swing onto the far lip.
 *
 * Changes from the doc, each against an engine rule:
 * - Pit A pillar (x 566–586, down to y 390) and lip A from x 640 (doc 720).
 *   Without the pillar you hook R2 yourself and swing onto the lip, and
 *   echo 1 isn't needed. On a ≤ 200 px chain from R2 your body can't get
 *   under the pillar; echo 1's body is 126 px lower, so on it you can. From
 *   that lower anchor the swing can't rise onto a lip at 720.
 * - Pit B: no R5, R4 lowered to (1410, 340), perch from x 1530 (doc 1720).
 *   You can throw a chain the tick after letting go, so hanging from R4 at
 *   the doc's L 80 and throwing level at R5 needs no echo. Here nothing you
 *   can hang from lifts your feet to the perch's lip; only the jump off
 *   echo 2 does.
 * - Pit C, the gate and the exit sit 100 px west of the doc so the perch
 *   walk stays under 480 px.
 * - Swing launches rise at most ~22 px (the jump-release cut applies), and
 *   throwing in flight ends the launch's carry (you keep air control). The
 *   rings were re-derived with that, by scanning release ticks in the
 *   engine: echo 1's R1 release 18 ticks, R1 release for pit A 13 ticks
 *   (the level throw then has a 10-tick window), off echo 1 onto lip A 32,
 *   R3 to R4 15, R6 to R7 13 and R7 to the far lip 31.
 */
export const DAILY_017: LevelDef = {
  id: 'daily-017-swing-set',
  dayLabel: 'Daily 15 • Links of Iron',
  title: 'Swing Set',
  subtitle: 'Not enough rings. Hang your own.',
  bgKey: 'bg-the-long-way-round',
  bgAssetUrl: 'assets/backgrounds/the-long-way-round.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 19000,
  parMoves: 30,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(60, 400),
  platforms: [
    // Screen 1: pit A, and the pillar beside R2.
    block('ss-lip0', 25, 400, 175),
    block('ss-pillar', 566, 0, 20, 390),
    block('ss-lipA', 640, 400, 460),
    // Screen 2: pit B and the perch.
    block('ss-perch', 1530, 340, 470),
    // Screen 3: pit C, the far lip and its gate.
    block('ss-lipC', 2520, 400, 375),
    block('ss-lintel', 2560, 160, 120, 40),
    {
      id: 'G',
      x: 2600,
      y: 200,
      width: 40,
      height: 200,
      style: 'bridge',
      controlledBySwitchId: 'B',
      behavior: 'retract',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  rings: [
    { id: 'R1', x: 330, y: 240 },
    { id: 'R2', x: 540, y: 197 },
    { id: 'R3', x: 1240, y: 240 },
    { id: 'R4', x: 1410, y: 340 },
    { id: 'R6', x: 2140, y: 181 },
    { id: 'R7', x: 2350, y: 140 },
  ],
  targets: [{ id: 'B', x: 2200, y: 135, ticks: 0, latch: true }],
  sentinels: [],
  key: null,
  exit: {
    x: 2720,
    y: 400,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'No ring reaches across the first pit. Hang echo 1 from the ring by the pillar, then throw level into its body.',
    'Hanging from that ring you hit the pillar. From your echo you swing under it.',
    'A still-hanging echo is a floor you can jump from. Hang above it, drop, jump.',
    'Latch the bullseye from the perch before the last swing.',
  ],
};

/** 45° hook at R1 from the lip's edge, haul up, let go at `angle`. */
const swingR1 = (
  reel: number,
  pumps: number,
  angle: number
): WaypointAction[] => [
  { kind: 'runTo', x: 190 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  ...(pumps > 0
    ? [{ kind: 'pump' as const, times: pumps, dir: 1 as const }]
    : []),
  { kind: 'waitForSwing', dir: 1, angleDeg: angle },
  { kind: 'chain', action: 'release' },
];

/** Pit A on echo 1: out of R1, a level hook into its body, under the pillar. */
const pitA = (start: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: start },
  ...swingR1(24, 0, 40),
  { kind: 'wait', ticks: 4 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 10 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 45 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 20 },
];

/** Pit B to R4: 45° at R3 from the lip's edge, let go, a level hook at R4. */
const toR4: WaypointAction[] = [
  { kind: 'runTo', x: 1099 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 20 },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 20 },
  { kind: 'chain', action: 'release' },
  { kind: 'chain', action: 'fire' },
];

export const DAILY_017_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Hangs from R2 beside the pillar: a ring for pit A',
      actions: [
        ...swingR1(20, 1, 40),
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 14 },
        { kind: 'waitForChain', until: 'still' },
      ],
    },
    {
      roleLabel: 'Crosses on echo 1, hangs low from R4: a floor for pit B',
      actions: [
        ...pitA(125),
        ...toR4,
        { kind: 'chain', action: 'reel', ticks: 9 },
        { kind: 'waitForChain', until: 'still' },
      ],
    },
  ],
  finalPlayer: [
    ...pitA(200),
    ...toR4,
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'waitForChain', until: 'still' },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 12 },
    { kind: 'jumpTo', x: 1600 },
    { kind: 'runTo', x: 2000 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'waitForSwing', dir: 1, angleDeg: 40 },
    { kind: 'chain', action: 'release' },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'waitForSwing', dir: 1, angleDeg: 25 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 40 },
    { kind: 'runTo', x: 2720, maxTicks: 300 },
  ],
};
