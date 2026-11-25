import { MIRROR_MATRON } from '../bosses';
import type { LevelDef, SwitchDef } from '../levels';
import type { MatronBallDef, MatronPhaseDef } from '../mirrorMatron';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The ballroom floor. */
const FLOOR = 480;
/** The balconies' tops (west WB, east EB) and the runner's ledge RL. */
const BALCONY = 280;
const RL_TOP = 320;
/** The beams' line, level with her raised hand-mirrors. */
const BEAM_Y = 200;

/** The Ball's beat (both phases). */
const BEAT: Omit<MatronBallDef, 'danceCard' | 'bars'> = {
  barTicks: 300,
  glideTicks: 60,
  curtsy: { from: 150, ticks: 90 },
  shard: { windupTicks: 45, ringRadius: 30 },
  body: { halfW: 40, h: 280, coreW: 16 },
};

/** Campaign fields the Ball leaves unused (`MatronPhaseDef.ball`). */
const UNUSED: Pick<
  MatronPhaseDef,
  'floorY' | 'cycleTicks' | 'firstWindup' | 'pools' | 'balconies'
> = {
  floorY: FLOOR,
  cycleTicks: 300,
  firstWindup: 0,
  pools: [],
  balconies: [],
};

const plate = (
  id: string,
  x: number,
  y: number,
  width: number,
  color: SwitchDef['color'],
  partners = false
): SwitchDef => ({
  id,
  x,
  y,
  width,
  color,
  label: id.toUpperCase(),
  wirePoints: [],
  enemyWeight: 'none',
  ...(partners ? { acceptsReflections: true } : {}),
});

/**
 * Daily 69 · Matron's Ball (plans/daily/challenges/daily_069.md), Week 10
 * day 6: the Mirror Matron rehearsed as a two-phase Ball. Rules:
 * `mirrorMatron.ts` (`MatronPhaseDef.ball`). Every echo has a glass partner
 * at its mirror point across *her* (2·her x − its x); partners weigh the
 * plates on her east balcony, which no one can reach. A bar is 300 ticks
 * after a 90-tick opening; she curtsies 150–239 into each bar, and 45 ticks
 * before every downbeat she paints a ring at the feet of the echo nearest
 * her, where a shard lands on the downbeat (Mirror strain: the partner is
 * gone).
 * - The Minuet (2 seals): echo 1 climbs to the west balcony and stops on
 *   PW (EW lights); its partner stands on PE in the same tick (EE lights).
 *   In bar 1's curtsy (249) both beams reach both hand-mirrors: Phase
 *   Break. 249 ticks.
 * - The Waltz (3 seals): the dance card is 960, 960, 1040, 1040, 880, 880
 *   and she glides to each bar's mark on its downbeat. The spotlight burns
 *   down onto her heart while PE3, PX3 (partners) and PW3 (you, on RL) are
 *   all held. Echo A (slot 1) stands on 360, then 520, then 200; echo B
 *   (slot 2) on 200, 360, 40, always west of A, so every ring is A's and A
 *   steps out of it (390, 690, 990; it is walking at 90 and 1290).
 *   Spotlight hits in bars 1 (269, when B reaches 200), 3 (841) and 5
 *   (1441, a transfix): your Resonance Arrow from PW3 lands in her heart at
 *   1451, she shatters, and you walk under the east balcony to the portal
 *   (1723). 1972 ticks in all (32.9 s).
 *
 * Changes from the doc:
 * - The engine is the campaign Matron with a Ball switched on per phase
 *   (`MatronPhaseDef.ball`), plates that take partners
 *   (`SwitchDef.acceptsReflections`) and per-phase plates and beams (the
 *   phase `layer`s). The doc's `power: { kind: 'reflection-ball' }` would
 *   have been a new boss; stage 73 and 146 run exactly as before. The
 *   spotlight is the Ball's (`spotlight.plates`), not a `LaserDef`.
 * - The dance card has six bars (`bars: 6`): at bar 7 the music stops and
 *   the phase fails. With the doc's repeating card, echoes that never move
 *   (360 and 200) got spotlight hits in bars 1, 7 and 13 and escaped at
 *   4131 ticks, inside the 90 s attempt: the moving axis never mattered.
 * - The shard strikes every echo above its ring (up to 240 px), not only
 *   one standing in it: a lobbed shard falls through a jump. With a strike
 *   only 30 px up, echo A hopped on the spot at the 390 downbeat and kept
 *   its partner (tested).
 * - The balconies are slabs (WB 40 px, EB 100 px thick) over the floor:
 *   the doc's spawn (60, 480) was inside its solid WB, and its portal
 *   (1880, 480) inside its solid EB. EB is glass (`material`), so an
 *   Anchor Arrow would snap on it; no arrow line from west of her reaches
 *   it anyway.
 * - The beams end at her hand-mirrors (EW 20 → 900, EE 1900 → 1020) in
 *   place of the doc's "the boss body truncates the beam": in the Minuet
 *   she never leaves 960.
 * - Touching her, or her spotlight's column, also shatters an echo (doc:
 *   you only), so an echo recorded alive is never killed on replay.
 * - The doc's "on WB x 280 by tick 200" is 860 px of path with three hops:
 *   echoes reach the balcony at 210, so bar 1's hit comes when echo B
 *   reaches 200 (269), still inside the curtsy (240–329).
 * - No paradox snags (`corruption` unset, as in stage 73): the shard's
 *   Mirror strain needs none.
 * - The portal is at 1840 under EB (doc 1880: the floor's edge).
 * - Left out: the Ember Tip reward (no engine field), the curtsy, glide and
 *   shard-throw sprite frames (drawn with the main sheet's taunt, rise,
 *   wind-up and cast frames), and the Paradox Lens previews.
 */
