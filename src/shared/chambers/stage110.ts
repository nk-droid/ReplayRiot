import { LANTERN_SHEPHERD } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The geode's floor (top y). */
const FLOOR = 420;

/**
 * Stage 110 · The Lantern Shepherd (plans/campaign/stages/stage_110.md),
 * the Crystal Caverns' finale. Rules: `lanternShepherd.ts` (the Feral
 * Beam, Kindle, Darkness, search, Bind, Herd Call); lantern crystals and
 * the gloom: `gloom.ts`; ferals: `feral.ts`.
 *
 * - P1 Lamplight: the beam swings west / east every 4 s. Echo 1 Stuns the
 *   Kindle lantern from behind him (✕949) and, once he's bound, his skull
 *   face from in front (✕1081). You light C1 in the dark, then hook his
 *   front antler from the mooring post and keep the knot.
 * - P2 The Watchful Eye: the beam follows your eldest echo. Echo 1 waits
 *   on the perch (over the band) and, once he's bound, strikes the tip
 *   crystal level: its flare. Echo 2 hops across the beam, Stuns the
 *   Kindle lantern from the east (✕1251) and ties his rear antler at the
 *   east post. You light C1 and tie the front antler at the mooring post.
 * - P3 The Flock: echo 1 stands in the beam and turns Feral (the gift).
 *   Echo 2 keeps it Stunned from the mooring post (three Stuns hold it at
 *   853 until the Darkness freezes it), then ties his antler beside it.
 *   You put the lantern out from ✕889 during the swing and fire Resonance
 *   into the dark lantern from ✕1001, then run for the portal.
 *
 * Changes from the doc (the owner's rules and cheese):
 * - **The beam takes the runner too** (same rule for every body): 45 ticks
 *   in the band and you lose the attempt, which is recorded as an echo
 *   that turns Feral exactly there. That is how P3's gift is recorded.
 * - **P2's eye watches your eldest clean echo** (you only when none is
 *   left), not "the runner": a rule that picks out the live runner reads
 *   differently while you record. Order-based, as the Matron's gaze.
 * - **Every knot needs a keeper** (a clean body's hand within 24 px; 4
 *   ticks of grace) or he wrenches it off. Without it you tie and then
 *   shoot the finisher yourself, and every phase loses an echo.
 * - **Bound on one chain he strains away from it** (faces east): the skull
 *   (P1) and the dark lantern (P3) take arrows only from in front, so the
 *   keeper at the post can't finish him.
 * - **P2 needs both antlers tied** (the mooring post and an east post, P2
 *   only): with one tie, you Stun the Kindle and tie, and echo 1 lit C1
 *   and struck the tip: one echo.
 * - The tip crystal sits on the pillar's west face at chest height of the
 *   perch (733, 321), radius 14 (doc: the tip, radius 34): at 34 the
 *   keeper at the post struck it 45°, and a level arrow at the tip hit the
 *   pillar's stone first.
 * - **The pillar hangs to y 356** (doc 340, 64 px clear) and shades the
 *   beam: with the band passing under it, P2's watched beam held the
 *   floor from the perch to 1070 and nobody could cross it in 45 ticks
 *   (the perch-drop, the pillar and the jump cost ≈ 57).
 * - P3's keeper is echo 2, not you: echo 2 is recorded before you, so it
 *   must survive the feral on its own; you take the lantern and Resonance.
 * - Kindles: P1 300 (doc 480), P2 300 (doc 420), P3 480. He searches at
 *   90 px/s (doc 60): you'd idle 3.5 s at the post.
 */
