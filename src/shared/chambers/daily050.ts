import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The harbor's three levels. */
const LOW = 460;
const MID = 340;
const HIGH = 220;

/** Tide holds (ticks): low, mid (rising), high, mid (falling). */
const HOLD_LOW = 420;
const HOLD_MID = 120;
const HOLD_HIGH = 240;
const MOVE = 120;

/** The gate's wires run along the harbor's ceiling to its top. */
const GATE_X = 1650;
const wire = (fromX: number, fromY: number, railY: number) => [
  { x: fromX, y: fromY },
  { x: fromX, y: railY },
  { x: GATE_X, y: railY },
  { x: GATE_X, y: 40 },
];

/**
 * Daily 50 · Buoyancy (plans/daily/challenges/daily_050.md), Week 8 day 1.
 * A flooded counting-hall whose tide steps between three held levels
 * (`TideDef.steps`): LOW 460 for 7 s, MID 340 for 2 s, HIGH 220 for 4 s,
 * MID again, 2 s moves between (a 23 s cycle). Each level opens one door:
 * the cave crate W2 leaves its cave only at MID (it floats under the sill
 * at LOW and is pinned under the roof behind the lip at HIGH); W1 is flush
 * with the pier only at HIGH; a raft reaches the exit stair only at HIGH.
 * The gate on the stair needs all three plates at once: P-deep (seabed),
 * P-mid (pillar cap) and P-high (pier cap), which takes two.
 *
 * - Echo A walks the seabed to the pillar at low water, swims up at mid,
 *   lands on P-mid (605) and cuts the iron crate's rope with a 45° arrow
 *   (658): the crate sinks onto P-deep (713).
 * - Echo B treads water beside the pier while the flood comes up, steps
 *   onto it (766), destroys the rift mote sweeping the pier with a
 *   Resonance Arrow (768: untouched it stalls B mid-reel), hooks W1 and
 *   reels: at high water it slides flush onto the pier beside B, and
 *   W1 + B hold P-high (807).
 * - You walk the seabed under the caps and crawl under the cave's back
 *   wall at low water, swim out of the cave as the tide reaches mid, stand
 *   on the shoal and hook W2 through the cave mouth: it slides out over
 *   the sill under the lip. Climb on, ride it up to high water and, once
 *   the gate lifts, jump to the stair (872, 14.5 s).
 *
 * Changes from the doc:
 * - P-high needs two bodies (W1 and the echo who reeled it, which the
 *   doc's echo 2 already stands beside). With the doc's one-body plate one
 *   echo cleared the room (tested, 2224 ticks): mote, W1 and P-mid in the
 *   first high tide, the rope from the pillar, and you jump at the second
 *   high tide on the W2 you pulled out at the first mid. Now the plates
 *   take four weights (iron, W1, two bodies) and you're on the raft.
 * - The tide is stepped and its low hold is 7 s (doc: 4 s; 20 s cycle).
 *   The doc's runner reaches the cave mouth at 5.5 s, 1420 px from the
 *   spawn; walking the seabed at 153 px/s takes 7.8 s.
 * - The pier and pillar are stone caps on open frames (stage 81's pile):
 *   as the doc's solid pillars they walled the seabed, and nobody reached
 *   the cave before high tide. The cave's back wall stops 40 px over the
 *   seabed: a walker crawls under at low water, a floating crate (bottom
 *   480 at its lowest) never does.
 * - The back wall rises to the sky: the harbor's halves meet only through
 *   the cave. W1 can't float east to be the raft, and the rope can't be
 *   cut from the raft (only from the west).
 * - The shoal is at y 370 (doc 400): you hook W2 standing on it at mid
 *   tide. A swimmer's hand is above the lip (the hook clanks on it) and
 *   from the doc's shoal it passes under W2. W2 is reeled out, not pushed
 *   (a swimmer can't push a floating crate without climbing it).
 * - The mote sweeps x 440–1000 (doc 560–1000) and is phased to cross the
 *   pier as the flood reaches it: at the doc's 560 turn it never touched
 *   an echo on the pier. Echo A reaches P-mid at mid tide, under its path.
 * - Left out: the painted tide rings, the gate's plate lamps (wires run to
 *   it instead), the crate-grind feedback and the Riveted Link reward.
 */
