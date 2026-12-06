import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Hold a direction for exactly n ticks (a runTo that never arrives). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/** Gate G3 and beam L3 (doc 1475 / 1710; see "Changes from the doc"). */
const G3X = 1515;
const L3X = 1750;

/**
 * Daily 30 · Metronome (plans/daily/challenges/daily_030.md), Week 5 day 2.
 * The corridor lock under the balcony: each plate slams its gate and cuts
 * its beam, so a plate held forever blocks you and a plate never held fries
 * you. P2 and P3 are loop plates: only an echo under the Loop strain weighs
 * them. Two amber Loop fields on the balcony make metronomes: an echo
 * repeats the 120 ticks of input before it fractures, forever.
 *
 * - Echo A crosses the hall lasers on the master beat, climbs the stair and
 *   stands in FA (centre 1173). At 448 it dances: Right 10 (out of the
 *   static, its ring empties), idle 45, Left 10 (back in on the 4th tick),
 *   idle 55. The ring fills on the last tick (fracture 565 ≡ 85): from then
 *   on it paces P2, held 56 ticks and released 64 of every 120, with zero
 *   drift.
 * - Echo B walks past FA (10 ticks inside) to FB and does the same dance at
 *   558 (fracture 675 ≡ 75), pacing P3.
 * - You cross the hall on the beat, wait past L0b and at the stair, and walk
 *   the lock at full speed from 595, both metronomes running: G2 open (P2
 *   up), L1 dark, L2 cut (P2 and P3 both down), G3 open (P3 up), L3 cut.
 *   Exit at 835 (13.9 s).
 *
 * Changes from the doc:
 * - P2 and P3 are loop plates (`SwitchDef.loopOnly`; the doc's are plain).
 *   With plain plates nothing needed a Loop: two clean echoes timing their
 *   steps (A onto P2 once after you pass G2; B off P3 for G3 and back on for
 *   L3) cleared it in 12.5 s while you waited in the corridor's pockets.
 * - L2 is cut only while P2 and P3 are both held (doc: P2 alone). With the
 *   doc's wiring one echo cleared it (tested, 13 s): it stood on P2 while
 *   you crossed L2, then walked to P3 while you waited between G3 and L3.
 *   The double key needs both metronomes down at once.
 * - G3 and L3 sit 40 px further east (1515 / 1750; doc 1475 / 1710). B must
 *   hold P3 at L2 and release it by G3; the doc's 120 px between them left
 *   B a 19-tick window, now 29 (≈ 0.5 s, as is yours). G2 → L2 and G3 → L3
 *   are still 235 px, one second each.
 * - Echo glass across the corridor mouth (x 1000, y 300–440). Echoes that
 *   walked into L2 and L3 shattered and shorted them for 2 s each: two
 *   sacrificed echoes cleared the lock in 9.7 s with no plates.
 * - Timing: A fractures at 565 (doc 550 ≡ 70), B at 675 (doc 643 ≡ 43), and
 *   you start the lock at 595 (doc 707). The doc's runner stood 7 s at the
 *   corridor mouth; now your longest still stretch is under 2 s. Nobody
 *   passes L0a before tick 120 and the stair takes 2 s, so A is in FA at
 *   ~432.
 * - The upper stair ledge is 40 px wide (doc 80; its east half lay inside
 *   the balcony). Walls close both ends.
 * - Left out: the demonstration bed F0 / P0 and the hall lanterns it lights
 *   (its ledge is 200 px over the hall floor, out of reach), the master
 *   pulse's tick-tock, the editor's beat overlay on L1's pulse bar and the
 *   Clarity Salt reward.
 */
