import { gearHound } from '../hounds';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 27 · No Arrows Left (plans/daily/challenges/daily_027.md), Week 4
 * day 6 (RC). No bow: echoes and Chain II with the Ratchet. Two swooping
 * chime bats guard the chasms of screen 1; two gear hounds patrol the
 * kennel of screen 2 behind a spike pit. The kennel door opens once both
 * hounds are destroyed and two bodies hold its latch.
 *
 * - Echo 1 hooks B1 level as it dips to hand height and reels it across SP1:
 *   dragged into the spikes, it is destroyed. It jumps C1, kills B2 the same
 *   way from the pillar across SPP, crosses to floor 2 and, beside post K,
 *   hooks node N level and ties off at K: a live fence at ankle height from
 *   K over the pit to N. It hops onto the apron latch.
 * - Echo 2 walks the cleared route to the apron. H1 walks into the fence and
 *   drops; echo 2 hooks it and reels it off the kennel lip: stunned, it dies
 *   in SP3's spikes. It stays on the latch.
 * - You follow, finish H2 the same way when it walks into the fence, jump
 *   SP3 to the kennel lip, hop N and walk out.
 *
 * Changes from the doc (engine rules, the owner's rules, the cheese hunt):
 * - The doc's rule clarification (a bat reeled at its trough is dragged low
 *   enough to touch floor spikes and dies) wasn't in the engine: the drag
 *   crossed the spikes and the bat arrived dazed. `bats.ts` now destroys a
 *   bat a reel drags into a spike strip (`bat-destroyed:<id>:spikes`), the
 *   reeled-mite rule. Only reel drags, so no other chamber changes.
 * - SP3 is a 160 px spike pit, not a floor strip: in the engine a stunned
 *   Medium enemy dies on spikes only by falling onto them. A hound reeled
 *   awake (no fence) goes off the lip too and lands alive in the pit, where
 *   nothing can finish it (no room for a "dig in" strip before N).
 * - The fence doesn't wear off: a live chain keeps a hound down while it
 *   touches (no bow diminishing returns), so the doc's 2 s window is gone.
 *   The kills still count: the exit needs both hounds gone.
 * - Pins: bodies don't block each other and a fenced hound stays down, so
 *   one echo (bats, fence) plus you (both kills) cleared the doc's room.
 *   The exit also needs the latch L on the apron, a weight-2 plate both
 *   echoes end on (the doc ends both of them at K).
 * - Hook heights: N sits on the kennel lip at (1360, 425). A level hook from
 *   floor 2 (hand y 421) bites it; one from the 15 px apron (hand y 406)
 *   flies over it and bites a fenced hound. From the doc's spots the hook
 *   bit N first and a hound fenced at N (1400) was out of reach.
 * - Both bats swoop: on plain sines a live runner dodged both in wide
 *   windows. Now a hop anywhere in their lanes draws a dive.
 * - H2 patrols 1370–1760 (doc 1600–1760; hounds never "come left" on their
 *   own) and the hounds start at 1379 / 1664 heading east, so H1 meets the
 *   fence ~0.9 s after it's tied and H2 ~1 s later. Post K at 1075 (doc
 *   1120), N at 1360 (doc 1400).
 * - The run takes ~13 s (doc ≈ 26 s, mostly waiting). Longest still
 *   stretches: you 2.6 s (apron, waiting for H2), echo 2 1.6 s, echo 1 1.0 s.
 */
