import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 18 · Wooden Rungs (plans/campaign/stages/stage_018.md). A two-screen
 * tower: an oak wall on the west, a column of gargoyles facing it. W-low, at
 * the foot of the stairs, fires the low four into the oak (rungs L1–L4);
 * W-high, at the top, fires the high four (H1–H4). Rungs last 5 s, so the
 * ladder only reaches the exit shelf while both volleys overlap. Each wire's
 * guard gargoyle shoots whoever trips it on the spot, so it takes two
 * echoes: echo 1 trips W-low, echo 2 jumps it and trips W-high 3 s later,
 * and you climb from the panel's foot.
 */
export const STAGE_018: LevelDef = {
  id: 'wooden-rungs',
  dayLabel: 'Lv 18 • Lens Shaft',
  title: 'Wooden Rungs',
  subtitle: 'The ladder only lasts while both volleys overlap.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 11000,
  parMoves: 16,
  echoVault: false,
  teaches: ['arrow-steps'],
  spawn: spawnOn(200, 1040),
  platforms: [
    block('wr-wall-l', 0, 0, 40, 1080),
    block('wr-wall-r', 920, 0, 40, 1080),
    block('wr-floor', 40, 1040, 880, 40),
    // The gargoyle column: 100 px of passage under it.
    block('wr-column', 400, 200, 40, 740),
    block('wr-plinth', 480, 1000, 40, 40),
    block('wr-st1', 760, 960, 160, 120),
    block('wr-st2', 840, 880, 80, 80),
    ledge('wr-exit-shelf', 40, 320, 240),
    ledge('wr-cornice', 104, 160, 80),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  panels: [
    { id: 'p-rungs', x: 40, y: 340, width: 24, height: 660, stuckTicks: 300 },
    { id: 'p-secret', x: 40, y: 200, width: 24, height: 80 },
  ],
  tripwires: [
    // Each wire is a short trip line at its guard's feet: whoever trips it
    // is shot on the spot, so no body can trip a wire and walk on to the
    // other one.
    {
      id: 'w-low',
      x1: 747,
      x2: 755,
      y: 1030,
      trapIds: ['g-l1', 'g-l2', 'g-l3', 'g-l4', 'g-guard'],
    },
    { id: 'w-secret', x1: 780, x2: 820, y: 950, trapIds: ['g-secret'] },
    {
      id: 'w-high',
      x1: 907,
      x2: 915,
      y: 870,
      trapIds: ['g-h1', 'g-h2', 'g-h3', 'g-h4', 'g-guard-high'],
    },
  ],
  arrowTraps: [
    { id: 'g-l1', x: 395, y: 960, dir: -1 },
    { id: 'g-l2', x: 395, y: 880, dir: -1 },
    { id: 'g-l3', x: 395, y: 800, dir: -1 },
    { id: 'g-l4', x: 395, y: 720, dir: -1 },
    { id: 'g-h1', x: 395, y: 640, dir: -1 },
    { id: 'g-h2', x: 395, y: 560, dir: -1 },
    { id: 'g-h3', x: 395, y: 480, dir: -1 },
    { id: 'g-h4', x: 395, y: 400, dir: -1 },
    { id: 'g-secret', x: 395, y: 240, dir: -1 },
    { id: 'g-guard', x: 755, y: 1015, dir: -1 },
    { id: 'g-guard-high', x: 915, y: 855, dir: -1 },
  ],
  exit: {
    x: 180,
    y: 320,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Gargoyle arrows stick in the oak as steps, for 5 seconds.',
    'Arrows in flight still kill. Wait at the foot of the oak until they stick.',
    'Whoever trips a wire is shot. One echo trips the low wire, the other jumps it and trips the high wire about 3 s later.',
  ],
};

export const STAGE_018_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Walks into W-low at the foot of the stairs: the low volley, and
      // g-guard's arrow.
      roleLabel: 'Trips the low wire',
      actions: [
        { kind: 'runTo', x: 460 },
        { kind: 'jumpTo', x: 540 },
        { kind: 'runTo', x: 760 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      // Jumps clear of W-low onto the stairs and steps into W-high 3 s
      // after echo 1's trip (shot by its guard).
      roleLabel: 'Trips the high wire',
      actions: [
        { kind: 'runTo', x: 460 },
        { kind: 'jumpTo', x: 540 },
        { kind: 'runTo', x: 680 },
        { kind: 'jumpTo', x: 756 },
        { kind: 'jumpTo', x: 870 },
        { kind: 'waitUntil', tick: 336 },
        { kind: 'runTo', x: 910 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 70 },
    { kind: 'waitForArrowSteps', panelId: 'p-rungs', count: 4 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'waitForArrowSteps', panelId: 'p-rungs', count: 8 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 180 },
    { kind: 'runTo', x: 200 },
  ],
};
