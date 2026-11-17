import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 40 · Tie It Off (plans/campaign/stages/stage_040.md). The Gaoler's
 * weighing hall: two weigh belts carry their crates over the scale plates
 * that hold the two gates, and on to the chutes. Hook a crate while it's on
 * its plate from beside its post and tap again to tie it: the belt slides
 * on under it and the plate stays held. But a tied chain is spent, and you
 * need yours for the haul across the flue, so the two ties are your
 * echoes' jobs. Past the flue an optional side belt teaches the untie: flip
 * its lever coming back, tie crate C under the alcove, climb, untie.
 *
 * Engine pieces: `ConveyorDef.slip` (a weigh belt slides under a
 * chain-held crate instead of straining the chain; other belts snap it
 * after 60 ticks, as in daily 020) and `ConveyorDef.switchId` (belt X
 * reverses with `lv-x`).
 *
 * Changes from the doc:
 * - Screen 2 runs flue → side belt → gates (doc: gates → side belt → flue).
 *   With the gates first, one echo is enough: the runner ties one crate
 *   and the echo, waiting at that post, unties the runner's knot once the
 *   runner is through the gates (any body at a knot unties it), so the
 *   runner's chain is home for the flue. With the flue first the runner's
 *   chain must be free before the gates, so both standing ties are
 *   echoes'. It also puts the runner at the gates at ≈ 7 s, after the
 *   crates' own trips over the plates (2.6–6 s): on the doc's layout the
 *   runner reaches the gates at ≈ 4 s and walks through with no echo.
 * - A slab of echo glass lies on each scale plate (echoes stand on it,
 *   20 px above the plate; crates and you pass through). Otherwise one echo
 *   ties one crate and then treads the other plate against its belt.
 * - Engine posts aren't solid, so crate C rests against a 20 px iron kerb
 *   at post C, and you stand on the kerb to throw and tie: from the floor
 *   beside a post your hook bites the post's own knot (a hook only ignores
 *   what it starts within 16 px of).
 * - `lv-x` stands past chute X (doc: before post C). Walking back west
 *   through it reverses belt X, and everything after (post C, the alcove)
 *   is further west; in the doc's spot you'd walk east through it again on
 *   the way to post C and flip it back.
 * - The gold fragment sits in the alcove, which you enter only from under
 *   it (crate C tied there); the gates' lintel runs up to the ceiling.
 */
export const STAGE_040: LevelDef = {
  id: 'tie-it-off',
  dayLabel: 'Lv 40 • Foundry',
  title: 'Tie It Off',
  subtitle: 'A tied chain holds. It also isn’t yours anymore.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 13000,
  parMoves: 18,
  echoVault: false,
  teaches: ['chain-post', 'tie-off', 'one-chain-per-actor'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the two-deck weighing hall.
    block('ti-floor-1', 25, 420, 151),
    block('ti-belt-w', 176, 420, 544),
    ledge('ti-step-1', 25, 340, 95),
    block('ti-deck', 120, 260, 136, 20),
    block('ti-belt-u', 256, 260, 464, 20),
    // Echo glass on the scale plates: only crates (and you) weigh them.
    {
      id: 'ti-pan-1',
      x: 320,
      y: 400,
      width: 120,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    {
      id: 'ti-pan-2',
      x: 400,
      y: 240,
      width: 120,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    // Screen 2: the flue over the slag gap (x 1000–1140), the side belt,
    // the gates.
    block('ti-floor-2a', 800, 420, 200),
    block('ti-flue', 880, 300, 340, 60),
    block('ti-floor-2b', 1140, 420, 192),
    // Post C's iron kerb: crate C rests against it; you stand on it to tie.
    block('ti-kerb-c', 1332, 400, 16, 20),
    block('ti-belt-x', 1348, 420, 184),
    ledge('ti-alcove', 1452, 300, 60),
    // The alcove's west wall: you climb in only from under it (crate C tied
    // there, the doc's secret), not with a hop off crate C at its kerb.
    block('ti-alcove-wall', 1432, 240, 20, 60),
    block('ti-floor-2c', 1572, 420, 323),
    // The gates' lintel runs up to the ceiling: from the alcove a jump onto
    // a 40 px lintel cleared both gates with no echo at all.
    block('ti-lintel', 1640, 0, 120, 300),
    {
      id: 'gate-1',
      x: 1660,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-1',
      behavior: 'retract',
    },
    {
      id: 'gate-2',
      x: 1720,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-2',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-1',
      x: 320,
      y: 420,
      width: 120,
      color: 'amber',
      label: 'Scale 1',
      wirePoints: [
        { x: 380, y: 420 },
        { x: 380, y: 300 },
        { x: 760, y: 300 },
        { x: 760, y: 240 },
        { x: 1670, y: 240 },
        { x: 1670, y: 260 },
      ],
    },
    {
      id: 'p-2',
      x: 400,
      y: 260,
      width: 120,
      color: 'amber',
      label: 'Scale 2',
      wirePoints: [
        { x: 460, y: 260 },
        { x: 460, y: 200 },
        { x: 1730, y: 200 },
        { x: 1730, y: 260 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'A', x: 190, y: 380, size: 40 },
    { id: 'B', x: 270, y: 220, size: 40 },
    { id: 'C', x: 1348, y: 380, size: 40 },
  ],
  sentinels: [],
  key: null,
  posts: [
    { id: 'post-a', x: 168, y: 420 },
    { id: 'post-b', x: 248, y: 260 },
    { id: 'post-c', x: 1340, y: 420 },
  ],
  rings: [{ id: 'r', x: 1192, y: 398, mount: 'ceiling' }],
  conveyors: [
    { id: 'belt-w', x: 176, y: 420, width: 544, speed: 40, slip: true },
    { id: 'belt-u', x: 256, y: 260, width: 464, speed: 40, slip: true },
    {
      id: 'belt-x',
      x: 1348,
      y: 420,
      width: 184,
      speed: 40,
      switchId: 'lv-x',
      slip: true,
    },
  ],
  levers: [{ id: 'lv-x', x: 1600, y: 420, state: 'left', targets: ['belt-x'] }],
  goldFragment: { x: 1482, y: 258 },
  exit: {
    x: 1834,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Throw from beside a post when the crate is on its plate, then tap again: tied.',
    'A tied chain is spent until someone unties it at the post.',
    'You need your own chain at the flue. Your echoes make the ties.',
  ],
};

export const STAGE_040_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties crate A on scale 1 at post A',
      actions: [
        { kind: 'runTo', x: 160 },
        { kind: 'waitUntil', tick: 160 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Climbs to the deck and ties crate B on scale 2 at post B',
      actions: [
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 200 },
        { kind: 'runTo', x: 240 },
        { kind: 'waitUntil', tick: 160 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 170 },
    { kind: 'runTo', x: 250 },
    { kind: 'jumpTo', x: 400 },
    { kind: 'runTo', x: 700 },
    { kind: 'jumpTo', x: 830 },
    // Level haul to R across the slag gap under the flue.
    { kind: 'runTo', x: 1008 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 45 },
    { kind: 'chain', action: 'release' },
    // Over post C and crate C, along belt X, over chute X.
    { kind: 'runTo', x: 1300 },
    { kind: 'jumpTo', x: 1370 },
    { kind: 'jumpTo', x: 1480 },
    { kind: 'runTo', x: 1515 },
    { kind: 'jumpTo', x: 1600 },
    { kind: 'runTo', x: 1834, maxTicks: 200 },
    { kind: 'wait', ticks: 20 },
  ],
};
