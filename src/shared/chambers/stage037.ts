import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 37 · Forge the Chain (plans/campaign/stages/stage_037.md). The
 * Gaoler's casting floor, run by your past selves. Two echoes on the
 * bellows (a weight-2 plate) open the furnace hatch and drive belts A1 and
 * A2 forward; the forge crate rides out to grate 1. You push it onto A2 as
 * crusher 1 slams, follow it under the rising head, and push it off grate 2
 * onto belt B as crusher 2 slams. It settles in the mould. Echo B, once the
 * crate is past A2, leaves the bellows and paces the drop-hammer lever:
 * every crossing is one stroke. The stroke that flattens the crate in the
 * mould leaves the Gaol Chain there (the chamber's key). Take it, hop onto
 * the step, and make your first throw: the hook bites the exit lever's
 * ball, a reel pulls it over, and the tank bridge slides out.
 *
 * Engine pieces: `ConveyorDef.switchId` (A1 and A2 run forward only while
 * the bellows is held, back otherwise), `CrusherDef.triggerSwitchId` (the
 * lever-driven drop-hammer), `KeyDef.forgedBy` (the chain appears when the
 * drop-hammer flattens the forge crate) and `ChainKitDef.fromKey` (the
 * chain works once picked up).
 *
 * Changes from the doc:
 * - A cooling door over A2's end (x 960–980) is wound up by the bellows
 *   too. Without it one echo is enough: it holds the bellows with you
 *   until the crate reaches grate 1, then you shove the crate across the
 *   reversed A2 (you out-walk an 80 px/s belt, and short hops beat even a
 *   240 px/s one, since belts don't carry you in the air) while the echo
 *   paces the lever. The door makes two bellows bodies hold until you and
 *   the crate are on grate 2, and you can't climb back to the loft.
 * - The quench tank is 280 px (x 1560–1840; doc 220). A running jump with
 *   coyote time clears the doc's 220 px tank, so the throw isn't needed.
 *   The step is x 1520–1560 and the far floor x 1840–1895 (top 380).
 * - The tank bridge's deck is at y 420, 40 px below the step, and the exit
 *   lever's ball hangs at (1660, 352) over it. A pull from the west leaves
 *   a lever armed east, so walking east through its zone flips it back
 *   (and drops the bridge under you). On a deck level with the step the
 *   walk crosses the zone; on this lower deck you pass under it.
 * - Crushers use the engine's 30-tick telegraph and 30-tick slam; crusher 1
 *   first slams at tick 360, crusher 2 at 480 (then every 240).
 * - Cosmetic or missing: the heat gauge, the mould plate (the forge needs
 *   no plate), the Gaoler behind the glass, the gold fragment (the furnace's
 *   one-way back ledge is built).
 */
export const STAGE_037: LevelDef = {
  id: 'forge-the-chain',
  dayLabel: 'Lv 37 • Foundry',
  title: 'Forge the Chain',
  subtitle: 'One person can’t run this line. Two echoes and a runner can.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 33000,
  parMoves: 30,
  echoVault: false,
  rewardUpgradeId: 'gaol-chain',
  teaches: ['conveyor', 'crusher', 'chain-acquired'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, fromKey: true },
  spawn: spawnOn(60, 260),
  platforms: [
    // Screen 1: the bellows loft over the furnace.
    block('fc-loft', 25, 260, 375, 40),
    block('fc-furnace-wall', 25, 300, 135),
    ledge('fc-furnace-ledge', 160, 340, 40),
    {
      id: 'hatch',
      x: 380,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-bellows',
      behavior: 'retract',
    },
    // The line's bed: belts A1, grate 1, A2, grate 2, belt B, the mould.
    block('fc-line', 160, 420, 1360),
    // The cooling door over A2's end: the bellows winds it up too.
    {
      id: 'cooling-door',
      x: 960,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-bellows',
      behavior: 'retract',
    },
    block('fc-mould-step', 1520, 380, 40),
    // The quench tank (x 1560–1840) and its bridge.
    {
      id: 'tank-bridge',
      x: 1560,
      y: 420,
      width: 280,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'lv-exit',
      behavior: 'extend',
    },
    block('fc-far-floor', 1840, 380, 55),
  ],
  switches: [
    {
      id: 'p-bellows',
      x: 120,
      y: 260,
      width: 80,
      color: 'amber',
      label: 'Bellows',
      weight: 2,
      wirePoints: [
        { x: 160, y: 260 },
        { x: 160, y: 230 },
        { x: 390, y: 230 },
        { x: 390, y: 300 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'forge-crate', x: 170, y: 380, size: 40 }],
  sentinels: [],
  key: {
    id: 'gaol-chain',
    x: 1480,
    y: 396,
    forgedBy: { crateId: 'forge-crate', crusherId: 'drop-hammer' },
  },
  conveyors: [
    {
      id: 'belt-a1',
      x: 160,
      y: 420,
      width: 400,
      speed: 80,
      switchId: 'p-bellows',
    },
    {
      id: 'belt-a2',
      x: 640,
      y: 420,
      width: 360,
      speed: 80,
      switchId: 'p-bellows',
    },
    { id: 'belt-b', x: 1080, y: 420, width: 360, speed: 80 },
  ],
  crushers: [
    {
      id: 'crusher-1',
      x: 760,
      width: 80,
      topY: 300,
      bottomY: 420,
      periodTicks: 240,
      firstSlamTick: 360,
    },
    {
      id: 'crusher-2',
      x: 1200,
      width: 80,
      topY: 300,
      bottomY: 420,
      periodTicks: 240,
      firstSlamTick: 480,
    },
    {
      id: 'drop-hammer',
      x: 1440,
      width: 80,
      topY: 220,
      bottomY: 420,
      periodTicks: 240,
      firstSlamTick: 0,
      triggerSwitchId: 'lv-hammer',
    },
  ],
  levers: [
    {
      id: 'lv-hammer',
      x: 320,
      y: 260,
      state: 'right',
      targets: ['drop-hammer'],
    },
    { id: 'lv-exit', x: 1660, y: 382, state: 'left', targets: ['tank-bridge'] },
  ],
  goldFragment: { x: 180, y: 316 },
  exit: {
    x: 1868,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'The bellows needs two bodies, and you have to be on the floor.',
    'Push the crate off a grate the moment its crusher slams.',
    'Every time the hammer lever is crossed, the drop-hammer strikes once.',
    'Take the chain, hop onto the step, and tap the chain at the lever.',
  ],
};

/**
 * Echo B leaves the bellows at 760 (the crate and you are past A2) and
 * walks east over the hammer lever, then crosses it every 3 s from 900:
 * each crossing is one stroke. The crate settles in the mould at ≈ 1035,
 * so the stroke from the 1080 crossing forges the chain; one spare stroke
 * follows.
 */
const pacing: WaypointAction[] = [];
for (let t = 900, west = true; t <= 1260; t += 180, west = !west) {
  pacing.push(
    { kind: 'waitUntil', tick: t },
    { kind: 'runTo', x: west ? 280 : 360 }
  );
}

export const STAGE_037_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds the bellows (the right half) for good',
      actions: [
        { kind: 'runTo', x: 184 },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Second bellows body, then the smith at the hammer lever',
      actions: [
        { kind: 'runTo', x: 138 },
        { kind: 'waitUntil', tick: 760 },
        { kind: 'runTo', x: 360 },
        ...pacing,
      ],
    },
  ],
  finalPlayer: [
    // Off the loft behind the crate, along A1 to grate 1.
    { kind: 'waitUntil', tick: 200 },
    { kind: 'runTo', x: 520 },
    { kind: 'waitUntil', tick: 360 },
    { kind: 'runTo', x: 600 },
    { kind: 'runTo', x: 650 },
    { kind: 'waitUntil', tick: 660 },
    { kind: 'runTo', x: 1000, maxTicks: 200 },
    { kind: 'waitUntil', tick: 720 },
    { kind: 'runTo', x: 1040 },
    // The stroke at ≈ 1115 forges the chain; crusher 2 slams again at 1200.
    { kind: 'waitUntil', tick: 1116 },
    { kind: 'runTo', x: 1470, maxTicks: 200 },
    { kind: 'jumpTo', x: 1540 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 2 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1810, maxTicks: 200 },
    { kind: 'jumpTo', x: 1868 },
    { kind: 'wait', ticks: 20 },
  ],
};
