import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 50 · The Lightning Organ (plans/campaign/stages/stage_050.md), the
 * Belfry vault. Two storm cannons keep the beat. Echo 1 ties S_A → R_A
 * across C1's lane: each bolt sounds pipe-bridge B1 for 2 s. Echo 2 swings
 * shaft 1 onto B1 while it sounds and ties S_B → R_B across C2's lane (B2).
 * You swing both shafts (each onto its bridge while it sounds; a bolt
 * charges your swinging chain and the chime bat that touches it drops),
 * tie the console node N_C → S_C, and step through the console door on
 * the chord, when both pipes sound at once.
 *
 * Built as a normal chamber: the vault unlock (4 Region 3 gold fragments)
 * isn't in the engine.
 *
 * Changes from the doc:
 * - The beat counts bolt flight (4 px a tick). C1's bolt reaches R_A's
 *   chain 67 ticks after it fires, C2's reaches R_B's 18 ticks after, so C2
 *   fires at tick 109 (doc: 60). Pipe A sounds on ticks 67–187 of each
 *   180, pipe B on 127–247, and the chord is 127–187 (1 s, as in the doc).
 * - The door is `controlledBySwitchId: 'chord'`, with every socket's
 *   `targets: ['chord']` (the AND of the three): no `switchGroups`.
 * - Rings W1 and W2 sit at F − 160 (stage 48's measured template). The
 *   swing is "lift off, pump once, release at 30°". It lands 306–347 px
 *   out, on the bridge, and no swing reaches F2 or F3 without its bridge
 *   (brute-forced).
 * - C2's ceiling mount sits over the cannon's body (x 1068–1088; doc
 *   1100–1120).
 * - No glow-and-fade on the pipe-bridges and no organ notes (the sockets
 *   draw their charge ring).
 */
export const STAGE_050: LevelDef = {
  id: 'the-lightning-organ',
  dayLabel: 'Lv 50 • Vault • Belfry',
  title: 'The Lightning Organ',
  subtitle: 'Every pipe is a circuit. The cannons keep the beat.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  vaultUnlock: { region: 3, goldFragments: 4 },
  parAttempts: 6,
  parTimeMs: 20000,
  parMoves: 30,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('lo-ceiling', 25, 0, 1870, 40),
    // Screen 1: F1 under C1's lane, shaft 1, pipe-bridge B1, F2.
    block('lo-f1', 25, 420, 335),
    block('lo-far-wall-1', 940, 280, 20, 40),
    {
      id: 'lo-b1',
      x: 660,
      y: 460,
      width: 120,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 's-a',
      behavior: 'extend',
    },
    block('lo-f2', 780, 460, 320),
    // Screen 2: C2 hangs from the ceiling over F2's end; shaft 2, B2, F3.
    block('lo-c2-mount', 1068, 40, 20, 300),
    block('lo-far-wall-2', 1700, 320, 20, 40),
    {
      id: 'lo-b2',
      x: 1400,
      y: 500,
      width: 120,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 's-b',
      behavior: 'extend',
    },
    block('lo-f3', 1520, 500, 375),
    {
      id: 'lo-console-door',
      x: 1800,
      y: 380,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'chord',
      behavior: 'retract',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  cannons: [
    { id: 'c1', x: 25, y: 300, dir: 1, periodTicks: 180 },
    { id: 'c2', x: 1100, y: 340, dir: 1, periodTicks: 180, offsetTicks: 109 },
  ],
  sockets: [
    { id: 's-a', x: 180, y: 416, targets: ['chord'] },
    { id: 's-b', x: 1060, y: 456, targets: ['chord'] },
    { id: 's-c', x: 1700, y: 496, targets: ['chord'] },
  ],
  rings: [
    { id: 'r-a', x: 314, y: 278, mount: 'ceiling' },
    { id: 'w1', x: 501, y: 260, mount: 'ceiling' },
    { id: 'r-b', x: 1194, y: 318, mount: 'ceiling' },
    { id: 'w2', x: 1241, y: 300, mount: 'ceiling' },
  ],
  arcNodes: [{ id: 'n-c', x: 1600, y: 488, r: 12, lug: { x: 1616, y: 492 } }],
  bats: [{ id: 'bat', minX: 1180, maxX: 1380, y: 400, startX: 1180, dir: 1 }],
  exit: {
    x: 1862,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Tie a socket to a ring across a cannon’s lane: each bolt charges the chain and its pipe-bridge sounds for 2 s.',
    'Let go of the swing on the forward rise while the bridge below is glowing.',
    'Your chain must stay free for both swings and the console node. The two pipes are your echoes’.',
    'The console door opens on the chord: both pipes sounding at once.',
  ],
};

/** A template swing from the landing edge at `edge`. */
const swing = (edge: number): WaypointAction[] => [
  { kind: 'runTo', x: edge + 3 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 4 },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
];

export const STAGE_050_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties S_A → R_A across C1’s lane: pipe A',
      actions: [
        { kind: 'runTo', x: 182 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Swings onto B1, ties S_B → R_B across C2’s lane: pipe B',
      actions: [
        ...swing(360),
        { kind: 'runTo', x: 1062 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    ...swing(360),
    { kind: 'runTo', x: 1103 },
    // Hook W2 just after C2 fires: its bolt charges your swinging chain.
    { kind: 'waitUntil', tick: 294 },
    ...swing(1100),
    { kind: 'runTo', x: 1545 },
    { kind: 'jumpTo', x: 1650 },
    { kind: 'runTo', x: 1700 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 1780 },
    { kind: 'waitForSwitch', switchId: 'chord', maxTicks: 400 },
    { kind: 'runTo', x: 1862 },
  ],
};
