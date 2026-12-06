import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

const FLOOR = 480;
/** The vault roof's top: you walk it to the exit. */
const ROOF = 120;
/** The gallery balcony K's top (the γ shots are loosed from it). */
const K_TOP = 250;
/** How long a timer bullseye stays lit (T2 and T4). */
const TIMER_TICKS = 120;

/**
 * Daily 66 · Portal Ballistics (plans/daily/challenges/daily_066.md), Week
 * 10 day 3. A gallery (x 0–1160) and a sealed vault (1200–1900) under a
 * stone roof. Four bullseyes in the vault drive the exit on the roof: T1
 * and T3 latch, T2 and T4 burn 2 s. Only arrows get in, through three ring
 * pairs (arrow-gauge hoops, `PortalDef.arrowsOnly`): α fixed; β's vault
 * ring βb slides up and down x 1460 (180↔420, 60 px/s); γ's gallery ring
 * γa slides along the ceiling (x 840↔1000 at y 100, 80 px/s) over balcony
 * K (`aTrack` / `bTrack`, engine additions). An arrow keeps its flight
 * and its range through a ring and comes out wherever the twin is when it
 * arrives.
 *
 * - You climb S, W1, H to G's east end (x 246), loose level at 203 as βb
 *   bottoms out: through βa and out of βb at y 415, T3 latches (272). Step
 *   off G onto W1 and loose level at 241: through α, T1 latches (300).
 *   Along the floor, up the roof stair and the roof to the exit (x 1840,
 *   there by 780), and wait.
 * - Echo 1 (recorded first) walks the floor, takes two stair steps, jumps
 *   back west onto balcony K and stands at x 760. Drawn 45° and loosed at
 *   971 while γa slides east past x 855, the arrow meets it at x 875 (986),
 *   leaves γb (1560, 360) climbing and slips under T4's lintel: T4 (1014).
 * - Echo 2 climbs to G and looses level at 922: the arrow reaches βa as βb
 *   nears the top of its track, comes out at y ~190 and lights T2 (991).
 * - Both timers are lit at 1014 with you at the exit (16.9 s).
 *
 * The timers are the echoes' jobs: from G the walk out is over 6 s, and
 * from K's shooting spots over 220 ticks, while a timer lasts 120 ticks
 * after a 45-70 tick flight. One echo can't fire both: G to K is 216
 * ticks at best (down to the floor, up the stair and back west onto K),
 * T2 is dark about 190 ticks after its release, and K back to G is a
 * four-ledge climb.
 *
 * Changes from the doc:
 * - T2 and T4 burn 120 ticks (doc 240). With 4 s timers you fire T4
 *   yourself from K and walk out (one echo firing T3, T1 and T2 from G;
 *   escaped at 1548, tested). With 2 s, T4 is dark 80 ticks before your
 *   fastest possible arrival (243 ticks from K's x 860).
 * - The γ shot is loosed from a new balcony K (stone slab x 660–945, top
 *   y 250, walled on the west up to the ceiling) that you reach only from
 *   the roof stair; γa slides 840–1000 over it (doc: γa 500–900, the shot
 *   from W1 at x 480 straight under G). On the doc's layout one echo on G
 *   lit T4 and T2 with two level shots 35 ticks apart and you walked out
 *   (escaped at 987, tested): its T2 spot sits right above its T4 spot. K's slab shades every floor diagonal (a
 *   floor jump-shot never lights T4; without the slab some do, tested).
 * - The west climb sits further west (S 100–220, W1 150–330, H 40–130, G
 *   110–260; αa (450, 300), βa (560, 160); doc W1 200–520, G 380–480, αa
 *   640, βa 800), keeping the doc's 120 px of air under αa and its range
 *   rule: T1 from W1 at x ≥ 180, T2 and T3 from G's east end (x ≥ 220)
 *   only; from further back the arrow drops short in the vault.
 * - γb is at (1560, 360) and T4 at (1760, 160), up under the roof behind a
 *   stone lintel (x 1700–1740, y 140–181) (doc: γb (1560, 440), T4 (1760,
 *   240) between two lips). The doc's γb sat in T3's lane (y 400–440):
 *   on its layout β shots from G lit T3 only on 186–195 and 218–227 of
 *   βb's bottom turn, the rest went into γb. Its lips let level β arrows
 *   light T4 (from G on 368–407 and 848–887, tested). Now the β lanes are T2 182–220, T1
 *   280–320 and T3 400–440, with γb's 330–390 between; a level arrow at
 *   T4's height hits the lintel, and a 45° arrow out of βb would need βb
 *   12 px below the end of its track to pass under it.
 * - The rings carry arrows only (`arrowsOnly`, new). With body-carrying
 *   rings a short hop off W1's east end took you through αa into the vault
 *   (80 of 630 hop timings tested), and a jump-shot from the vault floor
 *   lit T4 with no ring at all (tick 242).
 * - The ring tracks are fields on the pair (`aTrack` / `bTrack`), not the
 *   doc's `aMover` / `bMover` into `movers[]`: movers are solid gear decks.
 * - The exit is at x 1840, the roof's east end (doc 1560), and the stair
 *   has four steps (955–1160). T1–T3 face west (`facing: 'left'`); T4 has
 *   no face (the engine has no diagonal face), the lintel does its job.
 * - You latch T3 at βb's first bottom turn (doc: the second, 11.3 s): the
 *   climb to G is shorter. Live windows: T3 42 ticks (0.7 s), T1 wide.
 * - Missing: the Spare Quiver reward and the weekly-set fields (no engine
 *   fields), the 1 s folded arrow trail, the ring-to-twin dashed lines on
 *   the vault wall, the doc's ring tints (the renderer's pair palette is
 *   amber, grey, cyan), the grate texture on the roof, the tick marks
 *   under G and the hourglass on the timer bullseyes.
 */
