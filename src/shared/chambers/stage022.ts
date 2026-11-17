import type { LaserDef, LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A 120 × 20 pane of star-glass whose top is the floor line (y 420). */
const pane = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 420,
  width: 120,
  height: 20,
  style: 'glass',
});

/** A beam from y 300 down to the floor at x (pulsing 1 s on, 1 s off unless `offset` is null). */
const beam = (id: string, x: number, offset: number | null): LaserDef => ({
  id,
  x1: x,
  y1: 300,
  x2: x,
  y2: 420,
  controlledBySwitchIds: [],
  ...(offset === null
    ? {}
    : { pulse: { onTicks: 60, offTicks: 60, offsetTicks: offset } }),
});

/**
 * Stage 22 · Glass Sky (plans/campaign/stages/stage_022.md). The dome's
 * walkways are panes of star-glass: each cracks after 1.5 s of weight and
 * breaks at 2.5 s. Cross them in rhythm with the pulse lasers. Echo 1 stops
 * on the drop pane over the dome plate: it breaks under it and drops it onto
 * the plate, and the portcullis rises for good. Echo 2 crosses that pane
 * before it breaks and runs into the last beam, which never pulses: you go
 * through in its 2 s short.
 */
export const STAGE_022: LevelDef = {
  id: 'glass-sky',
  dayLabel: 'Lv 22 • Dome',
  title: 'Glass Sky',
  subtitle: 'Every pane is a fuse. Spend one on purpose.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 12000,
  parMoves: 18,
  echoVault: false,
  teaches: ['pulse-laser', 'glass'],
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1, the Lower Span: the lesson pane over a shallow trench,
    // a pane over the void, then the l2 / g3 / l3 rhythm.
    block('s0', 25, 420, 175),
    block('trench', 200, 500, 120),
    pane('g1', 200),
    block('r1', 320, 420, 40),
    pane('g2', 360),
    block('s1', 480, 420, 140),
    block('r2', 620, 420, 40),
    pane('g3', 660),
    block('r3', 780, 420, 40),
    block('s2', 820, 420, 220),
    // Screen 2, the Dome Span: the drop pane over the plate room, l4, the
    // pocket pane, the portcullis, the always-on beam, the last pane.
    block('room', 1040, 500, 120),
    pane('gA', 1040),
    block('rib1', 1160, 420, 40),
    block('pocket', 1200, 500, 120),
    pane('gB', 1200),
    block('rib2', 1320, 420, 40),
    block('s3', 1360, 420, 280),
    pane('gC', 1640),
    block('s4', 1760, 420, 120),
    block('end', 1880, 0, 40, 540),
    {
      id: 'gate-dome',
      x: 1440,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'S',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'S',
      x: 1070,
      y: 500,
      width: 60,
      color: 'amber',
      label: 'Dome',
      wirePoints: [
        { x: 1100, y: 500 },
        { x: 1100, y: 440 },
        { x: 1460, y: 440 },
        { x: 1460, y: 170 },
      ],
    },
  ],
  lasers: [
    beam('l1', 560, 0),
    beam('l2', 640, 0),
    beam('l3', 800, 60),
    beam('l4', 1180, 30),
    beam('l5', 1560, null),
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1260, y: 476 },
  exit: {
    x: 1790,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Glass cracks after 1.5 s under anyone and breaks a second later. Keep moving.',
    'Wait for a beam on stone, never on glass.',
    'The gate’s plate is under a pane. An echo that waits on it falls onto the plate.',
    'The last beam never pulses: only an echo can short it.',
  ],
};

/** Screen 1 in rhythm: from the stone before l1, through l1, l2 and l3 on one off-beat. */
const lowerSpan = (lag: number) => [
  { kind: 'runTo' as const, x: 540 },
  { kind: 'waitForLaser' as const, laserId: 'l1', on: true },
  { kind: 'waitForLaser' as const, laserId: 'l1', on: false },
  { kind: 'wait' as const, ticks: lag },
];

export const STAGE_022_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Stops on the drop pane over the plate; it breaks and drops it on S.
      roleLabel: 'Breaks the pane onto the plate',
      actions: [
        ...lowerSpan(0),
        { kind: 'runTo', x: 1100 },
        { kind: 'wait', ticks: 200 },
      ],
    },
    {
      // Crosses the drop pane before it breaks, then shorts l5.
      roleLabel: 'Shorts the last beam',
      actions: [
        ...lowerSpan(10),
        { kind: 'runTo', x: 1150 },
        { kind: 'waitForLaser', laserId: 'l4', on: false },
        { kind: 'runTo', x: 1400 },
        { kind: 'waitForSwitch', switchId: 'S' },
        { kind: 'runTo', x: 1600 },
      ],
    },
  ],
  finalPlayer: [
    ...lowerSpan(20),
    { kind: 'runTo', x: 1150 },
    { kind: 'waitForLaser', laserId: 'l4', on: false },
    { kind: 'runTo', x: 1390 },
    { kind: 'waitForSwitch', switchId: 'S' },
    { kind: 'runTo', x: 1530 },
    { kind: 'waitForLaser', laserId: 'l5', on: false },
    { kind: 'runTo', x: 1790 },
  ],
};
