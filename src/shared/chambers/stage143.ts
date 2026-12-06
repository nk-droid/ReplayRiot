import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Gilded iron: Anchor Arrows snap on it and hooks clank off. */
const iron = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), material: 'metal' });

/** A one-way gilded sill: you jump up through it and stand on top. */
const sill = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  ...ledge(id, x, y, width),
  material: 'metal',
});

/** The 2 s processional beat every blade and hammer keeps. */
const BEAT = 120;

/**
 * Stage 143 · The Long Hall (plans/campaign/stages/stage_143.md). The
 * Sovereign's processional, six screens in three beacon segments, every
 * blade and hammer on the same 2 s beat. No new mechanics.
 *
 * - The Pendulum Colonnade: P1 and P3 you hop on the beat. P2 and P4 sweep
 *   80 px passages under crystal-capped shelves, too long to time. Echo 1
 *   waits on a gilded sill between P1 and P2, steps onto P2's perch inside
 *   the grey field G2 as the blade leaves it and freezes there: P2 stops
 *   against it at its high swing. Echo 2 does the same on P4's perch. You
 *   wait in the pocket between each pair of blades and walk the passages.
 * - The Crusher Nave: C1 and C3 lift for a blink; only iron under them lets
 *   anyone by, and iron needs two shoulders. Echo 1 shoulders IC-1 (alone it
 *   only strains), echo 2 joins and IC-1 jams C1, then echo 2 shoulders
 *   IC-2 and you join it at C3. C2 you time. TU2 watches the haste strip:
 *   your Stun Arrow from the strip's west edge (out of its range) blinds it
 *   2.5 s while you cross C4, the Sovereign's Fist, in haste and reach B2.
 * - The Honour Guard: in the low hall nobody gets over a rook. Echoes 1 and
 *   2 topple R1 from br-1, echo 2 hooks R2 from br-2 and you add the second
 *   chain. Shoot T-PG and walk through the processional gate.
 * - Secret: topple R2 under the ceiling niche (hook it from br-2 as it
 *   walks under the gap) and leap from its block for the gold.
 *
 * Changes from the doc (each one keeps an echo needed, an echo alive or a
 * route playable):
 * - P2 is stopped by a stalled echo, not a statue (a statue is a dead
 *   echo): both stops are grey-field perches.
 * - The doc's floor pedestals blocked the corridor (pedestal and frozen
 *   echo 118 px tall, the halted blade beside them), so each perch is the
 *   west end of a one-way sill at y 318 over a low passage (stage 31's
 *   build), and the pivots hang at y 140 (doc 100): with the doc's 260 px
 *   arm a blade grazed the floor only within ±14° and every blade could be
 *   timed or hopped, so no stop was needed.
 * - P1 and P3 pivot at x 330 and 1130 (doc 400, 1200): each pair now leaves
 *   a safe pocket on the floor and the sill between its blades; with the
 *   doc's spacing P1's east apex swept P2's perch. The pairs swing as
 *   scissors (P1's east apex meets P2's west apex; P3's meets P4's) instead
 *   of the 0/30/60/90 wave, so a perch is swept once a beat.
 * - C1 and C3 lift for 6 ticks (doc 0.7 s) and IC-1 and IC-2 sit flush west
 *   of them (no shelf): with timeable crushers no jam was needed, and a jam
 *   one actor can make alone never needs an echo.
 * - TU2 is blinded by your Stun Arrow (the doc's own alternative) and is a
 *   ceiling mount at (3600, 116), range 380: the doc's decoy took the bolt
 *   (an echo death), and any bolt-proof decoy spot let a lone runner bait a
 *   shot and cross in the reload.
 * - C4 is 120 px wide and up 35 ticks (doc 40 px, 18 ticks): hasted you
 *   have 12 start ticks, at a run none (the doc's gave 8 and 3).
 * - The honour guard spawns at x 3880, out of TU2's range (B2 is in it).
 * - br-2 is at x 4870–4950 (doc 4700–4780) and R2 walks 5040–5300 (doc
 *   4900–5300), starting at 5300 facing west: from the doc's brace a 360 px
 *   chain never reached R2 under the niche. R1 is toppled by both echoes
 *   (doc: echo 1 and you), so echo 2 can reach br-2 in its own recording.
 * - T-PG hangs at y 390 (doc 360) so a level shot lights it; the gold sits
 *   at (5280, 240) in a pocket 120 px deep (doc 278: a floor jump took it).
 */
