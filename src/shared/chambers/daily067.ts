import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A glass stair tread: out only while PW is held. */
const tread = (id: string, x: number, y: number): PlatformDef => ({
  id,
  x,
  y,
  width: 100,
  height: 20,
  style: 'bridge',
  controlledBySwitchId: 'pw',
  behavior: 'extend',
});

/**
 * Daily 67 · Looking-Glass Ferals (plans/daily/challenges/daily_067.md),
 * Week 10 "Hall of Glass" day 4. Two ballrooms back to back, mirror-
 * symmetric about x 960, split under the spawn dais by a pane of echo
 * glass EP that you walk through and no echo (feral or not) crosses: the
 * only way east for an echo is over the dais. The cyan field on the dais
 * is on for the first 1.5 s only (Mirror); the whole east room below the
 * catwalk is crimson (Feral, 540 px: no clean echo crosses it in 60
 * ticks). QE, the exit's plate, sits past laser LE, which only a short
 * stops. The exit is on the stone catwalk, reached only by the glass
 * stair GB1/GB2, out while plate PW is held.
 *
 * - Echo A leaves the dais at once, climbs onto the west shelf and holds
 *   PW (122–423) while you climb E4w → WH → GB1 → GB2 → catwalk (≈ 390).
 *   Then it climbs back over the dais, walks east and breaks Feral on EL2
 *   (634). It hunts you, the only clean body: you wait on the catwalk at
 *   x 900, so it runs west, bumps its hop under the dais and presses
 *   against EP from 794. It never gets back up (or past the glass).
 * - Echo B stands on the dais until the cyan ring fills (Mirror at 60) and
 *   was recorded walking the west hall as if it were the east: down the
 *   west stair, onto BLw, wait, drop off its west end across x 320 (LE's
 *   reflection), up E4w and WH onto the unwired Rehearsal plate. Mirrored,
 *   it walks the east hall through the crimson static untouched (a
 *   corrupted echo ignores other fields), waits on BL from 260 and steps
 *   off at 1080, toward LE: the exact reflection of its recording.
 * - At 820 you walk east along the catwalk. The feral follows beneath you
 *   (180 px/s to your 235) and dies in LE at 1044: dark until 1164. B
 *   crosses under the dark beam (≈ 1092), climbs E4 and EH and stands on
 *   QE at 1171, as you stand in the exit: escape at 1171 (19.5 s).
 * - The execution test: start the catwalk walk anywhere in ticks 756–868
 *   (1.9 s; the feral shorts LE at 980–1092). Earlier and the beam is back
 *   on as B steps off BL; later and B walks into it live.
 *
 * Changes from the doc:
 * - PW is a clean plate (`SwitchDef.cleanOnly`, new: you and uncorrupted
 *   echoes weigh it). The doc's "two Mirror echoes fail, its mirror spot
 *   is open air" doesn't hold: a Mirror echo replays inputs, not places,
 *   so a mirror-written echo 1 stood on PW while you climbed, walked back
 *   over the dais, through the crimson hall untouched and into LE as echo
 *   2 crossed (tested, 1111 ticks, no feral).
 * - The catwalk runs on to the east wall (doc: ends at x 1800). With the
 *   doc's end a clean echo climbed the stair behind you, walked the
 *   catwalk over the whole crimson hall and dropped onto QE (tested, 928
 *   ticks: no Mirror, no feral). Now nothing comes down east of the stair.
 * - Shelf SW is a one-way ledge (doc: echo glass). Echo A's recording is
 *   replayed as you for the paradox snag, and you fall through echo glass:
 *   on the doc's shelf echo A snagged into Stall on PW at tick 189 and
 *   never came back to be the feral (tested). You still can't hold PW and
 *   climb at once: the stair is 200 px from the shelf.
 * - The cyan and crimson nodes use the existing seal (`nodeCoverable:
 *   false`, `nodeShielded: true`; the doc's proposed `nodeSealed`). Rule
 *   clarifications (a) and (b) are already the engine's: a corrupted echo
 *   builds no exposure and has no snag. Echo glass blocks ferals (c): a
 *   feral steers by the same echo platforms.
 * - Anchor rings can't lift you onto the catwalk instead of the stair: a
 *   reeled hang under it leaves your feet 60 px below its top, and a
 *   swing's 60° and 376 px/s caps can't throw you past its west end
 *   (tested from the WH corner).
 * - The doc's alternative (purify the feral from the catwalk as it stands
 *   on EL3) can't be played: arrows fly level or 45° up, never down.
 * - Left out: the Clarity Salt reward (no item field) and the doc's
 *   daily fields (`dailyNumber`, `riftKit`, `weeklySet`). The Rehearsal
 *   plate is a plain unwired plate (no chalk-outline skin).
 */
