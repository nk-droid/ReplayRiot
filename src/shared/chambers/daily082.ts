import { TWINSWAP_JESTERS } from '../bosses';
import type { JestersPhaseDef } from '../jesters';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The stage floor, the boxes' decks and the galleries (tops). */
const FLOOR = 440;
const BOX = 280;
const GALLERY = 360;
/** Box R's iron railings rise to here (no tower of bodies clears them). */
const RAIL_TOP = 100;

const metal = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

const RAILING = ['js-rail-w', 'js-rail-e'];

/** Every phase: Tick on box L, Tock on the railed box R. */
const MARKS: JestersPhaseDef['marks'] = [
  { x: 160, y: BOX },
  { x: 1280, y: BOX },
];

const phase = (
  rule: string,
  breakBy: JestersPhaseDef['breakBy'],
  extra: Partial<JestersPhaseDef> = {}
): JestersPhaseDef => ({
  rule,
  act: 'shuffle',
  marks: MARKS,
  breakBy,
  breakOnly: true,
  twoArchers: true,
  noWrap: true,
  railing: RAILING,
  ...extra,
});

/**
 * Daily 82 · Jesters' Shuffle (plans/daily/challenges/daily_082.md), Week
 * 12 day 5: the Twinswap Jesters (stage 114) rehearsed. Rules: `jesters.ts`
 * with the remix's act (`act: 'shuffle'`) and per-phase options
 * (`breakOnly`, `twoArchers`, `noWrap`, `knot`, `railing`, and the Phase
 * Break `breakBy: 'strike'`).
 *
 * Every phase opens with Tick on box L and Tock on the railed box R, and
 * runs a 300-tick cycle after the 90-tick opening: a toss at c 0 (masks
 * open c 36–107), then the **shuffle**: on c 150 Tick picks the echo
 * nearest him (never you; a stalled echo is stone), pins fly for 45 ticks,
 * and on c 195 Tock jumps to Tick's spot, Tick to the echo's and the echo
 * up to Tock's, where it plays on from its recording until it snags into
 * Stall 60 ticks later. No echo: a twin swap. Nothing climbs onto box R
 * and no arrow passes its railings, so each phase's first shuffle is how
 * a jester gets down, and the bait is lost to it. Two seals a phase.
 *
 * - Three-Card Trick (2 echoes): echo 1, the bait, stands at x 600 on the
 *   floor; echo 2 waits farther off at 760. The shuffle (pick 241, swap
 *   286) puts Tick at (600, 440), Tock on box L and the bait on box R
 *   (stalled at 346). After the next toss echo 2 shoots Tock 45° from the
 *   floor at x 413 (hit 459) and you shoot Tick level from gallery GW
 *   (hit 468): the paired strike, two archers. Everyone steps off the
 *   toss rings drawn at their feet (they land at 487).
 * - The Delivery (1 echo): the bait stands on the gold star; its
 *   recording then faces left and fires at 301. Replayed, it is on box R
 *   by then, and its level shot cuts the chandelier's bare knot (305) on
 *   the deck: the chandelier crushes Tick on the star (324).
 * - The Knot (2 echoes): the bait at x 440 puts Tick on the floor, 280 px
 *   right of Tock on box L. In the next telegraph (ankles offered, 541–585)
 *   echo 2 hooks Tick's ankle level from x 388 (543) and Binds Tock's 45°
 *   (563, a 325 px link): they tangle on the floor at x 300 and, with
 *   both masks open, echo 2 and you shoot the heap from either side
 *   (594 → 598). The curtain falls; you walk under box R to the portal.
 *   1670 ticks in all (468 + 324 + 878).
 *
 * Changes from the doc:
 * - **The engine is the campaign Jesters** with a new act and options
 *   switched on per phase; stage 114 runs exactly as before.
 * - **A strike takes two archers** (`twoArchers`): a mask hit by the body
 *   that hit its partner doesn't pair. Without it one echo cleared the
 *   Three-Card Trick: the bait at x 505, and you shot Tock 45° and then
 *   Tick 45° from x 413, 30 ticks apart but landing 7 apart (441 ticks,
 *   tested). With the rule the heap takes the doc's 30-tick window: one
 *   bow at the heap's centre lands its two masks exactly 30 apart (tested;
 *   stage 114's 18-tick heap window was there to stop that).
 * - **The tangle wraps nobody** (`noWrap`): the doc's binder shoots the
 *   heap. With stage 114's wrap the binder, and you between the twins,
 *   were held fast and The Knot failed (tested).
 * - **The rope is gilt except its knot** (`knot`): an arrow anywhere else
 *   on it glances off. As a plain rope your 45° shot from the floor at
 *   x 800 cut it with Tick on the star, no delivery needed (tested). The
 *   knot is on box R's deck inside the west railing, (1222, 262).
 * - **The boxes float** (40 thick, as in stage 114) instead of the doc's
 *   blocks to the floor, which walled the spawn (x 60) in behind box L and
 *   left the portal (x 1380) behind box R; you walk under both. Box R and
 *   its railings are iron: Anchor Arrows snap and hooks clank on them.
 *   The railings (10 px, both edges) rise to y 100, 78 px above what two
 *   echoes and a jump reach from gallery GE.
 * - **The Knot's geometry**: with the doc's bait at x 400 no floor spot
 *   binds (tested 360–470): standing in Tick's ankle catch the hook can't
 *   bite, left of it the 45° hook to Tock's ankle runs into box L, right
 *   of it it passes over. Hooking Tock first lifts the binder into a swing,
 *   where the tap lets go instead. The bait stands at 440 (430–450 work),
 *   the binder at 388 hooks Tick level, then Tock 45°; the heap forms at
 *   the lower twin's feet (the floor at x 300), not on GW.
 * - The Delivery needs one echo (the doc's echo A only waits).
 * - Contact is harmless, as in stage 114 (doc: a 40 px push).
 * - Left out: the Aegis Pip reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine field), the Chrono
 *   Lance, item-proof Break seals (no relic system here), the Resonance
 *   "third shooter" (the stalled bait on box R is boxed in by railings and
 *   out of bow range of the heap), and the art for the pins, distance ring,
 *   railings and gilt sheath (code-drawn).
 */
