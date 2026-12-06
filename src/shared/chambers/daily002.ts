import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 2 · The Relay Baton (plans/daily/challenges/daily_002.md). A ward
 * beam fills the tunnel under the curtain wall; only a shatter on its mouth
 * stops it. Slot 1 is the day's relay ghost: whatever it did, it shorts the
 * beam once (2 s). Your echo sprints the tunnel inside that short onto
 * plate B (which keeps the beam off), holds it while you pass, then drops
 * into the well onto plate C, which lifts the portcullis before the exit.
 */
export const DAILY_002: LevelDef = {
  id: 'daily-002-relay-baton',
  dayLabel: 'Daily 3 • Echo Drills',
  title: 'The Relay Baton',
  subtitle: 'Two seconds, borrowed from a stranger.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 11500,
  parMoves: 10,
  echoVault: false,
  relay: true,
  relayJob: { event: 'clone-shorted:L1', beforeTick: 3000 },
  spawn: spawnOn(60, 400),
  platforms: [
    // Approach, then the 180 px gap P0 (open to the bottom of the world).
    block('rb-floor-a', 25, 400, 375),
    block('rb-floor-w', 580, 400, 900),
    // The well: 80 px wide, 120 px deep, plate C on its floor.
    block('rb-well', 1480, 520, 80, 20),
    block('rb-floor-e', 1560, 400, 335),
    // The curtain wall: a 44 px tunnel underneath, no way over.
    block('rb-wall', 880, 0, 240, 356),
    // Portcullis G2: up while plate C is held.
    {
      id: 'G2',
      x: 1680,
      y: 160,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'pC',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'pB',
      x: 1120,
      y: 400,
      width: 40,
      color: 'amber',
      label: 'Ward',
      wirePoints: [
        { x: 1140, y: 400 },
        { x: 1140, y: 370 },
        { x: 1120, y: 370 },
      ],
    },
    {
      id: 'pC',
      x: 1480,
      y: 520,
      width: 80,
      color: 'cyan',
      label: 'Gate',
      wirePoints: [
        { x: 1520, y: 520 },
        { x: 1520, y: 140 },
        { x: 1700, y: 140 },
      ],
    },
  ],
  lasers: [
    // The ward beam along the whole tunnel, 10 px out of the west mouth.
    {
      id: 'L1',
      x1: 870,
      y1: 380,
      x2: 1120,
      y2: 380,
      controlledBySwitchIds: ['pB'],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1780,
    y: 400,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Watch the relay: its shatter buys two seconds. They’re your echo’s.',
    'The amber plate keeps the beam off. Hold it longer than feels needed.',
    'One echo, two jobs: the amber plate first, then down the well onto the cyan one.',
  ],
};

/**
 * Clone 1 is the relay's job (the daily's bot fallback replays it): wait a
 * second, jump the gap at full run and shatter on the beam tip (tick ≈ 260).
 * Clone 2 is the baton you record around it.
 */
export const DAILY_002_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Shorts the ward beam',
      actions: [
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 380 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 900 },
      ],
    },
    {
      roleLabel: 'Carries the short to plate B, then drops onto C',
      actions: [
        { kind: 'runTo', x: 380 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 830 },
        { kind: 'waitForLaser', laserId: 'L1', on: false },
        { kind: 'runTo', x: 1126 },
        { kind: 'waitUntil', tick: 520 },
        { kind: 'runTo', x: 1500 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 380 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'runTo', x: 800 },
    { kind: 'waitForSwitch', switchId: 'pB' },
    { kind: 'wait', ticks: 10 },
    { kind: 'runTo', x: 1430 },
    { kind: 'jumpTo', x: 1580 },
    { kind: 'waitForSwitch', switchId: 'pC', maxTicks: 400 },
    { kind: 'runTo', x: 1800 },
  ],
};