export const DAILY_050: LevelDef = {
  id: 'daily-050-buoyancy',
  dayLabel: 'Daily 23 • Deep Water',
  title: 'Buoyancy',
  subtitle: 'Three tides, three doors.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 15000,
  parMoves: 24,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(80, 420),
  platforms: [
    block('bu-wall-w', 0, 0, 25),
    block('bu-shore', 25, 420, 335),
    block('bu-seabed', 360, 520, 1535, 20),
    // Stone caps on open frames: swimmers and walkers pass under them.
    block('bu-pier', 480, 240, 80, 40),
    block('bu-pillar', 760, 360, 80, 40),
    block('bu-cave-roof', 1360, 240, 140, 40),
    // The cave's back wall runs up to the sky: the harbor's two halves
    // meet only through the cave. A 40 px crawl under it: a walker on the
    // seabed fits, a crate floating at low water (bottom 480) doesn't.
    block('bu-cave-back', 1340, 0, 20, 480),
    block('bu-lip', 1480, 280, 20, 35),
    block('bu-sill', 1480, 400, 20, 120),
    // The shoal: at mid tide, standing on it puts your hook between the
    // lip and the cave crate's bottom.
    block('bu-shoal', 1500, 370, 140, 150),
    block('bu-stair', 1640, 140, 255, 380),
    block('bu-wall-e', 1895, 0, 25),
    {
      id: 'gate-ex',
      x: 1640,
      y: 40,
      width: 20,
      height: 100,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-high',
      controlledBySwitchIds: ['p-high', 'p-mid', 'p-deep'],
    },
  ],
  water: [
    {
      id: 'harbor',
      x: 25,
      y: HIGH,
      width: 1870,
      height: 520 - HIGH,
      tide: {
        lowY: LOW,
        highY: HIGH,
        periodTicks: HOLD_LOW + 2 * HOLD_MID + HOLD_HIGH + 4 * MOVE,
        steps: {
          stops: [
            { y: LOW, holdTicks: HOLD_LOW },
            { y: MID, holdTicks: HOLD_MID },
            { y: HIGH, holdTicks: HOLD_HIGH },
            { y: MID, holdTicks: HOLD_MID },
          ],
          moveTicks: MOVE,
        },
      },
    },
  ],
  switches: [
    {
      id: 'p-high',
      x: 480,
      y: 240,
      width: 80,
      color: 'cyan',
      label: 'Pier',
      // A floated crate and the body that brought it.
      weight: 2,
      wirePoints: wire(520, 236, 12),
    },
    {
      id: 'p-mid',
      x: 760,
      y: 360,
      width: 80,
      color: 'cyan',
      label: 'Pillar',
      wirePoints: wire(800, 356, 20),
    },
    {
      id: 'p-deep',
      x: 1000,
      y: 520,
      width: 80,
      color: 'cyan',
      label: 'Seabed',
      wirePoints: wire(1076, 516, 28),
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    // W1 floats in the west lagoon; W2 in the cave under the exit stair.
    { id: 'bu-w1', x: 640, y: 420, size: 40 },
    { id: 'bu-w2', x: 1400, y: 420, size: 40 },
    {
      id: 'bu-iron',
      x: 1020,
      y: 300,
      size: 40,
      material: 'iron',
      hangFrom: { x: 1040, y: 0 },
    },
  ],
  motes: [
    {
      id: 'bu-mote',
      strain: 'stall',
      path: [
        { x: 440, y: 220 },
        { x: 1000, y: 220 },
      ],
      speed: 60,
      // Heading west over the pier just as the flood lets anyone onto it.
      offsetTicks: 249,
    },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: 140,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The harbor breathes in three steps, and each level opens one door. The cave crate only clears the sill and the lip at mid tide.',
    'Stand on the shoal at mid tide and hook the cave crate through the mouth. Ride it up to the stair.',
    'The pier plate wants two: a crate floated on at high water, and the echo who reeled it.',
  ],
};

/** You: crawl into the cave, hook W2 out at mid tide, ride it up, jump. */
const RUNNER: WaypointAction[] = [
  { kind: 'runTo', x: 340 },
  { kind: 'swimTo', x: 1380, feetY: 600, maxTicks: 900 },
  { kind: 'waitForWater', id: 'harbor', above: 395 },
  { kind: 'swimTo', x: 1500, until: 'there', maxTicks: 400 },
  { kind: 'swimTo', x: 1610, feetY: 600, maxTicks: 200 },
  { kind: 'face', dir: -1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 60 },
  { kind: 'chain', action: 'release' },
  { kind: 'swimTo', x: 1585, maxTicks: 200 },
  { kind: 'waitForWater', id: 'harbor', above: 221 },
  { kind: 'waitForSwitch', switchId: 'p-mid' },
  { kind: 'waitForSwitch', switchId: 'p-high' },
  { kind: 'waitForSwitch', switchId: 'p-deep' },
  { kind: 'jumpTo', x: 1680 },
  { kind: 'runTo', x: 1800, maxTicks: 120 },
];

export const DAILY_050_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Pillar: P-mid and the rope',
      actions: [
        { kind: 'runTo', x: 340 },
        // Along the seabed at low water to the pillar's foot.
        { kind: 'swimTo', x: 720, feetY: 600, maxTicks: 400 },
        { kind: 'waitForWater', id: 'harbor', above: 372 },
        // Up beside the pillar, over its cap, and down onto P-mid.
        { kind: 'swimTo', x: 730, maxTicks: 50 },
        { kind: 'swimTo', x: 800, until: 'there', maxTicks: 200 },
        { kind: 'swimTo', x: 800, feetY: 600, maxTicks: 200 },
        // A 45° arrow cuts the iron crate's rope: it sinks onto P-deep.
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 600 },
      ],
    },
    {
      roleLabel: 'Pier: the mote, then W1 onto P-high',
      actions: [
        { kind: 'waitForWater', id: 'harbor', above: 380 },
        // Tread water beside the pier while the flood comes up.
        { kind: 'swimTo', x: 450, maxTicks: 240 },
        { kind: 'waitForWater', id: 'harbor', above: 265 },
        { kind: 'swimTo', x: 500, until: 'there', maxTicks: 300 },
        { kind: 'swimTo', x: 500, feetY: 600, maxTicks: 100 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 300 },
      ],
    },
  ],
  finalPlayer: RUNNER,
};
