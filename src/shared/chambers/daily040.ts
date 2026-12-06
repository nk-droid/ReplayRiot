import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** A ceiling slab 30 px thick whose underside is `clear` px over a floor. */
const ceiling = (
  id: string,
  x: number,
  width: number,
  floor: number,
  clear = 110
): PlatformDef => ({
  id,
  x,
  y: floor - clear - 30,
  width,
  height: 30,
  style: 'stone',
});

/** A timber beam: Anchor Arrows bite it. */
const timber = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 20
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'wood',
});

/**
 * Daily 40 · Boulder Chase (plans/daily/challenges/daily_040.md), Week 6
 * day 5. Three beacon segments, two boulders each, and every one would
 * crush you during something slow: an anchor-and-haul climb, a bullseye
 * gate. Echo 1 is always the statue for the first boulder; echo 2 lays the
 * second brake: a standing stall, a stone crate, a mid-air turnstile.
 *
 * - The Upper Ledges: B1 rolls after you from tick 30; echo 1 dies on SP1
 *   and B1 stops behind its statue while you shoot an Anchor Arrow into
 *   W1's timber and haul up. Echo 2 climbs too and stands in grey FS1 until
 *   it stalls. You hop it, break CW1 with a Heavy Arrow and step onto P1
 *   at W2's mark: B2 drops from its chute behind you and stops against the
 *   stalled echo while you anchor-climb W2 to BC1 (720 ticks).
 * - The Spillway: B3 waits under W2 and rolls at tick 30; you drop down
 *   the shaft, echo 1's statue on SP2 stops it, you climb W3a. On the brace
 *   under the stone crate IC, echo 2 hooks it and you add your chain: two
 *   reels slide it off the roof into the lane. On P2 you shoot bullseye TB2
 *   (the only line to it starts there), B4 drops behind you, rolls into IC
 *   and stops while the arrow flies. G2 opens; BC2 (664).
 * - The Turnstile: B5 rolls under the slab at tick 60; echo 1's statue on
 *   SP5 stops it while you climb W4. Echo 2 stands in FS3 inside a door
 *   80 px tall and hops 44 ticks in: it stalls near the top of the hop,
 *   feet 41 px up. You walk under it onto P3 at W3's mark; B6 drops behind you
 *   and stops against the frozen echo while you climb W3 to the exit (587).
 *   1971 ticks in all (32.9 s).
 *
 * Changes from the doc:
 * - Low roofs (110 px clear) over every lane a boulder rolls: under them a
 *   jump lifts your feet 72 px at most, short of the 78 px a boulder's
 *   crush reach needs, so nobody jumps one and lets it pass.
 * - The second boulder of each segment drops from a chute when you step on
 *   a plate at the slow task's mark (doc: fixed ticks, which you could wait
 *   out below until the boulder had rolled by). Each plate lies in a door
 *   80 px tall, too low to hop it.
 * - A 40 px sill stands just past each climb mark and beyond G2, and at the
 *   lip of each first climb: a boulder let go early (an echo stepping on
 *   the plate, or one you let roll past from the ledge above) parks on the
 *   mark and seals the segment. Without them an echo on the plate cleared
 *   segments 1 and 3, waiting out B3 / B5 cleared 2 and 3 (one brake
 *   each), and an echo shooting TB2 as it set B4 off cleared segment 2.
 * - IC is stone (two reels move it; doc: iron, one) and its mark is a
 *   brace: with iron you hooked it yourself on the way past. Crystal caps
 *   the roof over P2's door: a lone reel off the brace hauls you to IC.
 * - B4 rolls 260 px/s (doc 200): it starts on a chute, and at 200 it
 *   arrived after you were through G2. TB2 is high (a 53-tick flight).
 * - Climbs are anchor-and-swing: an Anchor Arrow into a timber 120 px over
 *   the wall's top from the mark 247 px out, hook it, haul, pump, let go at
 *   10°. The doc's swing over gap R1 is a second climb (W2); TB2 opens G2
 *   for 4 s as the doc's timer gate. 4840 px wide (doc 5760).
 * - Alternative: in the Turnstile you can pass through echo 2 before it
 *   freezes and let it stall standing behind you (the same two echoes).
 * - Missing: chute countdowns and roll lines, the Aegis Pip reward.
 */
