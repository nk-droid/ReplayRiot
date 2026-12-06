import { STONEHEART_KNIGHT } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The gallery floor's top (every phase). */
const FLOOR = 420;
/**
 * Shelf tops (P1's plinth, P2's ledge, P3's plinth and dais): 120 px up, out
 * of a jump's reach (≈ 102 px) and level with the Knight's heart (140 px
 * above its feet).
 */
const SHELF = 300;

/**
 * Stage 36 · The Stoneheart Knight (plans/campaign/stages/stage_036.md),
 * the Starlit Reach's finale in the Pendulum Gallery. Two screens of
 * gallery floor with a bed of display crystal (x 400–550) every phase. The
 * Knight's gaze turns echoes to stone, its charge stops on statues (crack,
 * then shatter) and kills whatever it touches; after each stop or slam it
 * roars and its heart is exposed: only a level Stun Arrow at heart height,
 * from in front, staggers it. Rules: `stoneheart.ts`.
 * - P1 Exhibit: echo 1 stands by the plinth and the 240 gaze makes it a
 *   statue; both charges stop on it and you shoot from the plinth (2 seals).
 * - P2 Pendulum: echo 1 holds the ledge step; echo 2 jumps the blade into
 *   its arc and the 360 gaze makes it the statue that jams it. The 420
 *   charge stops on it (you stagger it from the ledge); the 900 charge
 *   shatters it and the freed blade takes the Knight down (3 seals).
 * - P3 Heartbreak: echo 1 stands on the plinth for the 330 gaze; you climb
 *   crate, plinth, statue, perch, clear of the 480 Sword Slam, and shoot
 *   the heart in its roar (2 seals). Then out through the gallery door.
 *
 * Changes to the doc (physics):
 * - The crystal bed is 150 px: a full-run jump carries ≈ 192 px, too short
 *   to clear 180 px of crystal plus a body.
 * - P1's plinth and P2's ledge are 40 px shelves: as 120 px blocks on the
 *   floor they walled off the hall. Their steps (P1's statue, P2's echo)
 *   stand 8 px clear of them so you can jump up past the shelf's corner.
 * - Nobody reaches the doc's spots by its gaze times at 235 px/s: P2's gaze
 *   is at 360 + 480k (not 240; echo 2 jumps the blade to get into its arc)
 *   and P3's gaze and slam at 330/480 + 300k (not 150/300).
 * - The dais has a 60 px step: the door behind it was out of reach.
 * - The Knight is drawn 235 px tall (its sheet's ≤ 0.5× limit) and its
 *   heart's radius is 12: at 20 a jump from the floor reached it.
 * - A charge that rams a shelf smashes it, and its body kills on touch:
 *   without them one echo could be both the step and the statue.
 */
