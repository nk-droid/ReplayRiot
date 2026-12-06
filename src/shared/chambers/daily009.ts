import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 9 · Rope Trick (plans/daily/challenges/daily_009.md). Two echoes,
 * a bow with two arrows, no racks.
 *
 * The yard: echo 1 cuts the drawbridge rope with a 45° shot through the
 * gate's arrow slot and latches TC; echo 2 latches TA and TB. You cross with
 * both arrows.
 *
 * The rigging loft: four ropes behind a slit screen, one per lane (stand
 * heights or jump-shots). Each lane's arrow cuts its rope, sticks in the
 * board behind it, and 1 s later drops through a chute in the rafter floor
 * into the well below. It lands on a bridge only if the cut before it
 * dropped one there. Under the rafters the wells are too wide to hop, so
 * the way to the exit chamber needs all three bridges:
 * - lane 3 drops bridge 3; its arrow (the price) is lost in well 3;
 * - lane 4 drops bridge 4 (the way in); its arrow lands on bridge 3: fetch it;
 * - lane 5 drops the counterweight onto the exit plate in the rigging; its
 *   arrow lands on bridge 4: fetch it;
 * - lane 2 drops bridge 2; its arrow snaps on the exit chamber's wall.
 */
export const DAILY_009: LevelDef = {
  id: 'daily-009-rope-trick',
  dayLabel: 'Daily 42 • Volley',
  title: 'Rope Trick',
  subtitle: 'Four ropes. Two arrows. One comes home.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 24000,
  parMoves: 40,
  echoVault: false,
  quiver: { stun: 2, resonance: 0 },
  spawn: spawnOn(80, 400),
  platforms: [
    block('ceiling', 0, 0, 1920, 40),
    // Screen 1: the yard, the chasm (D1 falls across it) and the gate over
    // it. The gate reaches the ceiling and stops 60 px above the bridge,
    // so the chasm can't be jumped; its slot passes only the 45° shot from
    // toe-mark Y1 (x 300).
    block('f0', 40, 400, 320),
    block('gate-top', 400, 40, 20, 213),
    block('gate-low', 400, 289, 20, 51),
    block('f1', 520, 400, 440),
    block('loft-wall', 960, 40, 40, 300),
    {
      id: 'bar-a',
      x: 960,
      y: 340,
      width: 12,
      height: 60,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'ta',
    },
    {
      id: 'bar-b',
      x: 974,
      y: 340,
      width: 12,
      height: 60,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'tb',
    },
    {
      id: 'bar-c',
      x: 988,
      y: 340,
      width: 12,
      height: 60,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'tc',
    },
    // Screen 2: the loft floor and the stand tower.
    block('loft-floor', 1000, 400, 310),
    ledge('s5', 1060, 329, 80),
    ledge('s4', 1140, 269, 80),
    ledge('s3', 1060, 209, 80),
    ledge('s2', 1140, 149, 80),
    // The slit screen: four 20 px slits centred on the lanes (y 130, 190,
    // 250, 310); you walk under it into the well gallery.
    block('slit-a', 1270, 40, 20, 80),
    block('slit-b', 1270, 140, 20, 40),
    block('slit-c', 1270, 200, 20, 40),
    block('slit-d', 1270, 260, 20, 40),
    block('slit-e', 1270, 320, 20, 36),
    // The rafter floor between the rigging (boards, ropes, the counterweight)
    // and the well gallery under it, with a drop chute under each board.
    block('rafter-a', 1290, 330, 48, 26),
    block('rafter-b', 1342, 330, 156, 26),
    block('rafter-c', 1502, 330, 136, 26),
    block('rafter-d', 1642, 330, 118, 26),
    // The well gallery: G5, G4, G3 (bottomless, 100 px) between strips.
    block('s1-strip', 1410, 400, 40),
    block('s2-strip', 1550, 400, 40),
    block('exit-floor', 1690, 400, 190),
    // The exit chamber beyond the wells.
    block('exit-wall', 1760, 40, 20, 316),
    block('wall-e', 1880, 0, 40, 540),
  ],
  switches: [
    {
      id: 'px',
      x: 1300,
      y: 330,
      width: 20,
      color: 'amber',
      label: 'Exit',
      wirePoints: [
        { x: 1310, y: 330 },
        { x: 1310, y: 345 },
        { x: 1770, y: 345 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    // Counterweight W5 hangs in the rigging between lanes 4 and 5, over the
    // exit plate on the rafter floor. Rope R5 runs over a pulley and down
    // to a cleat, crossing lane 5 only.
    {
      id: 'w5',
      x: 1300,
      y: 266,
      size: 20,
      rope: [
        { x: 1310, y: 266 },
        { x: 1335, y: 266 },
        { x: 1335, y: 329 },
      ],
    },
  ],
  sentinels: [],
  key: null,
  drawbridges: [
    // D1 over the chasm; D4, D3, D2 stand on the gallery strips and fall
    // left across wells G5, G4, G3. Their ropes rise right (dx = dy / 4) and
    // each meets only its own lane before that lane's board.
    {
      id: 'd1',
      hingeX: 520,
      y: 400,
      length: 160,
      side: -1,
      anchor: { x: 440, y: 120 },
    },
    {
      id: 'd4',
      hingeX: 1410,
      y: 400,
      length: 100,
      side: -1,
      anchor: { x: 1435.25, y: 210 },
    },
    {
      id: 'd3',
      hingeX: 1550,
      y: 400,
      length: 100,
      side: -1,
      anchor: { x: 1590.25, y: 150 },
    },
    {
      id: 'd2',
      hingeX: 1690,
      y: 400,
      length: 100,
      side: -1,
      anchor: { x: 1745.25, y: 90 },
    },
  ],
  // Boards P5, P4, P3 over wells G5, G4, G3 (lane 2 has none: its arrow
  // snaps on the exit chamber's wall).
  panels: [
    { id: 'p5', x: 1360, y: 290, width: 24, height: 40, stuckTicks: 60 },
    { id: 'p4', x: 1520, y: 230, width: 24, height: 40, stuckTicks: 60 },
    { id: 'p3', x: 1660, y: 170, width: 24, height: 40, stuckTicks: 60 },
  ],
  targets: [
    { id: 'ta', x: 945, y: 141, ticks: 0, latch: true },
    { id: 'tb', x: 945, y: 201, ticks: 0, latch: true },
    { id: 'tc', x: 945, y: 261, ticks: 0, latch: true },
  ],
  exit: {
    x: 1830,
    y: 400,
    width: 68,
    height: 86,
    requiredSwitchIds: ['px'],
    requiresKey: false,
  },
  hints: [
    'Your echoes do the yard: the drawbridge rope and all three latches.',
    'Each lane cuts one rope. Its arrow drops into the well under its board.',
    'An arrow lands on a bridge only if the cut before it dropped one there.',
    'The first bridge under the rafters is the only way in. The first arrow is the price.',
  ],
};

export const DAILY_009_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Cuts the drawbridge rope, latches TC',
      actions: [
        { kind: 'runTo', x: 300 },
        { kind: 'fire', up: true },
        { kind: 'waitForDrawbridge', id: 'd1' },
        { kind: 'runTo', x: 825 },
        { kind: 'fire', up: true },
      ],
    },
    {
      roleLabel: 'Latches TA and TB',
      actions: [
        { kind: 'runTo', x: 340 },
        { kind: 'waitForDrawbridge', id: 'd1' },
        { kind: 'runTo', x: 705 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 765 },
        { kind: 'fire', up: true },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 330 },
    { kind: 'waitForDrawbridge', id: 'd1' },
    { kind: 'runTo', x: 930 },
    { kind: 'waitForSwitch', switchId: 'tb' },
    { kind: 'waitForSwitch', switchId: 'tc' },
    { kind: 'runTo', x: 1100 },
    // Up to S4; jump-shoot lane 3 (this arrow is lost in G3).
    { kind: 'jumpTo', x: 1100 },
    { kind: 'jumpTo', x: 1180 },
    { kind: 'face', dir: 1 },
    { kind: 'jumpTo', x: 1185, maxTicks: 8 },
    { kind: 'fire' },
    // Back on S4: lane 4 (its arrow drops onto bridge 3).
    { kind: 'wait', ticks: 34 },
    { kind: 'fire' },
    // Fetch it across bridge 4.
    { kind: 'runTo', x: 1300 },
    { kind: 'waitForDrawbridge', id: 'd4' },
    { kind: 'runTo', x: 1500 },
    // Jump-shoot lane 5 from the floor by the screen: the counterweight
    // drops onto the exit plate and the arrow onto bridge 4.
    { kind: 'runTo', x: 1236, maxTicks: 400 },
    { kind: 'face', dir: 1 },
    { kind: 'jumpTo', x: 1240, maxTicks: 10 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1340 },
    { kind: 'wait', ticks: 32 },
    // Up to S3; jump-shoot lane 2, which drops the last bridge.
    { kind: 'runTo', x: 1100 },
    { kind: 'jumpTo', x: 1100 },
    { kind: 'jumpTo', x: 1180 },
    { kind: 'jumpTo', x: 1100 },
    { kind: 'face', dir: 1 },
    { kind: 'jumpTo', x: 1105, maxTicks: 8 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1570, maxTicks: 400 },
    { kind: 'waitForDrawbridge', id: 'd2' },
    { kind: 'runTo', x: 1830, maxTicks: 400 },
  ],
};
