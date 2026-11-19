import { QUICKHAND_REGENT } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The bridge deck's top y and the dais's. */
const DECK = 440;
const DAIS = 400;

/**
 * Stage 134 · The Quickhand Regent (plans/campaign/stages/stage_134.md),
 * the Rift Bridge's toll dais, the Eclipse Crown's first finale. Rules:
 * `quickhandRegent.ts` (the catch, throwback, cuffs and tangle, Lag Hex,
 * haste dash, claw sweep); rift fields: `corruption.ts`; chains: `chain.ts`.
 *
 * - P1 The Catch (1 echo): out of his ring when he points, the echo baits
 *   a catch 45° from post-l and ties the holding wrist to the post; you
 *   hit the tangled mainspring 45° from the deck (the Break). Then twice,
 *   in his windings, the echo's level arrow from pl-top is caught and
 *   yours from pr-top gets through inside the reset.
 * - P2 Quickening (2 echoes): echo 1 stands in the grey field on his
 *   lane and stalls; his haste dash slams into it (the Break). Echo 2
 *   and you volley his overheated mainspring twice (pl-top level, 45°
 *   from the deck), you off the deck while he dashes east.
 * - P3 Four Hands (2 echoes): each overheat, both echoes' arrows from
 *   pl-top are caught and yours, 45° from the deck, gets through: the
 *   untied triple (the Break), then two more. Then the toll gate.
 *
 * Changes from the doc (the owner's rules, physics, cheese):
 * - **He watches the bow** (new): inside a catch run a second arrow from
 *   a bow he caught from is swatted, so a volley takes two bows (three in
 *   P3); otherwise one archer walking closer between shots volleys alone.
 * - **The Lag Hex marks only echoes** (the doc's rule): a recording isn't
 *   hexed while you play it; the hex shows you where it would mark you.
 * - **P1 uses one echo** (doc: two): its jobs are sequential.
 * - **P2 needs both echoes.** No iron crate (the doc's alternative
 *   blocker let you wall the lane yourself); no Resonance Arrows in P2
 *   (a purified wall resumed late and volleyed too); and his first
 *   unwalled dash west crushes the vent's node crystal (`tramples`),
 *   killing the field for the phase, so the wall must stand by his first
 *   dash, before any overheat, and can't be the volley echo stalled late.
 * - **pl-s1 / pr-s1 are one-way ledges** (doc: blocks on the deck): as
 *   blocks they stood in both dash lanes and every dash slammed into them.
 * - **P3: both echoes shoot from pl-top** (doc: echo 2 from pr-top), which
 *   can't be reached from outside his ring in time.
 * - No gold fragment (boss stage), no Spirit Ink / map fragment reward.
 */
