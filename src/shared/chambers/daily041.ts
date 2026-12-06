import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The tower is three screens tall. */
const H = 1620;

/**
 * Daily 41 · The Gauntlet Clock (plans/daily/challenges/daily_041.md),
 * Week 6 day 6. Two ways up the clock tower to the beacon landing BL, then
 * the minute hand to the exit.
 *
 * - The pendulum shaft (fast, every tool): everyone hauls on ring RC1 onto
 *   CL1. Echo 1 stays on CL1 as the step to CL2. Echo 2 climbs it, stands
 *   in grey field FC at CL2's east end and walks off: its ring fills in the
 *   first ticks of the fall (tick 223) and it hangs frozen over the gap.
 *   You hop its head to CL3 (out of reach from CL2). From CL3 your level
 *   shot west at bullseye TBH runs straight through the frozen echo, so a
 *   Stun Arrow snaps on it: Resonance first (it resumes its walk-off and
 *   drops out of the line), then Stun. TBH holds hatch H open 360 ticks,
 *   the chimney climb; its missing rung is a 45° arrow step in panel PC.
 *   Beacon at 859 (14.3 s).
 * - The counterweight lift (slow, echoes only): both echoes stand on the
 *   two-body plate PW and gear lift GLW carries you up in 16 s (beacon at
 *   1289, 21.5 s). One echo leaves it on the floor.
 * - The clock face (segment 2): echo 1 boards the minute hand at its low
 *   pass, rides a quarter lap and steps west onto plate PX. You ride to the
 *   top, step east onto EX and walk into the open exit at 432.
 *
 * Changes from the doc:
 * - TBH is a 360-tick timer (doc: latch). With a latch echo 2 could light
 *   it on its way down and still freeze where you hop it (tested: seven
 *   timings skipped the purify). With the timer that light is out (tick
 *   581) while you are still in the chimney.
 * - Heights fix the line. FC is a 55 px band around CL2's standing height,
 *   so echo 2 can't jump inside it (a jump leaves the band and empties its
 *   ring): it freezes standing on CL2 or in the first 34 px of a walk-off.
 *   Every freeze you can hop to CL3 from covers the line at y 1284 (CL3 is
 *   17 px below CL2), so a Stun from CL3 always meets the echo (tested at
 *   every reachable freeze). With the doc's taller field echo 2 froze high
 *   in a jump, above the line, and you skipped the purify (tested).
 * - TBH sits 10 px below CL2's top, so a CL2 stander's shot passes 29 px
 *   over it; CL3's passes 12 px from its centre. The gap's west face
 *   (`cl2-face`) stops echo 1 jumping east off CL1 into its band (384
 *   tries, none lit it).
 * - CL1 is right under RC1 (doc: 40 px above it, east): you can't jump off
 *   a hanging chain, so you haul up through CL1 and let go onto it.
 * - CL3 starts 295 px past CL2 (doc 240): out of reach from CL2 and from
 *   an echo frozen standing on CL2's edge (tested).
 * - West route: a two-body plate east of the lift (doc: one echo on PW and
 *   one fed to sentinel SW). A Stun Arrow puts a sentinel to sleep, so the
 *   doc's west route needed one echo. The lift runs to y 600 beside a gap
 *   in BL (doc: y 900 and a stair).
 * - Left out: the east soot chimney (its twelve-rung arrow budget assumed
 *   four arrows per actor; with Stun 4 + Resonance 2 and recovery it
 *   doesn't force two echoes as written), the sentinel, the clock-face
 *   backdrop overlay and the Spare Quiver reward.
 */
