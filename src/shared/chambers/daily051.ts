import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 51 · Flood Control (plans/daily/challenges/daily_051.md), Week 8
 * day 2. Four rooms of a pump house, and both doors between them are
 * pressure locks (`LevelDef.pressureLocks`, `water.ts`): D1 (SW/SE) and D2
 * (NW/NE) open only while the water on both sides is within 4 px. SE starts
 * full and drains only while someone holds its sluice ring taut from the
 * brace on SW's ledge; SW floods (up shaft A) once lever L-SW in SE is
 * knocked over; NE fills only while someone stands on the inflow plate in
 * SE. So D1 opens for one dry spell, and in it a body must cross, an arrow
 * must cross, and the ring must still be held.
 *
 * - Echo 1 climbs onto the brace, hooks the ring (148) and keeps reeling
 *   against it: SE drains and D1 opens at 285.
 * - Echo 2 waits on SW's floor, hops the sill as D1 opens and walks onto
 *   P-NE (416); NE is full and D2 open at 569.
 * - You wait on SW's floor and, once echo 2 is through, shoot through D1's
 *   sill slit (333): L-SW goes over (345), SW floods and D1 slams (348).
 *   Ride the flood up shaft A, cross NW's floor through D2, swim up beside
 *   the exit ledge and climb out (854, 14.2 s).
 *
 * The order is forced: an echo is held to its own recording (paradox snag),
 * so the passer must be recorded after the holder or D1 never opens for it.
 * The doc's swap (you hold, echo 1 shoots, echo 2 passes) snags echo 2 into
 * Stall at x 1184, short of the plate (tested).
 *
 * Changes from the doc:
 * - Locks open within 4 px, not 20. With 20 px, SE refilling past SW's
 *   rising flood held D1 open for 30 ticks (333–363): echo 2 shot the
 *   lever itself, waited at the door and swam through to P-NE while you
 *   only swam (escaped 871). Crossings now last at most 6 ticks.
 * - SE fills only to its ceiling (580), SW to the top of shaft A (480):
 *   with the doc's matching HIGH levels D1 reopened once both rooms were
 *   full (557) and the same echo-2 trick escaped (1103).
 * - SE's sluice runs at 220 px/s (2 s), SW and NE at 140: at equal rates a
 *   holder letting go as the lever fell raised both rooms in lockstep, D1
 *   stayed open 366–558 and echo 2 swam through (escaped 926).
 * - D1 stands on a 50 px sill with an arrow slit at floor height (hooks
 *   clank on it), and L-SW stands just behind it (x 1000, doc 1100) in a
 *   hooded pocket no body or hook can reach. On the doc's open floor echo 2
 *   crosses the lever on its way to the plate, and a body walking through
 *   a lever knocks it over; at the doc's x 1100 echo 2 could shoot from
 *   the sill's foot and still hop through before D1 slammed (escaped 815,
 *   you never shot); with the hood 10 px lower a hook thrown from SE's
 *   floor caught the lever's ball and reeled it over.
 * - Echo 1 reels on to the end of its recording, so the brace matters: off
 *   it (x 570) the reel hauls it off the ledge and SE shuts again (187).
 * - Timing: D1 opens at 4.75 s (doc 6.1), the shot at 5.55 s (doc 7.4,
 *   anything from 4.85 s on works); you leave at 14.2 s (doc 15).
 * - NW and NE meet inside D2's doorway, so you swim through it; the exit
 *   ledge is 20 px thick, its underside on NE's full line.
 * - Left out: shaft B (unused; SE fills only to its ceiling, so it would
 *   lead nowhere), the hiss and spark feedback, the rift kit wrapper and
 *   the Hourglass Grain reward (no engine field).
 */
