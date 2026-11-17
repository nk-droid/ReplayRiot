import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Both presses: up 120, glow 30, then a 15-tick slam and 15 down. */
const PRESS = {
  topY: 300,
  bottomY: 420,
  periodTicks: 180,
  slamTicks: 30,
  telegraphTicks: 30,
};

/**
 * Stage 61 · The Snag (plans/campaign/stages/stage_061.md). No static here:
 * the lesson is the paradox snag. An echo held more than 48 px off the
 * path it remembers for a second freezes into Stall where it stands, and
 * a crusher can't flatten stone.
 *
 * - The first press: echo 2 pushes crate CR1 down chute 1; it lands
 *   against the crawl's lintel, one step past press plate R1. Echo 1 walks
 *   out under C1 as it lifts, bumps the crate on R1, its drift ghost walks
 *   on into the crawl, and it snags into stone on R1: G1 rises and every
 *   slam of C1 jams on it.
 * - The second press: echo 2 fetches the Chrono-Key from the reliquary
 *   beyond C2 and walks back. Between its two passes you push CR2 down
 *   chute 2 from the walkway; on the way back it bumps the crate on P2,
 *   snags, G2 rises and C2 jams. You walk the walkway out with the key.
 *
 * Changes from the doc:
 * - R1 and P2 are press plates (`stoneOnly`): only stone holds them. With
 *   ordinary plates an echo that simply stood on R1 (or P2) held its gate
 *   for the 150 ticks before the slam crushed it, long enough for you to
 *   walk through, so neither snag was needed.
 * - A 10 × 10 curb on each chute's far lip (x 640, x 1388). A crate
 *   pushed at a run moves 4 px a tick and skimmed the 68 px chute onto
 *   the far side, lost for good; now it stops over the chute and drops
 *   against the lintel, clear of the crusher's column.
 * - G1's lintel caps a jump across the 140 px gap behind it (80 px of
 *   headroom), so the route drops through the gap onto L1 and hops up to
 *   the walkway, as the doc's L1 allows.
 * - A wall closes the corridor's west end (x 0–25).
 * - Left out: the gold fragment in crawl 1 and its skull niche, the
 *   discarded-echo window silhouette, crusher grinding audio.
 */
export const STAGE_061: LevelDef = {
  id: 'the-snag',
  dayLabel: 'Lv 61 • Catacombs',
  title: 'The Snag',
  subtitle: 'Block an echo and it turns to stone where you stopped it.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 18000,
  parMoves: 30,
  echoVault: true,
  corruption: true,
  teaches: ['paradox-snag', 'drift-ghost'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('sn-wall', 0, 0, 25),
    block('sn-floor1', 25, 420, 855),
    { id: 'sn-step', x: 140, y: 340, width: 60, height: 80, style: 'stone' },
    // The shelf (the slab's top) with chute 1 at x 572–640.
    {
      id: 'sn-shelf-a',
      x: 200,
      y: 260,
      width: 372,
      height: 40,
      style: 'stone',
    },
    {
      id: 'sn-shelf-b',
      x: 640,
      y: 260,
      width: 240,
      height: 40,
      style: 'stone',
    },
    // A curb on chute 1's far lip: a crate pushed at a run stops over the
    // chute and drops (it skimmed across the 68 px gap onto shelf B).
    { id: 'sn-curb-1', x: 640, y: 250, width: 10, height: 10, style: 'stone' },
    // Crawl 1's roof; its west face (x 640) is the lintel that stops CR1.
    {
      id: 'sn-crawl1-roof',
      x: 640,
      y: 300,
      width: 240,
      height: 80,
      style: 'stone',
    },
    {
      id: 'gate-1',
      x: 880,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'r1',
      behavior: 'retract',
    },
    { id: 'sn-lintel-1', x: 880, y: 0, width: 40, height: 180, style: 'stone' },
    ledge('sn-l1', 920, 340, 80),
    block('sn-floor2', 880, 420, 1040),
    // The walkway with chute 2 at x 1320–1388.
    {
      id: 'sn-walk-a',
      x: 1020,
      y: 260,
      width: 300,
      height: 40,
      style: 'stone',
    },
    {
      id: 'sn-walk-b',
      x: 1388,
      y: 260,
      width: 532,
      height: 40,
      style: 'stone',
    },
    { id: 'sn-curb-2', x: 1388, y: 250, width: 10, height: 10, style: 'stone' },
    {
      id: 'sn-crawl2l-roof',
      x: 1160,
      y: 300,
      width: 160,
      height: 80,
      style: 'stone',
    },
    {
      id: 'sn-crawl2r-roof',
      x: 1520,
      y: 300,
      width: 200,
      height: 80,
      style: 'stone',
    },
    {
      id: 'sn-reliquary-end',
      x: 1840,
      y: 300,
      width: 80,
      height: 120,
      style: 'stone',
    },
    {
      id: 'gate-2',
      x: 1760,
      y: 100,
      width: 40,
      height: 160,
      style: 'bridge',
      controlledBySwitchId: 'p2',
      behavior: 'retract',
    },
    {
      id: 'sn-lintel-2',
      x: 1760,
      y: 0,
      width: 40,
      height: 100,
      style: 'stone',
    },
  ],
  switches: [
    {
      id: 'r1',
      x: 528,
      y: 420,
      width: 44,
      color: 'amber',
      label: 'R1',
      stoneOnly: true,
      wirePoints: [
        { x: 550, y: 420 },
        { x: 550, y: 436 },
        { x: 900, y: 436 },
        { x: 900, y: 420 },
      ],
    },
    {
      id: 'p2',
      x: 1388,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'P2',
      stoneOnly: true,
      wirePoints: [
        { x: 1408, y: 420 },
        { x: 1408, y: 436 },
        { x: 1780, y: 436 },
        { x: 1780, y: 260 },
      ],
    },
  ],
  crushers: [
    { id: 'c1', x: 528, width: 44, firstSlamTick: 150, ...PRESS },
    // Offset 90 ticks: it lifts at 90, 270, 450, 630, …
    { id: 'c2', x: 1388, width: 40, firstSlamTick: 60, ...PRESS },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'cr1', x: 420, y: 200, size: 60 },
    { id: 'cr2', x: 1200, y: 200, size: 60 },
  ],
  sentinels: [],
  key: { id: 'sn-key', x: 1800, y: 396 },
  goldFragment: { x: 760, y: 396 },
  exit: {
    x: 1860,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'Push an echo off its path and it leaves a ghost. Hold it there and it turns to stone.',
    'Crushers can’t flatten stone, and the plates under them only feel stone.',
    'Drop the crate while your echo is out fetching the key, before it walks back.',
  ],
};

