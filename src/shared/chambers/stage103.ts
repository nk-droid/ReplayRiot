import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { rayLaser } from '../prisms';
import { block, ledge } from './build';

/**
 * Stage 103 · Prism Hollow (plans/campaign/stages/stage_103.md). Crystal
 * prisms (`prisms.ts`): a ray laser leaves a prism along its bright spoke;
 * an arrow turns it one spoke clockwise, a chain reel on its collar one
 * spoke toward the reeler.
 *
 * - Echo 1 (the turner) shoots the wild prism P1 from the firing mark:
 *   E → SE. Its beam lifts off the east stack and drops onto the floor
 *   east of P1, sealing the turner in behind it (E1's fixed beam roofs the
 *   west end). It stays there, alive.
 * - Echo 2 (the keeper) runs east before the click, climbs the east stack
 *   once P1 turns and holds `p-crown` on G1.
 * - You run east with the keeper, climb to G1, cross by the step M to G2
 *   and the nub, reel P2's collar twice (E → NE → N: the beam folds into
 *   E2), drop back to G1 and climb R1–R5 to the exit.
 *
 * Changes from the doc:
 * - No martyr. The doc's echo 1 dies to its own third click and its 2 s
 *   short opens the west stack; echoes may not die. Here one click (E → SE)
 *   opens the east stack instead, and the turner is needed because P1's SE
 *   beam and E1's fixed segment wall it into the west end once it shoots:
 *   whoever turns P1 can't follow. The keeper and you wait east of the SE
 *   beam's foot (x ≥ 365) for the click.
 * - A frost-glass pane on P1's east arm (`ph-shield`, x 258–268, y 884–962)
 *   snaps any arrow from the east (light passes glass): from the doc's SE
 *   floor spot (x 327) the keeper could turn P1 itself and step out of the
 *   SE beam before it lit. The only line to P1 is the SW firing mark.
 * - The west stack is gone (E1 roofs it for good) and the runner reaches G2
 *   from G1 by a step M (x 440–520, y 550). Back from the nub you walk off
 *   G2 onto M: E2's beam is a wall at x 480 down to y 380, so a jump east
 *   from G2 or the nub crosses it at head height.
 * - R4 moved 40 px west (x 720–820) and G3 starts at x 800 (doc 760–860,
 *   720–935): R4 sat under G3 with 100 px headroom, so every jump to R5
 *   bonked its head on G3.
 * - The Eye niche is one ledge x 25–260 at y 266 (doc x 25–140, y 260), the
 *   gold at (80, 246): the doc's two-pump swing from `rg-eye` tops out
 *   ~30 px under the niche. Now you hook the ring 45° from the nub, reel up
 *   under it and let go onto the niche's east end (a jump from the nub
 *   tops out at y 274). `prisms.test.ts` proves it.
 * - The quiver is the region's (Stun 5, Resonance 2, Anchor 2).
 * - Measured 16.5 s against the doc's 16 s par, so par is 18 s (1.1×). Two
 *   45° reels from G2's east end skip the nub and clear in 15.0 s.
 */