export const STAGE_134: LevelDef = {
  id: 'quickhand-regent',
  dayLabel: 'Lv 134 • Rift Bridge',
  title: 'The Quickhand Regent',
  subtitle: 'He catches anything that comes alone.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 14,
  parTimeMs: 48000,
  parMoves: 70,
  echoVault: true,
  corruption: true,
  teaches: ['arrow-catch', 'lag-hex'],
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: { boss: QUICKHAND_REGENT, x: 960, y: DAIS, height: 210 },
  spawn: spawnOn(80, DECK),
  segments: [
    { id: 'p1', title: 'The Catch', spawn: spawnOn(80, DECK), maxClones: 2 },
    { id: 'p2', title: 'Quickening', spawn: spawnOn(80, DECK), maxClones: 2 },
    { id: 'p3', title: 'Four Hands', spawn: spawnOn(80, DECK), maxClones: 2 },
  ],
  platforms: [
    block('rb-wall-w', 0, 0, 20),
    block('rb-wall-e', 1900, 0, 20),
    block('rb-deck-w', 20, DECK, 300),
    block('rb-deck-c', 440, DECK, 1040),
    block('rb-deck-e', 1600, DECK, 300),
    block('rb-dais', 880, DAIS, 160, 40),
    ledge('pl-s1', 680, 360, 40),
    block('pl-s2', 640, 280, 40, 40),
    block('pl-top', 520, 240, 120, 40),
    ledge('pr-s1', 1200, 360, 40),
    block('pr-s2', 1240, 280, 40, 40),
    block('pr-top', 1280, 240, 120, 40),
  ],
  posts: [
    { id: 'post-l', x: 770, y: DECK },
    { id: 'post-r', x: 1150, y: DECK },
  ],
  riftFields: [
    {
      id: 'rf-stall',
      rect: { x: 560, y: 360, w: 120, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 560, y: DECK },
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1850,
    y: DECK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A lone arrow is always caught and thrown back at where you stood. Two arrows from two bows inside his reset: the second hits while he winds. Tie the hand that holds an arrow to post-l and any arrow is the Break.',
    'Hasted, he dashes the deck to a perch and back. Stand an echo in the grey field on his lane until it stalls: he slams into it. Overheated, volley his mainspring.',
    'All four hands catch: it takes three bows inside the reset. Keep echoes out of his violet ring when he points.',
  ],
  quickhand: [
    {
      rule: 'He catches a lone arrow and throws it back. Two arrows from two bows within his reset: the second hits while he winds his mainspring. Tie the hand that holds an arrow to a post: tangled, any arrow is the Break.',
      cycleTicks: 360,
      capacity: 1,
      reset: { normal: 24 },
      winding: [150, 210],
      dais: 'rb-dais',
      hexAt: 60,
      breakHit: 'tangle',
    },
    {
      rule: 'Hasted, he dashes along the deck to a perch and back: anything in the lane dies. Stall an echo in the grey field on his lane and he slams into it. Overheated after the haste: volley his mainspring.',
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
        perches: { w: 520, e: 1400 },
        floorY: DECK,
        tramples: ['rf-stall'],
      },
      dais: 'rb-dais',
      hexAt: 150,
      breakHit: 'dash-slam',
      layer: ['rf-stall'],
      // No Resonance here: a purified wall would walk off and volley too.
      quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
    },
    {
      rule: 'All four hands catch: two arrows per reset, and his hex takes the two nearest echoes. Three bows within the reset beat him; an untied triple volley on his overheated mainspring is the Break.',
      cycleTicks: 480,
      capacity: 2,
      reset: { normal: 24, haste: 16, overheat: 30 },
      haste: [45, 285],
      overheat: [285, 375],
      dais: 'rb-dais',
      hexAt: 100,
      hexTargets: 2,
      breakHit: 'untied-triple',
    },
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** From the spawn over the first rift gap onto the centre deck. */
const crossWest: WaypointAction[] = [
  { kind: 'runTo', x: 300 },
  { kind: 'jumpTo', x: 520 },
];

/** From the centre deck up the left pylon onto its top, at x. */
const upLeft = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 692 },
  { kind: 'jumpTo', x: 700 },
  { kind: 'jumpTo', x: 660 },
  { kind: 'jumpTo', x },
];

/** From the centre deck up the right pylon onto its top, at x. */
const upRight = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 1228 },
  { kind: 'jumpTo', x: 1220 },
  { kind: 'jumpTo', x: 1260 },
  { kind: 'jumpTo', x },
];

/** From the left pylon's top down its steps onto pl-s1 (out of a throwback). */
const downLeftSteps: WaypointAction[] = [
  { kind: 'runTo', x: 660 },
  { kind: 'runTo', x: 700 },
];

/**
 * P3: an echo on the left pylon's west end (out of his ring when he
 * points), its arrow one of a triple each overheat; it steps down east
 * after each shot (out of its own throwback) and comes round again.
 */
const p3Volleys = (x: number, lag: number): WaypointAction[] =>
  [0, 1, 2].flatMap((k): WaypointAction[] => [
    { kind: 'runTo', x: 575 - lag },
    wait(192 + 480 * k + lag),
    ...upLeft(x),
    { kind: 'face', dir: 1 },
    wait(385 + 480 * k + lag),
    { kind: 'fire' },
    ...downLeftSteps,
    ...(k < 2 ? [{ kind: 'runTo', x: 760 } as const] : []),
  ]);

/** Down the right pylon to the deck east of it. */
const downRight: WaypointAction[] = [
  { kind: 'runTo', x: 1262 },
  { kind: 'runTo', x: 1222 },
  { kind: 'runTo', x: 1150 },
];

