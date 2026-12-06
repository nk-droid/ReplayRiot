import { gearHound } from '../hounds';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Floor top everywhere (doc y 12). */
const FLOOR = 480;
/** The keepers' catwalk: its top, and its underside (a sledge's top). */
const WALK_TOP = 424;
const WALK_X = 520;
const WALK_END = 1080;
/** The rook's band (its centre) on the rink east of the catwalk. */
const ROOK_MIN = 1104;
const ROOK_MAX = 1184;
/** The heavy plate under the catwalk, and the kennel pit with its bridge. */
const PH_X = 660;
const PT2_X = 1400;
const PT2_W = 200;
/** The door plate and the bolted iron block that stops a sliding hound. */
const PB_X = 1716;
const IC_X = 1760;

/** An ice floor (stone, iced) from y down to the bottom of the world. */
const ice = (id: string, x: number, width: number): PlatformDef => ({
  ...block(id, x, FLOOR, width),
  surface: 'ice',
});

/** Metal: Anchor Arrows snap on it. */
const metal = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/** Hold a direction for exactly n ticks (a runTo that never arrives). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/**
 * Daily 76 · Frozen Menagerie (plans/daily/challenges/daily_076.md), Week 11
 * day 6. Enemies on ice skate until something stops them
 * (`skatingEnemies`, new: `skating.ts`), so each beast is delivered by the
 * stop it meets: H1 by a pit edge, the iron rook by a body, H2 by an iron
 * block on the keeper's plate.
 *
 * - Echo 1 waits on the spawn stone across PT1. H1 sees it, growls (23),
 *   charges west (52) and skates off into PT1 (74). Echo 1 crosses H1's
 *   rink, climbs the keepers' catwalk, drops off its east end behind the
 *   eastbound rook and slides west into the pocket under the catwalk,
 *   stopping at x 630, just west of the sledge plate PH (by 530). It idles
 *   there for good.
 * - Echo 2 stands on the catwalk (x 904) and hooks the rook's back ring
 *   as the rook walks east (553), then reels. Recorded alone, it was hauled
 *   along the catwalk toward the ring, so in the final run it drifts and
 *   stalls on the catwalk (629), after its job.
 * - You stand beside it (x 951), hook (550) and reel with it: strength 4
 *   from behind, it tilts (562) and topples (576), and on ice the sledge
 *   skates west toward the pull, under the catwalk and over PH, until it
 *   hits echo 1: block 658–738, centre on PH (660–740), stopped at 692.
 *   BH extends. You walk off the catwalk behind the sledge, skate east and
 *   cross BH under the kennel arch. H2 sees you and growls (754); your
 *   Heavy Arrow lands in the growl (781), stuns it and throws it skating
 *   east into the iron block IC, where it lies on the keeper's plate PB
 *   (783, stopped at 788). Hop IC and walk out at 876 (14.6 s).
 *
 * Changes from the doc:
 * - The sledge's stop is a body, not the doc's stone bump. In the doc's
 *   layout nothing needed echo 1 after H1: its own "runner as H1's decoy"
 *   alternative let echo 1 bait H1 and then reel with you, one echo. Now
 *   the topple takes three bodies at once: two reelers on the catwalk and
 *   a stop on the floor before PH. Tested: echo 1 reeling with you, nobody
 *   stopping it, skates the sledge over PH (BH out 682–701) to the pillar
 *   (block 520–600, centre 560) and you fall into PT2.
 * - The reelers stand on a catwalk over the slide path (top y 424, so the
 *   ring is at hand height, ringY 405; doc S2 was a step beside a bump),
 *   and PH lies under it, where no standing rook fits: nothing topples a
 *   rook onto PH where it stands. The rook's band is x 1104–1184 (doc
 *   1000–1300), right by the catwalk's east end, so a reeler who lets go at
 *   the topple can't get ahead of the sledge to the stop (tested: it
 *   passes under you and reaches the pillar at 727). The stop's hand is
 *   394 px from the nearest ring, beyond Chain III's 360, and a chain
 *   hooked from the catwalk holds its holder at its length (tested), so a
 *   reeler can't also be the stop.
 * - Under the catwalk the sledge has no room to stand up: it lies on and
 *   BH stays out for good (doc: 5 s). Whoever stops it is boxed in by the
 *   pillar, the catwalk and the sledge, so the stop must be an echo:
 *   tested, both echoes reel and you stop it, and you never leave the
 *   pocket. The 5 s crossing pressure is gone; the growl shot remains.
 * - PH is a block plate (only the sledge, `blocksOnly`). On the doc's
 *   weight-2 plate two echoes standing on it held it (tested).
 * - PB is a tether plate (only a restrained beast). On a plain plate a
 *   body held it (tested). H2's band ends at x 1700, 8 px short of PB's
 *   reach, so a Stun Arrow leaves it off PB (the doc's check, tested).
 * - The kennel arch (metal, x 1380–1620, 60 px over BH) caps jumps over
 *   PT2: ice keeps full speed into a jump and a running jump cleared the
 *   doc's 200 px pit (tested). Everything east of PT2 is metal, so Anchor
 *   Arrows snap there (tested), and IC is a bolted metal block, not a
 *   crate: a fixed crate is a Fixed chain target that would haul you over
 *   PT2.
 * - PT1 lies between the spawn and H1's rink (doc: east of H1, with turn
 *   ticks that didn't match its band), so the bait waits on the spawn
 *   stone across the pit. H1's band is x 340–440.
 * - Skating per the doc, simplified: a hound's charge simply doesn't run
 *   down on ice (no 90 %/s decay), a Heavy Arrow throw uses the engine's
 *   ice knockback (360 px/s, doc 240) and adds a Stun Arrow's stun; the
 *   rook skates at the doc's 240 px/s. The topple takes 15 ticks of joint
 *   reel (engine; doc ≥ 10). Echo 2 is hauled along the catwalk while it
 *   reels alone, so your reel may join up to ~26 ticks late (tested).
 * - Left out: the Snare Arrow reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine fields), the Primer
 *   card, ice-skid and sledge frames, the knockback streak art and the
 *   doc's 5 s ring over the sledge (it lies for good here).
 */
