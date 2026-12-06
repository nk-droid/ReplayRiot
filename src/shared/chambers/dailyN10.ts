import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Quay and pier tops, the races' full line and their beds. */
const TOP = 240;
const FULL = 260;
const BED = 500;
/** The cellar floor under the hatch. */
const CELLAR = 400;

/** Each race's west edge and width; the last is the widest. */
const A_X = 380;
const B_X = 800;
const C_X = 1200;
const RACE_W = 240;
const C_W = 300;
/** The mill-house: its hatch over the cellar, with a lip each side. */
const HOUSE_X = C_X + C_W;
const CELLAR_X = 1690;
const HATCH_X = CELLAR_X + 40;

/** Everyone lets go of their ring on this tick. */
const T_RELEASE = 490;

const race = (id: string, x: number, width = RACE_W) => ({
  id,
  x,
  y: FULL,
  width,
  height: BED - FULL,
  startY: FULL,
});

const sluice = (id: string, waterId: string, x: number) => ({
  id,
  waterId,
  levels: [FULL, BED] as [number, number],
  ratePxPerSec: 160,
  handle: { x, y: TOP - 19 },
  slotDir: 1 as const,
});

const wheel = (id: string, sluiceId: string, x: number) => ({
  id,
  sluiceId,
  x,
  y: 190,
  radius: 60,
  spinDownTicks: 45,
});

/**
 * Daily N10 · Backwash (plans/daily/challenges/new_n10.md), Iron & Tide,
 * Adept. A mill with three races in a row, A, B and C, piers between them
 * and the mill-house past the last. A great wheel stands over each race
 * (`flywheels.ts`), and each race has a drain sluice whose ring sits just
 * past it, on the next pier or the mill-house deck (`sluices.ts`): pulled,
 * the race drains; let go, it fills back up. A wheel turns while its race's
 * water moves: backward while it drains, forward while it fills, and for
 * 0.75 s after. The hatch in the mill-house deck, over the cellar and the
 * exit, opens only while all three wheels turn forward.
 *
 * So the door opens when the rings are let go, not pulled, and all three
 * races must be filling at once: three hands on three rings, and one of
 * them is yours.
 *
 * - Everyone swims east. Echo 1 climbs out on the first pier, pulls ring A
 *   and holds it (the race drains behind it). Echo 2 swims on to the
 *   second pier and does the same with ring B.
 * - You cross the last and widest race, stand on the hatch, pull ring C
 *   from there and hold it.
 * - All three let go at 8.2 s. The races fill, the wheels turn forward and
 *   the hatch drops you into the cellar.
 *
 * You let go with the echoes: from 0.6 s before them to 1.9 s after
 * (tested; ring C has drained less, so its wheel turns forward for less).
 * One body can't keep two races: let go of B and cross C to its ring, and
 * B's wheel has stopped before C's starts (tested: about 1 s short).
 */
export const DAILY_N10: LevelDef = {
  id: 'daily-n10-backwash',
  dayLabel: 'Daily 25 • Iron & Tide',
  title: 'Backwash',
  subtitle: 'The wheels turn when you let go.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 10500,
  parMoves: 12,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(160, TOP),
  platforms: [
    block('bw-wall-w', 0, 0, 25),
    block('bw-quay-w', 25, TOP, A_X - 25),
    block('bw-bed-a', A_X, BED, RACE_W),
    block('bw-pier-1', A_X + RACE_W, TOP, B_X - A_X - RACE_W),
    block('bw-bed-b', B_X, BED, RACE_W),
    block('bw-pier-2', B_X + RACE_W, TOP, C_X - B_X - RACE_W),
    block('bw-bed-c', C_X, BED, C_W),
    // The mill-house: a cellar under a hatch in its deck.
    block('bw-house-w', HOUSE_X, TOP, CELLAR_X - HOUSE_X),
    block('bw-lip-w', CELLAR_X, TOP, 40, 20),
    block('bw-lip-e', HATCH_X + 60, TOP, 40, 20),
    block('bw-cellar', CELLAR_X, CELLAR, 140),
    block('bw-house-e', CELLAR_X + 140, TOP, 1895 - CELLAR_X - 140),
    {
      id: 'bw-hatch',
      x: HATCH_X,
      y: TOP,
      width: 60,
      height: 20,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'bw-wheel-a',
      controlledBySwitchIds: ['bw-wheel-a', 'bw-wheel-b', 'bw-wheel-c'],
    },
    block('bw-wall-e', 1895, 0, 25),
  ],
  water: [
    race('bw-race-a', A_X),
    race('bw-race-b', B_X),
    race('bw-race-c', C_X, C_W),
  ],
  sluices: [
    sluice('bw-s-a', 'bw-race-a', A_X + RACE_W + 40),
    sluice('bw-s-b', 'bw-race-b', B_X + RACE_W + 40),
    sluice('bw-s-c', 'bw-race-c', HOUSE_X + 100),
  ],
  flywheels: [
    wheel('bw-wheel-a', 'bw-s-a', A_X + RACE_W / 2),
    wheel('bw-wheel-b', 'bw-s-b', B_X + RACE_W / 2),
    wheel('bw-wheel-c', 'bw-s-c', C_X + C_W / 2),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: HATCH_X + 50,
    y: CELLAR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Pull a ring and its race drains: the wheel turns backward. Let go and it fills: forward.',
    'The hatch opens only while all three wheels turn forward.',
    'Three rings, three hands, and one of them is yours.',
  ],
};

/** Swim east to a ring, hook it and hold it until T_RELEASE. */
const keeper = (stops: number[], standX: number): WaypointAction[] => [
  ...stops.map((x): WaypointAction => ({ kind: 'swimTo', x, maxTicks: 400 })),
  { kind: 'runTo', x: standX },
  { kind: 'face', dir: -1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 12 },
  { kind: 'waitUntil', tick: T_RELEASE },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 200 },
];

export const DAILY_N10_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Keeps race A from the first pier',
      actions: keeper([A_X + RACE_W + 60], A_X + RACE_W + 130),
    },
    {
      roleLabel: 'Keeps race B from the second pier',
      actions: keeper(
        [A_X + RACE_W + 60, B_X + RACE_W + 60],
        B_X + RACE_W + 130
      ),
    },
  ],
  finalPlayer: [
    // Hold the last ring from the hatch itself: it drops you when it opens.
    ...keeper(
      [A_X + RACE_W + 60, B_X + RACE_W + 60, HOUSE_X + 40],
      HATCH_X + 30
    ).slice(0, -1),
    { kind: 'wait', ticks: 40 },
    { kind: 'runTo', x: HATCH_X + 50, maxTicks: 200 },
  ],
};