export const DAILY_069: LevelDef = {
  id: 'daily-069-matrons-ball',
  dayLabel: 'Daily 69 • Hall of Glass',
  title: 'Matron’s Ball',
  subtitle: 'Your partners hold her plates.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 34000,
  parMoves: 50,
  echoVault: false,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, bind: true, quickRelease: true },
  // Her figure is drawn 300 px tall, feet on the floor.
  boss: { boss: MIRROR_MATRON, x: 960, y: FLOOR, height: 300 },
  spawn: spawnOn(46, FLOOR),
  segments: [
    {
      id: 'minuet',
      title: 'The Minuet',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
    {
      id: 'waltz',
      title: 'The Waltz',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
  ],
  matron: [
    {
      ...UNUSED,
      rule: 'Every echo has a glass partner across her, on her east balcony, and partners hold her plates there. Light both beams in one curtsy: both hand-mirrors must shatter together.',
      seals: 2,
      phaseBreak: { kind: 'pair-strike' },
      openingTicks: 90,
      layer: ['pw', 'pe', 'ew', 'ee'],
      ball: {
        ...BEAT,
        danceCard: [960],
        hands: { ahead: 60, up: FLOOR - BEAM_Y, radius: 16 },
      },
    },
    {
      ...UNUSED,
      rule: 'She glides to the dance card’s mark on every downbeat, and every partner moves with her. Hold all three spotlight plates in three curtsies (her heart is armoured the bar after a hit), then a Resonance Arrow into her transfixed heart. Step out of each shard’s ring.',
      seals: 3,
      phaseBreak: { kind: 'transfix' },
      openingTicks: 90,
      layer: ['pe3', 'px3', 'pw3'],
      ball: {
        ...BEAT,
        danceCard: [960, 960, 1040, 1040, 880, 880],
        bars: 6,
        spotlight: {
          railY: 40,
          plates: ['pe3', 'px3', 'pw3'],
          heart: { up: 180, radius: 24 },
          armourBars: 1,
          transfixTicks: 60,
        },
      },
    },
  ],
  platforms: [
    block('mb-wall-w', 0, 0, 20),
    block('mb-wall-e', 1900, 0, 20),
    block('mb-floor', 20, FLOOR, 1880),
    // The west balcony and its two steps; your ledge over them.
    block('mb-wb', 20, BALCONY, 500, 40),
    ledge('mb-s2', 520, 360, 80),
    ledge('mb-s1', 600, 420, 80),
    block('mb-rl', 700, RL_TOP, 80, 20),
    // Her mirror wall: the east balcony, with no stair and a glass face.
    { ...block('mb-eb', 1400, BALCONY, 500, 100), material: 'glass' },
  ],
  switches: [
    plate('pw', 240, BALCONY, 80, 'amber'),
    plate('pe', 1600, BALCONY, 80, 'amber', true),
    plate('pe3', 1520, BALCONY, 80, 'magenta', true),
    plate('px3', 1680, BALCONY, 80, 'magenta', true),
    plate('pw3', 710, RL_TOP, 60, 'magenta'),
  ],
  lasers: [
    {
      id: 'ew',
      x1: 20,
      y1: BEAM_Y,
      x2: 900,
      y2: BEAM_Y,
      controlledBySwitchIds: ['pw'],
      onWhileHeld: true,
    },
    {
      id: 'ee',
      x1: 1900,
      y1: BEAM_Y,
      x2: 1020,
      y2: BEAM_Y,
      controlledBySwitchIds: ['pe'],
      onWhileHeld: true,
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The portal under her balcony opens when the last seal breaks.
  exit: {
    x: 1840,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Every echo has a glass partner across her: 2 × her x − its x. Partners weigh the plates on her balcony; you have none.',
    'The dance card on the floor shows where she stands each bar. Move your echoes so their partners land on the plates again.',
    'A ring marks where the next shard lands: on the echo nearest her. Step out of it before the downbeat.',
    'The heart is armoured the bar after a spotlight hit. The third hit transfixes it for one second: Resonance, level from your ledge.',
  ],
};

/** Spawn → S1 → S2: short hops up the two steps. */
const toS2: WaypointAction[] = [
  { kind: 'runTo', x: 585 },
  { kind: 'jumpTo', x: 650, holdJumpTicks: 6 },
  { kind: 'jumpTo', x: 580, holdJumpTicks: 7 },
];

/** Spawn → the west balcony, then along it to centre x `mark`. */
const toBalcony = (mark: number): WaypointAction[] => [
  ...toS2,
  { kind: 'jumpTo', x: 470, holdJumpTicks: 10 },
  { kind: 'runTo', x: mark },
];

/**
 * Out of the shard's ring: from `ring` ticks (when it's painted) walk to
 * `to`, wait out the downbeat at `beat`, then walk to `then`.
 */
const dodge = (
  ring: number,
  to: number,
  beat: number,
  then: number
): WaypointAction[] => [
  { kind: 'waitUntil', tick: ring },
  { kind: 'runTo', x: to },
  { kind: 'waitUntil', tick: beat + 1 },
  { kind: 'runTo', x: then },
];

export const DAILY_069_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Stands on PW: EW lights, and its partner on PE lights EE',
          actions: [...toBalcony(280), { kind: 'wait', ticks: 120 }],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 300 }],
    },
    {
      clones: [
        {
          roleLabel: 'Echo A (partner → PE3): 360, 520, 200, out of every ring',
          actions: [
            ...toBalcony(360),
            ...dodge(345, 420, 390, 520),
            ...dodge(645, 460, 690, 520),
            ...dodge(945, 460, 990, 520),
            { kind: 'waitUntil', tick: 1200 },
            { kind: 'runTo', x: 200 },
            { kind: 'waitUntil', tick: 1540 },
          ],
        },
        {
          roleLabel: 'Echo B (partner → PX3): 200, 360, 40, west of A',
          actions: [
            ...toBalcony(200),
            { kind: 'waitUntil', tick: 430 },
            { kind: 'runTo', x: 360 },
            { kind: 'waitUntil', tick: 1000 },
            { kind: 'runTo', x: 40 },
            { kind: 'waitUntil', tick: 1540 },
          ],
        },
      ],
      finalPlayer: [
        ...toS2,
        { kind: 'jumpTo', x: 740, holdJumpTicks: 12 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1436 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'waitForMatron', until: 'defeated', maxTicks: 120 },
        { kind: 'runTo', x: 1840, maxTicks: 500 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
