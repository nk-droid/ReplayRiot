import type { RiftZoneDef } from '../corruption';
import { fixedLamp } from '../eclipse';
import type { LampDef, LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { PendulumDef } from '../pendulums';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

const FLOOR = 420;

/** Segment 1: the two pendulums' pivots. */
const PD1 = 640;
const PD2 = 1240;
/** A tunnel wall spans its blade's low swing: pivot ± this. */
const TUNNEL_HALF = 210;
/** The tunnel's ceiling (80 px over the floor). */
const TUNNEL_TOP = 340;
/** A perch's top, against its tunnel's west face. */
const PERCH_TOP = 350;

/** Segment 2: the chasm under BR2. */
const CHASM = 3320;
const CHASM_W = 280;

/** Segment 3: the near floor's lip, HL3's east end, FL3's west face. */
const LIP3 = 4300;
const HL3_END = 4440;
const FL3 = 4720;
const GP3 = 5300;

/** Segment 4: HL4's edge (the well's west lip) and the far floor. */
const HL4_END = 6260;
const FAR4 = 6570;

/** A lamp at (x, y) aimed at a stall point (engine angle, 0° = right). */
const lampAt = (
  id: string,
  x: number,
  y: number,
  at: { x: number; y: number }
): LampDef =>
  fixedLamp({
    id,
    x,
    y,
    deg: Math.round((Math.atan2(at.y - y, at.x - x) * 180) / Math.PI),
    halfAngleDeg: 8,
    lengthPx: Math.round(Math.hypot(at.x - x, at.y - y)) + 40,
  });

/** A grey field whose node sits behind a grille (nothing covers it). */
const stallField = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  pulse?: RiftZoneDef['pulse']
): RiftZoneDef => ({
  id,
  rect: { x, y, w, h },
  strain: 'stall',
  mode: pulse ? 'pulse' : 'static',
  ...(pulse ? { pulse } : {}),
  nodeAt: { x: x + w / 2, y },
  nodeCoverable: false,
  nodeShielded: true,
});

/** A segment-1 pendulum: fast (64 ticks) and wide (40°). */
const tunnelBlade = (id: string, x: number): PendulumDef => ({
  id,
  pivot: { x, y: 60 },
  length: 340,
  amplitude: 40,
  period: 64,
  phase: 0,
});

/** The wall over a tunnel: stone from the sky down to 80 px over the floor. */
const tunnelWall = (id: string, pivot: number): PlatformDef =>
  block(id, pivot - TUNNEL_HALF, 0, TUNNEL_HALF * 2, TUNNEL_TOP);

/** The perch at a tunnel's west face, under its blade's west apex. */
const perch = (id: string, pivot: number): PlatformDef =>
  block(id, pivot - TUNNEL_HALF - 60, PERCH_TOP, 60, 10);

/** Only an echo standing on a perch has its centre in the perch's field. */
const perchField = (id: string, pivot: number): RiftZoneDef =>
  stallField(id, pivot - 252, PERCH_TOP - 50, 28, 50);

const plate = (
  id: string,
  x: number,
  y: number,
  color: SwitchDef['color'],
  label: string
): SwitchDef => ({ id, x, y, width: 40, color, label, wirePoints: [] });

const portcullis = (
  id: string,
  x: number,
  y: number,
  height: number,
  switchId: string
): PlatformDef => ({
  id,
  x,
  y,
  width: 40,
  height,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior: 'retract',
  skin: 'portcullis',
});