export const DAILY_076: LevelDef = {
  id: 'daily-076-frozen-menagerie',
  dayLabel: 'Daily 50 • Frost & Bloom',
  title: 'Frozen Menagerie',
  subtitle: 'On ice, aim the beasts.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 20000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  skatingEnemies: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(46, FLOOR),
  platforms: [
    block('fm-wall-w', 0, 0, 20),
    // Screen 1: the spawn stone, pit PT1 and hound H1's rink.
    block('fm-spawn', 20, FLOOR, 180),
    ice('fm-rink1', 280, 200),
    // The keepers' catwalk on its pillar, over the long rink.
    block('fm-pillar', 480, WALK_TOP, 40),
    block('fm-walk', WALK_X, WALK_TOP, WALK_END - WALK_X, 16),
    ice('fm-rink2', WALK_X, PT2_X - WALK_X),
    {
      id: 'fm-bh',
      x: PT2_X,
      y: FLOOR,
      width: PT2_W,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'ph',
      behavior: 'extend',
    },
    // Screen 2: the kennel arch over PT2 (no jumping it), the door rink,
    // the iron block IC and the door pad. All metal: no anchor holds here.
    metal(block('fm-arch', PT2_X - 20, 0, PT2_W + 40, 420)),
    metal(ice('fm-rink3', PT2_X + PT2_W, IC_X - PT2_X - PT2_W)),
    metal(block('fm-ic', IC_X, 440, 40, 40)),
    metal(block('fm-pad', IC_X, FLOOR, 140)),
    metal(block('fm-wall-e', 1900, 0, 20)),
  ],
  switches: [
    {
      id: 'ph',
      x: PH_X,
      y: FLOOR,
      width: 80,
      weight: 2,
      blocksOnly: true,
      color: 'amber',
      label: 'Sledge',
      wirePoints: [
        { x: PH_X + 40, y: FLOOR + 14 },
        { x: PT2_X + 10, y: FLOOR + 14 },
      ],
    },
    {
      id: 'pb',
      x: PB_X,
      y: FLOOR,
      width: 40,
      tetherPlate: true,
      color: 'cyan',
      label: 'Keeper',
      wirePoints: [
        { x: PB_X + 20, y: FLOOR + 14 },
        { x: 1860, y: FLOOR + 14 },
      ],
    },
  ],
  rooks: [
    {
      id: 'r',
      x: ROOK_MIN,
      y: FLOOR,
      dir: 1,
      minX: ROOK_MIN,
      maxX: ROOK_MAX,
      ringY: WALK_TOP - 19,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    gearHound({ id: 'h1', x: 440, y: FLOOR, minX: 340, maxX: 440 }),
    gearHound({ id: 'h2', x: 1660, y: FLOOR, minX: 1620, maxX: 1700 }),
  ],
  key: null,
  exit: {
    x: 1860,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pb'],
    requiresKey: false,
  },
  hints: [
    'A hound on ice can’t stop its charge. Wait across the pit and let it come.',
    'Two chains reeling the rook’s back ring from the catwalk, while it walks east, topple it. On ice it skates toward the pull.',
    'The sledge stops at stone, iron or a body. Something has to stand just before the plate.',
    'A Heavy Arrow stuns a hound on ice and sends it skating until the iron stops it, on the keeper’s plate.',
  ],
};

/** Every actor: wait across PT1 for H1's charge, then over the rink. */
const toCatwalk: WaypointAction[] = [
  { kind: 'runTo', x: 160 },
  { kind: 'waitForSentinel', sentinelId: 'h1', gone: true, maxTicks: 300 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'runTo', x: 440 },
  { kind: 'jumpTo', x: 540 },
];

/** A reeler on the catwalk: hook the ring as the rook walks east, reel. */
const reel = (x: number, ticks: number): WaypointAction[] => [
  ...toCatwalk,
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: 540 },
  { kind: 'waitForRook', id: 'r', dir: 1, x: ROOK_MIN + 16, maxTicks: 300 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks },
  { kind: 'chain', action: 'release' },
];

export const DAILY_076_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Baits H1 into PT1, then stops the sledge on the plate',
      actions: [
        ...toCatwalk,
        { kind: 'runTo', x: WALK_END - 20 },
        {
          kind: 'waitForRook',
          id: 'r',
          dir: 1,
          x: ROOK_MIN + 16,
          maxTicks: 300,
        },
        hold(1, 12),
        { kind: 'slideTo', x: PH_X - 14, maxTicks: 400 },
      ],
    },
    {
      roleLabel: 'First chain on the rook’s back ring',
      actions: [...reel(918, 40), { kind: 'wait', ticks: 30 }],
    },
  ],
  finalPlayer: [
    ...reel(965, 30),
    { kind: 'wait', ticks: 30 },
    { kind: 'runTo', x: 1300 },
    { kind: 'runTo', x: 1480 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForHound', id: 'h2', mode: 'growl', maxTicks: 200 },
    { kind: 'fire', arrow: 'heavy' },
    { kind: 'runTo', x: 1740 },
    { kind: 'jumpTo', x: 1830 },
    { kind: 'runTo', x: 1860, maxTicks: 200 },
  ],
};
