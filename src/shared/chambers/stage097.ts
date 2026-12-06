import type { LaserDef, LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { sanctumBell } from '../bells';
import { block, ledge, spawnOn } from './build';

/** A choir-stall pane of glass whose top is the floor line (y 420). */
const stall = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 420,
  width: 80,
  height: 20,
  style: 'glass',
});

/** A beam from its ceiling emitter (y 140) down to the floor at x. */
const beam = (
  id: string,
  x: number,
  extra: Partial<LaserDef> = {}
): LaserDef => ({
  id,
  x1: x,
  y1: 140,
  x2: x,
  y2: 420,
  controlledBySwitchIds: [],
  ...extra,
});

/**
 * A beat laser: on 80 ticks, off 40, every 120 (2 s). The engine's phase is
 * (tick + offset) mod 120 with the beam on below 80, so offset 0 is off in
 * ticks 80–119 of each beat, 80 in 0–39, and 40 in 40–79.
 */
const beat = (id: string, x: number, offsetTicks: number): LaserDef =>
  beam(id, x, { pulse: { onTicks: 80, offTicks: 40, offsetTicks } });

/** The emitter's brass housing, hung from the top of the world to the beam. */
const housing = (id: string, x: number): PlatformDef => ({
  id,
  x: x - 12,
  y: 0,
  width: 24,
  height: 136,
  style: 'stone',
  material: 'metal',
});

/**
 * Stage 97 · Choir Stalls (plans/campaign/stages/stage_097.md). The beat:
 * three pulse lasers whose dark gap slides right at running speed (pass L1
 * in ticks 80–111 of a 2 s beat and run with it). The bar: the Drummer
 * rings the sanctum bell at its east turn every 8 s, the bell breaks the
 * far glass stall GS2, and GS2 grows back 6 s later, so it stands for 2 s
 * in every 8 (ticks 370–489, 850–969, ...). L4 at the end never pulses.
 *
 * - Echo 1 runs the wave, waits at the nave, hops onto GS1 just before GS2
 *   grows back, crosses the moment it does and drops into the singer's
 *   stall at L4's foot. Its weight on the stall's plate keeps L4 dark, and
 *   its head is flush with the floor.
 * - You run the same route a beat-gap behind, cross GS2 in the same 2 s and
 *   run over echo 1's head through the dark beam.
 *
 * Changes from the doc:
 * - L4 isn't shorted by echo 1's death (no echo may die in the intended
 *   solution): it is cut by plate cs-p4 in a 40 × 38 slot at its foot
 *   (x 1580–1620), the singer's stall. Only an echo can hold it while you
 *   pass, and its head becomes the floor. The far floor is split around
 *   the slot. The engine's short still works (an echo that runs into the
 *   beam darkens it for 2 s); it just isn't needed.
 * - The Drummer starts at x 1420 flying east (doc: at its west end), so its
 *   strokes fall on ticks 10, 490, 970 (doc 240, 720, ...) and GS2 stands in
 *   370–489 (doc 600–719). With the doc's phase the first window you can
 *   reach opened at 600 and you and echo 1 stood 5 s at the nave; now you
 *   arrive at 280 and wait about 1 s.
 * - Pulse offsets 0 / 80 / 40 (the doc wrote 40 for L1): the engine's phase
 *   is (tick + offset) mod 120, on below 80. The off windows are the doc's.
 * - GS1 is at x 1100–1180 (doc 1120–1200), so the gaps are 60 / 100 / 80
 *   (doc 80 / 80 / 80). From the doc's GS1 a full running jump with coyote
 *   time cleared the 240 px to the far floor and skipped the bar.
 * - The bell hangs at y 310 (doc 330). A small bell is 40 × 48, so at 330
 *   its mouth (354) was in reach of a low hop off GS2 (head 352): echo 1
 *   could strike it and break GS2 under you. It's still on the Drummer's
 *   line and GS2 is 136 px from it (GS1 282).
 * - The gold is at y 244 (doc 268): pickups reach 30 px from your centre,
 *   and a jump from the floor peaks 31 px under 268. Now it takes standing
 *   on the ledge (or a jump from an echo's head).
 * - Each emitter hangs in a metal housing from the top of the world to the
 *   beam (24 × 136): a double Echo Vault clears y 140, the beams' top.
 * - No Gaol Chain and no Anchor Arrows (doc: Chain II, Anchor ×2). A chain
 *   hook bites a sanctum bell anywhere on its body, and Bd hangs at the far
 *   edge of GS2's gap: a jump off GS1 and a level throw swung you onto the
 *   far floor with GS2 gone. Anchors are only rings for the chain. Quiver:
 *   Stun 4, Resonance 2.
 * - Secret: echo 2 crosses with echo 1 and stands under the ledge at x 1490;
 *   you jump from its head onto the ledge for the gold (+1.9 s).
 */
