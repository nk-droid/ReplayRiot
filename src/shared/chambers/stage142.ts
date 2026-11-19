import { PARADOX_SEER } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The floor's top y, the fate walk's and the two dial ledges'. */
const FLOOR = 440;
const WALK = 360;
const LEDGE = 280;

/**
 * Stage 142 · The Paradox Seer (plans/campaign/stages/stage_142.md), the
 * Eclipse Gate's finale. Rules: `paradoxSeer.ts` (prophecy, broken
 * prophecy, the self-fulfilling strike, hindsight, the tail ring); snags:
 * `strains.ts`; Stall as stone: `corruption.ts`; levers: `fields.ts`.
 *
 * - P1 Foretold: echo 1 walks east and the gate (the lever, shot west)
 *   stops it short of its mark: a drift break, both dials (echo 2's
 *   arrow from the walk takes the heart, yours from lg-l the crown). It
 *   stalls against the gate; echo 2 then walks into its stone back and
 *   stalls before its own strike: the snag break, the crown for 2.
 * - P2 Fated: both echoes walk east a step apart; the gate stops both
 *   before one strike: the double paradox, the crown for 2. Your
 *   Resonance Arrow from the floor wakes the nearer one: it presses on
 *   off its path and breaks its next prophecy: both dials.
 * - P3 Paradox: she drifts along the fate walk. Echo 1 waits on the walk
 *   where she will be when its lance falls: she strikes herself. Echo 2,
 *   a step behind, is stopped by the gate closed between the two: its
 *   prophecy breaks at the same strike, both dials. Then out east.
 *
 * Changes from the doc (the owner's rules, the engine, cheese):
 * - **Echoes don't block echoes** in the engine (a newer one stands on an
 *   older one, never bumps it), but a stalled echo is stone: P1's pile-up
 *   is into echo 1's stalled back (as the doc has it); P2's two echoes are
 *   both stopped by the gate itself.
 * - **The self-struck echo is spared** (doc: struck too): no echo dies in
 *   the intended solution. She never reads it again.
 * - **She never reads an echo that proved her wrong** until it's purified
 *   (new): otherwise one echo, freed and re-timed, broke two prophecies.
 * - **No Resonance in P1 and P3** (doc: the full quiver): a purified echo
 *   is readable again, and one echo did each of those phases.
 * - **The gate fills only the space under the walk** (y 384–440; doc: y
 *   300–440 "under the fate walk, blocking only the floor").
 * - **The self-fulfilling strike needs the prophecy to hold** (doc: any
 *   mark inside her): a displaced echo with its mark on her path was both
 *   the Break and an ordinary break at once.
 * - The lever is shot from west of the iron crate (it stops level arrows).
 * - P1's heart dial is echo 2's job (doc: yours), so it doesn't stand
 *   3.8 s at the spawn; P2's Resonance Arrow is shot from the floor (a
 *   level shot from the walk passes over floor echoes); P3's crown is
 *   shot from lg-r facing west (you reach it as she turns back).
 * - No gold fragment (boss stage), no Spirit Ink / map fragment reward.
 */
export const STAGE_142: LevelDef = {
  id: 'paradox-seer',
  dayLabel: 'Lv 142 • Eclipse Gate',
  title: 'The Paradox Seer',
  subtitle: 'She reads your echoes. Make them lie.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 40000,
  parMoves: 65,
  echoVault: true,
  corruption: true,
  teaches: ['prophecy', 'broken-prophecy'],
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: { boss: PARADOX_SEER, x: 960, y: 400, height: 190 },
  spawn: spawnOn(80, FLOOR),
  segments: [
    { id: 'p1', title: 'Foretold', spawn: spawnOn(80, FLOOR), maxClones: 2 },
    { id: 'p2', title: 'Fated', spawn: spawnOn(80, FLOOR), maxClones: 2 },
    { id: 'p3', title: 'Paradox', spawn: spawnOn(80, FLOOR), maxClones: 2 },
  ],
  platforms: [
    block('eg-wall-w', 0, 0, 20),
    block('eg-wall-e', 1900, 0, 20),
    block('eg-floor', 20, FLOOR, 1880),
    ledge('fate-walk', 600, WALK, 720),
    block('lg-l', 560, LEDGE, 160, 40),
    block('lg-r', 1200, LEDGE, 160, 40),
    {
      id: 'gate-a',
      x: 1040,
      y: WALK + 24,
      width: 40,
      height: FLOOR - WALK - 24,
      style: 'bridge',
      controlledBySwitchId: 'lv-a',
      behavior: 'extend',
    },
  ],
  levers: [{ id: 'lv-a', x: 40, y: FLOOR, state: 'left', targets: ['gate-a'] }],
  posts: [
    { id: 'post-l', x: 860, y: FLOOR },
    { id: 'post-r', x: 1060, y: FLOOR },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'ic-1', x: 520, y: 400, size: 40, material: 'iron' }],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'She strikes where your echoes’ recordings say they’ll be. Shoot the lever west to close the gate in front of an echo: it arrives somewhere else. Stall her next target before its strike for the Break.',
    'She reads both echoes now. Stop both before one strike. A Resonance Arrow wakes a stalled echo late and wrong.',
    'She drifts along the fate walk. Record an echo standing where she will be when its lance falls, and close the gate behind it in front of the other.',
  ],
  seer: [
    {
      rule: 'Every 5 s she marks where your nearest echo’s recording will be in 2 s, then strikes there. Make it arrive somewhere else (close the gate in front of it) and her dials open. An echo stalled before her strike is the Break.',
      cycleTicks: 300,
      markAt: 36,
      lookahead: 120,
      targets: 'nearest',
      breakHit: 'snag-break',
      // No Resonance: a woken echo is read again, and one did the phase.
      quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
    },
    {
      rule: 'She marks both echoes now. Break both prophecies at the same strike (a double paradox) for the Break; a Resonance Arrow wakes a stalled echo late, and its next prophecy is wrong.',
      cycleTicks: 360,
      markAt: 36,
      lookahead: 120,
      targets: 'all',
      breakHit: 'double-paradox',
    },
    {
      rule: 'She drifts along her fate line and reads 3 s ahead. Record an echo standing where she will be when its lance falls: she foresees herself and strikes herself. Any broken prophecy opens her dials.',
      cycleTicks: 360,
      markAt: 36,
      lookahead: 180,
      targets: 'all',
      path: { x1: 600, x2: 1320, pxPerTick: 2 },
      breakHit: 'self-strike',
      // No Resonance: a woken echo is read again, and one did the phase.
      quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
    },
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** East from the spawn over the iron crate, on along the floor to x. */
const walkEast = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 470 },
  { kind: 'jumpTo', x: 640, holdJumpTicks: 6 },
  { kind: 'runTo', x },
];

