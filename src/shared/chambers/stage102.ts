import { BELLRINGER_OF_REVERSAL } from '../bosses';
import { sanctumBell } from '../bells';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The tower floor (top) and the world's bottom. */
const FLOOR = 720;
const BOTTOM = 810;
/** He stands on the bell-forge plinth (its top), facing east. */
const PLINTH = 690;
/** Spawn (actor centre x). */
const SPAWN_X = 200;
/** P3 starts east of the stairs (still outside the Unring's reach). */
const P3_SPAWN_X = 600;

/**
 * Stage 102 · The Bellringer of Reversal (plans/campaign/stages/stage_102.md),
 * the Bell Sanctum's finale and the end of Region 5. Rules: `bellringer.ts`.
 *
 * He rings the cracked bell on his back on a fixed clock: the peal at 120,
 * then a ring every 600 (P3 480) from the first. Through each ring's 90-tick
 * wind-up its **crown loop** (level from gallery-W, tied at post GW) and
 * **clapper ring** (45° from post FW on the floor, tied there) are brass
 * shackle points: both tied at the strike is a **Hush** (seal), his crack
 * glows gold for 180 ticks. Every ring you don't hush applies the next
 * reversal of the phase.
 * - P1 Turnabout: the peal swaps Left and Right (for you as for echoes).
 *   Echo 1 climbs to GW and ties the crown; you tie the clapper, then two
 *   Stuns into the crack from the rosette (✕ 721).
 * - P2 Upfall: the peal makes crates fall up. Echo A ties the crate on
 *   plate pG to post P first (a tied crate can't rise), so the cage over
 *   post FW stays open. Echo B ties the crown, you the clapper; Stun, then
 *   a Resonance Arrow into the crack.
 * - P3 Unring: the peal Loops echoes within 320 px of his bell: keep them
 *   west until it passes. Echo 1 ties the crown, you the clapper; echo 2
 *   runs east past him, up the east stairs before the first ring's
 *   Counterlever drops gate-E (in its own recording), and from gallery-E
 *   shoots the hemp lashing at the cleat: the great weight drops onto the
 *   hushed bell (two seals). The forge door (x 1240) opens.
 *
 * Changes from the doc (art scale, the owner's rules, flow and cheese):
 * - **Turnabout turns you too.** Recording matches replay: while you record
 *   an echo you are the runner, so the swap is the same for every body that
 *   plays inputs. You record mirrored simply by playing with swapped keys.
 * - **The Mallet Sweep hits echoes as well as you** (same rule for every
 *   body): echo 2 crosses his zone in ~31 ticks against a 40-tick warning.
 * - **Scale:** he is drawn 224 px tall (≈ 0.49× of his 455 px cells, the
 *   art rule), so the points are measured on the art: crown (947, 477),
 *   clapper (887, 592), crack (903, 519). He stands on a 30 px metal plinth
 *   so the crown is out of a 45° hook's reach from the floor (317 > 280):
 *   only the gallery's level throw takes it. Gallery-W is at 496 (doc 490),
 *   FW at 778, GW at 776, the rosette at 721 (doc 760).
 * - **First ring sooner:** 360 (P3 400), not 720 / 600: you'd idle 8 s at
 *   the posts. The cycle (600 / 480) is kept for later rings.
 * - **The weight's lashing is hemp only at the cleat**, which is on the
 *   east wall (1880, 456–504), level with gallery-E: the rest is iron chain
 *   (arrows pass). The doc's diagonal rope was cut by a 45° shot from GW
 *   right after the crown tie, and from the floor east of him: one echo.
 * - **P2's crate, plate pG and post P are west of the spawn** (x 40–150):
 *   echo A no longer stands in everyone's path. The cage over post FW is
 *   metal, 60 × 80.
 * - The exit is at x 1240 as in the doc; the stairs and gate-E are rebuilt
 *   around the cleat (st-E1 640, st-E2 568, gallery-E 496, gate x 1440).
 */