export const DAILY_030: LevelDef = {
  id: 'daily-030-metronome',
  dayLabel: 'Daily 20 • Static Bloom',
  title: 'Metronome',
  subtitle: 'Two seconds of rhythm, kept forever.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 18000,
  parMoves: 20,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(80, 440),
  platforms: [
    block('mt-wall-w', 0, 0, 40),
    block('mt-hall', 40, 440, 960),
    block('mt-corridor', 1000, 440, 880),
    // The balcony: the metronome stations on top, the corridor's ceiling.
    block('mt-balcony', 960, 240, 920, 60),
    block('mt-wall-e', 1880, 0, 40),
    ledge('mt-stair-1', 880, 360, 80),
    ledge('mt-stair-2', 920, 280, 40),
    // Echo glass across the corridor mouth: only the living walk the lock.
    {
      id: 'mt-mouth',
      x: 1000,
      y: 300,
      width: 12,
      height: 140,
      style: 'stone',
      solidFor: 'echoes',
    },
    {
      id: 'g2',
      x: 1120,
      y: 300,
      width: 20,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'p2',
      behavior: 'extend',
    },
    {
      id: 'g3',
      x: G3X,
      y: 300,
      width: 20,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'p3',
      behavior: 'extend',
    },
  ],
  switches: [
    {
      id: 'p2',
      x: 1200,
      y: 240,
      width: 40,
      color: 'amber',
      label: 'P2',
      loopOnly: true,
      wirePoints: [
        { x: 1220, y: 244 },
        { x: 1220, y: 296 },
        { x: 1130, y: 296 },
        { x: 1355, y: 296 },
      ],
    },
    {
      id: 'p3',
      x: 1600,
      y: 240,
      width: 40,
      color: 'amber',
      label: 'P3',
      loopOnly: true,
      wirePoints: [
        { x: 1620, y: 244 },
        { x: 1620, y: 296 },
        { x: L3X, y: 296 },
        { x: 1355, y: 296 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fa',
      rect: { x: 1160, y: 160, w: 40, h: 80 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1160, y: 160 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fb',
      rect: { x: 1560, y: 160, w: 40, h: 80 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1560, y: 160 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [
    // The hall's master beat: L0a on 60–119 of every 120, L0b on 0–59.
    {
      id: 'l0a',
      x1: 320,
      y1: 0,
      x2: 320,
      y2: 440,
      controlledBySwitchIds: [],
      pulse: { onTicks: 60, offTicks: 60, offsetTicks: 60 },
    },
    {
      id: 'l0b',
      x1: 680,
      y1: 0,
      x2: 680,
      y2: 440,
      controlledBySwitchIds: [],
      pulse: { onTicks: 60, offTicks: 60, offsetTicks: 0 },
    },
    {
      id: 'l1',
      x1: 1240,
      y1: 300,
      x2: 1240,
      y2: 440,
      controlledBySwitchIds: [],
      pulse: { onTicks: 60, offTicks: 60, offsetTicks: 0 },
    },
    {
      id: 'l2',
      x1: 1355,
      y1: 300,
      x2: 1355,
      y2: 440,
      controlledBySwitchIds: ['p2', 'p3'],
    },
    {
      id: 'l3',
      x1: L3X,
      y1: 300,
      x2: L3X,
      y2: 440,
      controlledBySwitchIds: ['p3'],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only a looping echo weighs these plates. Each slams its gate and cuts its beam; the middle beam needs both down.',
    'An echo that lingers in amber repeats its last two seconds forever. Step onto the plate and back.',
    'The beat starts on the tick it fractures. Dance later to shift it.',
  ],
};

/** Cross the hall on the master beat and climb the stair to the balcony. */
const toBalcony: WaypointAction[] = [
  { kind: 'runTo', x: 270 },
  { kind: 'waitForLaser', laserId: 'l0a', on: true },
  { kind: 'waitForLaser', laserId: 'l0a', on: false },
  { kind: 'runTo', x: 820 },
  { kind: 'jumpTo', x: 905 },
  { kind: 'jumpTo', x: 940 },
  { kind: 'jumpTo', x: 985 },
];

/** The metronome's two seconds: onto the plate, stand, back, stand. */
const dance = (start: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: start },
  hold(1, 10),
  { kind: 'wait', ticks: 45 },
  hold(-1, 10),
  // The ring fills on the program's last tick; the recording ends there.
  { kind: 'waitUntil', tick: start + 119 },
];

export const DAILY_030_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Metronome A: loops in FA, pacing P2',
      actions: [...toBalcony, { kind: 'runTo', x: 1175 }, ...dance(447)],
    },
    {
      roleLabel: 'Metronome B: loops in FB, pacing P3',
      actions: [...toBalcony, { kind: 'runTo', x: 1575 }, ...dance(557)],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 100 },
    { kind: 'runTo', x: 270 },
    { kind: 'waitUntil', tick: 240 },
    { kind: 'runTo', x: 720 },
    { kind: 'waitUntil', tick: 455 },
    { kind: 'runTo', x: 870 },
    // Walk the lock at full speed on the beat, both metronomes running.
    { kind: 'waitUntil', tick: 595 },
    { kind: 'runTo', x: 1860, maxTicks: 400 },
  ],
};
