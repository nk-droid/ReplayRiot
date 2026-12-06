import { iceFloor } from '../ice';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Every floor's top. */
const FLOOR = 420;

/**
 * Stage 115 · Frostbite (plans/campaign/stages/stage_115.md). Ferals on
 * ice: a feral runs at ice speed like everyone (`ice.ts`) and can't brake,
 * so at a gap it decides at the lip and hops one ≤ 120 px or slides into
 * anything wider (`feral.ts` `feralIceBrink`).
 *
 * - Echo 1, the lever-keeper, waits at the spawn, hops into the crimson
 *   alcove (F1), walks east through L1 (G1 opens at 3.7 s) and stops: 60
 *   ticks in the static turn it feral, and every clean body is east of it.
 * - Echo 2, the bait, Heavy-shoots TM1 off the rink into the pit, jumps
 *   the pit, waits behind you at G1, then runs for the pen and drops in
 *   onto `pW`. The feral hops the pit, follows, can't brake at the pen's
 *   lip, slides in and bites it: two ferals on the weight-2 plate.
 * - You go through G1 first, up the stair and along the landing to G2,
 *   always farther from the feral than echo 2, and leave when G2 rises.
 *
 * Changes from the doc:
 * - The east floor has a way back up: one-way steps through the landing at
 *   x 1680–1740 (y 370 and 300). The doc's secret hauls you out of the pen
 *   east, onto the floor under the landing's roof, where nothing led up.
 * - G1 and G2 are sealed to the top of the world (`fb-gw`, `fb-g2w`): an
 *   Echo Vault off the rink cleared G1's ceiling block and dropped past the
 *   gate, and one off the landing cleared G2 (120 px) with `pW` empty.
 * - `pW` is a feral plate (`feralOnly`, `enemyWeight: 'none'`): only feral
 *   echoes weigh it. With a clean lever flip (an echo crossing F1 in 56
 *   ticks, or you, immune), two plain echoes on it cleared in 8.1 s and
 *   9.3 s with no feral at all; a chained tick mite was a body too.
 * - TM1 has no patrol bounds (the engine has none): it walks the whole
 *   floor west of the pit. Echo 1 never meets it: it turns at the pit at
 *   1.5 s and is still on the rink when echo 1's recording ends.
 * - G1 is `extend` on L1: a lever's circuit is on while armed right, so
 *   G1 is shut until a body walks east through L1.
 * - The stone under G1 starts at x 880 (doc 900) so the gate stands on it.
 * - Echo 1 stands at x 36 before its hop: from the spawn (x 60) the 80 px
 *   hop met LF's underside.
 */
export const STAGE_115: LevelDef = {
  id: 'frostbite',
  dayLabel: 'Lv 115 • Frozen Spire',
  title: 'Frostbite',
  subtitle: 'On ice, a hunter cannot stop.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 18000,
  parMoves: 20,
  // No paradox snags (`corruption` unset): the feral field is the room's
  // corruption, and no echo on the route drifts off its recording (the
  // run plays the same with snags on).
  echoVault: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, FLOOR),
  platforms: [
    block('fb-wl', 0, 0, 25),
    block('fb-s1', 25, FLOOR, 175),
    iceFloor('fb-i1', 200, FLOOR, 400),
    iceFloor('fb-i2', 720, FLOOR, 160),
    block('fb-gc', 720, 220, 180, 20),
    block('fb-gw', 880, 0, 20, 220),
    {
      id: 'g1',
      x: 880,
      y: 240,
      width: 20,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 'l1',
      behavior: 'extend',
      skin: 'portcullis',
    },
    block('fb-s2', 880, FLOOR, 220),
    iceFloor('fb-i3', 1100, FLOOR, 240),
    block('fb-pen', 1340, 530, 160, 10),
    iceFloor('fb-i4', 1500, FLOOR, 200),
    block('fb-s3', 1700, FLOOR, 220),
    block('fb-lf', 100, 340, 180, 20),
    { id: 'fb-st1', x: 1100, y: 360, width: 80, height: 24, style: 'ledge' },
    { id: 'fb-st2', x: 1180, y: 300, width: 60, height: 24, style: 'ledge' },
    block('fb-up', 1240, 300, 440, 40),
    block('fb-up2', 1740, 300, 180, 40),
    { id: 'fb-st3', x: 1680, y: 370, width: 60, height: 24, style: 'ledge' },
    { id: 'fb-st4', x: 1680, y: 300, width: 60, height: 24, style: 'ledge' },
    block('fb-g2w', 1800, 0, 20, 180),
    {
      id: 'g2',
      x: 1800,
      y: 180,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'pw',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  levers: [{ id: 'l1', x: 260, y: 340, state: 'right', targets: ['g1'] }],
  riftFields: [
    {
      id: 'f1',
      rect: { x: 100, y: 220, w: 180, h: 120 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 100, y: 220 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  switches: [
    {
      id: 'pw',
      x: 1340,
      y: 530,
      width: 160,
      color: 'amber',
      label: 'Pen',
      weight: 2,
      feralOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 1500, y: 530 },
        { x: 1500, y: 340 },
        { x: 1810, y: 340 },
        { x: 1810, y: 300 },
      ],
    },
  ],
  mites: [{ id: 'tm1', x: 450, y: FLOOR }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1352, y: 506 },
  exit: {
    x: 1840,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Heavy Arrows knock things back. On ice, they keep going.',
    'A feral hunts the nearest clean body. On ice it cannot stop.',
    'Bait the pen with an echo, and stay farther from the feral than it.',
  ],
};

/** The tick echo 1 throws L1 and G1 opens. */
const FLIP = 220;

export const STAGE_115_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Throws L1 in the crimson alcove and turns feral',
      actions: [
        { kind: 'runTo', x: 48 },
        { kind: 'waitUntil', tick: 160 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 264 },
      ],
    },
    {
      roleLabel: 'Knocks TM1 into the pit, then baits the feral into the pen',
      actions: [
        { kind: 'fire', arrow: 'heavy' },
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'waitUntil', tick: FLIP },
        { kind: 'runTo', x: 1410 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 560 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 866 },
    { kind: 'waitUntil', tick: FLIP },
    { kind: 'runTo', x: 1070 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'jumpTo', x: 1220 },
    { kind: 'runTo', x: 1786, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'pw', maxTicks: 600 },
    { kind: 'runTo', x: 1860 },
  ],
};
