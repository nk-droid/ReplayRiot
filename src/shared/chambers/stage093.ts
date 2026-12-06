import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** One pump: throw at the handle at tick c, reel to the stop, hold, let go. */
const pump = (c: number, release: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: c },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 7 },
  { kind: 'waitUntil', tick: release },
  { kind: 'chain', action: 'release' },
];

/**
 * Stage 93 · Echo Canal (plans/campaign/stages/stage_093.md). Two lock
 * sluices worked by chain from a pump house (`sluices.ts`): handle HA fills
 * lock A (crate CA rises), handle HB drains lock B (crate CB sinks). The
 * pump house breathes amber static on a 10 s cycle, so each pumper ends up
 * a Loop echo repeating its last 2 s, a perpetual pump.
 *
 * - Echo 1 on perch PA hooks HA at 60, reels to the stop, holds 60 ticks,
 *   lets go (lock A breathes 460 → 340 → 460). FA's breath fractures it at
 *   180 and the pump repeats every 120 ticks forever.
 * - Echo 2 on perch PB hooks HB at 90 as lock A rises: lock B drains while
 *   A fills. FB fractures it at 210; it loops a quarter beat behind echo 1.
 * - You walk the quay under the gallery, board CA at the bottom of its
 *   breath (~212), ride it up, and at its peak (~260) hop to CB as it sinks
 *   toward you. CB refills under you and lifts you to the upper quay; walk
 *   to the exit (~8.2 s).
 * - Secret: the gold over the nook is out of reach from the gallery and the
 *   step; stand on a looping pumper's head (a grounded mount) and jump.
 *
 * Changes from the doc (each closes a route found in the cheese hunt):
 * - Lock B is reversed: HB drains it (levels [185, 325]: CB rests high at
 *   165 beside the upper quay and sinks to 305). In the doc both handles
 *   raise their crate, so the meet needed only A held (CB waited at its
 *   bottom) and one echo did both jobs in turn: pump A, ride up, step onto
 *   CB (or the divider), then pump B. Now the hop needs A held up and B held
 *   down at the same moment, so two bodies; one echo switching handles takes
 *   ≥ 57 ticks and the hop needs it within ~5 (tested). Lock B runs at
 *   140 px/s (doc 120) so its 140 px swing still takes 60 ticks.
 * - Phase still matters, but the window moved: echo 2 must hook 30–50 ticks
 *   after echo 1; at the doc's half beat (+60) only a lucky jump makes it,
 *   and +70 never does.
 * - CB's rest and the upper quay are higher (165 / 145; doc 220 / 200), and
 *   the divider is a low iron sill (top 480, doc 320) with lock B a 40 px
 *   column (x 1040–1080) that CB fills. With the doc's heights a third body
 *   on CA (an echo standing on it) reached CB with only one lock pumped; the
 *   divider top was a resting step between the locks; and swimming in lock
 *   B reached CB at any time. Now a head on CA at its peak (y 302) is ~30 px
 *   short of CB's rest, and a CB dragged into lock A by chain and stacked on
 *   CA, plus a head, still can't reach the upper quay (tested).
 * - The lock field is cyan (Mirror), not grey (Stall), and covers x 560–1080
 *   and y 100–480 (doc x 900–1120, y 200–480): a stalled echo is stone, and
 *   one stalled mid-jump off CA was a step to CB. The wider box also denies
 *   vaults off echoes on the quay's east end.
 * - The step is a one-way ledge: as a block under the gallery's lip it
 *   walled the quay off (40 px headroom, no jump). Echoes reach the gallery
 *   by jumping from its west end.
 * - No handle stand block (doc 240–260, top 360): it was a 40 px step under
 *   the nook (the gold for free) and a stone face for an Anchor Arrow tie.
 *   The handles' slots are drawn by `SluiceRenderer`. The upper quay and the
 *   divider are iron: Anchor Arrows snap on them.
 * - The gold floats at (160, 220) (doc 258): its 30 px pickup reach made the
 *   doc's spot a plain jump from the gallery.
 * - FA / FB pulse offsets are 480 / 450 in the engine's convention (on while
 *   (tick + offset) % 600 < 120), which gives the doc's on-ticks 120–239 and
 *   150–269.
 * - Par time 8.5 s (doc 7 s): CA's breath, the meet and CB's refill fix the
 *   arrival at the upper quay at ~350, and the walk to the exit is 474 px.
 * - Left out: the linkage rods and handle-stand art, lock level gauges and
 *   the divider's painted meet line, the fields' countdown glyph, and the
 *   first-clear ink and silver map fragment.
 */
