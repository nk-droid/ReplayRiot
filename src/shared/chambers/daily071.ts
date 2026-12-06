import type { LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { spawnOn } from './build';

/** The lower lane's floor and the upper shelf's (doc y 12 and y 8). */
const LANE = 480;
const SHELF = 320;
/** The lane's ice ends here (a ledge one body wide): past it, the drop. */
const LANE_END = 748;
/** The measuring channel: its roof spans x 440–680, 40 px over the ice. */
const CH_W = 440;
const CH_E = 680;
/** The culvert: a low roof over the lane's east end, 40 px over the ice. */
const CULVERT_W = 640;

/** Smooth frozen crystal: hooks skid off it and Anchor Arrows snap. */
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

/** A crystal ice floor (`ice.ts`). */
const ice = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...crystal(id, x, y, width, height), surface: 'ice' });

/** An amber gauge plate: only an ice block at rest on it weighs it. */
const plate = (id: string, x: number, y: number, label: string): SwitchDef => ({
  id,
  x,
  y,
  width: 40,
  color: 'amber',
  label,
  blocksOnly: 'resting',
  wirePoints: [],
});

/**
 * Daily 71 · Slide Rule (plans/daily/challenges/daily_071.md), Week 11 day
 * 1. A measuring room of ice: four blocks, four gauge plates, and no block
 * ever stops on a plate by itself. Each needs a wall one block past it at
 * the moment it arrives, and the walls are bodies. Whoever stops a block in
 * the measuring channel (upper shelf) or the culvert (lower lane) is shut
 * in behind it, so neither stopper can be you: one echo for each.
 *
 * - Echo 1 hops the gap and B3 (at rest at the channel's mouth), walks the
 *   channel into the east bay, brakes at x 792 and tugs B4 off the wall
 *   onto PD (280). It walks back to the channel's mouth (x 678), the gauge,
 *   and stands; it stalls there in the grey field (413), a permanent wall.
 * - Echo 2 waits at the shelf's west end and shoves B3 at 400 (105 px/s):
 *   it slides the channel and stops against echo 1 on PC (584). It drops
 *   through the gap to the lane, hops B2, slides into the culvert and stops
 *   on its last 28 px of ice, over the drop (≈ 750).
 * - You drop to the lane, hop back over B1 and wait. At 700 you curl B1
 *   into B2: B1 stops dead at 360, B2 slides into the culvert and stops
 *   against echo 2 on PA (854). Shove B1 again: it stops against B2 on PB
 *   (1011). Climb the stair and the ledge into the exit: 1096 (18.3 s).
 *
 * Changes from the doc:
 * - **Gauge plates** (`SwitchDef.blocksOnly: 'resting'`, new): only a block
 *   at rest weighs one. Plain amber plates take bodies (echo 1 standing on
 *   PC replaced B3, tested), and on block plates a block sliding across
 *   one lit it: with B3 nudged at 50 px/s across PC while you waited in the
 *   exit, one echo cleared it (1500 ticks).
 * - **The channel and the culvert.** B3 sits at the mouth of a channel
 *   40 px tall (roof x 440–680, the only way into the east bay), and the
 *   lane's east end runs under a culvert 40 px tall (x 640 on) to a ledge
 *   one body wide over the drop. A parked B3 or B2 plugs its tunnel, so
 *   its stopper is shut in. Without the roof one echo cleared it (1326:
 *   you walled B3, hopped out over it and did the lane); without the
 *   culvert, 1256 (you stood on the ledge while the echo curled B1 into B2,
 *   then hopped out).
 * - **B1–B3 are glazed** (`IceBlockDef.glazed`, new): a hook skids off. A
 *   block sliding away from a held chain stops when it goes taut, so with
 *   plain blocks one echo cleared it (1376: you pushed B3 into the channel
 *   on a held chain and stopped walking where it had to stop). B4 keeps
 *   its tug for echo 1. So echo 2 doesn't tug B2 from the strip; it waits
 *   in the culvert while you curl B1 into B2.
 * - No stone braking strip: a block stops the tick it reaches stone, so
 *   the doc's strip at x 720 parked B2 on PA with nobody there (tested).
 *   The lane is ice to x 748, then the drop.
 * - Positions: the east wall at x 900 (a pushed crate can't pass x 900 in a
 *   960 world), so B4 860, PD 820; PC 640 (doc 600), its gauge the
 *   channel's mouth; the grey field x 650–730. A crystal lip at the shelf's
 *   west end stops blocks short of the gap. Every surface is crystal:
 *   Anchor Arrows snap (a ring would be a hook and bind point).
 * - Left out: the frost-chalk gauge lines (`gauges`), the plates' flicker
 *   as a block crosses, the Primer card and the Lull Feather reward.
 */
