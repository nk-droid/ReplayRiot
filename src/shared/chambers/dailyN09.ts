import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The bank's top, the basin's full line and its bed. */
const BANK = 240;
const BED = 500;
/** The far cliff, 20 px over the full basin: a swimmer climbs out. */
const CLIFF = 220;

/**
 * Daily N09 · Sink or Swim (plans/daily/challenges/new_n09.md), Iron & Tide,
 * Novice. One screen: a bank, a dry basin and a cliff with the exit.
 * The exit gate is wired to plate P-bed on the basin's floor, and the
 * cliff is out of reach until the basin is full. The fill ring at the
 * bank's west end floods the basin while a chain holds it (`sluices.ts`)
 * and drains it again when it's let go.
 *
 * A wooden crate sits on the basin floor beside P-bed and an iron crate on
 * the bank's lip above it. Shove the wooden one onto the plate and the
 * gate lifts, but flood the basin and the crate floats off: the gate shuts.
 * Iron sinks and stays, but one body can't move it (`ironCrates.ts`).
 *
 * - Echo 1 walks into the iron crate with you (blind: alone it doesn't
 *   budge), the two of you shove it off the lip onto P-bed, and it walks
 *   back west to the wall, hooks the fill ring and holds it.
 * - You wait on the bank as the basin fills, swim across and climb out
 *   onto the cliff under the open gate.
 *
 * Echo glass (solid for echoes only) lies over P-bed, as in daily 15:
 * otherwise an echo standing on the plate opens the gate and a second one
 * on the ring floods the basin with no crate at all. You and crates pass
 * it. The chain is also what draws the iron crate as iron
 * (`ChainRenderer`); a single Chain I only strains at it.
 */
export const DAILY_N09: LevelDef = {
  id: 'daily-n09-sink-or-swim',
  dayLabel: 'Daily 8 • Iron & Tide',
  title: 'Sink or Swim',
  subtitle: 'Wood floats away. Iron stays put.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 10000,
  parMoves: 12,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(150, BANK),
  platforms: [
    block('ss-wall-w', 0, 0, 25),
    block('ss-bank', 25, BANK, 455),
    block('ss-bed', 480, BED, 260, 540 - BED),
    block('ss-cliff', 740, CLIFF, 195),
    block('ss-wall-e', 935, 0, 25),
    // Echo glass over P-bed: echoes stand on it, you and crates pass it.
    {
      id: 'ss-glass',
      x: 480,
      y: BED - 20,
      width: 60,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    {
      id: 'ss-gate',
      x: 800,
      y: 0,
      width: 20,
      height: CLIFF,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-bed',
      skin: 'portcullis',
    },
  ],
  water: [
    {
      id: 'ss-basin',
      x: 480,
      y: BANK,
      width: 260,
      height: BED - BANK,
      startY: BED,
    },
  ],
  sluices: [
    {
      id: 'ss-sluice',
      waterId: 'ss-basin',
      levels: [BED, BANK],
      ratePxPerSec: 120,
      handle: { x: 130, y: BANK - 19 },
      slotDir: -1,
    },
  ],
  switches: [
    {
      id: 'p-bed',
      x: 490,
      y: BED,
      width: 40,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 510, y: BED + 20 },
        { x: 760, y: BED + 20 },
        { x: 760, y: 120 },
        { x: 800, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ss-iron', x: 360, y: BANK - 40, size: 40, material: 'iron' },
    { id: 'ss-wood', x: 640, y: BED - 40, size: 40 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 870,
    y: CLIFF,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The gate wants weight on the basin floor, and the cliff wants a full basin.',
    'Flood the basin and the wooden crate floats off the plate.',
    'Iron sinks and stays. It takes two to shove it.',
  ],
};

export const DAILY_N09_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Shoves the iron crate with you, then holds the fill ring',
      actions: [
        { kind: 'walk', dir: 1, ticks: 108 },
        // Back to the wall: the shove carried it on past where it recorded.
        { kind: 'walk', dir: -1, ticks: 150 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'wait', ticks: 400 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'walk', dir: 1, ticks: 108 },
    { kind: 'runTo', x: 400 },
    { kind: 'waitForWater', id: 'ss-basin', above: 250 },
    { kind: 'swimTo', x: 780, maxTicks: 400 },
    { kind: 'runTo', x: 870, maxTicks: 200 },
  ],
};
