import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A riveted rung: a one-way ledge that is also a brace plate. */
const rung = (id: string, handX: number, handY: number) => ({
  ledge: ledge(id, handX - 20, handY + 19, 40),
  brace: { id, x: handX - 20, y: handY + 19, width: 40 },
});

// Hands at each rung: W2 reeled from there comes down level with the hand,
// so the rung's number is how far door G2 rises. Only the 120 rung's level
// chain (y 380) runs under X2's slam (down to y 360), and only it has a post.
const RUNGS = [
  rung('r40', 1240, 300),
  rung('r80', 1280, 340),
  rung('r120', 1320, 380),
];

/**
 * G2's window. The yard floor runs under the door, so the window is
 * walkable only while W2 hangs 102–120 px below rest.
 */
const WINDOW = 56;
const G2_X = 1700;
/** The window's bottom with W2 at rest: 120 px under the floor. */
const G2_BOTTOM = 580;

/**
 * Daily 21 · The Gaol Yard (plans/daily/challenges/daily_021.md), Week 3
 * day 7, the Links of Iron capstone. Three presses police every chain job.
 *
 * - Screen 1: echo 1 and echo 2 stand on the brace and, as X1 lifts, hook
 *   the iron ballast IC together and reel it west under the press onto
 *   plate P1 against the kerb (two Chain I = strength 2 = iron). Echo 1
 *   pulls blind: alone it only strains. P1 runs drawbridge G1 out over a
 *   300 px drop. Echo 2 and you wait out the next slam on the ballast and
 *   jump over the press.
 * - Screen 2: echo 2 cuts W2's hemp lashing with a 45° arrow, jumps onto the
 *   120 rung, hooks W2 45° up-left in X2's gap, reels it down to its hand
 *   and ties off at post T2. G2's window meets the floor. You jump pit B and
 *   walk through.
 * - Screen 3: you hook R8 from the lip as X3 lifts, let go at 40°, hook R9
 *   45° up, pump once and let go at 30°: you pass under X3 between slams
 *   and land on the far lip.
 *
 * Changes from the doc, each against an engine rule:
 * - G1 is a drawbridge over a 300 px drop (x 760–1060), not a gate. Echoes
 *   replay inputs, so with a gate echo 1 could record the door job blind:
 *   stuck at the shut gate in its own run, its inputs walk it through the
 *   open gate in the final run, where you are puller B. That is one echo.
 *   Over a drop a blind echo falls and its recording ends, so only an echo
 *   that saw the bridge (echo 2, the second puller) can go east.
 * - A 16 × 40 stone chock against the ballast's east face (x 440–456).
 *   Without it two echoes walk round the ballast and shove it west
 *   (the two-pusher rule), and the chains aren't needed.
 * - P1 is a block plate (only crates weigh it), 16 px wide (doc 40). The
 *   engine counts a crate on a plate while its centre is within 8 px of it,
 *   so on a 40 px plate a ballast stopped half under X1 (x 300–324) held P1
 *   and jammed X1 for good. Now P1 holds only once IC is clear of X1, and a
 *   ballast jammed under the press is the doc's dead end.
 * - X1 slams at 20 + 120k (doc 90 + 120k): the pull starts as the first
 *   slam lifts. The doc's phase stood echo 1 3.4 s and you 4.6 s at the
 *   start. A pull fails if a slam begins before the ballast reaches X1's
 *   column (the hooks are cut); one that begins over the iron jams
 *   harmlessly.
 * - G2's window is 56 px (doc 80). At 80 the 80 rung's raise also opens it.
 * - X3: the swing's period is close to X3's, so pumping shifts your pass by
 *   only ~10 ticks a swing. You time the hook on R8 instead: any throw from
 *   7 ticks into a slam to 36 ticks after it lifts (a 1 s window) passes.
 * - Crusher heads rest at y 200 / 160 / 160 (doc 0) so they're on screen.
 *   Their columns still reach the floor, rung and pit; nobody gets above.
 * - W2's pulleys are drawn at y 60, over the track and over G2.
 * - Left out: the glazed door slot (no decor in the engine).
 */
