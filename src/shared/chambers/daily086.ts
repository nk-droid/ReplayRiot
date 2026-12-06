import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Floor top in both halves (doc y 420). */
const FLOOR = 420;
/** The duct: floor top, ceiling underside. */
const DUCT = 220;
/** Post pt3, east of the belt (it carries crate C west, away from it). */
const POST_X = 380;
/** Where echo 1 fires its 45° shot at T1, in the chimney. */
const T1_MARK = 848;
/** The lever hook mark and the T2 mark on the east floor. */
const HOOK_MARK = 1321;
const T2_MARK = 1528;
/** The tower mark S, flush against the cliff. */
const TOWER_X = 1786;

/** Riveted iron: an Anchor Arrow snaps on it. */
const iron = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/** A door or grille leaf (`style: 'bridge'`). */
const leaf = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  switchId: string,
  behavior: 'extend' | 'retract',
  portcullis = false
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior,
  ...(portcullis ? { skin: 'portcullis' as const } : {}),
});

/**
 * Daily 86 · Two Echoes, Six Jobs (plans/daily/challenges/daily_086.md),
 * Week 13 day 2. The two echoes owe each other: the duct echo leaves
 * through G2, which only the east echo's T2 opens; the east echo crosses
 * the chasm on bridge X, which only the duct echo's T1 raises; and the
 * tower at S has the duct echo standing on the east echo, so the duct echo
 * must be the newer. No recording order does all three. Record a scaffold
 * of echo 1, record echo 2 behind it, then record echo 1 again: with both
 * slots full the oldest (the scaffold) is pushed out, the new echo 1 is
 * the newest, and it must keep every promise the scaffold made.
 *
 * - The scaffold hops crate C, hooks it from post pt3 as it rides over P3
 *   (159) and ties it (161): P3 holds the hatch shutter SH1 and the exit
 *   gate G4 open for good. It climbs ledges A and B, jumps up through the
 *   hatch, fires 45° from x 848 in the chimney (T1 lit 349, X out until
 *   588) and waits there.
 * - Echo 2 hops C, waits at the chasm, crosses X on the scaffold's bridge
 *   (404–482), hooks LV's ball 45° from the hook mark (559) and reels (LV
 *   on at 568, G5 open), fires 45° from x 1528 (T2 lit 656, G2 open until
 *   895) and stands flush against the cliff at S (708).
 * - Echo 1, recorded over the scaffold, repeats it to the T1 shot. That
 *   is the promise: T1 lit by 412 keeps X under echo 2 (a release from
 *   337, the earliest the route allows, to 400). It waits at G2, walks out
 *   as it opens (656), drops off the duct's end and hops onto echo 2 (850).
 * - You hop C, cross X behind echo 2, wait on the east floor, follow echo
 *   1, jump onto its head (944) and up the cliff's iron face to the ledge.
 *   Exit at 986 (16.4 s).
 *
 * Changes from the doc:
 * - Engine: `LevelDef.recordedLineups` (new). A paradox snag re-records
 *   each echo behind the echoes that replayed while it was recorded
 *   (`GhostRun.recordedWith`), not behind the slots before it. Under the
 *   slot rule, pushing the scaffold out took echo 2's bridge with it: echo
 *   2, re-recorded alone, fell into the chasm, so in the real run it
 *   drifted off that path and snagged into Stall at 484 (tested). The
 *   doc's answer could never clear. Now its failures play as written: an
 *   echo 1 recorded first and pushing at G2 walks out when it opens and
 *   stalls mid-hall (728), and a late T1 drops echo 2 into the chasm while
 *   its drift ghost walks on across.
 * - The belt carries C west, away from pt3 (doc: east, toward it). A chain
 *   is a maximum length, not a brake: a crate riding toward the knot goes
 *   slack and rides on. Riding away from pt3, C stops where the hook bites
 *   (over P3 for ticks 108–192, the doc's 120–180 give or take the plate's
 *   edges), and the doc's catch from the post, facing west, is unchanged.
 * - The duct's floor and hatch are riveted iron. In stone, an Anchor Arrow
 *   bit its underside over the chasm and you swung across with no bridge
 *   (tested): echo 2 needed no scaffold, and natural order cleared it.
 * - G5 is a 120 px leaf under an iron lintel (doc: full height). With the
 *   doc's grille the tower stood west of it while you reeled LV yourself
 *   and jumped through the open grille (tested, 959 ticks): echo 2 never
 *   used its chain. Now the tower stands at S, east of G5.
 * - An upright on the shelf east of LV: a westward jump-shot at the apex
 *   from x 1600 flipped LV with no chain (tested).
 * - The chimney is walled on both sides, as the doc draws it (its notes
 *   list only the roof and the east wall). Open, you jump out onto the
 *   duct's roof and walk back west to cross on your own bridge (tested:
 *   X was gone 50 ticks before you got back, too close to leave open).
 * - Ledges A and B are one-way (doc: stone blocks, whose undersides stop a
 *   jump from beside them). T1 and T2 take any arrow (the engine's faced
 *   bullseyes take only level shots, and both are 45° shots); each sits
 *   where only its 45° shot reaches it. The exit is centred at x 1880,
 *   behind G4.
 * - Echoes pass through each other, so the scaffold blocks nobody: nobody
 *   hops it in the chimney, and the doc's "scaffold parked at G2" failure
 *   doesn't happen.
 * - The doc's alternatives stand (erase the scaffold rather than record
 *   over it; you fire T1 from the duct and follow echo 1 out through G2,
 *   tested at 933 ticks), and you may tie C yourself (tested): echo 1's
 *   recording then skips that job, but the order and the promise stand.
 * - Left out: the Hourglass Grain reward and the daily fields
 *   (`dailyNumber`, `riftKit`, `weeklySet`, `dailyReward`: no engine
 *   fields), the HUD's slot-age chevrons and overwrite pulse, and the art
 *   for the grilles, girders and plaque (drawn as stone, bridge leaves and
 *   portcullises).
 */