export const STAGE_102: LevelDef = {
  id: 'bellringer-of-reversal',
  dayLabel: 'Lv 102 • Sanctum',
  title: 'The Bellringer of Reversal',
  subtitle: 'Every ring turns something backwards. Hush the bell.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 1920,
  height: BOTTOM,
  maxClones: 2,
  parAttempts: 11,
  parTimeMs: 40000,
  parMoves: 46,
  echoVault: true,
  corruption: true,
  rewardRelicId: 'alchemical-vial',
  teaches: ['reversal'],
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  boss: { boss: BELLRINGER_OF_REVERSAL, x: 960, y: PLINTH, height: 224 },
  spawn: spawnOn(SPAWN_X - 14, FLOOR),
  segments: [
    {
      id: 'p1',
      title: 'Turnabout',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 1,
    },
    {
      id: 'p2',
      title: 'Upfall',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p3',
      title: 'Unring',
      spawn: spawnOn(P3_SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('br-wall-w', 0, 0, 25, BOTTOM),
    block('br-wall-e', 1895, 0, 25, BOTTOM),
    block('br-floor', 25, FLOOR, 1870, BOTTOM - FLOOR),
    {
      ...block('br-plinth', 880, PLINTH, 160, FLOOR - PLINTH),
      material: 'metal',
    },
    // West stairs to gallery-W (post GW at its east end: the crown).
    ledge('br-s1', 400, 640, 80),
    ledge('br-s2', 480, 568, 80),
    ledge('br-gallery-w', 560, 496, 230),
    // East: gallery-E over the forge door, its stairs behind gate-E.
    ledge('br-gallery-e', 1160, 496, 260),
    ledge('br-st-e2', 1420, 568, 80),
    ledge('br-st-e1', 1480, 640, 80),
    {
      id: 'gate-E',
      x: 1440,
      y: 592,
      width: 40,
      height: FLOOR - 592,
      style: 'bridge',
      controlledBySwitchId: 'lever-E',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // P2: the iron cage over post FW, open while plate pG is held.
    {
      id: 'fw-cage',
      x: 748,
      y: 640,
      width: 60,
      height: FLOOR - 640,
      style: 'bridge',
      controlledBySwitchId: 'pG',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  posts: [
    { id: 'post-GW', x: 776, y: 496 },
    { id: 'post-FW', x: 778, y: FLOOR },
    { id: 'post-P', x: 150, y: FLOOR },
  ],
  levers: [
    { id: 'lever-E', x: 1760, y: FLOOR, state: 'right', targets: ['gate-E'] },
  ],
  bells: [sanctumBell('bell-W', 640, 420)],
  switches: [
    {
      id: 'pG',
      x: 40,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Cage',
      wirePoints: [],
    },
  ],
  crates: [{ id: 'br-crate', x: 50, y: FLOOR - 40, size: 40 }],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1240,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Turnabout: after the peal your Left is Right, echoes’ too. In his wind-up, tie his crown loop from the west gallery and his clapper from the post below.',
    'Upfall: the peal throws crates to the ceiling. Tie the crate on its plate to the post beside it first, or the cage drops over the gallery’s floor post.',
    'Unring: the peal Loops echoes near him, so keep them west until it passes. Then cut the hemp lashing at the east cleat while the bell is hushed.',
  ],
  bellringer: [
    {
      rule: 'Tie his crown loop (gallery-W) and clapper ring (post FW) while he winds up: a hushed bell shows its crack. Two Stuns into it. After the peal, Left is Right.',
      seals: ['hush', 'stun', 'stun'],
      order: ['turnabout', 'counterlever'],
      firstRing: 360,
      cycle: 600,
      layer: [],
    },
    {
      rule: 'The peal throws crates up. Tie the crate down on its plate or the cage drops over post FW. Hush the bell, Stun the crack, then a Resonance Arrow into it.',
      seals: ['hush', 'stun', 'resonance'],
      order: ['upfall', 'turnabout', 'counterlever'],
      firstRing: 360,
      cycle: 600,
      layer: ['fw-cage', 'pG', 'br-crate', 'post-P'],
    },
    {
      rule: 'The peal Loops echoes near him. Hush the bell, then cut the hemp lashing at the east cleat: the great weight falls on the hushed bell.',
      seals: ['hush', 'weight', 'weight'],
      order: ['unring', 'counterlever', 'turnabout', 'upfall'],
      firstRing: 400,
      cycle: 480,
      weight: {
        x: 867,
        y: 116,
        w: 160,
        h: 120,
        pulleys: [
          { x: 947, y: 70 },
          { x: 1880, y: 70 },
        ],
        cleat: { x: 1880, y: 504 },
        hempPx: 48,
      },
    },
  ],
};

export const STAGE_102_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Turnabout.
    {
      clones: [
        {
          roleLabel: 'Climbs to post GW and ties the crown loop',
          actions: [
            { kind: 'runTo', x: 390 },
            { kind: 'jumpTo', x: 440 },
            { kind: 'jumpTo', x: 520 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 776 },
            {
              kind: 'waitForShackle',
              id: 'bellringer-crown',
              until: 'hookable',
              maxTicks: 400,
            },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 778 },
        {
          kind: 'waitForShackle',
          id: 'bellringer-clapper',
          until: 'hookable',
          maxTicks: 400,
        },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 721 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForBellringer', until: 'exposed', maxTicks: 200 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 14 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 30 },
      ],
    },
    // P2 Upfall.
    {
      clones: [
        {
          roleLabel: 'Ties the crate on plate pG to post P',
          actions: [
            { kind: 'runTo', x: 150 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
        {
          roleLabel: 'Climbs to post GW and ties the crown loop',
          actions: [
            { kind: 'runTo', x: 390 },
            { kind: 'jumpTo', x: 440 },
            { kind: 'jumpTo', x: 520 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 776 },
            {
              kind: 'waitForShackle',
              id: 'bellringer-crown',
              until: 'hookable',
              maxTicks: 400,
            },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 778 },
        {
          kind: 'waitForShackle',
          id: 'bellringer-clapper',
          until: 'hookable',
          maxTicks: 400,
        },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 721 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForBellringer', until: 'exposed', maxTicks: 200 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 14 },
        { kind: 'fire', up: true, arrow: 'resonance' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    // P3 Unring.
    {
      clones: [
        {
          roleLabel: 'Waits out the Unring on s2, then ties the crown loop',
          actions: [
            { kind: 'runTo', x: 390 },
            { kind: 'jumpTo', x: 440 },
            { kind: 'jumpTo', x: 520 },
            { kind: 'waitUntil', tick: 122 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 776 },
            {
              kind: 'waitForShackle',
              id: 'bellringer-crown',
              until: 'hookable',
              maxTicks: 400,
            },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
        {
          roleLabel: 'Waits out the Unring west, then ties the clapper ring',
          actions: [
            { kind: 'waitUntil', tick: 122 },
            { kind: 'runTo', x: 778 },
            {
              kind: 'waitForShackle',
              id: 'bellringer-clapper',
              until: 'hookable',
              maxTicks: 400,
            },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'tie' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'runTo', x: 1500 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'jumpTo', x: 1460 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForBellringer', until: 'hush', maxTicks: 400 },
        { kind: 'fire' },
        { kind: 'waitForBellringer', until: 'defeated', maxTicks: 200 },
        { kind: 'runTo', x: 1100, maxTicks: 200 },
        { kind: 'runTo', x: 1240 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
};
