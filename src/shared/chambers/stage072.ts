import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Hold left or right for exactly `ticks`. */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'walk',
  dir,
  ticks,
});

/**
 * Stage 72 · Resonance (plans/campaign/stages/stage_072.md). The tuning-fork
 * shrine hands out the Resonance Arrow: Q swaps to it, and it brings a
 * corrupted echo back at once, wherever it stands; the echo carries on its
 * recording from there (`resonance.ts`).
 *
 * - Echo 1 walks right into the crawl. Grey static stalls it 235 px in and
 *   it plugs the tunnel to P1, at the crawl's dead end.
 * - Echo 2 swaps to Resonance at the crawl's mouth and fires level through
 *   it: echo 1 wakes and walks on to P1. G1 rises. Echo 2 climbs over the
 *   crawl's roof (past the rack on it), walks through G1 into the crimson
 *   bath and breaks feral against the bath's far wall. Its recording ends
 *   there.
 * - You cross the roof ahead of it and jump the chasm (the feral stops at
 *   its brink). Facing left from the far floor, you fire your Resonance
 *   Arrow as it climbs out past the skull: it is calmed on P2, and with
 *   nothing left to play it stands there for good. Back over the chasm,
 *   past it, into the door by the bath.
 * - The doc's line (you fire both shots, refilling at the rack) works too,
 *   but echo 2's rehearsal would walk blind into a shut G1: echo 1 only
 *   wakes for your shot in the final run.
 *
 * Changes from the doc:
 * - P1 sits in a dead end at the crawl's far end (a wall at x 860–880
 *   closes the passage under the roof), and the roof runs on over it to x
 *   880, with the rack standing on it. In the doc the only way past the
 *   crawl was through it, so echo 2 stalled in it too; and the doc's step
 *   onto the roof let echo 1 walk over the crawl to P1 with no shot at all.
 *   Now P1 is reached only through the static and everyone else takes the
 *   roof. The step is a one-way ledge (x 330–380, y 340): the doc's 80 px
 *   block stood in the crawl's mouth.
 * - The door is on the feral's side, at the left end of floor 2 (x 1345,
 *   doc x 1820 on the far floor). There a runner waiting at the door
 *   walked out in the half second the feral held P2 as it crossed, no
 *   shot at all. Now you come back past the calmed echo; with a feral
 *   there you are caught.
 * - No Stun Arrows (quiver Resonance ×1, doc Stun ×3 + Resonance ×1): a
 *   Stun Arrow on the feral as it crossed P2 held the plate for 2 s, a
 *   door-dash without the calming. Nocking Stun now dry-draws, so SWAP is
 *   still the first lesson.
 * - The gold shelf over P2 is one-way at y 296 with the gold at y 258 (doc
 *   stone at y 300, gold at 276): a jump off the echo's head bonked the
 *   stone, and a floor jump reached the gold.
 * - The crimson field runs x 1100–1360 from the top of the world (doc x
 *   1160–1320, y 200–500): 160 px is crossed in 41 ticks, so an echo
 *   jumping the bath stayed clean and walked onto P2. At 260 px every
 *   crossing takes more than 60 ticks.
 * - No paradox snags (`corruption` unset): the calmed echo's recording
 *   ended in the bath, and the engine snags a spent echo against its last
 *   point, so it would turn to stone on P2 a second later.
 * - Left out: the skull floor marker and the window silhouette turning its
 *   head (decals); the shrine's grant is drawn by the client
 *   (`ResonanceRenderer`).
 */
