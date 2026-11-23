import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 21 · The Celestial Observatory (plans/campaign/stages/stage_021.md).
 * The region's mid-term: four Observatory mechanics on one clock. Echo 1
 * drops into the wire pit (stranded) and trips the ladder volley while you
 * wait at the panel; the arrows stick for 4 s and you climb them to the
 * chrono-key. Echo 2 trips the bridge wire, crosses the Star Well and walks
 * into the sentinel's tunnel ahead of you: it is eaten, and you cross the
 * gantry in the 3 s doze. Rebuilt from `CELESTIAL_OBSERVATORY` with the
 * ceiling raised (its top was 100 px over floor 3: a jump onto it skipped
 * the sentinel).
 */
export const STAGE_021: LevelDef = {
  id: 'starlight-observatory',
  dayLabel: 'Lv 21 • Observatory',
  title: 'The Celestial Observatory',
  subtitle:
    'Tripwires fire the gargoyles. Their arrows build a ladder, but only for a moment.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 27000,
  parMoves: 20,
  rewardRelicId: 'astral-compass',
  echoVault: false,
  teaches: [],
  rewardSkinId: 'midnight-witch',
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the corridor, with the ladder wire at the bottom of a pit
    // too deep to climb out of (whoever trips it stays there).
    block('ob-floor1', 25, 420, 235),
    block('ob-wire-pit', 260, 530, 80, 10),
    block('ob-floor1b', 340, 420, 620),
    // Screen 2: the ladder gallery and the Star Well's near side.
    block('ob-floor2', 960, 340, 540),
    block('ob-column-left', 1000, 60, 40, 220),
    block('ob-column-right', 1300, 60, 40, 230),
    block('ob-bridge-mount', 1420, 20, 40, 60),
    ledge('ob-key-ledge', 1104, 110, 100),
    // Screen 3: the far side, the sentinel's gantry and the exit. The
    // ceiling's top is 160 px over floor 3 (out of reach of a jump and of a
    // step off an echo); the tunnel under it stays 60 px tall.
    block('ob-floor3', 1800, 340, 300),
    block('ob-walkway', 2100, 340, 500, 40),
    block('ob-ceiling', 2100, 180, 500, 100),
    block('ob-exit', 2600, 340, 255),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      id: 'ob-sentinel',
      x: 2350,
      y: 314,
      minX: 2150,
      maxX: 2550,
      speed: 110,
      radius: 22,
    },
  ],
  key: { id: 'ob-key', x: 1154, y: 86 },
  goldFragment: { x: 1320, y: 36 },
  tripwires: [
    {
      id: 'ob-wire-ladder',
      x1: 266,
      x2: 334,
      y: 520,
      trapIds: ['ob-gargoyle-low', 'ob-gargoyle-mid', 'ob-gargoyle-high'],
    },
    {
      id: 'ob-wire-corridor',
      x1: 560,
      x2: 600,
      y: 410,
      trapIds: ['ob-gargoyle-corridor'],
    },
    {
      id: 'ob-wire-bridge',
      x1: 1400,
      x2: 1440,
      y: 330,
      trapIds: ['ob-gargoyle-bridge'],
    },
  ],
  arrowTraps: [
    { id: 'ob-gargoyle-corridor', x: 940, y: 395, dir: -1 },
    { id: 'ob-gargoyle-low', x: 1290, y: 260, dir: -1 },
    { id: 'ob-gargoyle-mid', x: 1290, y: 210, dir: -1 },
    { id: 'ob-gargoyle-high', x: 1290, y: 160, dir: -1 },
    { id: 'ob-gargoyle-bridge', x: 1460, y: 60, dir: 1 },
  ],
  panels: [
    { id: 'ob-panel-corridor', x: 25, y: 330, width: 20, height: 90 },
    {
      id: 'ob-panel-ladder',
      x: 1040,
      y: 140,
      width: 24,
      height: 140,
      stuckTicks: 240,
    },
  ],
  drawbridges: [
    {
      id: 'ob-drawbridge',
      hingeX: 1800,
      y: 340,
      length: 300,
      side: -1,
      anchor: { x: 1720, y: 78 },
    },
  ],
  exit: {
    x: 2760,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'Jump over tripwires, unless you want the trap to fire.',
    'The arrow ladder only lasts a few seconds. Have a clone trip it while you wait below.',
    'The sentinel fills its tunnel. Feed it an echo just before you go in.',
  ],
};

export const STAGE_021_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Drops onto the ladder wire just before you reach the panel.
      roleLabel: 'Trips the arrow ladder',
      actions: [
        { kind: 'runTo', x: 230 },
        { kind: 'waitUntil', tick: 230 },
        { kind: 'runTo', x: 300 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      // Drops the bridge, then walks into the tunnel to be eaten.
      roleLabel: 'Feeds the sentinel',
      actions: [
        { kind: 'runTo', x: 240 },
        { kind: 'jumpTo', x: 360 },
        { kind: 'runTo', x: 520 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 930 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'runTo', x: 1460 },
        { kind: 'waitForDrawbridge', id: 'ob-drawbridge' },
        { kind: 'runTo', x: 2060 },
        { kind: 'waitUntil', tick: 620 },
        { kind: 'runTo', x: 2300 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 240 },
    { kind: 'jumpTo', x: 360 },
    { kind: 'runTo', x: 520 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'runTo', x: 930 },
    { kind: 'jumpTo', x: 1000 },
    { kind: 'runTo', x: 1084 },
    { kind: 'waitForArrowSteps', panelId: 'ob-panel-ladder', count: 3 },
    { kind: 'jumpTo', x: 1084 },
    { kind: 'jumpTo', x: 1084 },
    { kind: 'jumpTo', x: 1084 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'runTo', x: 1220 },
    { kind: 'runTo', x: 1480 },
    { kind: 'waitForDrawbridge', id: 'ob-drawbridge' },
    { kind: 'runTo', x: 2080 },
    { kind: 'waitForSentinel', sentinelId: 'ob-sentinel', asleep: true },
    { kind: 'runTo', x: 2760 },
  ],
};
