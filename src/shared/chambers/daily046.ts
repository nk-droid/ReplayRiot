import {
  STONEHEART_KNIGHT,
  type BossDef,
  type StoneSentinelPower,
} from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The hall floor's top. */
const FLOOR = 420;
/** The cycle: low gaze at +90, high gaze at +180, charge at +210. */
const CYCLE = 480;

/**
 * The rehearsal Knight: a smaller figure (80 × 150, so the high tier rides
 * over its charge; the heart at y 316, level with an arrow loosed on the
 * mid tier), a faster charge, a 5 s white rim and a quick walk home.
 */
export const STONEHEART_REHEARSAL: BossDef & { power: StoneSentinelPower } = {
  ...STONEHEART_KNIGHT,
  power: {
    ...STONEHEART_KNIGHT.power,
    chargePxPerSec: 480,
    walkPxPerSec: 600,
    bodyW: 80,
    bodyH: 150,
    heartHeight: 104,
    heartBehindFront: 10,
    heartRadius: 18,
    staggerCooldownTicks: 300,
  },
};

/**
 * Daily 46 · Knight's Gaze (plans/daily/challenges/daily_046.md), Week 7
 * day 4: the Stoneheart Knight rehearsed. Every 8 s it looks low (floor and
 * mid tier: echoes turn to stone, you die), then high (the high tier), then
 * charges down the hall. A charge that meets no statue skids to a halt at
 * the brass line (x 680) and walks home; one that meets a statue cracks it
 * (or shatters a cracked one), stops and roars, heart open. Three level
 * heart shots, then the fourth roar shows a belt ring: hook it and tie it
 * to the post on M2 (`stoneheart.ts`: `highGaze`, `gazePierces`, `skidX`,
 * `belt`).
 *
 * - Echo 1 hides on H0 for the first low gaze, drops before the high gaze,
 *   waits west of the skid line and runs into the lane once the charge has
 *   skidded: the second low gaze (570) makes it statue A at x 1400.
 * - Echo 2 does the same and stops at x 1100: statue B, near the post.
 * - You keep the rhythm (high tier for the low gaze, mid tier for the high
 *   one) and shoot the heart from M2 as the charges stop on A (crack, then
 *   shatter) and on B (crack). The fifth charge shatters B: from the post
 *   you hook the belt ring and tie it. Then out through the alcove.
 *
 * Changes from the doc:
 * - Engine (new optional fields on the Knight's phase, so stage 36 is
 *   untouched): a second gaze band on its own beat (`highGaze`), a gaze
 *   that nothing shields (`gazePierces`), the skid line (`skidX`: no roar
 *   there) and the belt ring (`belt`). The rest is stage 36's Knight with
 *   this file's numbers (`STONEHEART_REHEARSAL`).
 * - The doc's "blocked by nothing" gaze is load-bearing. Under stage 36's
 *   gaze, a body just west of a statue at its height is shielded: a runner
 *   who sat on the floor behind A, then B, through every low gaze and
 *   jump-shot the heart escaped (tested, 40.5 s) without ever climbing
 *   after cycle 1.
 * - It walks home (600 px/s, still deadly to touch) instead of the doc's
 *   airborne 1 s leap; nobody stands east of a statue, so it never
 *   matters.
 * - Gazes land on one tick (the doc: a 12-tick flash).
 * - Left out: the Lull Feather reward, the Riot Horn interaction, the
 *   chalk rings at the statue spots, the front-edge floor marker and the
 *   post's reach arc.
 */
