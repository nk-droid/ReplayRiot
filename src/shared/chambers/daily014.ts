import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 14 · Gargoyle Court (plans/daily/challenges/daily_014.md), the
 * Volley capstone. Three courts, and every gargoyle arrow does a job.
 *
 * - Rung Court: mite M1 walks into W1 every 161 ticks, and G1–G3's arrows
 *   stick in panel P1 as the ladder's three rungs. In the engine an arrow
 *   can't hit someone standing on a rung at its own height, so a volley
 *   only shoots climbers mid-hop. 180-tick rungs overlap the next volley's,
 *   so the ladder stays up once built. The climb is timed between volleys.
 * - Rope Court: R2 is shielded from the west. Cut weight W3's rope from the
 *   walkway; W3 drops onto plate PG (the gate opens for good) and clears
 *   G4's line, so G4's next arrow (M4 trips W4) cuts R2. Hop M4 and W3.
 * - Bat Court: each bat wire sits in a spike bed. Echo 1 walks into W5 on
 *   the tick and G5's arrow drops B5 onto L1. Echo 2 jumps W5 and walks into
 *   W6 on the tick, and G6 drops B6 onto L2. Both echoes turn to stone in
 *   their wires. You climb floor, L1, B5, L2, B6, light TX from B6's back
 *   and go up to the exit.
 *
 * Each body carries one arrow and spent arrows stay lost. Echo 1's arrow
 * cuts R3, yours lights TX, and echo 2's is spare. With spare arrows you
 * could shoot the bats yourself and skip the echoes.
 *
 * The Bat Court needs the doc's proposed rule that a trap arrow stuns a
 * chime bat it hits. The engine applies it to mites only, so on the
 * current engine G5's and G6's arrows fly through the bats.
 */
export const DAILY_014: LevelDef = {
  id: 'daily-014-gargoyle-court',
  dayLabel: 'Daily 75 • Volley',
  title: 'Gargoyle Court',
  subtitle: 'Borrow their arrows.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 32000,
  parMoves: 44,
  echoVault: false,
  quiver: { stun: 1, resonance: 0, recover: false },
  spawn: spawnOn(520, 440),
  platforms: [
    // The ceiling opens over the exit door: its arch reaches above the shelf.
    block('ceiling', 0, 0, 2720, 40),
    block('ceiling-e', 2840, 0, 40, 40),
    // Screen 1: the Rung Court. The kerbs keep M1 to centres 120–360.
    block('wall-w', 0, 40, 40, 500),
    block('floor1', 40, 440, 840),
    block('k1', 88, 424, 20, 16),
    block('k2', 372, 424, 20, 16),
    // Stone behind P1 seals the court (the panel catches arrows first).
    block('p1-back', 880, 140, 24),
    block('wk', 880, 120, 320, 20),
    // Screen 2: the Rope Court. The west bank is reached by dropping off WK.
    block('west', 904, 440, 496),
    // The shield block: any arrow from the west at R2's heights snaps here.
    block('shield', 1600, 140, 20, 71),
    block('east', 1640, 440, 240),
    block('k3', 1640, 424, 16, 16),
    {
      id: 'gt',
      x: 1880,
      y: 300,
      width: 20,
      height: 140,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'pg',
    },
    block('lintel', 1880, 40, 40, 260),
    // Screen 3: the Bat Court.
    block('floor3', 1880, 440, 1000),
    ledge('l1', 2280, 360, 100),
    ledge('l2', 2360, 240, 100),
    block('es', 2460, 120, 420, 12),
  ],
  switches: [
    {
      id: 'pg',
      x: 1740,
      y: 440,
      width: 40,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 1760, y: 440 },
        { x: 1760, y: 452 },
        { x: 1890, y: 452 },
        { x: 1890, y: 440 },
      ],
    },
  ],
  lasers: [],
  // Whoever trips a bat wire stands in spikes: only an echo can (it turns
  // to stone there and holds the wire).
  spikes: [
    { id: 'sp5', x: 1956, y: 440, width: 48, orientation: 'up' },
    { id: 'sp6', x: 2696, y: 440, width: 48, orientation: 'up' },
  ],
  crates: [
    // Hanging weight W3 in G4's line; rope R3 is the only rope a level shot
    // from the walkway (y 101) crosses.
    {
      id: 'w3',
      x: 1740,
      y: 140,
      size: 40,
      rope: [
        { x: 1760, y: 140 },
        { x: 1760, y: 60 },
      ],
    },
  ],
  sentinels: [],
  key: null,
  tripwires: [
    { id: 'w1', x1: 220, x2: 260, y: 430, trapIds: ['g1', 'g2', 'g3'] },
    { id: 'w4', x1: 1680, x2: 1720, y: 430, trapIds: ['g4'] },
    { id: 'w5', x1: 1960, x2: 2000, y: 430, trapIds: ['g5'] },
    { id: 'w6', x1: 2700, x2: 2740, y: 430, trapIds: ['g6'] },
  ],
  arrowTraps: [
    { id: 'g1', x: 45, y: 360, dir: 1 },
    { id: 'g2', x: 45, y: 280, dir: 1 },
    { id: 'g3', x: 45, y: 200, dir: 1 },
    { id: 'g4', x: 1875, y: 160, dir: -1 },
    // G5 and G6 fire along the bats' band centres.
    { id: 'g5', x: 2870, y: 306, dir: -1 },
    { id: 'g6', x: 2870, y: 186, dir: -1 },
  ],
  panels: [
    { id: 'p1', x: 880, y: 120, width: 24, height: 320, stuckTicks: 180 },
  ],
  drawbridges: [
    {
      id: 'd2',
      hingeX: 1640,
      y: 440,
      length: 240,
      side: -1,
      anchor: { x: 1700, y: 150 },
    },
  ],
  mites: [
    { id: 'm1', x: 120, y: 440, dir: 1 },
    { id: 'm4', x: 1860, y: 440, dir: -1 },
  ],
  // The doc's flights, 390 ticks earlier (startX/dir/phase at its tick 390),
  // so the bat climb follows the crossing without a long wait.
  bats: [
    {
      id: 'b5',
      minX: 2220,
      maxX: 2500,
      y: 306,
      startX: 2371,
      dir: 1,
      phaseDeg: 240,
    },
    {
      id: 'b6',
      minX: 2300,
      maxX: 2580,
      y: 186,
      startX: 2492,
      dir: -1,
      phaseDeg: 80,
    },
  ],
  // Level line y 201: an archer standing on B6.
  targets: [{ id: 'tx', x: 1925, y: 201, ticks: 240 }],
  exit: {
    x: 2780,
    y: 120,
    width: 68,
    height: 86,
    requiredSwitchIds: ['tx'],
    requiresKey: false,
  },
  hints: [
    'The gargoyles build your ladder. Their arrows only hit you mid-hop.',
    'Cut the weight, not the bridge. The gargoyle does the rest.',
    'A spiked wire takes whoever trips it: send an echo in on the tick, and jump the rest.',
    'Light the bullseye from the second bat’s back, then go.',
  ],
};

