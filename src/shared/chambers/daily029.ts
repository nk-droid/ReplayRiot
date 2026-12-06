import { fixedLamp } from '../eclipse';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 29 · Garden of Stalls (plans/daily/challenges/daily_029.md), Week 5
 * "Static Bloom" day 1. A 1 × 2 shaft: the catacomb floor and its pit
 * below, the garden wall above. Grey static F stalls an echo one second
 * after its centre enters, even in mid-jump, and a stalled echo is stone.
 * The wall needs three stalled steps and you hold two echoes, so echo 2 is
 * frozen twice: the lamp wakes it and it plays the rest of its recording
 * late (resume-late), into the static again.
 *
 * - Echo 1 walks under ledge M and jumps 7 ticks before its ring fills:
 *   step 1, 49 px up (feet 451).
 * - Echo 2 climbs onto step 1 and makes a short hop up-left. Its ring fills
 *   at the top: step 2 (feet 357), west of M's pier. Recorded on: it drops
 *   back onto step 1, waits, and takes a long hop east under the trellis.
 * - You climb steps 1 and 2 onto M and stand on plate PM: the lamp wakes
 *   step 2 thirty ticks later. Walk out to the pier while echo 2 plays its
 *   hop and freezes again as step 3 (feet 311, 60 ticks after waking).
 *   Drop onto it from M and jump to the terrace. Staying on PM wakes step 3
 *   too (the lamp's cone covers both).
 *
 * Changes from the doc:
 * - The doc's room let you ride: stand on echo 2 while it stands on step 1
 *   and its single hop carries you to step 3's spot (escaped at 730 ticks,
 *   no lamp, no M). A rider is just 38 px higher than its echo, so heights
 *   alone can't stop it. The fix lets the step 3 spot be reached only from
 *   above:
 *   - an iron trellis (a one-way grate, x 470–920, underside y 262) roofs
 *     the garden east of M. Nobody climbs or is carried up through it; you
 *     drop through it from M. Riders under it are held to feet ≥ 300.
 *   - M (x 280–440) ends on a stone pier (x 440–470, y 230–272): an echo
 *     high in the west part can't drift east above the trellis, and its
 *     rider can only step off at M's height.
 *   - the terrace is at y 180 (doc 200) and x 700 (doc 640): from M's pier
 *     your best coyote jump falls about 20 px short, from any echo or
 *     two-echo stack west of the pier more (feet 219 at best), and a rider
 *     held under the trellis is 120 px below it.
 * - So step 2 sits up-left of step 1 (doc: straight above), west of the
 *   pier, and the jump onto step 3 is about 80 px (doc 171).
 * - The lamp is a fixed cone from (900, 330) at 183° ± 7° (doc ±6° at
 *   181°): it holds step 2 and step 3 and misses step 1.
 * - Left out: the Clarity Salt reward (no `riftReward` field) and the
 *   primer cards.
 */
