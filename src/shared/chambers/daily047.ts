import { IRONCHAIN_GAOLER } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The casting floor. */
const FLOOR = 420;
/** The gantry he stands on (200 px up: out of every reach). */
const GANTRY = 220;
/** Where a 45° Stun Arrow from the floor meets his keyhole (y 50). */
const WEST_STUD = 609;
const EAST_STUD = 1311;
/** Tie spots: just beyond each post, so the hook flies away from its knot. */
const TIE_A = 624;
const TIE_B = 1336;

/**
 * Daily 47 · Gaoler's Flails (plans/daily/challenges/daily_047.md), Week 7
 * day 5: the Ironchain Gaoler rehearsed on the Gearwork Foundry's gantry.
 * Three ceiling flails keep their own clocks (`gaoler.ts`, rehearsal): a
 * 36-tick wind-up with the zone marked, a 6-tick slam, a 48-tick rest with
 * the ring hookable, a 24-tick retract. A (west) and B (east) every 4 s, C
 * (under him) every 6 s. His padlock opens while every flail its pips name
 * is anchored: A + B, then B + C, then A + B + C. Two posts, and C is out
 * of reach of both: the third anchor is a hold from the brace plate,
 * over-tensioned at once, so it snaps after 1 s.
 *
 * - Echo 1 ties A at post 1 (311), crosses under C while it's up, and
 *   stands on the brace. It holds C from 1150 (snaps 1210) and, reforged,
 *   hooks C again near the end of its rest (1546; snaps 1606).
 * - Echo 2 lives at post 2 and ties B in its rests (369, 1089, 1569).
 * - You shoot lock 1 from the west stud (445), cross under C, shoot lock 2
 *   from the east stud (1173), cross back, tie A yourself (1511) and shoot
 *   the triple lock into the 0.6 s while A, B and C are all down
 *   (1569–1605; it lands at 1583). Then the cell-block door: 1905 (31.8 s).
 *
 * Changes from the doc:
 * - His keyhole is 170 px over his feet (stage 44's figure; its art fixes
 *   it), so on the doc's 200 px gantry it sits at y 50 (doc 120). The 45°
 *   fire studs move with it to x 609 and 1311 (doc 684 / 1236).
 * - Stage 44's free-hand rule (an archer whose own chain is on him can't
 *   open the lock) is off here: the triple lock takes three chains, one
 *   per actor, so whoever shoots it has a chain on him. The doc's runner
 *   ties A and shoots the Phase Break.
 * - An unbraced hold anchors nothing; the rest's end tears it away (the doc
 *   hauls the holder). A braced holder who steps off or jumps lets go.
 * - Hooks are thrown 16 px beyond each post (624, 1336): thrown from on top
 *   of post 2, echo 2's hook bit the post's own knot (tested).
 * - Rings at y 400 (doc 395): the Gaoler's 20 px ring height, level with a
 *   hook thrown at hand height. A ball lies under its ring.
 * - The 4 s stagger is the rehearsal's own (stage 44's is 2 s).
 * - Walls close both ends of the casting floor.
 * - Left out: the Riveted Link reward, the straining-flail and padlock-pip
 *   sprite frames (drawn as shapes), the reach arc around each post (the
 *   kit's held-chain arc stands in) and the haul slide off the brace.
 */
