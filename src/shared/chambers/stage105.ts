import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 105 · Iron Rook Garrison (plans/campaign/stages/stage_105.md). Iron
 * rooks (`rooks.ts`): Heavy (4) guards under crystal arches. One chain on a
 * rook's back ring parks it until the chain snaps; two chains reeling from
 * behind topple it, and a toppled rook is an 80 × 40 block that weighs two
 * bodies on a plate for 5 s.
 *
 * - Screen 1 (the Postern): echo 1, braced on BR-1, hooks R1's ring and
 *   reels alone (a blind pull). Echo 2 hooks it inside that strain from
 *   x 220: R1 topples across x 320–400. Hop it and the curb.
 * - Screen 2 (the Garrison Bridge): echo 2 crosses to BR-2 and hooks R2 as
 *   it walks over the painted crack: the chain parks it over P-garrison.
 *   You hook it inside echo 2's strain: R2 falls onto the plate (two
 *   bodies), the portcullis retracts, and you hop R2 and the curb and out.
 * - Secret: the gold lies on the crawl over the Postern arches, up the
 *   chimney. The step up is an echo's head (or a rook toppled) under it.
 *
 * Changes from the doc:
 * - The arches hang to y 310 (doc 300) and are crystal (no Anchor Arrow
 *   ring, no hook bite). Under a 300 ceiling a runner's feet still reach
 *   338, within the 4 px a body slips over a block's edge: the runner got
 *   onto R1's 340 top and ran past it alone. Anchor rings in the chimney's
 *   walls let you swing into the crawl without a step.
 * - Arch A1 and the crawl roof run west to a wall at x 25 (doc from 200):
 *   R1 walks to the left wall, and at x < 200 a plain jump cleared it.
 * - The chimney ledge is 40 px wide (x 440–480, doc 80): the engine has no
 *   drop-through, so you come back down the gap's open east half.
 * - Topple: 15 ticks of strength 4 from behind (doc: the first tick), on
 *   the tile under its centre plus the tile toward the pull (doc: centred).
 *   R1 still falls across x 320–400 and R2 across the plate's x 1560–1640.
 * - Gold route: echo 2 pauses 20 ticks under the chimney as your step and
 *   hooks R2 later in the crack window (`rooks.test.ts`). The doc's R1
 *   toppled under the chimney needs unbraced hooks: echo 2 then misses R2's
 *   crack, and an unbraced blind puller drifts off its path and stalls.
 * - Measured 10.9 s (par 13 s kept).
 */
export const STAGE_105: LevelDef = {
  id: 'iron-rook-garrison',
  dayLabel: 'Lv 105 • Caverns',
  title: 'Iron Rook Garrison',
  subtitle: 'Knock them down from behind. Two of you must pull.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 13000,
  parMoves: 22,
  teaches: ['iron-rook'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true, tempered: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('rg-wl', 0, 0, 25),
    // Screen 1: the Postern.
    block('rg-f1', 25, 420, 1075),
    block('rg-c1', 880, 380, 40, 40),
    { ...block('rg-a1', 25, 220, 415, 90), material: 'crystal' },
    { ...block('rg-a2', 520, 220, 360, 90), material: 'crystal' },
    ledge('rg-chimney', 440, 280, 40),
    block('rg-roof', 25, 140, 855, 20),
    block('rg-crawl-end', 840, 160, 40, 60),
    // Screen 2: the Garrison Bridge.
    block('rg-c2', 1080, 380, 20, 40),
    block('rg-deck', 1100, 420, 660, 40),
    { ...block('rg-a3', 1100, 220, 660, 90), material: 'crystal' },
    block('rg-c3', 1760, 380, 20, 40),
    block('rg-gh', 1760, 220, 160, 80),
    block('rg-f2', 1780, 420, 140),
    {
      id: 'gate-garrison',
      x: 1800,
      y: 300,
      width: 40,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-garrison',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'p-garrison',
      x: 1560,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Portcullis',
      weight: 2,
      wirePoints: [
        { x: 1600, y: 420 },
        { x: 1600, y: 300 },
        { x: 1820, y: 300 },
      ],
    },
  ],
  braces: [
    { id: 'br-1', x: 100, y: 420, width: 80 },
    { id: 'br-2', x: 1320, y: 420, width: 80 },
  ],
  rooks: [
    { id: 'rk-postern', x: 300, y: 420, dir: 1, speed: 60, ringY: 395 },
    { id: 'rk-bridge', x: 1124, y: 420, dir: 1, speed: 60, ringY: 395 },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 600, y: 196 },
  exit: {
    x: 1844,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'One chain on a rook is too heavy: it parks the rook until the chain snaps. Two pulling from behind topple it.',
    'Record the first pull from the brace before anyone can help. Then pull with it.',
    'A toppled rook weighs two bodies. Knock the bridge rook down on the plate: park it over the painted crack first.',
  ],
};

export const STAGE_105_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The anchor: blind pull on R1 from BR-1',
      actions: [
        { kind: 'runTo', x: 130 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 60 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'chain', action: 'release' },
      ],
    },
    {
      roleLabel:
        'The relay: topples R1 with echo 1, then parks R2 over the plate',
      actions: [
        { kind: 'runTo', x: 220 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 90 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 420 },
        { kind: 'runTo', x: 850 },
        { kind: 'jumpTo', x: 960 },
        { kind: 'runTo', x: 1050 },
        { kind: 'jumpTo', x: 1150 },
        { kind: 'runTo', x: 1340 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRook', id: 'rk-bridge', x: 1598, dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 80 },
        { kind: 'chain', action: 'release' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 280 },
    { kind: 'waitForRook', id: 'rk-postern', mode: 'down' },
    { kind: 'jumpTo', x: 420 },
    { kind: 'runTo', x: 850 },
    { kind: 'jumpTo', x: 960 },
    { kind: 'runTo', x: 1050 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'runTo', x: 1400 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForRook', id: 'rk-bridge', parked: true },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'chain', action: 'release' },
    { kind: 'waitForSwitch', switchId: 'p-garrison' },
    { kind: 'runTo', x: 1530 },
    { kind: 'jumpTo', x: 1660 },
    { kind: 'runTo', x: 1730 },
    { kind: 'jumpTo', x: 1800 },
    { kind: 'runTo', x: 1870 },
  ],
};
