import { ORRERY_ARCHER } from '../bosses';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { spawnOn } from './build';

/** Every floor's top (the arena is 1440 × 810). */
const FLOOR = 730;
/** Floors are 30 px deep; the gear pit and the dark below fill the rest. */
const DEPTH = 30;

const slab = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/**
 * Stage 23 · The Orrery Archer (plans/campaign/stages/stage_023.md), the
 * Starlight Observatory's finale. The great orrery fills the dome; its arm
 * carries the Archer's perch deck round a 260 px circle about the hub at
 * (720, 380), over a gear pit with an iron catwalk. Stone shelters (the
 * alcove and two niches) hide you from it. Rules: `orrery.ts`.
 * - P1 Draw Fire: the arm is locked at 12 o'clock. An echo standing on a
 *   star plate behind an oak ring post draws its shot: the arrow cuts a
 *   planet's rope on the way and sticks in the oak, and the echo lives. When
 *   the first planet falls the arm lurches a notch, onto the other star.
 *   You cross the dome to the clutch in the east niche and throw it once
 *   both planets are down, while both stars are held.
 * - P2 The Ladder: the arm turns. An echo behind the west ring post makes
 *   every arrow a step in the oak; you climb while the arm comes round
 *   (moving, so it holds its shot), a second echo brakes the orrery as the
 *   perch reaches the brass pointer at 9 o'clock, and you pull the gimbal
 *   pin.
 * - P3 Counterweight: faster, fans of three, on the east ring; kick the
 *   counterweight latch at 3 o'clock, get off, and take the Meridian Bow
 *   from the empty deck at 6 o'clock.
 */