export const DAILY_047: LevelDef = {
  id: 'daily-047-gaolers-flails',
  dayLabel: 'Daily 47 • Warden Rehearsals I',
  title: 'Gaoler’s Flails',
  subtitle: 'Three flails, two posts, one brace.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 30000,
  parMoves: 30,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  boss: {
    boss: IRONCHAIN_GAOLER,
    x: 960,
    y: GANTRY,
    height: 220,
  },
  spawn: spawnOn(80, FLOOR),
  gaoler: [
    {
      rule: 'Three flails, two posts. His padlock opens while every flail its pips name is held down: A + B, then B + C, then all three. C is out of reach of both posts: hold it from the brace plate. A held chain snaps after a second.',
      seals: 3,
      start: { x: 960, y: GANTRY },
      throws: [],
      layer: [],
      rehearsal: {
        flails: [
          {
            pip: 'A',
            zone: [400, 520],
            ring: { x: 460, y: FLOOR - 20 },
            period: 240,
            restAt: 300,
          },
          {
            pip: 'B',
            zone: [1400, 1520],
            ring: { x: 1460, y: FLOOR - 20 },
            period: 240,
            restAt: 360,
          },
          {
            pip: 'C',
            zone: [900, 1020],
            ring: { x: 960, y: FLOOR - 20 },
            period: 360,
            restAt: 420,
          },
        ],
        windupTicks: 36,
        slamTicks: 6,
        restTicks: 48,
        retractTicks: 24,
        locks: [
          ['A', 'B'],
          ['B', 'C'],
          ['A', 'B', 'C'],
        ],
        staggerTicks: 240,
      },
    },
  ],
  platforms: [
    block('gf-wall-w', 0, 0, 25),
    block('gf-floor', 25, FLOOR, 1870),
    block('gf-wall-e', 1895, 0, 25),
    {
      id: 'gf-gantry',
      x: 860,
      y: GANTRY,
      width: 200,
      height: 24,
      style: 'stone',
    },
  ],
  posts: [
    { id: 'post-a', x: 640, y: FLOOR },
    { id: 'post-b', x: 1320, y: FLOOR },
  ],
  braces: [{ id: 'brace-c', x: 1120, y: FLOOR, width: 40 }],
  crates: [],
  spikes: [],
  switches: [],
  lasers: [],
  sentinels: [],
  key: null,
  // The cell-block door: it unlocks when the third lock is shot.
  exit: {
    x: 1800,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Each flail rests 0.8 s after its slam: hook its ring then, and tie it at a post. He rips a tie free after 3 s.',
    'The pips on his padlock name the flails that must be down at once. Shoot his keyhole with a 45° Stun Arrow while they are.',
    'C is out of reach of both posts. Stand on the brace plate and hold it: the chain snaps after a second, so hook it late.',
  ],
};

/**
 * Hooks a resting ring at `from` and ties it at the post. Turning to face
 * `dir` is a tick of walking, so a second tie from the same spot skips it.
 */
const tie = (dir: -1 | 1 | null, from: number): WaypointAction[] => [
  ...(dir === null ? [] : [{ kind: 'face' as const, dir }]),
  { kind: 'waitUntil', tick: from },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
];

/** A 45° Stun Arrow loosed at `tick` facing `dir`. */
const shoot = (dir: -1 | 1, tick: number): WaypointAction[] => [
  { kind: 'face', dir },
  { kind: 'waitUntil', tick: tick - 12 },
  { kind: 'fire', up: true },
];

export const DAILY_047_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties A at post 1, then holds C from the brace twice',
      actions: [
        { kind: 'runTo', x: TIE_A },
        ...tie(-1, 300),
        { kind: 'waitUntil', tick: 495 },
        { kind: 'runTo', x: 1140 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 1140 },
        { kind: 'chain', action: 'fire' },
        { kind: 'waitUntil', tick: 1536 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 4 },
      ],
    },
    {
      roleLabel: 'Ties B at post 2 in three rests',
      actions: [
        { kind: 'runTo', x: TIE_B, maxTicks: 400 },
        ...tie(1, 360),
        ...tie(null, 1080),
        ...tie(null, 1560),
        { kind: 'wait', ticks: 4 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: WEST_STUD },
    ...shoot(1, 392),
    { kind: 'waitUntil', tick: 495 },
    { kind: 'runTo', x: EAST_STUD },
    ...shoot(-1, 1120),
    { kind: 'waitUntil', tick: 1240 },
    { kind: 'runTo', x: TIE_A },
    ...tie(-1, 1500),
    { kind: 'runTo', x: WEST_STUD },
    ...shoot(1, 1530),
    { kind: 'waitUntil', tick: 1610 },
    { kind: 'runTo', x: 1800, maxTicks: 600 },
  ],
};