export const DAILY_051: LevelDef = {
  id: 'daily-051-flood-control',
  dayLabel: 'Daily 32 • Deep Water',
  title: 'Flood Control',
  subtitle: 'Every door opens only while the water on both sides matches.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 16000,
  parMoves: 22,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(80, 1020),
  platforms: [
    block('fc-wall-w', 0, 0, 25, 1080),
    block('fc-wall-e', 1895, 0, 25, 1080),
    block('fc-sw', 25, 1020, 915, 60),
    block('fc-se', 940, 1020, 955, 60),
    // The slab between the floors, pierced by shaft A (x 800–880).
    block('fc-slab-w', 25, 480, 775, 100),
    block('fc-slab-e', 880, 480, 1015, 100),
    // The middle wall: D2 at y 400–480, D1 at y 900–970 over its sill.
    block('fc-mid-top', 940, 0, 40, 400),
    block('fc-mid', 940, 580, 40, 320),
    // D1's sill has an arrow slit at floor height (no body fits, hooks
    // clank). Behind it L-SW stands in a pocket under a hood: walled in,
    // its ball 20 px under the hood's top, out of every hook's reach.
    {
      ...block('fc-sill', 940, 970, 40, 50),
      slit: { y: 990, h: 22, arrowsOnly: true },
    },
    block('fc-hood', 980, 970, 60, 20),
    block('fc-case', 1012, 990, 28, 30),
    // The holder's steps and ledge.
    block('fc-step', 360, 940, 80, 80),
    block('fc-ledge', 440, 860, 160, 160),
    // The exit ledge, 20 px over NE's full line.
    block('fc-exit', 1000, 100, 160, 20),
    {
      id: 'fc-d1',
      x: 940,
      y: 900,
      width: 40,
      height: 120,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'D1',
      skin: 'portcullis',
    },
    {
      id: 'fc-d2',
      x: 940,
      y: 400,
      width: 40,
      height: 80,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'D2',
      skin: 'portcullis',
    },
  ],
  water: [
    { id: 'w-sw', x: 25, y: 480, width: 915, height: 540, startY: 1020 },
    { id: 'w-se', x: 980, y: 580, width: 915, height: 440, startY: 580 },
    { id: 'w-nw', x: 25, y: 120, width: 935, height: 360 },
    { id: 'w-ne', x: 960, y: 120, width: 935, height: 360, startY: 480 },
  ],
  sluices: [
    {
      id: 's-se',
      waterId: 'w-se',
      levels: [580, 1020],
      handle: { x: 680, y: 856 },
      slotDir: -1,
      slotPx: 40,
      ratePxPerSec: 220,
    },
    {
      id: 's-sw',
      waterId: 'w-sw',
      levels: [480, 1020],
      leverId: 'L-SW',
      ratePxPerSec: 140,
    },
    {
      id: 's-ne',
      waterId: 'w-ne',
      levels: [480, 120],
      switchId: 'P-NE',
      ratePxPerSec: 140,
    },
  ],
  pressureLocks: [
    { id: 'D1', waters: ['w-sw', 'w-se'] },
    { id: 'D2', waters: ['w-nw', 'w-ne'] },
  ],
  levers: [{ id: 'L-SW', x: 1000, y: 1020, state: 'right', targets: ['s-sw'] }],
  braces: [{ id: 'brace-g', x: 480, y: 860, width: 40 }],
  switches: [
    {
      id: 'P-NE',
      x: 1400,
      y: 1020,
      width: 80,
      color: 'cyan',
      label: 'Inflow',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1080,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A pressure door opens only while the water on both sides matches.',
    'Hold the drain ring from the brace: the door opens while you hold it.',
    'Someone has to be in the pump room before the flood, and someone has to shoot from the floor.',
  ],
};

/** You loose the arrow once echo 2 is through D1 (it's open from 285). */
const T_SHOT = 330;

/** Over the step and the ledge, down onto SW's floor. */
const OVER: WaypointAction[] = [
  { kind: 'runTo', x: 330 },
  { kind: 'jumpTo', x: 400 },
  { kind: 'jumpTo', x: 480 },
];

/** Echo 1: onto the brace, hook the ring and keep reeling against it. */
const HOLDER: WaypointAction[] = [
  { kind: 'runTo', x: 330 },
  { kind: 'jumpTo', x: 400 },
  { kind: 'jumpTo', x: 500 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 700 },
];

/** Echo 2: through D1 while it's open, onto the inflow plate. */
const PASSER: WaypointAction[] = [
  ...OVER,
  { kind: 'runTo', x: 880 },
  { kind: 'waitForSwitch', switchId: 'D1', maxTicks: 600 },
  { kind: 'jumpTo', x: 1010 },
  { kind: 'runTo', x: 1440 },
  { kind: 'wait', ticks: 600 },
];

/** You: the shot from SW's floor, then up the flood and out through D2. */
const RUNNER: WaypointAction[] = [
  ...OVER,
  { kind: 'runTo', x: 860 },
  { kind: 'waitUntil', tick: T_SHOT },
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  // Ride the flood up shaft A to NW's floor line.
  { kind: 'waitForWater', id: 'w-sw', above: 990 },
  { kind: 'swimTo', x: 840, feetY: 440, maxTicks: 240 },
  // Along NW's floor and through D2, then up beside the exit ledge.
  { kind: 'swimTo', x: 910, feetY: 2000, maxTicks: 200 },
  { kind: 'waitForSwitch', switchId: 'D2', maxTicks: 600 },
  { kind: 'swimTo', x: 1000, feetY: 470, until: 'there', maxTicks: 200 },
  { kind: 'swimTo', x: 1190, maxTicks: 150 },
  { kind: 'swimTo', x: 1080, maxTicks: 300 },
];

export const DAILY_051_SOLUTION: LevelSolutionScript = {
  clones: [
    { roleLabel: 'Holder: keeps SE draining from the brace', actions: HOLDER },
    { roleLabel: 'Passer: through D1 onto the inflow plate', actions: PASSER },
  ],
  finalPlayer: RUNNER,
};