export const DAILY_082: LevelDef = {
  id: 'daily-082-jesters-shuffle',
  dayLabel: 'Daily 82 • Warden Rehearsals II',
  title: 'Jesters’ Shuffle',
  subtitle: 'The bait decides where Tick lands.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1440,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 33000,
  parMoves: 60,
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
  boss: { boss: TWINSWAP_JESTERS, x: 160, y: BOX, height: 150 },
  spawn: spawnOn(46, FLOOR),
  segments: [
    {
      id: 'three-card-trick',
      title: 'Three-Card Trick',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
    {
      id: 'the-delivery',
      title: 'The Delivery',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
    {
      id: 'the-knot',
      title: 'The Knot',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
  ],
  jesters: [
    phase(
      'The remix: each shuffle Tock jumps to Tick’s spot, Tick to the nearest echo’s, and that echo up onto railed box R, where nothing climbs and no arrow passes. Bring Tock down, then hit both masks after a toss: two archers, inside half a second.',
      'strike'
    ),
    phase(
      'Bait Tick onto the gold star. The bait is thrown up to box R and plays on from its recording: only a level shot from box R’s deck cuts the chandelier’s bare knot, and it snags a second after the shuffle.',
      'chandelier',
      {
        chandelier: 'js-chandelier',
        layer: ['js-chandelier'],
        knot: { x: 1214, y: 250, w: 18, h: 24 },
      }
    ),
    phase(
      'Place the bait so the shuffle leaves the twins within a chain’s reach. Bind one ankle to the other while the pins fly, then two archers hit the heap’s masks.',
      'bind'
    ),
  ],
  platforms: [
    block('js-wall-l', 0, 0, 20),
    block('js-wall-r', 1420, 0, 20),
    block('js-floor', 20, FLOOR, 1400),
    block('js-box-l', 80, BOX, 160, 40),
    metal(block('js-box-r', 1200, BOX, 160, 40)),
    metal(block('js-rail-w', 1200, RAIL_TOP, 10, BOX - RAIL_TOP)),
    metal(block('js-rail-e', 1350, RAIL_TOP, 10, BOX - RAIL_TOP)),
    ledge('js-gw', 240, GALLERY, 200),
    ledge('js-ge', 1000, GALLERY, 200),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    {
      id: 'js-chandelier',
      x: 690,
      y: 170,
      size: 60,
      rope: [
        { x: 720, y: 170 },
        { x: 1222, y: 262 },
      ],
    },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 1380,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Each shuffle, Tick lands where the echo nearest him stands, Tock takes Tick’s spot, and that echo is thrown up onto box R. You are never shuffled, and an echo always is while one is loose.',
    'Nothing climbs onto box R and no arrow gets through its railings: the first shuffle is how Tock gets down, and the bait stays up there.',
    'One bow can’t pair the masks: a strike takes two archers, both hits inside half a second.',
    'The thrown-up echo plays its next recorded inputs on box R: record it turning left and firing just after the shuffle, before it snags.',
    'Chain III reaches 360 px: bait Tick down near box L so one Bind spans both ankles, hooking the low ankle first.',
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** Everyone idles on the spawn through the first toss (its rings land there). */
const AFTER_TOSS = 92;

export const DAILY_082_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Three-Card Trick.
    {
      clones: [
        {
          roleLabel: 'The bait: stands on the floor at x 600 for the shuffle',
          actions: [wait(AFTER_TOSS), { kind: 'runTo', x: 600 }, wait(300)],
        },
        {
          roleLabel:
            'Stays far off, then shoots Tock on box L 45° from the floor',
          actions: [
            wait(AFTER_TOSS),
            { kind: 'runTo', x: 760 },
            wait(290),
            { kind: 'runTo', x: 413 },
            { kind: 'face', dir: -1 },
            wait(409),
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 480 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        wait(100),
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 420 },
        { kind: 'face', dir: 1 },
        wait(450),
        { kind: 'fire' },
        { kind: 'runTo', x: 350 },
        { kind: 'wait', ticks: 40 },
      ],
    },
    // P2 The Delivery.
    {
      clones: [
        {
          roleLabel:
            'The bait on the gold star; delivered to box R, cuts the knot',
          actions: [
            { kind: 'runTo', x: 720 },
            wait(298),
            { kind: 'face', dir: -1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 5 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 500 },
        { kind: 'wait', ticks: 300 },
      ],
    },
    // P3 The Knot.
    {
      clones: [
        {
          roleLabel: 'The bait: stands at x 440 so Tick lands beside box L',
          actions: [wait(AFTER_TOSS), { kind: 'runTo', x: 440 }, wait(300)],
        },
        {
          roleLabel: 'Binds Tick’s ankle to Tock’s, then shoots the heap',
          actions: [
            wait(AFTER_TOSS),
            { kind: 'runTo', x: 700 },
            wait(400),
            { kind: 'runTo', x: 388 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForJesters', until: 'hookable', maxTicks: 400 },
            { kind: 'wait', ticks: 2 },
            { kind: 'chain', action: 'fire' },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'bind', up: true },
            { kind: 'face', dir: -1 },
            { kind: 'waitForJesters', until: 'heap', maxTicks: 200 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        wait(100),
        { kind: 'runTo', x: 240 },
        wait(420),
        { kind: 'runTo', x: 170 },
        { kind: 'waitForJesters', until: 'hookable', maxTicks: 400 },
        { kind: 'runTo', x: 250 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForJesters', until: 'heap', maxTicks: 200 },
        { kind: 'fire' },
        { kind: 'waitForJesters', until: 'act', maxTicks: 60 },
        { kind: 'runTo', x: 1380, maxTicks: 600 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
};
