import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import type { PendulumDef } from '../pendulums';
import { block, ledge, spawnOn } from './build';

const FLOOR = 440;
/** Passage roofs: 30 px of stone whose underside is 80 px over the floor. */
const ROOF = 330;

/** A low passage roof over a blade's floor zone (you can't jump a blade). */
const roof = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: ROOF,
  width,
  height: 30,
  style: 'stone',
});

/** A gallery blade: a 120 px arm, its bottom 20 px over the floor. */
const blade = (
  id: string,
  x: number,
  period: number,
  phase = 0,
  amplitude = 70
): PendulumDef => ({
  id,
  pivot: { x, y: 300 },
  length: 120,
  amplitude,
  period,
  phase,
});

/**
 * Daily 38 · Pendulum Run (plans/daily/challenges/daily_038.md), Week 6
 * day 3. Two beacon segments of blades and hammers, two statues each, and
 * a statue is the only brake. Each segment has two hazards no live timing
 * gets through and spike patches only where a statue brakes them; the rest
 * you time. Hourglass buttons at each start hold the far gates open 24 s
 * after you step off.
 *
 * The Long Gallery (segment 1):
 * - Echo 1 times Q1 and K1, hops up the step and dies on SP2, the crystal
 *   pedestal at Q2a's west extreme. Q2a halts on the statue there, its
 *   blade inside the passage roof, over your head.
 * - Echo 2 walks under the braked Q2a, times Q2b on its own, hauls on R
 *   over the pit, shoots D's rope level from the far lip (the bridge falls
 *   across pit D), then walks into SP4 under K2 as its hammer lifts: the
 *   statue jams K2 up.
 * - You follow echo 2's route, hop the statue in K2, cross D, time Q3 and
 *   reach Beacon BC1 through G1 at 1278 (21.3 s).
 * The Hammer Hall (segment 2):
 * - Echo 1 walks into SP6 under K4 on K5's slam: the statue jams K4 (and
 *   only K4), so K3 and K5 share a window.
 * - Echo 2 jumps the row over the statue, times the giant Q4, jumps the K7
 *   pit (not the ring above it) and dies on SP8, the pedestal at Q5's west
 *   extreme: Q5 halts there.
 * - You take the row and Q4 the same way, walk under the braked Q5, time
 *   K6 and Q6 and leave through G2 at 1078 (18 s). 2356 ticks in all.
 *
 * Changes from the doc (each found by running the engine):
 * - Every blade swings through a low passage (roof underside 80 px over
 *   the floor, stage 31's rule). In the open a jump clears a blade at the
 *   bottom of its swing: the doc's Q1 on open floor was crossed with one
 *   jump from 55 of 120 start ticks. Arms are 120 px (Q4 and Q5: 200)
 *   with their tips 20 px over the floor; pivots and beats are re-derived.
 * - A statue on the floor stops a blade low, where it still cuts the
 *   walkway. SP2 and SP8 are crystal-topped pedestals at the west extremes
 *   (each reached from a step; a jump from the step can't clear them), so
 *   the halted blade rests inside the roof. That makes the west blade of
 *   the pair the braked one (doc: Q2b).
 * - The pair: Q2a and Q2b 170 px apart, a quarter swing out of step, 3.3 s
 *   (doc: antiphase, 2.0 s, 100 px). With these arms, antiphase 150 px
 *   apart let a straight run through; now no route on foot does, and Q2b
 *   alone leaves 31 ticks.
 * - K2 slams 40 of every 60 ticks (the engine's slam is 30; the doc's
 *   1.2 s cycle left 42 safe ticks for a 26-tick crossing).
 * - The hammer row slams back toward you (K3/K4/K5 at 1.0/0.5/0 s; doc
 *   0/0.5/1.0): a run could ride the doc's forward wave. K4 is
 *   80 px and SP6 32 px wide: with a 60 px K4 the statue overlapped K3 too
 *   and jammed both.
 * - Q5 is a fast 200 px arm (2.67 s) that no one times on its own. The doc
 *   made Q5 crossing K6 untimeable, but no K6 phase closed that on foot
 *   (cycles of 100 and 200 ticks, every 5), so K6 stands after it alone
 *   (1.6 s, a 46-tick window).
 * - Pits R and D are 260 px (doc 200 and 120): a running jump from the lip
 *   clears up to ~245. D's bridge is as long, so its rope matters; R's ring
 *   is at (1300, 300) and a pumped haul lands 8 px past the lip.
 * - Rift-touched like the rest of the Clockwork Gauntlet (no fields):
 *   paradox snags are live. A snagged echo stalls into stone, a brake
 *   like a statue, so it still costs an echo; the route below verifies
 *   with snags on.
 * - 4220 px wide (doc 3840): passages need room.
 * - Missing: blade arcs and beat markers, the red under-0.4 s flash, the
 *   cut spark on K7, and the Lull Feather reward.
 */
