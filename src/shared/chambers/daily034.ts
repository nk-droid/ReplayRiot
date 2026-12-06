import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 34 · Contagion (plans/daily/challenges/daily_034.md), Week 5 day 6.
 * The gallery needs laser LX off (floor plate PF held) and gate GK open
 * (plate PK held, on perch K over PF). PF and the scale HP weigh only
 * ferals; PK sits 120 px up, out of a feral's leap, so it wants a healthy
 * echo. A feral hunts the nearest clean actor, and the leash can be handed
 * over: lead it to PF, then step farther from it than the echo on K, and
 * it waits under the echo, holding PF. HP wants two who hunger, so at the
 * end the healthy echo drops into the feral's jaws.
 *
 * - Echo 1 walks into the crimson field Fc and stands: feral at 87.
 * - Echo 2 climbs the far-left ledges before the feral wakes, walks the
 *   catwalk and drops onto K (PK at 277). At 560 it runs off K's east end
 *   and lands ahead of the feral, which leaps on it: bitten at 629.
 * - You wait east of Fc and lead the feral along the floor (you stay
 *   nearer than echo 2 on the catwalk). As echo 2 drops onto K you run on
 *   past PF; now echo 2 is nearer, and the feral waits under K on PF (303).
 *   You climb to the gallery, cross LX and GK and drop onto perch U. After
 *   the bite both ferals run the floor to you and wait on HP beneath:
 *   the door opens at 895 (14.9 s).
 *
 * Changes from the doc:
 * - PF and HP are feral plates (`feralOnly`; the doc's are plain). On
 *   plain plates no feral was needed: echo 1 stood on PF and echo 2 on PK
 *   while you crossed, then both walked to HP (tested, 773 ticks).
 * - Perch U is stone against the east wall (doc: floor on to x 1880 past
 *   it). With floor east of U an echo standing there was a step: you hopped
 *   its head onto U, skipping the gallery, PF and PK (tested, 713 ticks,
 *   even with feral plates). The gallery is 90 px deep, its underside level
 *   with U's (y 330), so no head-hop reaches U from beneath it either.
 * - The gallery has a roof at y 100 over LX and GK (doc: open), so the
 *   beam and the gate run roof to floor and no hop from an echo's head
 *   clears them.
 * - The steps and the gallery sit 80 px further east (steps x 1000 / 1080,
 *   gallery 1160–1640, LX 1280, GK 1480; doc 1000 / 1040, 1080, 1240,
 *   1440): a feral waits right under its target, so an echo stepping off K
 *   landed on its head and was never bitten. Echo 2 now runs off K and
 *   lands on open floor ahead of it.
 * - The far-left ledges step east (x 40 / 120, catwalk from x 200) and the
 *   catwalk is a one-way ledge (doc: stacked under a stone catwalk, which
 *   no one could climb through). The floor is flat (doc: feral-sized gaps
 *   east of x 900), so the two ferals never land on each other.
 * - The run is 14.9 s (doc ≈ 22 s): echo 2 drops as soon as you are on
 *   U (doc: at 17 s).
 * - Left out: the ferals' red target threads, the Ember Tip reward. Post
 *   T is placed (the doc's backup tether) but the solution doesn't use it.
 */
export const DAILY_034: LevelDef = {
  id: 'daily-034-contagion',
  dayLabel: 'Daily 44 • Static Bloom',
  title: 'Contagion',
  subtitle: 'Hand the leash over. Let the sickness spread at the last second.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 24000,
  parMoves: 26,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(80, 440),
  platforms: [
    block('ct-wall-w', 0, 0, 40),
    block('ct-floor', 40, 440, 1720),
    // The high catwalk and its ledges at the far left.
    ledge('ct-l1', 40, 360, 80),
    ledge('ct-l2', 120, 280, 80),
    ledge('ct-catwalk', 200, 200, 560),
    // Perch K under the catwalk's end: 120 px over the floor.
    ledge('ct-k', 760, 320, 80),
    // Steps up to the gallery, the gallery and its roof.
    ledge('ct-step-1', 1000, 360, 80),
    ledge('ct-step-2', 1080, 280, 80),
    block('ct-gallery', 1160, 240, 480, 90),
    block('ct-roof', 1200, 0, 440, 100),
    {
      id: 'gk',
      x: 1480,
      y: 100,
      width: 20,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'pk',
      behavior: 'retract',
    },
    // Perch U over the scale, against the east wall.
    block('ct-u', 1640, 310, 120, 20),
    block('ct-wall-e', 1760, 0, 160),
  ],
  switches: [
    {
      id: 'pk',
      x: 760,
      y: 320,
      width: 80,
      color: 'cyan',
      label: 'PK',
      wirePoints: [
        { x: 800, y: 324 },
        { x: 800, y: 340 },
        { x: 1490, y: 340 },
        { x: 1490, y: 240 },
      ],
    },
    {
      id: 'pf',
      x: 760,
      y: 440,
      width: 80,
      color: 'magenta',
      label: 'PF',
      feralOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 800, y: 444 },
        { x: 800, y: 460 },
        { x: 1280, y: 460 },
        { x: 1280, y: 330 },
      ],
    },
    {
      id: 'hp',
      x: 1640,
      y: 440,
      width: 120,
      color: 'magenta',
      label: 'HP',
      weight: 2,
      feralOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 1700, y: 444 },
        { x: 1700, y: 460 },
        { x: 1780, y: 460 },
        { x: 1780, y: 330 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fc',
      rect: { x: 200, y: 340, w: 80, h: 100 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 280, y: 340 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  posts: [{ id: 't', x: 680, y: 440 }],
  lasers: [
    {
      id: 'lx',
      x1: 1280,
      y1: 100,
      x2: 1280,
      y2: 240,
      controlledBySwitchIds: ['pf'],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1700,
    y: 310,
    width: 68,
    height: 86,
    requiredSwitchIds: ['hp'],
    requiresKey: false,
  },
  hints: [
    'The scale and the floor plate weigh only the hungry. The perch plate wants a healthy echo.',
    'A feral hunts whoever is nearest. Step farther away than your echo on the perch and the leash is theirs.',
    'Two who hunger: when you are safe, let the healthy echo drop.',
  ],
};

export const DAILY_034_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Turns feral in the crimson field',
      actions: [{ kind: 'runTo', x: 240 }, { kind: 'wait', ticks: 200 }],
    },
    {
      roleLabel: 'Holds PK on the perch, then drops to be bitten',
      actions: [
        { kind: 'wait', ticks: 2 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 240 },
        { kind: 'runTo', x: 800 },
        { kind: 'waitUntil', tick: 560 },
        { kind: 'runTo', x: 970, maxTicks: 60 },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 330 },
    { kind: 'waitForClone', clone: 0, strain: 'feral' },
    { kind: 'wait', ticks: 25 },
    { kind: 'runTo', x: 960 },
    { kind: 'jumpTo', x: 1040 },
    { kind: 'jumpTo', x: 1120 },
    { kind: 'jumpTo', x: 1190 },
    { kind: 'runTo', x: 1700 },
    { kind: 'wait', ticks: 600 },
  ],
};
