import { SOVEREIGN_OF_HOURS } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import type { SovereignPhaseDef } from '../sovereign';
import { block, spawnOn } from './build';

/** The throne room's marble floor and the world's bottom. */
const FLOOR = 720;
const BOTTOM = 810;
/** Spawn (actor centre x) in every phase. */
const SPAWN_X = 80;
/**
 * The painted XV marks (actor centre x): a 45° shot from an actor's centre
 * (19 px above the floor) meets the keyhole (960, 450) from either one.
 */
const MARK_W = 709;
const MARK_E = 1211;

/**
 * The rehearsal Sovereign: his chest clock shut but for a hairline keyhole
 * (r 12, 150 px over his feet on the floating dais), a body the keyhole's
 * lines run through, and the remix's 2 s seal armour.
 */
const SOVEREIGN_REHEARSAL: typeof SOVEREIGN_OF_HOURS = {
  ...SOVEREIGN_OF_HOURS,
  powerText:
    'His hours come in pairs, and one undoes the other. Then, for 1.5 s, none at all.',
  power: {
    ...SOVEREIGN_OF_HOURS.power,
    body: { w: 120, h: 260 },
    chest: { up: 150, radius: 12 },
    armourTicks: 120,
  },
};

/** Phase 1 · Freeze × Haste (cycle 450). */
const FREEZE_HASTE: SovereignPhaseDef = {
  id: 'p1',
  hour: 'haste',
  rule: 'Freeze × Haste. Hasted, he catches every arrow into his ring and throws it back at its archer, except a twin loosed on the very tick of the one he catches: that volley is the Phase Break. Overheated, he catches nothing and any keyhole hit is a seal. A bow drawn when his freeze lands looses on the thaw.',
  freeze: { opening: 0, firstAt: 150, every: 450, hold: 60, windup: 45 },
  haste: { firstAt: 210, every: 450, windup: 0, ticks: 180, overheat: 60 },
  reset: { normal: 8, haste: 8, overheat: 8 },
  remix: {
    name: 'Freeze × Haste',
    cycle: 450,
    pausesNock: true,
    twins: true,
    seals: [{ kind: 'overheat' }, { kind: 'volley' }],
  },
};

/** Phase 2 · Stutter × Rewind (cycle 420). */
const STUTTER_REWIND: SovereignPhaseDef = {
  id: 'p2',
  hour: 'rewind',
  rule: 'Stutter × Rewind. His chime snaps echoes back 0.5 s, and the keyhole opens just after it: a seal. His rewind erases every arrow loosed in the 3 s before it and throws back the ones flying then. Two of those, from two archers, in the keyhole as it reopens are the Phase Break.',
  chimes: {
    firstAt: 100,
    every: 420,
    perCycle: 1,
    cycle: 420,
    windup: 36,
    snap: 30,
  },
  rewind: { firstAt: 300, every: 420, back: 180, telegraph: 45 },
  remix: {
    name: 'Stutter × Rewind',
    cycle: 420,
    seals: [
      { kind: 'window', from: 106, to: 136 },
      { kind: 'hits', from: 300, to: 330, count: 2, rewound: true },
    ],
  },
};

/** Phase 3 · The Stopped Hour (cycle 600). */
const STOPPED_HOUR: SovereignPhaseDef = {
  id: 'p3',
  hour: 'stutter',
  rule: 'The Stopped Hour. Freeze, rewind, haste and hex, a chime, and then 1.5 s in which he and his projectiles stand still and the keyhole is jammed open: three hits by three of you. Waste it and his scythe sweeps the floor.',
  freeze: { opening: 0, firstAt: 135, every: 600, hold: 60, windup: 45 },
  rewind: { firstAt: 240, every: 600, back: 180, telegraph: 45 },
  haste: { firstAt: 240, every: 600, windup: 45, ticks: 120, overheat: 0 },
  reset: { normal: 8, haste: 8, overheat: 8 },
  hexAt: 15,
  chimes: {
    firstAt: 442,
    every: 600,
    perCycle: 1,
    cycle: 600,
    windup: 36,
    snap: 30,
  },
  scythe: {
    firstAt: 550,
    every: 600,
    telegraph: 45,
    pxPerTick: 6,
    w: 24,
    h: 50,
    fromX: [960, 960],
    toX: [20, 1900],
  },
  remix: {
    name: 'The Stopped Hour',
    cycle: 600,
    stopped: { from: 460, to: 550 },
    seals: [{ kind: 'hits', from: 460, to: 550, count: 3 }],
  },
};