export const DAILY_038: LevelDef = {
  id: 'daily-038-pendulum-run',
  dayLabel: 'Daily 65 • Clockwork Gauntlet',
  title: 'Pendulum Run',
  subtitle: 'Brake what you can’t time. Time what you can’t brake.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 4220,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 40000,
  parMoves: 50,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(62, FLOOR),
  segments: [
    {
      id: 'long-gallery',
      title: 'The Long Gallery',
      spawn: spawnOn(62, FLOOR),
      maxClones: 2,
      beacon: { x: 2220, y: FLOOR },
    },
    {
      id: 'hammer-hall',
      title: 'The Hammer Hall',
      spawn: spawnOn(2206, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('pr-wall-w', 0, 0, 40),
    block('pr-floor-1', 40, FLOOR, 1130),
    roof('pr-roof-q1', 170, 300),
    // Echo 1's way up to SP2: a ledge, then the spiked pedestal.
    ledge('pr-step', 640, 370, 40),
    {
      id: 'pr-pedestal',
      x: 700,
      y: ROOF,
      width: 40,
      height: 30,
      style: 'stone',
    },
    roof('pr-roof-q2', 750, 400),
    // Pit R (bottomless), then K2's floor and the drawbridge pit.
    block('pr-floor-2', 1430, FLOOR, 160),
    block('pr-floor-3', 1850, FLOOR, 1130),
    roof('pr-roof-q3', 1860, 280),
    // Segment 2: Q4's long passage, then the K7 pit under ring RT.
    roof('pr-roof-q4', 2590, 370),
    block('pr-floor-4', 3100, FLOOR, 1080),
    // Echo 2's way up to SP8, then Q5 and Q6's passages.
    ledge('pr-step-2', 3140, 370, 40),
    {
      id: 'pr-pedestal-2',
      x: 3200,
      y: ROOF,
      width: 40,
      height: 30,
      style: 'stone',
    },
    roof('pr-roof-q5', 3250, 330),
    roof('pr-roof-q6', 3720, 280),
    {
      id: 'g1',
      x: 2160,
      y: 260,
      width: 20,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 'ts1',
      behavior: 'retract',
    },
    {
      id: 'g2',
      x: 4040,
      y: 260,
      width: 20,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 'ts2',
      behavior: 'retract',
    },
    block('pr-wall-e', 4180, 0, 40),
  ],
  switches: [],
  lasers: [],
  spikes: [
    { id: 'sp2', x: 700, y: ROOF, width: 40, orientation: 'up' },
    { id: 'sp-roof-q2', x: 750, y: ROOF, width: 400, orientation: 'up' },
    { id: 'sp4', x: 1500, y: FLOOR, width: 40, orientation: 'up' },
    { id: 'sp6', x: 2424, y: FLOOR, width: 32, orientation: 'up' },
    { id: 'sp8', x: 3200, y: ROOF, width: 40, orientation: 'up' },
    { id: 'sp-roof-q5', x: 3250, y: ROOF, width: 330, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  pendulums: [
    blade('q1', 320, 200),
    blade('q2a', 840, 200),
    blade('q2b', 1010, 200, 50),
    blade('q3', 2000, 200),
    // The giant: a 200 px arm, slow.
    {
      id: 'q4',
      pivot: { x: 2780, y: 220 },
      length: 200,
      amplitude: 60,
      period: 240,
    },
    // Q5: as long, and fast. Nobody runs under it.
    {
      id: 'q5',
      pivot: { x: 3400, y: 220 },
      length: 200,
      amplitude: 60,
      period: 160,
    },
    blade('q6', 3860, 200),
  ],
  crushers: [
    {
      id: 'k1',
      x: 540,
      width: 60,
      topY: 260,
      bottomY: FLOOR,
      periodTicks: 96,
      firstSlamTick: 30,
    },
    {
      id: 'k2',
      x: 1490,
      width: 60,
      topY: 260,
      bottomY: FLOOR,
      periodTicks: 60,
      firstSlamTick: 20,
      slamTicks: 40,
    },
    // The hammer row: the slams run back up the line toward you.
    {
      id: 'k3',
      x: 2340,
      width: 60,
      topY: 260,
      bottomY: FLOOR,
      periodTicks: 90,
      firstSlamTick: 60,
    },
    {
      id: 'k4',
      x: 2400,
      width: 80,
      topY: 260,
      bottomY: FLOOR,
      periodTicks: 90,
      firstSlamTick: 30,
    },
    {
      id: 'k5',
      x: 2480,
      width: 60,
      topY: 260,
      bottomY: FLOOR,
      periodTicks: 90,
      firstSlamTick: 0,
    },
    // K7 in the pit: it only cuts chains hauled through it.
    {
      id: 'k7',
      x: 3010,
      width: 60,
      topY: 450,
      bottomY: 540,
      periodTicks: 90,
      firstSlamTick: 0,
    },
    {
      id: 'k6',
      x: 3620,
      width: 60,
      topY: 260,
      bottomY: FLOOR,
      periodTicks: 96,
      firstSlamTick: 0,
    },
  ],
  timerSwitches: [
    { id: 'ts1', x: 56, y: FLOOR, durationTicks: 1440 },
    { id: 'ts2', x: 2200, y: FLOOR, durationTicks: 1440 },
  ],
  rings: [
    { id: 'r', x: 1300, y: 300 },
    { id: 'rt', x: 3040, y: 300 },
  ],
  drawbridges: [
    {
      id: 'd',
      hingeX: 1590,
      y: FLOOR,
      length: 260,
      side: 1,
      anchor: { x: 1565, y: 430 },
    },
  ],
  exit: {
    x: 4090,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Two hazards in each half can’t be run live. Crystal sits exactly where a statue brakes them.',
    'Die on the crystal between passes, or the blade cuts you first and no statue forms.',
    'A crusher jams on a statue beneath it. The rope on the drawbridge takes a level arrow.',
    'Don’t hook the ring under the hammer: it cuts chains. Jump that pit.',
  ],
};

/** Under Q1 behind its blade, then through K1 as its hammer lifts. */
const q1k1: WaypointAction[] = [
  { kind: 'runTo', x: 140 },
  { kind: 'waitForPendulum', id: 'q1', until: 'leftApex' },
  { kind: 'wait', ticks: 25 },
  { kind: 'runTo', x: 500 },
  { kind: 'waitForCrusher', id: 'k1', phase: 'up' },
];

/** Under the braked Q2a, then Q2b on its own beat, to the pit's lip. */
const q2b: WaypointAction[] = [
  { kind: 'runTo', x: 620 },
  { kind: 'waitForPendulum', id: 'q2a', until: 'halted' },
  { kind: 'runTo', x: 764 },
  { kind: 'waitForPendulum', id: 'q2b', until: 'leftApex' },
  { kind: 'wait', ticks: 14 },
  { kind: 'runTo', x: 1155 },
];

/** Haul on R over the pit. */
const haulR: WaypointAction[] = [
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 10 },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 20 },
];

/** K3, the statue in K4 and K5 in one jump, on K5's slam. */
const hammerRow: WaypointAction[] = [
  { kind: 'runTo', x: 2320 },
  { kind: 'waitForCrusher', id: 'k4', phase: 'jammed' },
  { kind: 'waitForCrusher', id: 'k5', phase: 'glow' },
  { kind: 'waitForCrusher', id: 'k5', phase: 'slam' },
  { kind: 'runTo', x: 2380 },
  { kind: 'jumpTo', x: 2564 },
];

/** Under the giant behind its blade, and over the K7 pit. */
const q4: WaypointAction[] = [
  { kind: 'runTo', x: 2564 },
  { kind: 'waitForPendulum', id: 'q4', until: 'leftApex' },
  { kind: 'wait', ticks: 40 },
  { kind: 'runTo', x: 2970 },
  { kind: 'jumpTo', x: 3115 },
];

export const DAILY_038_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Statue on SP2: brakes Q2a high',
          actions: [
            ...q1k1,
            { kind: 'runTo', x: 615 },
            { kind: 'jumpTo', x: 660 },
            { kind: 'jumpTo', x: 720 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Hauls R, cuts D’s rope, statue on SP4: jams K2',
          actions: [
            ...q1k1,
            ...q2b,
            ...haulR,
            { kind: 'runTo', x: 1452 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'waitForCrusher', id: 'k2', phase: 'slam' },
            { kind: 'waitForCrusher', id: 'k2', phase: 'glow' },
            { kind: 'runTo', x: 1520, maxTicks: 30 },
          ],
        },
      ],
      finalPlayer: [
        ...q1k1,
        ...q2b,
        ...haulR,
        { kind: 'runTo', x: 1452 },
        { kind: 'waitForCrusher', id: 'k2', phase: 'jammed' },
        { kind: 'waitForDrawbridge', id: 'd' },
        { kind: 'jumpTo', x: 1620 },
        { kind: 'runTo', x: 1840 },
        { kind: 'waitForPendulum', id: 'q3', until: 'leftApex' },
        { kind: 'wait', ticks: 36 },
        { kind: 'runTo', x: 2220, maxTicks: 200 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Statue on SP6: jams K4',
          actions: [
            { kind: 'runTo', x: 2320 },
            { kind: 'waitForCrusher', id: 'k5', phase: 'glow' },
            { kind: 'waitForCrusher', id: 'k5', phase: 'slam' },
            { kind: 'runTo', x: 2430, maxTicks: 40 },
          ],
        },
        {
          roleLabel: 'Statue on SP8: brakes Q5 high',
          actions: [
            ...hammerRow,
            ...q4,
            { kind: 'runTo', x: 3135 },
            { kind: 'jumpTo', x: 3160 },
            { kind: 'jumpTo', x: 3220 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        ...hammerRow,
        ...q4,
        { kind: 'waitForPendulum', id: 'q5', until: 'halted' },
        { kind: 'runTo', x: 3594 },
        { kind: 'waitForCrusher', id: 'k6', phase: 'up' },
        { kind: 'runTo', x: 3704 },
        { kind: 'waitForPendulum', id: 'q6', until: 'leftApex' },
        { kind: 'wait', ticks: 36 },
        { kind: 'runTo', x: 4124, maxTicks: 200 },
      ],
    },
  ],
};
