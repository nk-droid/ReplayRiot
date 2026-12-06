import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The harbor's tide: LOW and HIGH water. */
const LOW = 460;
const HIGH = 300;
/** Tide holds and moves (ticks). */
const HOLD_LOW = 240;
const HOLD_HIGH = 360;
const MOVE = 120;

/** E, the gate holder's shelf over the trench (top; underside 20 px lower). */
const E_TOP = 220;
/** The culvert's sill (its opening runs from E's underside down to it). */
const SILL = 320;

/** The tail-race's water line, and its siphon (the low roof) x and width. */
const RACE = 340;
const SIPHON_X = 2000;
const SIPHON_W = 620;

/**
 * Daily 56 · The Drowned Engine (plans/daily/challenges/daily_056.md),
 * Week 8 day 7, the capstone. The harbor's stepped tide (LOW 460 for 4 s,
 * 2 s up, HIGH 300 for 6 s, 2 s down) reaches the engine pit only through
 * sluice S, a coupling sluice (`SluiceDef.couples`): while its ring is held
 * the pit follows the harbor at 60 px/s; let go, the pit keeps its level.
 * Water moving through S turns the flywheel (`flywheels.ts`) once its brake
 * lever is shot: forward while the pit fills, backward while it drains,
 * and for 4 s after the flow stops. Turning forward it opens exit gate EG
 * and turns the tail-race current from −220 to +220 px/s
 * (`CurrentDef.vxWhile`). The pit is electric whenever its water covers
 * arc node N at y 380 (`WaterDef.nodeLine`).
 *
 * - Echo 1, the sluice operator, hooks S's ring from the dock brace and
 *   holds it while the low tide drains the pit (open at 32, dry at 192),
 *   then lets go (212): the pit stays low through the rise. At 420, with
 *   the harbor high, it opens S again and holds it until the pit is full.
 * - Echo 2 crosses the dry pit by the s1 and s2 ledges onto shelf E,
 *   shoots the brake lever level from E's brace (417), then hooks the
 *   culvert gate's ring 45° up and holds it: G is open from 437 on.
 * - You walk the dry walkway to the trench and step onto the raft. The
 *   flood pours in from 443 and the engine turns forward (444); the raft
 *   rises (it keeps you out of the flood, live again from 523), and from
 *   100 px under the sill you jump through G onto it (8.2 s). Drop into
 *   the race, swim under the siphon on the forward current (373 px/s) and
 *   climb out through EG to the portal (688, 11.5 s). The engine turns
 *   forward until 843: the jump can wait for a higher raft.
 *
 * Changes from the doc:
 * - The low tide holds 4 s (doc 6 s). With 6 s, echo 1 held the ring
 *   straight through the rise and you still reached the raft before the
 *   flood went live (tested: escaped in 641 ticks), so "release to lock"
 *   never mattered. Now that run electrocutes you on the walkway at 320.
 * - Both sluice rings are hand-held only (`SluiceDef.heldOnly`): a tie or
 *   a bind on them doesn't hold them. "No post in reach" doesn't survive
 *   Chain III's Bind and Anchor Arrows: one echo cleared it (tested, 1212
 *   ticks), with you binding G's ring to the brake lever and riding the
 *   raft. Now G shuts the tick it's bound.
 * - E is a stone shelf over the trench (x 1600–1880, top 220, underside
 *   240) and the culvert's opening is the gap under it (240–320): you reach
 *   it only from under E, which means the raft. The doc's E covered its
 *   trench with its underside at 300 (a rising raft would have pressed you
 *   into it), and its stone steps walled the walkway off from the trench.
 *   The steps are one-way ledges over the walkway here.
 * - The sill is at 320 (doc 340), an 80 px opening. At 340 you jumped from
 *   the raft at low water straight into the culvert (tested), so the flood
 *   was only needed for the race.
 * - G's ring is 45° up from E's brace on a vertical slot (1876, 105), not
 *   level with E's hand: hooked level, the hook bit the brake lever's ball
 *   first and the reel knocked it back on (tested: braked again at 424).
 * - The tail-race has a siphon: for 620 px its roof dips to 18 px over the
 *   water, so a swimmer is always under. In the doc's open race a swimmer
 *   who kept breaching was out of the current half the time and made
 *   headway against −220 (tested: past x 2600 with the engine idle). Now
 *   the backward race sweeps you back to the siphon's mouth.
 * - The race's water is at 340, a 20 px step down from the sill; the exit
 *   landing is flush with it, as in the doc.
 * - N sits in W's east face at the live line (1093, 380), small and not
 *   hookable. The doc's (1460, 380) hung over the walkway, where a jump
 *   would touch it.
 * - Echo 2 holds G to the end. The doc lets go at 9.9 s so the flood can't
 *   spill through the culvert, and there is no spill here (below).
 * - With the Binding Clasp in the kit, letting go fires the clasp's second
 *   hook; it finds nothing and the chain comes home, so S shuts 18 ticks
 *   after the tap.
 * - Left out: the live flood spilling through an open culvert into the
 *   race (Failure 5: volumes don't spill into each other), the schematic
 *   plaque, two-colour current arrows (they only flip direction), and the
 *   Frost Arrow ×2 reward (no engine field).
 */
