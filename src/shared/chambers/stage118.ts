import { STUTTER_CHOIR } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The nave's floor and the organ console (top y). */
const FLOOR = 440;
const CONSOLE = 400;

/**
 * Stage 118 · The Stutter Choir (plans/campaign/stages/stage_118.md), the
 * Frozen Spire's finale. Rules: `stutterChoir.ts` (the stutter, hymn order,
 * stitches, visors, Shard Chorus, Refrain, the Amen).
 *
 * - P1 First Verse (Bell · Crescent · Star): frost visors lift only while
 *   their glyph plate is held. Echo 1 holds the Bell plate through Bell's
 *   note, then the Star plate; echo 2 holds the Crescent plate. You shoot
 *   each mouth from its loft and duck the Chorus on the Star loft.
 * - P2 Second Verse (Crescent · Star · Bell): double stitches that only an
 *   arrow and its repeat cut. Echo 1 looses at Crescent just before its
 *   note (the note looses it again), climbs and does the same to Bell;
 *   echo 2 does it to Star from the top loft. Star falls before its
 *   Refrain, so nobody is Looped.
 * - P3 Last Verse ((Crescent + Bell) · Star): echo 1 holds the Star plate
 *   at the west end; echo 2 shoots Bell's half of the chord, climbs and
 *   looses once just before the Amen (its four snaps loose it four times);
 *   you shoot Crescent's half, then take the summit stair.
 *
 * Changes from the doc (the owner's rules and cheese; see CHOIR_API.md):
 * - **Spawns and bars:** the doc's ticks assume echoes at the lofts by
 *   phase tick 90 from a spawn at x 60 (1380 px, ≈ 350 ticks). P1's bar
 *   starts at 180 (doc 120); P2 spawns at x 960 (screen 2; there's nothing
 *   left on screen 1) with its bar at 240; P3 spawns at x 600 with its bar
 *   at 300.
 * - **P1 plates** west to east: Crescent 160, Bell 600, Star 1120 (doc
 *   Bell 320, Crescent 720, Star 1120), and **the hymn waits for no one**
 *   (once a line is silenced, the next line's next note must be too, or
 *   the verse wakes). Otherwise you hold the plates yourself and one echo
 *   shoots: Star sings twice a bar, so you'd walk to its plate in time.
 * - **Double stitches and the Amen take only repeated arrows** (an arrow
 *   and its stutter repeats). Your two taps cut Crescent, Star and Bell
 *   one bar at a time, alone; four taps cut the Amen.
 * - **P3's Star plate is at the far west (x 200)** and the Amen needs it
 *   held from its first glow (60 ticks before): a doc-placed plate lets
 *   you shoot a chord half and still reach it, saving echo 1. Echo 2 takes
 *   Bell's half (one climb to the Star loft) instead of Crescent's (two:
 *   too slow after a 60-tick chord snap).
 * - Masks are ≈ 52 × 64 px (the art at ≤ 0.5×; doc 90 × 110), each mouth
 *   band on its loft's level shot. Gags (jaw rings) aren't built.
 */
