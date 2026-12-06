import type { LaserDef, LevelDef } from '../levels';
import type { CrusherDef } from '../machines';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

const FLOOR = 420;
/** The guard ledge's top (a bracketed shelf; the floor under it is open). */
const LD_TOP = 340;
/** P2's west edge (doc 1120; see "Changes from the doc"). */
const P2_X = 1140;
/** The grid beams hang from its roof's underside. */
const GRID_TOP = 200;

/** A floor-to-roof beam at x, cut while every switch in `wired` is held. */
const beam = (
  id: string,
  x: number,
  top: number,
  wired: string[] = []
): LaserDef => ({
  id,
  x1: x,
  y1: top,
  x2: x,
  y2: FLOOR,
  controlledBySwitchIds: wired,
});

/**
 * An 80 px crusher on a 2 s cycle: up (safe) 0–60 of every 120 ticks,
 * glowing 30–60, then a lethal 60-tick stroke (down and back up).
 */
const crusher = (id: string, x: number): CrusherDef => ({
  id,
  x,
  width: 80,
  topY: 140,
  bottomY: FLOOR,
  periodTicks: 120,
  firstSlamTick: 60,
  slamTicks: 60,
  telegraphTicks: 30,
});

/**
 * Daily 61 · Bare Hands (plans/daily/challenges/daily_061.md), Week 9 day 5.
 * No bow and no chain (the chamber hands out neither): every hazard is
 * beaten by something it does itself. L1 has no plate, so only an echo's
 * death stops it (2 s). The grid's plate P2 lies on S2's shelf, and S2
 * eats any echo that climbs up there; a sentinel dozing after a meal is a
 * body on the plate under it, so the echo is fed to S2 over P2 and the
 * 3 s doze holds the grid off.
 *
 * - Echo 1 passes under C1 as it lifts at 2.0 s, waits in the nook and
 *   walks into L1 at 5.05 s: it shatters and L1 is dark until 7.05 s.
 * - Echo 2 passes C1 at 4.0 s, walks through L1 on the short, waits at
 *   x 1000 and at 6.5 s runs and jumps onto LD's west end, behind S2 as
 *   it heads east. S2 turns on it (6.93 s) and eats it mid-climb at
 *   7.22 s with its centre at 1158, over P2; the dozing S2 alone holds P2
 *   from 7.23 to 10.23 s.
 * - You pass C1 0.3 s behind echo 2, walk through L1 on the short (5.3 s),
 *   under the shelf, across the grid 7.55–8.2 s, jump S3 as it charges
 *   you (9.6 s), wait at C3 and enter it as it lifts (12.2 s, 13 ticks
 *   into its cycle), clear L3 at 12.75 s and reach the exit at 804
 *   (13.4 s).
 *
 * Changes from the doc:
 * - S2 rushes any echo on its shelf (a sentinel chases echoes in its lane
 *   at 1.25× its speed and eats one ~34 px in front of it) instead of
 *   patrolling past it. So echo 2 never stands on P2: it is eaten
 *   mid-climb and the doze alone holds the plate (doc: on P2 at 7.0,
 *   eaten 7.85, grid off to 10.85).
 * - P2 is x 1140–1220 (doc 1120–1200). With the doc's plate a climb from
 *   the west fed S2 over P2 unless S2 was within 10 px of its west end
 *   (about 24 of its 174-tick beat; tested: a climb at 8.0 s was eaten
 *   with S2 at 1120, held P2 and you escaped). Now the climb has to come
 *   while S2 heads east or turns at its east end (about 100 of the 174
 *   ticks); a climb in front of it is the doc's Failure 2.
 * - A stone pier (x 1240–1280, y 160–360) hangs from the grid's roof at
 *   LD's east end. An echo that jumped straight up beside the shelf's
 *   east end and drifted west fed S2 over P2 at any point of its beat
 *   (tested: climbs at 7.2–8.2 s all held P2 and you escaped). Now LD is
 *   climbed only from the west; the floor under both stays open (60 px).
 * - L3 is at x 2400, flush with C3 (doc 2440), dark 24–62 of every 120
 *   ticks (doc 0.4–1.2 s). The doc's beam left a 32 px pocket between C3
 *   and L3: you took C3 at any safe moment, stood there and waited for L3
 *   (tested). Now nowhere between them is safe, and the two agree on 30
 *   entry ticks (0.5 s) each cycle, the doc's 0.48 s.
 * - C1 and C3 slam for 60 ticks of every 120 from tick 60 (the engine has
 *   no separate rise: the doc's 0.6 s down and 0.4 s rise are one lethal
 *   second), glowing the 30 ticks before. Up windows as the doc's.
 * - P2 is a fed plate (`enemyWeight: 'fed'`): only a sentinel dozing
 *   after a meal weighs it, besides bodies. That is the engine's existing
 *   rule (`vault.ts`); the doc's planned engine addition wasn't needed.
 * - Walls close both ends of the floor; the doc's x 2855 floor end had
 *   none.
 * - Left out: the Aegis Pip reward and the Rift Kit wrapper (no engine
 *   fields), the crusher and pulse-laser cycle dials, and a separate
 *   dozing-sentinel lamp (P2's own lamp stays lit while S2 dozes on it).
 */
