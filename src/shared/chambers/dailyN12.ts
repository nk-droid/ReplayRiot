import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The bank's top and the dock's. */
const BANK = 260;
const DOCK = 240;
/** Every reach: full and drained lines, and the bed. */
const FULL = 300;
const LOW = 420;
const BED = 500;
/** Every low bridge's underside: a rider clears it only at low water. */
const SOFFIT = 340;

/** A bollard on the quay: whoever walks back west into it stops there. */
const BOLLARD_X = 420;
/** The bank's edge (reach A starts here), the weir and reach B's start. */
const EDGE = 640;
const WEIR = 850;
const B_START = WEIR + 20;
/** The sluice gate under the first bridge, and the second bridge. */
const GATE_X = EDGE + 100;
const BRIDGE_X = 1065;
/** The lock: from under the second bridge to its sill and the dock. */
const C_START = BRIDGE_X + 10;
const SILL_X = BRIDGE_X + 62;
const SILL = LOW - 9;
const DOCK_X = SILL_X + 120;
/** The lock's paddle lever on the sill, level with a low rider's hand. */
const PADDLE_X = SILL_X + 60;
/** The dock gate. */
const D_X = DOCK_X + 180;

/** The iron keel's start, and how long the two of you shove it. */
const IRON_X = 560;
const SHOVE = 64;
/** Echo 1 lets reach A fill once the raft is through the gate. */
const T_A_FILL = 155;
/** Echo 2 lets reach B drain once the raft is over the weir. */
const T_B_DRAIN = 202;
/** You throw at the lock's paddle as it comes into reach. */
const T_PADDLE = 236;

/** A reach the current runs through. */
const reach = (id: string, x: number, width: number, startY: number) => ({
  id,
  x,
  y: FULL,
  width,
  height: BED - FULL,
  startY,
  lethal: 'electric' as const,
});

const current = (id: string, x: number, width: number, vx = 160) => ({
  id,
  x,
  y: FULL,
  width,
  height: BED - FULL,
  vx,
});