export const STAGE_143: LevelDef = {
  id: 'throne-long-hall',
  dayLabel: 'Lv 143 • Sovereign Throne',
  title: 'The Long Hall',
  subtitle: 'One beat, six screens. Make the gauntlet stop.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 5760,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 50000,
  parMoves: 110,
  echoVault: true,
  corruption: true,
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  spawn: spawnOn(46, 420),
  segments: [
    {
      id: 'pendulum-colonnade',
      title: 'The Pendulum Colonnade',
      spawn: spawnOn(46, 420),
      maxClones: 2,
      beacon: { x: 1860, y: 420 },
    },
    {
      id: 'crusher-nave',
      title: 'The Crusher Nave',
      spawn: spawnOn(1846, 420),
      maxClones: 2,
      beacon: { x: 3800, y: 420 },
    },
    {
      id: 'honour-guard',
      title: 'The Honour Guard',
      spawn: spawnOn(3866, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    iron('lh-wall-w', 0, 0, 25, 540),
    iron('lh-wall-e', 5735, 0, 25, 540),
    iron('lh-floor', 25, 420, 5710, 120),
    // Segments 1–2: the hall's ceiling.
    iron('lh-ceil-12', 25, 0, 3815, 100),
    // Segment 1: P2's and P4's low passages. A crystal-capped shelf over
    // each blade's floor sweep, and at its west end a one-way perch inside
    // a grey field, where the blade's high swing meets whoever stands there.
    sill('lh-sill2', 548, 318, 112),
    iron('lh-shelf2', 660, 318, 340, 22),
    sill('lh-sill4', 1348, 318, 112),
    iron('lh-shelf4', 1460, 318, 340, 22),
    // Segment 3: the honour guard's low hall and the niche over R2's beat.
    iron('lh-ceil-3a', 3840, 0, 1400, 320),
    iron('lh-niche-top', 5240, 0, 80, 200),
    iron('lh-ceil-3b', 5320, 0, 415, 320),
    {
      id: 'PG',
      x: 5600,
      y: 320,
      width: 40,
      height: 100,
      style: 'bridge',
      controlledBySwitchId: 'T-PG',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [
    { id: 'lh-caps2', x: 660, y: 318, width: 340, orientation: 'up' },
    { id: 'lh-caps4', x: 1460, y: 318, width: 340, orientation: 'up' },
  ],
  riftFields: [
    {
      id: 'G2',
      rect: { x: 600, y: 262, w: 60, h: 48 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 654, y: 268 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'G4',
      rect: { x: 1400, y: 262, w: 60, h: 48 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1454, y: 268 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  pendulums: [
    {
      id: 'P1',
      pivot: { x: 330, y: 140 },
      length: 260,
      amplitude: 45,
      period: BEAT,
      phase: 10,
    },
    {
      id: 'P2',
      pivot: { x: 800, y: 140 },
      length: 260,
      amplitude: 45,
      period: BEAT,
      phase: 70,
    },
    {
      id: 'P3',
      pivot: { x: 1130, y: 140 },
      length: 260,
      amplitude: 45,
      period: BEAT,
      phase: 36,
    },
    {
      id: 'P4',
      pivot: { x: 1600, y: 140 },
      length: 260,
      amplitude: 45,
      period: BEAT,
      phase: 96,
    },
  ],
  crushers: [
    // C1 and C3 lift for a blink: only iron under them lets anyone by.
    {
      id: 'C1',
      x: 2180,
      topY: 100,
      bottomY: 420,
      periodTicks: BEAT,
      firstSlamTick: 0,
      slamTicks: BEAT - 6,
    },
    {
      id: 'C2',
      x: 2580,
      topY: 100,
      bottomY: 420,
      periodTicks: BEAT,
      firstSlamTick: 0,
      slamTicks: BEAT - 42,
    },
    {
      id: 'C3',
      x: 2980,
      topY: 100,
      bottomY: 420,
      periodTicks: BEAT,
      firstSlamTick: 0,
      slamTicks: BEAT - 6,
    },
    // C4, the Sovereign's Fist: a wide hammer, fair only inside the haste
    // strip (hasted you have 0.2 s to start across; at a run, never).
    {
      id: 'C4',
      x: 3340,
      width: 120,
      topY: 100,
      bottomY: 420,
      periodTicks: BEAT,
      firstSlamTick: 0,
      slamTicks: BEAT - 35,
    },
  ],
  crates: [
    { id: 'IC-1', x: 2140, y: 380, size: 40, material: 'iron' },
    { id: 'IC-2', x: 2940, y: 380, size: 40, material: 'iron' },
  ],
  hasteFields: [
    { id: 'hf-fist', x: 3300, y: 220, width: 200, height: 200, boost: 1.5 },
  ],
  turrets: [{ id: 'TU2', x: 3600, y: 116, mount: 'ceiling', range: 380 }],
  braces: [
    { id: 'br-1', x: 4000, y: 420, width: 80 },
    { id: 'br-2', x: 4870, y: 420, width: 80 },
  ],
  rooks: [
    { id: 'R1', x: 4300, y: 420, dir: 1, speed: 60, minX: 4200, maxX: 4600 },
    { id: 'R2', x: 5300, y: 420, dir: -1, speed: 60, minX: 5040, maxX: 5300 },
  ],
  targets: [{ id: 'T-PG', x: 5560, y: 390, ticks: 240 }],
  sentinels: [],
  key: null,
  goldFragment: { x: 5280, y: 240 },
  exit: {
    x: 5700,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A grey perch waits at the top of the second and fourth blades’ swing. An echo that stands there freezes, and the blade stops on it, high over the passage.',
    'Iron needs two shoulders. Shove each crate under its hammer, then stun the turret from the edge of the strip and cross the Fist in haste.',
    'No jumping a rook in the low hall. Two chains from behind topple it; hop the block before it rises.',
  ],
};

export const STAGE_143_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Freezes on P2’s perch: the blade stops high',
          actions: [
            { kind: 'runTo', x: 100 },
            { kind: 'waitUntil', tick: 14 },
            { kind: 'runTo', x: 200 },
            { kind: 'jumpTo', x: 420 },
            { kind: 'runTo', x: 565 },
            { kind: 'jump', holdJumpTicks: 18 },
            { kind: 'waitUntil', tick: 160 },
            { kind: 'runTo', x: 638 },
            { kind: 'wait', ticks: 60 },
          ],
        },
        {
          roleLabel: 'Freezes on P4’s perch: the second blade stops high',
          actions: [
            { kind: 'runTo', x: 100 },
            { kind: 'waitUntil', tick: 14 },
            { kind: 'runTo', x: 200 },
            { kind: 'jumpTo', x: 420 },
            { kind: 'runTo', x: 565 },
            {
              kind: 'waitForPendulum',
              id: 'P2',
              until: 'halted',
              maxTicks: 400,
            },
            { kind: 'runTo', x: 900 },
            { kind: 'runTo', x: 1000 },
            { kind: 'jumpTo', x: 1220 },
            { kind: 'runTo', x: 1365 },
            { kind: 'jump', holdJumpTicks: 18 },
            { kind: 'waitUntil', tick: 482 },
            { kind: 'runTo', x: 1438 },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 100 },
        { kind: 'waitUntil', tick: 21 },
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 420 },
        { kind: 'runTo', x: 565 },
        { kind: 'waitForPendulum', id: 'P2', until: 'halted', maxTicks: 400 },
        { kind: 'runTo', x: 900 },
        { kind: 'runTo', x: 1000 },
        { kind: 'jumpTo', x: 1220 },
        { kind: 'runTo', x: 1365 },
        { kind: 'waitForPendulum', id: 'P4', until: 'halted', maxTicks: 400 },
        { kind: 'runTo', x: 1860 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'First shoulder on IC-1 (alone it only strains)',
          actions: [
            { kind: 'runTo', x: 2126 },
            { kind: 'walk', dir: 1, ticks: 20 },
          ],
        },
        {
          roleLabel: 'Second shoulder: IC-1 jams C1; first shoulder on IC-2',
          actions: [
            { kind: 'runTo', x: 2126 },
            { kind: 'walk', dir: 1, ticks: 12 },
            {
              kind: 'waitForCrusher',
              id: 'C1',
              phase: 'jammed',
              maxTicks: 200,
            },
            { kind: 'jumpTo', x: 2290 },
            { kind: 'runTo', x: 2540 },
            { kind: 'waitForCrusher', id: 'C2', phase: 'slam', maxTicks: 200 },
            { kind: 'waitForCrusher', id: 'C2', phase: 'up', maxTicks: 200 },
            { kind: 'runTo', x: 2926 },
            { kind: 'walk', dir: 1, ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2120 },
        { kind: 'waitForCrusher', id: 'C1', phase: 'jammed', maxTicks: 200 },
        { kind: 'jumpTo', x: 2290 },
        { kind: 'runTo', x: 2540 },
        { kind: 'waitForCrusher', id: 'C2', phase: 'slam', maxTicks: 200 },
        { kind: 'waitForCrusher', id: 'C2', phase: 'up', maxTicks: 200 },
        { kind: 'runTo', x: 2926 },
        { kind: 'walk', dir: 1, ticks: 12 },
        { kind: 'waitForCrusher', id: 'C3', phase: 'jammed', maxTicks: 200 },
        { kind: 'jumpTo', x: 3090 },
        { kind: 'runTo', x: 3315 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForTurret', id: 'TU2', until: 'stunned', maxTicks: 120 },
        { kind: 'waitForCrusher', id: 'C4', phase: 'slam', maxTicks: 200 },
        { kind: 'waitForCrusher', id: 'C4', phase: 'up', maxTicks: 200 },
        { kind: 'runTo', x: 3800 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'First chain on R1 from br-1 (braced, blind)',
          actions: [
            { kind: 'runTo', x: 4040 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 50 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 36 },
            { kind: 'chain', action: 'release' },
          ],
        },
        {
          roleLabel: 'Topples R1 with echo 1, then the first chain on R2',
          actions: [
            { kind: 'runTo', x: 4040 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 58 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 30 },
            { kind: 'chain', action: 'release' },
            { kind: 'waitForRook', id: 'R1', mode: 'down', maxTicks: 60 },
            { kind: 'runTo', x: 4292 },
            { kind: 'jumpTo', x: 4440 },
            { kind: 'runTo', x: 4910 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForRook', id: 'R2', x: 5080, dir: 1, maxTicks: 300 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 40 },
            { kind: 'chain', action: 'release' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 3990 },
        { kind: 'waitForRook', id: 'R1', mode: 'down', maxTicks: 200 },
        { kind: 'runTo', x: 4292 },
        { kind: 'jumpTo', x: 4440 },
        { kind: 'runTo', x: 4900 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRook', id: 'R2', parked: true, maxTicks: 200 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 24 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForRook', id: 'R2', mode: 'down', maxTicks: 60 },
        { kind: 'runTo', x: 5050 },
        { kind: 'jumpTo', x: 5200 },
        { kind: 'runTo', x: 5360 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 5700 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
};
