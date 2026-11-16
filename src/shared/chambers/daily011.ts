import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 11 · Ladder of Arrows (plans/daily/challenges/daily_011.md). A
 * 1×2 chimney: four oak boards up the west wall over a narrow foot, the
 * roof shelf and its exit above. Arrows stuck in the boards are rungs for
 * 3 s. The foot plate lifts the stone shutter in the hall and the stone leaf
 * over the boards, so a board takes an arrow only while someone holds the
 * plate, and that someone can't shoot one. You hold it while both echoes
 * fire blind from the toe-marks (echo 1: R3 then R4, echo 2: R1 then R2),
 * step off once the last rung lands and climb all four before R3 drops.
 *
 * Changes from the doc (the first four close shortcuts: arrows fly level or
 * 45° from anywhere, mid-air included):
 * - The leaf over the boards (same plate as the shutter): without it the
 *   climber shoots its own rungs from the rungs below.
 * - The plate is 8 px against the board column: from the doc's 40 px plate
 *   the holder's 45° shot reaches R1.
 * - The foot and step S2 are glass that holds only you: otherwise an echo
 *   takes over the plate and you build the top rungs yourself.
 * - Quiver 2 (doc 3): with 3, one echo builds a three-rung ladder.
 * - Each echo fires its lower rung first (the doc's refinement): the leaf
 *   makes every arrow land before you step off, so the doc's order would
 *   leave no window for a climber who jumps at full height.
 * Step off between ticks 270 and 316 on short hops (270–284 on full jumps;
 * the doc has 346–399).
 */
export const DAILY_011: LevelDef = {
  id: 'daily-011-ladder-of-arrows',
  dayLabel: 'Daily 11 • Volley',
  title: 'Ladder of Arrows',
  subtitle: 'Hold the door. Climb in one second.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 12,
  parTimeMs: 15000,
  parMoves: 20,
  echoVault: false,
  quiver: { stun: 2, resonance: 0 },
  spawn: spawnOn(480, 1040),
  platforms: [
    block('wall-w', 0, 0, 40, 1080),
    block('wall-e', 920, 0, 40, 1080),
    block('ceiling', 40, 0, 880, 40),
    block('floor', 40, 1040, 880, 40),
    // The way up to the foot: S1, then S2 and the foot (glass for you only).
    ledge('s1', 160, 960, 80),
    {
      id: 's2',
      x: 120,
      y: 880,
      width: 40,
      height: 20,
      style: 'ledge',
      solidFor: 'runner',
    },
    {
      id: 'foot',
      x: 64,
      y: 800,
      width: 56,
      height: 20,
      style: 'ledge',
      solidFor: 'runner',
    },
    // The board column (stone around the four boards), and the stone leaf
    // over the boards that lifts with the plate.
    block('column', 40, 40, 24, 780),
    {
      id: 'leaf',
      x: 64,
      y: 496,
      width: 6,
      height: 254,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-foot',
    },
    // The roof shelf and the hall shutter every toe-mark line crosses.
    block('es', 104, 440, 296, 20),
    {
      id: 'shutter',
      x: 240,
      y: 900,
      width: 230,
      height: 20,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-foot',
    },
  ],
  switches: [
    {
      id: 'p-foot',
      x: 64,
      y: 800,
      width: 8,
      color: 'amber',
      label: 'Shutter',
      wirePoints: [
        { x: 68, y: 800 },
        { x: 68, y: 910 },
        { x: 240, y: 910 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // Rungs R1–R4 (tops 720, 653, 587, 520) come from the toe-marks at x 365,
  // 432, 498 and 565 (45°: the distance from the boards is the height).
  panels: [
    { id: 'p1', x: 40, y: 700, width: 24, height: 40, stuckTicks: 180 },
    { id: 'p2', x: 40, y: 633, width: 24, height: 40, stuckTicks: 180 },
    { id: 'p3', x: 40, y: 567, width: 24, height: 40, stuckTicks: 180 },
    { id: 'p4', x: 40, y: 500, width: 24, height: 40, stuckTicks: 180 },
  ],
  exit: {
    x: 300,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The boards only take arrows while someone stands on the foot plate, and only you can stand there.',
    '45°: stand as far from the boards as the rung is high. Your echoes fire at a shutter that is still shut.',
    'Each rung lasts 3 s. Step off once the last arrow lands, and climb without stopping.',
  ],
};

/**
 * Releases at 165 and 201 (both echoes), on the plate from 175. Rungs:
 * R1 206, R3 225, R2 252, R4 271, so you step off at 273; R3 binds (it
 * drops at 405).
 */
export const DAILY_011_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Fires the top rungs from T3 and T4',
      actions: [
        { kind: 'runTo', x: 498 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 148 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 565 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 183 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Fires the low rungs from T1 and T2',
      actions: [
        { kind: 'runTo', x: 365 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 148 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 432 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 183 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    // S1, S2, then up through the glass foot onto the plate.
    { kind: 'runTo', x: 220 },
    { kind: 'jumpTo', x: 200 },
    { kind: 'jumpTo', x: 145 },
    { kind: 'runTo', x: 150 },
    { kind: 'jumpTo', x: 150, maxTicks: 10 },
    { kind: 'runTo', x: 79 },
    // Step off after the last rung (R4, tick 271) and climb on short hops.
    { kind: 'waitUntil', tick: 273 },
    { kind: 'jumpTo', x: 90, holdJumpTicks: 13 },
    { kind: 'jumpTo', x: 90, holdJumpTicks: 8 },
    { kind: 'jumpTo', x: 90, holdJumpTicks: 8 },
    { kind: 'jumpTo', x: 90, holdJumpTicks: 8 },
    // Rise clear of the shelf's edge, then onto it and into the exit.
    { kind: 'jumpTo', x: 90, maxTicks: 16 },
    { kind: 'runTo', x: 334 },
  ],
};
