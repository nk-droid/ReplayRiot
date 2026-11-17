import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 34 · Clockface Climb (plans/campaign/stages/stage_034.md). The
 * gallery's great clock, three storeys tall. Its hands are orbit movers:
 * the minute hand (R 300, 16 s a lap) sweeps the dial, the hour hand
 * (R 160, 20 s) turns in the bell gallery. Both stay level and carry you.
 *
 * - Echo 1 fires two 45° rungs into the oak case panel, near-first, so
 *   the climb can start as soon as the bottom one sticks.
 * - Echo 2 climbs them with you, boards the minute hand at six o'clock,
 *   stuns bK1 at half past eight (45° up-left) and bK2 at nine (45° up-
 *   right), and steps off onto the dismount ledge at twelve.
 * - You ride beside it, hop onto the dismount ledge, catch the hour hand at
 *   its six o'clock, stun bK3 on the way up (45° up-left) and jump onto the
 *   exit ledge from about half past ten.
 *
 * Changes from the doc:
 * - Both hands run 2 s (120 ticks) later than the doc's phases: the three
 *   rungs can't all be in before tick ~190 (each 45° shot needs its hold
 *   and the bow's cooldown), the climb ends on the boarding ledge at ~240
 *   and the walk to its west end takes ~70 ticks more, so the doc's tick-
 *   240 pass is unreachable. The hands keep their 30-tick offset (minute
 *   hand at twelve 840, hour hand at six 870), so the direct jump between
 *   hands still works. Minute hand: 6 o'clock 360, 9 o'clock 600, twelve
 *   840. Hour hand: six 870, nine 1170, twelve 1470.
 * - Rungs go in near-first (doc: far-first): far-first, the bottom rung is
 *   the last in and the climb can't start in time.
 * - The doc gives the bats' bands only; their start points and bob phases
 *   are picked so each one sweeps the rider at its numeral wherever the
 *   rider stands on the deck, and a shot from the moving deck can clip it.
 *   bK2 is clipped 45° up-right from nine o'clock (doc: up-left; no up-left
 *   shot reaches it there).
 * - The arrow count is strict: each body carries two arrows (doc: three)
 *   and spent ones stay lost (`recover: false`): echo 1's two rungs, echo
 *   2's two bats, your one. A jump climbs 114 px, so two rungs (doc: three,
 *   spaced 80) reach the boarding ledge: rungs at y 1478 and 1374.
 * - The bats swoop (`BatDef.swoop`): one dives at anyone in the air below
 *   it, so a jump on the deck no longer clears a bat. Each must be stunned:
 *   two rungs and three bats need five arrows, and you and one echo carry
 *   four.
 * - Left out (no engine support): the gold fragment at three o'clock, the
 *   dial backdrop layer, hand overlays and the knight's silhouette.
 *
 * Closed: the doc's one-echo run (echo 1's rungs, you shoot all three
 * bats) and a lone run on a self-built two-rung ladder that jumped the
 * bats on the moving deck.
 */
export const STAGE_034: LevelDef = {
  id: 'clockface-climb',
  dayLabel: 'Lv 34 • Great Clock',
  title: 'Clockface Climb',
  subtitle: 'Ride the hands. Your echoes keep the sky clear.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 960,
  height: 1620,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 25000,
  parMoves: 20,
  echoVault: false,
  teaches: ['clock-hand'],
  quiver: { stun: 2, resonance: 0, recover: false },
  spawn: spawnOn(586, 1580),
  platforms: [
    block('cc-wall-l', 0, 0, 40, 1620),
    block('cc-wall-r', 920, 0, 40, 1620),
    block('cc-floor', 40, 1580, 880, 40),
    ledge('cc-boarding', 560, 1280, 336),
    ledge('cc-dismount', 560, 580, 200),
    ledge('cc-exit-ledge', 560, 160, 320),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // Rungs form on its west face (x 856–896) for 5 s.
  panels: [{ id: 'pK', x: 896, y: 1300, width: 24, height: 240 }],
  // Orbit centres are the decks' centres: 10 px below the doc's top-centre
  // circles (decks 120 × 20).
  movers: [
    {
      id: 'mh',
      width: 120,
      height: 20,
      mode: 'orbit',
      center: { x: 480, y: 910 },
      radius: 300,
      periodTicks: 960,
      phaseDeg: -45,
      dir: 1,
    },
    {
      id: 'hh',
      width: 120,
      height: 20,
      mode: 'orbit',
      center: { x: 480, y: 350 },
      radius: 160,
      periodTicks: 1200,
      phaseDeg: 189,
      dir: 1,
    },
  ],
  bats: [
    {
      id: 'bK1',
      minX: 100,
      maxX: 300,
      y: 860,
      startX: 240,
      dir: -1,
      phaseDeg: 120,
      swoop: true,
    },
    {
      id: 'bK2',
      minX: 200,
      maxX: 400,
      y: 700,
      startX: 330,
      dir: 1,
      phaseDeg: 30,
      swoop: true,
    },
    {
      id: 'bK3',
      minX: 240,
      maxX: 400,
      y: 300,
      startX: 350,
      dir: 1,
      phaseDeg: 240,
      swoop: true,
    },
  ],
  exit: {
    x: 760,
    y: 160,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Arrows in the oak case are rungs for 5 seconds. Fire the bottom one first.',
    'The minute hand passes the boarding ledge once every 16 seconds. Be at its west end.',
    'Bats cross the hand’s path at nine and half past ten. Clip them from the moving deck.',
    'Step off at twelve, then catch the hour hand as it passes six.',
  ],
};

/** Climb echo 1's rungs as each one sticks, then board the minute hand. */
const CLIMB_AND_BOARD: WaypointAction[] = [
  { kind: 'runTo', x: 876 },
  { kind: 'waitForArrowSteps', panelId: 'pK', count: 1 },
  { kind: 'jumpTo', x: 876 },
  { kind: 'waitForArrowSteps', panelId: 'pK', count: 2 },
  { kind: 'jumpTo', x: 876 },
  { kind: 'jumpTo', x: 876 },
  { kind: 'runTo', x: 600 },
  { kind: 'waitUntil', tick: 350 },
  { kind: 'jumpTo', x: 470 },
];

/** Hop off the minute hand at twelve onto the dismount ledge. */
const DISMOUNT: WaypointAction[] = [
  { kind: 'waitForMover', moverId: 'mh', at: { x: 480, y: 610 }, within: 6 },
  { kind: 'jumpTo', x: 590 },
];

export const STAGE_034_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Fires the case rungs',
      actions: [813, 709].flatMap((x): WaypointAction[] => [
        { kind: 'runTo', x },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
      ]),
    },
    {
      roleLabel: 'Rides the minute hand and stuns bK1 and bK2',
      actions: [
        ...CLIMB_AND_BOARD,
        { kind: 'waitUntil', tick: 422 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'waitUntil', tick: 622 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        ...DISMOUNT,
      ],
    },
  ],
  finalPlayer: [
    ...CLIMB_AND_BOARD,
    ...DISMOUNT,
    { kind: 'runTo', x: 575 },
    { kind: 'waitForMover', moverId: 'hh', at: { x: 480, y: 510 }, within: 30 },
    { kind: 'jumpTo', x: 470 },
    { kind: 'waitUntil', tick: 1038 },
    { kind: 'face', dir: -1 },
    { kind: 'fire', up: true },
    // From about half past ten the exit ledge is a running jump away.
    { kind: 'waitUntil', tick: 1345 },
    { kind: 'jumpTo', x: 620 },
    { kind: 'runTo', x: 760 },
  ],
};