/**
 * Daily N12 · The Weir Works (plans/daily/challenges/new_n12.md), Iron &
 * Tide, Master. Two and a half screens of a live canal (electric water)
 * in three reaches: A from the bank to the weir, B below the weir to the
 * second low bridge, and the lock past it to the dock. A current carries
 * the raft east from the bank.
 *
 * - The sluice gate G stands under the first low bridge. It opens only
 *   while the engine's wheel turns forward, and the wheel is turned by
 *   reach B's water: forward while B fills (and 1.5 s after), backward
 *   while it drains (`flywheels.ts`, daily N10). B starts low, and its
 *   ring is a fill ring: held, B fills from the weir; let go, it drains.
 * - Both bridges clear a rider only at low water (daily N11). Draining
 *   under a bridge drops the raft clear before its rider: swept off.
 * - The weir floats the raft over only when A is full and B has filled to
 *   meet it; let B drain with the raft still on the crest and it's
 *   stranded there.
 * - The lock starts low (the dock is 160 px over a raft in it), and its
 *   paddle is a lever on the lock's sill that only the rider can reach
 *   (daily N11): it goes over on a taut pull, when the raft fetches up on
 *   the sill, and the lock fills.
 * - The dock gate D opens while the iron keel sits on plate P on reach A's
 *   floor (daily N09: only iron stays down, and it takes two to shove)
 *   and the lock's own wheel turns forward: while the lock fills, and
 *   2 s after.
 *
 * Solution:
 * - Echo 1 drains reach A from its ring at the bank's west end and holds
 *   it, then lets A fill once the raft is through G (2.6 s).
 * - Echo 2 shoves the iron in with you (P holds), walks back west into the
 *   bollard (the same spot whether the shove went or not, so its own
 *   recording looks like the final run), hooks B's fill ring and holds it:
 *   B fills, G opens with A already low. It lets go at 3.4 s, once the
 *   raft is off the weir, and B drains for the second bridge.
 * - You shove the iron, drop onto the raft and ride: through G under the
 *   first bridge, up with A and over the weir, down with B under the
 *   second bridge. Throw at the paddle as it comes into reach and reel in:
 *   it goes over as the raft fetches up on the sill. Let go at once, ride
 *   the lock up, jump onto the dock and run through D before the lock's
 *   wheel stops.
 *
 * G needs A already low when it opens (else the raft is pinned under the
 * first bridge at full water), and B must fill while A is held down: two
 * hands at once, with you on the raft, so it takes both echoes. Both rings
 * are well out of reach of anyone on the raft, and the paddle out of reach
 * of anyone on the bank. Tested windows: echo 2 can let B drain anywhere
 * from 3.3 s to 4.5 s (earlier strands the raft on the crest, later sweeps
 * you off at the second bridge); you run through D about 1 s before it
 * shuts.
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
  parTimeMs: 12500,
  parMoves: 24,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(BOLLARD_X + 22, BANK),
  platforms: [
    block('ww-wall-w', 0, 0, 25),
    block('ww-bank', 25, BANK, EDGE - 25),
    block('ww-bollard', BOLLARD_X, BANK - 30, 20, 30),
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
    block('ww-weir', WEIR, SOFFIT, B_START - WEIR),
    block('ww-bed-b', B_START, BED, SILL_X - B_START),
    block('ww-bridge-2', BRIDGE_X, 0, 20, SOFFIT),
    block('ww-sill', SILL_X, SILL, DOCK_X - SILL_X),
    block('ww-dock', DOCK_X, DOCK, 2375 - DOCK_X),
    {
      id: 'ww-dock-gate',
      x: D_X,
      y: 0,
      width: 20,
      height: DOCK,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-keel',
      controlledBySwitchIds: ['p-keel', 'ww-lock-wheel'],
      skin: 'portcullis',
    },
    block('ww-wall-e', 2375, 0, 25),
  ],
  water: [
    // Over the weir too: a raft crossing it floats on reach A.
    reach('ww-reach-a', EDGE, B_START - EDGE, FULL),
    // Below the weir, and it starts low.
    reach('ww-reach-b', B_START, C_START - B_START, LOW),
    // The lock starts low.
    reach('ww-lock', C_START, DOCK_X - C_START, LOW),
  ],
  currents: [
    current('ww-current-a', EDGE, B_START - EDGE),
    current('ww-current-b', B_START, C_START - B_START),
    // Slower in the lock: a rising raft clears the paddle before it gets there.
    current('ww-current-c', C_START, DOCK_X - C_START, 120),
  ],
  sluices: [
    {
      id: 'ww-drain-a',
      waterId: 'ww-reach-a',
      levels: [FULL, LOW],
      ratePxPerSec: 360,
      handle: { x: 300, y: BANK - 19 },
      slotDir: -1,
    },
    {
      // Reach B's fill ring: held, B fills from the weir; let go, it drains.
      id: 'ww-fill-b',
      waterId: 'ww-reach-b',
      levels: [LOW, FULL],
      ratePxPerSec: 360,
      handle: { x: BOLLARD_X + 110, y: BANK - 19 },
      slotDir: -1,
    },
    {
      // The lock's paddle: shut it holds the lock low, open it fills.
      id: 'ww-paddle',
      waterId: 'ww-lock',
      levels: [LOW, FULL],
      ratePxPerSec: 120,
      leverId: 'ww-paddle-lever',
    },
  ],
  levers: [
    {
      id: 'ww-paddle-lever',
      x: PADDLE_X,
      y: SILL,
      state: 'left',
      targets: ['ww-paddle'],
    },
  ],
  flywheels: [
    {
      id: 'ww-wheel',
      sluiceId: 'ww-fill-b',
      x: WEIR + 10,
      y: 190,
      radius: 60,
      spinDownTicks: 90,
    },
    {
      id: 'ww-lock-wheel',
      sluiceId: 'ww-paddle',
      x: DOCK_X + 80,
      y: 150,
      radius: 50,
      spinDownTicks: 120,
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
        { x: DOCK_X + 20, y: BED + 20 },
        { x: DOCK_X + 20, y: 120 },
        { x: D_X, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ww-iron', x: IRON_X, y: BANK - 40, size: 40, material: 'iron' },
    { id: 'ww-raft', x: GATE_X - 40, y: FULL - 20, size: 40 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 2300,
    y: DOCK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The dock gate wants iron on the plate in the canal, and it takes two to shove.',
    'The gate under the first bridge opens while the big wheel turns forward: while the second reach fills. The first reach must already be low.',
    'Bridges want low water, the weir wants full. Let the second reach drain once the raft is off the crest, before the second bridge.',
    'The lock is yours to fill, and the dock gate stays open only while the lock’s wheel turns.',
  ],
};

export const DAILY_N12_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Keeps reach A low, lets it fill behind the raft',
      actions: [
        { kind: 'jumpTo', x: BOLLARD_X - 60 },
        { kind: 'runTo', x: 220 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'waitUntil', tick: T_A_FILL },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 600 },
      ],
    },
    {
      roleLabel: 'Shoves the iron with you, then fills reach B',
      actions: [
        { kind: 'walk', dir: 1, ticks: SHOVE },
        // Back to the bollard: the same spot whether the shove went or not.
        { kind: 'walk', dir: -1, ticks: 50 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'waitUntil', tick: T_B_DRAIN },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 600 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'walk', dir: 1, ticks: SHOVE },
    { kind: 'jumpTo', x: GATE_X - 20 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: T_PADDLE },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 33 },
    { kind: 'chain', action: 'release' },
    { kind: 'waitForWater', id: 'ww-lock', above: 340, maxTicks: 300 },
    { kind: 'jumpTo', x: DOCK_X + 60 },
    { kind: 'runTo', x: 2300, maxTicks: 500 },
  ],
};