export const DAILY_066: LevelDef = {
  id: 'daily-066-portal-ballistics',
  dayLabel: 'Daily 51 • Hall of Glass',
  title: 'Portal Ballistics',
  subtitle: 'Aim where the ring will be.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 24000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(40, FLOOR),
  platforms: [
    block('pb-ceiling', 0, 0, 1160, 40),
    block('pb-wall-w', 0, 40, 25),
    block('pb-floor', 25, FLOOR, 1175),
    // The west climb: step S, the long ledge W1 (α), H and perch G (β).
    ledge('pb-s', 100, 400, 120),
    ledge('pb-w1', 150, 320, 180),
    ledge('pb-h', 40, 250, 90),
    ledge('pb-g', 110, 180, 150),
    // Balcony K: a stone slab walled on the west; you reach it only from
    // the roof stair.
    block('pb-k-wall', 640, 40, 20, K_TOP + 20 - 40),
    block('pb-k', 660, K_TOP, 285, 20),
    // The roof stair: four one-way steps to the vault roof.
    ledge('pb-rs1', 955, 408, 60),
    ledge('pb-rs2', 1000, 336, 60),
    ledge('pb-rs3', 1055, 264, 60),
    ledge('pb-rs4', 1100, 192, 60),
    // The vault: grated roof, stone walls and floor, T4's lintel.
    block('pb-roof', 1160, ROOF, 740, 20),
    block('pb-vw', 1200, ROOF + 20, 40),
    block('pb-ve', 1880, ROOF + 20, 20),
    block('pb-vf', 1240, FLOOR, 640),
    block('pb-lintel', 1700, ROOF + 20, 40, 41),
    block('pb-wall-e', 1900, 0, 20),
  ],
  portals: [
    {
      id: 'alpha',
      a: { x: 450, y: 300 },
      b: { x: 1290, y: 300 },
      arrowsOnly: true,
    },
    {
      id: 'beta',
      a: { x: 560, y: 160 },
      b: { x: 1460, y: 180 },
      bTrack: {
        path: [
          { x: 1460, y: 180 },
          { x: 1460, y: 420 },
        ],
        speed: 60,
      },
      arrowsOnly: true,
    },
    {
      id: 'gamma',
      a: { x: 840, y: 100 },
      b: { x: 1560, y: 360 },
      aTrack: {
        path: [
          { x: 840, y: 100 },
          { x: 1000, y: 100 },
        ],
        speed: 80,
      },
      arrowsOnly: true,
    },
  ],
  targets: [
    { id: 't1', x: 1760, y: 300, ticks: 240, latch: true, facing: 'left' },
    { id: 't2', x: 1860, y: 200, ticks: TIMER_TICKS, facing: 'left' },
    { id: 't3', x: 1860, y: 420, ticks: 240, latch: true, facing: 'left' },
    { id: 't4', x: 1760, y: 160, ticks: TIMER_TICKS },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: ROOF,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t1', 't2', 't3', 't4'],
    requiresKey: false,
  },
  hints: [
    'An arrow keeps its flight through a ring, not its place, and its range runs on: from too far back it drops short in the vault.',
    'The vault ring slides up and down. A shot comes out wherever it is when the arrow arrives, so loose before it gets there.',
    'The two timers burn 2 s. Latch the others yourself, wait at the exit, and let your echoes fire the timers late.',
    'Only a 45° shot from the balcony slips under the lintel, through the ring sliding overhead. Reach the balcony from the roof stair.',
  ],
};

/** Up the west climb (S, W1, H) to G's east end, where β shots reach. */
const toG: WaypointAction[] = [
  { kind: 'jumpTo', x: 160 },
  { kind: 'jumpTo', x: 230 },
  { kind: 'runTo', x: 165 },
  { kind: 'jumpTo', x: 100 },
  { kind: 'jumpTo', x: 200 },
  { kind: 'runTo', x: 246 },
];

/** Along the floor and up the first two stair steps. */
const toStair: WaypointAction[] = [
  { kind: 'runTo', x: 940 },
  { kind: 'jumpTo', x: 985 },
  { kind: 'jumpTo', x: 1030 },
];

export const DAILY_066_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Echo 1: T4 through γ, 45° from balcony K',
      actions: [
        ...toStair,
        { kind: 'jumpTo', x: 930 },
        { kind: 'runTo', x: 760 },
        { kind: 'face', dir: 1 },
        // Released at 970: γa slides back west to meet the arrow.
        { kind: 'waitUntil', tick: 954 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Echo 2: T2 through β, level from G',
      actions: [
        ...toG,
        // Released at 921: βb is near the top of its track when it lands.
        { kind: 'waitUntil', tick: 920 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 90 },
      ],
    },
  ],
  finalPlayer: [
    ...toG,
    // T3 through β as βb bottoms out, then T1 through α from W1.
    { kind: 'waitUntil', tick: 201 },
    { kind: 'fire' },
    { kind: 'runTo', x: 300 },
    { kind: 'fire' },
    ...toStair,
    { kind: 'jumpTo', x: 1085 },
    { kind: 'jumpTo', x: 1130 },
    { kind: 'jumpTo', x: 1190 },
    { kind: 'runTo', x: 1840 },
    { kind: 'wait', ticks: 300 },
  ],
};
