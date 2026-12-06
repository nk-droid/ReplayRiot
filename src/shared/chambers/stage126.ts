import { sanctumBell } from '../bells';
import { PHASE_DUCHESS } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The ballroom floor (top y) and the terraces' and balconies' tops. */
const FLOOR = 440;
const PERCH = 300;

/**
 * Stage 126 · The Phase Duchess (plans/campaign/stages/stage_126.md), the
 * Moonbloom Conservatory's ballroom, Region 6's finale. Rules:
 * `phaseDuchess.ts` (layers, layer-matched hits, the torn state, the bell
 * ring-out, Last Dance, the brides); bells: `bells.ts`; chains: `chain.ts`.
 *
 * - P1 The Veil (1 echo): you hit her now-pin from the west terrace; the
 *   echo ties her train to post-e in her echo-layer, slips out of the
 *   wail under her, hits her echo-pin 45° from the floor, and when she
 *   tears at her next phase change it takes the ghost pin as you take the
 *   solid one.
 * - P2 The Waltz (2 echoes): echo 1 is her Last Dance partner (it stalls
 *   when the dance ends); echo 2 hits her pin 45° from the floor as she
 *   waltzes past, stopping her by the bell; you hit her now-pin from the
 *   west terrace, ring the bell (ring-out) and hit her torn-veil pin.
 * - P3 Both Worlds (2 echoes): echo 1 and you strike both brides in their
 *   gaze; at the next inner turn echo 1 ties the echo-bride at post-cr as
 *   echo 2 ties the now-bride at post-cl; they snap together, torn, and
 *   echo 1 takes the ghost pin as you take the solid one. Then the vestry
 *   door.
 *
 * Changes from the doc (the owner's rules, physics, cheese):
 * - **The layers treat you and echoes differently** (the doc's core rule,
 *   as the slow field and the stutter): a recording is NOW while you play
 *   it and ECHO when it replays. Shown: "ON REPLAY: HIT" on shots that
 *   cross an open echo-layer pin, and the wail's preview.
 * - **P1 uses one echo** (doc: two): its echo-layer jobs are sequential.
 * - **P3's train rings are echo-layer, both** (doc: you tie the now-bride):
 *   only echoes tie the brides, so the two ties at one turn need two
 *   echoes (one chain each; the rings are never within one chain's reach,
 *   and a lone tie breaks before the other ring is offered within a run).
 * - **No echo is wailed** (doc: P1's echo 2 is shot after its tie).
 * - **The steps are one-way ledges** (doc: blocks to the floor): flush
 *   against their slabs they walled the floor beneath (no head room to
 *   hop them), stranding the spawn.
 * - **P2's echo shot is 45° from the floor** (doc: level from bal-l, which
 *   only rings the bell in the way); it all happens in cycle 0.
 * - **A partner freed mid-dance is dizzy** (60 ticks without arrows), so a
 *   Resonance-purified partner can't shoot her pin itself (one echo).
 * - The Moonbloom Seed is the collection relic; Quick-Release is the
 *   upgrade (`rewardUpgradeId`) and its card is taught on clear.
 */
