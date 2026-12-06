import type { LevelDef, PanelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Rung heights on the chimney (R1–R5, then R6–R7 over the collar). */
const RUNGS = [950, 860, 770, 680, 590, 410, 320];

/** An oak board 20 px tall around a rung height: arrows stick only in oak. */
const board = (y: number, i: number): PanelDef => ({
  id: `oak-${i + 1}`,
  x: 40,
  y: y - 10,
  width: 24,
  height: 20,
  stuckTicks: 300,
});

/**
 * Stage 25 · Self-Made Ladder (plans/campaign/stages/stage_025.md). A
 * two-screen flue: your own 45° arrows stick in the oak as 5 s rungs (an
 * archer Δx from the oak sticks one Δx above their centre). You fire R1–R3
 * from the floor marks far-first and climb; echo 1 fires R4–R5 from the
 * floor, echo 2 climbs the stairs to the soot shelf and fires R6–R7, each
 * pair timed to be fresh when you arrive. The iron collar between R5 and R6
 * crumbles 0.5 s after you land.
 *
 * Fixes to the doc's layout (each closed a one-echo route):
 * - The oak is seven boards, one per rung (doc: one long panel). A jump
 *   climbs 114 px, so on a long panel six rungs spaced ~95 px were enough,
 *   and one echo's arrows plus yours made them.
 * - Rungs are 90 px apart (doc: 80): an echo standing on a rung (or at the
 *   oak's foot) lifts you 38 px, and at 80 px its head let you skip a board.
 *   Every height moved with it: rungs 950/860/770/680/590, collar 500,
 *   R6–R7 410/320, exit shelf 230; floor marks centre x 135/225/315
 *   (yours) and 405/495 (echo 1), shelf marks 435/525 (echo 2).
 * - Spent arrows don't come back (`recover: false`): rungs that dropped out
 *   could be picked up and fired again.
 * - The soot shelf starts at x 420 (doc: 320): from its end a running jump
 *   reached R3 and skipped your first rungs.
 * Not built: the gold fragment in the niche and the chalk-mark decals.
 */
export const STAGE_025: LevelDef = {
  id: 'self-made-ladder',
  dayLabel: 'Lv 25 • Flue',
  title: 'Self-Made Ladder',
  subtitle: 'Build it from the bottom while your past builds it from the top.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 9000,
  parMoves: 22,
  echoVault: false,
  // Arrow steps are stage 18's lesson; the twist here (your own arrows
  // make them) has no lesson card of its own.
  teaches: [],
  quiver: { stun: 3, resonance: 0, recover: false },
  spawn: spawnOn(600, 1040),
  platforms: [
    block('wall-l', 0, 0, 40, 1080),
    block('floor', 40, 1040, 880, 40),
    block('st1', 760, 960, 160, 80),
    block('st2', 840, 880, 80, 80),
    block('wall-r', 944, 0, 16, 1080),
    ledge('shelf', 420, 800, 480),
    {
      id: 'collar',
      x: 64,
      y: 500,
      width: 40,
      height: 24,
      style: 'ledge',
      crumble: true,
    },
    ledge('niche', 880, 560, 40),
    ledge('exit-shelf', 40, 230, 240),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  panels: [
    ...RUNGS.map(board),
    // The small flue over the shelf (the secret): rungs on its left face.
    { id: 'p-flue', x: 920, y: 560, width: 24, height: 220, stuckTicks: 300 },
  ],
  racks: [{ id: 'rack-niche', x: 900, y: 520 }],
  exit: {
    x: 180,
    y: 230,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A 45° shot sticks in the oak as high above you as you stand away from it.',
    'Shoot your highest rung first, then step in: the freshest rung is the bottom one.',
    'You have three arrows. Your echoes fire the rest, timed to be fresh when you arrive.',
    'The collar gives way half a second after you land. Keep jumping.',
  ],
};

/** Up the chimney from the floor at its foot: nine hops to the exit shelf. */
const climb: WaypointAction[] = [
  ...Array.from({ length: 8 }, (): WaypointAction => ({
    kind: 'jumpTo',
    x: 60,
  })),
  { kind: 'jumpTo', x: 100 },
  { kind: 'runTo', x: 214 },
];

export const STAGE_025_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Fires R5 and R4 from the floor',
      actions: [
        { kind: 'runTo', x: 495 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 120 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 405 },
        { kind: 'fire', up: true },
      ],
    },
    {
      roleLabel: 'Climbs to the soot shelf and fires R7 and R6',
      actions: [
        { kind: 'jumpTo', x: 790 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'runTo', x: 525 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 240 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 435 },
        { kind: 'fire', up: true },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 315 },
    { kind: 'face', dir: -1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 225 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 135 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 60 },
    ...climb,
  ],
};
