import { fixedLamp } from '../eclipse';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Hold a direction for exactly n ticks (a runTo that never arrives). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/**
 * Perch U's top. From a stunned feral's head (feet 402), the highest
 * footing in the lower hall, your best jump tops out at feet ≈ 300.
 */
const PERCH_Y = 286;

/**
 * Daily 35 · Static Bloom (plans/daily/challenges/daily_035.md), Week 5
 * "Static Bloom" day 7, the capstone. Every strain, two echoes: each wears
 * two in turn, because a purified echo plays on from where it froze. Three
 * plates, each felt by one strain: PA by a Mirror echo (cyan rim), PB by a
 * Loop (amber), HP by a Feral (crimson).
 *
 * - Echo 1 walks to wall W1's foot in grey bloom FG (open 90 of every 180
 *   ticks), waits out the closed half west of cyan mote Mc's bob, and jumps
 *   7 ticks before its ring fills: it freezes at 240, feet 49 px up, the
 *   step over W1. Recorded on: it holds Right against W1 for 700 ticks.
 * - Echo 2 climbs echo 1 onto the balcony, walks to the station and dances
 *   (Right 10 onto PB, idle 45, Left 10 back into amber FL, idle): it
 *   fractures at 557 into a Loop that paces PB, held 48 ticks and released
 *   72 of every 120, with zero drift. Recorded on: Left 10 into crimson FC.
 * - You climb echo 1, stand on LP1 and lamp Λ1 wakes it at 394, late in an
 *   open bloom (it can't re-freeze). It drops to the floor pressed against
 *   W1 until Mc rises at 463 and turns it Mirror: its Right is now Left and
 *   it walks home to PA (580). Gate GC opens.
 * - The lock is one beat: GB (shut while PB is down) sits on the lip of a
 *   200 px hole and beam LB (dark while PB is down) is in the air over it.
 *   You cross GB at ~660 with PB up and LB at ~710 with PB down.
 * - On LP2 lamp ΛB wakes echo 2 at 777; it steps into FC and breaks Feral
 *   at 836. You are the only clean body (echo 1 is Mirror), so it hunts you
 *   east, drops through the hole (it hops every brink and can't clear
 *   200 px), runs the lower hall and trees under perch U, on HP. You went
 *   through GC onto U and wait in the portal: escape at 1378 (23.0 s).
 *
 * Changes from the doc:
 * - Strain plates. The doc's plates are plain, and each strain was
 *   skippable (all tested):
 *   - PA `mirrorOnly` (new): a clean echo 1 recorded walking straight back
 *     reached PA at 547; you only had to let the feral drop into the lower
 *     hall before heading for U (it hunts the nearest clean body), escape
 *     1378. No Mirror.
 *   - PB `loopOnly` (daily 30's): a clean echo 2 stepped onto PB as you
 *     jumped the lock, then walked into FC and went feral, escape 1349. No
 *     Loop, no ΛB.
 *   - HP `feralOnly` (stage 115's): echo 2, woken by ΛB, played a recorded
 *     walk down the hole to HP, escape 1151. No Feral.
 * - The lower hall is a dead end for you:
 *   - U's top is y 286 (doc 310; 154 px over the floor, 16 px under the
 *     balcony's end). At 310 a runner who dropped into the lower hall got
 *     up onto U twice over (tested): from crate C's top, jumping straight
 *     up beside U and drifting onto it; and by stunning the feral beside U
 *     and standing on its head (the kill box is inset, so no touch), with
 *     no Loop, no Mirror, no lock and no GC. Your best jump rises 102 px:
 *     from a feral's head (feet 402) that's feet ≈ 300.
 *   - No crate C, so HP holds one body (doc: weight 2, crate + feral). A
 *     feral standing on the crate would put its head at 362, a step up.
 * - The doc's drop off the station's edge is a 200 px hole (x 1300–1500)
 *   between GB (x 1280, doc 1260) and LB (x 1484, doc 1495). A feral hops
 *   at every brink: over a 160 px hole it crossed LB's line mid-hop and
 *   was shorted (tested). It can't clear 200 px, and LB is past its arc
 *   down. Your running jump crosses 200 px, so gate, hole and beam are one
 *   beat, and GB sits flush on the lip: nowhere to stand between them (on
 *   the doc's 235 px of balcony you could wait out the loop's phase).
 *   Lintels (y 0–110) roof the lock and GC. HP is x 2550–2610 under the
 *   portal (doc 2560–2680), LP2 x 1640 (doc 1700).
 * - Mote Mc bobs straight up out of the floor at W1's foot (x 546, y 510 ↔
 *   420, 60 px/s, 3 s round trip) instead of the doc's 80 × 40 ellipse,
 *   which would sit on a waiting echo all the time. It touches a body on
 *   the floor at the wall only on ticks 103–167 of every 180 (the closed
 *   bloom), and never a step frozen 30+ px up.
 * - PB is x 1132 (doc 1120): no spot is both in FL and within PB's reach,
 *   so no Loop can stand still on PB.
 * - Λ1 hangs on W1's face (552, 296) at 110° ± 20°, 110 px: it reaches a
 *   step frozen at W1's foot but not the floor (a Mirror echo 1 isn't woken
 *   back). ΛB shines straight down on FL and misses the feral's spot in FC
 *   (it isn't woken as it tears).
 * - Left out: the Frost Arrow × 2 reward (no `riftReward` field) and the
 *   feral's target thread.
 */