export const STAGE_093: LevelDef = {
  id: 'echo-canal',
  dayLabel: 'Lv 93 • Aqueduct',
  title: 'Echo Canal',
  subtitle: 'Two broken pumps, half a beat apart.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 8500,
  parMoves: 20,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 480),
  platforms: [
    block('ec-wall', 0, 0, 25),
    block('ec-quay', 25, 480, 735),
    // The pump house: the gallery, its step from the quay and the nook.
    block('ec-gallery', 120, 400, 240, 40),
    ledge('ec-step', 360, 440, 80),
    ledge('ec-nook', 140, 280, 40),
    // Lock A, the iron sill between the locks, lock B's column.
    block('ec-bedA', 760, 520, 240),
    { ...block('ec-divider', 1000, 480, 40), material: 'metal' },
    block('ec-bedB', 1040, 520, 40),
    { ...block('ec-upper', 1080, 145, 840), material: 'metal' },
  ],
  water: [
    { id: 'w-a', x: 760, y: 360, width: 240, height: 160, startY: 480 },
    { id: 'w-b', x: 1040, y: 185, width: 40, height: 335, startY: 185 },
  ],
  sluices: [
    {
      // HA: fills lock A while held at its stop.
      id: 'ec-sa',
      waterId: 'w-a',
      levels: [480, 360],
      handle: { x: 240, y: 381 },
      slotPx: 40,
      slotDir: -1,
      ratePxPerSec: 120,
    },
    {
      // HB: drains lock B while held at its stop.
      id: 'ec-sb',
      waterId: 'w-b',
      levels: [185, 325],
      handle: { x: 260, y: 381 },
      slotPx: 40,
      slotDir: 1,
      ratePxPerSec: 140,
    },
  ],
  riftFields: [
    {
      // Over both locks and the quay's east end: no vault off an echo here.
      id: 'ec-locks',
      rect: { x: 560, y: 100, w: 520, h: 380 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 1060, y: 470 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'ec-fa',
      rect: { x: 120, y: 320, w: 80, h: 80 },
      strain: 'loop',
      mode: 'pulse',
      // On for ticks 120–239 of every 600: echo 1 fractures at 180.
      pulse: { onTicks: 120, offTicks: 480, offsetTicks: 480 },
      nodeAt: { x: 120, y: 360 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'ec-fb',
      rect: { x: 280, y: 320, w: 80, h: 80 },
      strain: 'loop',
      mode: 'pulse',
      // On for ticks 150–269 of every 600: echo 2 fractures at 210.
      pulse: { onTicks: 120, offTicks: 480, offsetTicks: 450 },
      nodeAt: { x: 360, y: 360 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ec-ca', x: 920, y: 440, size: 40 },
    { id: 'ec-cb', x: 1040, y: 165, size: 40 },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 160, y: 220 },
  exit: {
    x: 1520,
    y: 145,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A pumper caught in the amber breath pumps forever, exactly as it last did.',
    'The first lock must fill while the second drains: pump the second handle just after the first.',
    'Board the first crate low, hop to the second as it sinks to you, ride it up.',
  ],
};

export const STAGE_093_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Pumps HA from PA; the amber breath loops it forever',
      actions: [
        { kind: 'runTo', x: 46 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'face', dir: 1 },
        ...pump(60, 138),
        { kind: 'waitUntil', tick: 182 },
      ],
    },
    {
      roleLabel: 'Pumps HB from PB a quarter beat later; loops with echo 1',
      actions: [
        { kind: 'runTo', x: 46 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'runTo', x: 334 },
        { kind: 'face', dir: -1 },
        ...pump(90, 168),
        { kind: 'waitUntil', tick: 212 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 746 },
    { kind: 'waitUntil', tick: 170 },
    { kind: 'jumpTo', x: 935 },
    { kind: 'waitForWater', id: 'w-a', above: 372 },
    { kind: 'jumpTo', x: 1060 },
    { kind: 'waitForWater', id: 'w-b', above: 189 },
    { kind: 'jumpTo', x: 1110 },
    { kind: 'runTo', x: 1554, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
