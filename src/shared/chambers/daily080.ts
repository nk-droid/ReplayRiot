import type { BellringerPhaseDef, Reversal } from '../bellringer';
import { BELLRINGER_OF_REVERSAL } from '../bosses';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The tower floor and the world's bottom. */
const FLOOR = 720;
const BOTTOM = 810;
/** Spawn (actor centre x), east of the post-lock lever LV. */
const SPAWN_X = 280;
const LV_X = 100;
/** Gallery-W's top: the crown loop (947, 507) is level with a hand on it. */
const GALLERY = 526;
/** Post GW on the gallery (the crown) and post FW on the floor (the clapper). */
const GW_X = 800;
const FW_X = 808;
/**
 * The rosette niche: a metal booth on the floor whose door (the hatch) and
 * slit (the rosette shutter RS) are one shutter. A 45° arrow from inside it
 * flies through RS into the crack (903, 549).
 */
const NICHE_X = 708;
const NICHE_ROOF = 624;
const NICHE_IN = 750;
/** Crate K under the ceiling plate CP (the vault's underside is y 60). */
const K_X = 1180;
const CEILING = 60;

/** The ring clock (every phase): the peal at 120, then rings 480, 960, 1440. */
const FIRST_RING = 480;
const CYCLE = 480;

const metal = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/** The niche: its door shuts and its slit RS opens while CP is held. */
const niche: PlatformDef[] = [
  metal(block('br-niche-roof', NICHE_X, NICHE_ROOF, 84, 16)),
  {
    id: 'br-hatch',
    x: NICHE_X,
    y: NICHE_ROOF + 16,
    width: 16,
    height: FLOOR - NICHE_ROOF - 16,
    style: 'bridge',
    controlledBySwitchId: 'cp',
    behavior: 'extend',
    material: 'metal',
    skin: 'portcullis',
  },
  metal(block('br-niche-lintel', NICHE_X + 68, NICHE_ROOF + 16, 16, 10)),
  {
    id: 'br-rosette',
    x: NICHE_X + 68,
    y: NICHE_ROOF + 26,
    width: 16,
    height: 36,
    style: 'bridge',
    controlledBySwitchId: 'cp',
    behavior: 'retract',
    material: 'metal',
  },
  metal(block('br-niche-sill', NICHE_X + 68, NICHE_ROOF + 62, 16, 34)),
];

/** The peal board on the east wall (drawn). */
const BOARD = { x: 1500, y: 150, w: 200, h: 250 };

const phase = (
  rule: string,
  order: Reversal[],
  lv: 'right' | 'left'
): BellringerPhaseDef => ({
  rule,
  seals: ['hush', 'stun'],
  order,
  firstRing: FIRST_RING,
  cycle: CYCLE,
  layer: [],
  levers: { lv },
  rosette: 'br-rosette',
  pealBoard: BOARD,
});