export const STAGE_110: LevelDef = {
  id: 'lantern-shepherd',
  dayLabel: 'Lv 110 • Caverns',
  title: 'The Lantern Shepherd',
  subtitle: 'Put out his light and lead him home.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 12,
  parTimeMs: 45000,
  parMoves: 48,
  rewardRelicId: 'phantom-lantern',
  echoVault: true,
  corruption: true,
  teaches: ['feral-beam'],
  quiver: { stun: 5, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true, tempered: true },
  boss: {
    boss: LANTERN_SHEPHERD,
    x: 1100,
    y: FLOOR,
    height: 210,
    faceLeft: true,
  },
  spawn: spawnOn(66, FLOOR),
  segments: [
    { id: 'p1', title: 'Lamplight', spawn: spawnOn(66, FLOOR), maxClones: 2 },
    {
      id: 'p2',
      title: 'The Watchful Eye',
      spawn: spawnOn(66, FLOOR),
      maxClones: 2,
    },
    { id: 'p3', title: 'The Flock', spawn: spawnOn(66, FLOOR), maxClones: 2 },
  ],
  platforms: [
    block('ls-wall-w', 0, 0, 25, 540),
    block('ls-wall-e', 1895, 0, 25, 540),
    block('ls-floor-a', 25, FLOOR, 1455),
    block('ls-pit', 1480, 460, 80, 80),
    block('ls-floor-b', 1560, FLOOR, 335),
    // The crystal pillar: a stalactite hanging to 64 px above the floor.
    // Bodies pass under it; its tip shades the beam.
    block('ls-pillar', 740, 0, 40, 356),
    ledge('ls-perch', 600, 340, 80),
    block('ls-block-W', 520, 360, 40, 60),
    block('ls-block-E', 1300, 360, 40, 60),
  ],
  posts: [
    { id: 'mooring-post', x: 740, y: FLOOR },
    { id: 'east-post', x: 1050, y: FLOOR },
  ],
  lanterns: [
    { id: 'C1', x: 900, y: 300 },
    { id: 'C2', x: 1660, y: 300 },
    { id: 'C3', x: 300, y: 300 },
    {
      id: 'tip',
      x: 733,
      y: 321,
      activeInPhases: ['p2'],
      flareDamage: true,
    },
  ],
  gloom: [{ x: 25, y: 0, w: 1870, h: 540, activeWhen: 'boss-darkness' }],
  switches: [],
  lasers: [],
  spikes: [{ id: 'ls-spikes', x: 1480, y: 460, width: 80, orientation: 'up' }],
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
    'His beam takes whoever stands in it for ¾ s. Stun the lantern while he Kindles, light the middle crystal, and tie his antler at the mooring post.',
    'The eye watches your eldest echo: keep it on the perch. Tie both antlers, then strike the tip crystal.',
    'In the dark he goes to his flock. Make a feral, keep it Stunned east of the pillar, and bind him beside it.',
  ],
  shepherd: [
    {
      rule: 'Stun his lantern while he Kindles. In the dark, light a crystal by the pillar, tie an antler at the mooring post and keep the knot. Bound, he takes a Stun in the skull, from in front.',
      floorY: FLOOR,
      startX: 1100,
      beam: 'alternate',
      alternateTicks: 240,
      firstDir: -1,
      kindle: { at: 300, every: 720 },
      herd: { first: 300, every: 360 },
      seek: 'light',
      bindPosts: ['mooring-post'],
      finisher: 'skull',
    },
    {
      rule: 'The eye watches your eldest echo. Put the lantern out, lead him to the pillar, and tie both antlers. Bound beside it, strike the tip crystal: its flare burns him.',
      floorY: FLOOR,
      startX: 1100,
      beam: 'watch',
      kindle: { at: 300, every: 600 },
      herd: { first: 300, every: 360 },
      seek: 'light',
      bindPosts: ['mooring-post', 'east-post'],
      ties: 2,
      finisher: 'flare',
      flareLantern: 'tip',
      layer: ['east-post'],
    },
    {
      rule: 'In the dark he walks to his nearest feral. Make one where you want him, tie his antler beside it, and fire Resonance into his dark lantern.',
      floorY: FLOOR,
      startX: 1100,
      beam: 'alternate',
      alternateTicks: 240,
      firstDir: -1,
      kindle: { at: 480, every: 720 },
      herd: { first: 300, every: 360 },
      seek: 'feral',
      bindPosts: ['mooring-post'],
      finisher: 'resonance',
    },
  ],
};

export const STAGE_110_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Lamplight.
    {
      clones: [
        {
          roleLabel: 'Stuns the Kindle lantern, then the bound skull',
          actions: [
            { kind: 'waitUntil', tick: 73 },
            { kind: 'runTo', x: 500 },
            { kind: 'jumpTo', x: 700 },
            { kind: 'runTo', x: 949 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShepherd', until: 'kindle', maxTicks: 120 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 1085 },
            { kind: 'face', dir: -1 },
            { kind: 'waitUntil', tick: 516 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 120 },
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 799 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'dark', maxTicks: 200 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 739 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'arrived', maxTicks: 400 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 120 },
      ],
    },
    // P2 The Watchful Eye.
    {
      clones: [
        {
          roleLabel: 'The eldest: waits on the perch, strikes the tip crystal',
          actions: [
            { kind: 'runTo', x: 500 },
            { kind: 'jumpTo', x: 655 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 520 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 20 },
          ],
        },
        {
          roleLabel: 'Hops the beam, Stuns the lantern, ties the rear antler',
          actions: [
            { kind: 'runTo', x: 500 },
            { kind: 'jumpTo', x: 640 },
            { kind: 'runTo', x: 800 },
            { kind: 'jumpTo', x: 1000 },
            { kind: 'jumpTo', x: 1200 },
            { kind: 'runTo', x: 1251 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForShepherd', until: 'kindle', maxTicks: 200 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 1041 },
            { kind: 'face', dir: -1 },
            { kind: 'waitUntil', tick: 503 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 500 },
        { kind: 'waitUntil', tick: 250 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 799 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 739 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'arrived', maxTicks: 400 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 120 },
      ],
    },
    // P3 The Flock.
    {
      clones: [
        {
          roleLabel: 'The gift: stands in the beam and turns Feral',
          actions: [
            { kind: 'runTo', x: 500 },
            { kind: 'jumpTo', x: 700 },
            { kind: 'runTo', x: 940 },
            { kind: 'wait', ticks: 120 },
          ],
        },
        {
          roleLabel: 'Keeps the feral Stunned from the post, ties the antler',
          actions: [
            { kind: 'runTo', x: 500 },
            { kind: 'jumpTo', x: 700 },
            { kind: 'runTo', x: 742 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 292 },
            { kind: 'fire' },
            { kind: 'waitUntil', tick: 418 },
            { kind: 'fire' },
            { kind: 'waitUntil', tick: 540 },
            { kind: 'fire' },
            { kind: 'waitUntil', tick: 662 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 6 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 170 },
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 600, holdJumpTicks: 5 },
        { kind: 'waitUntil', tick: 418 },
        { kind: 'runTo', x: 889 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'kindle', maxTicks: 100 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1001 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForShepherd', until: 'bound', maxTicks: 300 },
        { kind: 'fire', up: true, arrow: 'resonance' },
        { kind: 'waitForShepherd', until: 'lit', maxTicks: 60 },
        { kind: 'runTo', x: 1270 },
        { kind: 'jumpTo', x: 1380 },
        { kind: 'runTo', x: 1455 },
        { kind: 'jumpTo', x: 1640 },
        { kind: 'runTo', x: 1840 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
