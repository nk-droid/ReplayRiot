import { sweepLamp } from '../corruption';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { ledge, spawnOn } from './build';

/** A stone slab (top-left x, y). */
const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<PlatformDef> = {}
): PlatformDef => ({ id, x, y, width, height, style: 'stone', ...extra });

/**
 * Stage 86 · The Lighthouse (plans/campaign/stages/stage_086.md). A
 * three-screen tower under the Keeper's Eye, a clarity lamp sweeping
 * 30° → 150° and back every 600 ticks (`sweepLamp`, the angle form). Grey
 * static stalls an echo as a step in the air; the beam wakes it when it
 * comes back round, and the woken echo finishes its recording late.
 *
 * - Echo 1 walks into F1 and jumps; F1 stalls it 7 ticks into the jump at
 *   tick 187, just after the beam's outward pass. Echo 2 and then you climb
 *   its head to A1. The return pass wakes it at 459: it finishes the jump
 *   and walks onto plate PG (stair gate G open from 501).
 * - Echo 2 crosses F1 onto echo 1's head (44 ticks in the static), anchors
 *   into wood beam WB from A1's lip and hauls up onto B, anchors into WC
 *   from B's right end and hauls onto C, waits for G, climbs the stair to F
 *   and walks into F3. It stalls in mid-jump at 838, after the pass, as
 *   the step to the stone gallery; the beam wakes it at 1000 and it lands
 *   on plate PX (the lantern hatch, 1041). You escape at 1104 (18.4 s).
 * - You follow echo 2: echo 1's head, its anchor rings at WB and WC (still
 *   in the wood), G, the stair, echo 2's head, the gallery, the step, the
 *   lantern room, over the lens pedestal to the exit.
 * - Gold: from echo 1's head jump left onto GL under the iron slab (90 up,
 *   127 left), and drop back onto the head before the beam wakes it.
 *
 * Changes from the doc:
 * - F1 is x 300–600, y 1450–1580 (doc 300–560, 1490–1580) and F3 is
 *   x 160–470, y 480–620 (doc 160–440, 530–620). A mount that jumps inside
 *   a 90 px field rises out of it (its centre clears the top after ~71 px)
 *   and then gives a full vault: F1 onto A1, F3 onto the gallery, no stall
 *   needed. And a mount just past the field's end, under the slab's lip,
 *   let you jump out past the lip and back onto it. The fields now reach a
 *   jump's height and run 30–40 px under A1 and the gallery. The cost: a
 *   body on echo 1's stalled head is in F1 too, so echo 2 crosses straight
 *   (44 of its 60 ticks).
 * - WB is x 360–400, y 1175–1195 (doc 400–480, 1190–1210): over B's right
 *   end. The doc's beam sat on the 45° line from B to WC, so the shot for
 *   WC hit WB, and its haul left you hanging 3 px below B's top. Hauled up
 *   to it now you hang over B and drop on.
 * - WC is x 500–560, y 980–1052 (doc y 1042–1062), a tall timber. Its ring
 *   at 1052 hangs you with your feet just over C (the doc's left you 5 px
 *   under). Its top is 120 px over C: the doc's top (58 px over C) was a
 *   hop from C, and from it you jumped up through St2 and round gate G
 *   (echo 1's plate was optional).
 * - The step is x 740–820 (doc 680–760). The doc's step sat 20 px over the
 *   gallery right where the lantern room overhangs it: you could neither
 *   walk under it nor jump onto it.
 * - The slab over GL is iron (anchors snap): an anchor in its underside
 *   was a way to the gold that skipped echo 1. Gate G is iron too.
 * - You hook echo 2's rings instead of shooting your own: a second ring
 *   within 24 px of the hooked one ties the chain off on release, and
 *   neither beam has room for two working rings 24 px apart. Your two
 *   Anchor Arrows go unused.
 * - Echo 2 leads and you follow (the doc had you first at the base): you
 *   share A1's lip, B and C, and the doc's timetable put you on top of
 *   each other.
 * - Exit x 300 is the portal's centre in the engine.
 */
