import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The bank's top and the dock's. */
const BANK = 260;
const DOCK = 240;
/** Both reaches: full and drained lines, and the bed. */
const FULL = 300;
const LOW = 420;
const BED = 500;
/** Every low bridge's underside: a rider clears it only at low water. */
const SOFFIT = 340;

/** The bank's edge (reach A starts here), the weir and reach B's end. */
const EDGE = 560;
const WEIR = 1100;
const B_START = WEIR + 40;
const B_END = 1800;
/** The sluice gate under the first bridge, and the second bridge. */
const GATE_X = 660;
const BRIDGE_X = 1460;

/** Echo 2 lets reach B fill (the gate opens), drains it again, refills. */
const T_GATE = 300;
const T_REDRAIN = 490;
const T_REFILL = 700;
/** Echo 1 lets reach A fill once the raft is through the gate. */
const T_A_FILL = 360;

/**
 * Daily N12 · The Weir Works (plans/daily/challenges/new_n12.md), Iron &
 * Tide, Master. Two and a half screens of a live canal (electric water)
 * in two reaches, A and B, split by a weir, each with a drain ring on the
 * bank: held, its reach drops from FULL (300) to LOW (420) in 1 s; let
 * go, it fills again. The raft rides a current east from the bank to the
 * dock.
 *
 * - The sluice gate G stands under the first low bridge. It opens only
 *   while the engine's wheel turns forward, and the wheel is turned by
 *   reach B's water: forward while B fills (and 1.5 s after), backward
 *   while it drains (`flywheels.ts`). So G opens when B's ring is let go.
 * - Both bridges clear a rider only at low water (daily N11). Draining
 *   under a bridge drops the raft clear before its rider: swept off.
 * - The weir floats the raft over only at full water.
 * - The dock is 40 px over a raft at full water, 160 at low.
 * - The dock gate D is wired to plate P on reach A's floor, next to the
 *   bank. Only a crate weighs it there, and only iron stays down (daily
 *   N09): the iron crate on the bank, which takes two to shove.
 *
 * Solution:
 * - Echo 1 shoves the iron crate in with you (P holds; D opens), then
 *   drains reach A from its ring at the bank's west end (low by 5 s). It
 *   lets A fill at 6 s, with the raft through the gate.
 * - Echo 2 drains reach B, lets it fill at 5 s (G opens), drains it again
 *   at 8.2 s as the raft clears the weir, and lets it fill at 11.7 s with
 *   the raft at the dock.
 * - You shove the iron, jump onto the raft and ride: down with A, through
 *   G and under the first bridge, up with A and over the weir, down with B
 *   under the second bridge, up with B to the dock, and out through D.
 *
 * The gate needs A already low when it opens (else the raft is pinned
 * under the bridge at full water and draining sweeps you off), and B must
 * fill while A is held down: two hands at once, so it takes both echoes.
 * Both rings are well out of reach of anyone on the raft. Windows in the
 * solution (tested): B's refill from 4.5 s on once A is low; the second
 * drain between 8.0 and 9.1 s (earlier strands the raft on the weir,
 * later pins it under the second bridge at full water); A's refill any
 * time from 5.3 s until the raft needs the weir.
 */