export const STAGE_103: LevelDef = {
  id: 'prism-hollow',
  dayLabel: 'Lv 103 • Caverns',
  title: 'Prism Hollow',
  subtitle: 'Arrows turn prisms clockwise. Chains turn them toward you.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 18000,
  parMoves: 34,
  teaches: ['crystal-prism'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: { x: 60, y: 982 },
  platforms: [
    block('ph-wl', 0, 0, 25, 1080),
    block('ph-wr', 935, 0, 25, 1080),
    block('ph-roof', 25, 0, 910, 25),
    block('ph-floor', 25, 1020, 910, 60),
    // Screen 2 (lower): P1's glass shield and the east stack.
    {
      id: 'ph-shield',
      x: 258,
      y: 884,
      width: 10,
      height: 78,
      style: 'glass',
    },
    ledge('ph-r0a', 840, 940, 95),
    ledge('ph-r0b', 840, 860, 95),
    ledge('ph-r0c', 840, 780, 95),
    ledge('ph-r0d', 840, 700, 95),
    ledge('ph-g1', 560, 640, 375),
    // Screen 1 (upper): the step, the west gallery, the nub, the climb.
    ledge('ph-m', 440, 550, 80),
    ledge('ph-g2', 25, 460, 375),
    ledge('ph-nub', 340, 380, 60),
    ledge('ph-r1', 600, 560, 100),
    ledge('ph-r2', 760, 480, 100),
    ledge('ph-r3', 600, 400, 100),
    ledge('ph-r4', 720, 320, 100),
    ledge('ph-r5', 600, 250, 100),
    block('ph-g3', 800, 180, 135, 40),
    // The Eye niche (secret).
    ledge('ph-eye', 25, 266, 235),
  ],
  switches: [
    {
      id: 'p-crown',
      x: 680,
      y: 640,
      width: 80,
      color: 'amber',
      label: 'Crown',
      wirePoints: [
        { x: 720, y: 640 },
        { x: 920, y: 640 },
        { x: 920, y: 200 },
        { x: 874, y: 200 },
      ],
    },
  ],
  lasers: [
    rayLaser('lz-hollow', 25, 900, 0),
    rayLaser('lz-crown', 480, 25, 90),
  ],
  prisms: [
    { id: 'pr-wild', x: 240, y: 900, angle: 0, hookable: false },
    {
      id: 'pr-crown',
      x: 480,
      y: 380,
      angle: 0,
      hookable: true,
      collar: { x: 480, y: 360 },
    },
  ],
  rings: [{ id: 'rg-eye', x: 240, y: 220 }],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 80, y: 246 },
  exit: {
    x: 840,
    y: 180,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-crown'],
    requiresKey: false,
  },
  hints: [
    'A prism sends the beam where its bright spoke points. Each arrow turns it one spoke clockwise.',
    'Whoever turns the wild prism is walled in behind its beam. Wait east of it and let an echo shoot.',
    'Arrows would swing the crown prism onto the plate. Chains pull a prism’s collar toward you.',
  ],
};

/** East of the SE beam's foot, waiting for the turner's click. */
const WAIT_X = 400;

/** From the floor up the east stack to G1. */
const EAST_STACK: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 890 },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
];

export const STAGE_103_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Turns the wild prism E → SE from the firing mark',
      actions: [
        { kind: 'runTo', x: 139 },
        { kind: 'waitUntil', tick: 70 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForPrism', id: 'pr-wild', angle: 45 },
        { kind: 'runTo', x: 74 },
      ],
    },
    {
      roleLabel:
        'Climbs the east stack once P1 turns and holds the Crown plate',
      actions: [
        { kind: 'runTo', x: WAIT_X },
        { kind: 'waitForPrism', id: 'pr-wild', angle: 45 },
        ...EAST_STACK,
        { kind: 'runTo', x: 720 },
        { kind: 'wait', ticks: 4 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: WAIT_X + 40 },
    { kind: 'waitForPrism', id: 'pr-wild', angle: 45 },
    ...EAST_STACK,
    { kind: 'runTo', x: 760 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'runTo', x: 576 },
    { kind: 'jumpTo', x: 480 },
    { kind: 'jumpTo', x: 386 },
    { kind: 'jump' },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 2 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 2 },
    // Back down to G2 (east of the nub, E2's beam hangs to y 380).
    { kind: 'runTo', x: 320 },
    { kind: 'runTo', x: 470 },
    { kind: 'jumpTo', x: 650 },
    { kind: 'jumpTo', x: 810 },
    { kind: 'jumpTo', x: 650 },
    { kind: 'jumpTo', x: 750 },
    { kind: 'jumpTo', x: 650 },
    { kind: 'runTo', x: 690 },
    { kind: 'jumpTo', x: 850 },
    { kind: 'runTo', x: 874 },
  ],
};
