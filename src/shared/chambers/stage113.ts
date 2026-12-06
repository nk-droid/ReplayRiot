import { iceFloor } from '../ice';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Frozen Spire crystal: hooks skid off it and Anchor Arrows snap. */
const crystal = (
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
  material: 'crystal',
});

/** A stone shelf 20 px thick. */
const shelf = (id: string, x: number, y: number, width: number): PlatformDef =>
  block(id, x, y, width, 20);

/** A full-height portcullis, open while its plate is held. */
const gate = (
  id: string,
  x: number,
  height: number,
  switchId: string
): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 20,
  height,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior: 'retract',
  skin: 'portcullis',
});

/**
 * Stage 113 · Avalanche Run (plans/campaign/stages/stage_113.md). The
 * Spire's outer cornice in three segments, each with a rune-banded boulder
 * (`boulders.ts`) that rolls after you at 200 px/s, 35 px/s slower than you
 * run. Each segment stops it a different way: a shut gate, a frozen echo,
 * an iron crate.
 *
 * - Segment 1, the Cornice: echo 1 jumps wire TW1, stands on pG1 (G1
 *   opens) and, once you are through, hops up onto the doorkeeper's perch
 *   over the plate: G1 slams shut behind you and B1 stops dead against it,
 *   under the perch. You trip TW1 (B1 drops 240 px behind you), hop echo 1
 *   in the doorway, hop SP1 and touch BC1.
 * - Segment 2, the Icefall: echo 1 jumps TW2, slides down the ice, breaks
 *   ice wall IW2 with a Heavy Arrow and stops on p2, the lift's power
 *   plate, in the grey static by SP2: it stalls there, stone. Stone holds
 *   p2 down for good (lift M2 runs) and stops B2 dead. You trip TW2, slide
 *   down behind it, jump the frozen echo and SP2, and ride M2 up to BC2.
 * - Segment 3, the Last Slope: echo 1 jumps TW3 and stands on pG3 at the
 *   gap's lip (G3 opens). You trip TW3, run under IC3's shelf to the chalk
 *   mark, turn and hook IC3 45°: the reel drops the iron crate into the
 *   lane behind you and B3 stops against it. From the second mark cut
 *   DB3's rope 45° under the cornice, hop echo 1, cross the fallen deck,
 *   pass G3 and exit.
 * - Gold: B3 stopped against IC3 is an 80 px step: up onto it, up onto
 *   IC3's empty shelf, and up to the gold ledge over the lane.
 *
 * Changes from the doc:
 * - **No echo dies.** The doc's segment 1 crushed the plate echo so the
 *   gate would shut (and B1 stop on it); here echo 1 hops off the plate onto
 *   a perch 100 px over the lane (x 1150–1210, y 200, above B1's top at
 *   220) at its recorded tick, after you are through: the gate shuts, B1
 *   stops flush against it, under the echo. Your start has a 1.2 s window
 *   (wait 20–90 ticks): later and G1 shuts in your face, earlier and B1
 *   reaches the plate before the hop. The doc's segment 2 statue (echo 1
 *   walks into SP2) is a stalled
 *   echo instead: a static stall field (rf2) over power plate p2, just
 *   west of SP2. A stalled echo is stone (stops boulders, holds plates) and
 *   alive.
 * - **Lift M2 is powered by p2** (`switchId`, `belfry.ts`): it runs only
 *   while p2 is held. In the doc you could jump the tripwire or jump B2 and
 *   wait at M2 alone, and shoot IW2 yourself: segment 2 needed no echo.
 *   The stone on p2 keeps it running; with no echo nothing reaches the
 *   upper floor. M2 rises out of a pit from y 460 (40 px under the waiting
 *   floor, doc 420), so an echo standing on it is no vault mount to the
 *   upper floor (its best vault tops out 37 px short). The roof over the
 *   waiting floor and the upper floor are crystal (no Anchor Arrow climbs
 *   the shaft). M2 runs 75 px/s (doc 60) so the ride up stays under 4 s;
 *   your start has the same 1.2 s window onto its first rise.
 * - **Every boulder also has a clock** (`trigger: { segmentTick }`): the
 *   doc's wires were jumpable by you too, so you could leave each boulder
 *   on its shelf and skip its segment's chase. Now the warden's clock lets
 *   it go a moment after your scripted trip (ticks 150, 120, 90) if nobody
 *   walks the wire, so dawdling at a spawn is fatal. Echoes still jump the
 *   wires: an echo that walks one lets its boulder go early.
 * - **pG3 counts only bodies** (`bellows: true`, crates don't work it): the
 *   doc let you reel IC3 onto it and skip the echo. pG3 stays exposed on
 *   the lane, so if B3 gets past (you hide behind it, or race it) it
 *   crushes echo 1 and G3 shuts: IC3 is your only way.
 * - B1/B2/B3 rest on shelves (B3's at x 3620–3700, y 100, doc on the floor
 *   at 3700): the doc's B3 sat on the upper floor between M2 and BC2, in
 *   segment 2's way. IC3's shelf is at y 150 (doc 180): at 180 it hung
 *   60 px over the lane and stopped B3 itself. So IC3 is hooked from
 *   x 4705 (doc 4641), where a 45° line meets its face above the shelf;
 *   both marks are chalked on the lane (`bindMarks`). The gold ledge is a
 *   one-way ledge (up through it from IC3's shelf).
 * - DB3's rope runs up-west to a ring over the gap (5000, 0) (doc 5300, 0):
 *   no 45° shot from under the cornice meets the doc's rope. The shot is
 *   taken from x ≈ 4780, west of echo 1 on pG3.
 * - G1 and G3 run up to the top of the world (doc 120 px): from the perch
 *   (or an Echo Vault) a jump cleared a 120 px G1.
 * - Left out: the jester grease-paint grins, the boulder shelves' release
 *   dust art (code-drawn), the chalk lip on SP1.
 */
