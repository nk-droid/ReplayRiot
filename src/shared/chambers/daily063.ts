import { gearHound } from '../hounds';
import type { LevelDef, PlatformDef, Point } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Floor top, the mite dais's top and the sentinel shelf's top. */
const FLOOR = 420;
const DAIS = 400;
const SHELF = 340;
/** The two gates (their lintels close the doorways above them). */
const G1_X = 760;
const G3_X = 2780;
const GATE_TOP = 280;
/** Post T1 on its plinth, and post T3 behind the turret's bracket. */
const T1_X = 360;
const T3_X = 2224;

/** A plate's wire: down under its floor, across, up into its gate's foot. */
const wire = (fromX: number, fromY: number, gateX: number): Point[] => [
  { x: fromX, y: fromY + 4 },
  { x: fromX, y: FLOOR + 14 },
  { x: gateX + 10, y: FLOOR + 14 },
  { x: gateX + 10, y: FLOOR },
];

/** A gate in a doorway: stone down to it, a bridge leaf that retracts. */
const gate = (id: string, x: number, plate: string): PlatformDef[] => [
  block(`sc-lintel-${id.toLowerCase()}`, x, 0, 20, GATE_TOP),
  {
    id,
    x,
    y: GATE_TOP,
    width: 20,
    height: FLOOR - GATE_TOP,
    style: 'bridge',
    behavior: 'retract',
    controlledBySwitchId: plate,
  },
];

