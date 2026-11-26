import { QUICKHAND_REGENT } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import type { QuickhandHandsDef } from '../quickhandRegent';
import { block, ledge, spawnOn } from './build';

/** The bridge deck's top y and the dais's. */
const DECK = 440;
const DAIS = 400;

/** The remix's hands, both phases; only the seals differ. */
const HANDS: Omit<QuickhandHandsDef, 'ordinary' | 'breakSeals'> = {
  hold: 90,
  hastedHold: 60,
  lockTicks: 36,
  // Tempered Links double it: 240.
  tetherTicks: 120,
};

/**
 * Daily 83 · Regent's Hands (plans/daily/challenges/daily_083.md), Week 12
 * day 6: the Quickhand Regent (stage 134) rehearsed in two phases. Rules:
 * `quickhandRegent.ts`, with the remix's `QuickhandPhaseDef.hands`.
 *
 * He has two hands. Each catches one arrow (left first) and holds it 90
 * ticks (60 while hasted) before throwing it back, and an arrow from a bow
 * he holds is swatted. An arrow from a third bow arriving while both hands
 * hold gets through, and on his open mainspring it's a seal. So every seal
 * takes three bows: both echoes and you. The throw's aim tracks its archer
 * until 36 ticks before the throw. Each pylon's top is a stone column (its
 * far end, outside his 400 px hex ring) and a ledge, both in the open; the
 * step behind the column is the cover.
 *
 * - Two Hands (2 seals). Cycle 2's winding: echo 1's level decoy from pylon
 *   W's column is caught (558, left hand), then echo 2's from pylon E's
 *   (581, right). Your 45° arrow from post 770 gets through (603) and lands
 *   (618). Both echoes step down behind their columns before their aims
 *   lock, and the throws snap on the stone (676, 699). Cycle 3: echo 1's
 *   decoy is caught (934), you hook that cuff 45° and tie it at the post
 *   (945: it holds its arrow for 240 ticks), echo 2's fills the other hand
 *   (948), and your arrow is the Break (988).
 * - Quickening (3 seals). You reel the iron crate out from under pylon W
 *   into his west dash lane. His first dash slams into it (241), and dazed,
 *   his mainspring takes your arrow: the Break (282). Echo 2 crosses while
 *   he's dazed and waits past the east gap through his cycle-2 hex (mid-dash
 *   east he's 156 px from pylon E's column; hexed there, its decoy fired 76
 *   ticks late and your arrow was caught, tested). Then the same volley
 *   lands in the overheats of cycles 2 and 3 (919, 1408). In
 *   cycle 3 his west dash slams the crate again, so the volley waits until
 *   he has walked home (1361). Then the toll gate (1662).
 *
 * Changes from the doc:
 * - **He watches the bow** (stage 134's rule, kept): a bow's cooldown is 30
 *   ticks, inside one 90-tick hold, so without it you alone fire decoy,
 *   decoy, hit and need no echo. With it, alone your second arrow is
 *   swatted (589) and nothing lands (tested).
 * - **The pylon tops**: a 40 px column plus an 80 px ledge, with ledge
 *   steps on the outer side (doc: stacked blocks). With a solid top block,
 *   the line from his hand to an echo on its far end clipped the block's
 *   own corner: echo 1 never ducked and Two Hands still cleared (999,
 *   tested). Now an echo standing on the column through its lock is shot
 *   (677), and the deck runs under the pylons for the crate.
 * - **The volleys are in cycles 2 and 3** (doc: 1 and 2). Pylon E is 1340
 *   px from the spawn: echo 2 reaches its column at about tick 540, and the
 *   doc's cycle-1 decoy is at 189. In Quickening echo 2 must also wait out
 *   his first dash (and, in its own recording, his return at 336).
 * - **The slam comes first** (doc: cycle 3). A Break hit leaves 240 ticks
 *   of armour, so a cycle-3 slam would armour cycle 3's overheat; with the
 *   volleys in cycles 2 and 3, the crate goes in before his first dash.
 * - **The crate starts at x 480, the west perch is 600** (doc 440 and 520;
 *   east perch 1320 to match): the doc's crate stood in his lane, and a
 *   crate there was slammed by his first dash with no one touching it (241,
 *   tested on a variant).
 * - **The slam only dazes him** (the doc's rule): his mainspring is open
 *   while he's dazed, and any arrow then is the Break. A hit doesn't make
 *   him drop what he holds (the doc's throws come after the hit). A tie no
 *   longer stops his catching, hex and sweep (stage 134's phases 1–2): the
 *   tied hand keeps its arrow and the other hand still catches, so the
 *   Break still takes the third arrow, in his winding.
 * - Drawn 210 px tall (stage 134's art scale; doc 280). Lag Hex and claw
 *   sweep as stage 134.
 * - Left out: the Spare Quiver reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine field), the Chrono
 *   Lance's extra seal, the Primer card, and the art for the crown's pips
 *   and the tracking aim line (both code-drawn).
 */
