import { fixedLamp } from '../eclipse';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 135 · Penumbra (plans/campaign/stages/stage_135.md). The eclipse
 * cycle (`eclipse.ts`): every 8 s the moon covers the sun for 3 s (ticks
 * 300–479 of each 480). In the dark a rift field's ring fills twice as
 * fast and the clarity lamps go out.
 *
 * - Echo 1 (recorded first) walks straight through the grey band rf-band
 *   in the first light (41 ticks inside, ring 2/3 full) and stops on P1:
 *   G1 opens for everyone after it.
 * - Echo 2 walks to the pit's lip and jumps at tick 312, in the dark.
 *   While you record it you land on the catch shelf; on replay rf-pit's
 *   doubled ring stalls it on the way down (tick 358, feet 386), a stone
 *   step over the pit. You hop onto its head and on to the far floor.
 *   When the light returns lamp-1 frees it (tick 510), it finishes its
 *   arc onto P2 on the catch shelf and G2 opens (525).
 *
 * Changes from the doc:
 * - The far floor, G2 and the exit are at y 380 (doc 420). Level with the
 *   near floor, the shelf was a way across: echo 2 jumped in the light
 *   onto P2 (no stall), you jumped into the pit after it and climbed out
 *   on its head (72 px). Now its head is 112 px under the far floor, so
 *   the shelf is a dead end for you and only the dark stall crosses.
 * - The far floor, the catch shelf and the lintel are iron (Anchor Arrows
 *   snap): a level anchor from the lip would bite the raised far floor's
 *   face 360 px out, at a Chain III's reach. The gates are iron portcullises
 *   from the floor to the top of the world (doc: y 100 under a court
 *   ceiling the doc doesn't place).
 * - The gold is at the shelf's west end (doc: its east end, 1620). The
 *   doc's secret (drop in from the far floor, climb out on echo 2) was the
 *   shortcut above, and at 1620 echo 2 holding Right picked it up on the
 *   main path. Now echo 2 takes it: after it lands, record it walking back
 *   west (a plain drop from its stall lands 34 px short).
 */
export const STAGE_135: LevelDef = {
  id: 'eclipse-penumbra',
  dayLabel: 'Lv 135 • Eclipse Gate',
  title: 'Penumbra',
  subtitle: 'Cross static in the light. Let the dark catch what you throw.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 11000,
  parMoves: 18,
  teaches: ['eclipse-cycle'],
  spawn: spawnOn(60, 420),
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
  eclipse: { period: 480, darkTicks: 180, phaseOffset: 0 },
  platforms: [
    block('pn-wall', 0, 0, 25),
    block('pn-floor1', 25, 420, 1275),
    // Over the last 200 px of the near floor: no echo jumps a rider here.
    { ...block('pn-lintel', 1100, 230, 200, 10), material: 'metal' },
    { ...block('pn-catch', 1440, 530, 200, 10), material: 'metal' },
    // Iron-banded: an Anchor Arrow from the lip snaps on its face.
    { ...block('pn-floor2', 1660, 380, 260), material: 'metal' },
    {
      id: 'G1',
      x: 880,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: 'P1',
      behavior: 'retract',
      skin: 'portcullis',
    },
    {
      id: 'G2',
      x: 1760,
      y: 0,
      width: 40,
      height: 380,
      style: 'bridge',
      controlledBySwitchId: 'P2',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'P1',
      x: 600,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P1',
      wirePoints: [
        { x: 640, y: 420 },
        { x: 640, y: 436 },
        { x: 900, y: 436 },
        { x: 900, y: 420 },
      ],
    },
    {
      id: 'P2',
      x: 1440,
      y: 530,
      width: 200,
      color: 'amber',
      label: 'P2',
      wirePoints: [
        { x: 1640, y: 534 },
        { x: 1656, y: 534 },
        { x: 1656, y: 396 },
        { x: 1780, y: 396 },
        { x: 1780, y: 380 },
      ],
    },
  ],
  lamps: [
    // Doc cone { dirDeg 235, widthDeg 70, range 360 } (maths angles).
    fixedLamp({
      id: 'lamp-1',
      x: 1600,
      y: 120,
      deg: 125,
      halfAngleDeg: 35,
      lengthPx: 360,
    }),
  ],
  riftFields: [
    {
      id: 'rf-band',
      rect: { x: 360, y: 160, w: 160, h: 260 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 440, y: 150 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'rf-pit',
      rect: { x: 1360, y: 280, w: 160, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1520, y: 280 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1442, y: 506 },
  exit: {
    x: 1840,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Watch the dial: in the dark, static freezes an echo twice as fast and the lamp goes out.',
    'Walk your first echo through the grey band in the light, onto the first plate.',
    'Record the second echo jumping off the lip in the dark. It freezes over the pit as your step; the light drops it onto the far plate.',
  ],
};

export const STAGE_135_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Crosses the band in the light, holds P1 (G1)',
      actions: [{ kind: 'walk', dir: 1, ticks: 140 }],
    },
    {
      roleLabel: 'Jumps in the dark: stalls over the pit, then drops onto P2',
      actions: [
        { kind: 'walk', dir: 1, ticks: 312 },
        { kind: 'jumpTo', x: 1540, holdJumpTicks: 30, maxTicks: 120 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1298, maxTicks: 400 },
    { kind: 'waitUntil', tick: 360 },
    { kind: 'jumpTo', x: 1476 },
    { kind: 'jumpTo', x: 1700 },
    { kind: 'waitForSwitch', switchId: 'P2', maxTicks: 300 },
    { kind: 'runTo', x: 1874 },
  ],
};
