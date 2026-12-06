import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { rayLaser } from '../prisms';
import { block, spawnOn } from './build';

/** Floor top everywhere (doc y 12). */
const FLOOR = 480;
/** Echo-glass tops: 40 px over the floor, inside the paradox snag's 48. */
const STONE = 440;

/** The emitter, prism Q2 and receiver RX ride one line along the ceiling. */
const BEAM_Y = 60;
const Q2_X = 1250;

/** The archer's ledge GL and the gallery ring's mouth πa. */
const GL_X = 1400;
const GL_W = 160;
const GL_TOP = 320;
const PI_A = { x: 1640, y: 300 };

/** SH, the echo-glass riser under P1, between GL and the arch. */
const SH_X = 1700;

/** The arch: cyan static over a glass pane over a pit. */
const ARCH_X = 1880;

/** The vitrine: a sealed glass case at the east end (its interior). */
const CASE_X = 2620;
const CASE_TOP = 40;
const PI_B = { x: CASE_X + 20, y: 100 };
const T3_X = 2730;

/** The isolated ledge IL, the exit's. */
const IL_X = 2370;
const IL_W = 210;
const IL_TOP = 240;

/** Hold a direction for exactly n ticks (a runTo that never arrives). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/** Echo glass (only your clones stand on it) or now glass (only you). */
const glass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  solidFor: 'echoes' | 'runner'
): PlatformDef => ({ id, x, y, width, height, style: 'stone', solidFor });

/** A pane of the sealed vitrine: stone drawn as clear glass. */
const pane = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  skin: 'glass-case',
});

/**
 * Daily 70 · Hall of Glass (plans/daily/challenges/daily_070.md), Week 10
 * day 7, the capstone. Every glass of the week at once: echo glass and now
 * glass, a cracking pane, a prism and its receiver, mirrors, two portal
 * pairs and the Mirror strain. The gallery ring π is switch-gated
 * (`PortalDef.requiredSwitchIds`, new): its rings are dark brass until the
 * beam reaches RX and P2 and P3 are held.
 *
 * - Echo 1 hops the sorting room's cyan stones (you walk the amber floor
 *   under them), walks under GL and climbs the echo-glass riser SH east of
 *   it: P1 holds stair GB out from 543 to 671, a 2.1 s window for you to
 *   climb onto GL. Then it walks into the cyan arch CA on the glass pane
 *   GP and idles: Mirror at 756, 60 ticks after its centre came in.
 *   Recorded from there on, it is written backwards: you walk 97 ticks
 *   west from the arch, and it walks 97 ticks east instead, off GP at 791
 *   (97 ticks on it: cracked at 90, 53 short of breaking), into floor ring
 *   ρa (859), out of ρb on the isolated ledge IL and onto the mirror plate
 *   P3 (864).
 * - Echo 2 hops the stones to EG3 and shoots two 45° Stun Arrows from it
 *   (306, 353): prism Q2 turns ↑ → ↗ → → and the beam reaches RX (401).
 *   It walks on to P2 under GL and stands (504).
 * - You walk the now glass to GB, climb it and GL while echo 1 holds P1
 *   (on GL at 619) and stand on GL's eastern third. π lights at 864; a
 *   level shot from x 1550 flies into πa, out of πb inside the vitrine,
 *   folds down at M3 and west at M4 and latches T3 (934). Walk off GL
 *   (under πa), across GP, into ρa, out on IL past echo 1 and into the
 *   exit: 1133 (18.9 s).
 *
 * Changes from the doc:
 * - Screen 1 has no plate. Every echo is a recording of you, and you fall
 *   through echo glass: the doc's first echo could never cross pit CH1
 *   (B1 out only while P1 is held, and nobody holds P1 while echo 1 is
 *   recorded), so it could never leave screen 1. Both pits are now floored
 *   with now glass for you and stepped with echo-glass stones 40 px up for
 *   your echoes: record a hop at each stone or the echo falls through the
 *   amber floor (tested). 40 px is inside the paradox snag's 48, so an echo
 *   on a stone never drifts while you walked the floor beneath it.
 * - P1 sits on an echo-glass riser SH between GL and the arch and holds
 *   GB, the stair to GL (doc: B1 over CH1; the doc's GB is on P2). On the
 *   doc's shelf, 120 px up over a step, an echo holding P1 snagged into
 *   Stall 70 ticks after stepping on (its recording fell through the
 *   glass): it could never do a second job. On a 40 px riser it never
 *   drifts. SH stands east of P2, where echo 2 never has to hop it (a
 *   riser stops an echo walking into it).
 * - π needs P2 as well as RX and P3 (doc: RX and P3). With the doc's
 *   wiring one echo did everything (tested, 1133 ticks): P1 for your climb,
 *   then the arch and P3, while you turned Q2 from the now glass. Now P2
 *   and P3 must hold at the moment you shoot, so both echoes are pinned,
 *   and P2 sits under GL, where no one can ride an echo up.
 * - P3 is a mirror plate (`SwitchDef.mirrorOnly`). With a plain plate a
 *   clean echo 1 walked straight through the arch and ρ onto P3, no Mirror
 *   at all (tested, 1063 ticks).
 * - πb, M3, M4 and T3 are sealed in a glass vitrine at the east end
 *   (stage 69's cases). In the open, a jump-shot from IL's east end hit M3
 *   directly and latched T3 with no π, beam, P2 or P3 (tested). Only an
 *   arrow through πb gets in; T3 faces east (an arrow folded west by M4).
 *   M3 and M4 are "\" and "/" (doc: both 45°, which would turn it up).
 * - Positions: Q2 at x 1250 (doc 1300) so a 45° shot from EG3 or from the
 *   now glass at x ≈ 850 hits it; GL 1400–1560, πa (1640, 300); ρ from
 *   (2240, 452) to (2390, 212); IL 2370–2580 (doc 2500–2700). The range
 *   limit holds: the folded shot is ≈ 650 px from GL's east end, it falls
 *   short from any stance west of x 1510 (GL's eastern third is the lip),
 *   and walking east off GL drops you under πa (centre 356 at the ring).
 * - No step ST (SH is a 40 px riser), no doc B1, and nobody hops echo 1 on
 *   IL: echoes are not solid sideways, you walk through it.
 * - Purifying echo 1 is not harmless here: P3 lets go and π goes dark.
 * - Left out: the Frost Arrow × 2 reward (no `riftReward` field), the
 *   Primer card, the Mirror echo's dotted preview and GP's crack overlay
 *   beyond the glass renderer's own.
 */
