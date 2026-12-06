import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 122 · Root Cellar (plans/campaign/stages/stage_122.md). Rift
 * fields, blooms and binds together in a 2 × 2 cellar. Grey static (SF1)
 * fills the cistern; crimson static (FF2) fills the root-lift shaft.
 *
 * - Echo 1, the frozen petal: runs and leaps from the lip onto the shy
 *   bloom SB while it is open and stands there. SF1 stalls it a second
 *   after it entered (tick 148): a stone step 78 px over the cellar floor,
 *   there for good after SB shuts.
 * - Echo 2, the gardener: hops from the lip onto echo 1's head and jumps
 *   on at once (out of the static's top: its ring peaks at 47 of 60), jumps
 *   the root drain, shoots LB2 45° from the root post (its crate CR2 drops
 *   onto the crimson crystal FN: FF2 is smothered), hooks CR2 from between
 *   it and RR2, turns and binds it (the belt slides under it from then on),
 *   hops the lid, rides RL2 up through the dead field and stands on `pU`.
 * - You: over echo 1, the drain and the bound lid, up the lift with echo 2,
 *   through GU.
 * - Secret: from the lift's top walk west along the root beam, cross on BG
 *   while it is open, hop onto the canopy bloom when it opens and up to the
 *   canopy ledge for the gold; jump back down onto the beam, cross BG
 *   again and leave by GU (`STAGE_122_SECRET_ROUTES`,
 *   `chamberSecrets122.test.ts`).
 *
 * Changes from the doc:
 * - SF1 is x 420–720, y 832–1080 (doc 360–720, 860–1000). An echo leaving
 *   the static over the top from echo 1's head needs about 50 ticks from
 *   the lip; from the doc's x 360 that was 62, so echo 2 stalled. The top
 *   at 832 is 7 px above the highest centre a jump from SB's petals
 *   reaches (839): an echo can't cross on SB alone (tested), only you can.
 *   It runs to the world's bottom, so no echo drops below it to reset.
 * - Echo 1 freezes standing on SB's open petals (the doc's "stall the echo
 *   on the bloom"), not in mid-air: SB opens at tick 110 (phase), so a
 *   plain run and leap from the spawn lands in its window; up to ~0.5 s
 *   later it freezes in mid-air just above the petals, which also works.
 * - The root arch is crystal: no Anchor Arrow swing over the cistern.
 * - LB2's petals are at y 840 (doc 880) and CR2 sits on their east end
 *   beside the bud (x 1360–1400). A crate over the bud slides off it, and
 *   under a bud 60 px over the belt echo 2 could not hop the lid after
 *   binding it. FN is at (1380, 990): the belt carries the lid off it 33
 *   ticks after it lands. It is shielded (no 4 s arrow suppression).
 * - `pU` is a body plate (`bellows`): a crate ridden up on RL2 doesn't
 *   hold GU. GU has a lintel to the ceiling (no vault over it).
 * - FF2 reaches y 400 (doc 460), so a body standing on `pU` is in it.
 * - RL2 runs 180 px/s (doc 60): a 3 s ride (doc 9 s) and an 8 s round trip,
 *   still two seconds more than an echo needs to turn Feral. It sits at
 *   the bottom until tick 510, so echo 2 and you board the first trip.
 * - BG is 280 px wide (doc 120): a running jump crossed the doc's joint.
 *   The beams end at x 920 and 1200.
 */
export const STAGE_122: LevelDef = {
  id: 'root-cellar',
  dayLabel: 'Lv 122 • Conservatory',
  title: 'Root Cellar',
  subtitle:
    'Freeze one echo on purpose. Put a lid on the static for the other.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 16000,
  parMoves: 26,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 1000),
  platforms: [
    // The cistern.
    block('rc-f1', 25, 1000, 375, 80),
    { ...block('rc-arch', 300, 800, 180, 20), material: 'crystal' },
    block('rc-f2a', 680, 1000, 200, 80),
    // The boiler room, past the root drain.
    block('rc-f2b', 1060, 1000, 140, 80),
    block('rc-belt', 1200, 1000, 300, 80),
    block('rc-f3', 1700, 1000, 195, 80),
    // The glasshouse floor and the gardeners' gate.
    block('rc-ul2', 1600, 460, 295, 20),
    block('rc-lintel', 1800, 0, 20, 340),
    {
      id: 'gu',
      x: 1800,
      y: 340,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'pU',
      behavior: 'retract',
    },
    // The root beam over the cellar and the canopy ledge.
    ledge('rc-beam-e', 1200, 460, 300),
    ledge('rc-beam-w', 640, 460, 280),
    block('rc-can', 360, 380, 80, 20),
  ],
  conveyors: [{ id: 'rc', x: 1200, y: 1000, width: 300, speed: 40 }],
  movers: [
    {
      id: 'rl2',
      width: 80,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 1560, y: 1010 },
        { x: 1560, y: 470 },
      ],
      speed: 180,
      pauseTicks: 60,
      startTick: 450,
    },
  ],
  blooms: [
    { id: 'sb', x: 540, y: 960, cycle: 240, phase: 110, openTicks: 60 },
    { id: 'lb2', x: 1340, y: 840, cycle: 240, openTicks: 240 },
    {
      id: 'bg',
      x: 1060,
      y: 460,
      cycle: 240,
      phase: 56,
      openTicks: 120,
      width: 280,
    },
    { id: 'can', x: 520, y: 420, cycle: 240, openTicks: 60 },
  ],
  riftFields: [
    {
      id: 'sf1',
      rect: { x: 420, y: 832, w: 300, h: 248 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 704, y: 994 },
      nodeCoverable: false,
    },
    {
      id: 'ff2',
      rect: { x: 1500, y: 400, w: 200, h: 600 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1380, y: 990 },
      nodeShielded: true,
    },
  ],
  rings: [{ id: 'rr2', x: 1240, y: 980, mount: 'wood' }],
  bindMarks: [{ x: 1320, y: 1000, label: 'between' }],
  switches: [
    {
      id: 'pU',
      x: 1640,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Gate',
      bellows: true,
      wirePoints: [
        { x: 1680, y: 460 },
        { x: 1680, y: 474 },
        { x: 1810, y: 474 },
        { x: 1810, y: 460 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'cr2', x: 1360, y: 800, size: 40 }],
  sentinels: [],
  key: null,
  goldFragment: { x: 400, y: 356 },
  exit: {
    x: 1860,
    y: 460,
    width: 56,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Grey static freezes an echo a second after it enters. Leap onto the shy bloom while it is open and stand: the echo freezes there, a step that stays.',
    'An echo can’t cross the cistern on the bloom: the static holds it. Hop from the lip onto the frozen echo’s head and straight on.',
    'Shoot the bloom over the belt and its crate drops onto the crimson crystal. The roots creep: hook the crate, turn and bind it to the ring at once.',
    'Static rides the lift. Only an echo that rises through smothered static can hold the gate plate.',
  ],
};

/** The runner: over echo 1, the drain, past the bound lid, up the lift. */
const TO_TOP: WaypointAction[] = [
  { kind: 'wait', ticks: 60 },
  { kind: 'runTo', x: 412 },
  { kind: 'jumpTo', x: 562 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x: 864 },
  { kind: 'jumpTo', x: 1100 },
  { kind: 'runTo', x: 1180 },
  { kind: 'waitUntil', tick: 410 },
  { kind: 'runTo', x: 1330 },
  { kind: 'jumpTo', x: 1430 },
  { kind: 'runTo', x: 1585 },
  { kind: 'waitForMover', moverId: 'rl2', at: 'end', maxTicks: 400 },
];

/** Off the lift, past echo 2 on pU, through GU. */
const TO_EXIT: WaypointAction[] = [
  { kind: 'runTo', x: 1780 },
  { kind: 'waitForSwitch', switchId: 'pU', maxTicks: 200 },
  { kind: 'runTo', x: 1866 },
];

export const STAGE_122_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The frozen petal',
      actions: [
        { kind: 'runTo', x: 412 },
        { kind: 'jumpTo', x: 572 },
      ],
    },
    {
      roleLabel: 'The gardener',
      actions: [
        { kind: 'wait', ticks: 26 },
        { kind: 'runTo', x: 412 },
        { kind: 'jumpTo', x: 562 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 864 },
        { kind: 'jumpTo', x: 1100 },
        { kind: 'runTo', x: 1222 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1316 },
        { kind: 'wait', ticks: 30 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitForChain', until: 'bound' },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'runTo', x: 1545 },
        { kind: 'waitForMover', moverId: 'rl2', at: 'end', maxTicks: 400 },
        { kind: 'runTo', x: 1680 },
      ],
    },
  ],
  finalPlayer: [...TO_TOP, ...TO_EXIT],
};

/**
 * The secret: from the lift's top, west along the root beam over BG, onto
 * the canopy bloom and the canopy ledge for the gold, then back the same
 * way and out through GU.
 */
const GOLD_ROUTE: WaypointAction[] = [
  ...TO_TOP,
  { kind: 'runTo', x: 1214 },
  { kind: 'waitForBloom', id: 'bg', until: 'open', maxTicks: 300 },
  { kind: 'runTo', x: 652 },
  { kind: 'waitForBloom', id: 'can', until: 'open', maxTicks: 300 },
  { kind: 'jumpTo', x: 540 },
  { kind: 'jumpTo', x: 426 },
  { kind: 'runTo', x: 426 },
  { kind: 'jumpTo', x: 700 },
  { kind: 'runTo', x: 906 },
  { kind: 'waitForBloom', id: 'bg', until: 'open', maxTicks: 300 },
  { kind: 'runTo', x: 1470 },
  { kind: 'jumpTo', x: 1640 },
  ...TO_EXIT,
];

export const STAGE_122_SECRET_ROUTES = { gold: GOLD_ROUTE };
