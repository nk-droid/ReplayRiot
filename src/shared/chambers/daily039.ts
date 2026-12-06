import type { LaserDef, LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Echo glass: holds your echoes, you walk through it. */
const echoGlass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  solidFor: 'echoes',
});

/** A pulse beam, on `on` ticks then off `off`, from `offset`. */
const beam = (
  id: string,
  x: number,
  y1: number,
  y2: number,
  on: number,
  off: number,
  offset = 0
): LaserDef => ({
  id,
  x1: x,
  y1,
  x2: x,
  y2,
  controlledBySwitchIds: [],
  pulse: { onTicks: on, offTicks: off, offsetTicks: offset },
});

/** A maintenance beam: on 5 s, dark 1 s (the slow roads' cost). */
const slowBeam = (
  id: string,
  x: number,
  y1: number,
  y2: number,
  offset: number
) => beam(id, x, y1, y2, 300, 60, offset);

/**
 * Daily 39 · Long Haul (plans/daily/challenges/daily_039.md), Week 6 day 4.
 * Eight screens, four beacon segments, four sundials (`SegmentDef
 * .budgetTicks`): reach each beacon, and the exit, inside its segment's
 * budget (18, 16, 14 and 15 s) or the sand runs out and the run fails. Each
 * segment has a slow road only you can walk (a catwalk of 5 s-on beams, or
 * the maintenance lift) that misses its sundial, and a fast road that two
 * echoes open (one in the last).
 *
 * - The Sluice Tunnel: echo 1 stands on PA (gate GA open); echo 2 runs into
 *   sentinel SA, which eats it and dozes 3 s; you pass it and cross LA on a
 *   dark beat. B1 at 457 ticks (budget 1080; the catwalk 1230).
 * - The Swing Span: echo 1 swings from R1, hooks R2 as it lets go and hangs
 *   beside the pier; echo 2 lights the timer bullseye TBB from the near lip
 *   as you land (GB stays open 4 s). You swing from R1, throw level into
 *   echo 1's body, swing under the pier onto the far lip and on through GB
 *   and LB2. B2 at 703 (budget 960; the catwalk 1276).
 * - The Lock Ladder: everyone crosses LC1 on a dark beat. Echo 1 stands at
 *   W3's foot; echo 2 climbs it, fires a step into W4's panel and stands on
 *   W3. You climb echo 1, W3, echo 2 and the step onto the canal, hurdle
 *   sentinel SC as it charges and jump the lift shaft. B3 at 710 (budget
 *   840; the lift 1075).
 * - The Clock Reach: echo 1 stands 10 ticks in the grey static on the pit's
 *   lip and jumps; its ring fills mid-air and it stalls, a stone over pit
 *   P4. You hop lip, stone, far lip and cross LF. Exit at 544 (budget 900;
 *   the walkway 1218).
 *
 * Changes from the doc:
 * - Timed beacons are `SegmentDef.budgetTicks` (doc: `beacons[].requires
 *   .maxSegmentTicks`; a segment's `requires` holds a beacon on plates and
 *   shuts the exit). At the budget the run fails ('sundial') rather than
 *   leaving the beacon dark, so a late run ends at once.
 * - No Stun Arrows (quiver Resonance ×4; doc Stun with Resonance ×2): with
 *   them you stun SA yourself, and one echo on PA cleared segment 1 in 817
 *   ticks, inside its 18 s. SC is hurdled instead (the canal is open sky).
 * - The slow roads are runner-only (echo glass at each stair and the tunnel
 *   mouth: an echo shorting a 5 s beam would make a slow road fast) and are
 *   catwalks of 5 s-on beams (doc: zigzag ledges, a stair down into the
 *   chasm), except segment 3's lift, which leaves the tunnel floor at 7.5 s
 *   and climbs 24 px/s (doc 30, on a switch).
 * - Segment 1's tunnel is 76 px tall (doc 100) so SA can't be hurdled; PA
 *   is on the tunnel floor before GA (doc: a side alcove).
 * - Segment 2 is daily 17's pit A (pier, lips and rings shifted 2000 px
 *   east and 40 px down), tuned for Chain II's Ratchet. The doc's R2 is
 *   386 px from the lip, past a 280 px throw, so echo 1 hooks it off R1;
 *   you swing on echo 1's body rather than standing on it (doc: hung
 *   head-flush as a floor). Echo 2 stays on the near lip and lights TBB
 *   (doc: it crosses first); GB is at x 3400 (doc 3100), more than 4 s from
 *   anywhere you could shoot TBB yourself, so your own shot has always run
 *   out when you reach GB.
 * - Segment 3: W3 is a 50 px lintel over the tunnel mouth (top 310, doc
 *   300) so a climber on echo 1 clears its face. W4 rises 170 px over it to
 *   the canal (y 140; doc 160 and three arrow steps): its panel takes steps
 *   only at y 146–186, out of a jump from W3 and in reach from echo 2's
 *   head, so echo 2 is the second rung and one arrow the third.
 * - Segment 4: the culvert starts at 6640 (doc 6560) so you land on the lip
 *   before it, and the walkway is at y 140, level with the canal (doc 200).
 * - Left out: the sand-dial beacon art (a drawn dial over the beacon and a
 *   HUD pill stand in), primer cards, the Rift Fragment, silver map fragment
 *   and Spirit Ink rewards, and a second frozen echo blocking the culvert.
 */
