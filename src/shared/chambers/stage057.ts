import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 57 · Grains of Eternity (plans/campaign/stages/stage_057.md), the
 * Hourglass Vault's vault. Four chambers in a clockwise loop: out of the
 * top-left over a sand trench and through plate gate G1, a swing over the
 * top-right sandfall shaft, a drop into the bottom-right press (crusher C
 * never rests; a statue jams it; the slow press C2 is timed), and a swing
 * over the bottom-left sand pit to the Leech's door. The door runs only
 * while T-final runs, and T-final is a slit back in the first chamber.
 *
 * - Echo 2 (recorded first) holds P1 while the others pass G1, steps to
 *   mark M and shoots T-final on schedule, ≈ 10 s after you left.
 * - Echo 1 passes G1, swings the shaft, drops into the press and walks into
 *   the spikes under C during its glow: its statue jams C for good.
 * - You follow echo 1, climb its statue over the spikes, pass C2 on its
 *   up-beat, swing the pit and walk into the door while T-final runs.
 *
 * Built as a normal chamber: the vault unlock (9 Region 3 gold fragments)
 * isn't in the engine.
 *
 * Changes from the doc:
 * - Rings sit at F − 160 (stage 48's measured swing template, doc F − 163):
 *   R-a (1341, 300), R-b (419, 840).
 * - Mark M is where the engine's 45° shot meets the slit: centre 517.
 * - C's head rests at y 740–800 (doc 780–840) so you can climb the statue
 *   and hop off it without your head entering the head's art.
 * - The pit has a stone floor under its spikes (y 1076) so a statue there
 *   rests on something; the chambers are split by a 40 px slab at y 540.
 * - Left out: the sandfalls (cosmetic particle columns), slime decals, the
 *   lamprey-mouth seal and its timer lamp, the Leech's shadow, the wire run
 *   from T-final to the door, and the Great Hourglass crack overlay.
 */
export const STAGE_057: LevelDef = {
  id: 'grains-of-eternity',
  dayLabel: 'Lv 57 • Hourglass Vault (vault)',
  title: 'Grains of Eternity',
  subtitle: 'The last door opens from the first room. Keep its promise.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  hourglassCrackStage: 6,
  width: 1920,
  height: 1080,
  maxClones: 2,
  vaultUnlock: { region: 3, goldFragments: 9 },
  parAttempts: 5,
  parTimeMs: 17000,
  parMoves: 30,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 460),
  platforms: [
    block('ge-ceiling', 0, 0, 1920, 40),
    // TL: the floor either side of the sand trench (x 280–440), T-final's
    // pillar and G1's lintel.
    block('ge-tl-a', 25, 460, 255, 80),
    block('ge-tl-b', 440, 460, 520, 80),
    block('ge-t-pillar', 661, 40, 40, 257),
    block('ge-g1-lintel', 900, 40, 20, 300),
    {
      id: 'ge-g1',
      x: 900,
      y: 340,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-1',
      behavior: 'retract',
    },
    // TR: the floor, the sandfall shaft (x 1200–1500), landing L-TR, the
    // drop hole (x 1660–1700) and the floor past it.
    block('ge-tr-floor', 960, 460, 240, 80),
    block('ge-l-tr', 1500, 500, 160, 40),
    block('ge-tr-right', 1700, 500, 220, 40),
    // The slab between the top and bottom chambers (the hole goes through).
    block('ge-slab-a', 0, 540, 1660, 40),
    block('ge-slab-b', 1700, 540, 220, 40),
    // BR and BL: one floor from the pit's edge (x 560) to the press's end.
    block('ge-low-floor', 560, 1000, 1320, 80),
    block('ge-br-wall', 1880, 580, 40, 420),
    // BL: the sand pit (x 260–560) and the door ledge, 40 px lower.
    block('ge-pit', 260, 1076, 300, 4),
    block('ge-door-ledge', 100, 1040, 160, 40),
  ],
  switches: [
    {
      id: 'p-1',
      x: 600,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 640, y: 470 },
        { x: 640, y: 500 },
        { x: 910, y: 500 },
        { x: 910, y: 460 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'ge-tl-sp', x: 280, y: 540, width: 160, orientation: 'up' },
    { id: 'ge-tr-sp', x: 1200, y: 540, width: 300, orientation: 'up' },
    { id: 'ge-br-sp', x: 1260, y: 1000, width: 160, orientation: 'up' },
    { id: 'ge-bl-sp', x: 260, y: 1076, width: 300, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  rings: [
    { id: 'r-a', x: 1341, y: 300, mount: 'ceiling' },
    { id: 'r-b', x: 419, y: 840, mount: 'ceiling' },
  ],
  crushers: [
    // C never rests: it slams 60 ticks, rises for its 30-tick glow.
    {
      id: 'c',
      x: 1260,
      width: 160,
      topY: 800,
      bottomY: 1000,
      periodTicks: 90,
      firstSlamTick: 15,
      slamTicks: 60,
      telegraphTicks: 30,
    },
    // C2, the slow press: up 90 ticks in every 150.
    {
      id: 'c2',
      x: 1000,
      width: 80,
      topY: 840,
      bottomY: 1000,
      periodTicks: 150,
      firstSlamTick: 0,
      slamTicks: 60,
      telegraphTicks: 30,
    },
  ],
  timerSwitches: [
    {
      id: 't-final',
      x: 661,
      y: 297,
      mount: 'slit',
      slitDir: 'down-left',
      marks: [{ x: 517, y: 460 }],
    },
  ],
  exit: {
    x: 154,
    y: 1040,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t-final'],
    requiresKey: false,
  },
  hints: [
    'The last door is wired to the hourglass in the first room: someone has to shoot it late.',
    'Whoever holds the gate plate is recorded first, and is the one left behind to shoot.',
    'The press never rests. A statue under it jams it: walk an echo into its spikes while it glows.',
    'Hook the ring from the very edge, pump once, let go on the rise.',
  ],
};

/** The stage 48 swing from the edge at `edge`, facing `dir`. */
const swing = (edge: number, dir: 1 | -1): WaypointAction[] => [
  { kind: 'runTo', x: edge + 3 * dir },
  { kind: 'face', dir },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 4 },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 1, dir },
  { kind: 'waitForSwing', dir, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
];

/** From the spawn over the trench, through G1, over the shaft, into the press. */
const TO_THE_PRESS: WaypointAction[] = [
  { kind: 'runTo', x: 270 },
  { kind: 'jumpTo', x: 470 },
  ...swing(1200, 1),
  { kind: 'runTo', x: 1680 },
];

export const STAGE_057_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds the gate plate, then shoots T-final late',
      actions: [
        { kind: 'runTo', x: 270 },
        { kind: 'jumpTo', x: 470 },
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 330 },
        { kind: 'runTo', x: 517 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 820 },
        { kind: 'fire', up: true },
      ],
    },
    {
      roleLabel:
        'Walks into the spikes under the press: the statue that jams it',
      actions: [
        ...TO_THE_PRESS,
        { kind: 'runTo', x: 1450 },
        // C's glow (its head is up): ticks 525–554.
        { kind: 'waitUntil', tick: 527 },
        { kind: 'runTo', x: 1400 },
      ],
    },
  ],
  finalPlayer: [
    ...TO_THE_PRESS,
    { kind: 'runTo', x: 1470 },
    // The statue jams C's next slam (tick 555).
    { kind: 'waitUntil', tick: 556 },
    // Up onto the statue's head, then over the rest of the spikes.
    { kind: 'jumpTo', x: 1434, holdJumpTicks: 10 },
    { kind: 'jumpTo', x: 1230 },
    { kind: 'runTo', x: 1100 },
    { kind: 'waitUntil', tick: 660 },
    ...swing(560, -1),
    { kind: 'runTo', x: 154 },
  ],
};
