import { GRAVEBOUND_BISHOP } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The nave floor (every phase). */
const FLOOR = 720;

/**
 * Stage 66 · The Gravebound Bishop (plans/campaign/stages/stage_066.md),
 * the Phantom Catacombs' finale. Rules: `graveboundBishop.ts`.
 *
 * He blesses the still: his censer slams beside the stillest body, you
 * included (the slab nearest it, or 160 px ahead of him in P3), and rests
 * there in Loop smoke, its brass ring hookable. Tie a chain to the ring and
 * he is pinned: his face turns away from the pin, gold while his blessed
 * one stays still, and a Stun Arrow from the far side breaks the phase.
 * - P1 Low Mass (2 seals): echo 1 perches on pew-W0 and stops (the bait).
 *   You keep moving (over the west stair and balcony) so the bait stays
 *   the stillest. He glides to slab W, slams at 210 and rests. You pin the
 *   censer from post W1 (180 px), run past it onto pew-W and shoot level.
 * - P2 Thurible Arc (2 seals): a 400 px pendulum. Echo 1 stands on pew-W
 *   at ring-W, hooks the censer at the left apex pause (251), ties it to
 *   ring-W and steps back along the pew before the apex puff Loops it (a
 *   lingering pinner re-presses CHAIN at the ring and unties its own pin).
 *   You wait out the sweep at x 790, cross in its gap onto pew-E and shoot
 *   level.
 * - P3 The Fallen Bishop (2 seals): upright, he walks to the stillest body
 *   with the censer orbiting him. Echo 1 perches on pew-W0 again; his
 *   Sanctus slams 160 px ahead of him and rests. You come over the west
 *   balcony (still after the bait) and pin it from W1; echo 2
 *   crosses once the orbit stops and looses a 45° arrow from the rosette.
 *   Then up the east stair to the portal on balc-E.
 *
 * Changes from the doc (the owner's rules and cheese):
 * - **Bound (P2–P3):** an arrow from anyone whose chain is on the censer
 *   snaps (the stage 58 rule). Without it you could pin and then shoot
 *   alone: in P2 from the floor east of his face (a 45° or a jump-shot,
 *   the pendulum stops while pinned), and in P3 by sprinting to the
 *   rosette (the doc's own "echo 2 optional"). P1 keeps the doc's runner
 *   pin-and-shoot (one echo).
 * - **You can be blessed:** stillness counts every body (doc: echoes only),
 *   so a recorded bait sees the same Low Mass as its replay. Ties go to
 *   the older body (you are the newest); with nobody still he swipes at the
 *   least still body (ties: the newest, so a moving runner, as in the doc).
 * - **His blessing holds:** the face glows only while his blessed one
 *   stays still, and the rest ends early if it stirs before the pin
 *   (drawing a bow or holding a chain out stirs it too). Otherwise the
 *   bait (an echo, or you) could step off its perch or shoot without
 *   moving and do a second job, and P3 needed one echo.
 * - P3 walks at 120 px/s and rises in 30 ticks (doc 60 px/s, 60): at the
 *   doc's pace everyone stood ~6 s waiting for him to arrive.
 * - P2's pendulum runs 50 ticks later (first apex 110, left pause 251;
 *   doc 60 / 201). From the west spawn a pinner reaches ring-W at ~157, so
 *   with a 201 pause its Loop window began with its walk onto the pew: a
 *   lingering pinner wandered off and the pin held. Now it stands at the
 *   ring for 1.5 s first, and lingering unties the pin (tested).
 * - P2's pinner is the echo and you shoot (the doc's echo variant, which
 *   shows the smoke's lesson). The doc's main plan (you pin, an echo
 *   shoots from pew-E) also clears.
 * - The hanging figure is 236 px (doc 260): its art is ~480 px, and 260
 *   would be upscaled.
 * - Left out: the bell after his defeat, the Spirit Ink and silver map
 *   fragment, Tidebreaker Harpoon / Warden's Shackle / Stillwater /
 *   Purifier's Bell / Hushing Arrow, and the enraged taunt.
 */
