import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 19 · Drop the Bridge (plans/campaign/stages/stage_019.md). On the
 * terrace, W-teach fires a gargoyle high overhead: its arrow cuts the
 * terrace bridge's rope and the bridge falls across the gap. The great
 * bridge over the Star Well is cut the same way, but its wire is at the end
 * of a tunnel under the far cliff, reachable only by a leap down onto the
 * lip that nobody climbs back from. The echo makes the leap and trips the
 * wire; you wait at the edge and cross once the deck is down.
 */
export const STAGE_019: LevelDef = {
  id: 'drop-the-bridge',
  dayLabel: 'Lv 19 • Star Well',
  title: 'Drop the Bridge',
  subtitle: 'The only way to the wire is a leap nobody climbs back from.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 1920,
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 14000,
  parMoves: 12,
  echoVault: false,
  teaches: [],
  spawn: spawnOn(60, 340),
  platforms: [
    block('db-wall-l', 0, 0, 25, 340),
    // The terrace: floor A, the teaching gap (260 px: a coyote jump over
    // the doc's 240 px just made it), floor B.
    block('db-floor-a', 25, 340, 395),
    block('db-floor-b', 680, 340, 440),
    ledge('db-perch', 620, 180, 80),
    ledge('db-balcony', 920, 260, 120),
    // The Star Well (x 1120–1400, bottomless), the lip and the tunnel under
    // the far cliff (60 px tall, a dead end).
    block('db-lip', 1320, 500, 80),
    block('db-tunnel-floor', 1400, 500, 360),
    block('db-far-floor', 1400, 340, 360, 100),
    block('db-end', 1760, 340, 160),
    block('db-pillar', 1720, 0, 40, 200),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  tripwires: [
    { id: 'w-teach', x1: 200, x2: 240, y: 330, trapIds: ['g-teach'] },
    { id: 'w-tunnel', x1: 1700, x2: 1740, y: 490, trapIds: ['g-rope'] },
  ],
  arrowTraps: [
    { id: 'g-teach', x: 45, y: 140, dir: 1 },
    { id: 'g-rope', x: 1715, y: 100, dir: -1 },
  ],
  drawbridges: [
    {
      id: 'db-teach',
      hingeX: 420,
      y: 340,
      length: 260,
      side: 1,
      anchor: { x: 340, y: 170 },
    },
    {
      id: 'db-secret',
      hingeX: 920,
      y: 260,
      length: 240,
      side: -1,
      anchor: { x: 1020, y: 200 },
    },
    {
      id: 'db-main',
      hingeX: 1400,
      y: 340,
      length: 280,
      side: -1,
      anchor: { x: 1520, y: 130 },
    },
  ],
  exit: {
    x: 1800,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An arrow that crosses a bridge’s rope cuts it, and the bridge falls.',
    'The tunnel wire drops the great bridge, but whoever leaps down to it stays down there.',
    'Let your echo make the leap. Wait at the edge until the deck is down.',
  ],
};

export const STAGE_019_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Drops the terrace bridge, leaps down onto the lip and walks the
      // tunnel into its wire (stranding itself).
      roleLabel: 'Leaps into the tunnel',
      actions: [
        { kind: 'runTo', x: 240 },
        { kind: 'waitForDrawbridge', id: 'db-teach' },
        { kind: 'runTo', x: 1100 },
        { kind: 'jumpTo', x: 1340 },
        { kind: 'runTo', x: 1720 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 240 },
    { kind: 'waitForDrawbridge', id: 'db-teach' },
    { kind: 'runTo', x: 1100 },
    { kind: 'waitForDrawbridge', id: 'db-main' },
    { kind: 'runTo', x: 1810, maxTicks: 400 },
  ],
};