export const DAILY_056: LevelDef = {
  id: 'daily-056-drowned-engine',
  dayLabel: 'Daily 73 • Deep Water',
  title: 'The Drowned Engine',
  subtitle: 'Four waters, one machine.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 13000,
  parMoves: 20,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, bind: true, quickRelease: true, showArc: true },
  spawn: spawnOn(900, 280),
  platforms: [
    block('de-wall-w', 0, 0, 25),
    // Screen 1: the harbor bed, the dock (a jetty over the water) and W.
    block('de-bed', 25, 500, 915),
    block('de-dock', 620, 280, 320, 40),
    block('de-w', 940, 280, 160),
    // Screen 2: the engine pit.
    block('de-walk', 1100, LOW, 660),
    block('de-trench', 1760, 500, 120),
    ledge('de-s1', 1440, 380, 80),
    ledge('de-s2', 1520, 300, 80),
    block('de-e', 1600, E_TOP, 280, 20),
    // The culvert frame: rock over the opening, the sill under it.
    block('de-frame', 1880, 0, 40, E_TOP + 20),
    block('de-sill', 1880, SILL, 40),
    {
      id: 'de-gate-g',
      x: 1880,
      y: E_TOP + 20,
      width: 40,
      height: SILL - E_TOP - 20,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'de-g',
      skin: 'portcullis',
    },
    // Screen 3: the tail-race, a tunnel in the rock. Between its two pools
    // the roof dips 18 px over the water: in there you're always under.
    block('de-race-roof', 1920, 0, 780, 240),
    block('de-siphon', SIPHON_X, 240, SIPHON_W, RACE - 18 - 240),
    block('de-race-floor', 1920, 460, 780),
    {
      id: 'de-gate-eg',
      x: 2700,
      y: 240,
      width: 20,
      height: RACE - 240,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'de-wheel',
      skin: 'portcullis',
    },
    block('de-land-roof', 2700, 0, 155, 240),
    block('de-land', 2700, RACE, 155),
    block('de-wall-e', 2855, 0, 25),
  ],
  water: [
    {
      id: 'de-harbor',
      x: 25,
      y: HIGH,
      width: 915,
      height: 500 - HIGH,
      tide: {
        lowY: LOW,
        highY: HIGH,
        periodTicks: HOLD_LOW + HOLD_HIGH + 2 * MOVE,
        steps: {
          stops: [
            { y: LOW, holdTicks: HOLD_LOW },
            { y: HIGH, holdTicks: HOLD_HIGH },
          ],
          moveTicks: MOVE,
        },
      },
    },
    {
      id: 'de-pit',
      x: 1100,
      y: HIGH,
      width: 780,
      height: 500 - HIGH,
      startY: HIGH,
      lethal: 'electric',
      chargedBy: 'de-node',
      nodeLine: true,
    },
    { id: 'de-race', x: 1920, y: RACE, width: 780, height: 460 - RACE },
  ],
  currents: [
    {
      id: 'de-race-current',
      x: 1920,
      y: RACE,
      width: 780,
      height: 460 - RACE,
      vx: -220,
      vxWhile: { switchId: 'de-wheel', vx: 220 },
    },
  ],
  sluices: [
    {
      id: 'de-s',
      waterId: 'de-pit',
      couples: 'de-harbor',
      levels: [HIGH, LOW],
      ratePxPerSec: 60,
      handle: { x: 780, y: 260 },
      slotDir: 1,
      heldOnly: true,
    },
    // The culvert gate is the race's sluice: both levels are the race's
    // own, so its ring only opens G (45° up from E's brace).
    {
      id: 'de-g',
      waterId: 'de-race',
      levels: [RACE, RACE],
      handle: { x: 1876, y: 105 },
      slotAxis: 'y',
      slotDir: 1,
      heldOnly: true,
    },
  ],
  flywheels: [
    {
      id: 'de-wheel',
      sluiceId: 'de-s',
      x: 1320,
      y: 190,
      radius: 70,
      brakeId: 'de-brake',
      spinDownTicks: 240,
    },
  ],
  arcNodes: [{ id: 'de-node', x: 1093, y: 380, r: 4, lug: null }],
  levers: [
    {
      id: 'de-brake',
      x: 1856,
      y: E_TOP,
      state: 'right',
      targets: ['de-wheel'],
    },
  ],
  braces: [
    { id: 'de-brace-s', x: 860, y: 280, width: 40 },
    { id: 'de-brace-g', x: 1760, y: E_TOP, width: 40 },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'de-raft', x: 1800, y: 280, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 2790,
    y: RACE,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Hold the sluice ring at low tide to drain the pit; let go and it stays low.',
    'Shoot the brake lever, then let the high tide pour in: the engine turns the race toward the exit.',
    'Ride the raft up to the culvert while someone holds its gate.',
  ],
};

