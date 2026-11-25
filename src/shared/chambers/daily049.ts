import { HOURGLASS_LEECH, type BossDef } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The banquet floor and the world's height (1.5 screens). */
const FLOOR = 780;
const HEIGHT = 810;
/** The Great Hourglass's axis: the sac, the basin and the exit. */
const MID = 960;
/** Perches A and B, and the firing spots on them (500 px from the sac). */
const PERCH = 460;
const SPOT_A = 460;
const SPOT_B = 1460;
/** The frame post (the shackle's knot) and the ring in the basin. */
const POST_X = 1180;

/** The rehearsal Leech: a 45-tick telegraph, no lurch, an 18 px sac. */
const BANQUET_LEECH: BossDef = {
  ...HOURGLASS_LEECH,
  powerText:
    'Each bite skips 2 s of every playing echo’s recording. It gorges only on two meals.',
  power: {
    ...HOURGLASS_LEECH.power,
    telegraph: 45,
    extendTicks: 30,
    lurchTicks: 0,
    sacRadius: 18,
    staggerTicks: 60,
    staggerCooldownTicks: 180,
  },
};

/**
 * Daily 49 · Leech's Banquet (plans/daily/challenges/daily_049.md), the
 * Week 7 capstone. Rules: `hourglassLeech.ts` (`LeechPhaseDef.banquet`) and
 * the Lagwarden's afterimage (`BossPlacement.afterimage`, `bosses.ts`).
 *
 * The afterimage holds every echo 90 ticks, then freezes them 60 of every
 * 300 (their recordings pause). The Leech bites at 540, 1020, 1500 and
 * 1980: every clean echo with recording left skips 120 ticks of it (those
 * inputs never play), and only a bite that drank from both echoes gorges
 * the sac, gold for ticks 30–47 after the bite. Only an echo it just drank
 * from can burst it, from the side it faces (west, east, west). Echoes'
 * clocks run 0 → 390 (bite 1 → 510) → 870 (bite 2 → 990) → 1410 (bite 3).
 * - Echo 1 climbs to perch A by its clock 160 and stands. It looses at 378
 *   (world 528), before the bite that opens the gorge, and the arrow lands
 *   at 577 (seal 1). It looses again at 1400 (world 1490) and lands at
 *   1539, inside the fifth freeze (seal 3). It records to 1440.
 * - Echo 2 does the same on perch B facing west; it looses at 860 (world
 *   1010) and lands at 1059 (seal 2).
 * - You wait by the frame post and jump the three sand waves. At the fourth
 *   bite the sucker lies in the basin with its brass ring: hook it from the
 *   post (220 px, past Chain I) and tie it. The Leech falls; the exit opens
 *   in the basin.
 * Both echoes stand still through every bite: one still walking when its
 * recording skips ahead drifts off its path and snags into Stall.
 *
 * Changes from the doc:
 * - Centred on x 960 (doc 1000): the renderer's Great Hourglass and the
 *   world are symmetric about it, so every x is 40 less and steps B mirror
 *   steps A exactly (doc S1b–S3b sat 40 px off the mirror).
 * - Only its meals burst it (`mealsOnly`). Otherwise echoes were just food:
 *   two echoes stood in the basin's wings while you shot all three gorges
 *   from the perches (tested, escapes). The doc's runner shot was "not
 *   intended".
 * - The sand waves leave from the basin's centre (doc: its edges), so the
 *   basin is no refuge; they're boxes on a flat floor (no 10 px dip).
 * - The shackle needs `post-frame` (any other tie does nothing).
 * - The afterimage is drawn as a faint freeze clock, not the Lagwarden's
 *   sheet at 35 %.
 * - The notched recording bar is a line in the boss bar: "your echo's bite
 *   in Xs" counts down to the next bite on the clock you're recording
 *   (`leechEchoBiteMarks`: 391, 871, 1411); the drink counter is the bite's
 *   "n/2 MEALS" label.
 * Left out: the Ember Tip ×2 reward and the Riot Horn.
 */