export const STAGE_113: LevelDef = {
  id: 'avalanche-run',
  dayLabel: 'Lv 113 • Frozen Spire',
  title: 'Avalanche Run',
  subtitle: 'Jump the wires. Let the runner trip them.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 5760,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 48000,
  parMoves: 44,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  teaches: ['rolling-boulder'],
  spawn: spawnOn(60, 260),
  segments: [
    {
      id: 'cornice',
      title: 'The Cornice',
      spawn: spawnOn(60, 260),
      maxClones: 2,
      beacon: { x: 1860, y: 340 },
    },
    {
      id: 'icefall',
      title: 'The Icefall',
      spawn: spawnOn(1830, 340),
      maxClones: 2,
      beacon: { x: 3800, y: 180 },
    },
    {
      id: 'last-slope',
      title: 'The Last Slope',
      spawn: spawnOn(3790, 180),
      maxClones: 2,
    },
  ],
  platforms: [
    crystal('ar-wall-w', 0, 0, 25, 540),
    // Segment 1: the start floor and B1's shelf, floor 2, the perch, G1.
    block('ar-start', 25, 260, 575),
    shelf('ar-shelf1', 120, 180, 80),
    block('ar-floor2', 600, 300, 900),
    { id: 'ar-perch', x: 1150, y: 200, width: 60, height: 12, style: 'ledge' },
    gate('ar-g1', 1240, 300, 'pg1'),
    block('ar-floor3', 1500, 340, 600),
    // Segment 2: B2's shelf, the icefall, the stall strip, SP2, the waiting
    // floor under its crystal roof, M2's pit, the upper floor.
    shelf('ar-shelf2', 1880, 260, 80),
    iceFloor('ar-ice1', 2100, 380, 600, 160),
    iceFloor('ar-ice2', 2700, 420, 540, 120),
    block('ar-strip', 3240, 420, 60),
    block('ar-sp2-floor', 3300, 420, 80),
    block('ar-wait', 3380, 420, 120),
    crystal('ar-roof2', 3100, 0, 400, 240),
    crystal('ar-upper', 3580, 180, 620, 360),
    // Segment 3: B3's shelf, the lane, IC3's shelf, the gold ledge, the
    // cornice overhang, the gap, the far floor and G3.
    shelf('ar-shelf3', 3620, 100, 80),
    block('ar-lane', 4200, 260, 700),
    shelf('ar-shelf-ic', 4560, 150, 40),
    {
      id: 'ar-gold-ledge',
      x: 4500,
      y: 80,
      width: 60,
      height: 12,
      style: 'ledge',
    },
    crystal('ar-cornice', 4700, 60, 200, 20),
    block('ar-far', 5140, 260, 595),
    gate('ar-g3', 5500, 260, 'pg3'),
    crystal('ar-wall-e', 5735, 0, 25, 540),
  ],
  switches: [
    {
      id: 'pg1',
      x: 1180,
      y: 300,
      width: 40,
      color: 'amber',
      label: 'pG1',
      wirePoints: [
        { x: 1200, y: 300 },
        { x: 1250, y: 300 },
      ],
    },
    {
      id: 'p2',
      x: 3250,
      y: 420,
      width: 40,
      color: 'cyan',
      label: 'p2',
      wirePoints: [
        { x: 3270, y: 420 },
        { x: 3270, y: 440 },
        { x: 3540, y: 440 },
      ],
    },
    {
      id: 'pg3',
      x: 4820,
      y: 260,
      width: 40,
      color: 'amber',
      label: 'pG3',
      bellows: true,
      wirePoints: [
        { x: 4840, y: 260 },
        { x: 4840, y: 280 },
        { x: 4900, y: 280 },
      ],
    },
  ],
  tripwires: [
    { id: 'tw1', x1: 440, x2: 480, y: 250, trapIds: ['b1'] },
    { id: 'tw2', x1: 2040, x2: 2080, y: 330, trapIds: ['b2'] },
    { id: 'tw3', x1: 4100, x2: 4140, y: 170, trapIds: ['b3'] },
  ],
  boulders: [
    {
      id: 'b1',
      x: 120,
      y: 100,
      dir: 1,
      trigger: { segmentTick: 150 },
      segment: 0,
    },
    {
      id: 'b2',
      x: 1880,
      y: 180,
      dir: 1,
      trigger: { segmentTick: 120 },
      segment: 1,
    },
    {
      id: 'b3',
      x: 3620,
      y: 20,
      dir: 1,
      trigger: { segmentTick: 90 },
      segment: 2,
    },
  ],
  iceWalls: [{ id: 'iw2', x: 2900, y: 300, width: 40, height: 120 }],
  riftFields: [
    {
      id: 'rf2',
      rect: { x: 3244, y: 340, w: 56, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 3270, y: 244 },
      nodeCoverable: false,
    },
  ],
  movers: [
    {
      id: 'm2',
      width: 80,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 3540, y: 470 },
        { x: 3540, y: 190 },
      ],
      speed: 75,
      pauseTicks: 30,
      switchId: 'p2',
    },
  ],
  drawbridges: [
    {
      id: 'db3',
      hingeX: 5140,
      y: 260,
      length: 240,
      side: -1,
      anchor: { x: 5000, y: 0 },
    },
  ],
  spikes: [
    { id: 'sp1', x: 1560, y: 340, width: 80, orientation: 'up' },
    { id: 'sp2', x: 3300, y: 420, width: 80, orientation: 'up' },
  ],
  crates: [{ id: 'ic3', x: 4560, y: 110, size: 40, material: 'iron' }],
  // Chalk marks on the lane: where to hook IC3, and where to cut DB3's rope.
  bindMarks: [
    { x: 4705, y: 260, label: 'IC3 45°' },
    { x: 4783, y: 260, label: 'rope 45°' },
  ],
  lasers: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 4530, y: 56 },
  exit: {
    x: 5640,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Your echo jumps the wire and holds the gate. Once you are through, it hops up out of the way: the gate shuts on the boulder.',
    'Stone holds a plate for good and stops a boulder: let your echo freeze on the lift’s plate in the grey static.',
    'Iron stops a boulder too. Hook the crate off its shelf as you pass, then cut the bridge’s rope.',
  ],
};

