import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 91 · Pressure Lines (plans/campaign/stages/stage_091.md). Stone
 * blocks (`heavyCrates.ts`): Heavy (4), unpushable, they sink, and one
 * weighs a heavy plate (weight 2) alone. Only two Chain II reels at once
 * drag one, and the first chain always pulls alone.
 *
 * - Screen 1: echo 1 records a blind pull on SB1 from the far brace BRb.
 *   Echo 2, from the near brace BRa, reels with it: the block slides off
 *   the floor's edge, tears free of both hooks, drops into the canal and
 *   sinks onto HP1. G1 opens.
 * - Screen 2: SB2 holds Valve A (GA open). Echo 2 passes GA, drops through
 *   H1 and records a blind pull from the far brace BRd. You follow, stand on
 *   the near brace BRc and reel with it: the block slides onto Valve B and
 *   stops against you. GB opens, GA shuts. Stroke up through H2 and out.
 * - Secret: SB1 is a step to the gold ledge for the first 3 s.
 *
 * Changes from the doc:
 * - Brace roles swap sides: echo 1 pulls from BRb (doc BRa), echo 2 from
 *   BRa then BRd (doc BRb, BRc), you from BRc (doc BRd). A hook bites an
 *   older echo in its path, and yours bites any echo, so the newer actor
 *   must stand nearer the block; the older one throws through it.
 * - Gates G1, GA, GB run from a 40 px stone lintel at the world's top
 *   (y 40–340, doc 140–340): an echo vault from the walkway otherwise clears
 *   them with 50 px to spare.
 * - A wall closes the conduit's east end (x 1880–1920; the doc's walkway
 *   ran to 1895 over an open drop) and the spawn floor's west side.
 * - Par time 12 s (doc 10 s): the scripted run is 11.6 s. SB1 takes 52
 *   ticks to sink onto HP1, and the conduit's bed walk and the stroke out
 *   of H2 are at swim speed.
 * - The gold floats at (340, 168), not 188: its 30 px reach made the doc's
 *   spot a plain jump from the floor under the ledge.
 * - A Heavy block reeled over an edge tears free of every hook on it and
 *   drops straight (`heavyCrates.ts`); otherwise the chains would carry
 *   SB1 on to the rim wall, away from HP1.
 * - Echo 1's blind pull is 0.75 s (doc 1.5 s); echo 2's is the doc's 1.5 s,
 *   so you can still make it after the gold.
 */
