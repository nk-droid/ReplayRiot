import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A riveted iron step: a one-way ledge that is also a brace plate. */
const step = (id: string, handX: number, handY: number) => ({
  ledge: ledge(id, handX - 20, handY + 19, 40),
  brace: { id, x: handX - 20, y: handY + 19, width: 40 },
});

// Hands at each step: a weight reeled from there stops level with the hand,
// so the step's pull (40 / 80 / 120) is how far its door rises.
const STEPS = [
  step('w1-40', 200, 800),
  step('w1-80', 240, 840),
  step('w1-120', 280, 880),
  step('w2-40', 440, 800),
  step('w2-80', 480, 840),
  // W2's 120 step is W3's 120 step too: the post stands on it.
  step('w2-120', 520, 880),
  step('w3-40', 600, 800),
  step('w3-80', 560, 840),
];

/**
 * Window height. With the corridor floor running under the doors, a window
 * is walkable while its bottom sits 4 px above to 22 px below the floor.
 */
const WINDOW = 56;

/**
 * A door over a pulley: a leaf above its window and a foot below, both
 * rising 1:1 as the weight sinks. `bottom` is the window's bottom at rest.
 */
const door = (id: string, x: number, bottom: number) => [
  {
    id: `${id}-leaf`,
    x,
    y: 200,
    width: 40,
    height: bottom - WINDOW - 200,
  },
  { id: `${id}-foot`, x, y: bottom, width: 40, height: 80 },
];

/**
 * Daily 16 · Counterweight Calculus (plans/daily/challenges/daily_016.md),
 * Week 3 day 2. A 1×2 tower: three counterweights in the hall below, each
 * over a pulley to a door in the corridor above. Each door's window sits
 * 80, 120 or 40 px below the corridor floor. Reel a weight from one of its
 * engraved iron steps (braces) and it comes down to your hand height, so
 * the step's number is how far its door rises.
 *
 * Echo 1 cuts W1's lashing and holds W1 from its 80 step (D1). Echo 2
 * holds W3 from its 40 step (D3). You reel W2 from the post step (120, D2),
 * tie it off at the post and climb out: onto the tied W2, over echo 1 to
 * W1's 40 step, the one-tile zigzag z1–z4 and the corridor lip. Then walk
 * east through the three windows. (The doc's climb is gated by the set
 * weights; here a weight at rest is a block you can stand on, so only the
 * doors check the settings.)
 *
 * Changes from the doc:
 * - Window 56 px (doc 80). The engine's corridor floor runs under the doors,
 *   so a window is walkable from 4 px above to (window − 34) px below the
 *   floor. At 80, D3 is open at rest and every door passes 40 px short.
 * - A stone lintel over each door frame (y 396–420). Without it you can hop
 *   onto an over-raised door's foot and through its window, so tying W3 at
 *   the post (D3 +120) would also work. Under a lintel you can only walk.
 * - Post P at x 534, the step's east end (doc 520). A tie keeps the chain's
 *   length. If you reeled standing east of the knot, the tied chain is
 *   longer than the weight's distance and W2 creeps back up 30 px. From
 *   anywhere west of the knot on the step, it holds.
 * - Pulleys are drawn above W1 (y 380, as in the doc) and under the corridor
 *   for W2 and W3. The glazed slots are left out (no decor in the engine).
 */
export const DAILY_016: LevelDef = {
  id: 'daily-016-counterweight-calculus',
  dayLabel: 'Daily 11 • Links of Iron',
  title: 'Counterweight Calculus',
  subtitle: 'Measure twice. Pull once.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 10000,
  parMoves: 22,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(200, 1040),
  platforms: [
    block('cc-wall-w', 0, 540, 25, 540),
    block('cc-wall-e', 935, 0, 25, 1080),
    block('cc-hall', 25, 1040, 910, 40),
    // The corridor and the frame over each door.
    block('cc-corr', 280, 460, 655, 24),
    block('d1-lintel', 330, 396, 100, 24),
    block('d2-lintel', 530, 396, 100, 24),
    block('d3-lintel', 730, 396, 100, 24),
    // Kick ledges up to the steps.
    ledge('k1', 220, 960, 80),
    ledge('k2', 480, 960, 80),
    ...STEPS.map((s) => s.ledge),
    // The one-tile zigzag around W1's track, up to the corridor's west lip.
    ledge('z1', 60, 740, 40),
    ledge('z2', 200, 660, 40),
    ledge('z3', 60, 580, 40),
    ledge('z4', 200, 500, 40),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  braces: STEPS.map((s) => s.brace),
  posts: [{ id: 'P', x: 534, y: 899 }],
  counterweights: [
    {
      id: 'W1',
      x: 160,
      top: 640,
      bottom: 1000,
      rest: 760,
      lash: {
        y: 640,
        rope: [
          { x: 160, y: 640 },
          { x: 160, y: 1000 },
        ],
      },
      pulleys: [
        { x: 160, y: 380 },
        { x: 380, y: 380 },
      ],
      lifts: door('d1', 360, 540),
    },
    {
      id: 'W2',
      x: 400,
      top: 640,
      bottom: 1000,
      rest: 760,
      pulleys: [
        { x: 400, y: 520 },
        { x: 580, y: 520 },
      ],
      lifts: door('d2', 560, 580),
    },
    {
      id: 'W3',
      x: 640,
      top: 640,
      bottom: 1000,
      rest: 760,
      pulleys: [
        { x: 640, y: 520 },
        { x: 780, y: 520 },
      ],
      lifts: door('d3', 760, 500),
    },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 870,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Reel a weight from an iron step and it stops level with your hand. The lower the step, the higher its door rises.',
    'The windows sit two, three and one steps below the corridor floor.',
    'Only one step has a post. Tie off there and walk away.',
    'Cut the west weight’s lashing first.',
  ],
};

export const DAILY_016_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Cuts W1’s lashing, holds W1 from its 80 step (D1)',
      actions: [
        { kind: 'runTo', x: 80 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 240 },
        { kind: 'jumpTo', x: 280 },
        { kind: 'jumpTo', x: 240 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
      ],
    },
    {
      roleLabel: 'Holds W3 from its 40 step (D3)',
      actions: [
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 450 },
    { kind: 'jumpTo', x: 520 },
    { kind: 'jumpTo', x: 520, holdJumpTicks: 8 },
    { kind: 'face', dir: -1 },
    // W2 from the post step: down 120, then tie off at the post.
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 32 },
    { kind: 'chain', action: 'tie' },
    // Onto the tied W2, over echo 1 to W1's 40 step, the zigzag, the lip.
    { kind: 'jumpTo', x: 400, holdJumpTicks: 6 },
    { kind: 'jumpTo', x: 205 },
    { kind: 'jumpTo', x: 80 },
    { kind: 'jumpTo', x: 220 },
    { kind: 'jumpTo', x: 80 },
    { kind: 'jumpTo', x: 220 },
    { kind: 'jumpTo', x: 300, holdJumpTicks: 8 },
    { kind: 'runTo', x: 870, maxTicks: 400 },
  ],
};
