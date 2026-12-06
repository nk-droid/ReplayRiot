import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 89 · Sluice Gates (plans/campaign/stages/stage_089.md). A two-lock
 * flight on sluices (`sluices.ts`): hook a lock's brass handle from its
 * post, reel it to the end of its slot and the lock fills at 100 px/s; it
 * stays open only while a chain holds the handle, so tie it off. The lower
 * gate is shut while the sluice is open and the upper gate only opens then:
 * whoever works a sluice is shut out of its lock.
 *
 * - Echo 1 is lock 1's keeper: at post P1 it hooks HL1, reels and ties.
 * - Echo 2 boards W1 with you before GL1 shuts, rides lock 1 up, jumps
 *   off and swims the last few px to the mid walkway (W1 floats 320 px from
 *   GU1) and is lock 2's keeper at P2, once you're aboard W2.
 * - You ride both locks. At the top of lock 2 you're level with iron crate
 *   IC2 on its bracket: hook it, reel it off, let go; it sinks into the sump
 *   onto PL2 and the exit gate opens. The bare bracket is your step to the
 *   upper walkway (a running jump each way, no swim).
 * - Secret: the gold ledge over lock 1 is 82 px above the head of an echo
 *   standing on W1 at high water. Record echo 2 lingering on W1 a little;
 *   hop on its head and jump up.
 *
 * Changes from the doc:
 * - Sills under the lower gates: the quay runs to x 360 and the mid
 *   walkway to x 1160 (the doc's blocks left a 20 px slot under GL1 and GL2,
 *   open to the bottom of the world).
 * - The sump (and PL2) runs x 1220–1380, flush against the bracket's left
 *   edge (doc: 80 px at 1340–1420). A crate rests on any overlap, so IC2
 *   only drops once it's wholly past the edge (x ≤ 1340): over the doc's
 *   sump it came down on the lock bed beside it. And a reel carries it on
 *   left while it falls, so the 80 px sump caught it only if you let go
 *   within 0.1 s of the tip; 160 px gives you about 0.37 s.
 * - The locks fill at 100 px/s (3 s), not 60 (5 s): at 60 you stood still
 *   on each crate for 5–6 s, against the ~3 s idle rule. Now ≈ 3.2 s.
 * - The gold floats at (420, 272), not 288: its 30 px pickup reach made the
 *   doc's spot a plain jump from W1. Now it needs echo 2's head.
 * - Keepers tie sooner than the doc (echo 1 at 1.7 s, echo 2 at 8.4 s; doc
 *   3.0 and 12.0) so the scripted runner doesn't wait; you choose your own
 *   boarding windows when you record.
 */