export const STAGE_061_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Snags on R1 behind the crate: stone that holds G1 and jams C1',
      actions: [
        // Over the step and down into the corridor; wait beside C1.
        { kind: 'runTo', x: 120 },
        { kind: 'jumpTo', x: 170 },
        { kind: 'runTo', x: 480 },
        // C1 lifts at 180: walk on under it into crawl 1.
        { kind: 'waitUntil', tick: 180 },
        { kind: 'runTo', x: 760, maxTicks: 90 },
      ],
    },
    {
      roleLabel: 'Drops CR1, fetches the key, snags on P2 on the way back',
      actions: [
        { kind: 'runTo', x: 120 },
        { kind: 'jumpTo', x: 170 },
        { kind: 'jumpTo', x: 230 },
        // Push CR1 against the curb: it drops down chute 1.
        { kind: 'runTo', x: 566 },
        { kind: 'jumpTo', x: 680 },
        { kind: 'runTo', x: 866 },
        { kind: 'waitForSwitch', switchId: 'r1', maxTicks: 400 },
        // Through G1, down L1 into the antechamber, into crawl 2L.
        { kind: 'runTo', x: 1300, maxTicks: 200 },
        { kind: 'waitUntil', tick: 450 },
        { kind: 'runTo', x: 1800, maxTicks: 300 },
        { kind: 'runTo', x: 1540, maxTicks: 100 },
        { kind: 'waitUntil', tick: 630 },
        { kind: 'runTo', x: 1200, maxTicks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 120 },
    { kind: 'jumpTo', x: 170 },
    { kind: 'jumpTo', x: 230 },
    { kind: 'runTo', x: 560 },
    { kind: 'jumpTo', x: 680 },
    { kind: 'runTo', x: 866 },
    { kind: 'waitForSwitch', switchId: 'r1', maxTicks: 400 },
    // Through G1 and down onto L1 (G1's lintel caps a jump across), then
    // up onto the walkway.
    { kind: 'runTo', x: 960 },
    { kind: 'jumpTo', x: 1070 },
    { kind: 'runTo', x: 1170 },
    // Echo 2 has passed under chute 2: drop CR2 before it walks back.
    { kind: 'waitUntil', tick: 520 },
    { kind: 'runTo', x: 1314, maxTicks: 80 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: 1740, maxTicks: 200 },
    { kind: 'waitForSwitch', switchId: 'p2', maxTicks: 400 },
    { kind: 'runTo', x: 1860, maxTicks: 200 },
  ],
};
