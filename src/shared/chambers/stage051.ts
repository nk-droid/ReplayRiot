import { MAGNET_PRIOR } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The belfry floor (every phase). */
const FLOOR = 420;

/**
 * Stage 51 · The Magnet Prior (plans/campaign/stages/stage_051.md), the
 * Storm-Engine Belfry's finale. He breathes in (attract: blue) and out
 * (repel: red) on a tick schedule. Iron obeys him: arrows near his keeper
 * curve in (or are flung away), iron crates slide in (or are flung out),
 * untied chains are torn away; tied chains hold. Rules: `magnetPrior.ts`
 * and `magnetism.ts`.
 * - P1 Curve: echo 1 and you both loose 45° arrows from the marks
 *   (body x ≈ 1046–1146) in the first in-breath; they curve over the grille.
 *   Echo 1's cracks the keeper (seal 1); yours, while it's cracked, breaks
 *   it (seal 2).
 * - P2 Iron Rain: the out-breath runs straight into the in-breath. You
 *   stagger him from x ≈ 1290 as it starts; while he reels, echoes 1 and 2
 *   push the iron crate over his line (x 900) and his breath slams it into
 *   him (2 seals). You hop the crate as it rushes past.
 * - P3 Grounded: echo 1 holds the west plate in its cage; echo 2 ties the
 *   east crate to post PE, then holds the east plate. At the out-breath
 *   (360) copper arcs climb for 0.5 s and his field collapses (390); you
 *   shoot the bare keeper from x ≈ 1223, then hop the east cage to the door.
 *
 * Changes to the doc (owner's rules and cheese):
 * - P1: a stagger breaks one seal but never the last; a second archer's
 *   arrow through the keeper while it's cracked breaks the rest (the
 *   Wraith's coordinated strike). With the doc's "one seal per hit, 240-tick
 *   rim" you alone could break both seals in two in-breaths (no echo
 *   needed) after a 7 s wait. Both shots now land in the first in-breath.
 * - P2: the crate counts only if it crossed his line while he was
 *   staggered (the doc's objective: "stun the keeper, then push"), and the
 *   cycle is neutral 0–119, repel 120–239, attract 240–379 (doc: attract
 *   180–299, repel 360–479). His line is 600 px out (doc 480; the crate
 *   starts at x 840, doc 900) and the arrows' bend is tighter (steer 140
 *   px, doc 240): you can't both shoot and make the second push. With the
 *   doc's timeline you or one echo pushed after shooting (echo 2 not
 *   needed) and you waited 5–6 s. P1's bend stays 240 px / 3° a tick.
 * - P3: copper only shorts a live field: both plates held during a pulse
 *   start 30 ticks of arcs, then he is grounded (doc: at once, any time).
 *   The arcs close "loose an arrow, then step on the plate" (one echo and
 *   you); the live-field rule makes the out-breath always come, so the
 *   untied east crate is thrown into the east cage (it crushes the plate
 *   holder or lies on the plate). Both cages open to the west (doc: the
 *   inner side) so the west crate hits the west cage's wall and the east
 *   crate flies into the east cage. Rod plates count live bodies only.
 * - Body heights: his keeper is 200 px above his feet (P1 feet on the
 *   pulpit at 300, P3 hem at 320 so the keeper is at the doc's y 120).
 * - Left out: the P2 brace plate and quiver rack (no use with a quiver of
 *   4 and pulses tearing chains), Spirit Ink, the silver map fragment.
 */