export const DAILY_086: LevelDef = {
  id: 'daily-086-two-echoes-six-jobs',
  dayLabel: 'Daily 80 • The Rift Crown',
  title: 'Two Echoes, Six Jobs',
  subtitle: 'Rewrite the first echo so it can come last.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 21000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  recordedLineups: true,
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
    block('te-wall-w', 0, 0, 20),
    // Screen 1, the Ledger Floor.
    block('te-fw-a', 20, FLOOR, 80),
    block('te-belt-bed', 100, FLOOR, 240),
    block('te-fw-b', 340, FLOOR, 420),
    { ...ledge('te-la', 480, 340, 80), height: 20 },
    { ...ledge('te-lb', 560, 300, 80), height: 20 },
    // The duct over the chasm: walled west, a one-way hatch in its iron
    // floor (an Anchor Arrow snaps on it, so no swing crosses the chasm).
    block('te-duct-w', 384, 144, 16, 92),
    iron(block('te-duct-f1', 400, DUCT, 200, 16)),
    iron({ ...ledge('te-hatch', 600, DUCT, 40), height: 16 }),
    iron(block('te-duct-f2', 640, DUCT, 600, 16)),
    block('te-duct-c1', 400, 144, 440, 16),
    block('te-duct-c2', 960, 144, 280, 16),
    // The chimney (T1 on its east wall), walled both sides.
    block('te-chim', 824, 24, 152, 16),
    block('te-chim-w', 824, 40, 16, 104),
    block('te-chim-e', 960, 40, 16, 120),
    // Screen 2, the Balance.
    block('te-fe', 1040, FLOOR, 760),
    block('te-shelf', 1440, 300, 80, 20),
    // The bracket's upright, east of LV: no westward shot reaches it.
    block('te-shelf-stop', 1496, 256, 24, 44),
    iron(block('te-plaque', 1640, 100, 40, 212)),
    iron(block('te-cliff', 1800, 260, 120)),
    block('te-ce-stone', 1040, 84, 400, 16),
    iron(block('te-ce-iron', 1440, 84, 480, 16)),
    leaf('x', 760, FLOOR, 280, 20, 't1', 'extend'),
    iron(leaf('sh1', 600, DUCT + 16, 40, 8, 'p3', 'retract')),
    leaf('g2', 1180, 160, 40, 60, 't2', 'retract', true),
    // G5's lintel: no jump through the grille's column from a tower west
    // of it, so the tower stands at S and echo 2 must open G5 itself.
    iron(block('te-g5-lintel', 1720, 100, 40, 200)),
    leaf('g5', 1720, 300, 40, 120, 'lv', 'retract', true),
    leaf('g4', 1820, 100, 20, 160, 'p3', 'retract', true),
  ],
  switches: [
    {
      id: 'p3',
      x: 200,
      y: FLOOR,
      width: 40,
      color: 'amber',
      label: 'Ledger',
      wirePoints: [
        { x: 220, y: FLOOR + 4 },
        { x: 220, y: FLOOR + 14 },
        { x: 620, y: FLOOR + 14 },
        { x: 620, y: DUCT + 24 },
      ],
    },
  ],
  conveyors: [
    { id: 'belt', x: 100, y: FLOOR, width: 240, speed: -40, slip: true },
  ],
  crates: [{ id: 'c', x: 300, y: FLOOR - 40, size: 40 }],
  posts: [{ id: 'pt3', x: POST_X, y: FLOOR }],
  targets: [
    { id: 't1', x: 960, y: 100, ticks: 240 },
    { id: 't2', x: 1640, y: 300, ticks: 240 },
  ],
  levers: [{ id: 'lv', x: 1452, y: 300, state: 'left', targets: ['g5'] }],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1880,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The duct echo leaves by a door the east echo opens; the east echo crosses on the bridge the duct echo raises.',
    'An echo stands only on echoes recorded before it. With both slots full, recording again pushes out the oldest.',
    'Record a stand-in first, then record over it. The new take keeps the old one’s promise: the bridge’s bullseye in time for echo 2.',
  ],
};

