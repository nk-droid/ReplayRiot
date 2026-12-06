import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A crumbling colonnade slab: shakes once stood on, falls, then grows back. */
const span = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 340,
  width: 80,
  height: 20,
  style: 'stone',
  crumble: true,
});

/**
 * Stage 7 · Crumbling Colonnade (Moonlit Courtyard). The colonnade's spans
 * crumble under any body, echoes included. Echo 1 reaches the cloister
 * plate by the drop hole, not the spans; echo 2 crumbles the cistern slab
 * on purpose so its crate drops onto the second plate. You cross the spans
 * without stopping, landing on the crate on S2 rather than the slab.
 */
export const STAGE_007: LevelDef = {
  id: 'courtyard-crumbling-colonnade',
  dayLabel: 'Lv 7 • Moonlit Courtyard',
  title: 'Crumbling Colonnade',
  subtitle: 'Every body breaks the floor. Choose where your echoes walk.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 15000,
  parMoves: 15,
  echoVault: false,
  teaches: ['crumble'],
  spawn: spawnOn(80, 340),
  platforms: [
    // Screen 1: start ledge, drop hole DB, cistern B with slab K over the
    // plate slot (K before the cistern floor so a body straddling both
    // reads as on the floor), drop hole DA, cloister A, span S1.
    block('cc-w1', 25, 340, 175),
    {
      id: 'k-cistern',
      x: 360,
      y: 460,
      width: 80,
      height: 20,
      style: 'stone',
      crumble: true,
    },
    block('cc-cistern-floor', 200, 460, 160),
    block('cc-rim', 360, 480, 40),
    block('cc-slot', 400, 520, 40),
    block('cc-slab-b', 240, 340, 200, 20),
    block('cc-w1b', 440, 340, 80),
    block('cc-cloister', 520, 460, 840),
    block('cc-slab-1', 560, 340, 160, 20),
    span('s1', 800),
    // Screen 2: S2 (crate on its east half), S3, the slab roofing P1, the
    // west colonnade and the second broken span over the undercroft.
    span('s2', 960),
    span('s3', 1120),
    block('cc-slab-2', 1200, 340, 160, 20),
    block('cc-colonnade-w', 1360, 340, 360),
    block('cc-undercroft', 1720, 460, 400),
    span('s4', 1800),
    // Screen 3: S5, the east colonnade and the keep gates.
    span('s5', 1960),
    block('cc-colonnade-e', 2120, 340, 735),
    ledge('cornice', 1020, 220, 100),
    {
      id: 'gate-keep-1',
      x: 2240,
      y: 100,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-cloister',
      behavior: 'retract',
    },
    {
      id: 'gate-keep-2',
      x: 2480,
      y: 100,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-cistern',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-cloister',
      x: 1280,
      y: 460,
      width: 60,
      color: 'amber',
      label: 'Keep I',
      wirePoints: [
        { x: 1310, y: 460 },
        { x: 1310, y: 300 },
        { x: 2260, y: 300 },
        { x: 2260, y: 100 },
      ],
    },
    {
      id: 'p-cistern',
      x: 400,
      y: 520,
      width: 40,
      color: 'magenta',
      label: 'Keep II',
      wirePoints: [
        { x: 420, y: 520 },
        { x: 470, y: 520 },
        { x: 470, y: 80 },
        { x: 2500, y: 80 },
        { x: 2500, y: 100 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'cr-cistern', x: 400, y: 420, size: 40 },
    { id: 'cr-span', x: 1000, y: 300, size: 40 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 2760,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Echoes break crumbling ledges too. Send them by another road.',
    'A crate on a crumbling ledge won’t make it fall. A body will.',
    'Keep moving: a slab gives way half a second after you land.',
  ],
};

export const STAGE_007_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Cloister plate',
      actions: [
        { kind: 'runTo', x: 500 },
        { kind: 'runTo', x: 540 },
        { kind: 'runTo', x: 1310, maxTicks: 400 },
      ],
    },
    {
      roleLabel: 'Slab breaker',
      actions: [
        { kind: 'runTo', x: 220 },
        { kind: 'runTo', x: 376 },
        { kind: 'waitForCrumble', platformId: 'k-cistern', phase: 'gone' },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'jumpTo', x: 290 },
    { kind: 'runTo', x: 505 },
    { kind: 'jumpTo', x: 700 },
    { kind: 'jumpTo', x: 860 },
    { kind: 'jumpTo', x: 1018 },
    { kind: 'jumpTo', x: 1170 },
    { kind: 'runTo', x: 1700, maxTicks: 400 },
    { kind: 'jumpTo', x: 1860 },
    { kind: 'jumpTo', x: 2015 },
    { kind: 'jumpTo', x: 2190 },
    { kind: 'runTo', x: 2760, maxTicks: 400 },
  ],
};