export const STAGE_086: LevelDef = {
  id: 'the-lighthouse',
  dayLabel: 'Lv 86 • Lighthouse',
  title: 'The Lighthouse',
  subtitle: "Freeze your echoes. The Keeper's Eye will wake them.",
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 960,
  height: 1620,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 20000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  teaches: ['sweeping-lamp'],
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(100, 1580),
  platforms: [
    rect('lh-wl', 0, 0, 40, 1620),
    rect('lh-wr', 920, 0, 40, 1620),
    // Screen 3 (bottom): the flooded base.
    rect('lh-base', 40, 1580, 880, 40),
    rect('lh-a1', 560, 1400, 360, 20),
    ledge('lh-gl', 240, 1400, 100),
    rect('lh-slab', 220, 1340, 140, 20, { material: 'metal' }),
    rect('lh-wb', 360, 1175, 40, 20, { material: 'wood' }),
    ledge('lh-b', 40, 1250, 360),
    // Screen 2: the stair.
    rect('lh-wc', 500, 980, 60, 72, { material: 'wood' }),
    ledge('lh-c', 560, 1100, 360),
    {
      id: 'lh-g',
      x: 680,
      y: 980,
      width: 40,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'lh-pg',
      behavior: 'retract',
      material: 'metal',
    },
    ledge('lh-st1', 760, 1020, 160),
    ledge('lh-st2', 560, 940, 160),
    ledge('lh-st3', 760, 860, 160),
    ledge('lh-st4', 560, 780, 160),
    ledge('lh-st5', 760, 700, 160),
    ledge('lh-f', 40, 620, 720),
    // Screen 1 (top): the lantern.
    rect('lh-gal', 440, 440, 480, 20),
    rect('lh-step', 740, 380, 80, 40),
    rect('lh-room', 280, 320, 400, 40),
    rect('lh-pedestal', 460, 260, 40, 60),
  ],
  switches: [
    {
      id: 'lh-pg',
      x: 640,
      y: 1580,
      width: 80,
      color: 'amber',
      label: 'Stair gate',
      wirePoints: [
        { x: 720, y: 1590 },
        { x: 910, y: 1590 },
        { x: 910, y: 990 },
        { x: 720, y: 990 },
      ],
    },
    {
      id: 'lh-px',
      x: 520,
      y: 620,
      width: 80,
      color: 'amber',
      label: 'Lantern hatch',
      wirePoints: [
        { x: 560, y: 630 },
        { x: 560, y: 660 },
        { x: 30, y: 660 },
        { x: 30, y: 300 },
        { x: 334, y: 300 },
      ],
    },
  ],
  lamps: [
    sweepLamp({
      id: 'lh-eye',
      x: 480,
      y: 260,
      cone: { lengthPx: 1400, halfAngleDeg: 8 },
      sweep: { fromDeg: 30, toDeg: 150, periodTicks: 600 },
    }),
  ],
  riftFields: [
    {
      id: 'lh-f1',
      rect: { x: 300, y: 1450, w: 300, h: 130 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 300, y: 1560 },
    },
    {
      id: 'lh-f3',
      rect: { x: 160, y: 480, w: 310, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 160, y: 600 },
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 290, y: 1378 },
  exit: {
    x: 300,
    y: 320,
    width: 68,
    height: 86,
    requiredSwitchIds: ['lh-px'],
    requiresKey: false,
  },
  hints: [
    'Static freezes an echo in mid-jump: a step. The sweeping beam wakes it.',
    'Freeze an echo just after the beam passes, and it stays a step until the beam comes back.',
    'A woken echo finishes its recording late: let it walk onto a plate.',
    'Anchor Arrows bite wood: haul up to the beams over each landing.',
  ],
};

/** Throw the chain up at 45° (`dir` facing), haul up, let go, step off. */
const hookUp = (dir: -1 | 1): WaypointAction[] => [
  { kind: 'face', dir },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 40 },
  { kind: 'chain', action: 'release' },
  { kind: 'walk', dir, ticks: 8 },
];

