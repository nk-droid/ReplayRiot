import { LANTERN_SHEPHERD, type BossDef, type FeralBeamPower } from '../bosses';
import type { ShepherdPhaseDef } from '../lanternShepherd';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The geode's floor (top y). */
const FLOOR = 420;
/** His home: far enough east that no bind reaches him there. */
const HOME = 1200;
/** The ledge LW (top y) and the pillar ring, level with a hand on it. */
const LW = 300;
const RING = { x: 782, y: 281 };
/** The herding trough: 110 px deep (a feral leaps 106). */
const TR_X = 1180;
const TR_W = 80;
const TR_FLOOR = 530;

/**
 * The Lantern Shepherd, rehearsal remix: his front antler ring rides higher
 * than the rear (one takes a 45° hook from the ledge, the other a level
 * one), and the crown crystal's flare reaches him by the pillar. He still
 * searches at stage 110's 90 px/s.
 */
export const SHEPHERD_REHEARSAL: BossDef & { power: FeralBeamPower } = {
  ...LANTERN_SHEPHERD,
  powerText:
    'The geode is dark and his lantern is the hex: its beam turns echoes Feral. Put it out and he walks blind to the nearest lit crystal. Bind his antlers to the pillar there.',
  power: {
    ...LANTERN_SHEPHERD.power,
    antlers: {
      front: { ahead: 40, up: 170 },
      rear: { ahead: -10, up: 140 },
    },
    flareRange: 260,
  },
};

const PHASE_1: ShepherdPhaseDef = {
  rule: 'The geode stays dark. Stun his lantern while he Kindles and light C1: he walks to it. His antlers take only an echo’s hook: two echoes on the ledge bind both to the pillar ring. Bound, Stun his skull from in front.',
  floorY: FLOOR,
  startX: HOME,
  beam: 'alternate',
  alternateTicks: 240,
  firstDir: -1,
  kindle: { at: 480, every: 720 },
  herd: { first: 300, every: 360 },
  seek: 'light',
  bindPosts: [],
  bindRings: ['pillar-ring'],
  ties: 2,
  antlerLayer: 'echo',
  seals: ['darkness', 'skull'],
  finisher: 'skull',
};

const PHASE_2: ShepherdPhaseDef = {
  rule: 'Let his beam take both echoes Feral, then stand past the trough at his Herd Call: they charge you and fall in. Alone, put out the lantern, lead him to the pillar, bind an antler, and light the crown crystal while the trough plate is held.',
  floorY: FLOOR,
  startX: HOME,
  beam: 'alternate',
  alternateTicks: 180,
  firstDir: -1,
  kindle: { at: 600, every: 600 },
  herd: { first: 480, every: 360 },
  seek: 'light',
  bindPosts: [],
  bindRings: ['pillar-ring'],
  finisher: 'flare',
  flareLantern: 'crown',
  flareRequires: ['tr'],
};