/**
 * Daily 88 · The Long Night (plans/daily/challenges/daily_088.md), Week 13
 * day 4. Eight screens, three Sundial Beacons, one eclipse (1200 ticks, the
 * last 480 dark, offset 300: dark at chamber ticks 420–899, 1620–2099,
 * 2820–3299). Beacons clear your echoes and restart every machine, but not
 * the sky (`eclipse.persistAcrossBeacons`): each segment's sky runs on from
 * the tick its beacon lit. A sundial can't be read in the dark
 * (`SegmentDef.requiresLight`), so every beacon commits by daylight.
 *
 * - Pendulum Hours (0–981): wait out the light. At 422 echo 1 jumps onto
 *   PD1's perch, stalls at 480 (30 dark ticks) and holds the blade high at
 *   491. Echo 2 walks the held tunnel, jumps onto PD2's perch at 682,
 *   stalls at 740, holds PD2 at 747. You walk both tunnels under the held
 *   blades and wait at B1: dawn comes at 900, the lamps free both blades at
 *   930 behind you, and B1 lights at 981.
 * - Daylight Road (sky 981–1506): echo 1 holds P2a inside the Feral
 *   corridor, harmless by day; echo 2 lights T2 with a 45° shot from the
 *   corridor at 363 (lit 395–514). You wait at the chasm, cross BR2 and
 *   light B2 at 525, 114 ticks before dusk.
 * - Night Step, Dawn Key (sky 1506–2353): echo 1 is the step under HL3.
 *   Echo 2 climbs it, waits at HL3's end in the pulsing grey field and walks
 *   on at 237: it stalls mid-fall over the well at 270, 30 dark ticks into
 *   the pulse. You follow it off HL3, land on its head and jump to FL3. At
 *   dawn (594) lamp L3 frees it at 624; it falls the rest of its take onto
 *   the key (637), G3 lifts, you jump GP3 and light B3 at 847.
 * - The Long Night (sky 2353–3308): echo 1 waits on HL4 for the night and
 *   walks off its edge at 487; 30 dark ticks later (524) it stalls in PD4's
 *   path and the blade halts against it at 540. Echo 2 jumps from HL4 onto
 *   its head and over the held (still lethal) blade to the far floor, inside
 *   30 dark ticks of static, and holds PX (760). You cross the same way and
 *   exit at 955, before lamp L4 frees the blade at 977. 3308 ticks (55.1 s).
 *
 * Changes from the doc:
 * - Segment 1 is rebuilt around tunnels. On the doc's open floor a lone
 *   runner jumps a swinging blade (a search of every walk, wait and jump
 *   finds a pass), and the doc's hurdle over stall and halted blade is the
 *   same jump. Now each blade's low swing (where it cuts a standing body)
 *   lies inside an 80 px tunnel through a wall up to the sky, so nobody
 *   jumps there (the search finds no pass). The jam is made from a perch at
 *   the tunnel's west face, under the blade's west apex: an echo stalled
 *   there holds the blade high, its rim 12 px over your head, and you walk
 *   under it. The blades swing in 64 ticks at 40° (doc 120, 35°) so the
 *   blade comes back to the perch within 51–57 ticks: a daylight stall (60)
 *   never forms (tested at every jump tick of a swing) and a night one (30)
 *   does, in a 16-tick slot each swing.
 * - T2 has no facing (a faced bullseye takes only level shots, so the doc's
 *   45° shot could never light it); it hangs at the plaque's west face
 *   (2930, 160), so only an arrow from the west reaches it, from anywhere
 *   in x ≈ 2651–2699 (doc 2728). It holds 120 ticks (doc 240): with 240 you
 *   lit it yourself from the corridor and still crossed (tested). The chasm
 *   is 280 px (doc 240) and no leap from an echo's head at its lip clears it
 *   (tested).
 * - Segment 3: the grey field rf3 pulses (on 40 of every 120 ticks; doc
 *   static), so no echo ever stalls in it by day. On a static field echo 2
 *   waiting at HL3's end in daylight stalled in the air over the well
 *   (tested, tick 255): the night wasn't needed for the step. HL3 overhangs
 *   the well (x 4100–4440, near floor's lip 4300) and the field starts
 *   110 px past the lip, so an echo jumping in from the near floor makes no
 *   usable step (tested); you reach the stall from HL3, which needs echo 1
 *   too. FL3 is 280 px past HL3's end. Echo 1 stands at 4040 (doc 4080):
 *   under HL3's lip echo 2 bumped its head on the climb.
 * - Segment 4: rf4 covers only x 6275–6410, y 200–440 (doc 6250–6540,
 *   200–480). It starts past HL4's edge, so no echo stands in it, and a
 *   stall forms exactly 30 dark ticks after the step off. With the doc's
 *   field echo 2 stalled on echo 1's head while it crossed (tested). The
 *   well is 310 px (doc 220): no leap from HL4, or from an echo's head on
 *   it, reaches the far floor (tested). PD4 hangs at x 6430 (doc 6450).
 * - B3 doesn't name P-key (doc `requires`): a beacon's plates don't count
 *   echoes, and G3 already needs the key. Commits at 981 / 1506 / 2353
 *   (doc ≈ 950 / 1465 / 2390).
 * - Left out: the daily metadata (`dailyNumber`, `riftKit`, `weeklySet`,
 *   `dailyReward`: no engine fields), the Rift Fragment and Crown of Echoes
 *   rewards, new Sundial Beacon art (a dark beacon shows the existing
 *   not-ready frame) and the doc's late-B2 solvability test.
 */