export const DAILY_083: LevelDef = {
  id: 'daily-083-regents-hands',
  dayLabel: 'Daily 83 • Warden Rehearsals II',
  title: 'Regent’s Hands',
  subtitle: 'Fill both hands. The third one lands.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  height: 540,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 50000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: { boss: QUICKHAND_REGENT, x: 960, y: DAIS, height: 210 },
  spawn: spawnOn(46, DECK),
  segments: [
    {
      id: 'two-hands',
      title: 'Two Hands',
      spawn: spawnOn(46, DECK),
      maxClones: 2,
    },
    {
      id: 'quickening',
      title: 'Quickening',
      spawn: spawnOn(46, DECK),
      maxClones: 2,
    },
  ],
  platforms: [
    block('rh-wall-w', 0, 0, 20),
    block('rh-wall-e', 1900, 0, 20),
    block('rh-deck-w', 20, DECK, 300),
    block('rh-deck-c', 440, DECK, 1040),
    block('rh-deck-e', 1600, DECK, 300),
    block('rh-dais', 880, DAIS, 160, 40),
    // Pylon W: steps up its outer (west) side to the column, the cover lip.
    ledge('pw-s1', 440, 380, 40),
    ledge('pw-s2', 480, 310, 40),
    block('pw-col', 520, 240, 40, 90),
    ledge('pw-top', 560, 240, 80),
    // Pylon E, mirrored.
    ledge('pe-top', 1280, 240, 80),
    block('pe-col', 1360, 240, 40, 90),
    ledge('pe-s2', 1400, 310, 40),
    ledge('pe-s1', 1440, 380, 40),
  ],
  posts: [
    { id: 'pw', x: 770, y: DECK },
    { id: 'pe', x: 1150, y: DECK },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'ic', x: 480, y: DECK - 40, size: 40, material: 'iron' }],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: DECK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Each hand holds one arrow for 1.5 s, and he watches the bows he holds: an arrow from a third bow, while both hands are full, gets through.',
    'The throwback tracks its archer until 0.6 s before the throw. Be behind a pylon column by then, or off the line.',
    'Tie the hand that holds to a post, then land the third arrow while he winds: the Break.',
    'Reel the iron crate into his west dash lane: he slams into it, and his mainspring is open while he is dazed.',
  ],
  quickhand: [
    {
      rule: 'Two hands: each catches one arrow and holds it 1.5 s, and an arrow from a bow he holds is swatted. While both hands hold, a third bow’s arrow gets through: on his winding mainspring it’s a seal. The throwback tracks its archer. Tie a holding wrist to a post, then the third arrow is the Break.',
      cycleTicks: 360,
      capacity: 1,
      reset: { normal: 24 },
      winding: [150, 210],
      dais: 'rh-dais',
      hexAt: 60,
      breakHit: 'tangle',
      hands: { ...HANDS, ordinary: 1, breakSeals: 1 },
    },
    {
      rule: 'Hasted, his hands hold only 1 s and he dashes the deck. Overheated, they hold 1.5 s again: fill both, then the third arrow, twice. Wall his west dash with the iron crate: dazed, his mainspring is open to any arrow, the Break.',
      cycleTicks: 480,
      capacity: 1,
      reset: { normal: 24, haste: 16, overheat: 30 },
      haste: [45, 285],
      overheat: [285, 375],
      dash: {
        telegraphAt: 104,
        at: 140,
        backTelegraphAt: 210,
        backAt: 246,
        perches: { w: 600, e: 1320 },
        floorY: DECK,
      },
      dais: 'rh-dais',
      hexAt: 150,
      breakHit: 'dash-slam',
      layer: ['ic'],
      hands: { ...HANDS, ordinary: 2, breakSeals: 1 },
    },
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** From the spawn over the west rift gap onto pylon W's first step. */
const crossWest: WaypointAction[] = [
  { kind: 'runTo', x: 300 },
  { kind: 'jumpTo', x: 460 },
];

/** From pylon W's first step up onto its column. */
const upWest: WaypointAction[] = [
  { kind: 'jumpTo', x: 500 },
  { kind: 'jumpTo', x: 540 },
];

/** From the centre deck up pylon E onto its column. */
const upEast: WaypointAction[] = [
  { kind: 'runTo', x: 1430 },
  { kind: 'jumpTo', x: 1460 },
  { kind: 'jumpTo', x: 1420 },
  { kind: 'jumpTo', x: 1380 },
];

export const DAILY_083_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Decoys from pylon W, ducking behind its column',
          actions: [
            ...crossWest,
            ...upWest,
            { kind: 'face', dir: 1 },
            wait(525),
            { kind: 'fire' },
            { kind: 'runTo', x: 500 },
            wait(860),
            { kind: 'jumpTo', x: 540 },
            { kind: 'face', dir: 1 },
            wait(885),
            { kind: 'fire' },
          ],
        },
        {
          roleLabel: 'Decoys from pylon E, ducking behind its column',
          actions: [
            // Out of his hex ring at 150, then across to pylon E.
            { kind: 'runTo', x: 250 },
            wait(100),
            { kind: 'runTo', x: 300 },
            { kind: 'jumpTo', x: 520 },
            { kind: 'runTo', x: 860 },
            { kind: 'jumpTo', x: 1080 },
            ...upEast,
            { kind: 'face', dir: -1 },
            wait(548),
            { kind: 'fire' },
            { kind: 'runTo', x: 1420 },
            wait(860),
            { kind: 'jumpTo', x: 1380 },
            { kind: 'face', dir: -1 },
            wait(915),
            { kind: 'fire' },
          ],
        },
      ],
      finalPlayer: [
        // Cycle 2: the third arrow, 45° from post PW.
        ...crossWest,
        { kind: 'runTo', x: 774 },
        { kind: 'face', dir: 1 },
        wait(575),
        { kind: 'fire', up: true },
        // Cycle 3: tie the hand that holds echo 1's decoy, then the Break.
        wait(905),
        { kind: 'waitForRegent', until: 'cuff-l', maxTicks: 60 },
        { kind: 'chain', action: 'fire', up: true, maxTicks: 30 },
        { kind: 'chain', action: 'tie' },
        wait(932),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'First decoy of both overheat volleys, from pylon W',
          actions: [
            { kind: 'runTo', x: 250 },
            wait(200),
            ...crossWest,
            ...upWest,
            { kind: 'face', dir: 1 },
            wait(825),
            { kind: 'fire' },
            { kind: 'runTo', x: 500 },
            wait(1290),
            { kind: 'jumpTo', x: 540 },
            { kind: 'face', dir: 1 },
            wait(1332),
            { kind: 'fire' },
          ],
        },
        {
          roleLabel: 'Second decoy of both overheat volleys, from pylon E',
          actions: [
            // Over pylon W (the crate moves under it), across once he's
            // slammed, and past the east gap through his cycle-2 hex.
            ...crossWest,
            ...upWest,
            { kind: 'runTo', x: 600 },
            wait(350),
            { kind: 'runTo', x: 680 },
            { kind: 'runTo', x: 860 },
            { kind: 'jumpTo', x: 1080 },
            { kind: 'runTo', x: 1450 },
            { kind: 'jumpTo', x: 1660 },
            wait(722),
            { kind: 'jumpTo', x: 1460 },
            { kind: 'jumpTo', x: 1420 },
            { kind: 'jumpTo', x: 1380 },
            { kind: 'face', dir: -1 },
            wait(845),
            { kind: 'fire' },
            { kind: 'runTo', x: 1420 },
            wait(1295),
            { kind: 'jumpTo', x: 1380 },
            { kind: 'face', dir: -1 },
            wait(1345),
            { kind: 'fire' },
          ],
        },
      ],
      finalPlayer: [
        // Reel the crate into his west lane; dazed, he takes the Break.
        ...crossWest,
        { kind: 'runTo', x: 640 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 8 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 474 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRegent', until: 'dazed', maxTicks: 200 },
        { kind: 'fire', up: true },
        // Cycle 2's overheat: the third arrow.
        { kind: 'jumpTo', x: 620 },
        { kind: 'runTo', x: 754 },
        { kind: 'face', dir: 1 },
        wait(876),
        { kind: 'fire', up: true },
        // West of the crate while his cycle-3 dash slams it, then back.
        wait(1080),
        { kind: 'runTo', x: 600 },
        { kind: 'jumpTo', x: 490 },
        { kind: 'waitForRegent', until: 'dazed', maxTicks: 200 },
        { kind: 'jumpTo', x: 620 },
        { kind: 'runTo', x: 754 },
        { kind: 'face', dir: 1 },
        wait(1365),
        { kind: 'fire', up: true },
        // Defeated: to the toll gate.
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'runTo', x: 1450 },
        { kind: 'jumpTo', x: 1650 },
        { kind: 'runTo', x: 1840, maxTicks: 400 },
      ],
    },
  ],
};