export const DAILY_039: LevelDef = {
  id: 'daily-039-long-haul',
  dayLabel: 'Daily 86 • Clockwork Gauntlet',
  title: 'Long Haul',
  subtitle: 'Eight screens, four clocks. The slow road never makes it.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 7680,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 63000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  quiver: { stun: 0, resonance: 4 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(220, 440),
  segments: [
    {
      id: 'sluice',
      title: 'The Sluice Tunnel',
      spawn: spawnOn(220, 440),
      maxClones: 2,
      beacon: { x: 1860, y: 440 },
      budgetTicks: 1080,
    },
    {
      id: 'span',
      title: 'The Swing Span',
      spawn: spawnOn(1846, 440),
      maxClones: 2,
      beacon: { x: 3780, y: 440 },
      budgetTicks: 960,
    },
    {
      id: 'ladder',
      title: 'The Lock Ladder',
      spawn: spawnOn(3766, 440),
      maxClones: 2,
      beacon: { x: 5700, y: 140 },
      budgetTicks: 840,
    },
    {
      id: 'reach',
      title: 'The Clock Reach',
      spawn: spawnOn(5686, 140),
      maxClones: 2,
      budgetTicks: 900,
    },
  ],
  platforms: [
    block('lh-wall-w', 0, 0, 40),
    // Segment 1: the hall, the tunnel vault and the catwalk on its roof.
    block('lh-floor-1', 40, 440, 1880),
    block('lh-step-1', 40, 360, 120, 80),
    block('lh-bridge-1', 160, 280, 140, 20),
    echoGlass('lh-glass-1', 148, 300, 12, 140),
    block('lh-vault-1', 300, 280, 1500, 84),
    {
      id: 'ga',
      x: 700,
      y: 364,
      width: 20,
      height: 76,
      style: 'bridge',
      controlledBySwitchId: 'pa',
      behavior: 'retract',
    },
    // Segment 2: the near lip, the chasm's pier, the far lip and gate GB;
    // the catwalk overhead and its stair (echo glass under the first step).
    block('lh-floor-2w', 1920, 440, 280),
    block('lh-pier', 2566, 140, 20, 290),
    ledge('lh-st-1', 1900, 360, 80),
    echoGlass('lh-glass-2', 1900, 386, 80, 10),
    echoGlass('lh-glass-2w', 1888, 200, 12, 196),
    echoGlass('lh-glass-2e', 1980, 200, 12, 196),
    ledge('lh-st-2', 1990, 280, 80),
    ledge('lh-st-3', 1900, 200, 80),
    block('lh-cat-2', 1990, 120, 1730, 20),
    {
      id: 'gb',
      x: 3400,
      y: 140,
      width: 20,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'tbb',
      behavior: 'retract',
    },
    // Segments 2 to 4: the far lip, the lock and the canal's tunnel floor.
    block('lh-floor-2e', 2640, 440, 3120),
    // Segment 3: W3 (an echo's step) over the tunnel mouth, W4 and the
    // canal (another echo's step and an arrow), the lift shaft.
    block('lh-w3', 4600, 310, 200, 50),
    echoGlass('lh-glass-3', 4600, 360, 12, 80),
    block('lh-canal-a', 4800, 140, 680, 220),
    block('lh-canal-b', 5580, 140, 180, 300),
    // Segment 4: the near lip, pit P4, the culvert, the high walkway.
    block('lh-floor-4', 5760, 440, 440),
    block('lh-floor-4e', 6560, 440, 1080),
    block('lh-culvert', 6640, 300, 160, 100),
    block('lh-walk-4', 5840, 140, 1560, 20),
    echoGlass('lh-glass-4', 5840, 0, 12, 140),
    block('lh-wall-e', 7640, 0, 40),
  ],
  movers: [
    // The maintenance lift: it leaves the tunnel floor late and climbs slowly.
    {
      id: 'gl',
      width: 96,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 5530, y: 450 },
        { x: 5530, y: 150 },
      ],
      speed: 24,
      startTick: 450,
      pauseTicks: 60,
    },
  ],
  panels: [{ id: 'w4p', x: 4780, y: 146, width: 20, height: 40 }],
  rings: [
    { id: 'r1', x: 2330, y: 280 },
    { id: 'r2', x: 2540, y: 237 },
  ],
  targets: [{ id: 'tbb', x: 2150, y: 280, ticks: 240 }],
  riftFields: [
    {
      id: 'fs',
      rect: { x: 6160, y: 300, w: 280, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 6440, y: 300 },
      nodeCoverable: false,
    },
  ],
  switches: [
    {
      id: 'pa',
      x: 460,
      y: 440,
      width: 40,
      color: 'amber',
      label: 'PA',
      wirePoints: [
        { x: 480, y: 436 },
        { x: 480, y: 368 },
        { x: 710, y: 368 },
      ],
    },
  ],
  lasers: [
    // Segment 1: the catwalk's slow beams; the tunnel's last beat.
    slowBeam('su1', 600, 120, 280, 0),
    slowBeam('su2', 1100, 120, 280, 300),
    slowBeam('su3', 1600, 120, 280, 240),
    beam('la', 1780, 364, 440, 60, 60),
    // Segment 2: the catwalk's slow beams; the far lip's beat.
    slowBeam('sv1', 2400, 0, 120, 0),
    slowBeam('sv2', 2900, 0, 120, 300),
    slowBeam('sv3', 3400, 0, 120, 240),
    beam('lb2', 3640, 300, 440, 60, 60, 30),
    // Segment 3: the lock's beat.
    beam('lc1', 4120, 300, 440, 60, 60),
    // Segment 4: the walkway's slow beams; the culvert road's last beat.
    slowBeam('lp1', 6300, 0, 140, 0),
    slowBeam('lp2', 6800, 0, 140, 300),
    slowBeam('lp3', 7300, 0, 140, 240),
    beam('lf', 7180, 300, 440, 60, 60),
  ],
  spikes: [],
  crates: [],
  sentinels: [
    {
      id: 'sa',
      x: 1200,
      y: 414,
      minX: 1000,
      maxX: 1400,
      speed: 110,
      radius: 22,
    },
    {
      id: 'sc',
      x: 5200,
      y: 114,
      minX: 5100,
      maxX: 5300,
      speed: 110,
      radius: 22,
    },
  ],
  key: null,
  exit: {
    x: 7600,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Every beacon has a sundial. The catwalks are safe and too slow: take the shortcut two echoes open.',
    'Your quiver holds Resonance only: press {swap} to nock it. No Stun Arrows, so feed the tunnel sentinel an echo.',
    'Hang an echo from the second ring, beside the pier, then swing on its body. Your own shot at the bullseye runs out before its gate.',
    'Two echoes are the lower rungs of the lock; an arrow in the panel is the top one.',
    'Freeze an echo mid-jump in the grey static: a stone over the pit.',
  ],
};

