import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 81 · Low Tide (plans/campaign/stages/stage_081.md). The first
 * water (`water.ts`): swimming, a tide, wood that floats and iron that
 * sinks, and Chain II reeling iron to you.
 *
 * - Screen 1: from the chalk mark (x 320–348) hook iron crate I1 level and
 *   reel: Chain II drags it to you, off its slab, against the trench wall.
 *   Let go and it sinks onto plate pSlip: the sea door G1 lifts. Swim the
 *   trench (20 px rims). W0 floats: pushed over pSlip it does nothing.
 * - Screen 2: up the step and the sea wall into the tidal dock (low 470,
 *   high 300, 12 s). An echo stands on plate pDock on the bed (wood floats
 *   off it), holding the quay gate G2. You ride floating W1 up the quay
 *   wall on the high tide and hop onto the quay (80 px over high water:
 *   no swimmer climbs it).
 * - Echo 1 does both jobs (reel, then pDock); you follow.
 * - Secret: tow W1 to the mooring pile at high tide (hook it from the
 *   water, reel), climb on, jump onto the pile cap for the gold, then a
 *   running jump off the cap's edge reaches the quay.
 *
 * Changes from the doc:
 * - I1 sits on a low stone slab over the trench (x 480–560, top 390) and is
 *   hooked level from the mark, not at 45° on a shelf 120 px up. A reel
 *   pulls a crate straight at your hand, so a crate reeled down from above
 *   the quay always lands on the quay, never in the trench. Level, it drops
 *   off the slab, the trench wall stops it, and it falls onto pSlip when you
 *   let go; reeling on is harmless (it just hangs at the wall).
 * - The mooring pile is a 60 px stone cap (y 200–260) on an open frame: a
 *   pile down to the bed walls off W1 (the doc's runner swims past it).
 * - Tide phase 540 (mid-water at the start, low at 3 s, high at 9 s, 21 s,
 *   …): with phase 0 the first high water (6 s) comes before anyone can
 *   reach W1 (≈ 8 s), and the next is 12 s later.
 * - G2 has a stone lintel to the world's top: an echo vault from the quay
 *   otherwise squeezes over it and skips pDock.
 * - Left out: the chalk-mark decal, the "Longreach Links" toast, the crane
 *   and mooring-ring dressing (the tide gauge and barnacle line are drawn
 *   by `WaterRenderer`).
 */
export const STAGE_081: LevelDef = {
  id: 'low-tide',
  dayLabel: 'Lv 81 • Harbor',
  title: 'Low Tide',
  subtitle: 'The tide still breathes. Wood rides it; iron sinks.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  // One slot: echo 1 does both jobs and the gold needs no echo (the doc's
  // spare second slot only allowed slower, split-job runs).
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 10000,
  parMoves: 16,
  echoVault: true,
  corruption: true,
  teaches: ['water', 'tide', 'buoyancy', 'chain-ii-strength'],
  quiver: { stun: 2, resonance: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 380),
  platforms: [
    block('lt-wall-l', 0, 0, 25),
    block('lt-wall-r', 1895, 0, 25),
    block('lt-quay', 25, 380, 375),
    block('lt-trench-bed', 400, 500, 320),
    // The iron crate's mooring block: a stone slab over the trench.
    block('lt-pier', 480, 390, 80, 20),
    block('lt-slip', 720, 380, 260),
    block('lt-step', 980, 330, 60),
    block('lt-seawall', 1040, 280, 40),
    block('lt-dock-bed', 1080, 500, 520),
    // The mooring pile's stone cap on an open iron frame: swimmers pass under.
    block('lt-pile', 1320, 200, 40, 60),
    block('lt-quay2', 1600, 220, 295),
    // No squeezing over the quay gate under the world's top.
    block('lt-g2-lintel', 1680, 0, 40, 40),
    {
      id: 'lt-g1',
      x: 880,
      y: 140,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'lt-pslip',
      behavior: 'retract',
    },
    {
      id: 'lt-g2',
      x: 1680,
      y: 40,
      width: 40,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 'lt-pdock',
      behavior: 'retract',
    },
  ],
  water: [
    { id: 'w-slip', x: 400, y: 400, width: 320, height: 100 },
    {
      id: 'w-dock',
      x: 1080,
      y: 300,
      width: 520,
      height: 200,
      tide: { lowY: 470, highY: 300, periodTicks: 720, phaseTicks: 540 },
    },
  ],
  switches: [
    {
      id: 'lt-pslip',
      x: 400,
      y: 500,
      width: 80,
      color: 'cyan',
      label: 'Sea door',
      wirePoints: [
        { x: 480, y: 500 },
        { x: 700, y: 500 },
        { x: 700, y: 380 },
        { x: 900, y: 380 },
        { x: 900, y: 130 },
      ],
    },
    {
      id: 'lt-pdock',
      x: 1180,
      y: 500,
      width: 80,
      color: 'cyan',
      label: 'Quay gate',
      wirePoints: [
        { x: 1260, y: 500 },
        { x: 1590, y: 500 },
        { x: 1590, y: 30 },
        { x: 1700, y: 30 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'lt-i1', x: 500, y: 350, size: 40, material: 'iron' },
    { id: 'lt-w0', x: 600, y: 380, size: 40 },
    { id: 'lt-w1', x: 1560, y: 410, size: 40 },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 1340, y: 178 },
  exit: {
    x: 1800,
    y: 220,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Jump to swim a stroke. Iron sinks; wood floats.',
    'Hook the iron crate from the chalk mark and reel: it comes to you.',
    'Wood can’t hold an underwater plate. Leave an echo on it.',
    'Ride the floating crate up on the high tide.',
  ],
};

export const STAGE_081_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Reels the iron onto the sea-door plate, then holds the quay plate',
      actions: [
        { kind: 'runTo', x: 334 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 430, maxTicks: 60 },
        { kind: 'swimTo', x: 750 },
        { kind: 'waitForSwitch', switchId: 'lt-pslip' },
        { kind: 'runTo', x: 950 },
        { kind: 'jumpTo', x: 1010 },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'runTo', x: 1220, maxTicks: 300 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 430, maxTicks: 120 },
    { kind: 'swimTo', x: 750 },
    { kind: 'waitForSwitch', switchId: 'lt-pslip' },
    { kind: 'runTo', x: 950 },
    { kind: 'jumpTo', x: 1010 },
    { kind: 'jumpTo', x: 1060 },
    { kind: 'swimTo', x: 1580 },
    { kind: 'waitForWater', id: 'w-dock', above: 330 },
    { kind: 'jumpTo', x: 1650 },
    { kind: 'runTo', x: 1800, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