export const DAILY_088: LevelDef = {
  id: 'daily-088-the-long-night',
  dayLabel: 'Daily 90 • The Rift Crown',
  title: 'The Long Night',
  subtitle: 'Beacons reset your echoes. Never the sky.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 7680,
  height: 540,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 69000,
  parMoves: 140,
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
  eclipse: {
    period: 1200,
    darkTicks: 480,
    phaseOffset: 300,
    persistAcrossBeacons: true,
  },
  spawn: spawnOn(80, FLOOR),
  segments: [
    {
      id: 'pendulum-hours',
      title: 'Pendulum Hours',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
      beacon: { x: 1880, y: FLOOR },
      requiresLight: true,
    },
    {
      id: 'daylight-road',
      title: 'Daylight Road',
      spawn: spawnOn(1866, FLOOR),
      maxClones: 2,
      beacon: { x: 3800, y: FLOOR },
      requiresLight: true,
    },
    {
      id: 'night-step',
      title: 'Night Step, Dawn Key',
      spawn: spawnOn(3786, FLOOR),
      maxClones: 2,
      beacon: { x: 5720, y: 300 },
      requiresLight: true,
    },
    {
      id: 'long-night',
      title: 'The Long Night',
      spawn: spawnOn(5706, 300),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ln-wall-w', 0, 0, 20),
    // Segment 1: two tunnels under their blades, a perch at each west face.
    block('ln-floor1', 20, FLOOR, CHASM - 20),
    tunnelWall('ln-tunnel1', PD1),
    perch('ln-perch1', PD1),
    tunnelWall('ln-tunnel2', PD2),
    perch('ln-perch2', PD2),
    // Segment 2: the plaque T2 hangs on, the chasm and its bridge.
    block('ln-plaque', 2920, 100, 40, 120),
    {
      id: 'br2',
      x: CHASM,
      y: FLOOR,
      width: CHASM_W,
      height: 20,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchIds: ['p2a', 't2'],
    },
    block('ln-floor2', CHASM + CHASM_W, FLOOR, LIP3 - CHASM - CHASM_W),
    // Segment 3: HL3 overhangs the well; FL3 beyond, split by GP3.
    block('hl3', 4100, 300, HL3_END - 4100, 20),
    block('well3', LIP3, 520, FL3 - LIP3, 20),
    block('fl3a', FL3, 300, GP3 - FL3),
    block('fl3b', GP3 + 180, 300, 5760 - GP3 - 180),
    portcullis('g3', 4900, 140, 160, 'p-key'),
    // Segment 4: the step, HL4 over the well's lip, the far floor.
    block('ln-floor4', 5760, FLOOR, HL4_END - 5760),
    block('st4', 5880, 340, 80, 20),
    block('hl4', 5960, 280, HL4_END - 5960, 20),
    block('ln-floor4b', FAR4, FLOOR, 7660 - FAR4),
    portcullis('gx', 7240, 260, 160, 'px'),
    block('ln-wall-e', 7660, 0, 20),
  ],
  pendulums: [
    tunnelBlade('pd1', PD1),
    tunnelBlade('pd2', PD2),
    {
      id: 'pd4',
      pivot: { x: 6430, y: 90 },
      length: 300,
      amplitude: 40,
      period: 120,
      phase: 0,
    },
  ],
  riftFields: [
    perchField('rf1', PD1),
    perchField('rf2', PD2),
    {
      id: 'rf-day',
      rect: { x: 2040, y: 220, w: 1200, h: 200 },
      strain: 'feral',
      mode: 'pulse',
      pulse: { onTicks: 50, offTicks: 70, offsetTicks: 0 },
      nodeAt: { x: 2640, y: 220 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    stallField('rf3', HL3_END - 30, 200, 190, 320, {
      onTicks: 40,
      offTicks: 80,
      offsetTicks: 0,
    }),
    stallField('rf4', HL4_END + 15, 200, 135, 240),
  ],
  lamps: [
    lampAt('l1', PD1 - 300, 80, { x: PD1 - 238, y: 331 }),
    lampAt('l2', PD2 - 300, 80, { x: PD2 - 238, y: 331 }),
    lampAt('l3', 4620, 160, { x: 4540, y: 358 }),
    lampAt('l4', 6500, 120, { x: 6392, y: 405 }),
  ],
  targets: [{ id: 't2', x: 2930, y: 160, ticks: 120 }],
  switches: [
    plate('p2a', 2520, FLOOR, 'amber', 'P2a'),
    plate('p-key', 4520, 520, 'magenta', 'KEY'),
    plate('px', 6960, FLOOR, 'amber', 'PX'),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 7470,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A blade can only be held at night: an echo on the perch stalls in 30 dark ticks, before the blade comes back.',
    'By day the Feral corridor is harmless. Hold the plate, light the timer, cross.',
    'At night an echo walking off the ledge freezes over the well. At dawn the lamp drops it onto the key.',
    'Freeze an echo in the blade’s path at night and cross on it before dawn.',
  ],
};

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

/** Segment 4: off FL3b, up the step onto HL4. */
const upHl4: WaypointAction[] = [
  { kind: 'runTo', x: 5800 },
  { kind: 'jumpTo', x: 5920 },
  { kind: 'jumpTo', x: 6000 },
];

export const DAILY_088_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Holds PD1 at night from its perch',
          actions: [
            { kind: 'runTo', x: 340 },
            { kind: 'waitUntil', tick: 422 },
            { kind: 'jumpTo', x: 402 },
            wait(10),
          ],
        },
        {
          roleLabel: 'Through tunnel 1, holds PD2 at night',
          actions: [
            { kind: 'runTo', x: 340 },
            {
              kind: 'waitForPendulum',
              id: 'pd1',
              until: 'halted',
              maxTicks: 600,
            },
            { kind: 'runTo', x: 940 },
            { kind: 'waitUntil', tick: 682 },
            { kind: 'jumpTo', x: 1002 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 340 },
        { kind: 'waitForPendulum', id: 'pd1', until: 'halted', maxTicks: 600 },
        { kind: 'runTo', x: 940 },
        { kind: 'waitForPendulum', id: 'pd2', until: 'halted', maxTicks: 600 },
        { kind: 'runTo', x: 1880, maxTicks: 600 },
        { kind: 'waitUntil', tick: 1000 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Holds P2a in the Feral corridor',
          actions: [{ kind: 'runTo', x: 2540 }, wait(10)],
        },
        {
          roleLabel: 'Lights T2 from the corridor',
          actions: [
            { kind: 'runTo', x: 2480 },
            { kind: 'jumpTo', x: 2600 },
            { kind: 'runTo', x: 2675 },
            { kind: 'waitUntil', tick: 345 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2480 },
        { kind: 'jumpTo', x: 2600 },
        { kind: 'runTo', x: 2620 },
        { kind: 'jumpTo', x: 2740 },
        { kind: 'runTo', x: 3300 },
        { kind: 'waitForSwitch', switchId: 't2', maxTicks: 300 },
        { kind: 'runTo', x: 3800, maxTicks: 300 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'The step onto HL3',
          actions: [{ kind: 'runTo', x: 4040 }, wait(10)],
        },
        {
          roleLabel: 'Walks off HL3 at night: the step, then the key',
          actions: [
            { kind: 'runTo', x: 4000 },
            { kind: 'jumpTo', x: 4040 },
            { kind: 'jumpTo', x: 4170 },
            { kind: 'runTo', x: 4412 },
            { kind: 'waitUntil', tick: 237 },
            { kind: 'runTo', x: 4560, maxTicks: 120 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 4000 },
        { kind: 'jumpTo', x: 4040 },
        { kind: 'jumpTo', x: 4170 },
        { kind: 'runTo', x: 4380 },
        { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 400 },
        { kind: 'jumpTo', x: 4540 },
        { kind: 'jumpTo', x: 4760 },
        { kind: 'runTo', x: 4880 },
        { kind: 'waitForSwitch', switchId: 'p-key', maxTicks: 900 },
        { kind: 'runTo', x: 5280, maxTicks: 300 },
        { kind: 'jumpTo', x: 5520 },
        { kind: 'runTo', x: 5720, maxTicks: 300 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Walks off HL4 at night: holds PD4, the bridge',
          actions: [
            ...upHl4,
            { kind: 'runTo', x: 6244 },
            { kind: 'waitUntil', tick: 487 },
            { kind: 'runTo', x: 6392, maxTicks: 60 },
            wait(10),
          ],
        },
        {
          roleLabel: 'Crosses on the stall, holds PX',
          actions: [
            ...upHl4,
            { kind: 'runTo', x: 6200 },
            {
              kind: 'waitForPendulum',
              id: 'pd4',
              until: 'halted',
              maxTicks: 700,
            },
            { kind: 'runTo', x: 6244 },
            { kind: 'jumpTo', x: 6378 },
            { kind: 'jumpTo', x: 6620 },
            { kind: 'runTo', x: 6980 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        ...upHl4,
        { kind: 'runTo', x: 6160 },
        { kind: 'waitUntil', tick: 600 },
        { kind: 'runTo', x: 6244 },
        { kind: 'jumpTo', x: 6378 },
        { kind: 'jumpTo', x: 6620 },
        { kind: 'runTo', x: 7470, maxTicks: 400 },
      ],
    },
  ],
};
