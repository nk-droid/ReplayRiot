import type {
  LevelDef,
  LiftDef,
  PlatformDef,
  Point,
  SwitchDef,
} from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Every gallery's top (the corridor's is 460). */
const GALLERY = 380;
/** A pen's crawl hole: mites (16 px) fit under its roof, nobody else does. */
const ROOF = 356;

/**
 * A mite gallery: a ledge you can hop up through, a wall stub at its west
 * end, and a stone pen over its east end (the plate sits inside it).
 */
const gallery = (
  id: string,
  x: number,
  penX: number,
  end: number
): PlatformDef[] => [
  ledge(`gal-${id}`, x, GALLERY, penX - x),
  block(`stub-${id}`, x, GALLERY - 40, 12, 40),
  block(`pen-${id}`, penX, GALLERY, end - penX, 24),
  block(`roof-${id}`, penX, 160, end - penX, ROOF - 160),
];

/** A gate deck rests here (its top) and tucks into the lintel when up. */
const DECK_DOWN = 440;
const DECK_UP = 396;

/**
 * A lifting deck under a gate's lintel. Held, it rises 24 px/s and lets you
 * under once it is 34 px up (85 held ticks). A mite crossing its plate on
 * patrol (≤ 74 ticks) lifts it only 30 px, and it sinks again.
 */
const deck = (id: string, x: number, plate: string): LiftDef => ({
  id,
  x,
  width: 40,
  bottomY: DECK_DOWN,
  topY: DECK_UP,
  speed: 24,
  switchId: plate,
});

/** A gate's stone lintel, down to 24 px above its resting deck. */
const lintel = (id: string, x: number): PlatformDef =>
  block(`lintel-${id}`, x, 160, 40, DECK_DOWN - 24 - 160);

/** A plate's wire: down through the pen, along the floor to its gates. */
const wire = (plateX: number, depth: number, gates: number[]): Point[] => [
  { x: plateX + 20, y: GALLERY + 4 },
  { x: plateX + 20, y: 460 + depth },
  // At each gate the wire rises to its deck and drops back.
  ...gates.flatMap((gx) => [
    { x: gx + 20, y: 460 + depth },
    { x: gx + 20, y: 462 },
    { x: gx + 20, y: 460 + depth },
  ]),
];

const plate = (
  id: string,
  x: number,
  color: SwitchDef['color'],
  label: string,
  wirePoints: Point[]
): SwitchDef => ({ id, x, y: GALLERY, width: 40, color, label, wirePoints });

/**
 * Daily 19 · Mite Rodeo (plans/daily/challenges/daily_019.md). Three tick
 * mites patrol three galleries. Hook a mite on its plate while it walks away
 * from the post and tie at once: it strains there until it chews free 6 s
 * after the tie. PC lifts G1, PB lifts G2, and G3 has three decks, one per
 * plate. Each deck needs its plate held 1.4 s before it lets you under, so
 * every leash must start that long before you reach its gate, and all three
 * must still hold at G3. You tie mC, hop down and run. Echo 2 ties mB and
 * echo 1 ties mA after you, mid-run: the last gate's tie is the last made.
 *
 * Changes from the doc:
 * - The gates lift slowly (lifts under stone lintels), not at once. A mite
 *   on patrol holds its plate 50–74 ticks per crossing. That's ample to slip
 *   through a gate that opens at once, and with the engine's gate push-out
 *   2 ticks would do. Tying and untying a mite also re-times its patrol, so
 *   no crossing could be ruled out. A crossing lifts a deck 30 px of the
 *   34 it needs.
 * - G3 needs all three plates (doc: PA only). Otherwise one echo ties mB,
 *   unties it once you pass G2, then ties mA while you wait at G3, and
 *   echo 2 isn't needed. Patrol crossings at the exit could stand in for a
 *   leash, so a plain exit requirement couldn't do this.
 * - The galleries are one-way ledges (the doc's 24 px "stone ledge"), so
 *   you can hop up behind a mite.
 * - Each plate sits in a stone pen: a 24 px crawl hole only a mite fits
 *   (stone below, a roof above). Otherwise an echo stands on a plate (or
 *   jumps under it) in place of a mite, and one echo does two plates.
 * - No bow. A Stun Arrow on a plated mite holds it 3 s, so one echo could
 *   tie one mite and stun another.
 * - mA starts at x 300 heading west (doc: x 120 heading east), so its
 *   crossing comes after your tie and echo 1 still ties last, as in the doc.
 *   Patrols here are ≈ 378 ticks (A, B) and 300 (C), not the doc's 333 and
 *   262. You tie at 556, echo 2 at 635, echo 1 at 686.
 * - Plates are amber, cyan and magenta (doc: all amber), so G3's three
 *   decks read by their wires. The exit is centred on the doc's portal box.
 */
