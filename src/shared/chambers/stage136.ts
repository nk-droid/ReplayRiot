import { moonLattice } from '../lattices';
import type { LevelDef, PlatformDef, Point } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** A floor-to-ceiling brass gate (Anchor Arrows snap), open while held. */
const gate = (
  id: string,
  x: number,
  width: number,
  switchIds: string[],
  slit?: { y: number; h: number }
): PlatformDef => ({
  id,
  x,
  y: 0,
  width,
  height: 420,
  style: 'bridge',
  controlledBySwitchId: switchIds[0]!,
  ...(switchIds.length > 1 ? { controlledBySwitchIds: switchIds } : {}),
  behavior: 'retract',
  material: 'metal',
  ...(slit ? { slit } : {}),
});

/** A shooter's centre on a floor whose top is at 420 (x is the centre). */
const stand = (x: number, floorY = 420): Point => ({ x, y: floorY - 19 });

/** A ring of moons with two opposite gaps of half-width `gap` degrees. */
const gappedRing = (gap: number): number[] => [
  gap,
  90,
  180 - gap,
  180 + gap,
  270,
  360 - gap,
];

// Disc phases (degrees) that set when each window comes round.
const L0_PHASE = 0;
const LG_PHASE = 0;
const LA_PHASE = -33;
const LB_PHASE = -40.2;
const LC_PHASE = -48;

/**
 * Stage 136 · Totality (plans/campaign/stages/stage_136.md). Three timer
 * locks behind three wheeling moon lattices (`lattices.ts`: orbit movers
 * only arrows meet) must burn at once to open the Gate. One of them has
 * to outlive an arrow: a Loop-struck echo keeps refilling it.
 *
 * - Echo 1 threads L0 to latch T0 (G0 opens for good), walks the dais and
 *   drops down the shaft into the metronome cellar, a pit of Loop static
 *   nobody climbs out of. It walks right into the stub (stand A) and fires
 *   up through the roof's arrow slit, G-A's slit and LA to light T-A. The
 *   static fractures it: its last two seconds repeat forever, and LA's gap
 *   comes round every 2 s, so every repeat refills T-A while arrows last.
 * - Echo 2 crosses the shaft and walks through the open G-A, waits outside
 *   the grey field and steps into stand B in totality (the field stalls it
 *   in 30 ticks in the dark), firing through LB just before it freezes.
 * - You prove the L0 shot, follow, fire through LC from stand C in the
 *   same window and walk through the Gate while all three burn.
 *
 * Changes from the doc (each one closes a route with fewer echoes):
 * - Stand A is in a closed cellar under the floor in front of G-A instead
 *   of on the floor: on open floor you (immune to static) or echo 2 lit
 *   T-A on the way and echo 1 wasn't needed. T-A's line now starts under
 *   the floor and leaves it through an arrow slit in the cellar roof right
 *   at G-A, so the first arrow on T-A comes from the cellar, and whoever
 *   goes down there stays (a 32 px shaft 142 deep behind raised lips: no
 *   jump, hook line or Anchor ring out; the roof slit passes arrows only).
 *   That has to be an echo. The doc's 40 px stub stood in its own shot's
 *   way; the cellar's stub is 24 px.
 * - T-A's line moved with it: T-A at (1410, 200), G-A's slit at y 386,
 *   LA's hub at (1300, 310) behind the gate.
 * - LB and LC turn once per eclipse (600 ticks) with six discs each and two
 *   opposite gaps: their windows come every 300 ticks (LB 18 ticks from
 *   561, LC 35 from 565, in totality). One actor can't fire both: from
 *   every point on either line (mid-air too) each pair of shots misses by
 *   12+ ticks (bow cooldown, the run between stands, the first lock dying),
 *   so echo 2 and you are both needed. Stands B and C are 280 px apart
 *   (T-B at (1640, 140), G's slit at y 257, T-C at (1895, 166)). Doc: LB
 *   1 disc, open 18 ticks every 3 s; LC 2 discs, 36 every 3 s, 60 ticks
 *   after LB; stands 240 px apart.
 * - rf-gb spans x 1350–1420 (doc 1360–1440) around the moved stand B:
 *   echo 2 steps 29 px in and fires 5 ticks before the dark stalls it.
 * - Lock-screens with an arrow slit hang beside T-B: no level shot from a
 *   vault reaches it, and its line is as narrow as T-A's and T-C's.
 * - Disc counts: L0 3 at r 70 (26 ticks every 2 s), LA 4 (two pairs,
 *   15 every 2 s), Lg 4 (4 every 0.5 s). Discs 40 × 40 at r 50 left too
 *   little or too much open sky with the doc's counts.
 * - The doc's step block is a dais (top 388) from G0 to the shaft, under
 *   the alcove: echo 1 walks (no jump) into the shaft, and you jump from
 *   it into the alcove.
 * - The gates run from the top of the world (no court ceiling is placed);
 *   the alcove is 84 px tall (doc 40) so the runner can get in.
 * - T-g at (961, 80), fired from x 640 through Lg at (820, 221) (doc: from
 *   the step at x 840, whose line runs into the alcove).
 */