export const DAILY_041: LevelDef = {
  id: 'daily-041-gauntlet-clock',
  dayLabel: 'Daily 63 • Clockwork Gauntlet',
  title: 'The Gauntlet Clock',
  subtitle: 'Two ways up the tower. The fast one takes everything you carry.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  height: H,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 27000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(686, 1580),
  segments: [
    {
      id: 'tower',
      title: 'The Tower',
      spawn: spawnOn(686, 1580),
      maxClones: 2,
      beacon: { x: 960, y: 540 },
    },
    {
      id: 'face',
      title: 'The Clock Face',
      spawn: spawnOn(946, 540),
      maxClones: 2,
    },
  ],
  platforms: [
    block('gc-wall-w', 0, 0, 40, H),
    block('gc-wall-e', 1880, 0, 40, H),
    block('gc-floor', 40, 1580, 1840, 40),
    // The pendulum shaft: CL1 under ring RC1, CL2 an echo's height above.
    ledge('cl1', 850, 1426, 100),
    ledge('cl2', 880, 1286, 120),
    // The gap's west face under CL2 (bullseye TBH is set in its top).
    block('cl2-face', 966, 1310, 34, 170),
    ledge('cl3', 1295, 1303, 120),
    // The hatch chimney above CL3: no rung at y 823 (panel PC).
    block('ch-wall-w', 1315, 560, 20, 590),
    block('ch-wall-e', 1415, 560, 20, 743),
    ledge('ch-1', 1335, 1223, 80),
    ledge('ch-2', 1335, 1143, 80),
    ledge('ch-3', 1335, 1063, 80),
    ledge('ch-4', 1335, 983, 80),
    ledge('ch-5', 1335, 903, 80),
    ledge('ch-7', 1335, 743, 80),
    ledge('ch-8', 1335, 663, 80),
    ledge('ch-9', 1335, 583, 80),
    // The beacon landing: open over the lift, hatch H over the chimney.
    block('bl-w', 440, 540, 895, 20),
    block('bl-e', 1415, 540, 465, 20),
    {
      id: 'h',
      x: 1335,
      y: 540,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'tbh',
      behavior: 'retract',
    },
    // The clock face: PX's ledge at the hand's west pass, EX at its top.
    ledge('pl', 580, 292, 120),
    ledge('ex', 1020, 92, 160),
  ],
  movers: [
    {
      id: 'glw',
      width: 120,
      height: 20,
      mode: 'onSwitch',
      switchId: 'pw',
      path: [
        { x: 300, y: 1570 },
        { x: 300, y: 610 },
      ],
      speed: 60,
    },
    // The minute hand: low over BL at 60, west at 240, top at 420.
    {
      id: 'hand',
      width: 120,
      height: 16,
      mode: 'orbit',
      center: { x: 960, y: 300 },
      radius: 200,
      periodTicks: 720,
      phaseDeg: 60,
      dir: 1,
    },
  ],
  panels: [{ id: 'pc', x: 1315, y: 780, width: 20, height: 80 }],
  rings: [{ id: 'rc1', x: 880, y: 1380 }],
  riftFields: [
    {
      id: 'fc',
      rect: { x: 960, y: 1246, w: 200, h: 55 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1160, y: 1246 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  targets: [{ id: 'tbh', x: 1000, y: 1296, ticks: 360, facing: 'right' }],
  switches: [
    {
      id: 'pw',
      x: 420,
      y: 1580,
      width: 80,
      color: 'amber',
      label: 'PW',
      weight: 2,
      wirePoints: [
        { x: 460, y: 1584 },
        { x: 300, y: 1584 },
      ],
    },
    {
      id: 'px',
      x: 610,
      y: 292,
      width: 60,
      color: 'cyan',
      label: 'PX',
      wirePoints: [
        { x: 640, y: 296 },
        { x: 640, y: 120 },
        { x: 1120, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1120,
    y: 92,
    width: 68,
    height: 86,
    requiredSwitchIds: ['px'],
    requiresKey: false,
  },
  hints: [
    'Two ways up. The west lift runs only while two bodies stand on its plate. The centre shaft is faster and takes everything.',
    'An echo that walks off the ledge in the grey static freezes in mid-air: a step across the gap.',
    'From the far ledge that frozen echo blocks your shot at the bullseye. Resonance first, then Stun: the hatch stays open just for the climb.',
  ],
};

/** Haul on RC1 from the floor and let go onto CL1. */
export const haulToCl1: WaypointAction[] = [
  { kind: 'runTo', x: 690 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 40 },
  { kind: 'wait', ticks: 4 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 4 },
];

/** Off echo 1's head (standing at 905 on CL1) onto CL2. */
export const echoStepToCl2: WaypointAction[] = [
  { kind: 'jumpTo', x: 905 },
  { kind: 'jumpTo', x: 910 },
];

/** Up the hatch chimney from CL3, the PC arrow step, through H to BL. */
const chimney: WaypointAction[] = [
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1390 },
  { kind: 'face', dir: -1 },
  { kind: 'fire', up: true },
  { kind: 'jumpTo', x: 1355 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1300 },
];

export const DAILY_041_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Hauls onto CL1 and stays: the step to CL2',
          actions: [
            ...haulToCl1,
            { kind: 'runTo', x: 905 },
            { kind: 'wait', ticks: 300 },
          ],
        },
        {
          roleLabel: 'Walks off CL2 in the static: frozen over the gap',
          actions: [
            ...haulToCl1,
            ...echoStepToCl2,
            { kind: 'runTo', x: 975 },
            { kind: 'wait', ticks: 36 },
            { kind: 'runTo', x: 1060, maxTicks: 30 },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 20 },
        ...haulToCl1,
        ...echoStepToCl2,
        { kind: 'runTo', x: 985 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        // Its head, then CL3 from its east edge.
        { kind: 'jumpTo', x: 1075 },
        { kind: 'jumpTo', x: 1330 },
        // The frozen echo is in the line: purify it, then light TBH.
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'wait', ticks: 30 },
        { kind: 'fire' },
        ...chimney,
        { kind: 'runTo', x: 960, maxTicks: 200 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Rides the minute hand west and holds PX',
          actions: [
            { kind: 'runTo', x: 850 },
            { kind: 'waitUntil', tick: 50 },
            { kind: 'jumpTo', x: 930 },
            { kind: 'waitUntil', tick: 225 },
            { kind: 'runTo', x: 640, maxTicks: 60 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 850 },
        { kind: 'waitUntil', tick: 50 },
        { kind: 'jumpTo', x: 960 },
        { kind: 'waitUntil', tick: 410 },
        { kind: 'runTo', x: 1120, maxTicks: 120 },
      ],
    },
  ],
};