export const STAGE_134_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 The Catch.
    {
      clones: [
        {
          roleLabel:
            'Baits and ties his hand, then first arrow of both volleys',
          actions: [
            ...crossWest,
            { kind: 'runTo', x: 575 },
            wait(152),
            { kind: 'runTo', x: 774 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'waitForRegent', until: 'cuff-l', maxTicks: 40 },
            { kind: 'chain', action: 'fire', up: true, maxTicks: 30 },
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 575 },
            wait(340),
            ...upLeft(550),
            { kind: 'face', dir: 1 },
            wait(575),
            { kind: 'fire' },
            { kind: 'runTo', x: 500 },
            ...upLeft(550),
            { kind: 'face', dir: 1 },
            wait(935),
            { kind: 'fire' },
            { kind: 'runTo', x: 500 },
          ],
        },
      ],
      finalPlayer: [
        ...crossWest,
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'runTo', x: 1166 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForRegent', until: 'tangled', maxTicks: 200 },
        { kind: 'fire', up: true },
        ...upRight(1356),
        { kind: 'face', dir: -1 },
        wait(585),
        { kind: 'fire' },
        ...downRight,
        ...upRight(1356),
        { kind: 'face', dir: -1 },
        wait(945),
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P2 Quickening.
    {
      clones: [
        {
          roleLabel: 'Stalls in the grey field on his lane: he slams into it',
          actions: [
            ...crossWest,
            { kind: 'runTo', x: 620 },
            wait(215),
            { kind: 'jumpTo', x: 700 },
            { kind: 'wait', ticks: 20 },
          ],
        },
        {
          roleLabel:
            'First arrow of both overheat volleys, from the left pylon',
          actions: [
            ...crossWest,
            ...upLeft(550),
            { kind: 'face', dir: 1 },
            wait(385),
            { kind: 'fire' },
            ...downLeftSteps,
            { kind: 'runTo', x: 860 },
            { kind: 'runTo', x: 740 },
            wait(600),
            { kind: 'jumpTo', x: 700 },
            { kind: 'jumpTo', x: 660 },
            { kind: 'jumpTo', x: 550 },
            { kind: 'face', dir: 1 },
            wait(865),
            { kind: 'fire' },
            ...downLeftSteps,
          ],
        },
      ],
      finalPlayer: [
        ...crossWest,
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'runTo', x: 1166 },
        { kind: 'face', dir: -1 },
        wait(393),
        { kind: 'fire', up: true },
        ...upRight(1352),
        wait(700),
        { kind: 'runTo', x: 1300 },
        wait(780),
        { kind: 'runTo', x: 1262 },
        { kind: 'runTo', x: 1222 },
        wait(831),
        { kind: 'runTo', x: 1166 },
        { kind: 'face', dir: -1 },
        wait(873),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P3 Four Hands.
    {
      clones: [
        {
          roleLabel: 'First of each triple volley, from the left pylon',
          actions: [...crossWest, ...p3Volleys(560, 0)],
        },
        {
          roleLabel: 'Second of each triple volley, a step behind the first',
          actions: [...crossWest, ...p3Volleys(527, 8)],
        },
      ],
      finalPlayer: [
        ...crossWest,
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'runTo', x: 1166 },
        { kind: 'face', dir: -1 },
        wait(399),
        { kind: 'fire', up: true },
        ...upRight(1352),
        wait(720),
        ...downRight,
        { kind: 'runTo', x: 1166 },
        { kind: 'face', dir: -1 },
        wait(879),
        { kind: 'fire', up: true },
        ...upRight(1352),
        wait(1200),
        ...downRight,
        { kind: 'runTo', x: 1166 },
        { kind: 'face', dir: -1 },
        wait(1359),
        { kind: 'fire', up: true },
        { kind: 'waitForRegent', until: 'act', maxTicks: 60 },
        { kind: 'runTo', x: 1450 },
        { kind: 'jumpTo', x: 1650 },
        { kind: 'runTo', x: 1850, maxTicks: 400 },
      ],
    },
  ],
};