export const STAGE_089: LevelDef = {
  id: 'sluice-gates',
  dayLabel: 'Lv 89 • Aqueduct',
  title: 'Sluice Gates',
  subtitle: 'Nobody inside a lock can work its sluice.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  height: 810,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 20000,
  parMoves: 28,
  echoVault: true,
  corruption: true,
  teaches: ['sluice-gate'],
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 770),
  platforms: [
    // Screen 1 (and 3): the lower quay and lock 1.
    block('sg-quay', 25, 770, 335, 40),
    block('sg-l1wall', 340, 0, 20, 690),
    block('sg-l1bed', 360, 790, 400, 20),
    block('sg-l1right', 760, 430, 20, 380),
    block('sg-l1top', 760, 0, 20, 350),
    ledge('sg-gold', 380, 310, 80),
    {
      id: 'sg-gl1',
      x: 340,
      y: 690,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'sg-s1',
      behavior: 'extend',
      skin: 'portcullis',
    },
    {
      id: 'sg-gu1',
      x: 760,
      y: 350,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'sg-s1',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Screen 2 (and 4): the mid walkway, lock 2 and the upper walkway.
    block('sg-mid', 780, 430, 380, 380),
    block('sg-l2leftTop', 1140, 0, 20, 350),
    block('sg-l2base-a', 1160, 490, 60, 320),
    block('sg-sump', 1220, 580, 160, 230),
    block('sg-l2base-b', 1380, 490, 180, 320),
    block('sg-bracket', 1380, 130, 60, 20),
    block('sg-l2right', 1560, 130, 20, 360),
    block('sg-l2rightTop', 1560, 0, 20, 50),
    block('sg-upper', 1580, 130, 315, 680),
    {
      id: 'sg-gl2',
      x: 1140,
      y: 350,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'sg-s2',
      behavior: 'extend',
      skin: 'portcullis',
    },
    {
      id: 'sg-gu2',
      x: 1560,
      y: 50,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'sg-s2',
      behavior: 'retract',
      skin: 'portcullis',
    },
    {
      id: 'sg-e',
      x: 1700,
      y: 0,
      width: 40,
      height: 130,
      style: 'bridge',
      controlledBySwitchId: 'sg-pl2',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  water: [
    { id: 'w-lock1', x: 360, y: 450, width: 400, height: 340, startY: 750 },
    { id: 'w-lock2', x: 1160, y: 150, width: 400, height: 430, startY: 450 },
  ],
  sluices: [
    {
      id: 'sg-s1',
      waterId: 'w-lock1',
      levels: [750, 450],
      handle: { x: 300, y: 751 },
      slotPx: 40,
      ratePxPerSec: 100,
    },
    {
      id: 'sg-s2',
      waterId: 'w-lock2',
      levels: [450, 150],
      handle: { x: 1100, y: 411 },
      slotPx: 40,
      ratePxPerSec: 100,
    },
  ],
  posts: [
    { id: 'sg-p1', x: 240, y: 770 },
    { id: 'sg-p2', x: 1040, y: 430 },
  ],
  switches: [
    {
      id: 'sg-pl2',
      x: 1220,
      y: 580,
      width: 160,
      color: 'cyan',
      label: 'Exit',
      // Along the sump floor, up lock 2's right wall, under the walkway to E.
      wirePoints: [
        { x: 1300, y: 580 },
        { x: 1300, y: 600 },
        { x: 1570, y: 600 },
        { x: 1570, y: 140 },
        { x: 1720, y: 140 },
        { x: 1720, y: 130 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'sg-w1', x: 400, y: 730, size: 40 },
    { id: 'sg-w2', x: 1180, y: 430, size: 40 },
    { id: 'sg-ic2', x: 1390, y: 90, size: 40, material: 'iron' },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 420, y: 272 },
  exit: {
    x: 1800,
    y: 130,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Reel a sluice handle to the end of its slot and tie it off: the lock fills.',
    'The lower gate shuts while its sluice is open. Board the crate first.',
    'Keep your own chain for the iron crate at the top of the second lock.',
  ],
};

/** Echo 1 hooks HL1 (everyone else is aboard W1 by then). */
const T_S1 = 80;
/** Echo 2 hooks HL2 once you're aboard W2. */
const T_S2 = 485;

export const STAGE_089_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Lock 1’s keeper: hooks HL1 from P1, reels and ties',
      actions: [
        { kind: 'runTo', x: 232 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: T_S1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 7 },
        { kind: 'chain', action: 'tie' },
      ],
    },
    {
      roleLabel: 'Rides lock 1, then is lock 2’s keeper at P2',
      actions: [
        { kind: 'runTo', x: 352 },
        { kind: 'swimTo', x: 412 },
        { kind: 'waitForWater', id: 'w-lock1', above: 450 },
        { kind: 'jumpTo', x: 720, maxTicks: 36 },
        { kind: 'swimTo', x: 800 },
        { kind: 'runTo', x: 1032 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: T_S2 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 7 },
        { kind: 'chain', action: 'tie' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 352 },
    { kind: 'swimTo', x: 428 },
    { kind: 'waitForWater', id: 'w-lock1', above: 450 },
    { kind: 'jumpTo', x: 720, maxTicks: 36 },
    { kind: 'swimTo', x: 800 },
    { kind: 'runTo', x: 1204 },
    { kind: 'waitForWater', id: 'w-lock2', above: 166 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 9 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 1410 },
    { kind: 'jumpTo', x: 1600 },
    { kind: 'waitForSwitch', switchId: 'sg-pl2', maxTicks: 300 },
    { kind: 'runTo', x: 1834, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