export const DAILY_061: LevelDef = {
  id: 'daily-061-bare-hands',
  dayLabel: 'Daily 40 • Scarcity',
  title: 'Bare Hands',
  subtitle: 'No bow, no chain. Let the floor do the killing.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 14000,
  parMoves: 22,
  echoVault: false,
  corruption: true,
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('bh-wall-w', 0, 0, 25),
    block('bh-floor', 25, FLOOR, 2830),
    block('bh-wall-e', 2855, 0, 25),
    block('bh-ceil1', 25, 100, 960, 40),
    // The guard ledge: a shelf on wall brackets, open floor beneath.
    block('bh-ld', 1080, LD_TOP, 160, 20),
    // The grid's roof, and its pier against LD's east end (no climb there).
    block('bh-ceil2', 1280, 160, 160, 40),
    block('bh-pier', 1240, 160, 40, LD_TOP + 20 - 160),
  ],
  switches: [
    {
      id: 'P2',
      x: P2_X,
      y: LD_TOP,
      width: 80,
      color: 'cyan',
      label: 'Grid',
      // Only a sentinel dozing after a meal weighs it (besides bodies).
      enemyWeight: 'fed',
      wirePoints: [
        { x: P2_X + 40, y: LD_TOP + 4 },
        { x: P2_X + 40, y: LD_TOP + 16 },
        { x: 1260, y: LD_TOP + 16 },
        { x: 1260, y: GRID_TOP - 4 },
        { x: 1420, y: GRID_TOP - 4 },
      ],
    },
  ],
  lasers: [
    // No plate: only a short stops it.
    beam('L1', 770, 140),
    beam('L2a', 1300, GRID_TOP, ['P2']),
    beam('L2b', 1360, GRID_TOP, ['P2']),
    beam('L2c', 1420, GRID_TOP, ['P2']),
    // Flush with C3, dark 24–62 of every 120 ticks.
    {
      ...beam('L3', 2400, 140),
      pulse: { onTicks: 82, offTicks: 38, offsetTicks: 58 },
    },
  ],
  crushers: [crusher('C1', 560), crusher('C3', 2300)],
  spikes: [],
  crates: [],
  sentinels: [
    // The guard on its shelf: it rushes any echo that climbs up there.
    {
      id: 'S2',
      x: 1102,
      y: LD_TOP - 22,
      minX: 1102,
      maxX: 1218,
      speed: 80,
      radius: 22,
    },
    // The floor guard: it charges you on its floor; jump it.
    {
      id: 'S3',
      x: 1998,
      y: FLOOR - 22,
      minX: 1742,
      maxX: 1998,
      speed: 120,
      radius: 22,
    },
  ],
  key: null,
  exit: {
    x: 2600,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The first beam has no plate. Only an echo walking into it stops it, for two seconds.',
    'A guard that eats an echo dozes where it stands, and a dozing guard weighs the plate under it.',
    'Climb onto the shelf behind the guard, not in front of it.',
    'Jump the floor guard, then enter the last crusher the moment it lifts.',
  ],
};

/** Wait west of C1, then pass under it as it lifts at `tick`; stop at `nookX`. */
const throughC1 = (tick: number, nookX: number): WaypointAction[] => [
  { kind: 'runTo', x: 540 },
  { kind: 'waitUntil', tick },
  { kind: 'runTo', x: nookX },
];

export const DAILY_061_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The short: waits in the nook, dies in L1',
      actions: [
        ...throughC1(120, 745),
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 820 },
      ],
    },
    {
      roleLabel: 'The meal: climbs behind S2, eaten over P2',
      actions: [
        ...throughC1(240, 720),
        { kind: 'waitForLaser', laserId: 'L1', on: false },
        { kind: 'runTo', x: 1000 },
        // S2 is heading east: climb on behind it.
        { kind: 'waitUntil', tick: 390 },
        { kind: 'runTo', x: 1050 },
        { kind: 'jumpTo', x: 1170 },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    ...throughC1(258, 700),
    { kind: 'waitForLaser', laserId: 'L1', on: false },
    // Under the shelf to the grid, and across while S2 dozes on P2.
    { kind: 'runTo', x: 1262 },
    { kind: 'waitForSwitch', switchId: 'P2' },
    { kind: 'runTo', x: 1760 },
    { kind: 'jumpTo', x: 2100 },
    { kind: 'runTo', x: 2240 },
    // Into C3 as it lifts: through L3 in the 0.5 s they agree.
    { kind: 'waitForCrusher', id: 'C3', phase: 'up' },
    { kind: 'runTo', x: 2600 },
  ],
};