export const DAILY_046: LevelDef = {
  id: 'daily-046-knights-gaze',
  dayLabel: 'Daily 46 • Warden Rehearsals I',
  title: "Knight's Gaze",
  subtitle:
    'It looks low, then high, then charges. Its charges break on stone.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 42000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  boss: {
    boss: STONEHEART_REHEARSAL,
    x: 1760,
    y: FLOOR,
    height: 160,
    faceLeft: true,
  },
  spawn: spawnOn(80, FLOOR),
  stoneheart: [
    {
      rule: 'Low gaze, high gaze, charge: every 8 s. Its gaze turns echoes to stone; its charge cracks a statue, then shatters it, and roars. Shoot its heart level from the left three times, then tie its belt ring to the post.',
      seals: 4,
      heartSeals: 1,
      post: { x: 1760, y: FLOOR },
      floorY: FLOOR,
      // Low band y 300–420 (floor and mid tier) …
      gaze: { first: 90, every: CYCLE, lengthPx: 1720, bandPx: 120 },
      // … high band y 170–296 (the high tier).
      highGaze: {
        first: 180,
        every: CYCLE,
        lengthPx: 1720,
        bandPx: 126,
        liftPx: 124,
      },
      gazePierces: true,
      charge: { first: 210, every: CYCLE },
      skidX: 680,
      roarTicks: 120,
      layer: [],
      belt: { postId: 'post-m2', up: 95, behindFront: 6 },
    },
  ],
  platforms: [
    block('kg-floor', 25, FLOOR, 1870),
    ledge('kg-m0', 160, 340, 120),
    ledge('kg-h0', 240, 260, 160),
    ledge('kg-m1', 560, 340, 240),
    ledge('kg-h1', 720, 260, 160),
    ledge('kg-m2', 920, 340, 200),
    ledge('kg-h2', 1000, 260, 160),
    ledge('kg-m3', 1240, 340, 160),
    ledge('kg-h3', 1320, 260, 160),
  ],
  posts: [{ id: 'post-m2', x: 940, y: 340 }],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The alcove door opens once it falls (`stoneheart.ts`).
  exit: {
    x: 1800,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Low gaze: get up high. High gaze: get down. Charge: stay west of the brass line, or west of a statue.',
    'Its charge stops only on stone, and the only stone is your echoes. Hide them high for the first gaze, then run them into the lane once the charge skids.',
    'A statue cracks, then shatters: two roars each. The last roar must be within a chain of the post.',
  ],
};

/** Up onto H0 for the first low gaze, then down before the high gaze. */
const opening: WaypointAction[] = [
  { kind: 'jumpTo', x: 220 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'waitUntil', tick: 92 },
  { kind: 'runTo', x: 440 },
];

/** Hide on H2 for a low gaze, back down on M2 for the high gaze. */
const rhythm = (cycle: number): WaypointAction[] => {
  const at = cycle * CYCLE;
  return [
    { kind: 'waitUntil', tick: at + 40 },
    { kind: 'jumpTo', x: 1060 },
    { kind: 'waitUntil', tick: at + 92 },
    { kind: 'runTo', x: 985 },
  ];
};

export const DAILY_046_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Statue A: far in the lane (roars 1 and 2)',
      actions: [
        ...opening,
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 342 },
        { kind: 'runTo', x: 1400 },
        { kind: 'waitUntil', tick: 575 },
      ],
    },
    {
      roleLabel: 'Statue B: by the post (roars 3 and 4)',
      actions: [
        ...opening,
        { kind: 'runTo', x: 620 },
        { kind: 'waitUntil', tick: 345 },
        { kind: 'runTo', x: 1100 },
        { kind: 'waitUntil', tick: 575 },
      ],
    },
  ],
  finalPlayer: [
    ...opening,
    { kind: 'runTo', x: 600 },
    { kind: 'waitUntil', tick: 345 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'runTo', x: 780 },
    { kind: 'jumpTo', x: 960 },
    ...rhythm(1),
    // Roar 1: the charge cracks A.
    { kind: 'runTo', x: 1080 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: 735 },
    { kind: 'fire' },
    ...rhythm(2),
    // Roar 2: A shatters.
    { kind: 'runTo', x: 1080 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: 1215 },
    { kind: 'fire' },
    ...rhythm(3),
    // Roar 3: on to B, which cracks.
    { kind: 'runTo', x: 1080 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick: 1730 },
    { kind: 'fire' },
    ...rhythm(4),
    // Roar 4: B shatters; the belt ring shows. Hook it from the post and tie.
    { kind: 'runTo', x: 940 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForShackle', id: 'stoneheart-belt', until: 'hookable' },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'waitUntil', tick: 2240 },
    { kind: 'runTo', x: 1800, maxTicks: 400 },
  ],
};
