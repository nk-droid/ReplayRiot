import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The bank's top and the dock's. */
const BANK = 260;
const DOCK = 240;
/** The canal's full and drained lines, and its bed. */
const FULL = 300;
const LOW = 420;
const BED = 500;
/** The gate's west face: the raft rides up against it at the bank's edge. */
const GATE_X = 440;
/** The lock's sill (a raft at low water fetches up on it) and the dock. */
const SILL_X = 560;
const SILL = LOW - 9;
const DOCK_X = 660;

/** The paddle lever on the sill, its ball level with a low rider's hand. */
const PADDLE_X = SILL_X + 70;

/** The gate keeper reels once you're aboard; you throw as the raft moves. */
const T_LIFT = 96;
const T_PADDLE = 130;

/**
 * Daily N11 · Headroom (plans/daily/challenges/new_n11.md), Iron & Tide,
 * Expert. A live canal (electric water: touch it and you die) runs east
 * from the bank on a current that carries the raft. A portcullis spans it
 * at the bank's edge, raised by a counterweight on the bank
 * (`counterweights`, `gates`): reel the weight down its track and the gate
 * rises 80 px. A drain sluice on the bank's far end drops the pound (the
 * raft's berth, up to the gate) from FULL (300) to LOW (420) while its
 * ring is held.
 *
 * Raised, the gate clears the raft but not someone riding it at full
 * water: they're swept off into the live canal. At low water the rider
 * ducks under with 22 px to spare. Past the gate is a lock, and it starts
 * low: the dock is 160 px over a raft in it. Its paddle is a lever on the
 * lock's sill, out of everyone's reach but the rider's: the bank is 230 px
 * off and above it, and from the raft the hook flies under the raised
 * gate. A lever goes over only under a taut pull, and a drifting raft
 * keeps the chain slack, so it goes over when the raft fetches up on the
 * sill (`chain.ts`). Then the lock fills.
 *
 * - Echo 1 hooks the drain ring and holds it: the pound drains.
 * - Echo 2 hooks the counterweight at 45° and, once the pound is down and
 *   you're aboard, reels it down: the gate rises. It holds it there.
 * - You walk to the bank's edge and drop onto the raft as the pound
 *   drains. Ride under the gate, throw at the paddle as you clear it and
 *   reel in as the raft drifts up to the sill: the lever goes over and the
 *   lock fills. Let go at once (a held chain drags you off the rising
 *   raft), ride up and jump onto the dock.
 *
 * Both holds are out of reach of anyone on the raft (the weight is 242 px
 * from a rider, the drain farther), so they take both echoes, and the
 * paddle takes you. Tested: the reel can run on for up to 0.3 s after the
 * lever goes over; longer and you're dragged into the canal.
 */
export const DAILY_N11: LevelDef = {
  id: 'daily-n11-headroom',
  dayLabel: 'Daily 49 • Iron & Tide',
  title: 'Headroom',
  subtitle: 'Lift the gate. Lower the water.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1440,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 8000,
  parMoves: 16,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(40, BANK),
  platforms: [
    block('hr-wall-w', 0, 0, 25),
    block('hr-bank', 25, BANK, 375),
    block('hr-bed', 400, BED, SILL_X - 400),
    block('hr-sill', SILL_X, SILL, DOCK_X - SILL_X),
    // Over the gate: it rises into this lintel.
    block('hr-lintel', GATE_X, 0, 20, 200),
    block('hr-dock', DOCK_X, DOCK, 1415 - DOCK_X),
    block('hr-wall-e', 1415, 0, 25),
  ],
  water: [
    {
      // The pound: the raft's berth, up to and under the gate.
      id: 'hr-canal',
      x: 400,
      y: FULL,
      width: GATE_X + 20 - 400,
      height: BED - FULL,
      startY: FULL,
      lethal: 'electric',
    },
    {
      // The lock, from the gate to the dock: it starts drained.
      id: 'hr-lock',
      x: GATE_X + 20,
      y: FULL,
      width: DOCK_X - GATE_X - 20,
      height: BED - FULL,
      startY: LOW,
      lethal: 'electric',
    },
  ],
  currents: [
    {
      id: 'hr-current',
      x: 400,
      y: FULL,
      width: DOCK_X - 400,
      height: BED - FULL,
      vx: 120,
    },
  ],
  sluices: [
    {
      id: 'hr-drain',
      waterId: 'hr-canal',
      levels: [FULL, LOW],
      ratePxPerSec: 120,
      handle: { x: 130, y: BANK - 19 },
      slotDir: -1,
    },
    {
      // The lock's paddle: shut it holds the lock low, open it fills.
      id: 'hr-paddle',
      waterId: 'hr-lock',
      levels: [LOW, FULL],
      ratePxPerSec: 120,
      leverId: 'hr-paddle-lever',
    },
  ],
  levers: [
    {
      id: 'hr-paddle-lever',
      x: PADDLE_X,
      y: SILL,
      state: 'left',
      targets: ['hr-paddle'],
    },
  ],
  counterweights: [
    {
      id: 'hr-weight',
      x: 200,
      top: 160,
      bottom: BANK - 20,
      rest: 160,
      returnSpeed: 240,
      pulleys: [
        { x: 200, y: 60 },
        { x: GATE_X + 10, y: 60 },
      ],
    },
  ],
  gates: [
    {
      id: 'hr-gate',
      x: GATE_X,
      y: 200,
      width: 20,
      height: LOW - 200,
      liftedBy: 'hr-weight',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'hr-raft', x: GATE_X - 40, y: FULL - 20, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1300,
    y: DOCK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The weight lifts the gate high enough for the raft, not for you standing on it.',
    'Drain the canal and you duck under. The lock past the gate starts low.',
    'Only the rider can reach the lock’s lever, and it goes over only on a taut chain.',
  ],
};

export const DAILY_N11_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drain keeper: holds the canal low',
      actions: [
        { kind: 'runTo', x: 50 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'wait', ticks: 500 },
      ],
    },
    {
      roleLabel: 'Gate keeper: reels the weight down and holds it',
      actions: [
        { kind: 'runTo', x: 281 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        // Only once the canal is down: lifted early, the gate lets the raft
        // through before its rider fits.
        { kind: 'waitForWater', id: 'hr-canal', below: LOW },
        // And once you're aboard.
        { kind: 'waitUntil', tick: T_LIFT },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'wait', ticks: 500 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 420 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: T_PADDLE },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 24 },
    { kind: 'chain', action: 'release' },
    { kind: 'waitForWater', id: 'hr-lock', above: 340, maxTicks: 300 },
    { kind: 'jumpTo', x: DOCK_X + 60 },
    { kind: 'runTo', x: 1300, maxTicks: 300 },
  ],
};