/** Hop crate C at the start (it rides the belt west). */
const hopC: WaypointAction[] = [
  { kind: 'runTo', x: 170 },
  { kind: 'jumpTo', x: 360 },
];

/** Echo 1's first job and the climb to the T1 shot. */
const tieAndFire: WaypointAction[] = [
  ...hopC,
  { kind: 'runTo', x: POST_X + 8 },
  { kind: 'face', dir: -1 },
  { kind: 'waitUntil', tick: 150 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
  { kind: 'jumpTo', x: 520 },
  { kind: 'jumpTo', x: 610 },
  { kind: 'runTo', x: 620 },
  { kind: 'jump' },
  { kind: 'runTo', x: T1_MARK },
  { kind: 'fire', up: true },
];

export const DAILY_086_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Scaffold: ties C, fires T1, waits in the chimney',
      actions: [
        ...tieAndFire,
        { kind: 'runTo', x: 828 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Echo 2: reels LV, fires T2, tower base',
      actions: [
        ...hopC,
        { kind: 'runTo', x: 740 },
        { kind: 'waitUntil', tick: 400 },
        { kind: 'runTo', x: HOOK_MARK },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 10 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: T2_MARK },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: TOWER_X },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Echo 1: ties C, fires T1, tower middle',
      actions: [
        ...tieAndFire,
        { kind: 'runTo', x: 1160 },
        { kind: 'waitForSwitch', switchId: 't2', maxTicks: 600 },
        { kind: 'runTo', x: 1736, maxTicks: 300 },
        { kind: 'jumpTo', x: TOWER_X },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    ...hopC,
    { kind: 'runTo', x: 700 },
    { kind: 'waitUntil', tick: 440 },
    { kind: 'runTo', x: 1100 },
    { kind: 'waitUntil', tick: 770 },
    { kind: 'runTo', x: 1700, maxTicks: 400 },
    { kind: 'jumpTo', x: TOWER_X },
    { kind: 'jumpTo', x: 1830 },
    { kind: 'runTo', x: 1880, maxTicks: 200 },
  ],
};