export const STAGE_118: LevelDef = {
  id: 'stutter-choir',
  dayLabel: 'Lv 118 • Frozen Spire',
  title: 'The Stutter Choir',
  subtitle: 'Every note, your echoes repeat themselves.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 12,
  parTimeMs: 30000,
  parMoves: 55,
  echoVault: true,
  corruption: true,
  teaches: ['stutter', 'hymn-order', 'hymn-staff'],
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  boss: {
    boss: STUTTER_CHOIR,
    x: 1760,
    y: CONSOLE,
    height: 200,
  },
  rewardSkinId: 'frost-warden',
  rewardRelicId: 'frost-medallion',
  spawn: spawnOn(46, FLOOR),
  segments: [
    {
      id: 'p1',
      title: 'First Verse',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p2',
      title: 'Second Verse',
      spawn: spawnOn(946, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p3',
      title: 'Last Verse',
      spawn: spawnOn(586, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('sc-wall-w', 0, 0, 20, 540),
    block('sc-wall-e', 1900, 0, 20, 540),
    block('sc-floor', 20, FLOOR, 1600),
    block('sc-console', 1620, CONSOLE, 280),
    // The choir tower: three ice lofts, each in line with one mouth.
    ledge('loft-c', 1360, 360, 160),
    ledge('loft-b', 1440, 280, 160),
    ledge('loft-s', 1400, 200, 160),
  ],
  switches: [
    {
      id: 'p-cres',
      x: 160,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Crescent',
      wirePoints: [],
    },
    {
      id: 'p-bell',
      x: 600,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Bell',
      wirePoints: [],
    },
    {
      id: 'p-star',
      x: 1120,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Star',
      wirePoints: [],
    },
    {
      id: 'p-amen',
      x: 200,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Star',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1760,
    y: CONSOLE,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Read the hymn: Bell, Crescent, Star. A mouth opens only while its plate is held, and every note snaps your echoes back half a second: get them on the plate early and still.',
    'Double stitches: only an arrow and its echo cut both. Loose just before the note and the note looses it again.',
    'Silence the chord together, then hold the far Star plate from the Amen’s first glow. One shot just before it, four arrows.',
  ],
  choir: [
    {
      rule: 'Silence the masks in the hymn’s order: Bell, Crescent, Star. A mouth opens only while it sings and its plate is held. Every note snaps your echoes back half a second.',
      barStart: 180,
      bar: ['crescent', null, 'star', null, 'bell', null, 'star', 'chorus'],
      noteTicks: 30,
      stitches: 1,
      verse: ['bell', 'crescent', 'star'],
      lineSeals: [1, 1, 2],
      visors: { crescent: 'p-cres', star: 'p-star', bell: 'p-bell' },
      layer: ['p-cres', 'p-bell', 'p-star'],
    },
    {
      rule: 'Crescent, Star, Bell. The visors are gone, but every mouth is double-stitched: only an arrow and its echo, loosed again by the note, cut both. Silence Star before its Refrain.',
      barStart: 240,
      bar: [
        'crescent',
        'star',
        'bell',
        'refrain',
        'crescent',
        'star',
        'bell',
        'chorus',
      ],
      noteTicks: 60,
      stitches: 2,
      verse: ['crescent', 'star', 'bell'],
      lineSeals: [1, 1, 2],
    },
    {
      rule: 'Crescent and Bell sing together: hit both inside the chord. Then Star sings the Amen: hold the Star plate from its first glow, and put four repeated arrows in its mouth.',
      barStart: 300,
      bar: [
        ['crescent', 'bell'],
        null,
        'star',
        null,
        ['crescent', 'bell'],
        null,
        'star',
        'chorus',
      ],
      noteTicks: 30,
      stitches: 1,
      verse: [['crescent', 'bell'], 'star'],
      lineSeals: [2, 2],
      visors: { star: 'p-amen' },
      amen: true,
      layer: ['p-amen'],
    },
  ],
};

export const STAGE_118_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 First Verse: Bell 420, Chorus 600, Crescent 660, Star 780.
    {
      clones: [
        {
          roleLabel: 'Holds the Bell plate, then the Star plate',
          actions: [
            { kind: 'runTo', x: 640 },
            { kind: 'waitUntil', tick: 362 },
            { kind: 'runTo', x: 1160, maxTicks: 400 },
            { kind: 'waitUntil', tick: 632 },
          ],
        },
        {
          roleLabel: 'Holds the Crescent plate',
          actions: [
            { kind: 'runTo', x: 200 },
            { kind: 'waitUntil', tick: 542 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1300, maxTicks: 400 },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'jumpTo', x: 1480 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 1470 },
        { kind: 'waitUntil', tick: 572 },
        { kind: 'runTo', x: 1380 },
        { kind: 'runTo', x: 1440 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 645 },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 1480 },
        { kind: 'jumpTo', x: 1470 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 760 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P2 Second Verse: Crescent 240, Star 300, Bell 360.
    {
      clones: [
        {
          roleLabel: 'Double-shoots Crescent, then Bell',
          actions: [
            { kind: 'runTo', x: 1320 },
            { kind: 'jumpTo', x: 1440 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 228 },
            { kind: 'fire' },
            { kind: 'jumpTo', x: 1500 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 270 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 20 },
          ],
        },
        {
          roleLabel: 'Double-shoots Star from the top loft',
          actions: [
            { kind: 'runTo', x: 1320 },
            { kind: 'jumpTo', x: 1420 },
            { kind: 'jumpTo', x: 1480 },
            { kind: 'jumpTo', x: 1470 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 248 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 100 },
        { kind: 'runTo', x: 1320 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'face', dir: 1 },
        { kind: 'wait', ticks: 300 },
      ],
    },
    // P3 Last Verse: the chord at 300, the Amen 420–539 (glow from 360).
    {
      clones: [
        {
          roleLabel: 'Holds the far Star plate through the Amen',
          actions: [
            { kind: 'runTo', x: 240 },
            { kind: 'waitUntil', tick: 370 },
          ],
        },
        {
          roleLabel: 'Bell half of the chord, then the stuck-record Amen',
          actions: [
            { kind: 'runTo', x: 1320 },
            { kind: 'jumpTo', x: 1420 },
            { kind: 'jumpTo', x: 1480 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 272 },
            { kind: 'fire' },
            { kind: 'jumpTo', x: 1470 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 345 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1320 },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 282 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 470 },
        { kind: 'runTo', x: 1600 },
        { kind: 'jumpTo', x: 1700 },
        { kind: 'runTo', x: 1760, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
