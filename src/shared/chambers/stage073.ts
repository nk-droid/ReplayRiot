import { MIRROR_MATRON } from '../bosses';
import type { LevelDef } from '../levels';
import type { MatronPhaseDef } from '../mirrorMatron';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The ballroom floor (every phase). */
const FLOOR = 420;

/** Her Looking Pools and the balconies at her eye level (every phase). */
const HALL: Pick<MatronPhaseDef, 'floorY' | 'pools' | 'balconies'> = {
  floorY: FLOOR,
  pools: [
    { id: 'pool-L', x: 60, w: 100 },
    { id: 'pool-R', x: 1730, w: 100 },
  ],
  balconies: ['balc-L', 'balc-R'],
};

/**
 * Stage 73 · The Mirror Matron (plans/campaign/stages/stage_073.md), the
 * Hall of Mirrors' finale. Rules: `mirrorMatron.ts`.
 *
 * Every body has a glass Reflection across the hall (x' = 1920 − x) that
 * kills anyone else it touches. She watches the oldest clean body (a
 * balcony first), so her screaming back face points away from it: a Stun
 * Arrow there during a Shard Volley's wind-up or cast staggers her, and in
 * the 180-tick window her Looking Pools cloud.
 * - P1 The Receiving Line (3 seals): echo 1 walks west through lever-L (the
 *   folded beam comes on, down into pool-L) and stops at 200: she watches
 *   it. You run to the east rose tile (1176) and loose 45° at her back; the
 *   clouded pool-L takes the beam the same tick.
 * - P2 The Waltz (3 seals): echo 1 climbs to balc-L (she watches it). You
 *   stagger her from the east rose tile. At 330 the Waltz swaps every body
 *   with its Reflection: echo 1 lands on the stairless balc-R and looses
 *   level into refl-R, which turns the arrow down into the clouded pool-R.
 *   (You are swapped too, onto the west rose tile.)
 * - P3 Heartglass (3 seals): echo 1 walks to the west heart tile (819); you
 *   hop its Reflection, stagger her from 1176, and echo 1's Resonance Arrow
 *   cracks the heartglass from the front. The mirror door on the dais opens.
 *
 * Changes from the doc (the owner's rules and physics):
 * - **You are a body like your echoes:** you have a Reflection too, a body
 *   touching anyone else's Reflection dies (doc: only you), and the Waltz
 *   swaps you as well. Otherwise an echo would replay a different hall than
 *   the one its recorder saw: in the doc's P2 the archer fires "in the hall"
 *   while recording and from balc-R in replay. Here the recorder is
 *   delivered to balc-R too, and the replay matches it tick for tick.
 * - **She watches the oldest clean body** (doc: the newest echo, then you).
 *   You are the newest body, so "newest" would read differently while you
 *   record an echo than in its replay; "oldest" doesn't.
 * - Volleys come 60 ticks later (first wind-up 240, doc 150/180) and the
 *   Waltz with them (P2 330, P3 390): from the spawn you can't reach the
 *   rose tile before ~226, so the doc's windows closed before you arrived.
 * - The P3 decoy (echo 2) is left out: a stagger cancels both fans, so it
 *   was never needed, and every echo must be.
 * - No paradox snags (`corruption` unset): Waltzed echoes play their
 *   recorded path, so they never drift.
 * - A Looking Pool hit while not clouded swallows the arrow (doc: reflects
 *   it back). Only the phase's own pool breaks.
 * - refl-L is a "\" block centred on the beam (doc: angle 45 at its corner,
 *   which would send the beam up). lever-L drives the beam inverted
 *   (`LaserDef.onWhileHeld`): knocked over westward, the beam comes on.
 * - She is drawn 220 px tall from the main sheet (≈ 0.47×); every effect is
 *   code-drawn (no supplementary sheet exists). The ring under balc-R
 *   (Chain II only) is left out.
 */
