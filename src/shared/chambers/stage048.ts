import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 48 · The Swing Shift (plans/campaign/stages/stage_048.md). Five
 * bell shafts, each 300 px (no jump crosses one), each with a ring 141 px
 * out and 141 px up on the 45° line from the landing's edge. Hook it, reel
 * a moment to swing free, pump with the swing, and let go on the forward
 * rise: you fly 310–420 px onto the next landing. Two climbs are built
 * from echoes hanging under rings: one step under R4 off pillar M, then a
 * two-echo stair under Ra and Rb. A Sundial Beacon on L3 splits them.
 *
 * Swings, measured (Chain I, Ratchet): stand at the edge, Jump + chain,
 * reel 4 ticks to lift off (L ≈ 175), pump once, let go at 20–50° on the
 * forward rise: you land 306–347 px out (3 pumps: up to 386; 417 onto M,
 * 80 px down). A coyote running jump carries 248 (264 onto M), so no shaft
 * is jumpable. The jump-release cut never clips these launches (they rise
 * 11–18 px; |vy| ≤ 225 against a 223 cut), so the engine is unchanged.
 *
 * Changes from the doc:
 * - Rings sit at F − 160, not F − 163 (the engine's hand is 19 px up):
 *   from the edge the doc's ring is 201.5 px away and the hook comes up
 *   short.
 * - The technique is "reel a moment, pump, release", not "step off, pump
 *   twice". Stepping off goes slack (you start at ≈ 20–33°), and on a full
 *   chain the backswing hits the landing's face. A swing is damped 1.25
 *   half-periods after its last pump, so you let go on a half-swing you
 *   pumped (1 or 3 pumps; 2 dies before the release angle).
 * - Pillar M is 40 px lower (top 380, 80 below L2) and R4 is at
 *   (1710, 295): fully reeled, the echo's head is 80 above M and 80 below
 *   L3. On the doc's M an echo just standing at M's edge (head 82 below L3)
 *   was the step and never had to hang.
 * - The stair is 190 px, not 160: L6 top 110, Ra (3250, 235) and
 *   Rb (3296, 175) put A's head at 240 and B's at 180 (steps 60/60/70).
 *   With the doc's 40/40/80, two echoes standing stacked on L5 reach L6
 *   (182 px with the jump), and a lone echo under Rb (hookable mid-air)
 *   let you skip A. Now every skip is ≥ 114 px. Rb is also on a 45° line
 *   from L5 (x ≈ 3190), so B can reach it without A; you still need both.
 * - Hanging heads are 5 px under their rings (doc: 24).
 * - Left out: the secret ring R-n, the niche shelf and its gold fragment.
 */
export const STAGE_048: LevelDef = {
  id: 'the-swing-shift',
  dayLabel: 'Lv 48 • Belfry',
  title: 'The Swing Shift',
  subtitle: 'Pump, let go at the peak, and fly farther than any jump.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 32000,
  parMoves: 40,
  echoVault: false,
  teaches: ['chain-swing'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 220),
  segments: [
    {
      id: 'swing-shift-1',
      title: 'The First Shafts',
      spawn: spawnOn(60, 220),
      maxClones: 2,
      beacon: { x: 1820, y: 220 },
    },
    {
      id: 'swing-shift-2',
      title: 'The Echo Stair',
      spawn: spawnOn(1806, 220),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ss-ceiling', 0, 0, 3840, 40),
    // Screen 1: shafts A and B.
    block('ss-l0', 25, 220, 275),
    block('ss-l1', 600, 260, 160),
    block('ss-niche', 720, 140, 60, 20),
    // Screen 2: shaft C onto pillar M; L3 and the beacon.
    block('ss-l2', 1060, 300, 160),
    block('ss-m', 1520, 380, 120),
    block('ss-l3', 1760, 220, 120),
    // Screen 3: shafts D and E.
    block('ss-l4', 2180, 260, 260),
    // Screen 4: the stair shaft and the high landing.
    block('ss-l5', 2740, 300, 460),
    block('ss-l6', 3350, 110, 300),
    // A step down at its end, so the exit's arch clears the ceiling.
    block('ss-l6-exit', 3650, 160, 190),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  rings: [
    { id: 'r1', x: 441, y: 60, mount: 'ceiling' },
    { id: 'r-n', x: 700, y: 196, mount: 'ceiling' },
    { id: 'r2', x: 901, y: 100, mount: 'ceiling' },
    { id: 'r3', x: 1361, y: 140, mount: 'ceiling' },
    { id: 'r4', x: 1710, y: 295, mount: 'ceiling' },
    { id: 'r6', x: 2021, y: 60, mount: 'ceiling' },
    { id: 'r7', x: 2581, y: 100, mount: 'ceiling' },
    { id: 'ra', x: 3250, y: 235, mount: 'ceiling' },
    { id: 'rb', x: 3296, y: 175, mount: 'ceiling' },
  ],
  goldFragment: { x: 750, y: 116 },
  exit: {
    x: 3734,
    y: 160,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Jump + {chain} at the ring from the very edge, then hold it a moment to swing free.',
    'Tap → as you swing out to pump. Let go on the forward rise and you fly.',
    'Hauled all the way up, an echo hangs still under its ring: a step in mid-air.',
    'Stand on a hanging echo to reach the top ring. It has to be the older echo.',
  ],
};

/** A template swing from the landing edge at `edge`: hook, lift off, pump, fly. */
const swing = (edge: number, pumps = 1): WaypointAction[] => [
  { kind: 'runTo', x: edge + 3 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 4 },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: pumps, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
];

/** Hook a ring 45° up from here and reel in until you hang still under it. */
const hangUnder = (reel: number): WaypointAction[] => [
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  { kind: 'waitForChain', until: 'still' },
];

const SEGMENT_1_SWINGS: WaypointAction[] = [
  ...swing(300),
  ...swing(760),
  ...swing(1220),
];

const SEGMENT_2_SWINGS: WaypointAction[] = [...swing(1880), ...swing(2440)];

export const STAGE_048_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Hangs under R4: the step off pillar M',
          actions: [
            ...SEGMENT_1_SWINGS,
            { kind: 'runTo', x: 1643 },
            ...hangUnder(12),
          ],
        },
      ],
      finalPlayer: [
        ...SEGMENT_1_SWINGS,
        { kind: 'runTo', x: 1630 },
        // The echo settles under R4 at ≈ 8 s.
        { kind: 'waitUntil', tick: 485 },
        { kind: 'jumpTo', x: 1710 },
        { kind: 'jumpTo', x: 1800 },
        { kind: 'runTo', x: 1820 },
        { kind: 'wait', ticks: 2 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Echo A: hangs under Ra, the stair’s first step',
          actions: [
            ...SEGMENT_2_SWINGS,
            { kind: 'runTo', x: 3203 },
            ...hangUnder(7),
          ],
        },
        {
          roleLabel: 'Echo B: stands on A, hangs under Rb, the second step',
          actions: [
            ...SEGMENT_2_SWINGS,
            { kind: 'runTo', x: 3190 },
            { kind: 'jumpTo', x: 3250 },
            ...hangUnder(7),
          ],
        },
      ],
      finalPlayer: [
        ...SEGMENT_2_SWINGS,
        { kind: 'runTo', x: 3190 },
        // B settles under Rb at ≈ 7.7 s.
        { kind: 'waitUntil', tick: 464 },
        { kind: 'jumpTo', x: 3250 },
        { kind: 'jumpTo', x: 3296 },
        { kind: 'jumpTo', x: 3380 },
        { kind: 'runTo', x: 3734 },
      ],
    },
  ],
};