/**
 * Daily 81 · Shepherd's Dark (plans/daily/challenges/daily_081.md), Week 12
 * day 4: the Lantern Shepherd (stage 110) rehearsed in permanent gloom.
 * Rules: `lanternShepherd.ts` plus the remix's per-phase options
 * (`bindRings`, `antlerLayer`, `seals`, `flareRequires`); lantern crystals
 * and the gloom: `gloom.ts`; ferals: `feral.ts`. The gloom zone has no
 * flag, so the cave is always dark (presentation: the client draws his
 * beam, rings, outline and the flock's eyes over it). As in stage 110,
 * ferals sense only what is near or lit while his lantern is out.
 *
 * - Lost Light (2 seals): echo 1 climbs step ST to ledge LW and lights C1
 *   level (503); you Stun the Kindle lantern from ✕989 (521, Darkness) and
 *   he walks from 1200 to C1, arriving under it at 694. His antlers take
 *   only an echo's hook: echo 1 hooks the pillar ring and binds the front
 *   antler to it 45° (704), steps off the ledge, and echo 2 binds the rear
 *   antler level (743). Bound, facing away from the ring, he takes your
 *   Stun in the skull from ✕1121 (780).
 * - Lost Flock (3 seals): both echoes wait west of the band, walk into it
 *   while it faces east and stand there when it swings west: Feral at 425.
 *   You cross in the east swing, jump the trough and the east blocker and
 *   stand at ✕1411. The 480 Herd Call charges them at that spot: they run
 *   off the lip into the trough (578), onto its plate, and can't leap its
 *   110 px. The 600 Kindle faces east: you Stun it from where you stand
 *   (641), cross back, light C1 45° from ✕1051 (775), climb to LW and,
 *   when he arrives (948), bind his rear antler to the pillar ring (959).
 *   From ✕611 you light the crown crystal 45° (1107): its flare, the
 *   trough plate held, defeats him; the flock is purified and you walk out
 *   over the trough and the spike pit (1470).
 *
 * Changes from the doc:
 * - **P1 binds both antlers, and only an echo's hook takes them**
 *   (`ties: 2`, `antlerLayer: 'echo'`). With the doc's one bind the runner
 *   bound the rear antler from the ledge and still Stunned the skull inside
 *   the 240 Bound: one echo cleared P1 (865, tested). Each bind spends its
 *   maker's chain, so two binds take two echoes.
 * - **His home is x 1200** (doc 1100): from 1100, with no crystal lit,
 *   echo 2's bind from the ledge reached his rear antler (link 328 of 360,
 *   tested), so no steering was needed. From 1200 the hook bites but the
 *   bind's second hook runs short. The shot marks move with him (✕989 for
 *   the P1 Kindle, ✕1411 for P2's, ✕1121 for the skull).
 * - **P2's Herd Call is at 480 and its Kindle at 600** (doc 300 and 420):
 *   the runner can only cross the west band while it faces east (180–360),
 *   so nobody stood past the trough by 300; the flock turns in the band's
 *   second west swing (Feral 425, torn 470). The Kindle comes after they
 *   fall: a Stun during the charge puts out the lantern and ends the charge.
 * - **One trough plate of weight 2, feral only** (doc FP1/FP2): the herd
 *   piles against the trough's far wall (both ferals stop at x 1246), so
 *   two side-by-side plates couldn't both be held. Feral only: two clean
 *   echoes walked into the trough left it empty (tested).
 * - The crown takes arrows only in P2 and flares only while the plate is
 *   held (`flareRequires`); with one feral the arrow lights it but breaks
 *   nothing (`shepherd-flare-unheld`, 1107, tested).
 * - **ST is a one-way ledge** (doc stone): stone ST, abutting the
 *   pillar's tip, walled the floor (nobody can hop 60 px under the
 *   pillar: every body stopped at x 766, tested). You stand on it and walk
 *   under it; LW stays a stone slab.
 * - The P1 Bind breaks no seal (`seals`), keeping the doc's 2 + 3 = 5.
 * - He searches at stage 110's 90 px/s (doc 60): at 60 the P2 Darkness
 *   ended (1001) before he reached C1 (tested). He stops under the crystal
 *   (stage 110), so C1 sits at x 940, where the doc has him stop.
 * - No west blocker (doc x 520): his band ends at 690, so it shades
 *   nothing. The spike pit is stage 110's (x 1480–1560).
 * - Left out: the Clarity Salt reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine field), the Chrono
 *   Lance's extra seals, outline-only enemies (they show in lights as in
 *   stage 104; his outline and feral eyes are drawn over the dark), and
 *   new art for the trough and crown (code-drawn).
 */
export const DAILY_081: LevelDef = {
  id: 'daily-081-shepherds-dark',
  dayLabel: 'Daily 81 • Warden Rehearsals II',
  title: 'Shepherd’s Dark',
  subtitle: 'Make your own light. Borrow his flock.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  height: 540,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 40000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: {
    boss: SHEPHERD_REHEARSAL,
    x: HOME,
    y: FLOOR,
    height: 210,
    faceLeft: true,
  },
  spawn: spawnOn(66, FLOOR),
  segments: [
    { id: 'p1', title: 'Lost Light', spawn: spawnOn(66, FLOOR), maxClones: 2 },
    { id: 'p2', title: 'Lost Flock', spawn: spawnOn(66, FLOOR), maxClones: 2 },
  ],
  platforms: [
    block('ls-wall-w', 0, 0, 25, 540),
    block('ls-wall-e', 1895, 0, 25, 540),
    block('sd-floor-w', 25, FLOOR, TR_X - 25),
    block('sd-trough', TR_X, TR_FLOOR, TR_W),
    block('sd-floor-e', TR_X + TR_W, FLOOR, 1480 - TR_X - TR_W),
    block('sd-pit', 1480, 460, 80, 80),
    block('sd-floor-x', 1560, FLOOR, 335),
    // The crystal pillar: a stalactite to the band's top; bodies pass under.
    block('ls-pillar', 740, 0, 40, 340),
    ledge('sd-st', 780, 360, 40),
    block('sd-lw', 820, LW, 80, 20),
    block('sd-block-e', 1300, 360, 40, 60),
  ],
  rings: [{ id: 'pillar-ring', x: RING.x, y: RING.y, mount: 'wall' }],
  lanterns: [
    { id: 'C1', x: 940, y: 290 },
    { id: 'C2', x: 1660, y: 300 },
    { id: 'C3', x: 300, y: 300 },
    { id: 'crown', x: 732, y: 280, activeInPhases: ['p2'], flareDamage: true },
  ],
  gloom: [{ x: 25, y: 0, w: 1870, h: 540 }],
  switches: [
    {
      id: 'tr',
      x: TR_X,
      y: TR_FLOOR,
      width: TR_W,
      color: 'magenta',
      label: 'TR',
      wirePoints: [],
      weight: 2,
      feralOnly: true,
      enemyWeight: 'none',
    },
  ],
  lasers: [],
  spikes: [{ id: 'sd-spikes', x: 1480, y: 460, width: 80, orientation: 'up' }],
  crates: [],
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
    'He walks blind to the nearest lit crystal and stops under it. Light C1, by the pillar, and only C1.',
    'Phase 1: his antlers take only an echo’s hook. Two echoes on the ledge bind both antlers to the pillar ring.',
    'Phase 2: his Herd Call charges the flock at where you stood. Stand past the trough and they fall in, onto its plate.',
  ],
  shepherd: [PHASE_1, PHASE_2],
};