export const STAGE_136: LevelDef = {
  id: 'eclipse-totality',
  dayLabel: 'Lv 136 • Eclipse Gate',
  title: 'Totality',
  subtitle: 'Three locks, three wheeling shadows. Light them all at once.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 12000,
  parMoves: 24,
  teaches: [],
  spawn: spawnOn(46, 420),
  echoVault: true,
  corruption: true,
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  eclipse: { period: 600, darkTicks: 240, phaseOffset: 0 },
  platforms: [
    { ...block('tt-floor-w', 0, 420, 800), material: 'metal' },
    // The dais up to the shaft (its east face is the shaft's west wall).
    { ...block('tt-dais', 800, 388, 260), material: 'metal' },
    // The shaft (x 1060–1092) into the metronome cellar, behind two lips.
    { ...block('tt-lip-e', 1092, 388, 20, 32), material: 'metal' },
    {
      ...block('tt-roof', 1092, 420, 108, 20),
      material: 'metal',
      // Arrows only: a hook thrown up it clanks (no hauling out).
      slit: { x: 1166, w: 27, arrowsOnly: true },
    },
    { ...block('tt-cellar', 1060, 530, 140), material: 'metal' },
    { ...block('tt-stub', 1113, 506, 20, 24), material: 'metal' },
    { ...block('tt-floor-e', 1200, 420, 720), material: 'metal' },
    gate('G0', 760, 40, ['T0']),
    // The secret alcove behind shutter S-g.
    block('tt-alcove', 870, 300, 90, 16),
    block('tt-alcove-roof', 870, 196, 90, 20),
    block('tt-alcove-wall', 950, 216, 10, 84),
    {
      id: 'S-g',
      x: 870,
      y: 216,
      width: 10,
      height: 84,
      style: 'bridge',
      controlledBySwitchId: 'T-g',
      behavior: 'retract',
    },
    gate('G-A', 1200, 20, ['T-A'], { y: 386, h: 28 }),
    // Lock-screens beside T-B: its arrow comes only through the slit.
    {
      ...block('tt-screen-b', 1580, 0, 20, 230),
      material: 'metal',
      slit: { y: 176, h: 28 },
    },
    { ...block('tt-screen-b2', 1670, 0, 20, 230), material: 'metal' },
    gate('G', 1780, 20, ['T-A', 'T-B', 'T-C'], { y: 257, h: 28 }),
  ],
  movers: [
    ...moonLattice({
      id: 'L0',
      hub: { x: 480, y: 281 },
      radius: 70,
      periodTicks: 360,
      discs: 3,
      phaseDeg: L0_PHASE,
    }),
    ...moonLattice({
      id: 'Lg',
      hub: { x: 820, y: 221 },
      radius: 40,
      periodTicks: 60,
      discs: [0, 32, 180, 212],
      phaseDeg: LG_PHASE,
    }),
    ...moonLattice({
      id: 'LA',
      hub: { x: 1300, y: 310 },
      radius: 50,
      periodTicks: 240,
      discs: [0, 78, 180, 258],
      phaseDeg: LA_PHASE,
    }),
    ...moonLattice({
      id: 'LB',
      hub: { x: 1540, y: 240 },
      radius: 50,
      periodTicks: 600,
      discs: gappedRing(41.5),
      phaseDeg: LB_PHASE,
    }),
    ...moonLattice({
      id: 'LC',
      hub: { x: 1817, y: 244 },
      radius: 50,
      periodTicks: 600,
      discs: gappedRing(47),
      phaseDeg: LC_PHASE,
    }),
  ],
  lattices: [
    { id: 'L0', from: stand(360), to: { x: 600, y: 161 } },
    { id: 'Lg', from: stand(640), to: { x: 961, y: 80 } },
    { id: 'LA', from: stand(1099, 530), to: { x: 1410, y: 200 } },
    { id: 'LB', from: stand(1379), to: { x: 1640, y: 140 } },
    { id: 'LC', from: stand(1660), to: { x: 1895, y: 166 } },
  ],
  targets: [
    { id: 'T0', x: 600, y: 161, ticks: 1, latch: true },
    { id: 'T-g', x: 961, y: 80, ticks: 1, latch: true },
    { id: 'T-A', x: 1410, y: 200, ticks: 240 },
    { id: 'T-B', x: 1640, y: 140, ticks: 240 },
    { id: 'T-C', x: 1895, y: 166, ticks: 240 },
  ],
  riftFields: [
    {
      id: 'rf-loop',
      rect: { x: 1060, y: 404, w: 140, h: 126 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1190, y: 500 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'rf-gb',
      rect: { x: 1350, y: 300, w: 70, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1420, y: 340 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 920, y: 278 },
  exit: {
    x: 1850,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A lattice’s gold floor line brightens while its gap is open: loose your arrow then.',
    'Only an echo can light the near lock, from the cellar. The Loop static there keeps its shot going: its lattice opens every 2 s.',
    'In totality the grey field freezes an echo in half a second: step in, fire, and let it.',
    'Fire through the far lattice in the same window as your echo in the grey field, then walk through the Gate.',
  ],
};

/** Hold a 45° shot so it looses on step `release` (16 held ticks first). */
const fireAt = (release: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: release - 16 },
  { kind: 'fire', up: true },
];

export const STAGE_136_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Latches T0, then loops in the cellar: refills T-A every 2 s',
      actions: [
        { kind: 'runTo', x: 360 },
        ...fireAt(96),
        { kind: 'runTo', x: 776, maxTicks: 300 },
        { kind: 'jumpTo', x: 840, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1050 },
        // Off the dais's lip and straight down the shaft…
        { kind: 'walk', dir: 1, ticks: 7 },
        { kind: 'wait', ticks: 30 },
        // …then right into the stub: stand A.
        { kind: 'walk', dir: 1, ticks: 12 },
        ...fireAt(358),
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Steps into stand B in totality: fires T-B, then stalls',
      actions: [
        { kind: 'runTo', x: 776, maxTicks: 300 },
        { kind: 'jumpTo', x: 840, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1180, maxTicks: 300 },
        { kind: 'waitForSwitch', switchId: 'T-A', maxTicks: 400 },
        { kind: 'runTo', x: 1330 },
        // Step in late: in totality the field stalls it 30 ticks after.
        { kind: 'waitUntil', tick: 541 },
        { kind: 'runTo', x: 1379 },
        ...fireAt(569),
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    // The proof shot (T0 is already latched by echo 1).
    { kind: 'runTo', x: 360 },
    ...fireAt(96),
    { kind: 'runTo', x: 776, maxTicks: 300 },
    { kind: 'jumpTo', x: 840, holdJumpTicks: 8 },
    { kind: 'runTo', x: 1176, maxTicks: 300 },
    { kind: 'waitForSwitch', switchId: 'T-A', maxTicks: 400 },
    { kind: 'runTo', x: 1270 },
    { kind: 'jumpTo', x: 1400 },
    { kind: 'runTo', x: 1660 },
    ...fireAt(580),
    { kind: 'runTo', x: 1880, maxTicks: 300 },
  ],
};

const [METRONOME, TOTALITY] = STAGE_136_SOLUTION.clones.map((c) => c.actions);

/**
 * The secret (tested in `chamberSecrets136.test.ts`): echo 2 stops at x 640
 * on its way and threads Lg's 4-tick gap to latch T-g, so S-g opens for
 * good; you hop from the dais into the alcove for the gold and drop back
 * out, then go on as usual.
 */
export const STAGE_136_SECRET_SOLUTION: LevelSolutionScript = {
  clones: [
    { roleLabel: 'Metronome', actions: METRONOME! },
    {
      roleLabel: 'Latches T-g through Lg, then the totality shot',
      actions: [
        { kind: 'runTo', x: 640 },
        ...fireAt(187),
        ...TOTALITY!,
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 360 },
    ...fireAt(96),
    { kind: 'runTo', x: 776, maxTicks: 300 },
    { kind: 'jumpTo', x: 840, holdJumpTicks: 8 },
    { kind: 'runTo', x: 814 },
    { kind: 'waitForSwitch', switchId: 'T-g', maxTicks: 200 },
    { kind: 'jumpTo', x: 905 },
    { kind: 'runTo', x: 920 },
    { kind: 'runTo', x: 850 },
    { kind: 'runTo', x: 1176, maxTicks: 300 },
    { kind: 'waitForSwitch', switchId: 'T-A', maxTicks: 400 },
    { kind: 'runTo', x: 1270 },
    { kind: 'jumpTo', x: 1400 },
    { kind: 'runTo', x: 1660 },
    ...fireAt(580),
    { kind: 'runTo', x: 1880, maxTicks: 300 },
  ],
};