export const STAGE_072: LevelDef = {
  id: 'resonance',
  dayLabel: 'Lv 72 • Mirrors',
  title: 'Resonance',
  subtitle: 'One note brings an echo back. Aim where you want it to stop.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 14000,
  parMoves: 24,
  echoVault: true,
  teaches: ['resonance-arrow'],
  rewardUpgradeId: 'resonance-arrow',
  quiver: { stun: 0, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  resonanceShrine: { x: 200, y: 420 },
  spawn: spawnOn(60, 420),
  platforms: [
    block('rs-wall-l', 0, 0, 25),
    block('rs-floor-1', 25, 420, 1135),
    ledge('rs-step', 330, 340, 50),
    // The crawl's roof runs on over the dead end that holds P1.
    {
      id: 'rs-crawl-roof',
      x: 400,
      y: 300,
      width: 480,
      height: 80,
      style: 'stone',
    },
    {
      id: 'rs-dead-end',
      x: 860,
      y: 380,
      width: 20,
      height: 40,
      style: 'stone',
    },
    {
      id: 'gate-1',
      x: 900,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p1',
      behavior: 'retract',
      skin: 'portcullis',
    },
    { id: 'rs-lintel-1', x: 900, y: 0, width: 40, height: 180, style: 'stone' },
    block('rs-bath', 1160, 500, 160),
    block('rs-floor-2', 1320, 420, 200),
    // The gold shelf over P2: one-way, so from a calm echo's head you rise
    // through it; from the floor you fall 6 px short.
    ledge('rs-secret', 1400, 296, 80),
    block('rs-floor-3', 1680, 420, 215),
    block('rs-wall-r', 1895, 0, 25),
  ],
  racks: [{ id: 'rack-1', x: 846, y: 260 }],
  switches: [
    {
      id: 'p1',
      x: 760,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P1',
      wirePoints: [
        { x: 800, y: 420 },
        { x: 800, y: 436 },
        { x: 920, y: 436 },
        { x: 920, y: 420 },
      ],
    },
    {
      id: 'p2',
      x: 1400,
      y: 420,
      width: 80,
      color: 'cyan',
      label: 'P2',
      wirePoints: [
        { x: 1440, y: 420 },
        { x: 1440, y: 436 },
        { x: 1345, y: 436 },
        { x: 1345, y: 420 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fd',
      rect: { x: 400, y: 380, w: 320, h: 40 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 720, y: 380 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fb',
      rect: { x: 1100, y: 0, w: 260, h: 500 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1240, y: 500 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1440, y: 258 },
  exit: {
    x: 1345,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p2'],
    requiresKey: false,
  },
  hints: [
    'Resonance brings an echo back at once. It carries on from wherever it stands.',
    'Aim where you want it to stop.',
    'Press {swap} to swap arrows. The rack on the roof refills your Resonance.',
  ],
};

export const STAGE_072_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Walks the crawl to P1 (stalls in the static until woken)',
      actions: [{ kind: 'runTo', x: 800 }],
    },
    {
      roleLabel:
        'Wakes echo 1 with Resonance, crosses the roof, turns feral in the bath: the calmed weight on P2',
      actions: [
        { kind: 'runTo', x: 380 },
        { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 200 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'runTo', x: 345 },
        { kind: 'jumpTo', x: 355 },
        { kind: 'jumpTo', x: 430 },
        { kind: 'runTo', x: 870 },
        hold(1, 112),
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 345 },
    { kind: 'jumpTo', x: 355 },
    { kind: 'jumpTo', x: 430 },
    { kind: 'runTo', x: 870 },
    { kind: 'waitForSwitch', switchId: 'p1', maxTicks: 200 },
    { kind: 'runTo', x: 1150, maxTicks: 300 },
    { kind: 'jumpTo', x: 1350 },
    { kind: 'runTo', x: 1500 },
    { kind: 'jumpTo', x: 1720 },
    { kind: 'face', dir: -1 },
    { kind: 'waitForClone', clone: 1, strain: 'feral', maxTicks: 400 },
    { kind: 'wait', ticks: 60 },
    { kind: 'fire', arrow: 'resonance' },
    { kind: 'waitForClone', clone: 1, strain: 'none', maxTicks: 60 },
    { kind: 'jumpTo', x: 1500 },
    { kind: 'runTo', x: 1345, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