/** Climb V2's rungs (they stick at 339), starting at `start`. */
const climb = (start: number): WaypointAction[] => [
  { kind: 'runTo', x: 860 },
  { kind: 'waitUntil', tick: start },
  { kind: 'jumpTo', x: 860 },
  { kind: 'jumpTo', x: 860 },
  { kind: 'jumpTo', x: 860 },
  { kind: 'jumpTo', x: 900 },
];

/** Drop to the west bank, cross D2 once it's down, hop M4 and W3. */
const cross: WaypointAction[] = [
  { kind: 'runTo', x: 1380 },
  { kind: 'waitForDrawbridge', id: 'd2' },
  { kind: 'runTo', x: 1615 },
  { kind: 'jumpTo', x: 1800 },
];

/** Through the gate and over W5's spike bed. */
const jumpW5: WaypointAction[] = [
  { kind: 'runTo', x: 1925 },
  { kind: 'jumpTo', x: 2040 },
];

/**
 * Windows (waitUntil; the wire is entered 3 ticks later): echo 1 1024–1045
 * (B5 hit 1105–1117, lands on L1), echo 2 1080–1094 (B6 hit 1145–1157,
 * lands on L2). Your bat climb starts in 1089–1219; your ladder climb in
 * 333–405.
 */
export const DAILY_014_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Cuts the weight’s rope from the walkway, then trips W5 on the tick',
      actions: [
        ...climb(345),
        { kind: 'runTo', x: 1060 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...cross,
        { kind: 'runTo', x: 1938 },
        { kind: 'waitUntil', tick: 1032 },
        { kind: 'runTo', x: 1990 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Jumps W5, trips W6 on the tick',
      actions: [
        ...climb(350),
        ...cross,
        ...jumpW5,
        { kind: 'runTo', x: 2680, maxTicks: 400 },
        { kind: 'waitUntil', tick: 1086 },
        { kind: 'runTo', x: 2730 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    ...climb(355),
    ...cross,
    ...jumpW5,
    { kind: 'runTo', x: 2265, maxTicks: 400 },
    // Floor, L1, B5, L2, B6.
    { kind: 'waitUntil', tick: 1112 },
    { kind: 'jumpTo', x: 2300, holdJumpTicks: 12 },
    { kind: 'jumpTo', x: 2339, holdJumpTicks: 1 },
    { kind: 'jumpTo', x: 2390 },
    { kind: 'jumpTo', x: 2440, holdJumpTicks: 1 },
    // Light TX, then straight up and onto the shelf.
    { kind: 'face', dir: -1 },
    { kind: 'fire' },
    { kind: 'jumpTo', x: 2420, maxTicks: 22 },
    { kind: 'runTo', x: 2500 },
    { kind: 'runTo', x: 2790, maxTicks: 400 },
  ],
};