/** Spawn → under the pillar → step ST → ledge LW at centre `x`. */
const toLW = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 800 },
  { kind: 'jump' },
  { kind: 'jumpTo', x },
];

/** East over the trough and the east blocker to the herd mark ✕1411. */
const toHerdMark: WaypointAction[] = [
  { kind: 'runTo', x: 1150 },
  { kind: 'jumpTo', x: 1280 },
  { kind: 'jumpTo', x: 1380 },
  { kind: 'runTo', x: 1411 },
];

/** P2's flock: wait west of the band, walk into it while it faces east. */
const flock = (wait: number, stand: number): WaypointAction[] => [
  { kind: 'runTo', x: wait },
  { kind: 'waitUntil', tick: 185 },
  { kind: 'runTo', x: stand },
  { kind: 'wait', ticks: 300 },
];

export const DAILY_081_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Lost Light.
    {
      clones: [
        {
          roleLabel: 'Lights C1 from the ledge, then binds the front antler',
          actions: [
            { kind: 'waitUntil', tick: 70 },
            ...toLW(860),
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 495 },
            { kind: 'fire' },
            { kind: 'face', dir: -1 },
            { kind: 'waitUntil', tick: 695 },
            { kind: 'chain', action: 'fire', maxTicks: 8 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'bind', up: true, maxTicks: 10 },
            { kind: 'runTo', x: 760 },
            { kind: 'wait', ticks: 60 },
          ],
        },
        {
          roleLabel: 'Binds the rear antler once echo 1 is off the ledge',
          actions: [
            { kind: 'waitUntil', tick: 70 },
            ...toLW(886),
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 695 },
            { kind: 'chain', action: 'fire', maxTicks: 8 },
            { kind: 'waitUntil', tick: 735 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'bind', maxTicks: 10 },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 989 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'kindle', maxTicks: 300 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1121 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForShepherd', until: 'bound', maxTicks: 400 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P2 Lost Flock.
    {
      clones: [
        {
          roleLabel:
            'Stands in the beam and turns Feral (a body for the trough)',
          actions: flock(650, 940),
        },
        {
          roleLabel: 'Stands in the beam and turns Feral (the second body)',
          actions: flock(630, 965),
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 182 },
        ...toHerdMark,
        { kind: 'face', dir: -1 },
        { kind: 'waitForShepherd', until: 'kindle', maxTicks: 600 },
        { kind: 'fire', up: true },
        { kind: 'jumpTo', x: 1290 },
        { kind: 'jumpTo', x: 1150 },
        { kind: 'runTo', x: 1051 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        ...toLW(886),
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'arrived', maxTicks: 600 },
        { kind: 'chain', action: 'fire', maxTicks: 8 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind', maxTicks: 10 },
        { kind: 'runTo', x: 930 },
        { kind: 'runTo', x: 611 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForShepherd', until: 'lit', maxTicks: 60 },
        { kind: 'runTo', x: 1150 },
        { kind: 'jumpTo', x: 1280 },
        { kind: 'jumpTo', x: 1380 },
        { kind: 'runTo', x: 1455 },
        { kind: 'jumpTo', x: 1600 },
        { kind: 'runTo', x: 1840, maxTicks: 400 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
};
