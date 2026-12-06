import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { sanctumBell } from '../bells';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 98 · Counterweight Cathedral (plans/campaign/stages/stage_098.md).
 * Two counterweight lifts (`lifts.ts`): a cage and a Heavy bell joined over
 * pulleys. One Chain II on a cage's ring is "too heavy"; tied to a winch
 * post whose treadle is held it comes down at 360 px/s and the bell goes up
 * by as much. Off the treadle the winch holds; untied, the lift runs home.
 *
 * - Echo 1 hooks C1's ring, ties it to WP1, treads pW1 (C1 comes down, BW1
 *   goes up), steps back to the post and unties once you and echo 2 are on
 *   the cage: the falling bell sends you both up to L1.
 * - Echo 2 climbs to M with you, hooks C2's ring, ties it to WP2 and treads
 *   pW2 while you stand on BW2's crown: the bell carries you 280 px up to L2.
 * - You climb to the belfry and jump into the tenor bell B3: its pulse
 *   breaks G3 and you walk out.
 *
 * Changes from the doc:
 * - The engine field is `cageLifts` (`LevelDef.lifts` is the old plate
 *   lift). A cage's ring hangs `dy` under its floor (`LIFT_API.md`).
 * - Lift 1 let its untier chase the rising cage: from the doc's WP1 (x 680)
 *   a jump caught C1, so echo 1 rode up and worked lift 2 too (one echo).
 *   C1's ring is at its west end (dx 20: ring 780, 1390), the hook mark is
 *   x 609, WP1 x 590 and pW1 x 500–580 (doc 629, 680, 560–640). From the
 *   post the cage is ≥ 134 px off and gone before a jump gets there.
 * - BW1 rests on the floor (top 1500, the doc's "80 px above the floor via
 *   a hop"; its y 1420 stop left it 160 up) and rises to 1280. No stop
 *   slab. A pillar (x 200–220, y 1140–1360) walls the bell's shaft: from the
 *   raised crown a jump reached La and skipped the cage.
 * - The gold floats in BW1's shaft at (136, 1320): you take it riding the
 *   crown up (no alcove: the alcove's hop made the detour 4 s of echo-1
 *   idling; this way echo 1 unties ~2.9 s later than in the solution).
 * - Lift 2 travels 280 (doc 200): C2 x 720–840 from y 840 to 1120, its ring
 *   60 px under the floor (780, 920 at rest; hook mark x 599, 256 px), BW2's
 *   crown 1040 → 760, L2 at y 760 (doc 840). From BW2's resting crown an
 *   Echo Vault tops out at y 797, so lift 2 needs the winch (the doc's L2
 *   at 840 was a vault away). It also fixes the doc's 120 px L2 → L2b step.
 *   WP2 x 620, pW2 x 500–580 (doc 660, 560–640).
 * - M ends at x 660 (doc 720): from Lb you jump up past its end.
 * - Measured 15.0 s against the doc's 13 s par, so par is 17 s (1.1×).
 */
export const STAGE_098: LevelDef = {
  id: 'counterweight-cathedral',
  dayLabel: 'Lv 98 • Sanctum',
  title: 'Counterweight Cathedral',
  subtitle: 'Without a treadle, a winch is just a post.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 960,
  height: 1620,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 17000,
  parMoves: 30,
  teaches: ['winch-post'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(60, 1580),
  platforms: [
    block('cc-wl', 0, 0, 40, 1620),
    block('cc-wr', 920, 0, 40, 1620),
    // Screen 1: the nave.
    block('cc-f0', 40, 1580, 880, 40),
    block('cc-pillar', 200, 1140, 20, 220),
    ledge('cc-l1', 560, 1360, 200),
    ledge('cc-la', 360, 1280, 160),
    ledge('cc-lb', 600, 1200, 160),
    block('cc-m', 40, 1120, 620, 20),
    // Screen 2: the ringing chamber.
    ledge('cc-l2', 40, 760, 320),
    ledge('cc-l2b', 400, 720, 160),
    ledge('cc-l3', 40, 640, 280),
    // Screen 3: the belfry.
    ledge('cc-step', 40, 560, 120),
    ledge('cc-a', 160, 470, 160),
    block('cc-b', 320, 380, 600, 20),
    { id: 'cc-g3', x: 660, y: 220, width: 20, height: 160, style: 'glass' },
  ],
  cageLifts: [
    {
      id: 'cc-lift1',
      cage: {
        x: 760,
        w: 120,
        topY: 1360,
        bottomY: 1580,
        ring: { dx: 20, dy: 10 },
      },
      bell: { x: 120, w: 80, h: 80, restY: 1500, weight: 4 },
      pulleys: [
        { x: 820, y: 1164 },
        { x: 160, y: 1164 },
      ],
      returnPxPerSec: 240,
    },
    {
      id: 'cc-lift2',
      cage: {
        x: 720,
        w: 120,
        topY: 840,
        bottomY: 1120,
        ring: { dx: 60, dy: 60 },
      },
      bell: { x: 400, w: 80, h: 80, restY: 1040, weight: 4 },
      pulleys: [
        { x: 780, y: 604 },
        { x: 440, y: 604 },
      ],
      returnPxPerSec: 240,
    },
  ],
  winches: [
    { id: 'cc-wp1', x: 590, y: 1580, plateId: 'cc-pw1' },
    { id: 'cc-wp2', x: 620, y: 1120, plateId: 'cc-pw2' },
  ],
  bells: [sanctumBell('cc-b3', 520, 270)],
  switches: [
    {
      id: 'cc-pw1',
      x: 500,
      y: 1580,
      width: 80,
      color: 'amber',
      label: 'Treadle',
      wirePoints: [],
    },
    {
      id: 'cc-pw2',
      x: 500,
      y: 1120,
      width: 80,
      color: 'amber',
      label: 'Treadle',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 136, y: 1320 },
  exit: {
    x: 800,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'One chain can’t drag a bell. Tie it to the winch post and stand on its treadle.',
    'Off the treadle the winch holds. Untie it and the lift runs home, so be aboard.',
    'Ride the bell, not the cage: while the cage is hauled down, the bell goes up.',
    'Jump into the tenor bell: its ring breaks the glass door.',
  ],
};

/** The tick echo 1 unties C1 (you and echo 2 are aboard). */
const UNTIE_TICK = 222;
/** The tick echo 2 ties C2 to WP2 (you are on BW2's crown). */
const TIE2_TICK = 506;

/** Board C1 as it lands, ride it up, climb L1, La, Lb to M. */
const RIDE_C1: LevelSolutionScript['finalPlayer'] = [
  { kind: 'jumpTo', x: 160 },
  { kind: 'runTo', x: 736 },
  { kind: 'waitForLift', id: 'cc-lift1', min: 220 },
  { kind: 'runTo', x: 752 },
  { kind: 'waitForLift', id: 'cc-lift1', max: 0 },
  { kind: 'runTo', x: 590 },
  { kind: 'jumpTo', x: 470 },
  { kind: 'runTo', x: 506 },
  { kind: 'jumpTo', x: 640 },
  { kind: 'runTo', x: 704 },
  { kind: 'jumpTo', x: 630 },
];

export const STAGE_098_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Winds C1 down at WP1, then unties it under its riders',
      actions: [
        { kind: 'jumpTo', x: 160 },
        { kind: 'runTo', x: 609 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 570 },
        { kind: 'waitForLift', id: 'cc-lift1', min: 220 },
        { kind: 'runTo', x: 600 },
        { kind: 'waitUntil', tick: UNTIE_TICK },
        { kind: 'chain', action: 'untie' },
        { kind: 'wait', ticks: 4 },
      ],
    },
    {
      roleLabel: 'Rides C1 up, then winds C2 down at WP2 under your bell',
      actions: [
        ...RIDE_C1,
        { kind: 'runTo', x: 599 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        // You hop onto BW2's crown meanwhile.
        { kind: 'waitUntil', tick: TIE2_TICK },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 570 },
        { kind: 'wait', ticks: 4 },
      ],
    },
  ],
  finalPlayer: [
    ...RIDE_C1,
    { kind: 'runTo', x: 540 },
    { kind: 'jumpTo', x: 440 },
    { kind: 'waitForLift', id: 'cc-lift2', min: 280 },
    { kind: 'jumpTo', x: 414 },
    { kind: 'jumpTo', x: 290 },
    { kind: 'runTo', x: 150 },
    { kind: 'jumpTo', x: 120 },
    { kind: 'jumpTo', x: 236 },
    { kind: 'jumpTo', x: 380 },
    { kind: 'runTo', x: 470 },
    // Through the tenor bell: its ring breaks G3.
    { kind: 'jumpTo', x: 620 },
    { kind: 'runTo', x: 800 },
  ],
};