export const DAILY_049: LevelDef = {
  id: 'daily-049-leechs-banquet',
  dayLabel: 'Daily 49 • Warden Rehearsals I',
  title: 'Leech’s Banquet',
  subtitle: 'It feeds on your echoes’ time.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  width: 1920,
  height: HEIGHT,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 35000,
  parMoves: 30,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: false },
  boss: {
    boss: BANQUET_LEECH,
    x: MID,
    y: 520,
    height: 220,
    faceLeft: true,
    afterimage: {
      kind: 'clone-freeze',
      openingHoldTicks: 90,
      pulseEveryTicks: 300,
      pulseHoldTicks: 60,
      windupTicks: 60,
    },
  },
  spawn: spawnOn(MID - 14, FLOOR),
  leech: [
    {
      rule: 'Each bite skips 2 s of every playing echo’s recording, and it gorges only if both echoes still had time to give. Shoot the gold sac from the side it faces: only an echo it just drank from can burst it.',
      seals: 4,
      phaseBreak: 'arrow',
      feet: { x: MID, y: 520 },
      facing: -1,
      mouth: { x: MID, y: 480 },
      sac: { x: MID, y: 436 },
      hide: { x: MID - 55, y: 456, w: 110, h: 250 },
      firstDrink: 540,
      drinkEvery: 480,
      bloats: false,
      layer: [],
      banquet: {
        skipTicks: 120,
        gorgeDrinks: 2,
        gorgeFrom: 30,
        gorgeTo: 48,
        facing: [-1, 1, -1, -1],
        mealsOnly: true,
        suckerTicks: 120,
        ring: { x: MID, y: 760 },
        ringAfterSeals: 3,
        postId: 'post-frame',
        wave: {
          delay: 60,
          x: MID,
          speed: 5,
          width: 40,
          height: 40,
          floorY: FLOOR,
          minX: 25,
          maxX: 1895,
        },
      },
    },
  ],
  platforms: [
    block('lb-wall-w', 0, 0, 25, HEIGHT),
    block('lb-floor', 25, FLOOR, 1870, HEIGHT - FLOOR),
    block('lb-wall-e', 1895, 0, 25, HEIGHT),
    // Steps A up to perch A, and their mirror up to perch B.
    ledge('lb-s1a', 640, 700, 80),
    ledge('lb-s2a', 560, 620, 80),
    ledge('lb-s3a', 480, 540, 80),
    ledge('lb-perch-a', 360, PERCH, 120),
    ledge('lb-s1b', 1200, 700, 80),
    ledge('lb-s2b', 1280, 620, 80),
    ledge('lb-s3b', 1360, 540, 80),
    ledge('lb-perch-b', 1440, PERCH, 120),
  ],
  posts: [{ id: 'post-frame', x: POST_X, y: FLOOR }],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: MID,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'It gorges only when a bite drinks from two echoes: both must still be recording, so record long (past 23.5 s).',
    'A bite skips 2 s of an echo’s recording: on its own clock at 6.5 s, 14.5 s and 23.5 s (the boss bar counts down to it while you record). Be standing still then, or the echo drifts and stalls.',
    'The gorge lasts 0.3 s and an arrow takes 0.8 s from a perch’s firing spot: loose it in the last third of a second before your echo’s bite. It faces west, then east, then west.',
    'After the third seal the sucker’s ring lies in the basin while it drinks: hook it from the frame post and tie it.',
  ],
};

/** Up steps A to perch A, then to its firing spot, facing east. */
const toPerchA: WaypointAction[] = [
  { kind: 'runTo', x: 760 },
  { kind: 'jumpTo', x: 680 },
  { kind: 'jumpTo', x: 600 },
  { kind: 'jumpTo', x: 520 },
  { kind: 'jumpTo', x: 420 },
  { kind: 'runTo', x: SPOT_A },
  { kind: 'face', dir: 1 },
];

/** Up steps B to perch B, then to its firing spot, facing west. */
const toPerchB: WaypointAction[] = [
  { kind: 'runTo', x: 1160 },
  { kind: 'jumpTo', x: 1240 },
  { kind: 'jumpTo', x: 1320 },
  { kind: 'jumpTo', x: 1400 },
  { kind: 'jumpTo', x: 1500 },
  { kind: 'runTo', x: SPOT_B },
  { kind: 'face', dir: -1 },
];

/** Loose a level Stun Arrow so it leaves the bow on tick `release`. */
const looseAt = (release: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: release - 1 },
  { kind: 'fire' },
];

export const DAILY_049_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Food ×3; gorges 1 and 3 from perch A',
      actions: [
        ...toPerchA,
        ...looseAt(378),
        ...looseAt(1400),
        { kind: 'waitUntil', tick: 1440 },
      ],
    },
    {
      roleLabel: 'Food ×3; gorge 2 from perch B',
      actions: [
        ...toPerchB,
        ...looseAt(860),
        { kind: 'waitUntil', tick: 1440 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: POST_X },
    // Jump each sand wave as it reaches the post (bite + 85).
    { kind: 'waitUntil', tick: 625 },
    { kind: 'jump' },
    { kind: 'waitUntil', tick: 1105 },
    { kind: 'jump' },
    { kind: 'waitUntil', tick: 1585 },
    { kind: 'jump' },
    // The fourth bite: the ringed sucker lies in the basin.
    { kind: 'face', dir: -1 },
    { kind: 'waitForShackle', id: 'sucker-ring', until: 'hookable' },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: MID, maxTicks: 200 },
  ],
};