export const DAILY_067: LevelDef = {
  id: 'daily-067-looking-glass-ferals',
  dayLabel: 'Daily 61 • Hall of Glass',
  title: 'Looking-Glass Ferals',
  subtitle: 'Write it in the mirror.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 25000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(946, 180),
  platforms: [
    block('lg-wall-w', 0, 0, 20),
    block('lg-floor', 20, 480, 1880),
    block('lg-wall-e', 1900, 0, 20),
    // The spawn dais on the axis, under the catwalk (60 px clear).
    block('lg-dais', 900, 180, 120, 20),
    block('lg-catwalk', 180, 100, 1720, 20),
    // Partition EP: echo glass under the dais. You walk through it.
    {
      id: 'lg-ep',
      x: 940,
      y: 200,
      width: 40,
      height: 280,
      style: 'stone',
      solidFor: 'echoes',
    },
    // The west hall: stair, BLw, E4w and WH mirror the east hall's.
    ledge('lg-wl1', 780, 280, 120),
    ledge('lg-wl2', 660, 360, 120),
    ledge('lg-wl3', 540, 420, 120),
    ledge('lg-blw', 340, 400, 80),
    ledge('lg-e4w', 160, 400, 100),
    block('lg-wh', 20, 320, 140, 20),
    // West only: shelf SW under PW and the glass stair up to the catwalk.
    ledge('lg-sw', 460, 280, 100),
    tread('lg-gb1', 160, 240),
    tread('lg-gb2', 40, 170),
    // The east hall.
    ledge('lg-el1', 1020, 280, 120),
    ledge('lg-el2', 1140, 360, 120),
    ledge('lg-el3', 1260, 420, 120),
    ledge('lg-bl', 1500, 400, 80),
    ledge('lg-e4', 1660, 400, 100),
    block('lg-eh', 1760, 320, 140, 20),
  ],
  switches: [
    {
      id: 'pw',
      x: 480,
      y: 280,
      width: 60,
      color: 'cyan',
      label: 'PW',
      cleanOnly: true,
      wirePoints: [
        { x: 510, y: 284 },
        { x: 510, y: 300 },
        { x: 280, y: 300 },
        { x: 280, y: 250 },
        { x: 260, y: 250 },
      ],
    },
    {
      id: 'qe',
      x: 1770,
      y: 320,
      width: 60,
      color: 'amber',
      label: 'QE',
      wirePoints: [
        { x: 1800, y: 324 },
        { x: 1800, y: 120 },
      ],
    },
    // QE's reflection: a rehearsal mark, wired to nothing.
    {
      id: 'rehearsal',
      x: 90,
      y: 320,
      width: 60,
      color: 'amber',
      label: 'Rehearsal',
      wirePoints: [],
    },
  ],
  riftFields: [
    {
      id: 'cy',
      rect: { x: 900, y: 120, w: 120, h: 60 },
      strain: 'mirror',
      mode: 'pulse',
      pulse: { onTicks: 90, offTicks: 5310 },
      nodeAt: { x: 960, y: 200 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'cf',
      rect: { x: 1020, y: 120, w: 540, h: 360 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1560, y: 470 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [
    {
      id: 'le',
      x1: 1600,
      y1: 120,
      x2: 1600,
      y2: 480,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: ['qe'],
    requiresKey: false,
  },
  hints: [
    'The cyan plate feels only the clean. A healthy echo holds it while you climb the glass stair.',
    'An echo that waits a second on the dais comes out Mirror: it crosses the crimson hall untouched, its lefts and rights swapped.',
    'A feral that cannot reach you follows you like a reflection. Walk the catwalk to lead it into the beam just before your Mirror echo crosses.',
  ],
};

/**
 * Echo A: off the dais at once (its ring never fills), onto PW until your
 * climb is done, back over the dais and east into the crimson hall.
 */
const echoA: WaypointAction[] = [
  { kind: 'runTo', x: 840 },
  { kind: 'runTo', x: 700 },
  { kind: 'jumpTo', x: 510 },
  { kind: 'waitUntil', tick: 420 },
  { kind: 'jumpTo', x: 720 },
  { kind: 'jumpTo', x: 800 },
  { kind: 'jumpTo', x: 930 },
  { kind: 'runTo', x: 1300, maxTicks: 100 },
];

/**
 * Echo B, written in the mirror: it breaks Mirror on the dais at 60, then
 * every move here is the reflection of its job in the east hall (BLw is
 * BL, x 320 is LE, E4w is E4, WH is EH, the Rehearsal plate is QE).
 */
const echoB: WaypointAction[] = [
  { kind: 'waitUntil', tick: 100 },
  { kind: 'runTo', x: 380, maxTicks: 400 },
  { kind: 'jumpTo', x: 380 },
  { kind: 'waitUntil', tick: 1080 },
  { kind: 'runTo', x: 240 },
  { kind: 'jumpTo', x: 200 },
  { kind: 'jumpTo', x: 120 },
  { kind: 'wait', ticks: 20 },
];

export const DAILY_067_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds PW for your climb, then turns feral in the east',
      actions: echoA,
    },
    {
      roleLabel: 'Mirror: crosses the dark beam onto QE',
      actions: echoB,
    },
  ],
  finalPlayer: [
    // Down the west stair and up the glass stair while A holds PW.
    { kind: 'runTo', x: 700 },
    { kind: 'runTo', x: 230, maxTicks: 400 },
    { kind: 'jumpTo', x: 200 },
    { kind: 'jumpTo', x: 120 },
    { kind: 'jumpTo', x: 200 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 230 },
    // Hold the feral against the glass, then lead it east into LE.
    { kind: 'runTo', x: 900 },
    { kind: 'waitUntil', tick: 820 },
    { kind: 'runTo', x: 1800, maxTicks: 600 },
    { kind: 'wait', ticks: 400 },
  ],
};
