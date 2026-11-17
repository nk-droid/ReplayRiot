import type {
  CrateDef,
  LevelDef,
  PlatformDef,
  Point,
  SwitchDef,
} from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Roof tops (the doc's 420, 40 px lower: see the header). */
const ROOF = 460;

/** An iron laundry weight hanging on a rope through pulleys to its peg. */
const weight = (id: string, x: number, rope: Point[]): CrateDef => ({
  id,
  x,
  y: 300,
  size: 40,
  material: 'iron',
  rope,
});

/** A roof bridge that slides out over an alley while its plate is held. */
const bridge = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: ROOF,
  width: 280,
  height: 20,
  style: 'bridge',
  behavior: 'extend',
  controlledBySwitchId: plate,
});

const plate = (
  id: string,
  x: number,
  y: number,
  width: number,
  label: string,
  bridgeX: number,
  weight = 1
): SwitchDef => ({
  id,
  x,
  y,
  width,
  color: 'amber',
  label,
  weight,
  wirePoints: [
    { x: x + width / 2, y },
    { x: x + width / 2, y: y + 30 },
    { x: bridgeX, y: y + 30 },
    { x: bridgeX, y: ROOF + 20 },
  ],
});

/**
 * Stage 28 · Cut Loose (plans/campaign/stages/stage_028.md). Five alleys, five
 * bridges, each on a plate under hanging iron weights. An arrow through any
 * stretch of a weight's rope drops it onto its plate; spent arrows lie where
 * they land for 6 s. Two arrows each.
 * Segment 1 (no echoes): cut h1 level from roof A and pick its arrow up on
 * roof B; cut h2b 45° from mark M2 and h2a level, cross bridge 2, touch the
 * beacon. Segment 2: heavy plates 3 and 4 each have one weight; echo 1 cuts
 * h3 from the beacon and stands on plate 3, echo 2 cuts h4 45° from M4 and
 * stands on plate 4. You cut h5a level and h5b 45° from M5, cross bridge 5,
 * hop the baffle and light the exit bullseye.
 *
 * Changes for the engine:
 * - The alleys are 280 px (doc: 240), so every roof east of alley 1 sits 40 px
 *   further east per alley and the chamber is 4040 wide. A running jump with
 *   coyote time clears 245 px, so every 240 px alley was jumpable without
 *   its bridge (and neither echo was needed).
 * - Everything sits 40 px lower (roofs at y 460). A bow arrow above y −80
 *   leaves the world, so 45° shots from the doc's roofs vanished before their
 *   720 px range and h2b's and h5b's arrows were never recovered.
 * - The high lines' low ends are above the reach of a jumping archer's level
 *   shot (y 320: h2b's peg and h5b's bracket on the doc's slants, h4's
 *   bracket). Otherwise a level shot at the top of a jump cut h5b and h5a
 *   together, or h2b and h2a. Marks: M2 x 1139–1194, M4 2379–2639, M5
 *   3399–3459.
 * - h2a's and h5a's pulleys are 60 px over their weights (doc: 160 / 200):
 *   with the doc's pulleys a 45° shot from the east end of roof B or roof E
 *   cut both weights of a pair through the crossed pulley lines.
 * - Exit centre x 3984 (the doc's portal span, shifted with roof F).
 * Missing in the engine: the quiver cap (a pickup always adds an arrow, so you
 * can gather the echoes' spent arrows and the h5b recovery isn't forced), the
 * hidden gold fragment on its sack hanger (left out with its hanger) and the
 * Rewind Wraith backdrop silhouette.
 */
