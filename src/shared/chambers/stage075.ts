import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 75 · Index of Strains (plans/campaign/stages/stage_075.md). Three
 * burst drawers of static, three jobs, two echoes: a corrupted echo ignores
 * every other field until it is purified, so each echo takes one strain,
 * and the third job is yours.
 *
 * - Echo 1 walks straight off the chasm lip through the grey static and
 *   stalls 0.4 s into its fall: a stone step hanging below the lip.
 * - Echo 2 waits by the index lift, hops onto its deck at the bottom stop
 *   and rides up through the cyan shaft: it breaks Mirrored on the shaft's
 *   centre line. Rehearsed walking right along the balcony to the painted
 *   mark, it walks left onto PM.
 * - You hop down onto echo 1's head and across to the far floor, and from
 *   the worn tile (x 1319–1362) loose a 45° arrow up through the slatted
 *   master shelf into lever Λ's handle: it flips, GX sinks, and you walk
 *   out (PM held).
 * - The gold: hop onto echo 2's head as it boards and ride the lift up on
 *   it; at the top, jump up through the one-way ledge over the shaft. Then
 *   down from the balcony and on to the chasm (the stalled step waits).
 *
 * Changes from the doc:
 * - The master shelf is a one-way slatted ledge (doc: stone). The lever
 *   stands on it, so a 45° arrow from the floor had to pass through the
 *   slab to reach the handle and snapped on it; now it rises through the
 *   slats. Bodies dropped onto it still stand on it and can't climb out.
 * - The chasm is 280 px (x 640–920, doc 240) and the grey field covers it
 *   to the top of the world (doc 380 px wide, y 300–540). A running jump
 *   down onto a floor 40 px lower carries about 262 px, so 240 was jumped
 *   with no step; and an echo jumping at the lip had its centre above the
 *   field at its apex, a live vault pad for you. (The doc's accepted
 *   "vault instead of Stall" never worked here: a mount in live static
 *   gives no vault.)
 * - The gold ledge is one-way at y 96 with the gold at y 56 (doc: stone at
 *   y 100, gold at 76): from echo 2's head the jump bonked the stone; from
 *   the balcony the gold was within reach of a plain jump.
 * - The lift rests 15 ticks at each end (doc: none). Its deck moves on
 *   the tick it reaches the top, so a rider had about 2 ticks to step off
 *   flush onto the balcony; a Mirrored echo 1 px off the centre line
 *   walked into the balcony's edge and rode back down.
 * - The lift's path is its deck's centre (x 320, y 410 ↔ 230); its deck
 *   is the doc's x 300–340, top y 400 ↔ 220.
 * - Left out: the card-index drawers, burst-drawer emitters, the plaque,
 *   the painted reflection mark, tri-coloured window silhouettes and the
 *   worn-tile decal.
 */
export const STAGE_075: LevelDef = {
  id: 'index-of-strains',
  dayLabel: 'Lv 75 • Archives',
  title: 'Index of Strains',
  subtitle: 'Three tempers. Two shadows. The rest is in your hand.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 14000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  teaches: [],
  quiver: { stun: 3, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('is-wall-l', 0, 0, 25),
    block('is-floor-a', 25, 420, 615),
    { id: 'is-bal-l', x: 100, y: 220, width: 200, height: 20, style: 'stone' },
    { id: 'is-bal-r', x: 340, y: 220, width: 200, height: 20, style: 'stone' },
    ledge('is-gold', 300, 96, 40),
    block('is-floor-b', 920, 460, 975),
    block('is-wall-r', 1895, 0, 25),
    // The book-ladder up to the upper stack.
    ledge('is-rung-1', 1300, 380, 80),
    ledge('is-rung-2', 1300, 300, 80),
    ledge('is-rung-3', 1300, 220, 80),
    {
      id: 'is-stack-a',
      x: 1380,
      y: 180,
      width: 80,
      height: 20,
      style: 'stone',
    },
    {
      id: 'is-stack-b',
      x: 1500,
      y: 180,
      width: 80,
      height: 20,
      style: 'stone',
    },
    // The master shelf: slatted (one-way), walled at both ends.
    ledge('is-shelf', 1440, 300, 120),
    {
      id: 'is-shelf-wl',
      x: 1420,
      y: 200,
      width: 20,
      height: 120,
      style: 'stone',
    },
    {
      id: 'is-shelf-wr',
      x: 1560,
      y: 200,
      width: 20,
      height: 120,
      style: 'stone',
    },
    {
      id: 'gate-x',
      x: 1700,
      y: 280,
      width: 40,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 'lever-index',
      behavior: 'extend',
      skin: 'portcullis',
    },
    {
      id: 'is-lintel-x',
      x: 1700,
      y: 0,
      width: 40,
      height: 280,
      style: 'stone',
    },
  ],
  movers: [
    {
      id: 'lift',
      width: 40,
      height: 20,
      mode: 'pingpong',
      // Starts at the bottom: a 1.5 s leg and a 0.25 s rest at each end
      // (at the bottom at ticks 0–15, 210–225, 420–435; at the top at
      // 105–120, 315–330).
      path: [
        { x: 320, y: 410 },
        { x: 320, y: 230 },
      ],
      speed: 120,
      pauseTicks: 15,
    },
  ],
  levers: [
    { id: 'lever-index', x: 1490, y: 300, state: 'right', targets: ['gate-x'] },
  ],
  switches: [
    {
      id: 'pm',
      x: 140,
      y: 220,
      width: 80,
      color: 'cyan',
      label: 'PM',
      // Along the balcony's underside and the ceiling to the door.
      wirePoints: [
        { x: 180, y: 220 },
        { x: 180, y: 30 },
        { x: 1820, y: 30 },
        { x: 1820, y: 374 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fc',
      rect: { x: 290, y: 180, w: 60, h: 220 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 320, y: 180 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fs',
      rect: { x: 500, y: 0, w: 420, h: 540 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 920, y: 460 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'af',
      rect: { x: 1440, y: 200, w: 120, h: 100 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1560, y: 250 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 320, y: 56 },
  exit: {
    x: 1820,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pm'],
    requiresKey: false,
  },
  hints: [
    'Three tempers, two shadows. The rest is in your hand.',
    'An arrow can flip a lever.',
    'A broken echo ignores every other static until it is purified.',
  ],
};

export const STAGE_075_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Walks off the lip in grey static: the stalled step',
      actions: [{ kind: 'runTo', x: 760, maxTicks: 200 }],
    },
    {
      roleLabel: 'Rides the index lift through cyan: Mirrored onto PM',
      actions: [
        { kind: 'runTo', x: 250 },
        { kind: 'waitUntil', tick: 196 },
        { kind: 'jumpTo', x: 320, holdJumpTicks: 6 },
        { kind: 'runTo', x: 320 },
        { kind: 'waitUntil', tick: 316 },
        { kind: 'runTo', x: 460 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 610 },
    { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 200 },
    { kind: 'jumpTo', x: 735 },
    { kind: 'jumpTo', x: 960 },
    { kind: 'runTo', x: 1340 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1820, maxTicks: 300 },
    { kind: 'wait', ticks: 30 },
  ],
};