export const DAILY_071: LevelDef = {
  id: 'daily-071-slide-rule',
  dayLabel: 'Daily 33 • Frost & Bloom',
  title: 'Slide Rule',
  subtitle: 'Every plate needs a wall that walks.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 24000,
  parMoves: 38,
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
  spawn: spawnOn(80, SHELF),
  platforms: [
    crystal('sr-ceiling', 0, 0, 960, 40),
    crystal('sr-wall-w', 0, 40, 40, 500),
    crystal('sr-wall-e', 900, 40, 60, 500),
    {
      id: 'ledge-entry',
      x: 40,
      y: SHELF,
      width: 200,
      height: 12,
      style: 'ledge',
    },
    crystal('stair', 40, 400, 80, 140),
    // The lower lane: ice to the drop, under a low culvert at its east end.
    ice('lane', 120, LANE, LANE_END - 120, 60),
    crystal('culvert', CULVERT_W, 360, 900 - CULVERT_W, 80),
    // The upper shelf: a lip at its west end, the measuring channel under
    // its roof (the only way into the east bay), and the bay.
    crystal('lip', 280, 300, 20, 60),
    ice('shelf', 300, SHELF, 600, 40),
    crystal('roof', CH_W, 40, CH_E - CH_W, 240),
  ],
  switches: [
    plate('pa', 680, LANE, 'PA'),
    plate('pb', 640, LANE, 'PB'),
    plate('pc', 640, SHELF, 'PC'),
    plate('pd', 820, SHELF, 'PD'),
  ],
  iceBlocks: [
    { id: 'b1', x: 200, y: LANE - 40, glazed: true },
    { id: 'b2', x: 400, y: LANE - 40, glazed: true },
    { id: 'b3', x: 360, y: SHELF - 40, glazed: true },
    { id: 'b4', x: 860, y: SHELF - 40 },
  ],
  riftFields: [
    {
      id: 'rf-gauge',
      rect: { x: 650, y: 250, w: 80, h: 70 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 730, y: 250 },
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 184,
    y: SHELF,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pa', 'pb', 'pc', 'pd'],
    requiresKey: false,
  },
  hints: [
    'An ice block never stops on a plate by itself. Something has to stand one block past it when it arrives.',
    'Whoever stops a block in the channel or the culvert is shut in behind it. Make it an echo.',
    'Glazed ice takes no hook. Curl the near block into the far one: the far one slides on.',
  ],
};

/** Hop the gap onto the shelf and over B3, into the channel's mouth. */
const toChannel: WaypointAction[] = [
  { kind: 'runTo', x: 200 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'jumpTo', x: 420 },
];

/** Walk off the entry ledge into the gap, down to the lane. */
const dropToLane: WaypointAction[] = [
  { kind: 'runTo', x: 236 },
  { kind: 'walk', dir: 1, ticks: 8 },
  { kind: 'wait', ticks: 20 },
];

export const DAILY_071_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Tugs B4 onto PD, then walls B3 at the gauge',
      actions: [
        ...toChannel,
        { kind: 'slideTo', x: 805, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 4 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 30 },
        { kind: 'slideTo', x: 694 },
        { kind: 'wait', ticks: 100 },
      ],
    },
    {
      roleLabel: 'Shoves B3 down the channel, then walls B2 in the culvert',
      actions: [
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 316 },
        { kind: 'slideTo', x: 316 },
        { kind: 'waitUntil', tick: 400 },
        { kind: 'walk', dir: 1, ticks: 24 },
        { kind: 'slideTo', x: 316 },
        { kind: 'jumpTo', x: 250 },
        { kind: 'runTo', x: 330, maxTicks: 30 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'slideTo', x: 734, maxTicks: 400 },
        { kind: 'wait', ticks: 400 },
      ],
    },
  ],
  finalPlayer: [
    ...dropToLane,
    { kind: 'jumpTo', x: 150 },
    { kind: 'slideTo', x: 140 },
    // Curl B1 into B2: B2 slides into the culvert, onto PA.
    { kind: 'waitUntil', tick: 700 },
    { kind: 'walk', dir: 1, ticks: 30 },
    { kind: 'slideTo', x: 300, maxTicks: 200 },
    { kind: 'waitForSwitch', switchId: 'pa', maxTicks: 300 },
    // B1 again: it stops against B2, on PB.
    { kind: 'walk', dir: 1, ticks: 30 },
    { kind: 'slideTo', x: 160, maxTicks: 200 },
    { kind: 'jumpTo', x: 80 },
    { kind: 'jumpTo', x: 150 },
    { kind: 'runTo', x: 184, maxTicks: 300 },
  ],
};