/**
 * Daily 63 · Scarcity (plans/daily/challenges/daily_063.md), Week 9 day 7,
 * the Scarcity capstone. Six guards (a tick mite, a gear hound, an iron
 * rook, a bolt turret, a sentinel, a chime bat) against two Stun Arrows
 * each, never recovered, and Chain I (200 px, strength 1). Every guard but
 * the bat is beaten by its own habit, and one echo does all of it,
 * throwing its one chain again once it has reforged.
 *
 * - Echo 2 stands at post T1 on its plinth and hooks the mite as it walks
 *   west onto heavy plate H1, tying at once (1.9 s): it strains on H1's
 *   west end. Echo 1, waiting behind, hops the mite and stands on H1's
 *   east half: H1 holds two and G1 is open 3.5–7.9 s. Echo 1 never leaves
 *   (the mite chews free at 7.9 s and stings it at 8.7 s).
 * - Echo 2 goes through G1 to the gap's lip and waits for the hound to
 *   turn: it growls and charges off its own floor (7.5 s). Echo 2 jumps
 *   the gap, follows the eastbound rook into the cloister, climbs the
 *   alcove ledge AL and waits at x 1690. Coming back, the rook stops under
 *   it and raises its mace (12.6 s); echo 2 walks east off AL onto its
 *   back and down behind it, and the swing (13.35 s) finds nobody.
 * - The chain chewed free at 7.9 s and reforged at 10.9 s. Behind the
 *   turret's bracket, out of its arc, echo 2 throws 45° from post T3 into
 *   the tail ring and ties (15.05 s): locked on the line T3 → pivot, the
 *   turret fires into the roof stone every 2.5 s. Echo 2 waits there, then
 *   hops up onto the sentinel's shelf and onto P3 (18.95 s); the sentinel
 *   eats it there (19.25 s) and dozes on its plate: G3 is open until 22.25.
 * - You trail echo 2 through G1 and over the gap and wait at AL's west
 *   end, 75 px behind it: its swing lands beside you, and you walk over
 *   the rook's back inside the next tell (15.1–15.85 s). Walk under the
 *   shelf to the pit's lip, shoot the bat as it dips (20.35 s; it falls
 *   out of the world), jump the pit and walk out through G3. Exit at 1277
 *   (21.3 s).
 *
 * Changes from the doc:
 * - H1 counts only a tied mite (`enemyWeight: 'tethered'`, new). On the
 *   engine's stunned-or-tied plate (`'restrained'`) echo 1 shot the mite on
 *   H1 from the plinth (1.87 s) and stood by it: G1 stayed open until the
 *   mite woke (4.9 s), everyone was through, and no chain touched the
 *   mite (tested). On a plain plate a mite walking across under a rider
 *   weighs it too.
 * - T1 stands on a plinth level with the dais, a crack west of it (doc: on
 *   the floor at x 390). From the floor the hand flies at y 401, just under
 *   a mite on the 20 px dais (its key spans 376–400): a level hook clanked
 *   on the dais's face at every mite position (tested), as daily 58 found.
 * - The turret faces east, over the sentinel's shelf and the pit's lip
 *   (doc: west, over the approach; the pillar is left out). Facing west it
 *   watched only the 80 px between the pillar's shade and T3, which anyone
 *   walks in 21 ticks under its 1 s aim, and all of screen 3 east of T3 lay
 *   behind it: with no chain at T3 the run escaped (tested, 1277 ticks).
 *   Now T3 (the doc's x 2224) and the whole approach are behind its
 *   bracket, and the lock is what lets echo 2 wait for the sentinel and
 *   you wait at the lip for the bat. The tail ring is the doc's (2320,
 *   300), fixed on the bracket (`tailRing`, daily 24's), and `freeSwivel`
 *   keeps the lock on the doc's line, up and to the right into the roof.
 * - The shelf LD3 is a one-way ledge (doc: stone). The turret sees through
 *   ledges; the stone shelf hid the pit's lip from it, and unlocked the
 *   run escaped (tested, 1277 ticks).
 * - P3 takes only a sentinel dozing after a meal (`enemyWeight: 'fed'`).
 *   On a plain plate a sentinel stunned over it weighs it: with echo 1 on
 *   H1 you tied the mite, baited the hound, locked the turret, shot the
 *   sentinel and the bat, and cleared it with one echo (tested, 1100).
 * - The bat swoops (`swoop`; doc: a plain sine): a plain one was passed by
 *   timing the pit jump between its passes (tested). It is hook-proof
 *   (`hookProof`, daily 59's): a hookable one was reeled in, dazed and
 *   passed (tested). Only the runner's arrow gets you over the pit.
 * - Stone lintels fill the doorways over G1 and G3: from echo 1 standing
 *   by the open-topped G1 you hopped it, and H1 wasn't needed (tested).
 * - The engine's rook is 48 × 80 (doc 56 × 60, top 360) and stands still
 *   while its mace is raised (doc: it walks on). AL keeps the doc's top
 *   (y 330, x 1600–1740) but is 10 px thick, its underside on the rook's
 *   top (340), and whoever it stops under walks off AL onto its back and
 *   off behind it: "over its back" as the doc says.
 * - Timing follows the engine: G1 opens at 3.5 s (doc 2.2), the hound
 *   charges off at 7.5 s (doc 5.6; it walks away from the lip when echo 2
 *   first gets there) and you exit at 21.3 s (doc 19.4).
 * - Alternatives kept (each still needs both echoes: echo 1 is stuck on H1
 *   and only an eaten echo opens G3): echo 1 ties the mite itself, you
 *   bait the hound or lock the turret yourself, your spare arrow stuns the
 *   turret (2.5 s, the doc's) or the rook's back (1 s), and echo 2 timed
 *   onto the shelf as you reach the lip draws the turret's aim off you (it
 *   re-aims at the nearest body; a 0.4 s window without the lock).
 * - Left out: the Ember Tip ×2 reward and the Week 9 set (no engine
 *   fields), the tether arc drawn on the dais and the HUD chain chip's
 *   forge glow. The doc's headline counts three chain uses (tether, reel,
 *   aim-lock); its Clone Strategy throws twice, and so does this build:
 *   the mite is hooked 50 px from the post and tied at that length.
 *   Corruption is on; no rift source is placed, as in the doc.
 */
