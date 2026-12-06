import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 11 · Spring-Loaded (Clockmaker's Workshop). Three spring pads set
 * flush in the floor. The crate on the testing bench goes off its east end
 * onto pad A, which throws it up onto shelf Q's hatch plate for good. The
 * escapement wheel's two spoke walls drop only while both cradles carry
 * weight: pad B sits right under cradle E, but cradle X is 160 px east of
 * pad C, so that launch has to be steered. Echo 1 springs the crate and
 * rides pad B into cradle E, echo 2 steers off pad C into cradle X, and you
 * hop both pads and walk through the stopped wheel.
 */
export const STAGE_011: LevelDef = {
  id: 'workshop-spring-loaded',
  dayLabel: 'Lv 11 • Clockmaker’s Workshop',
  title: 'Spring-Loaded',
  subtitle: 'Springs throw whatever lands on them. Aim.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 11000,
  parMoves: 10,
  echoVault: false,
  teaches: ['spring-pad'],
  spawn: spawnOn(60, 460),
  platforms: [
    block('sl-floor', 25, 460, 1870),
    // The testing bench (walkers pass under it) and the hatch shelf above
    // pad A.
    ledge('bench', 160, 380, 180),
    ledge('shelf-q', 320, 240, 80),
    // The two pallet cradles: E right over pad B, X 160 px east of pad C.
    ledge('cradle-e', 660, 260, 80),
    ledge('cradle-x', 1000, 240, 80),
    // The rafter loft (the doc's secret): only off the head of the echo in
    // cradle E.
    ledge('rafter-loft', 640, 130, 120),
    // The hatch and the wheel run to the rafters: nothing hops them (a crate
    // left on Q's east end is no step over the hatch).
    {
      id: 'gate-hatch',
      x: 520,
      y: 0,
      width: 40,
      height: 460,
      style: 'bridge',
      controlledBySwitchId: 'p-hatch',
      behavior: 'retract',
    },
    // The escapement wheel's spokes: two walls in one place, one per
    // cradle. The gap is clear only while both retract.
    {
      id: 'spokes-entry',
      x: 1280,
      y: 0,
      width: 40,
      height: 460,
      style: 'bridge',
      controlledBySwitchId: 'p-entry',
      behavior: 'retract',
    },
    {
      id: 'spokes-exit',
      x: 1280,
      y: 0,
      width: 40,
      height: 460,
      style: 'bridge',
      controlledBySwitchId: 'p-exit',
      behavior: 'retract',
    },
  ],
  springs: [
    { id: 'spring-a', x: 340, y: 460, power: 1 },
    { id: 'spring-b', x: 680, y: 460, power: 1 },
    { id: 'spring-c', x: 840, y: 460, power: 1 },
  ],
  switches: [
    {
      id: 'p-hatch',
      x: 330,
      y: 240,
      width: 60,
      color: 'amber',
      label: 'Hatch',
      wirePoints: [
        { x: 360, y: 240 },
        { x: 360, y: 90 },
        { x: 520, y: 90 },
      ],
    },
    {
      id: 'p-entry',
      x: 670,
      y: 260,
      width: 60,
      color: 'cyan',
      label: 'Pallet I',
      wirePoints: [
        { x: 700, y: 260 },
        { x: 700, y: 80 },
        { x: 1280, y: 80 },
      ],
    },
    {
      id: 'p-exit',
      x: 1010,
      y: 240,
      width: 60,
      color: 'magenta',
      label: 'Pallet II',
      wirePoints: [
        { x: 1040, y: 240 },
        { x: 1040, y: 60 },
        { x: 1280, y: 60 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'cr-spring', x: 280, y: 340, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1760,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Springs launch anything: you, echoes, crates.',
    'Push the crate off the bench’s east end. The pad below does the rest.',
    'Hold a direction mid-air to steer a launch.',
  ],
};

export const STAGE_011_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Up the bench, push the crate off its east end (pad A throws it onto
      // the hatch plate), jump clear of pad A, then ride pad B straight up
      // into cradle E.
      roleLabel: 'Springs the crate, holds cradle E',
      actions: [
        { kind: 'jumpTo', x: 200 },
        { kind: 'runTo', x: 330 },
        { kind: 'jumpTo', x: 450 },
        { kind: 'waitForSwitch', switchId: 'p-hatch', maxTicks: 300 },
        { kind: 'runTo', x: 686 },
      ],
    },
    {
      // Under the bench, over pads A and B, then off pad C holding right:
      // the steered launch lands in cradle X.
      roleLabel: 'Steers off pad C into cradle X',
      actions: [
        { kind: 'runTo', x: 296 },
        { kind: 'waitForSwitch', switchId: 'p-hatch', maxTicks: 300 },
        { kind: 'jumpTo', x: 450 },
        { kind: 'runTo', x: 600 },
        { kind: 'jumpTo', x: 780 },
        { kind: 'runTo', x: 1040 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 296 },
    { kind: 'waitForSwitch', switchId: 'p-hatch', maxTicks: 300 },
    { kind: 'jumpTo', x: 450 },
    { kind: 'runTo', x: 600 },
    { kind: 'jumpTo', x: 780 },
    { kind: 'jumpTo', x: 960 },
    { kind: 'runTo', x: 1750, maxTicks: 400 },
  ],
};
