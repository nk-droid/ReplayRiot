import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 6 · Sentinel Ballet (plans/daily/challenges/daily_006.md). Three
 * sentinels, two meals. Echo 1 feeds S1 on the upper gallery. Echo 2
 * carries you past the dozing S1, walks off into S3's low vault behind it
 * and keeps walking while S3 (faster than you, too low to hop) chases it;
 * you ride its head and leap off under the exit shaft. Echo 2 walks on into
 * S2's yard as its meal, and you cross in the doze.
 */
export const DAILY_006: LevelDef = {
  id: 'daily-006-sentinel-ballet',
  dayLabel: 'Daily 9 • Echo Drills',
  title: 'Sentinel Ballet',
  subtitle: 'It chases your echo. Ride along.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 13500,
  parMoves: 12,
  echoVault: false,
  spawn: spawnOn(60, 300),
  platforms: [
    // Screen 1: S1's gallery (upper floor, solid below). Over S1's patrol
    // the gallery has the vault's 76 px of headroom (an echo with a rider
    // on its head): in the open, the carrier and you could hop S1 and skip
    // echo 1.
    block('sb-upper', 25, 300, 1175),
    block('sb-gallery-roof', 320, 0, 480, 224),
    // Screens 2–3: the drop shaft, S3's vault (76 px of headroom), the exit
    // shaft with its one-way ledge, the walkway and S2's yard.
    block('sb-lower', 1200, 460, 1695),
    block('sb-roof', 1360, 0, 440, 384),
    ledge('L-exit', 1800, 340, 160),
    // The walkway hangs 70 px over the floor (the doc's 96 let a rider pass
    // under it and ride echo 2 straight into S2's bite): echoes walk under
    // it, a rider is knocked off.
    block('sb-walk', 1960, 340, 280, 50),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    // Radius 20, not 18: under the gallery roof an 18 px sentinel can still
    // be cleared by a frame-perfect 2-tick hop (and an echo can replay it).
    { id: 'S1', x: 560, y: 282, minX: 360, maxX: 760, speed: 100, radius: 20 },
    // Rolls in a floor groove under the vault roof; starts at its west end
    // (it turns east on the first tick). Speed 180, not the doc's 200: it
    // charges you at 243 px/s but chases an echo at only 225. At 200 it
    // charges at 270, and echo 2, which is the runner while it's recorded,
    // could never be recorded crossing the vault.
    {
      id: 'S3',
      x: 1220,
      y: 442,
      minX: 1220,
      maxX: 1780,
      speed: 180,
      radius: 22,
    },
    {
      id: 'S2',
      x: 2700,
      y: 442,
      minX: 2300,
      maxX: 2700,
      speed: 100,
      radius: 18,
    },
  ],
  key: null,
  exit: {
    x: 2790,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Three sentinels, two meals: one of them never gets fed.',
    'A sentinel chases an echo in its lane before it chases you.',
    'The vault’s sentinel is faster than you but not your echo. Ride your echo in behind it.',
    'Leap off only under the open exit shaft.',
  ],
};

export const DAILY_006_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'S1’s meal',
      actions: [{ kind: 'runTo', x: 700 }],
    },
    {
      roleLabel: 'Carries you in behind S3, then S2’s meal',
      actions: [
        { kind: 'runTo', x: 100 },
        { kind: 'waitUntil', tick: 65 },
        { kind: 'runTo', x: 2500, maxTicks: 900 },
      ],
    },
  ],
  finalPlayer: [
    // Hop onto echo 2's head while it waits at its mark, then ride.
    { kind: 'wait', ticks: 8 },
    { kind: 'jumpTo', x: 100, holdJumpTicks: 4 },
    // Echo 2 walks off the gallery: hold right through the drop to stay
    // over its head, and land back on it in the vault.
    { kind: 'waitUntil', tick: 351 },
    { kind: 'runTo', x: 2000, maxTicks: 32 },
    { kind: 'waitUntil', tick: 515 },
    // Under the exit shaft: leap up through the one-way ledge.
    { kind: 'jumpTo', x: 1950 },
    { kind: 'runTo', x: 2230 },
    { kind: 'waitForSentinel', sentinelId: 'S2', asleep: true },
    { kind: 'runTo', x: 2800, maxTicks: 400 },
  ],
};