export const STAGE_066: LevelDef = {
  id: 'gravebound-bishop',
  dayLabel: 'Lv 66 • Catacombs',
  title: 'The Gravebound Bishop',
  subtitle: 'He blesses the still. Pin his censer.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  height: 810,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 32000,
  parMoves: 44,
  // No paradox snags (`corruption` unset): the Bishop's smoke and loops
  // move the echoes, and the doc keeps snags out of the arena.
  echoVault: true,
  teaches: ['blessed-still', 'censer-pin', 'loop-smoke'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  // Hanging, his ~480 px figure is drawn 236 px tall (≈ 0.49×).
  boss: {
    boss: GRAVEBOUND_BISHOP,
    x: 960,
    y: 380,
    height: 236,
  },
  spawn: spawnOn(80, FLOOR),
  segments: [
    {
      id: 'low-mass',
      title: 'Low Mass',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
    {
      id: 'thurible-arc',
      title: 'Thurible Arc',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
    {
      id: 'fallen-bishop',
      title: 'The Fallen Bishop',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
  ],
  bishop: [
    {
      mode: 'low-mass',
      rule: 'He censes the slab nearest whoever has stood still longest (you too) and rests his censer there. Tie its brass ring to a post: his face turns away from the pin. Shoot it from the other side.',
      seals: 2,
      tetherTicks: 150,
      bound: false,
      floorY: FLOOR,
      startX: 960,
      opening: 60,
      cycleTicks: 480,
      glide: 90,
      rail: { x0: 240, x1: 1680, y: 40 },
      slabs: [560, 1360],
      highFaceY: 340,
      pinnedFaceY: 620,
    },
    {
      mode: 'pendulum',
      rule: 'His censer swings across the nave and pauses at each end in Loop smoke. Pin it there from a pew ring, then shoot from the other pew: whoever’s chain holds it can’t shoot.',
      seals: 2,
      tetherTicks: 150,
      bound: true,
      floorY: FLOOR,
      pivot: { x: 960, y: 280 },
      length: 400,
      amplitudeDeg: 31.5,
      apexPause: 30,
      firstApex: 1,
      firstApexTick: 110,
      swingTicks: 111,
      puff: { radius: 80, ttl: 300 },
      floorSweepY: 660,
      face: { x: 960, y: 320 },
      pinnedFace: { west: { x: 900, y: 621 }, east: { x: 1020, y: 621 } },
    },
    {
      mode: 'walker',
      rule: 'He walks to whoever has stood still longest with his censer circling him, then slams it 160 px ahead. Keep his blessed one still, pin the censer, and shoot from the far side.',
      seals: 2,
      tetherTicks: 180,
      bound: true,
      floorY: FLOOR,
      startX: 960,
      opening: 30,
      walkPxPerTick: 2,
      orbit: { radius: 140, height: 30, periodTicks: 120 },
      annulus: { inner: 100, outer: 180, h: 60, fadeTicks: 30 },
      sanctusRange: 200,
      slamAhead: 160,
      faceUp: 180,
    },
  ],
  platforms: [
    block('gb-wall-w', 0, 0, 25, 810),
    block('gb-wall-e', 1895, 0, 25, 810),
    block('gb-floor', 25, FLOOR, 1870, 90),
    // Outer pews (bait perches) and inner pews (shooting pews), 80 px up.
    ledge('pew-W0', 400, 640, 80),
    ledge('pew-W', 600, 640, 100),
    ledge('pew-E', 1220, 640, 100),
    ledge('pew-E0', 1440, 640, 80),
    // Stairs up to the choir balconies.
    ledge('stair-W', 200, 640, 80),
    ledge('stair-E', 1640, 640, 80),
    ledge('balc-W', 120, 560, 240),
    ledge('balc-E', 1560, 560, 335),
  ],
  posts: [
    { id: 'W1', x: 380, y: FLOOR },
    { id: 'W2', x: 740, y: FLOOR },
    { id: 'E1', x: 1180, y: FLOOR },
    { id: 'E2', x: 1540, y: FLOOR },
  ],
  // Brass rings on the inner pews' pillars (P2 tie-off points).
  rings: [
    { id: 'ring-W', x: 700, y: 620 },
    { id: 'ring-E', x: 1220, y: 620 },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The exit portal on the east balcony opens when the last seal breaks.
  exit: {
    x: 1820,
    y: 560,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'He blesses the still: whoever stops first, you included, is where his censer lands. Keep moving yourself; a perched echo is safe from the slam.',
    'Tie the resting censer’s ring to a post or ring: his face turns away from your pin. Shoot it from the other side.',
    'His smoke Loops an echo that stays a second: a tying echo that lingers will untie its own pin. Tie and step out.',
    'From the Arc on, whoever’s chain holds the censer can’t shoot him.',
  ],
};

/** Spawn to post W1 the long way, landing ~163 (after the bait settles). */
const westBalcony: WaypointAction[] = [
  { kind: 'runTo', x: 205 },
  { kind: 'jumpTo', x: 250 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'runTo', x: 400 },
  { kind: 'runTo', x: 380 },
];

export const STAGE_066_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Perches on pew-W0 and stays still: his blessed one',
          actions: [
            { kind: 'runTo', x: 380 },
            { kind: 'jumpTo', x: 444 },
          ],
        },
      ],
      finalPlayer: [
        // Over the west stair and balcony: still only after the bait is.
        ...westBalcony,
        { kind: 'face', dir: 1 },
        { kind: 'waitForBishop', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 580 },
        { kind: 'jumpTo', x: 690 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForBishop', until: 'exposed' },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel:
            'Hooks the censer at the left apex, ties it to ring-W and walks off before the smoke Loops it',
          actions: [
            { kind: 'runTo', x: 580 },
            { kind: 'jumpTo', x: 690 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForBishop', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 630 },
          ],
        },
      ],
      finalPlayer: [
        // Wait for the censer to swing out of the floor's sweep, then cross.
        { kind: 'runTo', x: 790 },
        { kind: 'waitUntil', tick: 218 },
        { kind: 'runTo', x: 1180 },
        { kind: 'jumpTo', x: 1250 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForBishop', until: 'exposed' },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Perches on pew-W0 and stays still: he walks to it',
          actions: [
            { kind: 'runTo', x: 380 },
            { kind: 'jumpTo', x: 444 },
          ],
        },
        {
          roleLabel:
            'Waits out the orbit, crosses behind the Sanctus and looses 45° from the rosette',
          actions: [
            { kind: 'wait', ticks: 40 },
            { kind: 'runTo', x: 420 },
            { kind: 'waitForBishop', until: 'telegraph' },
            { kind: 'runTo', x: 815 },
            { kind: 'face', dir: -1 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        // Over the west stair and balcony: still only after the bait is.
        ...westBalcony,
        { kind: 'face', dir: 1 },
        { kind: 'waitForBishop', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1600, maxTicks: 400 },
        { kind: 'jumpTo', x: 1680 },
        { kind: 'jumpTo', x: 1760 },
        { kind: 'runTo', x: 1815, maxTicks: 120 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
