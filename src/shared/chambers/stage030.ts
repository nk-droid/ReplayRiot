import { REWIND_WRAITH } from '../bosses';
import type { LevelDef, QuiverDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Every roof's top. */
const ROOF = 420;
/**
 * The gantry's top in phase 1: 240 px over the roof (doc: y 240, 180 px
 * up). At 180 px one arrow step at y 330 bridged both 90 px climbs (a jump
 * is ~102 px), so you alone built a one-step ladder and kept two arrows
 * for both staggers. At 240 px the climb takes two steps (80 px each), so
 * the ladder and both staggers are four arrows: more than one quiver.
 */
const GANTRY = 180;
/** One arrow each in phases 2 and 3: every shot there is a body's job. */
const ONE_ARROW: QuiverDef = { stun: 1, resonance: 0, recover: false };

/**
 * Stage 30 · The Rewind Wraith (plans/campaign/stages/stage_030.md), the
 * Moonlit Rooftops' finale. Two screens of roof split by a skylight well
 * (x 480–660) and ending in an alley drop. Every 6 s (from 5 s) the Wraith
 * pulls the world back 3 s: steps, ropes, crates, bullseyes, arrows and
 * spears in flight. You, your echoes and your quivers stay. For 1 s after
 * each rewind its chest clasp is open; a Stun Arrow in the hourglass
 * staggers it (2 s), then a white rim (4 s) snaps arrows off. At 2 s and
 * every 6 s after, it throws its Hand-Spear at whoever is nearest. Rules:
 * `wraith.ts`.
 * - P1 Backward Ladder: echo 1 shoots its two panel steps right after the
 *   300 rewind (so the 660 rewind renews them), climbs to the gantry,
 *   staggers it at 660; you climb its ladder and stagger it at 1020.
 * - P2 Weight of Time: it drifts and passes under the hanging weight at
 *   every rewind. Echo 1 staggers it with lead right after the rewind (it
 *   sinks onto the roof); you cut the rope so the weight lands on it.
 * - P3 Undo: echo 1 latches the shutter bullseye in the 3 s after a rewind
 *   (so the next rewind keeps it latched); echo 2 and you climb the stair
 *   and hit the hourglass within 0.5 s of each other: a coordinated strike.
 *
 * Changes to the doc: the gantry is 60 px higher (see GANTRY; the hourglass
 * and panel rise with it); phases 2 and 3 give one arrow per body (with 3,
 * one body staggered and cut the rope in P2, and echo 1 latched and struck
 * in P3); the stair is solid stone, so the exit portal stands on its top
 * step (x 1360, y 240). No quiver racks: a refill let echo 1 latch and
 * strike too. The hanging weight is a wooden crate on a rope.
 * Not built: the firing-mark decals and the supplementary art (the spear,
 * the open clasp and the iris shutter are drawn).
 */
export const STAGE_030: LevelDef = {
  id: 'rewind-wraith',
  dayLabel: 'Lv 30 • Rooftops',
  title: 'The Rewind Wraith',
  subtitle: 'The world forgets three seconds. You don’t.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 45000,
  parMoves: 40,
  echoVault: false,
  teaches: [],
  quiver: { stun: 3, resonance: 0, recover: false },
  // Its 512 px cells hold a ~430 px figure: 200 world px keeps it ≤ 0.5×.
  boss: {
    boss: REWIND_WRAITH,
    x: 1720,
    y: GANTRY - 19 + 120,
    height: 200,
    faceLeft: true,
  },
  spawn: spawnOn(40, ROOF),
  segments: [
    {
      id: 'backward-ladder',
      title: 'Backward Ladder',
      spawn: spawnOn(40, ROOF),
      maxClones: 2,
    },
    {
      id: 'weight-of-time',
      title: 'Weight of Time',
      spawn: spawnOn(40, ROOF),
      maxClones: 2,
    },
    { id: 'undo', title: 'Undo', spawn: spawnOn(40, ROOF), maxClones: 2 },
  ],
  wraith: [
    {
      rule: 'Every 6 s it pulls the world back 3 s; you and your echoes stay. Arrow steps shot just after a rewind survive the next one, renewed. Its clasp opens for 1 s after each rewind: stagger it twice from the gantry.',
      seals: 2,
      phaseBreak: 'arrow',
      // Level with an archer standing on the gantry.
      hourglass: { x: 1720, y: GANTRY - 19 },
      layer: ['rw-roof-b', 'rw-gantry', 'ch-panel'],
    },
    {
      rule: 'It drifts and passes under the weight at every rewind. Stagger it with lead right after a rewind (it sinks onto the roof), then cut the rope so the weight lands on it. One arrow each.',
      seals: 3,
      phaseBreak: 'takedown',
      hourglass: { x: 1400, y: 220 },
      drift: { minX: 1100, maxX: 1700, periodTicks: 720, dirAtRewind: -1 },
      sinkTo: ROOF,
      takedownCrateId: 'hw-1',
      layer: ['rw-roof-b2', 'hw-1'],
      quiver: ONE_ARROW,
    },
    {
      rule: 'An iris shutter covers its hourglass while the bullseye is dark. Latch it in the 3 s after a rewind so the next rewind keeps it, then hit the hourglass twice within 0.5 s. One arrow each.',
      seals: 2,
      phaseBreak: 'coordinated',
      hourglass: { x: 1600, y: 220 },
      shutterTargetId: 'be-shutter',
      layer: [
        'rw-roof-b',
        'rw-stair-1',
        'rw-stair-2',
        'rw-stair-3',
        'be-shutter',
      ],
      quiver: ONE_ARROW,
    },
  ],
  platforms: [
    // The west roof up to the skylight well (every phase).
    block('rw-roof-a', 25, ROOF, 455),
    // P1 and P3: the east roof ends at the alley (x 1400).
    block('rw-roof-b', 660, ROOF, 740),
    // P2: the roof runs on under the Wraith's lane to x 1700.
    block('rw-roof-b2', 660, ROOF, 1040),
    // P1: the stone gantry over the alley, its west end on the chimney.
    {
      id: 'rw-gantry',
      x: 1084,
      y: GANTRY,
      width: 416,
      height: 20,
      style: 'stone',
    },
    // P3: the stone stair to the firing step (60 px rises).
    block('rw-stair-1', 1000, 360, 80),
    block('rw-stair-2', 1080, 300, 80),
    block('rw-stair-3', 1160, 240, 290),
  ],
  // P1: the wooden chimney panel under the gantry's west end.
  panels: [
    {
      id: 'ch-panel',
      x: 1060,
      y: GANTRY,
      width: 24,
      height: ROOF - GANTRY,
      stuckTicks: 300,
    },
  ],
  // P2: the hanging weight over the middle of the Wraith's lane.
  crates: [
    { id: 'hw-1', x: 1380, y: 100, size: 40, hangFrom: { x: 1400, y: 40 } },
  ],
  // P3: the shutter's bullseye on the west parapet.
  targets: [{ id: 'be-shutter', x: 35, y: 400, ticks: 0, latch: true }],
  switches: [],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  // The exit portal opens on the stair's top step once it is defeated.
  exit: {
    x: 1360,
    y: 240,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An arrow fired in the 3 s before a rewind is unmade. Fire right after one: the next rewind even renews your steps.',
    'Its clasp opens for 1 s after each rewind. After a stagger the white rim lasts 4 s: wait for the next opening.',
    'Phase 2: lead the drifting Wraith from under the weight, then cut the rope while it lies stunned.',
    'Phase 3: latch the bullseye early, then two arrows in the hourglass within half a second.',
  ],
};

/**
 * P1: echo 1 shoots its steps at 300 and 337 (y 339 and 268) and waits on
 *     the top one through the 456 lock (the gantry shields it), climbs on,
 *     lets the spear snap, fires from the east end at 661 (stagger 680);
 *     you climb its steps (renewed at 660), wait behind it (the 840 spear
 *     takes it) and fire at 1021 as the white rim fades (1043).
 * P2: echo 1 fires 45° from x ≈ 1166 the tick the 300 rewind lands (it
 *     staggers at 322 under the weight); you cut the rope from x ≈ 1053 at
 *     306: the weight lands on it at 379. (Lead marks: x 1160–1200.)
 * P3: echo 1 latches the bullseye at 357 from x ≈ 434 (shielded by the
 *     stair from the 120 spear); echo 2 and you wait out the 480 spear's
 *     lock behind the stair, climb, and fire at 662 and 666 (both hit 678).
 */
export const STAGE_030_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Builds the ladder after the rewind, staggers it at 660',
          actions: [
            { kind: 'runTo', x: 462 },
            { kind: 'jumpTo', x: 1006, holdJumpTicks: 26, maxTicks: 300 },
            { kind: 'waitUntil', tick: 284 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 922 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 1040 },
            { kind: 'jump', holdJumpTicks: 26 },
            { kind: 'jump', holdJumpTicks: 26 },
            { kind: 'waitUntil', tick: 470 },
            { kind: 'jumpTo', x: 1110, holdJumpTicks: 26 },
            { kind: 'waitUntil', tick: 536 },
            { kind: 'runTo', x: 1486, maxTicks: 200 },
            { kind: 'waitUntil', tick: 660 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 462 },
        { kind: 'jumpTo', x: 960, holdJumpTicks: 26, maxTicks: 300 },
        { kind: 'waitUntil', tick: 540 },
        { kind: 'runTo', x: 1040 },
        { kind: 'jump', holdJumpTicks: 26 },
        { kind: 'jump', holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 1110, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1454, maxTicks: 200 },
        { kind: 'waitUntil', tick: 1020 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Staggers it with lead under the weight',
          actions: [
            { kind: 'runTo', x: 462 },
            { kind: 'jumpTo', x: 1176, holdJumpTicks: 26, maxTicks: 300 },
            { kind: 'waitUntil', tick: 284 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 40 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 462 },
        { kind: 'jumpTo', x: 1062, holdJumpTicks: 26, maxTicks: 300 },
        { kind: 'waitUntil', tick: 290 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 120 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Latches the shutter bullseye after the rewind',
          actions: [
            { kind: 'runTo', x: 440 },
            { kind: 'waitUntil', tick: 318 },
            { kind: 'face', dir: -1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 40 },
          ],
        },
        {
          roleLabel: 'Half of the coordinated strike',
          actions: [
            { kind: 'runTo', x: 462 },
            { kind: 'jumpTo', x: 940, holdJumpTicks: 26, maxTicks: 300 },
            { kind: 'waitUntil', tick: 457 },
            { kind: 'jumpTo', x: 1040, holdJumpTicks: 26 },
            { kind: 'jumpTo', x: 1120, holdJumpTicks: 26 },
            { kind: 'jumpTo', x: 1200, holdJumpTicks: 26 },
            { kind: 'runTo', x: 1394, maxTicks: 200 },
            { kind: 'waitUntil', tick: 661 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 40 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 462 },
        { kind: 'jumpTo', x: 900, holdJumpTicks: 26, maxTicks: 300 },
        { kind: 'waitUntil', tick: 466 },
        { kind: 'jumpTo', x: 1040, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 1120, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 1200, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1434, maxTicks: 200 },
        { kind: 'waitUntil', tick: 665 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
        { kind: 'runTo', x: 1360, maxTicks: 120 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
};