export const STAGE_051: LevelDef = {
  id: 'magnet-prior',
  dayLabel: 'Lv 51 • Belfry',
  title: 'The Magnet Prior',
  subtitle: 'Iron leans toward him, then flies from him.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 32000,
  parMoves: 40,
  echoVault: false,
  teaches: ['magnetism', 'grounding-rod'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  boss: {
    boss: MAGNET_PRIOR,
    x: 1600,
    y: 300,
    height: 220,
    faceLeft: true,
  },
  rewardRelicId: 'lodestone-heart',
  spawn: spawnOn(660, FLOOR),
  segments: [
    { id: 'curve', title: 'Curve', spawn: spawnOn(660, FLOOR), maxClones: 2 },
    {
      id: 'iron-rain',
      title: 'Iron Rain',
      spawn: spawnOn(560, FLOOR),
      maxClones: 2,
    },
    {
      id: 'grounded',
      title: 'Grounded',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
    },
  ],
  magnetPrior: [
    {
      rule: 'Breathing in, he bends iron arrows into the keeper over his grille. One arrow cracks it; a second archer’s arrow while it’s cracked breaks it.',
      seals: 2,
      phaseBreak: 'coordinated',
      at: { x: 1600, y: 300 },
      cycle: [
        [0, 'neutral'],
        [180, 'attract'],
        [300, 'neutral'],
        [360, 'repel'],
      ],
      cycleTicks: 480,
      shield: 'none',
      exposed: 'attract',
      marks: [[1060, 1160]],
      layer: ['mp-grille', 'mp-pulpit'],
    },
    {
      rule: 'He breathes out, then straight in. Crack his keeper early in the in-breath, and while he reels push the iron crate over his line: his own breath slams it into him.',
      seals: 3,
      phaseBreak: 'takedown',
      takedownSeals: 2,
      at: { x: 1500, y: FLOOR },
      cycle: [
        [0, 'neutral'],
        [120, 'repel'],
        [240, 'attract'],
        [380, 'neutral'],
      ],
      cycleTicks: 480,
      fieldPx: 600,
      steerPx: 140,
      shield: 'notAttract',
      exposed: 'attract',
      marks: [[1220, 1380]],
      layer: ['ic'],
    },
    {
      rule: 'His field fills the hall and his nails guard him. Hold both copper plates while he pulses and his field collapses: shoot the bare keeper. Tie down the iron he would throw.',
      seals: 2,
      phaseBreak: 'arrow',
      at: { x: 960, y: 320 },
      hover: true,
      cycle: [
        [0, 'neutral'],
        [360, 'repel'],
        [480, 'neutral'],
        [510, 'attract'],
      ],
      cycleTicks: 600,
      fieldPx: 2000,
      shield: 'always',
      exposed: 'grounded',
      marks: [
        [654, 708],
        [1214, 1268],
      ],
      groundRods: ['rod-w', 'rod-e'],
      layer: [
        'cage-w-roof',
        'cage-w-wall',
        'cage-e-roof',
        'cage-e-wall',
        'icw',
        'ice',
        'pe',
        'rod-w',
        'rod-e',
      ],
    },
  ],
  platforms: [
    block('mp-floor', 25, FLOOR, 1870),
    // P1: his iron grille (arrows and nails snap on it) and stone pulpit.
    {
      id: 'mp-grille',
      x: 1440,
      y: 140,
      width: 20,
      height: 280,
      style: 'stone',
    },
    {
      id: 'mp-pulpit',
      x: 1520,
      y: 300,
      width: 160,
      height: 120,
      style: 'stone',
    },
    // P3: copper cages over the rods, open to the west.
    {
      id: 'cage-w-roof',
      x: 540,
      y: 340,
      width: 100,
      height: 12,
      style: 'stone',
    },
    {
      id: 'cage-w-wall',
      x: 628,
      y: 352,
      width: 12,
      height: 68,
      style: 'stone',
    },
    {
      id: 'cage-e-roof',
      x: 1320,
      y: 340,
      width: 100,
      height: 12,
      style: 'stone',
    },
    {
      id: 'cage-e-wall',
      x: 1408,
      y: 352,
      width: 12,
      height: 68,
      style: 'stone',
    },
  ],
  crates: [
    // P2: the iron crate, outside his field.
    { id: 'ic', x: 840, y: FLOOR - 40, size: 40, material: 'iron' },
    // P3: the iron he throws.
    { id: 'icw', x: 740, y: FLOOR - 40, size: 40, material: 'iron' },
    { id: 'ice', x: 1160, y: FLOOR - 40, size: 40, material: 'iron' },
  ],
  posts: [{ id: 'pe', x: 1260, y: FLOOR }],
  groundRods: [
    { id: 'rod-w', x: 600, y: FLOOR },
    { id: 'rod-e', x: 1380, y: FLOOR },
  ],
  spikes: [],
  switches: [],
  lasers: [],
  sentinels: [],
  key: null,
  // The belfry door: it unlocks when he is defeated.
  exit: {
    x: 1700,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Blue halo: he breathes in. A 45° arrow from the scuffed marks curves over the grille into his keeper.',
    'One arrow cracks the keeper; a second archer’s arrow while it’s cracked breaks it.',
    'An iron crate must cross his line while he’s staggered: then his in-breath slams it into him.',
    'Hold both copper plates while he pulses and his field collapses. Tie the east crate first, or he throws it into the cage.',
  ],
};

export const STAGE_051_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel:
            'Curves the first arrow over the grille: the keeper cracks',
          actions: [
            { kind: 'runTo', x: 1136, maxTicks: 240 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 168 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1120, maxTicks: 240 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 180 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 90 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Pushes the iron crate over his line while he reels',
          actions: [
            { kind: 'runTo', x: 826, maxTicks: 240 },
            { kind: 'waitUntil', tick: 262 },
            { kind: 'runTo', x: 1100, maxTicks: 24 },
          ],
        },
        {
          roleLabel: 'Second pusher on the iron crate',
          actions: [
            { kind: 'runTo', x: 826, maxTicks: 240 },
            { kind: 'waitUntil', tick: 262 },
            { kind: 'runTo', x: 1100, maxTicks: 24 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 790, maxTicks: 240 },
        { kind: 'jumpTo', x: 940 },
        { kind: 'runTo', x: 1300, maxTicks: 240 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 230 },
        { kind: 'fire', up: true },
        { kind: 'waitUntil', tick: 345 },
        { kind: 'jump' },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Holds the west copper plate in its cage',
          actions: [{ kind: 'runTo', x: 600, maxTicks: 300 }],
        },
        {
          roleLabel:
            'Ties the east crate to the post, then holds the east plate',
          actions: [
            { kind: 'runTo', x: 468, maxTicks: 300 },
            { kind: 'jumpTo', x: 610 },
            { kind: 'jumpTo', x: 870 },
            { kind: 'runTo', x: 1046, maxTicks: 300 },
            { kind: 'jumpTo', x: 1260 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 1380, maxTicks: 120 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 468, maxTicks: 300 },
        { kind: 'jumpTo', x: 610 },
        { kind: 'jumpTo', x: 870 },
        { kind: 'runTo', x: 1046, maxTicks: 300 },
        { kind: 'jumpTo', x: 1241 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 374 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 50 },
        { kind: 'runTo', x: 1290, maxTicks: 60 },
        { kind: 'jumpTo', x: 1440 },
        { kind: 'runTo', x: 1700, maxTicks: 200 },
      ],
    },
  ],
};