export const STAGE_091: LevelDef = {
  id: 'pressure-lines',
  dayLabel: 'Lv 91 • Aqueduct',
  title: 'Pressure Lines',
  subtitle: 'The first chain always pulls alone.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 12000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 340),
  platforms: [
    block('pl-wall-l', 0, 0, 25),
    block('pl-floor', 25, 340, 415),
    ledge('pl-ledge', 320, 210, 40),
    block('pl-bed1', 440, 520, 200),
    block('pl-rim', 640, 340, 360),
    block('pl-walk-a', 1000, 340, 400, 40),
    block('pl-walk-b', 1440, 340, 200, 40),
    block('pl-walk-c', 1680, 340, 200, 40),
    block('pl-bed2', 1000, 520, 880),
    block('pl-wall-r', 1880, 0, 40),
    // Lintels: no vaulting over a gate under the world's top.
    block('pl-g1-lintel', 900, 0, 40, 40),
    block('pl-ga-lintel', 1160, 0, 40, 40),
    block('pl-gb-lintel', 1720, 0, 40, 40),
    {
      id: 'pl-g1',
      x: 900,
      y: 40,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'pl-hp1',
      behavior: 'retract',
    },
    {
      id: 'pl-ga',
      x: 1160,
      y: 40,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'pl-hp2a',
      behavior: 'retract',
    },
    {
      id: 'pl-gb',
      x: 1720,
      y: 40,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'pl-hp2b',
      behavior: 'retract',
    },
  ],
  water: [
    { id: 'w-c1', x: 440, y: 360, width: 200, height: 160 },
    { id: 'w-manifold', x: 1000, y: 360, width: 880, height: 160 },
  ],
  braces: [
    { id: 'pl-bra', x: 650, y: 340, width: 40 },
    { id: 'pl-brb', x: 690, y: 340, width: 40 },
    { id: 'pl-brc', x: 1540, y: 520, width: 40 },
    { id: 'pl-brd', x: 1580, y: 520, width: 40 },
  ],
  switches: [
    {
      id: 'pl-hp1',
      x: 440,
      y: 520,
      width: 80,
      color: 'amber',
      label: 'Intake',
      weight: 2,
      wirePoints: [
        { x: 520, y: 520 },
        { x: 520, y: 530 },
        { x: 650, y: 530 },
        { x: 650, y: 350 },
        { x: 920, y: 350 },
        { x: 920, y: 340 },
      ],
    },
    {
      id: 'pl-hp2a',
      x: 1280,
      y: 520,
      width: 80,
      color: 'amber',
      label: 'Valve A',
      weight: 2,
      wirePoints: [
        { x: 1280, y: 520 },
        { x: 1280, y: 530 },
        { x: 1180, y: 530 },
        { x: 1180, y: 380 },
      ],
    },
    {
      id: 'pl-hp2b',
      x: 1480,
      y: 520,
      width: 80,
      color: 'amber',
      label: 'Valve B',
      weight: 2,
      wirePoints: [
        { x: 1560, y: 520 },
        { x: 1560, y: 530 },
        { x: 1740, y: 530 },
        { x: 1740, y: 380 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'pl-sb1', x: 400, y: 300, size: 40, material: 'stone' },
    { id: 'pl-sb2', x: 1300, y: 480, size: 40, material: 'stone' },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 340, y: 168 },
  exit: {
    x: 1820,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Stone blocks are Heavy: one chain just goes taut. Two reeling at once drag one.',
    'Record a pull for a partner who hasn’t come yet. Hooks bite older echoes: the newer one stands nearer the block.',
    'One block holds a two-pip plate alone.',
    'Pass the first gate before the block moves; the second opens only once it has.',
  ],
};

/**
 * Echo 1 hooks SB1 at 175 and reels alone from 184 (taut: "Too heavy").
 * Echo 2 hooks it at 177; from 186 both reel and SB1 tips over the edge at
 * 193, tearing both hooks out. It lands on HP1 at 245 (G1). Echo 2 drops
 * through H1 and hooks SB2 from BRd at 531; you, on BRc, at 534. From 543
 * it slides, leaves Valve A at 551 (GA shuts), reaches Valve B at 568 (GB)
 * and stops 24 px short of your hand. You let go at 583, stroke up through
 * H2 and escape at 696.
 */
export const STAGE_091_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Blind pull on SB1 from the far brace BRb',
      actions: [
        { kind: 'runTo', x: 366 },
        { kind: 'jumpTo', x: 520, maxTicks: 30 },
        { kind: 'swimTo', x: 662 },
        { kind: 'runTo', x: 710 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 45 },
      ],
    },
    {
      roleLabel:
        'Partners echo 1 on SB1 from BRa, then a blind pull on SB2 from BRd',
      actions: [
        { kind: 'runTo', x: 366 },
        { kind: 'jumpTo', x: 520, maxTicks: 30 },
        { kind: 'swimTo', x: 662 },
        { kind: 'runTo', x: 670 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 163 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'runTo', x: 880 },
        { kind: 'waitForSwitch', switchId: 'pl-hp1' },
        { kind: 'runTo', x: 1420, maxTicks: 400 },
        { kind: 'runTo', x: 1600, maxTicks: 200 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 90 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 366 },
    { kind: 'jumpTo', x: 520, maxTicks: 30 },
    { kind: 'swimTo', x: 662 },
    { kind: 'runTo', x: 860 },
    { kind: 'waitForSwitch', switchId: 'pl-hp1' },
    { kind: 'runTo', x: 1420, maxTicks: 400 },
    { kind: 'runTo', x: 1560, maxTicks: 200 },
    { kind: 'face', dir: -1 },
    // Echo 2 walks on through you to BRd: throw once it's past.
    { kind: 'waitUntil', tick: 520 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 38 },
    { kind: 'chain', action: 'release' },
    { kind: 'swimTo', x: 1660, until: 'there' },
    { kind: 'swimTo', x: 1700 },
    { kind: 'runTo', x: 1820, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
