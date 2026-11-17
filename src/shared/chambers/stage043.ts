import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 43 · Pulley Works (plans/campaign/stages/stage_043.md). The hoist
 * hall before the Gaoler's arena: three rigs that must hold at once, one
 * chain each. Echo 1 throws over wheel W1 from the gallery's end, reels
 * portcullis G1 up and ties it at Q1. Echo 2 hooks counterweight CW from
 * its band, reels it down its rail onto plate P2 (raising G2 and running
 * out slag bridge B2) and ties it at Q2. You keep your own chain for the
 * last rig: over wheel W3 from step S3, hoist shackle crate C3 into its
 * brass band, tie it at Q3, and climb crate → exit ledge.
 *
 * Engine pieces: `pulleys.ts` (wheels, gate and crate loads, gates lifted
 * by a counterweight, counterweights weighing plates).
 *
 * Changes from the doc:
 * - Posts Q1 and Q3 stand beside the throw spots (Q1 x 470, doc 458; Q3
 *   x 1578, doc 1556): a tie reaches 24 px from the hand, and the doc's
 *   posts are 36 and 30 px from its throw spots.
 * - W3's throw spot is hand x ≈ 1597 (doc box 1572–1600, hand 1586): from
 *   there the rig is 103 + 92 = 195 px; from the doc's spot it is 111 + 92
 *   = 203, longer than the chain.
 * - CW rests 20 px lower (box y 240–280, doc 220–260) and drops 140 px to
 *   P2. A hook measures its reach to a counterweight's centre: from the
 *   floor no 45° throw reaches the doc's resting weight. Its band is now
 *   hand x 959–999 (doc front 942–982). G2 still clears fully.
 * - A smelter hood hangs over the slag channel (x 1360–1440, down to
 *   y 376): a running jump carries ≈ 245 px, so without it the 200 px
 *   channel is jumpable and B2 means nothing. On the bridge you walk under
 *   it with 6 px to spare; any jump hits it.
 * - The arena gate is wired to P2 (doc: no switches). Otherwise CW only
 *   has to hold while you cross B2: echo 1, done with G1, walks to Q2 and
 *   unties your CW knot once you're over, your chain comes home for the
 *   hoist, and one echo clears the hall. Wired, CW and the hoist must hold
 *   together at the end, and G1's chain can't be freed from its side.
 * - The optional counterweight ride (CW-s), its loft and the gold fragment
 *   are left out (no gold fragments in the engine).
 */
export const STAGE_043: LevelDef = {
  id: 'pulley-works',
  dayLabel: 'Lv 43 • Foundry',
  title: 'Pulley Works',
  subtitle: 'Three rigs. Three chains. Count them.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 13000,
  parMoves: 22,
  echoVault: false,
  teaches: ['pulley', 'counterweight'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the hoist gallery over the corridor; G1 under its lintel.
    block('pw-corridor-1', 25, 420, 1225),
    ledge('pw-step', 25, 340, 95),
    block('pw-gallery', 120, 260, 400, 20),
    block('pw-loft', 760, 220, 100, 20),
    block('pw-lintel-1', 556, 40, 20, 260),
    // Screen 2: G2's lintel, the slag channel and its hood, step S3, the
    // hoist floor and the exit ledge.
    block('pw-lintel-2', 1250, 40, 20, 260),
    block('pw-floor-2', 1270, 420, 30),
    block('pw-hood', 1360, 40, 80, 336),
    {
      id: 'pw-b2',
      x: 1300,
      y: 420,
      width: 200,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p-2',
      behavior: 'extend',
    },
    block('pw-floor-3', 1500, 420, 40),
    block('pw-step-s3', 1540, 380, 80),
    block('pw-hoist-floor', 1620, 420, 90),
    block('pw-ledge-e', 1710, 260, 185),
  ],
  switches: [
    {
      id: 'p-2',
      x: 1080,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Counterweight plate',
      wirePoints: [
        { x: 1100, y: 430 },
        { x: 1100, y: 470 },
        { x: 1834, y: 470 },
        { x: 1834, y: 260 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c3', x: 1650, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  posts: [
    { id: 'q1', x: 470, y: 260 },
    { id: 'q2', x: 1048, y: 420 },
    { id: 'q3', x: 1578, y: 380 },
  ],
  pulleys: [
    {
      id: 'w1',
      x: 552,
      y: 194,
      load: { kind: 'gate', id: 'g1', ring: { x: 552, y: 300 } },
    },
    {
      id: 'w3',
      x: 1670,
      y: 288,
      load: { kind: 'crate', id: 'c3' },
      mark: { top: 360, bottom: 400 },
    },
  ],
  gates: [
    { id: 'g1', x: 556, y: 300, width: 20, height: 120, liftedBy: 'w1' },
    { id: 'g2', x: 1250, y: 300, width: 20, height: 120, liftedBy: 'cw' },
  ],
  counterweights: [
    {
      id: 'cw',
      x: 1100,
      top: 260,
      bottom: 400,
      rest: 260,
      returnSpeed: 120,
      pulleys: [
        { x: 1100, y: 60 },
        { x: 1260, y: 60 },
      ],
    },
    {
      id: 'cw-s',
      x: 720,
      top: 220,
      // Pulled down it sits on the floor (box 380–420, the doc's): one
      // tile higher, it rises too fast after release to be jumped onto.
      bottom: 400,
      rest: 220,
      returnSpeed: 120,
    },
  ],
  goldFragment: { x: 810, y: 196 },
  exit: {
    x: 1800,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-2'],
    requiresKey: false,
  },
  hints: [
    'Throw at the wheel, not the gate: the hook wraps over and catches the ring.',
    'Tie every rig before you walk away. A held pulley sinks as you move.',
    'Three rigs must hold at once, and you need your own chain for the last.',
  ],
};

export const STAGE_043_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Hoists portcullis G1 over its wheel and ties it at Q1',
      actions: [
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 200 },
        { kind: 'runTo', x: 488 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Pulls counterweight CW onto its plate and ties it at Q2',
      actions: [
        { kind: 'runTo', x: 530 },
        { kind: 'waitForGate', id: 'g1' },
        { kind: 'runTo', x: 985 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 53 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 530 },
    { kind: 'waitForGate', id: 'g1' },
    { kind: 'runTo', x: 1060 },
    { kind: 'waitForSwitch', switchId: 'p-2' },
    { kind: 'jumpTo', x: 1140 },
    { kind: 'runTo', x: 1520 },
    { kind: 'jumpTo', x: 1597 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 10 },
    { kind: 'chain', action: 'tie' },
    { kind: 'jumpTo', x: 1670 },
    { kind: 'jumpTo', x: 1760 },
    { kind: 'runTo', x: 1834, maxTicks: 200 },
    { kind: 'wait', ticks: 20 },
  ],
};