/** Segment 1: the doorkeeper hops off its plate once you're through G1. */
const SEGMENT_CORNICE: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [
    {
      roleLabel: 'Jumps TW1, holds pG1, hops onto the perch: G1 shuts on B1',
      actions: [
        { kind: 'runTo', x: 400 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 1200 },
        { kind: 'waitUntil', tick: 390 },
        { kind: 'jump' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 50 },
    // Through TW1 (B1 goes), over echo 1 in the doorway and through G1.
    { kind: 'runTo', x: 1110 },
    { kind: 'jumpTo', x: 1330 },
    { kind: 'runTo', x: 1530 },
    { kind: 'jumpTo', x: 1720 },
    { kind: 'runTo', x: 1860 },
  ],
};

/** Segment 2: the frozen echo powers M2 and stops B2. */
const SEGMENT_ICEFALL: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [
    {
      roleLabel: 'Jumps TW2, breaks IW2, stalls on p2: M2 runs, B2 stops',
      actions: [
        { kind: 'runTo', x: 2010 },
        { kind: 'jumpTo', x: 2220 },
        { kind: 'runTo', x: 2400 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy' },
        { kind: 'slideTo', x: 3270, maxTicks: 600 },
        { kind: 'wait', ticks: 64 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 60 },
    { kind: 'runTo', x: 3215, maxTicks: 600 },
    { kind: 'jumpTo', x: 3440 },
    // Onto M2 as it rises out of its pit, and up.
    { kind: 'jumpTo', x: 3540 },
    { kind: 'waitForMover', moverId: 'm2', at: 'end' },
    { kind: 'runTo', x: 3800 },
  ],
};

/** Segment 3: IC3 stops B3; the deck falls; echo 1 holds G3. */
const SEGMENT_SLOPE: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [
    {
      roleLabel: 'Jumps TW3 and holds pG3 at the gap’s lip',
      actions: [
        { kind: 'runTo', x: 4060 },
        { kind: 'jumpTo', x: 4300 },
        { kind: 'runTo', x: 4840, maxTicks: 600 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    // Through TW3 (B3 goes), under IC3's shelf to the mark, hook and reel.
    { kind: 'runTo', x: 4710, maxTicks: 600 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'chain', action: 'release' },
    // The rope, 45° from under the cornice, then over echo 1 and across.
    { kind: 'runTo', x: 4780 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'waitForDrawbridge', id: 'db3' },
    { kind: 'jumpTo', x: 5000 },
    { kind: 'runTo', x: 5640, maxTicks: 600 },
  ],
};

export const STAGE_113_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [SEGMENT_CORNICE, SEGMENT_ICEFALL, SEGMENT_SLOPE],
};