/** Loose an Anchor Arrow up at 45° into the wood, then `hookUp` to it. */
const haul = (dir: -1 | 1): WaypointAction[] => [
  { kind: 'face', dir },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 13 },
  ...hookUp(dir).slice(1),
];

/** From A1's left lip to B, then to C (left of the gate). */
const climbToC: WaypointAction[] = [
  { kind: 'runTo', x: 574 },
  ...haul(-1),
  { kind: 'runTo', x: 370 },
  ...haul(1),
];

/** Up the zigzag stair to F. */
const stair: WaypointAction[] = [
  { kind: 'runTo', x: 740 },
  { kind: 'jumpTo', x: 780, holdJumpTicks: 8 },
  { kind: 'jumpTo', x: 710, holdJumpTicks: 8 },
  { kind: 'jumpTo', x: 780, holdJumpTicks: 8 },
  { kind: 'jumpTo', x: 710, holdJumpTicks: 8 },
  { kind: 'jumpTo', x: 780, holdJumpTicks: 8 },
  { kind: 'jumpTo', x: 720, holdJumpTicks: 8 },
];

const e1: WaypointAction[] = [
  { kind: 'runTo', x: 285 },
  { kind: 'waitUntil', tick: 123 },
  { kind: 'runTo', x: 440 },
  { kind: 'waitUntil', tick: 180 },
  { kind: 'jumpTo', x: 640 },
  { kind: 'runTo', x: 680 },
];

const e2: WaypointAction[] = [
  { kind: 'runTo', x: 285 },
  { kind: 'waitUntil', tick: 166 },
  // Straight across F1 onto echo 1's head and on up to A1 (44 ticks in
  // the static, of 60).
  { kind: 'runTo', x: 320 },
  { kind: 'jumpTo', x: 467 },
  { kind: 'jumpTo', x: 580, holdJumpTicks: 12 },
  ...climbToC,
  { kind: 'runTo', x: 650 },
  { kind: 'waitForSwitch', switchId: 'lh-pg' },
  ...stair,
  { kind: 'runTo', x: 490 },
  { kind: 'waitUntil', tick: 773 },
  { kind: 'runTo', x: 320 },
  { kind: 'waitUntil', tick: 830 },
  { kind: 'jumpTo', x: 520 },
  { kind: 'runTo', x: 560 },
];

export const STAGE_086_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'A step frozen in F1, then the stair gate plate',
      actions: e1,
    },
    {
      roleLabel: 'Climbs on echo 1, then a step frozen in F3 and the hatch',
      actions: e2,
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 240 },
    { kind: 'waitUntil', tick: 200 },
    { kind: 'runTo', x: 400 },
    { kind: 'jumpTo', x: 467 },
    { kind: 'waitUntil', tick: 300 },
    { kind: 'jumpTo', x: 580 },
    // Echo 2's rings are still in the wood: hook them (a second ring
    // beside the hooked one would tie the chain off on release).
    { kind: 'runTo', x: 574 },
    { kind: 'waitUntil', tick: 420 },
    ...hookUp(-1),
    { kind: 'runTo', x: 370 },
    ...hookUp(1),
    { kind: 'runTo', x: 740 },
    ...stair,
    { kind: 'runTo', x: 540 },
    { kind: 'waitUntil', tick: 780 },
    { kind: 'runTo', x: 420 },
    { kind: 'waitForClone', clone: 1, strain: 'stall' },
    { kind: 'jumpTo', x: 351 },
    { kind: 'jumpTo', x: 560 },
    { kind: 'runTo', x: 700 },
    { kind: 'jumpTo', x: 770, holdJumpTicks: 8 },
    { kind: 'jumpTo', x: 620, holdJumpTicks: 8 },
    { kind: 'runTo', x: 540 },
    { kind: 'jumpTo', x: 380, holdJumpTicks: 8 },
    { kind: 'runTo', x: 340 },
    { kind: 'waitForSwitch', switchId: 'lh-px' },
    { kind: 'runTo', x: 300 },
  ],
};