export const STAGE_028: LevelDef = {
  id: 'cut-loose',
  dayLabel: 'Lv 28 • Washlines',
  title: 'Cut Loose',
  subtitle: 'Two arrows, five alleys: make every shot come home.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 4040,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 24000,
  parMoves: 30,
  echoVault: false,
  teaches: [],
  quiver: { stun: 2, resonance: 0 },
  spawn: spawnOn(46, ROOF),
  segments: [
    {
      id: 'learn-to-cut',
      title: 'Learn to Cut',
      spawn: spawnOn(46, ROOF),
      maxClones: 2,
      beacon: { x: 1880, y: ROOF - 40 },
    },
    {
      id: 'two-bodies',
      title: 'Two Bodies, Three Shots',
      spawn: spawnOn(1866, ROOF),
      maxClones: 2,
    },
  ],
  platforms: [
    block('roof-a', 25, ROOF, 415),
    bridge('b1', 440, 'p1'),
    block('roof-b', 720, ROOF, 600),
    bridge('b2', 1320, 'hp2'),
    block('roof-c', 1600, ROOF, 560),
    bridge('b3', 2160, 'hp3'),
    block('roof-d', 2440, ROOF, 400),
    bridge('b4', 2840, 'hp4'),
    block('roof-e', 3120, ROOF, 400),
    bridge('b5', 3520, 'hp5'),
    block('roof-f1', 3800, ROOF, 30),
    block('recess', 3830, ROOF + 40, 80),
    block('roof-f2', 3910, ROOF, 130),
    block('baffle', 3920, ROOF - 40, 20, 40),
  ],
  switches: [
    plate('p1', 840, ROOF, 40, 'Bridge 1', 580),
    plate('hp2', 1620, ROOF, 80, 'Bridge 2', 1460, 2),
    plate('hp3', 2000, ROOF, 80, 'Bridge 3', 2300, 2),
    plate('hp4', 2720, ROOF, 80, 'Bridge 4', 2980, 2),
    plate('hp5', 3830, ROOF + 40, 80, 'Bridge 5', 3660, 2),
  ],
  lasers: [],
  spikes: [],
  crates: [
    // Segment 1. h1's peg line (x 920) is cut by a level shot from roof A's
    // east half.
    weight('h1', 840, [
      { x: 860, y: 300 },
      { x: 860, y: 120 },
      { x: 920, y: 120 },
      { x: 920, y: ROOF },
    ]),
    // h2a: peg line x 1780, level from roof B. h2b: the slant over alley 2,
    // 45° from mark M2 (archer centre x 1139–1194).
    weight('h2a', 1620, [
      { x: 1640, y: 300 },
      { x: 1640, y: 240 },
      { x: 1780, y: 240 },
      { x: 1780, y: ROOF },
    ]),
    weight('h2b', 1660, [
      { x: 1680, y: 300 },
      { x: 1680, y: 100 },
      { x: 1480, y: 100 },
      { x: 1315, y: 320 },
    ]),
    // Segment 2. h3: peg line x 2130 (level from the beacon).
    weight('h3', 2040, [
      { x: 2060, y: 300 },
      { x: 2060, y: 140 },
      { x: 2130, y: 140 },
      { x: 2130, y: ROOF },
    ]),
    // h4: a high bracket, 45° from mark M4 (archer centre x 2379–2639).
    weight('h4', 2760, [
      { x: 2780, y: 300 },
      { x: 2780, y: 160 },
      { x: 2660, y: 160 },
      { x: 2660, y: 320 },
    ]),
    // h5a: peg line x 3810 (level from roof E). h5b: the slant over alley 5,
    // 45° from mark M5 (archer centre x 3399–3459).
    weight('h5a', 3830, [
      { x: 3850, y: 300 },
      { x: 3850, y: 240 },
      { x: 3810, y: 240 },
      { x: 3810, y: ROOF },
    ]),
    weight('h5b', 3870, [
      { x: 3890, y: 300 },
      { x: 3890, y: 140 },
      { x: 3700, y: 140 },
      { x: 3580, y: 320 },
    ]),
  ],
  sentinels: [],
  key: null,
  targets: [{ id: 't-exit', x: 4030, y: ROOF - 19, ticks: 0, latch: true }],
  exit: {
    x: 3984,
    y: ROOF,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t-exit'],
    requiresKey: false,
  },
  hints: [
    'An arrow through any stretch of a rope cuts it, and keeps flying.',
    'A spent arrow lies where it lands for 6 s. Walk your arrows’ route.',
    'A high line needs the 45° shot. Find the spot where its aim crosses the rope.',
    'Past the beacon, your echoes are the second bodies on the heavy plates.',
  ],
};

/** Segment 2: over echo 1 and the fallen h3, then across bridge 3. */
const OVER_B3: WaypointAction[] = [
  { kind: 'waitForSwitch', switchId: 'hp3' },
  { kind: 'runTo', x: 1960 },
  { kind: 'jumpTo', x: 2120 },
  { kind: 'runTo', x: 2460 },
];

export const STAGE_028_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [],
      finalPlayer: [
        // Cut h1's peg line from roof A; its arrow lands on roof B.
        { kind: 'runTo', x: 240 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 420 },
        { kind: 'waitForSwitch', switchId: 'p1' },
        { kind: 'runTo', x: 800 },
        { kind: 'jumpTo', x: 920 },
        // Its arrow, then M2: 45° through h2b's slant, then level at h2a's
        // peg line.
        { kind: 'runTo', x: 1180 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1280 },
        { kind: 'face', dir: 1 },
        { kind: 'wait', ticks: 6 },
        { kind: 'fire' },
        { kind: 'waitForSwitch', switchId: 'hp2' },
        { kind: 'runTo', x: 1580 },
        { kind: 'jumpTo', x: 1740 },
        { kind: 'runTo', x: 1880 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Cuts h3 from the beacon, holds heavy plate 3',
          actions: [
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'runTo', x: 2014 },
          ],
        },
        {
          roleLabel: 'Cuts h4 from mark M4, holds heavy plate 4',
          actions: [
            ...OVER_B3,
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 2734 },
          ],
        },
      ],
      finalPlayer: [
        ...OVER_B3,
        { kind: 'runTo', x: 2680 },
        { kind: 'waitForSwitch', switchId: 'hp4' },
        { kind: 'jumpTo', x: 2820 },
        // Level at h5a's peg line as soon as you're on roof E, then 45°
        // from mark M5 through h5b's slant: that arrow lands on roof F.
        { kind: 'runTo', x: 3160 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 3429 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForSwitch', switchId: 'hp5' },
        { kind: 'runTo', x: 3890 },
        { kind: 'jumpTo', x: 3965 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 3984 },
      ],
    },
  ],
};
