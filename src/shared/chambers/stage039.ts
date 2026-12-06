import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 39 · Ring Haul (plans/campaign/stages/stage_039.md). Reeling a ring
 * moves you, not it. A level haul to R1 crosses the slag gap under the low
 * flue; a 45° haul from the crawlway's end hangs you under R2 above the
 * ledge, and letting go drops you onto it. The casting pit is 360 px: a
 * haul to the crane ring R3 only leaves you dangling over it, so the echo
 * records that dead end and hangs there, a stepping stone in mid-air. You
 * jump onto its head (a still-hanging echo is a grounded mount) and on to
 * the far floor.
 *
 * Built to the doc's numbers. Notes against the engine:
 * - The level haul at R1 is a swoop, not a flat pull: once your feet leave
 *   floor 1 you hang 3 px below the ring and swing, dipping ≈ 45 px into
 *   the gap before the reel lifts you onto floor 2 at x 448 (a ring lower
 *   than the hand drops you instead).
 * - Fully reeled (L 24) the echo hangs with its head at y 323, 17 px above
 *   the floors (doc: level); both jumps are ≈ 170 px with a 17 px change.
 * - Rings are drawn with the engine's mounts (no `bracket`/`chain` mount,
 *   so the crane chain above R3 isn't drawn); no clank-plate or hook-mark
 *   decals, no gold fragment. The hidden ledge and R4 are in: a short-reel
 *   swing from R3 lands on the ledge (the doc's mid-haul let-go launches
 *   you down past it), and R4 hauls you back onto L2.
 * - A brute-force scan (reel 0–45 ticks, 0–11 pumps, release 5–55°, and
 *   running jumps hooking R3 mid-air) found no crossing without the echo.
 */
export const STAGE_039: LevelDef = {
  id: 'ring-haul',
  dayLabel: 'Lv 39 • Foundry',
  title: 'Ring Haul',
  subtitle: 'Reel a crate and it comes. Reel a ring and you go.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 1,
  parAttempts: 3,
  parTimeMs: 24000,
  parMoves: 20,
  echoVault: false,
  teaches: ['chain-ring', 'haul', 'hang'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  spawn: spawnOn(60, 420),
  platforms: [
    block('rh-ceiling', 25, 0, 1870, 40),
    // Screen 1: the flue over slag gap G1, then the crawlway and slot P2.
    block('rh-floor-1', 25, 420, 255),
    block('rh-flue-ceiling', 160, 300, 400, 60),
    block('rh-floor-2', 420, 420, 280),
    block('rh-crawl-ceiling', 600, 300, 100, 40),
    block('rh-ledge-l2', 760, 340, 400),
    // Screen 2: the casting pit (x 1160–1520) and its hidden ledge.
    block('rh-hidden-ledge', 1240, 420, 50, 20),
    block('rh-far-floor', 1520, 340, 375),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  rings: [
    { id: 'r1', x: 472, y: 398, mount: 'ceiling' },
    { id: 'r2', x: 820, y: 268, mount: 'ceiling' },
    { id: 'r3', x: 1340, y: 318, mount: 'ceiling' },
    { id: 'r4', x: 1110, y: 268, mount: 'wall' },
  ],
  exit: {
    x: 1834,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Reel a ring and you move: tap {chain} at the ring over the gap, then hold it to haul across.',
    'At the crawlway’s end, Jump + {chain} hooks the high ring at 45°. Hang, then tap to drop onto the ledge.',
    'Hauling to the crane ring leaves you hanging over the pit. A hanging body is solid.',
  ],
};

export const STAGE_039_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Hangs under the crane ring: a step in mid-air',
      actions: [
        { kind: 'runTo', x: 288 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 45 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 687 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 50 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 1168 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 45 },
        { kind: 'waitForChain', until: 'still' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 288 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 45 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 687 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 50 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1160 },
    // The echo hauls to R3 and settles under it.
    { kind: 'waitUntil', tick: 440 },
    { kind: 'jumpTo', x: 1340 },
    { kind: 'jumpTo', x: 1560 },
    { kind: 'runTo', x: 1834 },
    { kind: 'wait', ticks: 20 },
  ],
};