export const STAGE_023: LevelDef = {
  id: 'orrery-archer',
  dayLabel: 'Lv 23 • Observatory',
  title: 'The Orrery Archer',
  subtitle: 'It shoots the nearest thing it can see. Let it.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 1440,
  height: 810,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 50000,
  parMoves: 40,
  rewardUpgradeId: 'meridian-bow',
  echoVault: false,
  teaches: [],
  // Feet on the perch deck at 12 o'clock; OrreryStage carries it round.
  boss: { boss: ORRERY_ARCHER, x: 720, y: 120, height: 120 },
  spawn: spawnOn(40, FLOOR),
  segments: [
    {
      id: 'draw-fire',
      title: 'Draw Fire',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
    {
      id: 'the-ladder',
      title: 'The Ladder',
      spawn: spawnOn(420, FLOOR),
      maxClones: 2,
    },
    {
      id: 'counterweight',
      title: 'Counterweight',
      spawn: spawnOn(992, FLOOR),
      maxClones: 2,
    },
  ],
  orrery: [
    {
      name: 'Draw Fire',
      rule: 'It shoots the nearest thing it sees standing still, cutting every rope on the way; wood catches the arrow. Hold both stars behind the oak with echoes, then throw the clutch in the east niche.',
      layer: ['planet-w', 'planet-e', 'star-w', 'star-e'],
      armFixedDeg: 0,
      fireFirst: 105,
      fireEvery: 120,
      planets: ['planet-w', 'planet-e'],
      // The gears bite the west planet and the arm lurches a notch east: now
      // the east star is the nearest thing it sees.
      joltDeg: 10,
      clutch: { x: 958, y: FLOOR, plates: ['star-w', 'star-e'] },
      seals: 2,
    },
    {
      name: 'The Ladder',
      rule: 'Arrows stick in the oak ring as steps. Keep an echo behind it and climb while the arm comes round; brake it at the pointer and pull the pin.',
      layer: ['brake-w'],
      // Anticlockwise from about 2 o'clock: its first two shots at the
      // decoy (from 8° and 323°) build the ladder's middle and top before
      // the perch first reaches the pointer at 9 o'clock.
      startDeg: 60.5,
      degPerTick: -0.5,
      fireFirst: 105,
      fireEvery: 90,
      brakeSwitch: 'brake-w',
      takedown: { kind: 'pin', fromDeg: 248, toDeg: 280 },
      decoyStar: { x: 214, y: FLOOR },
      seals: 2,
    },
    {
      name: 'Counterweight',
      rule: 'Faster, and fans of three. Build the east ladder, brake at 3 o’clock, kick the counterweight latch and get off the deck.',
      layer: ['brake-e'],
      // From 9 o'clock: two fans (from 330° and 60°) build the east ladder
      // before the perch first reaches the pointer at 3 o'clock.
      startDeg: 270,
      degPerTick: 0.75,
      fireFirst: 80,
      fireEvery: 120,
      fan: 3,
      fanDeg: 8,
      brakeSwitch: 'brake-e',
      takedown: { kind: 'latch', fromDeg: 80, toDeg: 112 },
      decoyStar: { x: 1226, y: FLOOR },
      seals: 2,
    },
  ],
  platforms: [
    slab('oa-floor-w', 25, FLOOR, 535, DEPTH),
    // The catwalk over the gear pit; the 80 px gaps either side are the
    // planets' drop holes.
    slab('oa-catwalk', 640, FLOOR, 160, 20),
    slab('oa-floor-e', 880, FLOOR, 535, DEPTH),
    // Stone shelters: the alcove (P1 spawn) and the two niches.
    slab('oa-alcove', 25, 640, 115, 20),
    slab('oa-niche-w', 424, 640, 116, 20),
    slab('oa-niche-w-wall', 540, 640, 20, 90),
    slab('oa-niche-e', 900, 640, 116, 20),
    slab('oa-niche-e-wall', 880, 640, 20, 90),
  ],
  switches: [
    // Phase 1: the star plates behind the oak ring posts.
    {
      id: 'star-w',
      x: 194,
      y: FLOOR,
      width: 40,
      color: 'amber',
      label: 'Star',
      wirePoints: [],
    },
    {
      id: 'star-e',
      x: 1206,
      y: FLOOR,
      width: 40,
      color: 'amber',
      label: 'Star',
      wirePoints: [],
    },
    {
      id: 'brake-w',
      x: 460,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Brake',
      wirePoints: [],
    },
    {
      id: 'brake-e',
      x: 920,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Brake',
      wirePoints: [],
    },
  ],
  // The oak ring posts: arrows stick out of the face they hit.
  panels: [
    { id: 'ring-w', x: 360, y: 400, width: 24, height: 330, stuckTicks: 900 },
    { id: 'ring-e', x: 1056, y: 360, width: 24, height: 370, stuckTicks: 900 },
  ],
  lasers: [],
  spikes: [],
  // Phase 1: iron planets hanging over the drop holes.
  crates: [
    {
      id: 'planet-w',
      x: 570,
      y: 400,
      size: 60,
      hangFrom: { x: 600, y: 200 },
      material: 'iron',
    },
    {
      id: 'planet-e',
      x: 810,
      y: 400,
      size: 60,
      hangFrom: { x: 840, y: 200 },
      material: 'iron',
    },
  ],
  sentinels: [],
  key: null,
  // Opens once you hold the Meridian Bow (`orrery.ts`).
  exit: {
    x: 1300,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'It only looses at someone standing still, and never at you through wood. Moving, or under stone, you are safe.',
    'Its arrow cuts every rope it crosses, then sticks in the oak in front of an echo: the echo lives.',
    'Wood catches its arrows as steps. An echo behind the oak ring builds you a ladder.',
    'Brake the orrery when the perch reaches the pointer, then climb to the pin.',
  ],
};

/**
 * P1: echo 1 stands on the west pedestal and is shot at 105 (the arrow cuts
 *     the west rope); echo 2 waits out that lock in the alcove, then crosses
 *     east over the niche roof and catwalk (never still in the open) to the
 *     east pedestal and is shot there; you stay in the alcove.
 * P2: the arm turns anticlockwise from 2 o'clock. Echo 1 stands behind the
 *     west ring post (its shots from 8° and 323° are the ladder); you leave
 *     the niche once the second is locked, climb the niche roof and both
 *     steps (moving through the next release), echo 2 brakes as the perch
 *     first reaches 9 o'clock, and you walk onto the deck and pull the pin.
 * P3: from 9 o'clock, clockwise; two fans at the east decoy are the
 *     ladder, echo 2 brakes as the perch first reaches 3 o'clock, you climb
 *     and kick the latch, drop off, take the bow from the deck at 6 o'clock
 *     and leave.
 */
export const STAGE_023_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Holds the west star: draws its fire into the oak',
          actions: [
            { kind: 'runTo', x: 214 },
            { kind: 'wait', ticks: 30 },
          ],
        },
        {
          roleLabel: 'Crosses to the east star and holds it',
          actions: [
            { kind: 'waitUntil', tick: 84 },
            { kind: 'runTo', x: 350 },
            { kind: 'jumpTo', x: 452, holdJumpTicks: 26 },
            { kind: 'runTo', x: 528 },
            { kind: 'jumpTo', x: 690, holdJumpTicks: 26 },
            { kind: 'runTo', x: 786 },
            { kind: 'jumpTo', x: 940, holdJumpTicks: 26 },
            { kind: 'runTo', x: 1226, maxTicks: 400 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        // Out once its first shot is in the oak; across the dome on the
        // move, into the east niche, and onto the clutch.
        { kind: 'waitUntil', tick: 110 },
        { kind: 'runTo', x: 350 },
        { kind: 'jumpTo', x: 452, holdJumpTicks: 26 },
        { kind: 'runTo', x: 528 },
        { kind: 'jumpTo', x: 690, holdJumpTicks: 26 },
        { kind: 'runTo', x: 786 },
        { kind: 'jumpTo', x: 940, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1030 },
        { kind: 'runTo', x: 958, maxTicks: 400 },
        { kind: 'wait', ticks: 200 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Decoy behind the ring: builds the ladder',
          actions: [
            { kind: 'runTo', x: 214 },
            { kind: 'wait', ticks: 30 },
          ],
        },
        {
          roleLabel: 'Brakes at 9 o’clock',
          actions: [
            { kind: 'waitUntil', tick: 331 },
            { kind: 'runTo', x: 470 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        // Out of the niche once its second shot is locked on the decoy;
        // up the niche roof and the two arrows while the arm comes round.
        { kind: 'waitUntil', tick: 172 },
        { kind: 'runTo', x: 350 },
        { kind: 'jumpTo', x: 452, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 404, holdJumpTicks: 26 },
        { kind: 'wait', ticks: 1 },
        { kind: 'jumpTo', x: 404, holdJumpTicks: 26 },
        // Keep moving through its next release (it is watching you now).
        { kind: 'waitUntil', tick: 276 },
        { kind: 'jump', holdJumpTicks: 20 },
        // Braked with the deck just below the top step: walk onto it.
        { kind: 'waitForSwitch', switchId: 'brake-w', maxTicks: 120 },
        { kind: 'runTo', x: 446 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Decoy behind the ring: builds the ladder',
          actions: [
            { kind: 'runTo', x: 1226 },
            { kind: 'wait', ticks: 30 },
          ],
        },
        {
          roleLabel: 'Brakes at 3 o’clock',
          actions: [
            { kind: 'waitUntil', tick: 232 },
            { kind: 'runTo', x: 970 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        // Out once its second fan is locked on the decoy; up the niche
        // roof and the arrows as soon as the fan has landed.
        { kind: 'waitUntil', tick: 177 },
        { kind: 'runTo', x: 1086 },
        { kind: 'waitUntil', tick: 201 },
        { kind: 'jumpTo', x: 990, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 1036, holdJumpTicks: 26 },
        { kind: 'wait', ticks: 1 },
        { kind: 'jumpTo', x: 1036, holdJumpTicks: 26 },
        { kind: 'wait', ticks: 1 },
        { kind: 'jumpTo', x: 1036, holdJumpTicks: 26 },
        { kind: 'wait', ticks: 1 },
        { kind: 'jumpTo', x: 1036, holdJumpTicks: 26 },
        { kind: 'wait', ticks: 1 },
        { kind: 'jumpTo', x: 1008, holdJumpTicks: 26 },
        // Kicked: off the deck onto the niche roof before the arm swings.
        { kind: 'runTo', x: 914 },
        // The bow lands on the empty deck at 6 o'clock: take it and leave.
        { kind: 'waitUntil', tick: 520 },
        { kind: 'jumpTo', x: 730, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 930, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1300, maxTicks: 600 },
      ],
    },
  ],
};