export const STAGE_036: LevelDef = {
  id: 'stoneheart-knight',
  dayLabel: 'Lv 36 • Gallery',
  title: 'The Stoneheart Knight',
  subtitle: 'Only its heart is soft, and only when it roars.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 48000,
  parMoves: 34,
  echoVault: false,
  rewardRelicId: 'starlight-lens',
  rewardUpgradeId: 'quiver-4',
  teaches: [],
  quiver: { stun: 3, resonance: 0 },
  // Its 512 px cells hold a ~470 px figure (wings included): 235 world px
  // keeps it ≤ 0.5×. P1's post; later phases move it (`stoneheart`).
  boss: {
    boss: STONEHEART_KNIGHT,
    x: 1250,
    y: FLOOR,
    height: 235,
    faceLeft: true,
  },
  rewardSkinId: 'pocket-golem',
  spawn: spawnOn(40, FLOOR),
  segments: [
    {
      id: 'exhibit',
      title: 'Exhibit',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
    {
      id: 'pendulum',
      title: 'Pendulum',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
    {
      id: 'heartbreak',
      title: 'Heartbreak',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
  ],
  stoneheart: [
    {
      rule: 'Its gaze turns echoes in front of it to stone, and its charge stops on statues. Put a statue by the plinth, climb it, and shoot its heart level while it roars.',
      seals: 2,
      heartSeals: 1,
      post: { x: 1250, y: FLOOR },
      floorY: FLOOR,
      gaze: { first: 240, every: 480, lengthPx: 360, bandPx: 80 },
      charge: { first: 420, every: 480 },
      roarTicks: 90,
      layer: ['pl-1'],
      smashable: ['pl-1'],
    },
    {
      rule: 'A statue in the blade’s arc jams it. Stagger the Knight from the ledge when its charge stops on the statue; its next charge shatters it, and the freed blade strikes it.',
      seals: 3,
      heartSeals: 1,
      takedown: { pendulumId: 'pd-1', seals: 2 },
      post: { x: 1600, y: FLOOR },
      floorY: FLOOR,
      gaze: { first: 360, every: 480, lengthPx: 360, bandPx: 80 },
      charge: { first: 420, every: 480 },
      roarTicks: 90,
      layer: ['ledge-2', 'pd-1'],
      smashable: ['ledge-2'],
    },
    {
      rule: 'It stands on its dais: its gaze sweeps plinth height and its Sword Slam shakes the floor. Climb crate, plinth and statue to the perch, and shoot its heart after the slam.',
      seals: 2,
      heartSeals: 2,
      post: { x: 1600, y: SHELF },
      floorY: FLOOR,
      gaze: { first: 330, every: 300, lengthPx: 600, bandPx: 80 },
      slam: { first: 480, every: 300 },
      roarTicks: 60,
      layer: ['pl-3', 'perch-3', 'dais', 'dais-step', 'crate-3'],
    },
  ],
  platforms: [
    block('sk-floor', 25, FLOOR, 1870),
    // P1: the plinth, a stone shelf the hall runs under.
    { id: 'pl-1', x: 820, y: SHELF, width: 80, height: 40, style: 'stone' },
    // P2: the shooting ledge (a shelf too).
    { id: 'ledge-2', x: 640, y: SHELF, width: 120, height: 40, style: 'stone' },
    // P3: the plinth, the perch and the Knight's dais with its step.
    block('pl-3', 1000, SHELF, 80, FLOOR - SHELF),
    { id: 'perch-3', x: 1100, y: 180, width: 120, height: 24, style: 'stone' },
    block('dais', 1500, SHELF, 200, FLOOR - SHELF),
    block('dais-step', 1460, 360, 40, FLOOR - 360),
  ],
  // Every phase: the bed of display crystal (a precision jump).
  spikes: [{ id: 'cr-hall', x: 400, y: FLOOR, width: 150, orientation: 'up' }],
  // P2: the gallery pendulum (west extreme at ticks 240, 360, …).
  pendulums: [
    {
      id: 'pd-1',
      pivot: { x: 1100, y: 0 },
      length: 400,
      amplitude: 30,
      period: 120,
      phase: 90,
    },
  ],
  // P3: a wooden crate at the plinth's foot.
  crates: [{ id: 'crate-3', x: 960, y: 380, size: 40 }],
  switches: [],
  lasers: [],
  sentinels: [],
  key: null,
  // The gallery door opens once it is defeated (`stoneheart.ts`).
  exit: {
    x: 1840,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only a level arrow at heart height reaches its heart, and only while it roars after a stop.',
    'Its charge stops on a statue and its gaze makes them: stand an echo where it will stop, then climb it.',
    'Phase 2: a statue in the blade’s arc jams it. When the Knight shatters that statue, the blade swings free.',
    'Phase 3: crate, plinth, statue, perch. Stay off the floor when the sword comes down.',
  ],
};

/**
 * P1: echo 1 stands at the plinth's east end (the 240 gaze makes it a
 *     statue); you wait under the plinth, climb statue and plinth, and shoot
 *     in the roars after the 420 and 900 charges stop on it.
 * P2: echo 1 stands under the ledge's east end (your step); echo 2 jumps
 *     the blade and lands in its arc for the 360 gaze (the blade jams on it
 *     at ≈ 401); you climb to the ledge and shoot the 420 charge's roar. The
 *     900 charge shatters the statue; the freed blade strikes it (≈ 1032).
 * P3: echo 1 climbs crate and plinth for the 330 gaze; you wait on the
 *     crate, climb to the perch, shoot after the 480 slam, and leave by the
 *     gallery door.
 */
export const STAGE_036_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Turns to stone by the plinth',
          actions: [
            { kind: 'runTo', x: 378 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 922 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 378 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 860 },
        { kind: 'waitUntil', tick: 241 },
        { kind: 'runTo', x: 952 },
        { kind: 'jumpTo', x: 922 },
        { kind: 'jumpTo', x: 872 },
        { kind: 'runTo', x: 886 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 466 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 946 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Your step to the ledge',
          actions: [
            { kind: 'runTo', x: 378 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 782 },
            { kind: 'wait', ticks: 30 },
          ],
        },
        {
          roleLabel: 'Jams the blade as a statue',
          actions: [
            { kind: 'runTo', x: 378 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 860 },
            { kind: 'waitUntil', tick: 256 },
            { kind: 'runTo', x: 1040 },
            { kind: 'jumpTo', x: 1254 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 378 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 814 },
        { kind: 'jumpTo', x: 782 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'runTo', x: 746 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 440 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 1100 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Turns to stone on the plinth',
          actions: [
            { kind: 'runTo', x: 378 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 940 },
            { kind: 'jumpTo', x: 980 },
            { kind: 'jumpTo', x: 1040 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 378 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 940 },
        { kind: 'jumpTo', x: 975 },
        { kind: 'waitUntil', tick: 331 },
        { kind: 'jumpTo', x: 1012 },
        { kind: 'jumpTo', x: 1040 },
        { kind: 'jumpTo', x: 1130 },
        { kind: 'runTo', x: 1206 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 480 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 530 },
        { kind: 'runTo', x: 1440, maxTicks: 200 },
        { kind: 'jumpTo', x: 1480 },
        { kind: 'jumpTo', x: 1560 },
        { kind: 'runTo', x: 1840, maxTicks: 200 },
      ],
    },
  ],
};
