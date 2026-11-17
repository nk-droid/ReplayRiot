import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 59 · Static in the Bones (plans/campaign/stages/stage_059.md), the
 * first chamber below the Atlas hub. Corruption is on: grey rift static
 * stalls an echo whose centre stays in it for a second, even in mid-jump,
 * and a stalled echo is solid stone. You're immune.
 *
 * - Spawn: echo 1 stands a second, then jumps straight up. You ride it and
 *   jump again at its peak (the Echo Vault) onto the shelf 220 px up, run
 *   right through bone lever LX (it lifts grate GX) and drop back.
 * - Screen 1: echo 1 drops into the niche, waits, jumps straight up and
 *   stalls in mid-jump in F1. Echo 2 waits on floor A (out of the static)
 *   until it's frozen, then crosses on its head; so do you.
 * - Screen 2: echo 2 jumps the balcony gap, walks off the lip into the
 *   hall and jumps straight up as it lands; F2 stalls it at the top. You
 *   jump down from the lip onto its head and across to the gallery.
 *
 * Changes from the doc:
 * - The gallery starts at x 1560 (doc 1480): a 280 px gap from the lip. A
 *   coyote running jump carries 244 px, so the doc's 240 was jumpable, and
 *   an echo standing at the lip (+38 px, overhang) still carried you there
 *   at 300. The hall is 560 wide; F2 is x 1250–1560.
 * - F1 is x 454–668 (doc 480–640) and F2 x 1250–1560 (doc 1280–1460): each
 *   covers every spot an echo can stand in its pit, so no mount down there
 *   gives a vault (a mount in static never does). With the doc's F1, an
 *   echo pressed to the niche's far wall vaulted you onto the far ledge.
 * - Ceiling A has a pillar above its left end (x 140–160, y 0–200): from
 *   the shelf you could walk onto its top and jump straight to the far
 *   ledge (a 240 px gap 100 px down carries).
 * - The shelf is x 25–110 (doc 25–120) and LX sits at x 90 armed right:
 *   you run right through it once and drop through the 30 px slot by the
 *   pillar; GX is down while LX is armed (`extend`, as in daily 1). The
 *   doc's "walk left, then drop right" walked back through the lever and
 *   flipped it off (levers toggle). Spawn x 36 (doc 60) so the vault lands
 *   left of the lever.
 * - No bone heap: from it the gallery was 80 up and 80 across, so the hall
 *   was no dead end (you climbed out without echo 2).
 * - Left out: the secret ledge, its gold fragment and skull lantern, the
 *   window silhouettes and the briefing art (not in the engine).
 */
export const STAGE_059: LevelDef = {
  id: 'static-in-the-bones',
  dayLabel: 'Lv 59 • Catacombs',
  title: 'Static in the Bones',
  subtitle: 'A broken echo is a step you place in the air.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 19000,
  parMoves: 26,
  echoVault: true,
  rewardUpgradeId: 'echo-vault',
  teaches: ['echo-vault', 'corruption', 'rift-field', 'strain-stall'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(36, 420),
  platforms: [
    block('cb-wall', 0, 0, 25),
    block('cb-floor-a', 25, 420, 415),
    block('cb-niche', 440, 500, 240),
    block('cb-balcony-mass', 680, 300, 320),
    {
      id: 'cb-balcony',
      x: 1160,
      y: 300,
      width: 80,
      height: 40,
      style: 'stone',
    },
    block('cb-hall', 1000, 460, 560),
    block('cb-gallery', 1560, 300, 360),
    ledge('cb-secret', 1420, 140, 60),
    // The vault shelf (one-way: you rise through it) and the low ceilings.
    ledge('cb-vault-shelf', 25, 200, 85),
    {
      id: 'cb-ceiling-a',
      x: 140,
      y: 200,
      width: 300,
      height: 40,
      style: 'stone',
    },
    { id: 'cb-pillar', x: 140, y: 0, width: 20, height: 200, style: 'stone' },
    {
      id: 'cb-ceiling-b',
      x: 860,
      y: 90,
      width: 380,
      height: 40,
      style: 'stone',
    },
    // Exit grate GX: full height, down while LX is armed; flipping it
    // lifts the grate for good (nobody goes back through LX).
    {
      id: 'gate-x',
      x: 1780,
      y: 0,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'lx',
      behavior: 'extend',
    },
  ],
  levers: [{ id: 'lx', x: 90, y: 200, state: 'right', targets: ['gate-x'] }],
  riftFields: [
    {
      id: 'f1',
      rect: { x: 454, y: 360, w: 214, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 672, y: 496 },
      nodeCoverable: false,
    },
    {
      id: 'f2',
      rect: { x: 1250, y: 220, w: 310, h: 240 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1556, y: 456 },
      nodeCoverable: false,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1450, y: 116 },
  exit: {
    x: 1840,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Ride echo 1 as it jumps at the start, and jump again at the top: the shelf’s lever opens the far grate.',
    'Static breaks an echo after one second. Grey static freezes it where it is, even in the air.',
    'Jump when the ring is half full. A frozen echo is a step: wait outside the static until it is.',
    'Echo 2 drops off the balcony lip and jumps as it lands. Cross from above.',
  ],
};

export const STAGE_059_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Vault mount at the spawn, then a step frozen in mid-air',
      actions: [
        { kind: 'wait', ticks: 60 },
        { kind: 'jump', holdJumpTicks: 18 },
        // Off floor A into the niche (the ring starts filling), then up.
        { kind: 'runTo', x: 540 },
        { kind: 'wait', ticks: 12 },
        { kind: 'jump', holdJumpTicks: 18 },
      ],
    },
    {
      roleLabel: 'Crosses on echo 1, freezes in mid-air in the hall',
      actions: [
        { kind: 'runTo', x: 410 },
        { kind: 'waitForClone', clone: 0, strain: 'stall' },
        { kind: 'jumpTo', x: 540 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'runTo', x: 985 },
        { kind: 'jumpTo', x: 1195 },
        // Off the lip; jump straight up as it lands.
        { kind: 'runTo', x: 1380 },
        { kind: 'jump', holdJumpTicks: 18 },
      ],
    },
  ],
  finalPlayer: [
    // Onto echo 1's head; ride its jump and vault at the top.
    { kind: 'wait', ticks: 2 },
    { kind: 'jump', holdJumpTicks: 18 },
    { kind: 'waitUntil', tick: 85 },
    { kind: 'jump', holdJumpTicks: 18 },
    // Through LX (it lifts GX) and down the slot.
    { kind: 'runTo', x: 140 },
    { kind: 'runTo', x: 410 },
    { kind: 'waitForClone', clone: 0, strain: 'stall' },
    { kind: 'wait', ticks: 20 },
    { kind: 'jumpTo', x: 540 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'runTo', x: 985 },
    { kind: 'jumpTo', x: 1195 },
    { kind: 'runTo', x: 1222 },
    { kind: 'waitForClone', clone: 1, strain: 'stall' },
    { kind: 'jumpTo', x: 1390 },
    { kind: 'jumpTo', x: 1600 },
    { kind: 'runTo', x: 1874 },
  ],
};