export const DAILY_029: LevelDef = {
  id: 'daily-029-garden-of-stalls',
  dayLabel: 'Daily 28 • Static Bloom',
  title: 'Garden of Stalls',
  subtitle: 'Plant a step, wake it, and let it plant itself higher.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 23000,
  parMoves: 28,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(880, 1040),
  platforms: [
    block('gs-wall-w', 0, 0, 40, 1080),
    block('gs-wall-e', 920, 0, 40, 1080),
    block('gs-floor-w', 40, 1040, 380, 40),
    block('gs-floor-e', 600, 1040, 320, 40),
    block('gs-kerb', 760, 1000, 40, 40),
    ledge('gs-stair-1', 80, 960, 120),
    ledge('gs-stair-2', 200, 880, 100),
    ledge('gs-stair-3', 80, 800, 120),
    ledge('gs-stair-4', 200, 720, 100),
    ledge('gs-stair-5', 80, 640, 120),
    ledge('gs-stair-6', 200, 580, 100),
    block('gs-garden', 320, 500, 600, 20),
    // Ledge M ends on a stone pier; the trellis roofs the garden east of it.
    ledge('gs-m', 280, 230, 160),
    { id: 'gs-m-pier', x: 440, y: 230, width: 30, height: 42, style: 'stone' },
    {
      id: 'gs-trellis',
      x: 470,
      y: 250,
      width: 450,
      height: 12,
      style: 'ledge',
      oneWay: 'down',
    },
    block('gs-terrace', 700, 180, 220, 20),
  ],
  riftFields: [
    {
      id: 'f',
      rect: { x: 400, y: 160, w: 200, h: 340 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 600, y: 160 },
      nodeCoverable: false,
    },
    {
      id: 'f0',
      rect: { x: 680, y: 920, w: 80, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 760, y: 920 },
      nodeCoverable: false,
    },
  ],
  lamps: [
    fixedLamp({
      id: 'lm',
      x: 900,
      y: 330,
      deg: 183,
      halfAngleDeg: 7,
      lengthPx: 540,
      switchId: 'pm',
    }),
  ],
  switches: [
    {
      id: 'pm',
      x: 290,
      y: 230,
      width: 40,
      color: 'cyan',
      label: 'PM',
      wirePoints: [
        { x: 310, y: 230 },
        { x: 310, y: 150 },
        { x: 936, y: 150 },
        { x: 936, y: 330 },
        { x: 912, y: 330 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 840,
    y: 180,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Static freezes an echo one second after it enters, even in mid-jump. Jump late for a low step.',
    'Nothing climbs up through the trellis. The top step is reached only by dropping from the plate’s ledge.',
    'The lamp wakes a frozen echo, and it plays the rest of its recording late. Record its next hop in advance.',
  ],
};

// Everyone starts on the spawn: over the kerb and through the miniature,
// over pit P0, up the six stairs to the garden's west lip.
const APPROACH: LevelSolutionScript['finalPlayer'] = [
  { kind: 'jumpTo', x: 770 },
  { kind: 'runTo', x: 596 },
  { kind: 'jumpTo', x: 400 },
  { kind: 'runTo', x: 214 },
  { kind: 'jumpTo', x: 140 },
  { kind: 'jumpTo', x: 250 },
  { kind: 'jumpTo', x: 140 },
  { kind: 'jumpTo', x: 250 },
  { kind: 'jumpTo', x: 140 },
  { kind: 'jumpTo', x: 260 },
  { kind: 'jumpTo', x: 350 },
];

export const DAILY_029_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Step 1: freezes 49 px up in the static',
      actions: [
        ...APPROACH,
        { kind: 'runTo', x: 454 },
        { kind: 'wait', ticks: 38 },
        { kind: 'jumpTo', x: 454, maxTicks: 12 },
      ],
    },
    {
      roleLabel: 'Step 2, woken by the lamp, then step 3 under the trellis',
      actions: [
        { kind: 'wait', ticks: 70 },
        ...APPROACH,
        { kind: 'runTo', x: 360 },
        { kind: 'jumpTo', x: 454 },
        { kind: 'wait', ticks: 17 },
        // A short hop up-left: the ring fills at its top (step 2).
        { kind: 'jumpTo', x: 400, holdJumpTicks: 5, maxTicks: 16 },
        // Woken, it drops back onto step 1 and takes the long hop east.
        { kind: 'runTo', x: 454 },
        { kind: 'wait', ticks: 13 },
        { kind: 'jumpTo', x: 600, maxTicks: 40 },
      ],
    },
  ],
  finalPlayer: [
    ...APPROACH,
    { kind: 'runTo', x: 400 },
    { kind: 'waitForClone', clone: 0, strain: 'stall' },
    { kind: 'jumpTo', x: 454 },
    { kind: 'waitForClone', clone: 1, strain: 'stall' },
    { kind: 'jumpTo', x: 400 },
    { kind: 'jump' },
    { kind: 'runTo', x: 310 },
    { kind: 'waitForClone', clone: 1, strain: 'none' },
    { kind: 'runTo', x: 474 },
    { kind: 'waitForClone', clone: 1, strain: 'stall' },
    { kind: 'jumpTo', x: 560 },
    { kind: 'jumpTo', x: 780 },
    { kind: 'runTo', x: 874 },
  ],
};
