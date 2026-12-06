import { turnCos, turnSin } from '../fields';
import { iceFloor } from '../ice';
import type { LevelDef, MoverDef, Point } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The clock face's centre C. */
const CX = 960;
const CY = 560;

/**
 * A hand's track: `laps` turns clockwise round C from `startDeg` (0 = III,
 * 90 = VI, y down), a point every `stepDeg` (the engine's replay-safe sine,
 * so every replay matches).
 */
const handTrack = (
  r: number,
  startDeg: number,
  stepDeg: number,
  laps: number
): Point[] => {
  const pts: Point[] = [];
  for (let d = 0; d <= 360 * laps; d += stepDeg) {
    const t = (startDeg + d) / 360;
    pts.push({ x: CX + r * turnCos(t), y: CY + r * turnSin(t) });
  }
  return pts;
};

/**
 * A clock hand: a level 20 px deck whose centre runs round C at
 * `degPerSec` while the drive plate is held, and stops where it is when
 * it isn't. It is a powered `pingpong` mover (`belfry.ts`: its own clock
 * runs only while `pD` is on) whose path is the circle, drawn as chords
 * every `stepDeg` (sagitta ≤ 0.1 px), and long enough (`laps`) never to
 * turn back inside a 90 s run.
 */
const hand = (
  id: string,
  r: number,
  width: number,
  startDeg: number,
  degPerSec: number,
  stepDeg: number,
  laps: number
): MoverDef => ({
  id,
  width,
  height: 20,
  mode: 'pingpong',
  switchId: 'pD',
  path: handTrack(r, startDeg, stepDeg, laps),
  // One chord (2r·sin(step/2)) every stepDeg/degPerSec seconds.
  speed: (2 * r * turnSin(stepDeg / 720) * degPerSec) / stepDeg,
});

/**
 * Vault 117 · The Glacier Clock (plans/campaign/stages/stage_117.md), a
 * vault (9 gold fragments from the Frostbloom Reaches). The Spire's great
 * clock fills the 2×2 chamber, stopped at half past twelve: the minute
 * hand MH (r 360, 120 wide) at VI, the hour hand HH (r 200, 100 wide)
 * halfway from XII to I. They share a drive, HH at a quarter of MH's
 * speed (45°/s and 11.25°/s, 8 s a minute-hand lap). The pendulum, an ice
 * block, lies on the ice; pushed east it slides onto the drive plate
 * against the pillar and the clock runs for good. The noon door at XII
 * needs a body on the bell plate at IX (a minute-hand stop) and on the
 * star plate at III (an hour-hand stop). MH's riders dodge four teeth a
 * lap: icicles at half past seven and the spike crown at half past ten
 * spare only the west and the east end in turn, the crescent ledge
 * shoves them west at noon, and icicles at half past four spare only the
 * east end.
 *
 * - Echo 1, the minute, pushes the pendulum (the clock starts at tick
 *   ~352), boards MH at VI, rides its west end to IX and steps west onto
 *   `pIX` (tick ~480).
 * - Echo 2, the hour, boards MH at VI, takes its west end past the half
 *   past seven icicles, its east end past the crown, is shoved west at
 *   noon, and at twenty to three, as MH catches HH, steps down off MH's
 *   west end onto HH. It rides HH for half a second, until HH's deck is
 *   level with the star niche, and walks west into it onto `pIII`.
 * - You board MH with them and ride a lap and a half, changing ends about
 *   every 2 s: west, east (crown), shoved west (noon, door shut), east
 *   (half past four), west (half past seven), east (crown), then at the
 *   second noon the door is open: step up onto the crescent ledge.
 *
 * Changes from the doc (each keeps an owner's rule, the engine's physics
 * or a route found in the cheese hunt):
 * - Pace (the owner's no-idle rule): the doc's clock (30°/s, 7.5°/s, both
 *   hands at VI) had echo 2 stand 36 s on HH and you ride 4½ laps. Here
 *   the clock runs at 45°/s and 11.25°/s (still 4:1) and stopped at half
 *   past twelve, so HH starts 15° past XII; echo 2 boards it late, with a
 *   hop between hands (the doc's own alternative line), instead of
 *   boarding before the clock starts. Two icicle strips (x 726–786 and
 *   1134–1194, y 790) give every half lap a tooth. The run is ~19 s.
 * - No ice tops on the hands: ice (`ice.ts`) is a static floor surface and
 *   a mover deck is stone; riders are carried as on any gear platform.
 * - The engine's `orbit` mover runs on the world clock, so a hand is a
 *   powered `pingpong` mover tracing the circle (it stops where it is when
 *   `pD` drops, as the doc's `drivenBy` asks).
 * - No hub step (nobody boards HH at VI now; the doc's was 170 px over
 *   the floor anyway).
 * - The pendulum lies 80 px further west and slides 300 px (doc 400) onto
 *   `pD` (x 1460–1500), so the clock starts ~1 s sooner and nobody stands
 *   on the frozen hand for more than ~3 s. The ice starts under it (x
 *   1160), so its pusher stands on stone and turns straight back; the ice
 *   is listed first so a body straddling the edge stands on the stone.
 * - The star ledge is flush with HH at III (y 550) and roofed (x 990–1100,
 *   y 485–505): a 45 px slot only HH's rider walks through. Without the
 *   roof a rider on MH or HH at XII dropped onto `pIII` and the hour hand
 *   was never needed; the roof's 40 px overhang past the ledge stops a
 *   slip under it from its top, and no running jump from MH at III and no
 *   Anchor swing threads the slot (brute-forced).
 * - The crescent ledge is an alcove: a cap wall (x 1200–1220, y 0–170) on
 *   its east end, so it is reached only through the noon door. From MH at
 *   about one o'clock you could hop onto its east end.
 * - The spike crown sits 30 px east (x 650–710) so it spares only riders
 *   22 px or more east of MH's centre; each strip spares one end only, so
 *   a rider moves ≥ 44 px between teeth.
 * - The noon door is one gate on both plates (`controlledBySwitchIds`).
 * - Vaults hide no gold fragment. Left out: the clock face overlay and its
 *   hymn glyphs, the hands' arms and hub, mounts for the crown and
 *   icicles, the ice-topped hand skin, the frost-burst on clock start, the
 *   HUD arrival overlay and the landing chevron, the first-clear Spirit
 *   Ink and silver map fragment.
 */