export const DAILY_070: LevelDef = {
  id: 'daily-070-hall-of-glass',
  dayLabel: 'Daily 83 • Hall of Glass',
  title: 'Hall of Glass',
  subtitle: 'One recording, both hands.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 24000,
  parMoves: 60,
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
  spawn: spawnOn(46, FLOOR),
  platforms: [
    block('hg-wall-w', 0, 0, 20),
    // Screen 1, the Sorting Room: two pits floored with now glass (you)
    // and stepped with echo glass (your echoes).
    block('hg-f1', 20, FLOOR, 340),
    glass('hg-ng1', 360, FLOOR, 280, 20, 'runner'),
    glass('hg-eg1', 420, STONE, 80, 20, 'echoes'),
    glass('hg-eg2', 540, STONE, 60, 20, 'echoes'),
    block('hg-f2', 640, FLOOR, 120),
    glass('hg-ng2', 760, FLOOR, 240, 20, 'runner'),
    glass('hg-eg3', 860, STONE, 60, 20, 'echoes'),
    // Screen 2, the Gallery of Turns.
    block('hg-f3', 1000, FLOOR, ARCH_X - 1000),
    // The emitter's bracket.
    { id: 'hg-bracket', x: 940, y: 40, width: 20, height: 40, style: 'stone' },
    // SH: the echo-glass riser under P1.
    glass('hg-sh', SH_X, STONE, 80, FLOOR - STONE, 'echoes'),
    {
      id: 'hg-gb',
      x: GL_X - 80,
      y: 400,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p1',
      behavior: 'extend',
    },
    {
      id: 'hg-gl',
      x: GL_X,
      y: GL_TOP,
      width: GL_W,
      height: 20,
      style: 'stone',
    },
    // GP: the arch's cracking glass over a pit.
    {
      id: 'hg-gp',
      x: ARCH_X,
      y: FLOOR,
      width: 80,
      height: 20,
      style: 'glass',
    },
    // Screen 3, the Reflection Room.
    block('hg-f4', ARCH_X + 80, FLOOR, 2860 - ARCH_X - 80),
    block('hg-wall-e', 2860, 0, 20),
    {
      id: 'hg-il',
      x: IL_X,
      y: IL_TOP,
      width: IL_W,
      height: 20,
      style: 'stone',
    },
    // The vitrine: sealed glass around πb, M3, M4 and T3.
    pane('hg-case-w', CASE_X - 20, CASE_TOP - 20, 20, FLOOR - CASE_TOP + 20),
    pane('hg-case-top', CASE_X - 20, CASE_TOP - 20, 2860 - CASE_X + 20, 20),
  ],
  switches: [
    {
      id: 'p1',
      x: SH_X + 10,
      y: STONE,
      width: 60,
      color: 'cyan',
      label: 'P1',
      wirePoints: [
        { x: SH_X + 40, y: STONE + 4 },
        { x: SH_X + 40, y: 470 },
        { x: GL_X - 40, y: 470 },
        { x: GL_X - 40, y: 420 },
      ],
    },
    {
      id: 'p2',
      x: GL_X + 40,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'P2',
      wirePoints: [
        { x: GL_X + 70, y: FLOOR },
        { x: GL_X + 70, y: 350 },
        { x: PI_A.x, y: 350 },
        { x: PI_A.x, y: PI_A.y + 30 },
      ],
    },
    {
      id: 'p3',
      x: IL_X + 50,
      y: IL_TOP,
      width: 60,
      color: 'cyan',
      label: 'P3',
      mirrorOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: IL_X + 80, y: IL_TOP },
        { x: IL_X + 80, y: 12 },
        { x: PI_A.x, y: 12 },
        { x: PI_A.x, y: PI_A.y - 30 },
      ],
    },
  ],
  lasers: [rayLaser('em2', 960, BEAM_Y, 0)],
  // ↑ to start: the beam hits the ceiling. Two hits send it east to RX.
  prisms: [{ id: 'q2', x: Q2_X, y: BEAM_Y, angle: 270, hookable: false }],
  receivers: [{ id: 'rx', x: 1900, y: BEAM_Y, facing: 'west' }],
  portals: [
    { id: 'pi', a: PI_A, b: PI_B, requiredSwitchIds: ['rx', 'p2', 'p3'] },
    { id: 'rho', a: { x: 2240, y: 452 }, b: { x: IL_X + 20, y: 212 } },
  ],
  mirrors: [
    { id: 'm3', x: 2800, y: PI_B.y - 20, angle: 135 },
    { id: 'm4', x: 2800, y: 420, angle: 45 },
  ],
  targets: [
    { id: 't3', x: T3_X, y: 440, ticks: 240, latch: true, facing: 'right' },
  ],
  riftFields: [
    {
      id: 'ca',
      rect: { x: ARCH_X, y: 360, w: 80, h: 120 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: ARCH_X + 40, y: 360 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: IL_X + 170,
    y: IL_TOP,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t3'],
    requiresKey: false,
  },
  hints: [
    'Glass sorts the guests: you walk the amber floor, your echoes hop the cyan stones above it.',
    'An echo that lingers in the cyan arch walks in the mirror from then on. Write the rest backwards.',
    'The gallery ring lights only while the beam, the amber plate and the high cyan plate all hold. Range carries through it: shoot from the lip.',
  ],
};

/** Both sorting pits on the echo-glass stones, ending on EG3. */
const sortingRoom: WaypointAction[] = [
  { kind: 'runTo', x: 330 },
  { kind: 'jumpTo', x: 460 },
  { kind: 'jumpTo', x: 570 },
  { kind: 'jumpTo', x: 680 },
  { kind: 'runTo', x: 740 },
  { kind: 'jumpTo', x: 889 },
  { kind: 'jumpTo', x: 1040 },
];

export const DAILY_070_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'P1 for your climb, then the arch: Mirror, walked backwards onto P3',
      actions: [
        ...sortingRoom,
        { kind: 'runTo', x: SH_X - 30, maxTicks: 400 },
        { kind: 'jumpTo', x: SH_X + 40 },
        { kind: 'waitUntil', tick: 660 },
        // Into the arch, and stand while the ring fills (Mirror at 756).
        { kind: 'runTo', x: ARCH_X + 40, maxTicks: 400 },
        { kind: 'wait', ticks: 70 },
        // Written backwards: 97 ticks west here is 97 east into ρ, onto P3.
        hold(-1, 97),
      ],
    },
    {
      roleLabel: 'Turns Q2 twice from EG3, then holds P2',
      actions: [
        ...sortingRoom.slice(0, -1),
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 30 },
        { kind: 'fire', up: true },
        { kind: 'jumpTo', x: 1040 },
        { kind: 'runTo', x: GL_X + 70, maxTicks: 400 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1280, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'p1', maxTicks: 400 },
    { kind: 'jumpTo', x: 1370 },
    { kind: 'jumpTo', x: 1450 },
    { kind: 'runTo', x: 1550 },
    // The ring glows once echo 1 is on P3.
    { kind: 'waitForSwitch', switchId: 'p3', maxTicks: 800 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 60 },
    { kind: 'runTo', x: 2420, maxTicks: 600 },
    { kind: 'runTo', x: IL_X + 170, maxTicks: 200 },
  ],
};