export const DAILY_035: LevelDef = {
  id: 'daily-035-static-bloom',
  dayLabel: 'Daily 76 • Static Bloom',
  title: 'Static Bloom',
  subtitle: 'One garden, every strain. Each echo blooms twice.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 26000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(120, 440),
  platforms: [
    block('sb-wall-w', 0, 0, 40),
    block('sb-floor', 40, 440, 2800),
    block('sb-wall-e', 2840, 0, 40),
    // W1: 170 px of stone, the balcony's west end.
    block('sb-w1', 560, 270, 40, 170),
    block('sb-balcony-w', 600, 270, 700, 30),
    block('sb-balcony-e', 1500, 270, 1020, 30),
    // Perch U, 16 px below the balcony's end, out of reach of the floor.
    block('sb-perch', 2520, PERCH_Y, 120, 20),
    // Lintels: nobody jumps the lock or gate GC.
    block('sb-lintel-lock', 1200, 0, 320, 110),
    block('sb-lintel-gc', 2160, 0, 100, 110),
    {
      id: 'gb',
      x: 1280,
      y: 110,
      width: 20,
      height: 160,
      style: 'bridge',
      controlledBySwitchId: 'pb',
      behavior: 'extend',
    },
    {
      id: 'gc',
      x: 2200,
      y: 110,
      width: 20,
      height: 160,
      style: 'bridge',
      controlledBySwitchId: 'pa',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'pa',
      x: 40,
      y: 440,
      width: 40,
      color: 'cyan',
      label: 'PA',
      mirrorOnly: true,
      wirePoints: [
        { x: 60, y: 440 },
        { x: 60, y: 60 },
        { x: 2210, y: 60 },
        { x: 2210, y: 110 },
      ],
    },
    {
      id: 'pb',
      x: 1132,
      y: 270,
      width: 40,
      color: 'amber',
      label: 'PB',
      loopOnly: true,
      wirePoints: [
        { x: 1152, y: 274 },
        { x: 1152, y: 290 },
        { x: 1290, y: 290 },
        { x: 1290, y: 270 },
      ],
    },
    {
      id: 'lp1',
      x: 640,
      y: 270,
      width: 40,
      color: 'cyan',
      label: 'LP1',
      wirePoints: [
        { x: 660, y: 274 },
        { x: 660, y: 290 },
        { x: 556, y: 290 },
      ],
    },
    {
      id: 'lp2',
      x: 1640,
      y: 270,
      width: 40,
      color: 'cyan',
      label: 'LP2',
      wirePoints: [
        { x: 1660, y: 270 },
        { x: 1660, y: 130 },
        { x: 1112, y: 130 },
      ],
    },
    {
      id: 'hp',
      x: 2550,
      y: 440,
      width: 60,
      color: 'magenta',
      label: 'HP',
      feralOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 2580, y: 440 },
        { x: 2580, y: PERCH_Y + 20 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fg',
      rect: { x: 480, y: 260, w: 80, h: 180 },
      strain: 'stall',
      mode: 'pulse',
      pulse: { onTicks: 90, offTicks: 90, offsetTicks: 0 },
      nodeAt: { x: 480, y: 260 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fc',
      rect: { x: 1040, y: 190, w: 40, h: 80 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1040, y: 190 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fl',
      rect: { x: 1080, y: 190, w: 40, h: 80 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1120, y: 190 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  motes: [
    {
      id: 'mc',
      strain: 'mirror',
      mode: 'pingpong',
      speed: 60,
      offsetTicks: 135,
      path: [
        { x: 546, y: 510 },
        { x: 546, y: 420 },
      ],
    },
  ],
  lamps: [
    fixedLamp({
      id: 'lamp-1',
      x: 552,
      y: 296,
      deg: 110,
      halfAngleDeg: 20,
      lengthPx: 110,
      switchId: 'lp1',
    }),
    fixedLamp({
      id: 'lamp-b',
      x: 1100,
      y: 150,
      deg: 90,
      halfAngleDeg: 12,
      lengthPx: 140,
      switchId: 'lp2',
    }),
  ],
  lasers: [
    {
      id: 'lb',
      x1: 1484,
      y1: 110,
      x2: 1484,
      y2: 300,
      controlledBySwitchIds: ['pb'],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 2580,
    y: PERCH_Y,
    width: 68,
    height: 86,
    requiredSwitchIds: ['hp'],
    requiresKey: false,
  },
  hints: [
    'Each plate feels one strain only: cyan a Mirror echo, amber a Loop, crimson a Feral.',
    'The grey bloom is open 1.5 s of every 3. Fit a freeze inside one bloom, mid-jump.',
    'A purified echo plays on from where it froze. Record its second job in advance.',
  ],
};

/**
 * The metronome's two seconds: onto PB, stand, back into FL, stand. Back
 * in FL on the Left step's 3rd tick, its ring fills 117 ticks in (557),
 * so the loop is idle 3 · Right 10 · idle 45 · Left 10 · idle 52: zero
 * drift.
 */
const dance = (start: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: start },
  hold(1, 10),
  { kind: 'wait', ticks: 45 },
  hold(-1, 10),
  { kind: 'waitUntil', tick: start + 120 },
];

export const DAILY_035_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Stall step at W1, then Mirror onto PA',
      actions: [
        // West of the mote's bob while the bloom is shut; it opens at 180.
        { kind: 'runTo', x: 514 },
        { kind: 'waitUntil', tick: 233 },
        { kind: 'jump' },
        // Its second job, played once Λ1 wakes it and Mc mirrors it.
        hold(1, 700),
      ],
    },
    {
      roleLabel: 'Loop at PB, then Feral onto HP',
      actions: [
        { kind: 'runTo', x: 460 },
        { kind: 'waitUntil', tick: 242 },
        { kind: 'jumpTo', x: 514 },
        { kind: 'jumpTo', x: 625 },
        { kind: 'runTo', x: 1093 },
        ...dance(440),
        // Its second job, played once ΛB wakes it: into crimson FC.
        hold(-1, 10),
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 440 },
    { kind: 'waitUntil', tick: 290 },
    { kind: 'jumpTo', x: 514 },
    { kind: 'jumpTo', x: 625 },
    // LP1: Λ1 wakes echo 1 late in the 360–450 bloom.
    { kind: 'runTo', x: 660 },
    { kind: 'waitForClone', clone: 0, strain: 'none' },
    // The lock on the beat: GB with PB up, LB in the air with PB down.
    { kind: 'runTo', x: 1210 },
    { kind: 'waitUntil', tick: 640 },
    { kind: 'runTo', x: 1290 },
    { kind: 'jumpTo', x: 1520 },
    // LP2: ΛB wakes echo 2. Then through GC onto U, and wait for the feral.
    { kind: 'runTo', x: 1660 },
    { kind: 'waitForClone', clone: 1, strain: 'none' },
    { kind: 'runTo', x: 2580, maxTicks: 400 },
    { kind: 'wait', ticks: 800 },
  ],
};