/**
 * Daily 89 · Sovereign's Rehearsal (plans/daily/challenges/daily_089.md),
 * Week 13 day 5: the Sovereign of Hours (stage 149) rehearsed, three
 * phases (one segment each), his hours paired. Rules: `sovereign.ts` with
 * the remix's per-phase options (`SovereignPhaseDef.remix`).
 *
 * He stands on a floating dais, his chest clock shut but for a hairline
 * keyhole (960, 450, r 12). A 45° arrow from a painted XV mark (centres 709
 * and 1211) threads it; anything else snaps on his armour. 5 seals: 2, 2, 1.
 *
 * - Freeze × Haste (cycle 450: freeze 150–209, hasted 210–389, overheated
 *   390–449). You loose from E at 378: it lands at 411 in the overheat (he
 *   catches nothing then): seal 1. The echoes walk to W and E (frozen in
 *   transit, so they play 60 late) and draw at recording 520: the second
 *   freeze (600) catches both bows drawn, and both loose on the thaw (660).
 *   He catches echo 1's arrow (681) and its twin, loosed on the same tick,
 *   gets through: seal 2 (693), the Phase Break.
 * - Stutter × Rewind (cycle 420: chime 100, keyhole 106–135, rewind at 300
 *   back to pt 120, keyhole 300–329). Cycle 2: echo 1 (snapped back 30 at
 *   the first chime) looses from W at 510 and you from E at 514. Echo 1's
 *   arrow breaks seal 3 (543); yours snaps on the armour (547). Both were
 *   flying at 540 (pt 120), so the rewind at 720 throws both back: hits at
 *   723 and 727 from two archers, seal 4. The chime at 520 replays echo 1's
 *   loose (540): too late to come back.
 * - The Stopped Hour (cycle 600: freeze 135–194, rewind 240, haste 285–404
 *   with the Lag Hex marked at 255, chime 442, the Stopped Hour 460–549).
 *   The echoes wait out of the hex's reach (x 560 and 600) until recording
 *   200, then walk to W and E. Echo 1 looses at recording 375, which plays
 *   at 435 and again at 465 (the chime replays it): 468, its second arrow a
 *   stagger. You hit at 503 and echo 2 (recording 400, world 490) at 523:
 *   three archers in the hour, seal 5. You walk out east. 2101 ticks.
 *
 * Changes from the doc:
 * - **A drawn bow the freeze catches looses on the thaw tick** (doc: its
 *   remaining nock ticks play after the thaw). The engine has no 9-tick
 *   nock (an arrow flies when FIRE is let go), so pausing the hold kept
 *   the echoes exactly as far apart as their recordings: echo 2 drawing 10
 *   ticks longer released at 680 to echo 1's 670 and both were caught
 *   (tested). Loosing on the thaw makes the freeze the synchroniser the
 *   doc describes: any two echoes drawn when it lands fly together.
 * - **Hasted, he lets through only a twin loosed on the same tick as the
 *   arrow he caught** (doc: any second arrow within 8 ticks). With the
 *   doc's reset, you were the volley's second arrow anywhere in a 17-tick
 *   band around echo 1's thaw loose (tested, ±8): phase 1 fell to one
 *   echo. Now that takes a release on the thaw tick itself (one tick,
 *   tested ±1 failing), as tight as recording two echoes together without
 *   the freeze (the doc's "hard way").
 * - **After the rewind only arrows it threw back count** (the doc's own
 *   reading, "only rewound arrows can land in that window", now a rule). A
 *   jump-shot from x 815 at its apex flies 20 ticks: loosed at 304 it landed
 *   at 323 inside the window (tested), so fresh arrows would have made seal
 *   4 without the rewind. They snap ("only the past").
 * - **Seal 4's two hits must come from two archers.** You alone sent two
 *   arrows back into the window (one from E at 506, one at 536 from the
 *   apex of a jump walking west off E; hits at 720 and 735, tested): zero
 *   echoes. An echo's chime double can't do it anyway (its two arrows fly
 *   exactly 30 ticks apart, the window is 30: 720 and 750, tested).
 * - **The rewind erases arrows loosed since its target tick** (the doc's
 *   rule; stage 149's rewind lets them fly on). He catches only while
 *   hasted (stage 149 also catches in the calm and the overheat), and
 *   overheated he catches nothing, as the doc says.
 * - **Marks aren't exclusive**: bodies pass through each other (an echo's
 *   head is solid only from above), so two actors can share a mark and
 *   phase 3 needs no handoff: echo 2 and you both shoot from E. Mid-air
 *   lines (the doc's "2-tick" jump-shots) last ~16 ticks near a jump's
 *   apex; they change timings, never the archer counts above.
 * - **Lag Hex**: marked at pt 255 on the nearest clean echo within 400 px
 *   (stage 149's rule, chosen at the mark), landing at 300 (doc: chosen at
 *   300). An echo on W then crawls through the hour (fires at 570, tested).
 * - Geometry: marks at 709 / 1211 (doc 712 / 1208: the line from an actor's
 *   centre, 19 px over the floor). Centres 695–722 and 1196–1228 thread the
 *   keyhole (tested; doc: 34 px bands). He's drawn 265 px tall so the
 *   keyhole sits 150 over his feet (stage 149's art scale puts his chest at
 *   57% of his height); body 120 × 260. His throws
 *   and the sweep stand still through the Stopped Hour (a throwback in
 *   flight at 460 lands at 550, tested). The sweep leaves his feet (x 960)
 *   both ways at pt 550 and is jumpable. No heartbeat pendulum, no gear
 *   rain, no staff ring (the doc's remix has none).
 * - Left out: the Ember Tip reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine field), the Crown of
 *   Echoes item (the Stopped Hour is its scripted stand-in), the Primer
 *   card, and the supplementary art (keyhole door, staff plant, dial hands,
 *   sepia frame, mark decals, hex-ring decal: code-drawn).
 */