/** Segment 2: hook R1 at 45° from the lip's edge, haul up, let go at `angle`. */
const swingR1 = (
  reel: number,
  pumps: number,
  angle: number
): WaypointAction[] => [
  { kind: 'runTo', x: 2190 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  ...(pumps > 0
    ? [{ kind: 'pump' as const, times: pumps, dir: 1 as const }]
    : []),
  { kind: 'waitForSwing', dir: 1, angleDeg: angle },
  { kind: 'chain', action: 'release' },
];

/** Segment 2: echo 2's shot at TBB (GB then stays open 4 s). */
const TBB_SHOT = 400;

/** Segment 3: up to LC1 and through it on its dark second from `tick`. */
const toLock = (tick: number): WaypointAction[] => [
  { kind: 'runTo', x: 4080 },
  { kind: 'waitUntil', tick },
  { kind: 'waitForLaser', laserId: 'lc1', on: false },
];

export const DAILY_039_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Holds PA: the tunnel gate stays open',
          actions: [
            { kind: 'runTo', x: 480 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Feeds the sentinel just before you reach it',
          actions: [{ kind: 'runTo', x: 1300, maxTicks: 400 }],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 20 },
        { kind: 'runTo', x: 1700, maxTicks: 600 },
        { kind: 'waitForLaser', laserId: 'la', on: true },
        { kind: 'waitForLaser', laserId: 'la', on: false },
        { kind: 'runTo', x: 1860 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Hangs from R2 beside the pier: a ring for the chasm',
          actions: [
            ...swingR1(13, 1, 40),
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 12 },
            { kind: 'waitForChain', until: 'still' },
          ],
        },
        {
          roleLabel: 'Lights the timer bullseye as you land',
          actions: [
            { kind: 'runTo', x: 2009 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: TBB_SHOT },
            { kind: 'fire', up: true, arrow: 'resonance' },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 200 },
        ...swingR1(16, 0, 40),
        { kind: 'wait', ticks: 4 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 4 },
        { kind: 'waitForSwing', dir: 1, angleDeg: 45 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 20 },
        { kind: 'runTo', x: 3600, maxTicks: 400 },
        { kind: 'waitForLaser', laserId: 'lb2', on: false },
        { kind: 'runTo', x: 3780 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Stands at the foot of W3: the first step',
          actions: [
            ...toLock(0),
            { kind: 'runTo', x: 4568 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Climbs W3, fires a step into W4 and stands: the second',
          actions: [
            { kind: 'wait', ticks: 15 },
            ...toLock(0),
            { kind: 'runTo', x: 4510 },
            { kind: 'jumpTo', x: 4568 },
            { kind: 'jumpTo', x: 4665 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 330 },
            { kind: 'fire', up: true, arrow: 'resonance' },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        ...toLock(180),
        { kind: 'runTo', x: 4510 },
        { kind: 'jumpTo', x: 4568 },
        { kind: 'jumpTo', x: 4620 },
        { kind: 'jumpTo', x: 4665 },
        { kind: 'jumpTo', x: 4765 },
        { kind: 'jumpTo', x: 4840 },
        // Hurdle the sentinel as it charges you.
        { kind: 'runTo', x: 5090 },
        { kind: 'jumpTo', x: 5300 },
        { kind: 'runTo', x: 5440 },
        { kind: 'jumpTo', x: 5620 },
        { kind: 'runTo', x: 5700 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Freezes mid-jump over the pit: the stepping stone',
          actions: [
            { kind: 'runTo', x: 6186, maxTicks: 400 },
            { kind: 'wait', ticks: 10 },
            { kind: 'jumpTo', x: 6560, maxTicks: 80 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 6150, maxTicks: 400 },
        { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 300 },
        { kind: 'runTo', x: 6206 },
        { kind: 'jumpTo', x: 6360 },
        { kind: 'jumpTo', x: 6600 },
        { kind: 'runTo', x: 7140, maxTicks: 600 },
        { kind: 'waitForLaser', laserId: 'lf', on: false },
        { kind: 'runTo', x: 7600, maxTicks: 400 },
        { kind: 'wait', ticks: 5 },
      ],
    },
  ],
};