export const DAILY_063: LevelDef = {
  id: 'daily-063-scarcity',
  dayLabel: 'Daily 74 • Scarcity',
  title: 'Scarcity',
  subtitle: 'Six guards, two arrows, the weakest chain. Use their habits.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 23000,
  parMoves: 30,
  echoVault: false,
  corruption: true,
  quiver: { stun: 2, resonance: 0, recover: false },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('sc-wall-w', 0, 0, 25),
    // Screen 1, the Scale: post T1's plinth, a crack, the mite's dais, G1.
    block('sc-floor-a', 25, FLOOR, 1035),
    block('sc-plinth', 330, DAIS, 62, FLOOR - DAIS),
    block('sc-dais', 400, DAIS, 240, FLOOR - DAIS),
    ...gate('G1', G1_X, 'H1'),
    // Screen 2: the hound's run over the gap, the cloister and its alcove
    // ledge (its underside flush with the rook's top).
    block('sc-ph', 1200, FLOOR, 240),
    block('sc-cloister', 1440, FLOOR, 440),
    block('sc-cloister-ceil', 1500, 240, 380, 40),
    { id: 'sc-al', x: 1600, y: 330, width: 140, height: 10, style: 'ledge' },
    // Screen 3: the turret's wall bracket and the roof stone its locked
    // bolts break on, the sentinel's shelf (a ledge: the turret sees
    // through it), the last pit, G3.
    block('sc-floor-c', 1880, FLOOR, 740),
    block('sc-bracket', 2263, 200, 20, 100),
    block('sc-roof-3', 2300, 0, 200, 80),
    { id: 'sc-ld3', x: 2400, y: SHELF, width: 160, height: 20, style: 'ledge' },
    block('sc-landing', 2760, FLOOR, 95),
    ...gate('G3', G3_X, 'P3'),
    block('sc-wall-e', 2855, 0, 25),
  ],
  switches: [
    {
      id: 'H1',
      x: 400,
      y: DAIS,
      width: 160,
      color: 'amber',
      label: 'H1',
      weight: 2,
      // Only the mite a chain ties down: a stunned one is no body here.
      enemyWeight: 'tethered',
      wirePoints: wire(480, DAIS, G1_X),
    },
    {
      id: 'P3',
      x: 2440,
      y: SHELF,
      width: 80,
      color: 'magenta',
      label: 'P3',
      // Only the sentinel dozing on it after a meal (and bodies).
      enemyWeight: 'fed',
      wirePoints: [
        { x: 2480, y: SHELF + 4 },
        { x: 2480, y: 300 },
        { x: G3_X + 10, y: 300 },
        { x: G3_X + 10, y: GATE_TOP },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    gearHound({ id: 'H', x: 1420, y: FLOOR, minX: 1220, maxX: 1420, dir: -1 }),
    {
      id: 'S3',
      x: 2422,
      y: SHELF - 22,
      minX: 2422,
      maxX: 2538,
      speed: 80,
      radius: 22,
    },
  ],
  key: null,
  mites: [{ id: 'M', x: 600, y: DAIS, dir: -1 }],
  rooks: [{ id: 'R', x: 1852, y: FLOOR, dir: -1, minX: 1528, maxX: 1852 }],
  turrets: [
    {
      id: 'TU',
      x: 2300,
      y: 260,
      mount: 'wall',
      face: 1,
      tailRing: { x: 2320, y: 300 },
      freeSwivel: true,
    },
  ],
  bats: [
    {
      id: 'B',
      minX: 2650,
      maxX: 2730,
      y: 380,
      startX: 2650,
      swoop: true,
      hookProof: true,
    },
  ],
  posts: [
    { id: 'T1', x: T1_X, y: DAIS },
    { id: 'T3', x: T3_X, y: FLOOR },
  ],
  exit: {
    x: 2820,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The amber plate needs two bodies, and the mite counts only while tied. Hook it from the post as it walks onto the plate, tie off, then stand out of its reach.',
    'Show yourself at the gap’s lip while the hound faces you: its charge runs off its own floor. Wait on the alcove ledge; when the rook raises its mace under you, walk over its back and drop behind it.',
    'The turret can’t see behind its bracket. Your chain comes back 9 s after a tether: throw it 45° from the post into the tail ring and tie off.',
    'Feed the sentinel on its plate: the last gate holds while it dozes. Your arrow is for the bat.',
  ],
};

/** Echo 2: tether, bait, the rook, the turret; then the meal at `mealAt`. */
const leadEcho = (mealAt: number): WaypointAction[] => [
  // The mite: from T1 on its plinth, hooked as it walks west onto H1.
  { kind: 'runTo', x: 300 },
  { kind: 'jumpTo', x: 350 },
  { kind: 'runTo', x: T1_X },
  { kind: 'face', dir: 1 },
  { kind: 'waitForMite', id: 'M', x: 440, dir: -1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
  // Over the mite and echo 1, through G1, to the gap's lip: bait.
  { kind: 'runTo', x: 375 },
  { kind: 'jumpTo', x: 600 },
  { kind: 'runTo', x: 1040 },
  { kind: 'face', dir: 1 },
  { kind: 'waitForHound', id: 'H', mode: 'charge' },
  { kind: 'wait', ticks: 20 },
  // Behind the eastbound rook onto AL; over its back inside the tell.
  { kind: 'jumpTo', x: 1260 },
  { kind: 'runTo', x: 1580 },
  { kind: 'waitForRook', id: 'R', x: 1720, dir: 1 },
  { kind: 'jumpTo', x: 1640 },
  { kind: 'runTo', x: 1704 },
  { kind: 'waitForRook', id: 'R', mode: 'windup' },
  { kind: 'runTo', x: 1900 },
  // The reforged chain, 45° from T3 into the tail ring: locked.
  { kind: 'runTo', x: T3_X + 14 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'tie' },
  // The meal: up onto the shelf, onto P3, eaten there.
  { kind: 'waitUntil', tick: mealAt },
  { kind: 'runTo', x: 2390 },
  { kind: 'jumpTo', x: 2460, holdJumpTicks: 10 },
  { kind: 'runTo', x: 2480 },
  { kind: 'wait', ticks: 200 },
];

export const DAILY_063_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds H1 beside the tethered mite',
      actions: [
        { kind: 'runTo', x: 300 },
        { kind: 'waitUntil', tick: 112 },
        { kind: 'jumpTo', x: 350 },
        { kind: 'jumpTo', x: 480 },
        { kind: 'runTo', x: 530 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Tethers, baits, crosses, locks the turret, feeds S3',
      actions: leadEcho(1088),
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 20 },
    { kind: 'runTo', x: 300 },
    { kind: 'jumpTo', x: 350 },
    { kind: 'waitUntil', tick: 170 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'runTo', x: 1010 },
    { kind: 'waitForSentinel', sentinelId: 'H', gone: true },
    { kind: 'runTo', x: 1040 },
    { kind: 'jumpTo', x: 1260 },
    { kind: 'runTo', x: 1560 },
    { kind: 'waitUntil', tick: 630 },
    { kind: 'jumpTo', x: 1620 },
    { kind: 'runTo', x: 1630 },
    // Echo 2's swing lands beside you; yours comes next.
    { kind: 'waitForRook', id: 'R', mode: 'windup', x: 1680, dir: -1 },
    { kind: 'runTo', x: 1900 },
    { kind: 'runTo', x: 2604 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForSwitch', switchId: 'P3', maxTicks: 600 },
    { kind: 'waitForBat', id: 'B', minY: 390, maxX: 2700 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 10 },
    { kind: 'jumpTo', x: 2800 },
    { kind: 'runTo', x: 2830, maxTicks: 200 },
  ],
};