/**
 * Daily 80 · Bellringer's Round (plans/daily/challenges/daily_080.md),
 * Week 12 day 3: the Bellringer of Reversal (stage 102) rehearsed. Rules:
 * `bellringer.ts`, plus the remix's per-phase options (`levers`, `rosette`,
 * `pealBoard`), post locks (`ChainPostDef.lockedBy`) and a ceiling plate
 * (`SwitchDef.ceiling`).
 *
 * Every phase he peals at 120 and rings at 480, 960 and 1440, applying his
 * row of the peal board in turn. A Hush (the crown loop tied at post GW on
 * gallery-W and the clapper ring tied at post FW on the floor, both at the
 * strike) cancels that ring's reversal and opens the crack for 180 ticks;
 * one Stun Arrow in it is the Phase Break (two seals a phase, six in all).
 * The crack takes only arrows that flew through the rosette shutter RS, the
 * slit in the east wall of the rosette niche (a metal booth on the floor:
 * a 45° shot from inside meets the crack). RS is open while crate K, fallen
 * up under an Upfall, holds the ceiling plate CP, and the same shutter then
 * closes the niche's door. The posts hold a knot only while lever LV is on
 * (armed right); walking right through it turns it off, left turns it on.
 *
 * - Rounds (Turnabout, Upfall, Counterlever; LV on): the peal turns Left and
 *   Right for everyone. You walk into the niche; the 480 Upfall throws K
 *   onto CP (556), RS opens and the door shuts behind you. Echo 1 ties the
 *   crown from GW and echo 2 the clapper from FW (891, 889): the 960
 *   Counterlever, which would have turned LV off, is hushed. Your arrow
 *   lands at 996.
 * - First change (Upfall, Turnabout, Counterlever; LV off): the peal is the
 *   Upfall (CP at 196), so you are in the niche by then. Echo 1 walks left
 *   through LV (40, on), hops back over it and ties the clapper; echo 2 ties
 *   the crown; the 480 Turnabout is hushed and your arrow lands at 516. The
 *   slow line also wins: let 480 and 960 through (the Counterlever turns LV
 *   on) and Hush the 1440 Upfall that would drop K (1476, tested).
 * - Second change (Counterlever, Upfall, Turnabout; LV on): the peal turns
 *   LV off. Echo 1 walks left through it at 162 and climbs to GW, echo 2
 *   goes to FW, the 480 Upfall opens RS, the 960 Turnabout is hushed and
 *   your arrow at 996 splits the bell. K falls, the door opens, and you walk
 *   to the portal (1391). Not re-arming only costs time: the ties slip at
 *   960, the 1440 Counterlever turns LV on, and the 1920 Upfall can be
 *   hushed (1956, tested).
 *
 * Changes from the doc:
 * - **Every phase takes three bodies** (the doc's clone table, now forced):
 *   the niche's door shuts as RS opens, and the crack takes only arrows
 *   through RS (`rosette`). With the door always open, the clapper tier
 *   tied at FW, walked into the niche and shot: one echo cleared Rounds
 *   (1014, tested). Without the rosette rule, the same tier's jump-shot from
 *   beside FW hit the crack (998, tested). The doc's rosette was a slit on
 *   gallery-W 20 px from the crown tier, and its 45° line passed above the
 *   crack (arrows fly level or 45° up only).
 * - **The niche, its shutter and gallery-W are metal**, which snaps Anchor
 *   Arrows. In a stone niche you put an Anchor Arrow in its sill, hooked the
 *   crown 45° through the open rosette and tied it at that ring, a knot no
 *   lever locks: one echo cleared Rounds (1002, tested). A ring in the
 *   gallery's face would have been an unlocked knot for the crown too.
 * - **LV is at x 100, west of the spawn** (doc 300, east of it). A lever
 *   armed right turns off when a body walks right through it (the catalog
 *   rule), so with the doc's layout the first echo east locked the posts in
 *   Rounds (tested: walking west then east through LV, 64, the ties slip).
 * - **Turnabout turns you too** (stage 102's rule: what you record is what
 *   replays). You record mirrored by playing with the keys swapped.
 * - **The clock**: rings at 480, 960, 1440 (doc 720, 1320, 1920). With the
 *   archer shut in the niche from the Upfall on, the doc's clock idled 6 s
 *   more per phase.
 * - **Geometry**: he's drawn 224 px tall (stage 102's art scale) with his
 *   feet on the floor, so the crown is (947, 507), the clapper (887, 622)
 *   and the crack (903, 549). Gallery-W's top is 526 (doc 490), GW 800,
 *   FW 808, the niche 708–792, spawn x 280 (doc 120). K sits under CP
 *   (1180–1240, under the vault at 60) as in the doc.
 * - The Hush seals are the doc's; his Mallet Sweep hits echoes too (stage
 *   102's rule), but nobody needs to stand in front of him.
 * - Left out: the Lull Feather reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine field), the Chrono
 *   Lance's second crack arrow in the last window (without the Lance it
 *   breaks nothing), and the art for the board, the ceiling plate, the
 *   shutter and the padlocks (code-drawn).
 */
