import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

const FLOOR = 460;

/**
 * A lever tunnel: stone from the ceiling down to 60 px over the floor, so
 * nobody jumps the lever inside it (`stage010.ts`).
 */
const tunnel = (id: string, x: number): PlatformDef =>
  block(id, x, 0, 140, FLOOR - 60);

/** A door from the ceiling to the floor, driven by a lever's circuit. */
const door = (
  id: string,
  x: number,
  lever: string,
  behavior: 'extend' | 'retract'
): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 40,
  height: FLOOR,
  style: 'bridge',
  controlledBySwitchId: lever,
  behavior,
});

/**
 * Daily N02 · Two Doormen (plans/daily/challenges/new_n02.md), Echo
 * Works, Adept. Two levers in low tunnels, three doors. A lever's circuit
 * is on while it leans east; walking east knocks it off, walking west
 * knocks it back on, and the last one through decides. You only ever walk
 * east, so every lever you pass is off behind you.
 *
 * - D1 (open while L1 is on) needs an echo walking home west through L1
 *   after you are in the bay; D2a (open while L1 is off) needs that echo
 *   to come back east through L1 once you are past D1.
 * - D2b (open while L2 is on) needs a second echo east of L2 that walks
 *   back west through it after you. It can only get past D1 on the first
 *   echo's homeward pass, so it has to be in the bay before that pass.
 */
export const DAILY_N02: LevelDef = {
  id: 'daily-n02-two-doormen',
  dayLabel: 'Daily 24 • Echo Works',
  title: 'Two Doormen',
  subtitle: 'You only ever walk east. Someone has to walk back.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1440,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 12000,
  parMoves: 16,
  echoVault: false,
  spawn: spawnOn(60, FLOOR),
  platforms: [
    block('td-floor', 25, FLOOR, 1390),
    tunnel('td-tunnel-1', 210),
    door('D1', 520, 'L1', 'retract'),
    tunnel('td-tunnel-2', 670),
    door('D2a', 960, 'L1', 'extend'),
    door('D2b', 1040, 'L2', 'retract'),
  ],
  switches: [],
  levers: [
    { id: 'L1', x: 280, y: FLOOR, state: 'right', targets: ['D1', 'D2a'] },
    { id: 'L2', x: 740, y: FLOOR, state: 'right', targets: ['D2b'] },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1260,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Walking east knocks a lever off. Walking west knocks it back on.',
    'The last one through decides, and you only walk east.',
    'Echo 1 waits in the first bay, walks home through the lever, then comes back.',
    'Your second echo needs a way past the first door too. When is it open?',
  ],
};

/**
 * Echo 1 is L1's doorman: east into the bay, home west (D1 opens) once
 * everyone is in the bay, east again (D2a opens) once everyone is past D1.
 * Echo 2 follows into the bay, slips through D1, walks east through L2 and
 * comes back west through it after you (D2b opens).
 */
export const DAILY_N02_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'L1 doorman: east, home west, east again',
      actions: [
        { kind: 'runTo', x: 470 },
        { kind: 'waitUntil', tick: 170 },
        { kind: 'runTo', x: 110 },
        { kind: 'waitUntil', tick: 330 },
        { kind: 'runTo', x: 470 },
      ],
    },
    {
      roleLabel: 'L2 doorman: through D1 on the homeward pass, back after you',
      actions: [
        { kind: 'waitUntil', tick: 30 },
        { kind: 'runTo', x: 440 },
        { kind: 'waitForSwitch', switchId: 'L1', maxTicks: 400 },
        { kind: 'runTo', x: 900 },
        { kind: 'waitUntil', tick: 440 },
        { kind: 'runTo', x: 600 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 420 },
    { kind: 'waitForSwitch', switchId: 'L1', maxTicks: 400 },
    { kind: 'runTo', x: 880 },
    { kind: 'waitForSwitch', switchId: 'L2', maxTicks: 400 },
    { kind: 'wait', ticks: 4 },
    { kind: 'runTo', x: 1300 },
  ],
};