/** Echo 1 opens the sluice again at high tide, once you're on the raft. */
const T_FILL = 420;

/** Echo 1: drain at low tide and let go; open again at high tide. */
const SLUICE: WaypointAction[] = [
  { kind: 'runTo', x: 880 },
  { kind: 'face', dir: -1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 12 },
  { kind: 'waitForWater', id: 'de-pit', below: 460 },
  { kind: 'chain', action: 'release' },
  { kind: 'waitUntil', tick: T_FILL },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 12 },
  { kind: 'waitForWater', id: 'de-pit', above: 300 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 300 },
];
/** Echo 2: across the dry pit onto E, the brake shot, then the gate. */
const GATE: WaypointAction[] = [
  { kind: 'runTo', x: 1080 },
  { kind: 'waitForWater', id: 'de-pit', below: 440 },
  { kind: 'runTo', x: 1420 },
  { kind: 'jumpTo', x: 1480 },
  { kind: 'jumpTo', x: 1560 },
  { kind: 'jumpTo', x: 1640 },
  { kind: 'runTo', x: 1780 },
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 12 },
  { kind: 'wait', ticks: 400 },
];
/** You: onto the raft, up with the flood, into the culvert, down the race. */
const RUNNER: WaypointAction[] = [
  { kind: 'runTo', x: 1080 },
  { kind: 'waitForWater', id: 'de-pit', below: 460 },
  { kind: 'runTo', x: 1740 },
  { kind: 'jumpTo', x: 1820 },
  { kind: 'waitForWater', id: 'de-pit', above: 440 },
  { kind: 'jumpTo', x: 1900 },
  { kind: 'swimTo', x: 2660, feetY: 600, maxTicks: 400 },
  { kind: 'swimTo', x: 2760, maxTicks: 200 },
  { kind: 'runTo', x: 2790, maxTicks: 120 },
];

export const DAILY_056_SOLUTION: LevelSolutionScript = {
  clones: [
    { roleLabel: 'Sluice: drain at low tide, fill at high', actions: SLUICE },
    { roleLabel: 'Brake shot, then the culvert gate', actions: GATE },
  ],
  finalPlayer: RUNNER,
};