export const DAILY_027: LevelDef = {
  id: 'daily-027-no-arrows-left',
  dayLabel: 'Daily 54 • Hunting Season',
  title: 'No Arrows Left',
  subtitle: 'The bow is gone. The chain stuns, drags and finishes.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 27000,
  parMoves: 30,
  echoVault: false,
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(66, 440),
  platforms: [
    block('f1', 0, 440, 280),
    block('c1-bed', 280, 520, 160),
    block('pillar', 440, 440, 120),
    block('c2-bed', 560, 520, 160),
    block('f2', 720, 440, 380),
    // The kennel apron: hooks thrown from here fly over node N.
    block('apron', 1100, 425, 40),
    block('sp3-bed', 1140, 520, 160),
    block('kennel', 1300, 440, 620),
  ],
  switches: [
    {
      id: 'L',
      x: 1100,
      y: 425,
      width: 40,
      color: 'amber',
      label: 'Latch',
      weight: 2,
      enemyWeight: 'none',
      wirePoints: [
        { x: 1120, y: 425 },
        { x: 1120, y: 120 },
        { x: 1820, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'sp1', x: 160, y: 440, width: 40, orientation: 'up' },
    { id: 'c1', x: 280, y: 520, width: 160, orientation: 'up' },
    { id: 'spp', x: 480, y: 440, width: 40, orientation: 'up' },
    { id: 'c2', x: 560, y: 520, width: 160, orientation: 'up' },
    { id: 'sp3', x: 1140, y: 520, width: 160, orientation: 'up' },
  ],
  crates: [],
  sentinels: [
    gearHound({ id: 'h1', x: 1379, y: 440, minX: 1370, maxX: 1560, dir: 1 }),
    gearHound({ id: 'h2', x: 1664, y: 440, minX: 1370, maxX: 1760, dir: 1 }),
  ],
  // Troughs (y 420, hand height): B1 heading east at x ≈ 280 on tick 40,
  // B2 heading east at x ≈ 616 on tick 184.
  bats: [
    {
      id: 'b1',
      minX: 200,
      maxX: 560,
      y: 380,
      startX: 200,
      dir: 1,
      phaseDeg: 70,
      swoop: true,
    },
    {
      id: 'b2',
      minX: 520,
      maxX: 880,
      y: 380,
      startX: 790,
      dir: -1,
      phaseDeg: 250,
      swoop: true,
    },
  ],
  posts: [{ id: 'K', x: 1075, y: 440 }],
  arcNodes: [{ id: 'N', x: 1360, y: 425 }],
  key: null,
  exit: {
    x: 1820,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['L'],
    requiresKey: false,
    requiredSentinelGoneIds: ['h1', 'h2'],
  },
  hints: [
    'No bow: hook a bat level as it dips to hand height, and reel it over the spikes at your feet.',
    'From the floor beside the post, hook the live node and tie off: the line stuns any hound that walks into it.',
    'Finish from the raised apron: the hook flies over the node to a stunned hound. Reel it off the lip into the pit.',
    'The kennel door needs both hounds dead and two bodies on the apron latch.',
  ],
};

/** Floor 1 to the pillar once B1 is dead (B2 never reaches its west end). */
const TO_PILLAR = [
  { kind: 'jumpTo', x: 240 },
  { kind: 'jumpTo', x: 456 },
] as const;

/** The pillar to floor 2 once B2 is dead: hop SPP, jump C2. */
const TO_FLOOR_2 = [
  { kind: 'jumpTo', x: 540 },
  { kind: 'jumpTo', x: 760 },
] as const;

export const DAILY_027_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Reels both bats into the spikes, ties the fence, holds the latch',
      actions: [
        { kind: 'runTo', x: 128 },
        { kind: 'face', dir: 1 },
        // B1 dips to hand height heading away: the hook bites at (280, 412).
        { kind: 'waitForBat', id: 'b1', minX: 250, minY: 390, dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'waitForChain', until: 'stowed' },
        ...TO_PILLAR,
        { kind: 'face', dir: 1 },
        { kind: 'waitForBat', id: 'b2', minX: 570, minY: 390, dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'waitForChain', until: 'stowed' },
        ...TO_FLOOR_2,
        // Hand 10 px east of K's knot: level to N (274 px), then tie at K.
        { kind: 'runTo', x: 1085 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'jumpTo', x: 1110 },
      ],
    },
    {
      roleLabel: 'Reels the first fenced hound into the pit, holds the latch',
      actions: [
        { kind: 'runTo', x: 128 },
        { kind: 'waitUntil', tick: 62 },
        ...TO_PILLAR,
        { kind: 'waitUntil', tick: 208 },
        ...TO_FLOOR_2,
        { kind: 'runTo', x: 1060 },
        { kind: 'jumpTo', x: 1118 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSentinel', sentinelId: 'h1', asleep: true },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 128 },
    { kind: 'waitUntil', tick: 62 },
    ...TO_PILLAR,
    { kind: 'waitUntil', tick: 208 },
    ...TO_FLOOR_2,
    { kind: 'runTo', x: 1060 },
    { kind: 'jumpTo', x: 1126 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForSentinel', sentinelId: 'h2', asleep: true },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 30 },
    // Over the pit onto the lip, then over node N.
    { kind: 'jumpTo', x: 1312 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: 1820, maxTicks: 300 },
  ],
};