export const DAILY_N12: LevelDef = {
  id: 'daily-n12-weir-works',
  dayLabel: 'Daily 71 • Iron & Tide',
  title: 'The Weir Works',
  subtitle: 'Duck, rise, duck, rise.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 2400,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 17000,
  parMoves: 24,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(400, BANK),
  platforms: [
    block('ww-wall-w', 0, 0, 25),
    block('ww-bank', 25, BANK, EDGE - 25),
    block('ww-bed-a', EDGE, BED, WEIR - EDGE),
    // The first low bridge, with the sluice gate under it.
    block('ww-bridge-1', GATE_X, 0, 20, SOFFIT),
    {
      id: 'ww-gate',
      x: GATE_X,
      y: SOFFIT,
      width: 20,
      height: BED - SOFFIT,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'ww-wheel',
      skin: 'portcullis',
    },
    block('ww-weir', WEIR, SOFFIT, 40),
    block('ww-bed-b', B_START, BED, B_END - B_START),
    block('ww-bridge-2', BRIDGE_X, 0, 60, SOFFIT),
    block('ww-dock', B_END, DOCK, 575),
    {
      id: 'ww-dock-gate',
      x: 1960,
      y: 0,
      width: 20,
      height: DOCK,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-keel',
      skin: 'portcullis',
    },
    block('ww-wall-e', 2375, 0, 25),
  ],
  water: [
    {
      // Over the weir too: a raft crossing it floats on reach A.
      id: 'ww-reach-a',
      x: EDGE,
      y: FULL,
      width: B_START - EDGE,
      height: BED - FULL,
      startY: FULL,
      lethal: 'electric',
    },
    {
      id: 'ww-reach-b',
      x: B_START,
      y: FULL,
      width: B_END - B_START,
      height: BED - FULL,
      startY: FULL,
      lethal: 'electric',
    },
  ],
  currents: [
    {
      id: 'ww-current-a',
      x: EDGE,
      y: FULL,
      width: B_START - EDGE,
      height: BED - FULL,
      vx: 160,
    },
    {
      id: 'ww-current-b',
      x: B_START,
      y: FULL,
      width: B_END - B_START,
      height: BED - FULL,
      vx: 160,
    },
  ],
  sluices: [
    {
      id: 'ww-drain-a',
      waterId: 'ww-reach-a',
      levels: [FULL, LOW],
      ratePxPerSec: 120,
      handle: { x: 130, y: BANK - 19 },
      slotDir: -1,
    },
    {
      id: 'ww-drain-b',
      waterId: 'ww-reach-b',
      levels: [FULL, LOW],
      ratePxPerSec: 120,
      handle: { x: 250, y: BANK - 19 },
      slotDir: 1,
    },
  ],
  flywheels: [
    {
      id: 'ww-wheel',
      sluiceId: 'ww-drain-b',
      x: WEIR + 20,
      y: 190,
      radius: 60,
      spinDownTicks: 90,
    },
  ],
  switches: [
    {
      id: 'p-keel',
      x: EDGE + 6,
      y: BED,
      width: 40,
      color: 'amber',
      label: 'Keel',
      wirePoints: [
        { x: EDGE + 26, y: BED + 20 },
        { x: B_END + 20, y: BED + 20 },
        { x: B_END + 20, y: 120 },
        { x: 1960, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ww-iron', x: 480, y: BANK - 40, size: 40, material: 'iron' },
    { id: 'ww-raft', x: GATE_X - 40, y: FULL - 20, size: 40 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 2200,
    y: DOCK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The dock gate wants weight on the plate in the canal. Only iron stays down, and it takes two to shove.',
    'The gate under the first bridge opens while the wheel turns forward: when reach B fills.',
    'Bridges want low water, the weir and the dock want full. Drain before you reach a bridge, never under one.',
    'Reach A must already be low when B fills.',
  ],
};

export const DAILY_N12_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Shoves the iron with you, then keeps reach A',
      actions: [
        { kind: 'walk', dir: 1, ticks: 56 },
        // Back to the wall: the shove carried it past where it recorded.
        { kind: 'walk', dir: -1, ticks: 160 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'waitUntil', tick: T_A_FILL },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 600 },
      ],
    },
    {
      roleLabel: 'Keeps reach B: fill to open the gate, drain, fill',
      actions: [
        { kind: 'runTo', x: 330 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'waitUntil', tick: T_GATE },
        { kind: 'chain', action: 'release' },
        { kind: 'waitUntil', tick: T_REDRAIN },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'waitUntil', tick: T_REFILL },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 300 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'walk', dir: 1, ticks: 56 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'waitUntil', tick: T_REFILL + 30 },
    { kind: 'waitForWater', id: 'ww-reach-b', above: FULL, maxTicks: 300 },
    { kind: 'jumpTo', x: 1860 },
    { kind: 'runTo', x: 2200, maxTicks: 300 },
  ],
};
