import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 17 · Tripwire Promenade (plans/campaign/stages/stage_017.md). Three
 * terraces climbing to the dome. W1 shows a gargoyle arrow snapping on the
 * parapet; W2 has no shield, so you jump it. Arcade A's wire runs under a
 * 60 px lintel where nobody can hop it: push the crate ahead so it takes
 * gA's arrow and comes to rest over gA's mouth. Arcade B is a one-way drop
 * into a 440 px wire under a wall you can't climb or dodge in: the echo
 * drops first and takes gB's one arrow, and you land in the wire while it
 * is still standing in it, so the wire never fires again.
 */
export const STAGE_017: LevelDef = {
  id: 'tripwire-promenade',
  dayLabel: 'Lv 17 • Promenade',
  title: 'Tripwire Promenade',
  subtitle: 'A wire something is already standing in can’t fire.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 1920,
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 12000,
  parMoves: 14,
  echoVault: false,
  teaches: ['tripwire'],
  spawn: spawnOn(60, 420),
  platforms: [
    // T1, the lower promenade, with the parapet that stops g-demo's arrows.
    block('tp-t1', 25, 420, 735),
    block('tp-parapet', 280, 380, 40, 40),
    // T2 and arcade A: 60 px under the lintel, so nobody hops wire WA.
    block('tp-t2', 760, 340, 480),
    block('tp-lintel-a', 880, 140, 280, 140),
    // T3, the landing over the shaft, and the cornice above it.
    block('tp-t3', 1240, 260, 80),
    ledge('tp-cornice', 1240, 140, 80),
    // Arcade B: the shaft drops onto its floor; the wall leaves 60 px. It
    // ends 2 px short of the exit door's arch.
    block('tp-wall-b', 1480, 0, 270, 360),
    block('tp-floor-b', 1320, 420, 560),
    block('tp-end-wall', 1880, 0, 40, 420),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c-shield', x: 800, y: 300, size: 40 }],
  sentinels: [],
  key: null,
  tripwires: [
    { id: 'w1', x1: 160, x2: 200, y: 410, trapIds: ['g-demo'] },
    { id: 'w2', x1: 440, x2: 480, y: 410, trapIds: ['g-demo'] },
    { id: 'wa', x1: 900, x2: 1140, y: 330, trapIds: ['g-a'] },
    { id: 'wb', x1: 1340, x2: 1780, y: 410, trapIds: ['g-b'] },
  ],
  arrowTraps: [
    { id: 'g-demo', x: 755, y: 395, dir: -1 },
    { id: 'g-a', x: 1235, y: 315, dir: -1 },
    { id: 'g-b', x: 1875, y: 395, dir: -1 },
  ],
  exit: {
    x: 1806,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Jump wires. Walk through them and the gargoyles fire.',
    'Push the crate ahead of you under the lintel: it takes the arrow.',
    'A wire that something is already standing in can’t fire again. Walk in your echo’s shadow.',
  ],
};

export const STAGE_017_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Walks point: pushes the crate through arcade A, then drops into
      // arcade B first and takes gB's arrow.
      roleLabel: 'Walks point into arcade B',
      actions: [
        { kind: 'jumpTo', x: 230 },
        { kind: 'jumpTo', x: 380 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'runTo', x: 730 },
        { kind: 'jumpTo', x: 790 },
        { kind: 'runTo', x: 1186 },
        { kind: 'jumpTo', x: 1270 },
        { kind: 'runTo', x: 1700 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 30 },
    { kind: 'jumpTo', x: 230 },
    { kind: 'jumpTo', x: 380 },
    { kind: 'jumpTo', x: 520 },
    { kind: 'runTo', x: 730 },
    { kind: 'jumpTo', x: 790 },
    { kind: 'runTo', x: 1186 },
    { kind: 'jumpTo', x: 1270 },
    { kind: 'runTo', x: 1810, maxTicks: 400 },
  ],
};
