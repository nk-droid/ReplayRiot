import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * A sealed glass case: stone floor, clear glass walls and roof (solid to
 * everything; it never cracks). `x`/`w` are the interior, `floorY` its
 * floor's top and `roofY` the underside of its roof.
 */
const glassCase = (
  id: string,
  x: number,
  w: number,
  floorY: number,
  roofY: number
): PlatformDef[] => [
  { id: `${id}-floor`, x, y: floorY, width: w, height: 20, style: 'stone' },
  {
    id: `${id}-glass-l`,
    x: x - 20,
    y: roofY,
    width: 20,
    height: floorY + 20 - roofY,
    style: 'stone',
    skin: 'glass-case',
  },
  {
    id: `${id}-glass-r`,
    x: x + w,
    y: roofY,
    width: 20,
    height: floorY + 20 - roofY,
    style: 'stone',
    skin: 'glass-case',
  },
  {
    id: `${id}-glass-top`,
    x: x - 20,
    y: roofY - 20,
    width: w + 40,
    height: 20,
    style: 'stone',
    skin: 'glass-case',
  },
];

/**
 * Stage 69 · Portal Pairs (plans/campaign/stages/stage_069.md). Glass cases
 * with no doors: each holds one ring of a pair, and whatever walks, slides
 * or flies into the twin out in the hall comes out inside, still moving.
 *
 * - Echo 1 walks into ring A1 and comes out in case K1, still walking, and
 *   stops on P1: portcullis G1 rises for good.
 * - Echo 2 hops crate C2, walks into ring C at the mouth of the grey static
 *   F2 and out of D past its end (skipping 1.7 s of stall), then into A2:
 *   it comes out in case K2 and walks to the far glass on the heavy plate
 *   P2.
 * - You push C2 into C, follow it through, and shove it on into A2: it
 *   drops onto P2 beside echo 2 (two bodies). Then a jump over A2 (it would
 *   take you in too), onto the archer's step, and a level shot into A3: the
 *   arrow flies out of B3 inside case K3 and latches bullseye T. Down into
 *   the portal.
 *
 * Changes from the doc:
 * - Walls close both ends of the hall (x 0–25 and 1895–1920).
 * - Echo 2 and you jump ring A1, which stands on the hall floor, on the way
 *   to G1, and echo 2 hops the crate (in the doc's script it set off ahead
 *   of you and would have pushed it).
 * - Left out (the gold fragment is not in the engine): ring pair E/F, the
 *   gold in K3 and the secret ride through A3; the ring pass-through flash
 *   art, the chain-cut label art and pair-tint glow sprites (the client
 *   draws its own rings, glass and glows).
 */
export const STAGE_069: LevelDef = {
  id: 'portal-pairs',
  dayLabel: 'Lv 69 • Mirrors',
  title: 'Portal Pairs',
  subtitle: 'Cases with no doors. Send it through the ring.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 14000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  teaches: ['portal-ring'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('pp-wall-l', 0, 0, 25),
    block('pp-wall-r', 1895, 0, 25),
    block('pp-floor', 25, 420, 1870),
    ...glassCase('k1', 100, 280, 200, 80),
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
    { id: 'pp-lintel', x: 900, y: 0, width: 40, height: 180, style: 'stone' },
    ...glassCase('k3', 1000, 200, 160, 40),
    ...glassCase('k2', 1240, 240, 180, 40),
    { id: 'pp-step', x: 1680, y: 340, width: 80, height: 80, style: 'stone' },
  ],
  portals: [
    { id: 'a1b1', a: { x: 480, y: 390 }, b: { x: 180, y: 160 } },
    { id: 'cd', a: { x: 1140, y: 390 }, b: { x: 1540, y: 390 } },
    { id: 'a2b2', a: { x: 1620, y: 390 }, b: { x: 1300, y: 150 } },
    { id: 'a3b3', a: { x: 1840, y: 300 }, b: { x: 1060, y: 100 } },
    { id: 'ef', a: { x: 1020, y: 135 }, b: { x: 1860, y: 390 } },
  ],
  riftFields: [
    {
      id: 'f2',
      rect: { x: 1120, y: 200, w: 400, h: 220 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1320, y: 200 },
      nodeCoverable: false,
      // An arrow on this node would be a shortcut: it lets arrows by.
      nodeShielded: true,
    },
  ],
  switches: [
    {
      id: 'p1',
      x: 260,
      y: 200,
      width: 80,
      color: 'amber',
      label: 'P1',
      wirePoints: [
        { x: 300, y: 200 },
        { x: 300, y: 228 },
        { x: 920, y: 228 },
        { x: 920, y: 180 },
      ],
    },
    {
      id: 'p2',
      x: 1280,
      y: 180,
      width: 180,
      color: 'cyan',
      label: 'P2',
      weight: 2,
      wirePoints: [
        { x: 1370, y: 180 },
        { x: 1370, y: 12 },
        { x: 1854, y: 12 },
        { x: 1854, y: 334 },
      ],
    },
  ],
  targets: [{ id: 't', x: 1190, y: 121, ticks: 240, latch: true }],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c2', x: 1000, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  goldFragment: { x: 1120, y: 136 },
  exit: {
    x: 1820,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p2', 't'],
    requiresKey: false,
  },
  hints: [
    'Rings come in pairs. Whatever goes in one comes out the other, still moving.',
    'Nothing comes back out of a case: send echoes, crates and arrows, not yourself.',
    'Chains snap at rings.',
  ],
};

export const STAGE_069_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Walks through A1 into case K1, onto P1: G1 rises',
      actions: [
        { kind: 'runTo', x: 470 },
        { kind: 'walk', dir: 1, ticks: 4 },
        { kind: 'runTo', x: 300 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      roleLabel: 'Skips the static through C and D, into case K2 onto P2',
      actions: [
        // Over ring A1 (it would take you into K1), through G1, over C2.
        { kind: 'runTo', x: 420 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'runTo', x: 960, maxTicks: 400 },
        { kind: 'jumpTo', x: 1090 },
        { kind: 'runTo', x: 1130 },
        { kind: 'walk', dir: 1, ticks: 4 },
        { kind: 'runTo', x: 1610 },
        { kind: 'walk', dir: 1, ticks: 4 },
        { kind: 'runTo', x: 1466, maxTicks: 80 },
        { kind: 'wait', ticks: 5 },
      ],
    },
  ],
  finalPlayer: [
    // Let echo 2 lead: it is in K2 before the crate drops in behind it.
    { kind: 'wait', ticks: 40 },
    { kind: 'runTo', x: 420 },
    { kind: 'jumpTo', x: 560 },
    // Push C2 into ring C, follow it through D, shove it into A2.
    { kind: 'runTo', x: 1130, maxTicks: 400 },
    { kind: 'walk', dir: 1, ticks: 4 },
    { kind: 'runTo', x: 1590 },
    // Step back (not over D) and jump A2, onto the archer's step.
    { kind: 'runTo', x: 1552 },
    { kind: 'jumpTo', x: 1720 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1820, maxTicks: 120 },
  ],
};