export const DAILY_080: LevelDef = {
  id: 'daily-080-bellringers-round',
  dayLabel: 'Daily 80 • Warden Rehearsals II',
  title: 'Bellringer’s Round',
  subtitle: 'Read the board. Hush what undoes you.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 1920,
  height: BOTTOM,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 60000,
  parMoves: 80,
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
  boss: { boss: BELLRINGER_OF_REVERSAL, x: 960, y: FLOOR, height: 224 },
  spawn: spawnOn(SPAWN_X - 14, FLOOR),
  segments: [
    {
      id: 'rounds',
      title: 'Rounds',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
    {
      id: 'first-change',
      title: 'First Change',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
    {
      id: 'second-change',
      title: 'Second Change',
      spawn: spawnOn(SPAWN_X - 14, FLOOR),
      maxClones: 2,
    },
  ],
  bellringer: [
    phase(
      'Rounds: Turnabout, Upfall, Counterlever. Let the Upfall throw the crate onto the ceiling plate: the rosette opens and the niche door shuts behind your archer. Hush the Counterlever, or LV drops and the posts let go.',
      ['turnabout', 'upfall', 'counterlever'],
      'right'
    ),
    phase(
      'First change: Upfall, Turnabout, Counterlever. The peal opens the rosette, so be in the niche before the crate lands. LV starts off: walk left through it, or wait for the Counterlever and Hush the Upfall that would shut the rosette.',
      ['upfall', 'turnabout', 'counterlever'],
      'left'
    ),
    phase(
      'Second change: Counterlever, Upfall, Turnabout. The peal drops LV: walk left through it again. Let the Upfall open the rosette and Hush the Turnabout.',
      ['counterlever', 'upfall', 'turnabout'],
      'right'
    ),
  ],
  platforms: [
    block('br-wall-w', 0, 0, 20, BOTTOM),
    block('br-wall-e', 1900, 0, 20, BOTTOM),
    block('br-floor', 20, FLOOR, 1880, BOTTOM - FLOOR),
    // The vault: the ceiling plate CP is under it.
    block('br-vault', 20, CEILING - 20, 1880, 20),
    // The stair to gallery-W (post GW at its east end: the crown).
    ledge('br-st1', 440, 652, 80),
    ledge('br-st2', 520, 589, 80),
    metal(block('br-gallery', 600, GALLERY, 230, 20)),
    ...niche,
  ],
  posts: [
    { id: 'gw', x: GW_X, y: GALLERY, lockedBy: 'lv' },
    { id: 'fw', x: FW_X, y: FLOOR, lockedBy: 'lv' },
  ],
  levers: [
    { id: 'lv', x: LV_X, y: FLOOR, state: 'right', targets: ['gw', 'fw'] },
  ],
  switches: [
    {
      id: 'cp',
      x: K_X,
      y: CEILING,
      width: 60,
      color: 'cyan',
      label: 'CP',
      wirePoints: [],
      enemyWeight: 'none',
      ceiling: true,
    },
  ],
  crates: [{ id: 'br-k', x: K_X, y: FLOOR - 40, size: 40 }],
  lasers: [],
  spikes: [],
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
    'The peal board on the east wall is the order of his reversals, one row per phase. Let through the ring that helps you and Hush the one that would undo you.',
    'Crate K falls up onto the ceiling plate on an Upfall: the rosette opens and the niche door shuts. Your archer must already be inside.',
    'The posts hold a tie only while LV is on (armed right). Walking right through it turns it off; walk left through it to turn it on, then hop back over it.',
    'Every phase needs three bodies: the crown from post GW, the clapper from post FW, and the archer in the niche.',
  ],
};

/** Spawn → gallery-W → post GW. */
const toGW: WaypointAction[] = [
  { kind: 'runTo', x: 420 },
  { kind: 'jumpTo', x: 480 },
  { kind: 'jumpTo', x: 560 },
  { kind: 'jumpTo', x: 650 },
  { kind: 'runTo', x: GW_X },
];

/** Spawn → over the niche roof → post FW. */
const toFW: WaypointAction[] = [
  { kind: 'runTo', x: 610 },
  { kind: 'jumpTo', x: 750 },
  { kind: 'runTo', x: FW_X },
];

/** Hook the crown loop level from GW and tie it there. */
const tieCrown: WaypointAction[] = [
  {
    kind: 'waitForShackle',
    id: 'bellringer-crown',
    until: 'hookable',
    maxTicks: 2000,
  },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
];

/** Hook the clapper ring 45° from FW and tie it there. */
const tieClapper: WaypointAction[] = [
  {
    kind: 'waitForShackle',
    id: 'bellringer-clapper',
    until: 'hookable',
    maxTicks: 2000,
  },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'tie' },
];

/** Walk left through LV (it switches on), then hop back east over it. */
const rearm: WaypointAction[] = [
  { kind: 'runTo', x: 50 },
  { kind: 'jumpTo', x: 200, holdJumpTicks: 20 },
];

/** Into the niche, then the 45° crack shot in the Hush window. */
const archer = (waitTicks: number): WaypointAction[] => [
  { kind: 'runTo', x: NICHE_IN },
  { kind: 'face', dir: 1 },
  { kind: 'waitForBellringer', until: 'exposed', maxTicks: waitTicks },
  { kind: 'fire', up: true },
  { kind: 'wait', ticks: 30 },
];

export const DAILY_080_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Climbs to GW and ties the crown loop at the Counterlever',
          actions: [...toGW, { kind: 'waitUntil', tick: 880 }, ...tieCrown],
        },
        {
          roleLabel: 'Ties the clapper ring at FW at the Counterlever',
          actions: [...toFW, { kind: 'waitUntil', tick: 880 }, ...tieClapper],
        },
      ],
      finalPlayer: archer(1200),
    },
    {
      clones: [
        {
          roleLabel: 'Walks left through LV (on), then ties the clapper at FW',
          actions: [...rearm, ...toFW, ...tieClapper],
        },
        {
          roleLabel: 'Ties the crown loop at GW at the first ring',
          actions: [...toGW, ...tieCrown],
        },
      ],
      finalPlayer: archer(600),
    },
    {
      clones: [
        {
          roleLabel: 'After the peal walks left through LV, then the crown',
          actions: [
            { kind: 'waitUntil', tick: 122 },
            ...rearm,
            ...toGW,
            { kind: 'waitUntil', tick: 880 },
            ...tieCrown,
          ],
        },
        {
          roleLabel: 'Ties the clapper ring at FW at the Turnabout',
          actions: [...toFW, { kind: 'waitUntil', tick: 880 }, ...tieClapper],
        },
      ],
      finalPlayer: [
        ...archer(1200),
        { kind: 'waitForBellringer', until: 'defeated', maxTicks: 60 },
        { kind: 'wait', ticks: 12 },
        { kind: 'runTo', x: 600 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1150 },
        { kind: 'jumpTo', x: 1260 },
        { kind: 'runTo', x: 1840, maxTicks: 600 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
};