export const DAILY_019: LevelDef = {
  id: 'daily-019-mite-rodeo',
  dayLabel: 'Daily 12 • Links of Iron',
  title: 'Mite Rodeo',
  subtitle: 'Six seconds a leash. Tie the last gate last.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 15500,
  parMoves: 14,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(60, 460),
  platforms: [
    block('mr-floor', 25, 460, 1870),
    ...gallery('A', 80, 324, 400),
    ...gallery('B', 440, 684, 760),
    ...gallery('C', 800, 1004, 1060),
    lintel('G1', 1060),
    lintel('G2', 1400),
    lintel('G3', 1740),
  ],
  lifts: [
    deck('G1', 1060, 'PC'),
    deck('G2', 1400, 'PB'),
    deck('G3a', 1740, 'PA'),
    deck('G3b', 1740, 'PB'),
    deck('G3c', 1740, 'PC'),
  ],
  switches: [
    plate('PA', 340, 'amber', 'A', wire(340, 12, [1740])),
    plate('PB', 700, 'cyan', 'B', wire(700, 20, [1400, 1740])),
    plate('PC', 1020, 'magenta', 'C', wire(1020, 28, [1060, 1740])),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  posts: [
    { id: 'TA', x: 170, y: GALLERY },
    { id: 'TB', x: 530, y: GALLERY },
    { id: 'TC', x: 880, y: GALLERY },
  ],
  mites: [
    { id: 'mA', x: 300, y: GALLERY, dir: -1 },
    { id: 'mB', x: 600, y: GALLERY, dir: -1 },
    { id: 'mC', x: 1000, y: GALLERY, dir: -1 },
  ],
  exit: {
    x: 1834,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Hook a mite on its plate as it walks away from the post. Tie at once.',
    'Don’t reel: that drags it off the plate.',
    'Gates lift slowly while their plate is held. The last gate needs all three.',
    'Tie yours first and run. The last gate’s mite is tied last.',
  ],
};

/**
 * Gate decks are passable 85 ticks after their plate goes on: G1 from 628,
 * G2 from 706, G3 once its last deck (PA) is up at 746. You reach them at
 * 671, 757 and 844 and escape at 864. mA's earlier crossing (283) would chew
 * free before G3; mB's next (999) lifts G2 too late.
 */
export const DAILY_019_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties mA on PA (G3), after you',
      actions: [
        { kind: 'runTo', x: 176 },
        { kind: 'waitUntil', tick: 540 },
        { kind: 'waitForMite', id: 'mA', x: 230, dir: 1 },
        { kind: 'jump' },
        { kind: 'waitForMite', id: 'mA', x: 350, dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'jumpTo', x: 56 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Ties mB on PB (G2, G3)',
      actions: [
        { kind: 'runTo', x: 536 },
        { kind: 'waitUntil', tick: 500 },
        { kind: 'waitForMite', id: 'mB', x: 590, dir: 1 },
        { kind: 'jump' },
        { kind: 'waitForMite', id: 'mB', x: 696, dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'jumpTo', x: 420 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 886, maxTicks: 400 },
    { kind: 'waitUntil', tick: 420 },
    { kind: 'waitForMite', id: 'mC', x: 940, dir: 1 },
    { kind: 'jump' },
    { kind: 'waitForMite', id: 'mC', x: 1016, dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'jumpTo', x: 780, holdJumpTicks: 5 },
    { kind: 'runTo', x: 1850, maxTicks: 400 },
  ],
};