export const DAILY_040: LevelDef = {
  id: 'daily-040-boulder-chase',
  dayLabel: 'Daily 81 • Clockwork Gauntlet',
  title: 'Boulder Chase',
  subtitle: 'Lay the brake, then do the slow thing.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 4840,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 36000,
  parMoves: 60,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(160, 440),
  segments: [
    {
      id: 'upper-ledges',
      title: 'The Upper Ledges',
      spawn: spawnOn(160, 440),
      maxClones: 2,
      beacon: { x: 1940, y: 160 },
    },
    {
      id: 'spillway',
      title: 'The Spillway',
      spawn: spawnOn(1926, 160),
      maxClones: 2,
      beacon: { x: 3440, y: 300 },
    },
    {
      id: 'turnstile',
      title: 'The Turnstile',
      spawn: spawnOn(3426, 300),
      maxClones: 2,
    },
  ],
  platforms: [
    block('bc-wall-w', 0, 0, 40),
    // Segment 1: the lane under its roof, the pit, W1 and the upper ledge.
    block('bc-lane-1', 40, 440, 780),
    ceiling('bc-roof-1', 40, 760, 440),
    block('bc-lip-1', 780, 400, 40, 40),
    timber('bc-w1-timber', 960, 160, 40),
    block('bc-w1', 1000, 300, 680),
    // B2's chute shelf (you walk under it), the roof, P1's doorway.
    {
      id: 'bc-chute-2',
      x: 1080,
      y: 242,
      width: 80,
      height: 12,
      style: 'stone',
    },
    ceiling('bc-roof-2', 1250, 100, 300),
    ceiling('bc-door-1', 1350, 140, 300, 80),
    // A sill past the mark: a boulder let go early parks on the mark.
    block('bc-sill-1', 1500, 260, 40, 40),
    timber('bc-w2-timber', 1660, 20, 40),
    // W2 is a slab: segment 2's lane runs under it (B3 waits there).
    block('bc-w2', 1680, 160, 300, 170),
    // Segment 2: the drop shaft (1980-2020), the lane under its roof, the
    // pit, W3a and the upper lane.
    block('bc-lane-2', 1680, 440, 820),
    block('bc-shaft-e', 2020, 0, 20, 300),
    ceiling('bc-roof-3', 2020, 460, 440),
    block('bc-lip-2', 2460, 400, 40, 40),
    timber('bc-w3a-timber', 2640, 160, 40),
    block('bc-w3a', 2680, 300, 40),
    block('bc-upper-2', 2720, 300, 760, 30),
    {
      id: 'bc-chute-4',
      x: 2760,
      y: 242,
      width: 80,
      height: 12,
      style: 'stone',
    },
    // IC rests on the roof east of the opening (2760-3040).
    ceiling('bc-roof-4', 3040, 20, 300),
    ceiling('bc-door-2', 3060, 240, 300, 80),
    {
      id: 'g2',
      x: 3340,
      y: 190,
      width: 20,
      height: 110,
      style: 'bridge',
      controlledBySwitchId: 'tb2',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Past G2: a boulder that gets through parks in the gateway.
    block('bc-sill-2', 3360, 260, 40, 40),
    // Segment 3: the drop shaft (3480-3520), lane 3 under the slab and its
    // roof, the pit, W4 and the upper lane, the turnstile door, W3.
    block('bc-shaft-e2', 3520, 0, 20, 330),
    block('bc-lane-3', 2720, 440, 1100),
    ceiling('bc-roof-6', 3540, 260, 440),
    block('bc-lip-3', 3780, 400, 40, 40),
    timber('bc-w4-timber', 3960, 160, 40),
    block('bc-w4', 4000, 300, 700),
    {
      id: 'bc-chute-6',
      x: 4080,
      y: 242,
      width: 80,
      height: 12,
      style: 'stone',
    },
    ceiling('bc-door-3', 4290, 110, 300, 80),
    ceiling('bc-roof-8', 4400, 100, 300),
    block('bc-sill-3', 4520, 260, 40, 40),
    timber('bc-w3-timber', 4660, 20, 40),
    block('bc-w3', 4700, 160, 140),
  ],
  targets: [{ id: 'tb2', x: 3500, y: 21, ticks: 240 }],
  breakables: [{ id: 'cw1', x: 1330, y: 190, w: 20, h: 110 }],
  riftFields: [
    {
      id: 'fs3',
      rect: { x: 4320, y: 220, w: 60, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 4350, y: 160 },
      nodeCoverable: false,
    },
    {
      id: 'fs1',
      rect: { x: 1270, y: 190, w: 60, h: 110 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1300, y: 190 },
      nodeCoverable: false,
    },
  ],
  switches: [
    {
      id: 'p1',
      x: 1360,
      y: 300,
      width: 120,
      color: 'amber',
      label: 'P1',
      wirePoints: [
        { x: 1420, y: 300 },
        { x: 1420, y: 230 },
        { x: 1120, y: 230 },
      ],
    },
    {
      id: 'p3',
      x: 4400,
      y: 300,
      width: 120,
      color: 'amber',
      label: 'P3',
      wirePoints: [
        { x: 4460, y: 300 },
        { x: 4460, y: 230 },
        { x: 4120, y: 230 },
      ],
    },
    {
      id: 'p2',
      x: 3070,
      y: 300,
      width: 220,
      color: 'amber',
      label: 'P2',
      wirePoints: [
        { x: 3230, y: 300 },
        { x: 3230, y: 230 },
        { x: 2800, y: 230 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'sp1', x: 560, y: 440, width: 40, orientation: 'up' },
    { id: 'sp2', x: 2280, y: 440, width: 40, orientation: 'up' },
    // Crystal over P2's door: nobody hauled up to IC walks the roof.
    { id: 'sp-door-2', x: 3040, y: 160, width: 260, orientation: 'up' },
    { id: 'sp5', x: 3620, y: 440, width: 40, orientation: 'up' },
  ],
  crates: [{ id: 'ic', x: 3040, y: 120, size: 40, material: 'stone' }],
  // Echo 2's mark under IC: a brace, so a lone reel strains, never hauls.
  braces: [{ id: 'br-ic', x: 2880, y: 300, width: 40 }],
  sentinels: [],
  key: null,
  boulders: [
    {
      id: 'b1',
      x: 40,
      y: 360,
      dir: 1,
      trigger: { segmentTick: 30 },
      segment: 0,
    },
    { id: 'b2', x: 1080, y: 162, dir: 1, trigger: 'p1', segment: 0 },
    {
      id: 'b3',
      x: 1700,
      y: 360,
      dir: 1,
      trigger: { segmentTick: 30 },
      segment: 1,
    },
    {
      id: 'b4',
      x: 2760,
      y: 162,
      dir: 1,
      trigger: 'p2',
      segment: 1,
      speed: 260,
    },
    {
      id: 'b5',
      x: 3300,
      y: 360,
      dir: 1,
      trigger: { segmentTick: 60 },
      segment: 2,
    },
    { id: 'b6', x: 4080, y: 162, dir: 1, trigger: 'p3', segment: 2 },
  ],
  exit: {
    x: 4740,
    y: 160,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A statue on the crystal stops the first boulder. Lay it before you start the slow thing.',
    'The plate at each climb lets the second boulder go. Its brake must be in place first.',
    'The stone crate needs two chains: stand on the brace together.',
    'In the low door, an echo frozen mid-hop is a turnstile: you walk under, the boulder can’t.',
  ],
};

/** Anchor at 45° into the timber, hook it, haul and swing up onto the top. */
const anchorClimb = (hand: number, reel = 45): WaypointAction[] => [
  { kind: 'runTo', x: hand },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'anchor' },
  { kind: 'wait', ticks: 40 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 10 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 30 },
];

/** Segment 1's lane: hop the statue on SP1. */
const lane1: WaypointAction[] = [
  { kind: 'runTo', x: 500 },
  { kind: 'jumpTo', x: 640 },
];

/** Segment 2: down the shaft, over the statue on SP2, up W3a. */
const lane2: WaypointAction[] = [
  { kind: 'runTo', x: 2000 },
  { kind: 'runTo', x: 2220, maxTicks: 200 },
  { kind: 'jumpTo', x: 2360 },
  ...anchorClimb(2433),
];

/** Segment 3: down the shaft, over the statue on SP5, up W4. */
const lane3: WaypointAction[] = [
  { kind: 'runTo', x: 3500 },
  { kind: 'runTo', x: 3560, maxTicks: 200 },
  { kind: 'jumpTo', x: 3700 },
  ...anchorClimb(3753),
];

/** Ticks echo 2 reels the stone (it strains until you add your chain). */
const IC_REEL = 100;

/** Ticks echo 2 stands in FS3 before its hop (its ring fills mid-hop). */
const TURNSTILE_WAIT = 44;

export const DAILY_040_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Statue on SP1: B1 stops behind it',
          actions: [{ kind: 'runTo', x: 580, maxTicks: 200 }],
        },
        {
          roleLabel: 'Stalls standing in FS1: B2 stops against it',
          actions: [
            ...lane1,
            ...anchorClimb(753),
            { kind: 'runTo', x: 1300 },
            { kind: 'wait', ticks: 70 },
          ],
        },
      ],
      finalPlayer: [
        ...lane1,
        ...anchorClimb(753),
        { kind: 'runTo', x: 1240 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        { kind: 'jumpTo', x: 1322 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy' },
        { kind: 'waitForBreakable', id: 'cw1' },
        ...anchorClimb(1433),
        { kind: 'runTo', x: 1940 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Statue on SP2: B3 stops behind it',
          actions: [{ kind: 'runTo', x: 2300, maxTicks: 300 }],
        },
        {
          roleLabel:
            'Hooks the stone IC from the brace; you reel it down together',
          actions: [
            ...lane2,
            { kind: 'runTo', x: 2899 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: IC_REEL },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        ...lane2,
        { kind: 'runTo', x: 2899 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'waitForChain', until: 'stowed' },
        { kind: 'runTo', x: 2960 },
        { kind: 'jumpTo', x: 3090 },
        { kind: 'runTo', x: 3240 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForSwitch', switchId: 'tb2' },
        { kind: 'runTo', x: 3330 },
        { kind: 'jumpTo', x: 3440 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Statue on SP5: B5 stops behind it',
          actions: [
            { kind: 'runTo', x: 3500 },
            { kind: 'runTo', x: 3640, maxTicks: 300 },
          ],
        },
        {
          roleLabel:
            'Hops in FS3 and stalls mid-air: the turnstile B6 stops on',
          actions: [
            ...lane3,
            { kind: 'runTo', x: 4350 },
            { kind: 'wait', ticks: TURNSTILE_WAIT },
            { kind: 'jump' },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        ...lane3,
        { kind: 'runTo', x: 4280 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        ...anchorClimb(4453),
        { kind: 'runTo', x: 4774 },
      ],
    },
  ],
};
