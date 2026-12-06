import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A portcullis from the ceiling down to the gallery: up while its plate holds two. */
const portcullis = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 40,
  height: 340,
  style: 'bridge',
  controlledBySwitchId: plate,
  behavior: 'retract',
});

/**
 * Daily 4 · Heavy Hearts (plans/daily/challenges/daily_004.md). Three heavy
 * plates under a gallery, one of them under spikes, each lifting a
 * portcullis on the gallery above (G1 on its west lip). Echo 1 is your
 * step up, then holds H_b with echo 2, then pushes the crate into the
 * spike pit and becomes the statue beside it. Echo 2 first pairs with the
 * crate on H_a. Every body migrates; the irreversible ones go last.
 */
export const DAILY_004: LevelDef = {
  id: 'daily-004-heavy-hearts',
  dayLabel: 'Daily 7 • Echo Drills',
  title: 'Heavy Hearts',
  subtitle: "Three pans. Spend what can't move last.",
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 13500,
  parMoves: 16,
  echoVault: false,
  spawn: spawnOn(60, 460),
  platforms: [
    block('hh-floor-w', 25, 460, 655),
    // The spike pit: 60 px deep, plate H_s on its floor.
    block('hh-pit', 680, 520, 80, 20),
    block('hh-floor-e', 760, 460, 175),
    // The gallery: solid stone, reached only from its west lip.
    block('hh-gallery', 200, 340, 735, 24),
    // G1 guards the gallery's west lip, so you can only climb up off your
    // step while H_a holds two: echo 1 is still the step, so the crate must
    // be echo 2's partner there.
    portcullis('G1', 200, 'H_a'),
    portcullis('G2', 640, 'H_b'),
    portcullis('G3', 800, 'H_s'),
  ],
  switches: [
    {
      id: 'H_b',
      x: 240,
      y: 460,
      width: 80,
      color: 'magenta',
      label: 'Pan B',
      weight: 2,
      wirePoints: [
        { x: 280, y: 460 },
        { x: 280, y: 380 },
        { x: 660, y: 380 },
        { x: 660, y: 364 },
      ],
    },
    {
      id: 'H_a',
      x: 520,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Pan A',
      weight: 2,
      wirePoints: [
        { x: 560, y: 460 },
        { x: 560, y: 400 },
        { x: 220, y: 400 },
        { x: 220, y: 364 },
      ],
    },
    {
      id: 'H_s',
      x: 680,
      y: 520,
      width: 80,
      color: 'cyan',
      label: 'Spike pan',
      weight: 2,
      wirePoints: [
        { x: 720, y: 520 },
        { x: 770, y: 520 },
        { x: 770, y: 400 },
        { x: 820, y: 400 },
        { x: 820, y: 364 },
      ],
    },
  ],
  lasers: [],
  spikes: [{ id: 'sp-pit', x: 680, y: 520, width: 80, orientation: 'up' }],
  crates: [{ id: 'K', x: 400, y: 420, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 860,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Each pan needs two bodies. The crate counts.',
    'Only stone can rest on the spiked pan: a crate, and a statue.',
    "The crate and the statue can't move again. Spend them last.",
  ],
};

export const DAILY_004_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Your step, then Pan B, then the statue beside the crate',
      actions: [
        { kind: 'runTo', x: 174 },
        { kind: 'waitUntil', tick: 240 },
        { kind: 'runTo', x: 254 },
        { kind: 'waitUntil', tick: 600 },
        { kind: 'runTo', x: 652 },
        { kind: 'wait', ticks: 6 },
        { kind: 'jumpTo', x: 738 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Pushes the crate onto Pan A, then holds Pan B',
      actions: [
        { kind: 'runTo', x: 532 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 290 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 140 },
    { kind: 'waitUntil', tick: 45 },
    { kind: 'jumpTo', x: 166 },
    { kind: 'jumpTo', x: 230 },
    { kind: 'waitForSwitch', switchId: 'H_a', maxTicks: 600 },
    { kind: 'runTo', x: 560 },
    { kind: 'waitForSwitch', switchId: 'H_b', maxTicks: 600 },
    { kind: 'runTo', x: 720 },
    { kind: 'waitForSwitch', switchId: 'H_s', maxTicks: 600 },
    { kind: 'runTo', x: 880 },
  ],
};
