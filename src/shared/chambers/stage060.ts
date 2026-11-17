import { coneLamp } from '../corruption';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 60 · Clarity Lamps (plans/campaign/stages/stage_060.md). A lit
 * clarity lamp wakes a stalled echo in its cone after 30 ticks, and the
 * echo carries on its recording from where it stands, late (resume-late).
 * A crate on a rift node kills its field.
 *
 * - Lamp Hall: echo 1 walks onto plate PA inside grey field FA and stalls
 *   there, a permanent weight that holds portcullis G1 open.
 * - The crawl: the only way through the wall is a 40 px tunnel full of
 *   grey static (FT, 280 px: an echo always stalls inside and plugs it).
 *   Echo 2 pushes crate C1 into the node recess on the way: FT dies.
 * - The crypt: echo 2 walks off the hole and along the crypt. FX stalls it
 *   halfway, right under lamp L2. You hop the hole, cross the bone bridge
 *   and stand on PL: L2 lights, echo 2 wakes and walks on onto PX, and
 *   portcullis G2 rises.
 *
 * Changes from the doc:
 * - The node recess is 64 px wide (doc 48): a crate pushed at a run moves
 *   4 px a tick and needs 5 ticks to sink below the far lip, so it skimmed
 *   across a 48 px recess (and on into the crawl). Now it drops in at any
 *   pace and wedges at x 520–544. FT's node sits at the recess bottom
 *   (552, 456), inside the crate's box (doc: y 500, in the stone below).
 * - The wall over the crawl and the lintels over G1 and G2 are built as
 *   the doc's Echo Vault check asks (one block x 600–880, y 0–380).
 * - Left out: the drawer plate SD, the drawer slab and the alcove (its
 *   column would hang over the hole's take-off), the window silhouettes and
 *   the briefing art. Lamp LD and its plate PD stay: they are the
 *   stall-then-wake trick in miniature over PA.
 * - The gold floats 204 px over the PD ledge instead: a jump or an echo's
 *   head can't reach it, an Echo Vault off echo 2 (a jump just
 *   left of the ledge, before it goes down the hole) can.
 */
export const STAGE_060: LevelDef = {
  id: 'clarity-lamps',
  dayLabel: 'Lv 60 • Catacombs',
  title: 'Clarity Lamps',
  subtitle: 'Park an echo in the static. Wake it when you need it.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 14000,
  parMoves: 24,
  echoVault: true,
  teaches: ['clarity-lamp', 'smother-rift-node', 'resume-late'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('cl-wall', 0, 0, 25),
    block('cl-floor-a', 25, 420, 495),
    {
      id: 'cl-recess-floor',
      x: 520,
      y: 460,
      width: 64,
      height: 80,
      style: 'stone',
    },
    block('cl-floor-b', 584, 420, 576),
    // The crawl: a 40 px tunnel under a wall that runs to the ceiling.
    {
      id: 'cl-crawl-wall',
      x: 600,
      y: 0,
      width: 280,
      height: 380,
      style: 'stone',
    },
    {
      id: 'gate-1',
      x: 900,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'pa',
      behavior: 'retract',
    },
    { id: 'cl-lintel-1', x: 900, y: 0, width: 40, height: 180, style: 'stone' },
    ledge('cl-pd-ledge', 1000, 340, 140),
    // The crypt under the bone bridge and the slab; its end wall at 1750.
    block('cl-crypt-floor', 1160, 530, 600),
    {
      id: 'cl-bridge',
      x: 1240,
      y: 420,
      width: 200,
      height: 20,
      style: 'stone',
    },
    { id: 'cl-slab', x: 1440, y: 420, width: 320, height: 40, style: 'stone' },
    block('cl-exit-floor', 1750, 420, 170),
    {
      id: 'gate-2',
      x: 1760,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'px',
      behavior: 'retract',
    },
    {
      id: 'cl-lintel-2',
      x: 1760,
      y: 0,
      width: 40,
      height: 180,
      style: 'stone',
    },
  ],
  switches: [
    {
      id: 'pa',
      x: 200,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'PA',
      wirePoints: [
        { x: 240, y: 420 },
        { x: 240, y: 436 },
        { x: 920, y: 436 },
        { x: 920, y: 420 },
      ],
    },
    {
      id: 'pd',
      x: 1010,
      y: 340,
      width: 60,
      color: 'cyan',
      label: 'PD',
      wirePoints: [
        { x: 1040, y: 340 },
        { x: 1040, y: 24 },
        { x: 240, y: 24 },
        { x: 240, y: 30 },
      ],
    },
    {
      id: 'pl',
      x: 1480,
      y: 420,
      width: 80,
      color: 'cyan',
      label: 'PL',
      wirePoints: [
        { x: 1520, y: 420 },
        { x: 1520, y: 448 },
        { x: 1560, y: 448 },
        { x: 1560, y: 456 },
      ],
    },
    {
      id: 'px',
      x: 1690,
      y: 530,
      width: 60,
      color: 'amber',
      label: 'PX',
      wirePoints: [
        { x: 1720, y: 530 },
        { x: 1744, y: 530 },
        { x: 1744, y: 470 },
        { x: 1780, y: 470 },
        { x: 1780, y: 420 },
      ],
    },
  ],
  lamps: [
    coneLamp({
      id: 'ld',
      x: 240,
      y: 40,
      halfWidthAtFloor: 50,
      floorY: 420,
      switchId: 'pd',
    }),
    coneLamp({
      id: 'l2',
      x: 1560,
      y: 462,
      halfWidthAtFloor: 50,
      floorY: 530,
      switchId: 'pl',
    }),
  ],
  riftFields: [
    {
      id: 'fa',
      rect: { x: 180, y: 320, w: 120, h: 100 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 300, y: 416 },
      nodeCoverable: false,
    },
    {
      id: 'ft',
      rect: { x: 600, y: 380, w: 280, h: 40 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 552, y: 456 },
    },
    {
      id: 'fx',
      rect: { x: 1320, y: 440, w: 360, h: 90 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1746, y: 500 },
      nodeCoverable: false,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c1', x: 400, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  goldFragment: { x: 1080, y: 136 },
  exit: {
    x: 1840,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Cover a rift crystal with a crate and its static dies.',
    'Light wakes a frozen echo. It carries on exactly where it stopped.',
    'In the crypt, keep walking: the echo freezes one second after it enters the static, under the lamp.',
  ],
};

export const STAGE_060_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Stalls on PA in the static: holds G1 open',
      actions: [
        { kind: 'runTo', x: 215 },
        { kind: 'wait', ticks: 70 },
      ],
    },
    {
      roleLabel: 'Smothers the crawl, stalls under the lamp, wakes onto PX',
      actions: [
        // Push C1 into the recess, then on through the crawl and G1.
        { kind: 'runTo', x: 1150 },
        // Off the hole and along the crypt without stopping.
        { kind: 'runTo', x: 1736, maxTicks: 400 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 40 },
    { kind: 'runTo', x: 1130 },
    { kind: 'jumpTo', x: 1290 },
    { kind: 'runTo', x: 1520 },
    { kind: 'waitForSwitch', switchId: 'px', maxTicks: 400 },
    { kind: 'runTo', x: 1874 },
  ],
};
