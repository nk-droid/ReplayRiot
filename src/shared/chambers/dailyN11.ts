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
/** The dock's west face, where the raft fetches up. */
const DOCK_X = 1000;

/** The drain keeper lets go once the raft is clear of the gate. */
const T_REFILL = 330;

/**
 * Daily N11 · Headroom (plans/daily/challenges/new_n11.md), Iron & Tide,
 * Expert. A live canal (electric water: touch it and you die) runs east
 * from the bank to the dock, on a current that carries the raft. A
 * portcullis spans it at the bank's edge, raised by a counterweight on the
 * bank (`counterweights`, `gates`): reel the weight down its track and the
 * gate rises 80 px. A drain sluice on the bank's far end drops the canal
 * from FULL (300) to LOW (420) while its ring is held, and lets it fill
 * back up when it's let go.
 *
 * Raised, the gate clears the raft but not someone riding it at full
 * water: they're swept off into the live canal. At low water the rider
 * ducks under with 22 px to spare. But the dock is 160 px over a raft at
 * low water and 40 over it at full: the canal has to come back up once
 * the raft is through.
 *
 * - Echo 1 hooks the drain ring and holds it: the canal drains. It lets go
 *   at 5.5 s, with the raft clear of the gate, and the canal fills again.
 * - Echo 2 hooks the counterweight at 45° and reels it down: the gate
 *   rises. It holds it there.
 * - You step onto the raft at the gate, ride it down, under the gate and
 *   across to the dock, rise with the refill and jump onto the dock.
 *
 * Both rings are out of reach of anyone on the raft (the weight is 242 px
 * from a rider at full water, the drain farther), so the two holds take
 * both echoes.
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
  parTimeMs: 10500,
  parMoves: 16,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(300, BANK),
  platforms: [
    block('hr-wall-w', 0, 0, 25),
    block('hr-bank', 25, BANK, 375),
    block('hr-bed', 400, BED, DOCK_X - 400),
    // Over the gate: it rises into this lintel.
    block('hr-lintel', GATE_X, 0, 20, 200),
    block('hr-dock', DOCK_X, DOCK, 415),
    block('hr-wall-e', 1415, 0, 25),
  ],
  water: [
    {
      id: 'hr-canal',
      x: 400,
      y: FULL,
      width: DOCK_X - 400,
      height: BED - FULL,
      startY: FULL,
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
    'The weight lifts the gate 80 px. That clears the raft, not you standing on it.',
    'Drain the canal and you duck under. Let it fill again and you reach the dock.',
    'Let go of the drain only once the raft is past the gate.',
  ],
};

export const DAILY_N11_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drain keeper: holds the canal low, lets it fill',
      actions: [
        { kind: 'runTo', x: 50 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'waitUntil', tick: T_REFILL },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 300 },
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
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'wait', ticks: 500 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 420 },
    { kind: 'waitForWater', id: 'hr-canal', below: 300, maxTicks: 900 },
    { kind: 'wait', ticks: 400 },
    { kind: 'jumpTo', x: 1060 },
    { kind: 'runTo', x: 1300, maxTicks: 200 },
  ],
};
