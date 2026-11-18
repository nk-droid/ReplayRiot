import { LEADEN_COLLECTOR } from '../bosses';
import type { LevelDef } from '../levels';
import type { CollectorBankDef } from '../leadenCollector';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The aqueduct's banks (top y) and the channel / lock floors. */
const BANK = 420;
const BED = 530;
/** P3: the flood bursts in at this tick (lock waters rise with it). */
const FLOOD = 266;

/** The banks by the channel: where his anchors land (bodies there are targets). */
const BANKS: CollectorBankDef[] = [
  { x0: 400, x1: 640, y: BANK, side: -1 },
  { x0: 1280, x1: 1520, y: BANK, side: 1 },
];
/** P2's high walk over the channel (the courier's road around his reach). */
const WALK = ['lc-ws1', 'lc-ws2', 'lc-deck', 'lc-es2', 'lc-es1'];
/** P1–P2: lock W's plate and padlockable sluice; lock E lies covered. */
const LOCKS_12 = ['plate-W', 's-W', 'lc-lidE'];

/**
 * Stage 95 · The Leaden Collector (plans/campaign/stages/stage_095.md), the
 * Neon Aqueduct's finale. Rules: `leadenCollector.ts`; buoy rings:
 * `chain.ts` (`floatsOn`); the padlock: `sluices.ts` (`requiresKey`); the
 * flood: `water.ts` (`rise`).
 *
 * He wades the channel and, in his water, takes anything loose within 160
 * px of his chest. Bait an Anchor Cast onto the bank by a lock, tie his
 * anchor to the lock's buoy ring, raise the water: the buoy hauls him out
 * and his helmet valve steams.
 * - P1 The Ledger: echo 1 holds plate-W (lock W rises). You bait the cast,
 *   hook the anchor, tie it at buoy W and Stun the valve from ✕ 454.
 * - P2 Accounts Receivable: echo 1 baits, ties and keeps watch at buoy W.
 *   Echo 2 stands on the padlocked plate. You carry the key from the east
 *   bank over the high walk (his reach takes it from a swimmer), open the
 *   padlock, Stun the valve and yank it open with your chain.
 * - P3 Foreclosure: both anchors at once; echo 1 ties the west one at buoy
 *   W, echo 2 swims over and ties the east one at buoy E. The flood lifts
 *   both buoys: he dangles. You Stun, then Resonance, from the fallen gate
 *   block in the channel.
 *
 * Changes from the doc (physics, the owner's rules and cheese):
 * - **A tie needs its tier on watch** while he's hauled (centre within 70
 *   px of its buoy; 30 ticks out of watch and the tie slips). Without it
 *   P2 and P3 cleared with one echo (an echo tied, then held the plate; or
 *   you tied one side and shot). Same rule for you and echoes.
 * - **P2's courier crosses on a high walk** (stairs and a deck at y 205,
 *   P2 only): in a 1-D channel nobody can pass him in his water without
 *   entering his 160 px reach, so the doc's swim route was impossible.
 * - The padlock is at (458, 400) (doc 420): echo 1 keeps watch at the
 *   buoy's knot, and you reach the padlock beside it.
 * - Casts only at bodies on the two banks by the channel; he casts again
 *   only with both anchors home; a free anchor is reeled home after 300.
 * - P1 casts at 120 (doc 180; you'd idle 3 s); P3 casts at 90 and floods
 *   at 266 (doc 240 / 600: the runner would idle 10 s), its locks filling
 *   at 90 px/s (water pours into them first) while the arena rises at 45.
 * - P3 has no plates (the flood fills both locks); you shoot from the
 *   fallen gate block (x 714–754) under the flood, not treading water.
 * - The kneel is at x 590 (valve 627, 228) and the dangle at 960 (valve
 *   175), placed from the art (220 px tall, ≈ 0.49× of the 446 px cells).
 */