export const STAGE_097: LevelDef = {
  id: 'choir-stalls',
  dayLabel: 'Lv 97 • Sanctum',
  title: 'Choir Stalls',
  subtitle: 'Cross when the beat and the bar agree.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 1920,
  // The second slot is for the secret: echo 2 is the step to the ledge.
  maxClones: 2,
  parAttempts: 2,
  parTimeMs: 13000,
  parMoves: 20,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  spawn: spawnOn(80, 420),
  platforms: [
    // Screen 1: the aisle and its beat lasers.
    block('cs-f1', 25, 420, 1015),
    housing('cs-h1', 320),
    housing('cs-h2', 480),
    housing('cs-h3', 640),
    // Screen 2: the nave pit (x 1040–1440) and its two glass stalls.
    stall('cs-gs1', 1100),
    stall('cs-gs2', 1280),
    // The far floor, the singer's stall at L4's foot, and the exit floor.
    block('cs-f2', 1440, 420, 140),
    block('cs-stall', 1580, 458, 40),
    block('cs-f3', 1620, 420, 275),
    housing('cs-h4', 1640),
    ledge('cs-ledge', 1440, 290, 80),
  ],
  switches: [
    {
      id: 'cs-p4',
      x: 1580,
      y: 458,
      width: 40,
      color: 'amber',
      label: 'Stall',
      wirePoints: [
        { x: 1600, y: 458 },
        { x: 1600, y: 476 },
        { x: 1640, y: 476 },
        { x: 1640, y: 420 },
      ],
    },
  ],
  lasers: [
    beat('cs-l1', 320, 0),
    beat('cs-l2', 480, 80),
    beat('cs-l3', 640, 40),
    beam('cs-l4', 1640, { controlledBySwitchIds: ['cs-p4'] }),
  ],
  bats: [{ id: 'bat-d', minX: 960, maxX: 1440, y: 290, startX: 1420 }],
  bells: [sanctumBell('Bd', 1440, 310)],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1480, y: 244 },
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The dark gap in the beams moves at running speed. Go as the first one dies and don’t stop.',
    'The far stall grows back 6 s after the bell breaks it, and the next stroke is 2 s later.',
    'Hop the stalls low: the Drummer flies just over your head.',
    'The last beam’s plate is in the stall at its foot. Your echo takes the seat; you run over it.',
  ],
};

/** Waits at the first beam and runs the wave as it goes dark. */
const wave = (lag: number): WaypointAction[] => [
  { kind: 'runTo', x: 290 },
  { kind: 'waitForLaser', laserId: 'cs-l1', on: false, maxTicks: 200 },
  ...(lag > 0 ? [{ kind: 'wait' as const, ticks: lag }] : []),
];

/** GS2 regrows on this tick (the stroke at 10 + 360) and breaks at 490. */
const BAR_OPENS = 370;

export const STAGE_097_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Crosses first and takes the stall: L4 goes dark',
      actions: [
        ...wave(0),
        { kind: 'runTo', x: 1026 },
        { kind: 'waitUntil', tick: BAR_OPENS - 40 },
        { kind: 'jumpTo', x: 1140, holdJumpTicks: 1 },
        { kind: 'runTo', x: 1186 },
        { kind: 'waitUntil', tick: BAR_OPENS },
        { kind: 'jumpTo', x: 1320, holdJumpTicks: 1 },
        { kind: 'runTo', x: 1360 },
        { kind: 'jumpTo', x: 1470, holdJumpTicks: 1 },
        { kind: 'runTo', x: 1600 },
      ],
    },
  ],
  finalPlayer: [
    ...wave(14),
    { kind: 'runTo', x: 994 },
    { kind: 'waitUntil', tick: BAR_OPENS - 32 },
    { kind: 'runTo', x: 1026 },
    { kind: 'jumpTo', x: 1130, holdJumpTicks: 1 },
    { kind: 'waitUntil', tick: BAR_OPENS + 2 },
    { kind: 'runTo', x: 1186 },
    { kind: 'jumpTo', x: 1320, holdJumpTicks: 1 },
    { kind: 'runTo', x: 1360 },
    { kind: 'jumpTo', x: 1470, holdJumpTicks: 1 },
    { kind: 'runTo', x: 1560 },
    { kind: 'waitForSwitch', switchId: 'cs-p4' },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
  ],
};