export const DAILY_021: LevelDef = {
  id: 'daily-021-gaol-yard',
  dayLabel: 'Daily 58 • Links of Iron',
  title: 'The Gaol Yard',
  subtitle: 'The yard teaches what the cell forgets.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 21000,
  parMoves: 30,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(60, 460),
  platforms: [
    block('gy-floor1', 25, 460, 735),
    block('gy-kerb', 280, 444, 16, 16),
    // A chock against the ballast's east face: no one can shove it west.
    block('gy-chock', 440, 420, 16, 40),
    // G1: a drawbridge over a 300 px drop, out while the ballast is home.
    {
      id: 'G1',
      x: 760,
      y: 460,
      width: 300,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'P1',
      behavior: 'extend',
    },
    block('gy-floor1b', 1060, 460, 380),
    ...RUNGS.map((r) => r.ledge),
    block('gy-floor2', 1600, 460, 500),
    block('gy-lip', 2640, 460, 240),
  ],
  switches: [
    {
      id: 'P1',
      x: 296,
      y: 460,
      width: 16,
      color: 'amber',
      label: 'Ballast',
      blocksOnly: true,
      wirePoints: [
        { x: 304, y: 460 },
        { x: 304, y: 140 },
        { x: 910, y: 140 },
        { x: 910, y: 460 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'IC', x: 400, y: 420, size: 40, material: 'iron' }],
  braces: [
    { id: 'BR', x: 200, y: 460, width: 80 },
    ...RUNGS.map((r) => r.brace),
  ],
  posts: [{ id: 'T2', x: 1320, y: 399 }],
  counterweights: [
    {
      id: 'W2',
      x: 1200,
      top: 160,
      bottom: 420,
      rest: 260,
      lash: {
        y: 160,
        rope: [
          { x: 1200, y: 160 },
          { x: 1200, y: 440 },
        ],
      },
      pulleys: [
        { x: 1200, y: 60 },
        { x: 1720, y: 60 },
      ],
      lifts: [
        { id: 'G2-leaf', x: G2_X, y: 0, width: 40, height: G2_BOTTOM - WINDOW },
        { id: 'G2-foot', x: G2_X, y: G2_BOTTOM, width: 40, height: 80 },
      ],
    },
  ],
  rings: [
    { id: 'R8', x: 2230, y: 301 },
    { id: 'R9', x: 2440, y: 258 },
  ],
  crushers: [
    {
      id: 'X1',
      x: 340,
      topY: 200,
      bottomY: 460,
      periodTicks: 120,
      firstSlamTick: 20,
    },
    {
      id: 'X2',
      x: 1220,
      topY: 160,
      bottomY: 360,
      periodTicks: 100,
      firstSlamTick: 50,
    },
    {
      id: 'X3',
      x: 2500,
      topY: 160,
      bottomY: 540,
      periodTicks: 100,
      firstSlamTick: 40,
    },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 2780,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Iron moves only for two chains reeling together. Pull as the press lifts.',
    'The second puller sees the bridge come out: let it carry on to the door.',
    'Only the post rung’s chain runs under the second press.',
    'Hook the nearer ring as the last press lifts: you pass under it between slams.',
  ],
};

export const DAILY_021_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Puller A: reels the iron blind from the brace',
      actions: [
        { kind: 'runTo', x: 224 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForCrusher', id: 'X1', phase: 'up' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 32 },
        { kind: 'chain', action: 'release' },
      ],
    },
    {
      roleLabel:
        'Puller B, then cuts W2’s lashing and ties it from the post rung',
      actions: [
        { kind: 'runTo', x: 260 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForCrusher', id: 'X1', phase: 'up' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 32 },
        { kind: 'chain', action: 'release' },
        // Onto the ballast while the press slams, then over under it.
        { kind: 'jumpTo', x: 314 },
        { kind: 'waitForCrusher', id: 'X1', phase: 'slam' },
        { kind: 'waitForCrusher', id: 'X1', phase: 'up' },
        { kind: 'jumpTo', x: 490 },
        { kind: 'runTo', x: 1100 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1275 },
        { kind: 'jumpTo', x: 1320 },
        { kind: 'waitForCrusher', id: 'X2', phase: 'up' },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 36 },
        { kind: 'chain', action: 'tie' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 240 },
    { kind: 'waitForSwitch', switchId: 'P1' },
    { kind: 'jumpTo', x: 316 },
    { kind: 'waitForCrusher', id: 'X1', phase: 'slam' },
    { kind: 'waitForCrusher', id: 'X1', phase: 'up' },
    { kind: 'jumpTo', x: 490 },
    { kind: 'runTo', x: 1420 },
    { kind: 'jumpTo', x: 1620 },
    { kind: 'runTo', x: 2090, maxTicks: 400 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForCrusher', id: 'X3', phase: 'slam' },
    { kind: 'waitForCrusher', id: 'X3', phase: 'up' },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'waitForSwing', dir: 1, angleDeg: 40 },
    { kind: 'chain', action: 'release' },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'pump', times: 1, dir: 1 },
    { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 2780, maxTicks: 300 },
  ],
};