/** From the floor west of the crate: over it and up onto the walk at x. */
const upToWalk = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 470 },
  { kind: 'jumpTo', x: 640, holdJumpTicks: 6 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x },
];

/** From the walk up onto lg-l (from its east end), at x. */
const upLeft = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 746 },
  { kind: 'jumpTo', x },
];

export const STAGE_142_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Foretold.
    {
      clones: [
        {
          roleLabel: 'First target: stopped short by the gate, then the wall',
          actions: [...walkEast(1300)],
        },
        {
          roleLabel:
            'Heart dial from the walk, then walks into the first and stalls',
          actions: [
            wait(40),
            ...upToWalk(880),
            { kind: 'face', dir: 1 },
            wait(282),
            { kind: 'fire' },
            { kind: 'runTo', x: 585 },
            ...walkEast(1500).slice(2),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 400 },
        { kind: 'face', dir: -1 },
        wait(150),
        { kind: 'fire' },
        ...upToWalk(760),
        ...upLeft(700),
        { kind: 'face', dir: 1 },
        { kind: 'waitForSeer', until: 'crown', maxTicks: 120 },
        { kind: 'fire' },
        // Out of her hindsight lance and back.
        wait(330),
        { kind: 'runTo', x: 640 },
        wait(420),
        { kind: 'runTo', x: 700 },
        { kind: 'face', dir: 1 },
        wait(560),
        { kind: 'waitForSeer', until: 'crown', maxTicks: 60 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    // P2 Fated.
    {
      clones: [
        {
          roleLabel:
            'First half of the double paradox; woken late, wrong again',
          actions: [...walkEast(1400)],
        },
        {
          roleLabel: 'Second half: a step behind, stopped at the same gate',
          actions: [wait(20), ...walkEast(1400)],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 400 },
        { kind: 'face', dir: -1 },
        wait(150),
        { kind: 'fire' },
        ...upToWalk(760),
        ...upLeft(700),
        { kind: 'face', dir: 1 },
        { kind: 'waitForSeer', until: 'crown', maxTicks: 200 },
        { kind: 'fire' },
        { kind: 'runTo', x: 540 },
        { kind: 'runTo', x: 800 },
        { kind: 'face', dir: 1 },
        wait(470),
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'jumpTo', x: 880 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSeer', until: 'heart', maxTicks: 300 },
        { kind: 'fire' },
        ...upLeft(700),
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    // P3 Paradox.
    {
      clones: [
        {
          roleLabel: 'Stands where she will be: she strikes herself',
          actions: [
            ...walkEast(1215),
            { kind: 'jumpTo', x: 1272 },
            { kind: 'runTo', x: 1272 },
          ],
        },
        {
          roleLabel: 'A step behind: the gate stops it, a broken prophecy',
          actions: [wait(60), ...walkEast(1250)],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 500 },
        { kind: 'face', dir: -1 },
        wait(222),
        { kind: 'fire' },
        { kind: 'jumpTo', x: 640, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1100 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSeer', until: 'heart', maxTicks: 60 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1176 },
        { kind: 'jumpTo', x: 1226 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'waitForSeer', until: 'act', maxTicks: 60 },
        { kind: 'runTo', x: 1390, maxTicks: 60 },
        { kind: 'runTo', x: 1840, maxTicks: 300 },
      ],
    },
  ],
};
