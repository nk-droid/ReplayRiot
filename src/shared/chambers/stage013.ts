import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A crumbling slab over gear pit C. */
const slab = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 460,
  width: 80,
  height: 20,
  style: 'stone',
  crumble: true,
});

/**
 * Stage 13 · The Sentinel's Supper (Clockmaker's Workshop). The workbench
 * gantry is one sentinel lane under a 60 px ceiling: nobody jumps it.
 * Echo 1 is eaten at the west mouth (first supper) and you walk the whole
 * gantry while it dozes. From the east platform the roof is the only way
 * on: walk west over the roof lever (it opens the floor hatch) to the roof
 * hatch at the lane's west end. Echo 2 drops in first and walks into the
 * woken sentinel (second supper); you drop in behind and walk the lane to
 * the floor hatch while it dozes, then cross gear pit C on two crumbling
 * slabs.
 *
 * Fixes to the doc's layout (each closed a one-echo route):
 * - The roof hatch is at the lane's west end, against the pillar (doc:
 *   mid-lane). Mid-lane, you could wait on the roof for the sentinel to
 *   roll west and then outrun it to the floor hatch (you are faster).
 * - Its coaming stands 40 px proud of the roof, so an echo's head (or an
 *   echo jumping under you) can't lift you out of the lane onto the roof.
 * - The roof lever sits under a hood with 60 px of headroom (stage 10's
 *   rule): you can't hop back east over it to the platform and walk into
 *   the floor hatch from the east mouth.
 * - The stair step is flush with the wall (doc: x 1780–1860, which the
 *   roof's overhang made unclimbable).
 */
export const STAGE_013: LevelDef = {
  id: 'workshop-sentinels-supper',
  dayLabel: 'Lv 13 • Clockmaker’s Workshop',
  title: 'The Sentinel’s Supper',
  subtitle: 'It sleeps when fed. Feed it twice.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 21000,
  parMoves: 17,
  echoVault: false,
  teaches: ['sentinel-feed'],
  spawn: spawnOn(60, 380),
  platforms: [
    // Screen 1: the approach, broken by gear pits A and B.
    block('ss-approach-1', 25, 380, 335),
    block('ss-approach-2', 520, 380, 240),
    // The gantry deck's west part (solid down to the cellar wall).
    block('ss-approach-3', 940, 380, 620),
    // The pillar over the west mouth, then the roof hatch (x 1240–1280),
    // its raised coaming, the supper notch and the east roof.
    block('ss-pillar', 1200, 100, 40, 220),
    block('ss-coaming', 1280, 220, 80, 100),
    block('ss-notch-cap', 1360, 260, 80, 20),
    {
      id: 'cubby-shutter',
      x: 1360,
      y: 312,
      width: 80,
      height: 8,
      style: 'bridge',
      controlledBySwitchId: 'p-supper',
      behavior: 'retract',
    },
    block('ss-roof-e', 1440, 260, 320, 60),
    // The hood over the roof lever: 60 px of headroom, so nobody hops it.
    block('ss-lever-hood', 1560, 0, 80, 200),
    // The east deck over the cellar, with the floor hatch between slabs.
    block('ss-deck-1', 1560, 380, 80, 20),
    {
      id: 'trapdoor',
      x: 1640,
      y: 380,
      width: 40,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'lever-roof',
      behavior: 'retract',
    },
    block('ss-deck-2', 1680, 380, 80, 20),
    // The east platform, its stair step and the wall to the exit hall.
    block('ss-platform', 1760, 380, 160, 20),
    block('ss-step', 1840, 320, 80, 60),
    block('ss-wall', 1920, 100, 80, 300),
    // Screen 3: the cellar, gear pit C on two crumbling slabs, the hall.
    block('ss-cellar', 1560, 460, 480),
    slab('c1', 2120),
    slab('c2', 2280),
    block('ss-exit-hall', 2440, 460, 440),
  ],
  switches: [
    {
      id: 'p-supper',
      x: 1360,
      y: 380,
      width: 80,
      color: 'cyan',
      label: 'Supper',
      wirePoints: [
        { x: 1400, y: 380 },
        { x: 1400, y: 320 },
      ],
    },
  ],
  levers: [
    { id: 'lever-roof', x: 1600, y: 260, state: 'left', targets: ['trapdoor'] },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      id: 'sen-gantry',
      x: 1480,
      y: 354,
      minX: 1240,
      maxX: 1720,
      speed: 160,
      radius: 22,
    },
  ],
  key: null,
  exit: {
    x: 2760,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A sentinel that eats an echo sleeps for three seconds.',
    'A sleeping sentinel can’t eat. Feed it again once it wakes.',
    'Walk west over the roof lever to open the floor hatch.',
  ],
};

/** Over gear pits A and B to the gantry deck. */
const APPROACH: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 340 },
  { kind: 'jumpTo', x: 560 },
  { kind: 'runTo', x: 750 },
  { kind: 'jumpTo', x: 980 },
];

/** Wait out of reach for the first supper, cross, climb, walk the roof west. */
const ROOF_ROUTE: LevelSolutionScript['finalPlayer'] = [
  ...APPROACH,
  { kind: 'runTo', x: 1180 },
  {
    kind: 'waitForSentinel',
    sentinelId: 'sen-gantry',
    asleep: true,
    maxTicks: 600,
  },
  { kind: 'runTo', x: 1800 },
  { kind: 'jumpTo', x: 1870 },
  { kind: 'jumpTo', x: 1740 },
  { kind: 'runTo', x: 1380 },
  { kind: 'jumpTo', x: 1310 },
];

export const STAGE_013_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Walks just inside the west mouth and stands: the first supper.
      roleLabel: 'First supper',
      actions: [...APPROACH, { kind: 'runTo', x: 1212 }],
    },
    {
      // Crosses in the first doze, opens the floor hatch on the roof, drops
      // through the roof hatch and walks into the woken sentinel.
      roleLabel: 'Opens the floor hatch, second supper',
      actions: [
        ...ROOF_ROUTE,
        { kind: 'runTo', x: 1256 },
        { kind: 'runTo', x: 1700 },
      ],
    },
  ],
  finalPlayer: [
    // A beat behind echo 2: drop in while it walks into the sentinel, then
    // walk past the dozing sentinel to the floor hatch.
    ...ROOF_ROUTE,
    { kind: 'wait', ticks: 20 },
    { kind: 'runTo', x: 1256 },
    { kind: 'runTo', x: 1660 },
    // Gear pit C: C1 and C2 without stopping.
    { kind: 'runTo', x: 1960 },
    { kind: 'jumpTo', x: 2164 },
    { kind: 'jumpTo', x: 2366 },
    { kind: 'jumpTo', x: 2570 },
    { kind: 'runTo', x: 2750 },
  ],
};