export const STAGE_073: LevelDef = {
  id: 'mirror-matron',
  dayLabel: 'Lv 73 • Mirrors',
  title: 'The Mirror Matron',
  subtitle: 'She only feels what comes from behind, or through glass.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 24000,
  parMoves: 30,
  echoVault: true,
  teaches: ['reflections', 'shard-volley', 'waltz', 'looking-pool'],
  quiver: { stun: 4, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  // Her ≈ 467 px figure is drawn 220 px tall (≈ 0.47×), feet on the dais.
  boss: { boss: MIRROR_MATRON, x: 960, y: 380, height: 220 },
  spawn: spawnOn(280, FLOOR),
  segments: [
    {
      id: 'receiving-line',
      title: 'The Receiving Line',
      spawn: spawnOn(280, FLOOR),
      maxClones: 2,
    },
    {
      id: 'the-waltz',
      title: 'The Waltz',
      spawn: spawnOn(280, FLOOR),
      maxClones: 2,
    },
    {
      id: 'heartglass',
      title: 'Heartglass',
      spawn: spawnOn(280, FLOOR),
      maxClones: 2,
    },
  ],
  matron: [
    {
      ...HALL,
      rule: 'Every body has a Reflection that kills on touch. She faces your oldest echo: shoot her screaming back face during a Shard Volley, and her clouded pool takes the reflected beam. Knock lever-L over first.',
      seals: 3,
      phaseBreak: { kind: 'pool', pool: 'pool-L' },
      openingTicks: 90,
      cycleTicks: 360,
      firstWindup: 240,
    },
    {
      ...HALL,
      rule: 'On the Waltz every body swaps places with its Reflection. Whoever stands on the west balcony lands on the east one: bank an arrow off the mirror into her clouded pool.',
      seals: 3,
      phaseBreak: { kind: 'pool', pool: 'pool-R' },
      openingTicks: 90,
      cycleTicks: 480,
      firstWindup: 240,
      waltz: { first: 330, every: 480 },
    },
    {
      ...HALL,
      rule: 'Two fans now. Stagger her, then crack the heartglass from the front with a Resonance Arrow while she reels.',
      seals: 3,
      phaseBreak: { kind: 'heart' },
      openingTicks: 90,
      cycleTicks: 480,
      firstWindup: 240,
      doubleFan: true,
      waltz: { first: 390, every: 480 },
    },
  ],
  platforms: [
    block('mm-wall-w', 0, 0, 25),
    block('mm-wall-e', 1895, 0, 25),
    block('mm-floor', 25, FLOOR, 1870),
    // Her dais (the mirror door opens in it).
    block('mm-dais', 880, 380, 160, 40),
    // The west stair up to the balcony; the east stair fell long ago.
    ledge('s1', 320, 340, 80),
    ledge('s2', 400, 270, 80),
    ledge('balc-L', 480, 200, 200),
    ledge('balc-R', 1240, 200, 200),
  ],
  // The wall laser folds down into pool-L; refl-R turns a balcony arrow down
  // into pool-R.
  mirrors: [
    { id: 'refl-L', x: 90, y: 60, angle: 135 },
    { id: 'refl-R', x: 1760, y: 161, angle: 135 },
  ],
  lasers: [
    {
      id: 'laser-L',
      x1: 25,
      y1: 80,
      x2: 110,
      y2: 80,
      controlledBySwitchIds: ['lever-L'],
      onWhileHeld: true,
      reflect: true,
    },
  ],
  levers: [
    { id: 'lever-L', x: 240, y: FLOOR, state: 'left', targets: ['laser-L'] },
  ],
  switches: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The mirror door on the dais opens when the last seal breaks.
  exit: {
    x: 960,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Every body has a Reflection across the hall, you too. Touching anyone else’s kills you; an arrow shatters one for 4 s.',
    'She faces your oldest echo. Shoot her screaming back face from the other side while a volley winds up.',
    'While she reels, her pools cloud: have the beam on (phase 1) or an arrow on its way (phase 2) first.',
    'The Waltz swaps everyone with their Reflection. Record on the west what must happen on the east.',
  ],
};

/** Spawn to the east rose tile, hopping onto and off her dais. */
const toRoseTile: WaypointAction[] = [
  { kind: 'runTo', x: 850 },
  { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
  { kind: 'runTo', x: 1176 },
];

/** From the east rose tile, 45° at her back face. */
const staggerHer: WaypointAction[] = [
  { kind: 'face', dir: -1 },
  { kind: 'fire', up: true },
];

export const STAGE_073_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel:
            'Knocks lever-L over (the beam comes on) and stays west: she watches it',
          actions: [{ kind: 'runTo', x: 214 }],
        },
      ],
      finalPlayer: [...toRoseTile, ...staggerHer, { kind: 'wait', ticks: 20 }],
    },
    {
      clones: [
        {
          roleLabel:
            'Climbs to balc-L; the Waltz delivers it to balc-R and it banks an arrow into pool-R',
          actions: [
            { kind: 'wait', ticks: 90 },
            { kind: 'runTo', x: 300 },
            { kind: 'jumpTo', x: 360 },
            { kind: 'jumpTo', x: 440 },
            { kind: 'jumpTo', x: 520 },
            { kind: 'runTo', x: 594 },
            { kind: 'waitForMatron', until: 'waltzed' },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 2 },
          ],
        },
      ],
      finalPlayer: [...toRoseTile, ...staggerHer, { kind: 'wait', ticks: 240 }],
    },
    {
      clones: [
        {
          roleLabel:
            'Walks to the west heart tile (she watches it) and looses Resonance into the heartglass',
          actions: [
            { kind: 'wait', ticks: 60 },
            { kind: 'runTo', x: 819 },
            { kind: 'waitUntil', tick: 300 },
            { kind: 'fire', up: true, arrow: 'resonance' },
            { kind: 'wait', ticks: 2 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 850 },
        { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1030 },
        // Off the dais over echo 1's Reflection (it stands at 1101).
        { kind: 'jumpTo', x: 1176 },
        ...staggerHer,
        { kind: 'waitForMatron', until: 'defeated' },
        // Her Reflections are gone: back onto the dais to the mirror door.
        { kind: 'runTo', x: 1060 },
        { kind: 'jumpTo', x: 990 },
        { kind: 'runTo', x: 960 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