export const STAGE_126: LevelDef = {
  id: 'phase-duchess',
  dayLabel: 'Lv 126 • Conservatory',
  title: 'The Phase Duchess',
  subtitle: 'You can touch her now. Your echoes can touch her then.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 14,
  parTimeMs: 42000,
  parMoves: 70,
  echoVault: true,
  corruption: true,
  teaches: [
    'phase-layers',
    'layer-matched-hits',
    'torn-state',
    'bell-ring-out',
    'quick-release',
  ],
  // No skin: the doc's void-knight is a starter skin every player owns.
  rewardUpgradeId: 'quick-release',
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  boss: {
    boss: PHASE_DUCHESS,
    x: 1440,
    y: FLOOR,
    height: 180,
    faceLeft: true,
  },
  rewardRelicId: 'moonbloom-seed',
  spawn: spawnOn(66, FLOOR),
  segments: [
    { id: 'p1', title: 'The Veil', spawn: spawnOn(66, FLOOR), maxClones: 2 },
    { id: 'p2', title: 'The Waltz', spawn: spawnOn(66, FLOOR), maxClones: 2 },
    {
      id: 'p3',
      title: 'Both Worlds',
      spawn: spawnOn(66, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('mc-wall-w', 0, 0, 20),
    block('mc-wall-e', 1900, 0, 20),
    block('mc-floor', 20, FLOOR, 1880),
    block('ter-w', 160, PERCH, 160, 40),
    ledge('step-w', 320, 370, 40),
    block('bal-l', 680, PERCH, 120, 40),
    ledge('step-cl', 800, 370, 40),
    ledge('step-cr', 1080, 370, 40),
    block('bal-r', 1120, PERCH, 120, 40),
    block('ter-e', 1600, PERCH, 160, 40),
    ledge('step-e', 1760, 370, 40),
  ],
  posts: [
    { id: 'post-w', x: 380, y: FLOOR },
    { id: 'post-cl', x: 740, y: FLOOR },
    { id: 'post-cr', x: 1180, y: FLOOR },
    { id: 'post-e', x: 1540, y: FLOOR },
  ],
  // The wedding bell: it cracks and falls at the end of the Waltz.
  bells: [sanctumBell('bell-moon', 960, 260)],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1830,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'NOW (violet) only you can touch her; ECHO (cyan) only your echoes can. Tie her train ring to a post in her echo-layer and she tears at her next phase change: you hit the solid pin, an echo the ghost pin.',
    'Last Dance takes the nearest echo: give her a partner so another echo can shoot her pin in the waltz. Ring the wedding bell as she waltzes past it to ring her out of the echo-layer.',
    'Two brides, one per layer, mirrored. Strike both pins in their gaze. Their trains belong to the past: two echoes must tie both at the same turn, and they snap together, torn.',
  ],
  duchess: [
    {
      rule: 'She alternates layers: NOW at the west mark (only you touch her), ECHO at the east (only echoes). Hit her pin in each layer. Tie her train in the echo-layer: she tears at her next phase change.',
      act: 'veil',
      marks: {
        now: { x: 480, y: FLOOR },
        echo: { x: 1440, y: FLOOR },
      },
      cycleTicks: 360,
      layer: ['bell-moon'],
    },
    {
      rule: 'Last Dance: she takes the nearest echo and waltzes it west under the bell, her pin open to your other echo. Ring the bell while she’s near it: she’s rung out into your layer, veil torn.',
      act: 'waltz',
      marks: {
        now: { x: 600, y: FLOOR },
        echo: { x: 1320, y: FLOOR },
      },
      cycleTicks: 420,
      bell: 'bell-moon',
      layer: ['bell-moon'],
    },
    {
      rule: 'Two brides mirror each other: NOW and ECHO. Strike both pins in their gaze. Their trains belong to the past: only echoes can tie them. Tie both at once and they snap together, torn.',
      act: 'brides',
      brides: { floorY: FLOOR, outer: 480, inner: 840, mirrorX: 960 },
      cycleTicks: 360,
    },
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** From the spawn up the west step onto the west terrace, at x. */
const upWest = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 300 },
  { kind: 'jumpTo', x: 340 },
  { kind: 'jumpTo', x },
];

export const STAGE_126_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 The Veil.
    {
      clones: [
        {
          roleLabel:
            'Ties her train in the echo-layer, then shoots both her echo pins',
          actions: [
            { kind: 'runTo', x: 1000 },
            wait(382),
            { kind: 'runTo', x: 1540, maxTicks: 600 },
            { kind: 'face', dir: -1 },
            wait(667),
            { kind: 'chain', action: 'fire', maxTicks: 0 },
            wait(671),
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 1299 },
            { kind: 'face', dir: 1 },
            wait(733),
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 1275 },
            { kind: 'face', dir: 1 },
            wait(798),
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 300 },
        { kind: 'jumpTo', x: 340 },
        { kind: 'jumpTo', x: 210 },
        { kind: 'face', dir: 1 },
        wait(178),
        { kind: 'fire' },
        wait(228),
        { kind: 'runTo', x: 1000, maxTicks: 400 },
        wait(560),
        { kind: 'runTo', x: 1581, maxTicks: 400 },
        { kind: 'face', dir: -1 },
        wait(798),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ],
    },
    // P2 The Waltz.
    {
      clones: [
        {
          roleLabel:
            'Her partner: taken to the Last Dance, stalls when it ends',
          actions: [{ kind: 'runTo', x: 1400, maxTicks: 400 }, wait(384)],
        },
        {
          roleLabel: 'Shoots her pin 45° from the floor as she waltzes past',
          actions: [
            wait(60),
            { kind: 'runTo', x: 960, maxTicks: 400 },
            wait(372),
            { kind: 'runTo', x: 873 },
            { kind: 'face', dir: 1 },
            wait(415),
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        ...upWest(176),
        { kind: 'face', dir: 1 },
        wait(170),
        { kind: 'fire' },
        wait(250),
        { kind: 'runTo', x: 819, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        wait(438),
        { kind: 'fire', up: true },
        { kind: 'waitForDuchess', until: 'ringout', maxTicks: 60 },
        { kind: 'runTo', x: 873 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ],
    },
    // P3 Both Worlds.
    {
      clones: [
        {
          roleLabel:
            'Strikes the echo-bride in their gaze, ties her train, then the ghost pin',
          actions: [
            { kind: 'runTo', x: 959, maxTicks: 400 },
            { kind: 'face', dir: 1 },
            wait(243),
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 700 },
            wait(380),
            { kind: 'runTo', x: 1000 },
            wait(512),
            { kind: 'runTo', x: 1196 },
            { kind: 'face', dir: -1 },
            wait(622),
            { kind: 'chain', action: 'fire', maxTicks: 0 },
            wait(626),
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 1125 },
            { kind: 'face', dir: -1 },
            wait(640),
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 25 },
          ],
        },
        {
          roleLabel: 'Ties the now-bride’s train at post-cl at the same turn',
          actions: [
            { kind: 'runTo', x: 812, maxTicks: 400 },
            { kind: 'jumpTo', x: 820 },
            { kind: 'jumpTo', x: 770 },
            wait(330),
            { kind: 'runTo', x: 660 },
            { kind: 'runTo', x: 600 },
            wait(470),
            { kind: 'runTo', x: 740 },
            wait(512),
            { kind: 'runTo', x: 690 },
            wait(585),
            { kind: 'runTo', x: 730 },
            { kind: 'face', dir: 1 },
            wait(622),
            { kind: 'chain', action: 'fire', maxTicks: 0 },
            wait(626),
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 812, maxTicks: 400 },
        { kind: 'jumpTo', x: 820 },
        { kind: 'jumpTo', x: 770 },
        { kind: 'face', dir: 1 },
        wait(262),
        { kind: 'fire' },
        wait(330),
        { kind: 'runTo', x: 660 },
        { kind: 'runTo', x: 600 },
        wait(470),
        { kind: 'runTo', x: 740 },
        wait(512),
        { kind: 'runTo', x: 690 },
        wait(585),
        { kind: 'runTo', x: 819 },
        { kind: 'face', dir: 1 },
        wait(646),
        { kind: 'fire', up: true },
        { kind: 'waitForDuchess', until: 'act', maxTicks: 60 },
        { kind: 'runTo', x: 1830, maxTicks: 400 },
      ],
    },
  ],
};
