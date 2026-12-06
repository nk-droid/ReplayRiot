import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 46 · Live Wire (plans/campaign/stages/stage_046.md). Three
 * circuits, one chain each. Echo 1 hooks the ceiling node N1's lug from
 * socket S1 and ties: lift L1 cycles. Echo 2 rides it, crosses the
 * gallery and, from S2, ties N2's low lug across the mite's trench while
 * the mite is on plate P2: the storm door opens and the live line pins the
 * mite on the plate (bridge B2 out). You ride with echo 2, follow it
 * through, cross B2, and tie N3 → S3 yourself: the exit lift comes down
 * for you.
 *
 * Engine pieces (`belfry.ts`): arc node lugs and body radius, powered
 * lifts (a `pingpong` mover with a `switchId` runs only while it's on),
 * and a live line keeping its mite down while it touches.
 *
 * Changes from the doc:
 * - The mite patrols a 10 px trench (x 1080–1200, P2 at 1125–1155) and S2
 *   sits on the rim at x 1216 (line 140 px; doc 164). A mite is 24 px tall
 *   to a hook, so from S2 on the doc's flat floor your throw bites the
 *   mite, not the lug. From the rim the throw passes over it, and the tied
 *   line (lug 212 → jack 216) still lies across the trench. One running
 *   jump from x 1000 clears N2 and the trench.
 * - B2's pit has a low cable duct over it (y 40–160): a running jump
 *   otherwise clears the 160 px pit and the mite pin does nothing. N3 and
 *   its lug moved 30 px east (1620) so you can jump it once out from under
 *   the duct.
 * - L3 rests at the top and comes straight down when S3 is powered
 *   (`startTick: -60` skips its first pause), and a lintel (x 1690–1700,
 *   down to y 180) stands at its shaft. Otherwise an echo (both are free
 *   to walk on after tying) stands on L3 or the landing as a step to the
 *   exit ledge, and your own circuit is never needed.
 * - N1 hangs from a housing (x 285–315 down to y 220); S1, S2 and S3 have
 *   no `targets` (the lifts read their sockets directly).
 * - Left out: the secret socket S-h, lift G-h, the hidden shelf and its
 *   gold fragment (gold fragments aren't built).
 */
export const STAGE_046: LevelDef = {
  id: 'live-wire',
  dayLabel: 'Lv 46 • Belfry',
  title: 'Live Wire',
  subtitle: 'Your chain is a wire. Where you string it decides what wakes.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 17000,
  parMoves: 22,
  echoVault: false,
  teaches: ['arc-node', 'chain-socket', 'conduction'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(220, 420),
  platforms: [
    // Screen 1: the ground floor and the lift shaft (x 520–600).
    block('lw-left-wall', 0, 0, 40, 540),
    block('lw-ground', 40, 420, 480),
    block('lw-shaft-wall', 600, 240, 20),
    // N1's housing hangs from the roof; its lug's drop-cable hangs from N1.
    block('lw-n1-housing', 285, 0, 30, 220),
    // The bell gallery, with the mite's trench (10 px down) under S2's line.
    block('lw-gallery', 600, 220, 480, 20),
    block('lw-trench', 1080, 230, 120, 20),
    block('lw-rim', 1200, 220, 200, 20),
    // It stops over the lift: the exit door's arch rises past it.
    block('lw-ceiling', 600, 0, 1190, 40),
    // A cable duct low over the bridge pit: no jumping across it.
    block('lw-duct', 1400, 40, 160, 120),
    block('lw-landing', 1560, 220, 140, 20),
    // The lift housing's lintel: only L3 goes up past it.
    block('lw-lintel', 1690, 40, 10, 140),
    block('lw-exit-ledge', 1780, 100, 115, 20),
    block('lw-hidden-shelf', 100, 260, 80, 20),
    {
      id: 'lw-d2',
      x: 1320,
      y: 40,
      width: 20,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 's2',
      behavior: 'retract',
    },
    {
      id: 'lw-b2',
      x: 1400,
      y: 220,
      width: 160,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p-2',
      behavior: 'extend',
    },
  ],
  switches: [
    {
      id: 'p-2',
      x: 1125,
      y: 230,
      width: 30,
      color: 'amber',
      label: 'Bridge plate',
      wirePoints: [
        { x: 1140, y: 230 },
        { x: 1140, y: 246 },
        { x: 1400, y: 246 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  arcNodes: [
    // Ceiling node: its drop-cable's lug hangs at hand height.
    { id: 'n1', x: 300, y: 235, r: 15, lug: { x: 300, y: 398 } },
    // Sparking stub in the shaft wall: keep left of the lift's centre.
    { id: 'n-hz', x: 593, y: 305, r: 8, lug: null },
    { id: 'n2', x: 1060, y: 208, r: 12, lug: { x: 1076, y: 212 } },
    { id: 'n3', x: 1620, y: 208, r: 12, lug: { x: 1636, y: 212 } },
  ],
  sockets: [
    { id: 's1', x: 460, y: 416 },
    { id: 's2', x: 1216, y: 216 },
    { id: 's3', x: 1680, y: 216 },
    { id: 's-h', x: 104, y: 416 },
  ],
  movers: [
    {
      id: 'l1',
      width: 80,
      height: 20,
      mode: 'pingpong',
      switchId: 's1',
      path: [
        { x: 560, y: 430 },
        { x: 560, y: 230 },
      ],
      speed: 100,
      pauseTicks: 60,
    },
    {
      // Rests at the top; powered, it comes straight down for you.
      id: 'l3',
      width: 80,
      height: 20,
      mode: 'pingpong',
      switchId: 's3',
      path: [
        { x: 1740, y: 110 },
        { x: 1740, y: 230 },
      ],
      speed: 100,
      pauseTicks: 60,
      startTick: -60,
    },
    {
      id: 'g-h',
      width: 60,
      height: 20,
      mode: 'pingpong',
      switchId: 's-h',
      path: [
        { x: 70, y: 430 },
        { x: 70, y: 270 },
      ],
      speed: 100,
      pauseTicks: 60,
    },
  ],
  mites: [{ id: 'm', x: 1150, y: 230, dir: 1 }],
  goldFragment: { x: 140, y: 236 },
  exit: {
    x: 1844,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A node’s body kills. Its brass lug is safe: from a socket, hook the lug, then tap again to tie.',
    'A tied chain powers its socket for good, and you can walk away. It just isn’t yours anymore.',
    'A live line along the floor stuns whatever walks into it. Tie the low lug from the trench’s rim while the mite is on the plate.',
  ],
};

export const STAGE_046_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties N1 → S1: the shaft lift runs',
      actions: [
        { kind: 'runTo', x: 460 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Rides up, ties N2 → S2 with the mite on the plate',
      actions: [
        { kind: 'runTo', x: 534 },
        { kind: 'waitForMover', moverId: 'l1', at: 'end' },
        { kind: 'runTo', x: 1000 },
        { kind: 'jumpTo', x: 1216 },
        { kind: 'runTo', x: 1214 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForMite', id: 'm', onSwitch: 'p-2' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 562 },
    { kind: 'waitForMover', moverId: 'l1', at: 'end' },
    { kind: 'runTo', x: 1000 },
    { kind: 'jumpTo', x: 1290 },
    { kind: 'waitForSwitch', switchId: 's2' },
    { kind: 'runTo', x: 1575 },
    { kind: 'jumpTo', x: 1670 },
    { kind: 'runTo', x: 1680 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'waitForMover', moverId: 'l3', at: 'end' },
    { kind: 'runTo', x: 1740 },
    { kind: 'waitForMover', moverId: 'l3', at: 'start' },
    { kind: 'runTo', x: 1844 },
  ],
};