export const STAGE_095: LevelDef = {
  id: 'leaden-collector',
  dayLabel: 'Lv 95 • Aqueduct',
  title: 'The Leaden Collector',
  subtitle: 'Anything loose is his. Tie it down.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 46000,
  parMoves: 44,
  echoVault: true,
  corruption: true,
  teaches: ['item-theft'],
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  boss: { boss: LEADEN_COLLECTOR, x: 720, y: BED, height: 220 },
  spawn: spawnOn(520, BANK),
  segments: [
    { id: 'p1', title: 'The Ledger', spawn: spawnOn(520, BANK), maxClones: 2 },
    {
      id: 'p2',
      title: 'Accounts Receivable',
      spawn: spawnOn(520, BANK),
      maxClones: 2,
    },
    { id: 'p3', title: 'Foreclosure', spawn: spawnOn(520, BANK), maxClones: 2 },
  ],
  platforms: [
    block('lc-wall-w', 0, 0, 25, 540),
    block('lc-wall-e', 1895, 0, 25, 540),
    block('lc-w0', 25, BANK, 215),
    block('lc-lockW', 240, BED, 160),
    block('lc-w1', 400, BANK, 240),
    block('lc-chan', 640, BED, 640),
    block('lc-e0', 1280, BANK, 240),
    block('lc-lockE', 1520, BED, 160),
    block('lc-e1', 1680, BANK, 215),
    // P1–P2: lock E lies drained under its gate deck.
    block('lc-lidE', 1520, BANK, 160, 12),
    // P2: the high walk over the channel.
    ledge('lc-ws1', 600, 345, 80),
    ledge('lc-ws2', 660, 275, 80),
    ledge('lc-deck', 720, 205, 480),
    ledge('lc-es2', 1180, 275, 80),
    ledge('lc-es1', 1240, 345, 80),
    // P3: a gate block fallen into the channel when the main gate cracked.
    block('lc-gate', 714, BANK, 40, BED - BANK),
  ],
  water: [
    { id: 'chan', x: 640, y: BANK, width: 640, height: BED - BANK },
    // Lock W: its sluice drives it (P1–P2); P3's flood fills it.
    {
      id: 'lockW',
      x: 240,
      y: 430,
      width: 160,
      height: BED - 430,
      startY: 520,
      rise: { pxPerSec: 90, startTick: FLOOD, toY: 430, warnTicks: 0 },
    },
    {
      id: 'lockE',
      x: 1520,
      y: 430,
      width: 160,
      height: BED - 430,
      startY: 520,
      rise: { pxPerSec: 90, startTick: FLOOD, toY: 430, warnTicks: 0 },
      segment: 2,
    },
    {
      id: 'flood',
      x: 25,
      y: 330,
      width: 1870,
      height: BANK - 330,
      rise: { pxPerSec: 45, startTick: FLOOD, warnTicks: 120 },
      segment: 2,
    },
  ],
  rings: [
    { id: 'buoy-W', x: 408, y: 404, floatsOn: 'lockW', mast: 116 },
    { id: 'buoy-E', x: 1512, y: 404, floatsOn: 'lockE', mast: 116 },
  ],
  switches: [
    {
      id: 'plate-W',
      x: 80,
      y: BANK,
      width: 60,
      color: 'amber',
      label: 'Sluice',
      wirePoints: [],
    },
  ],
  sluices: [
    {
      id: 's-W',
      waterId: 'lockW',
      switchId: 'plate-W',
      levels: [520, 430],
      drainTicks: 60,
      requiresKey: { x: 458, y: 400, segments: [1] },
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: { id: 'lc-key', x: 1700, y: 396 },
  exit: {
    x: 1850,
    y: BANK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'In his water he takes anything loose within his reach: arrows, the key, a chain you hold untied. Tied chains are safe.',
    'Bait his anchor onto a bank, hook its crown ring and tie it at the buoy. Raise the water: the buoy hauls him out.',
    'Out of the water his helmet valve steams: Stun it. Whoever tied the buoy must stay by it.',
    'Foreclosure: both anchors, both buoys. The flood lifts them for you.',
  ],
  collector: [
    {
      rule: 'Bait his Anchor Cast onto the bank, tie the anchor at buoy W and raise lock W: hauled out, he takes a Stun Arrow in the steaming valve.',
      seals: ['haul', 'stagger'],
      floorY: BED,
      startX: 720,
      patrol: [720, 1200],
      casts: [120, 600, 1080],
      lieTicks: 300,
      banks: BANKS,
      haul: { pose: 'kneel', x: 590, feetY: BANK, facing: 1 },
      layer: LOCKS_12,
    },
    {
      rule: 'Lock W is padlocked: carry the key from the east bank around his reach. Haul him, Stun the valve, then hook the valve wheel and reel to tear it open.',
      seals: ['haul', 'stagger', 'yank'],
      floorY: BED,
      startX: 720,
      patrol: [720, 1200],
      casts: [180, 660, 1140],
      lieTicks: 300,
      banks: BANKS,
      haul: { pose: 'kneel', x: 590, feetY: BANK, facing: 1 },
      layer: [...LOCKS_12, ...WALK, 'lc-key'],
    },
    {
      rule: 'Both anchors fly at once. Tie each to its buoy; the flood lifts both and he dangles. Stun the valve, then a Resonance Arrow into it.',
      seals: ['haul', 'stagger', 'resonance'],
      floorY: BED,
      startX: 960,
      casts: [90],
      double: true,
      telegraph: 60,
      lieTicks: 0,
      banks: BANKS,
      fallbackX: { west: 534, east: 1440 },
      haul: { pose: 'dangle', x: 960, feetY: 400, facing: 1 },
      drainOnDefeat: ['flood'],
      layer: ['buoy-E', 'lc-gate'],
    },
  ],
};

export const STAGE_095_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 The Ledger.
    {
      clones: [
        {
          roleLabel: 'Raises lock W on plate-W',
          actions: [
            { kind: 'runTo', x: 412 },
            { kind: 'jumpTo', x: 200 },
            { kind: 'runTo', x: 172 },
            { kind: 'waitUntil', tick: 196 },
            { kind: 'runTo', x: 110 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitForCollector', until: 'windup', maxTicks: 200 },
        { kind: 'runTo', x: 418 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForCollector', until: 'landed', maxTicks: 120 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 454 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForCollector', until: 'hauled', maxTicks: 200 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ],
    },
    // P2 Accounts Receivable.
    {
      clones: [
        {
          roleLabel: 'Baits the anchor, ties it at buoy W, keeps watch',
          actions: [
            { kind: 'waitForCollector', until: 'windup', maxTicks: 240 },
            { kind: 'runTo', x: 418 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForCollector', until: 'landed', maxTicks: 120 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
        {
          roleLabel: 'Stands on the padlocked plate-W',
          actions: [
            { kind: 'runTo', x: 412 },
            { kind: 'jumpTo', x: 200 },
            { kind: 'runTo', x: 110 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 50 },
        { kind: 'runTo', x: 640 },
        { kind: 'jumpTo', x: 650 },
        { kind: 'jumpTo', x: 710 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1190 },
        { kind: 'runTo', x: 1300 },
        { kind: 'runTo', x: 1700, maxTicks: 400 },
        { kind: 'runTo', x: 1390 },
        { kind: 'waitUntil', tick: 630 },
        { kind: 'runTo', x: 1300 },
        { kind: 'jumpTo', x: 1270 },
        { kind: 'jumpTo', x: 1210 },
        { kind: 'jumpTo', x: 1160 },
        { kind: 'runTo', x: 700 },
        { kind: 'runTo', x: 454, maxTicks: 300 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForCollector', until: 'exposed', maxTicks: 200 },
        { kind: 'fire', up: true },
        { kind: 'waitForCollector', until: 'wheel', maxTicks: 60 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 10 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    // P3 Foreclosure.
    {
      clones: [
        {
          roleLabel: 'Baits the west anchor, ties it at buoy W, keeps watch',
          actions: [
            { kind: 'waitForCollector', until: 'windup', maxTicks: 200 },
            { kind: 'runTo', x: 418 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForCollector', until: 'landed', maxTicks: 120 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
        {
          roleLabel: 'Swims east, ties the east anchor at buoy E, keeps watch',
          actions: [
            { kind: 'runTo', x: 630 },
            { kind: 'swimTo', x: 1300, maxTicks: 400 },
            { kind: 'runTo', x: 1500 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 620 },
        { kind: 'jumpTo', x: 734 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForCollector', until: 'hauled', maxTicks: 600 },
        { kind: 'fire', up: true },
        { kind: 'waitForCollector', until: 'staggered', maxTicks: 60 },
        { kind: 'fire', up: true, arrow: 'resonance' },
        { kind: 'waitForWater', id: 'flood', below: 419, maxTicks: 400 },
        { kind: 'swimTo', x: 1850, maxTicks: 600 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
};