export const STAGE_117: LevelDef = {
  id: 'glacier-clock',
  dayLabel: 'Lv 117 • Vault • Frozen Spire',
  title: 'The Glacier Clock',
  subtitle: 'Set the time with your past selves.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  // 10 Region-6 fragments come before it (103–108, 111–113, 115).
  vaultUnlock: { region: 6, goldFragments: 9 },
  parAttempts: 9,
  parTimeMs: 24000,
  parMoves: 24,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 1000),
  platforms: [
    // Ice first: someone straddling the edge stands on the stone.
    iceFloor('gc-ice', 1160, 1000, 340, 80),
    block('gc-floor', 25, 1000, 1135, 80),
    block('gc-pillar', 1500, 920, 40, 80),
    block('gc-floor-e', 1540, 1000, 355, 80),
    // IX: the bell ledge. III: the star niche, roofed. XII: the crescent
    // alcove behind the noon door.
    block('gc-bell', 380, 540, 80, 20),
    block('gc-star', 1000, 550, 60, 20),
    block('gc-star-roof', 990, 485, 110, 20),
    block('gc-crescent', 1060, 150, 140, 20),
    block('gc-crescent-cap', 1200, 0, 20, 170),
    {
      id: 'noon',
      x: 1040,
      y: 0,
      width: 20,
      height: 150,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'pIX',
      controlledBySwitchIds: ['pIX', 'pIII'],
      behavior: 'retract',
    },
  ],
  movers: [
    hand('mh', 360, 120, 90, 45, 3, 12),
    hand('hh', 200, 100, 285, 11.25, 4, 3),
  ],
  iceBlocks: [{ id: 'ib-d', x: 1160, y: 960 }],
  switches: [
    {
      id: 'pD',
      x: 1460,
      y: 1000,
      width: 40,
      color: 'amber',
      label: 'Drive',
      wirePoints: [
        { x: 1480, y: 1000 },
        { x: 1480, y: 1040 },
        { x: 960, y: 1040 },
        { x: 960, y: 1000 },
      ],
    },
    {
      id: 'pIX',
      x: 380,
      y: 540,
      width: 80,
      color: 'cyan',
      label: 'IX',
      wirePoints: [
        { x: 420, y: 540 },
        { x: 420, y: 20 },
        { x: 1040, y: 20 },
      ],
    },
    {
      id: 'pIII',
      x: 1000,
      y: 550,
      width: 60,
      color: 'magenta',
      label: 'III',
      wirePoints: [
        { x: 1030, y: 550 },
        { x: 1030, y: 30 },
        { x: 1060, y: 30 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    // The icefall bed on the way in, then MH's teeth: icicles at half past
    // seven (spare the west end), the crown at half past ten (east end),
    // icicles at half past four (east end).
    { id: 'icefall', x: 400, y: 1000, width: 120, orientation: 'up' },
    { id: 'icicles-vii', x: 726, y: 790, width: 60, orientation: 'down' },
    { id: 'crown', x: 650, y: 260, width: 60, orientation: 'down' },
    { id: 'icicles-iv', x: 1134, y: 790, width: 60, orientation: 'down' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1100,
    y: 150,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The pendulum block is the clock’s weight: one push and the hands turn for good.',
    'The noon door wants a body at nine and one at three. Only the hour hand reaches three.',
    'At twenty to three the minute hand catches the hour hand: step down onto it.',
    'Each tooth on the minute hand’s round spares one end. Change ends between them.',
  ],
};

export const STAGE_117_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The minute: pushes the pendulum, rides MH to IX, holds pIX',
      actions: [
        { kind: 'runTo', x: 370 },
        { kind: 'jumpTo', x: 580 },
        { kind: 'runTo', x: 1154 },
        { kind: 'runTo', x: 1060 },
        { kind: 'jumpTo', x: 920 },
        {
          kind: 'waitForMover',
          moverId: 'mh',
          at: { x: 600, y: 600 },
          within: 12,
        },
        { kind: 'jumpTo', x: 420 },
      ],
    },
    {
      roleLabel: 'The hour: rides MH, steps down onto HH, walks to pIII',
      actions: [
        { kind: 'runTo', x: 370 },
        { kind: 'jumpTo', x: 580 },
        // Under the frozen hand and back: it starts as you board.
        { kind: 'runTo', x: 890 },
        { kind: 'runTo', x: 840 },
        { kind: 'jumpTo', x: 925 },
        // West end past half past seven, east end past the crown, back to
        // the west end for the step down.
        { kind: 'waitUntil', tick: 400 },
        { kind: 'walk', dir: 1, ticks: 15 },
        { kind: 'waitUntil', tick: 532 },
        { kind: 'walk', dir: -1, ticks: 13 },
        {
          kind: 'waitForMover',
          moverId: 'mh',
          at: { x: 1291, y: 419 },
          within: 8,
        },
        { kind: 'runTo', x: 1150 },
        // To HH's west end, out from under the roof; go once HH's deck is
        // level with the niche (top ≥ 539).
        { kind: 'runTo', x: 1114 },
        {
          kind: 'waitForMover',
          moverId: 'hh',
          at: { x: 1160, y: 549 },
          within: 2,
        },
        { kind: 'runTo', x: 1030 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 370 },
    { kind: 'jumpTo', x: 580 },
    { kind: 'runTo', x: 840 },
    { kind: 'jumpTo', x: 990 },
    // Change ends between MH's teeth: west (half past seven), east (crown),
    // shoved west at noon, east (half past four), west (half past seven),
    // east (crown), then up through the door.
    { kind: 'waitUntil', tick: 325 },
    { kind: 'walk', dir: -1, ticks: 14 },
    { kind: 'waitUntil', tick: 470 },
    { kind: 'walk', dir: 1, ticks: 15 },
    { kind: 'waitUntil', tick: 650 },
    { kind: 'walk', dir: 1, ticks: 10 },
    { kind: 'waitUntil', tick: 790 },
    { kind: 'walk', dir: -1, ticks: 14 },
    { kind: 'waitUntil', tick: 890 },
    { kind: 'walk', dir: 1, ticks: 14 },
    { kind: 'waitUntil', tick: 1040 },
    { kind: 'jumpTo', x: 1120 },
    { kind: 'runTo', x: 1134 },
  ],
};