export const DAILY_089: LevelDef = {
  id: 'daily-089-sovereigns-rehearsal',
  dayLabel: 'Daily 89 • The Rift Crown',
  title: 'Sovereign’s Rehearsal',
  subtitle: 'Every hour is a gift. Then he gives one back.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 1920,
  height: BOTTOM,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 40000,
  parMoves: 45,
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
  boss: { boss: SOVEREIGN_REHEARSAL, x: 960, y: 600, height: 265 },
  spawn: spawnOn(SPAWN_X - 14, FLOOR),
  segments: [
    {
      id: 'p1',
      title: 'Freeze × Haste',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p2',
      title: 'Stutter × Rewind',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p3',
      title: 'The Stopped Hour',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('sr-wall-w', 0, 0, 20, BOTTOM),
    block('sr-wall-e', 1900, 0, 20, BOTTOM),
    block('sr-floor', 20, FLOOR, 1880, BOTTOM - FLOOR),
    block('sr-dais', 860, 600, 200, 20),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only a 45° arrow from a painted XV mark threads the keyhole. Hasted, he catches every arrow but a twin loosed on the same tick; overheated, he catches nothing.',
    'Hold FIRE as the freeze lands: every echo it caught with a drawn bow looses on the thaw, on the same tick. Echoes play 1 s late after each freeze.',
    'His rewind throws back only the arrows flying 3 s before it, and erases the rest. Shoot into the chime’s opening and keep a partner arrow in the air with it.',
    'The Stopped Hour needs three archers. Echoes near him when he points the Lag Hex crawl through it; an echo’s last half-second before a chime plays twice.',
  ],
  sovereign: {
    heart: '',
    // No gear rain in the rehearsal (its floor is the sweep's).
    gearRain: {
      spots: [],
      volleys: [],
      firstAt: 1_000_000,
      every: 1,
      telegraph: 45,
      half: 0,
      floorY: FLOOR,
    },
    phases: [FREEZE_HASTE, STUTTER_REWIND, STOPPED_HOUR],
    marks: [MARK_W, MARK_E],
  },
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/**
 * Walk to a mark (stopping 3 px toward him), face the keyhole (a one-tick
 * step: you end at 714 on W, 1204 on E, inside the lines' bands) and
 * wait for a recording tick.
 */
const toMark = (x: number, at: number): WaypointAction[] => [
  { kind: 'runTo', x: x + (x < 960 ? 3 : -3) },
  { kind: 'face', dir: x < 960 ? 1 : -1 },
  wait(at),
];

export const DAILY_089_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Freeze × Haste.
    {
      clones: [
        {
          roleLabel:
            'Draws on W as the second freeze lands: looses on the thaw',
          actions: [
            ...toMark(MARK_W, 520),
            { kind: 'fire', up: true, holdTicks: 30 },
          ],
        },
        {
          roleLabel: 'Draws on E with it: the volley’s second arrow',
          actions: [
            ...toMark(MARK_E, 520),
            { kind: 'fire', up: true, holdTicks: 30 },
          ],
        },
      ],
      finalPlayer: [
        ...toMark(MARK_E, 362),
        { kind: 'fire', up: true },
        wait(720),
      ],
    },
    // P2 Stutter × Rewind.
    {
      clones: [
        {
          roleLabel: 'Shoots into the chime’s opening: seal 3, and back again',
          actions: [...toMark(MARK_W, 464), { kind: 'fire', up: true }],
        },
      ],
      finalPlayer: [
        ...toMark(MARK_E, 498),
        { kind: 'fire', up: true },
        wait(780),
      ],
    },
    // P3 The Stopped Hour.
    {
      clones: [
        {
          roleLabel: 'Out of the hex’s reach, then W: two arrows in the hour',
          actions: [
            { kind: 'runTo', x: 560 },
            wait(200),
            ...toMark(MARK_W, 359),
            { kind: 'fire', up: true },
          ],
        },
        {
          roleLabel: 'Out of reach, then E: the third archer',
          actions: [
            { kind: 'runTo', x: 600 },
            wait(200),
            ...toMark(MARK_E, 384),
            { kind: 'fire', up: true },
          ],
        },
      ],
      finalPlayer: [
        ...toMark(MARK_E, 454),
        { kind: 'fire', up: true },
        { kind: 'waitForSovereign', until: 'defeated', maxTicks: 200 },
        { kind: 'runTo', x: 1840, maxTicks: 300 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
};
