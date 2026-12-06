import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { spawnOn } from './build';

/** A stone block (hooks clank off it; Anchor Arrows embed in it). */
const stone = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/** Smooth geode crystal: hooks skid off it and Anchor Arrows snap. */
const crystal = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'crystal',
});

/**
 * Stage 106 · Geode Drop (plans/campaign/stages/stage_106.md). A
 * four-screen descent through a crystal geode in the gloom (`gloom.ts`):
 * the geode's crystal takes no hook and no Anchor Arrow (`material:
 * 'crystal'`, `anchorArrow.ts`); its few stone ledges do. One beacon.
 *
 * - Segment A, you alone: shoot lantern lc-1 (A1's spikes show), hook
 *   ring rg-1 45° from T's lip, pump to the top and let go on the rise
 *   over A1's spikes. From A1 light lc-2, put an Anchor Arrow 45° into
 *   lintel SL's stone underside, swing west and land on A2. Light lc-3,
 *   drop through the chute's mouth onto crumbling C1, walk on to C2 and
 *   A3, and touch the beacon.
 * - Segment B: echo 1 walks off A3's lip; in the Heart's grey static it
 *   stalls mid-fall (tick 118, feet at (406, 1806)) and is a stone step
 *   in the void. You light lc-4, walk off 20 ticks later on its exact
 *   line, land on its head and jump west onto E.
 * - Gold, on top of SL: echo 1 jumps on A1 beside SL and you vault off
 *   its head onto the lintel (`crystalSurface.test.ts`).
 *
 * Changes from the doc (its layout had several open routes):
 * - **A1's spikes are x 600–676** (doc 600–700). Left edges on landing:
 *   a full-pump release from rg-1 685–704, a one-pump one 639–660, a
 *   coyote running jump off T 659. The doc's strip killed every swing.
 * - **SL is lifted out of the swing's path**: x 600–680, y 84–104 (doc
 *   580–660, 160–200). The doc's SL sat at T's height 200 px from its lip,
 *   a plain running jump (244 px) onto it and its gold, and every rg-1
 *   flight landed on it. Now the flight passes under it, and its underside
 *   is a 45° anchor from x ≈ 808 on A1 (ring (611, 104), hook 279 px):
 *   reel 20 ticks, pump three times, let go at 30° on the rise.
 * - **The gold is on SL's top at (640, 66) and needs an Echo Vault.** No
 *   swing from rg-1 rises above y ≈ 80, so the doc's "release early onto
 *   SL" can't reach a top the main flight clears.
 * - **A2 is x 25–340** (doc 25–280): the anchor swing lands with its
 *   centre at x 265–340. A running jump off A1's lip comes down at x ≥ 419,
 *   on the roof's spikes.
 * - **Crystal seals the shafts.** A crystal mass fills the space under A1
 *   (else a jump over A1's spikes curled under it down to A3), and a
 *   spiked crystal roof (x 400–600, y 480) covers the chute (else a jump
 *   off A1 fell onto C1 or C2 and skipped SL). The chute's mouth is a
 *   60 px slot between A2 and the roof, right over C1.
 * - **The chute floor is a spiked crystal shelf at y 840, x 25–700** (doc
 *   y 1080, x 25–760). At 1080 it lay across the Heart, 40 px under A3:
 *   echo 1's walk-off landed on it. At 840 it's above A3 and clear of
 *   A3's leaps, with a 60 px slot (x 700–760) for the walk-off from C2 to
 *   A3; a fall through that slot lands over 120 px short of E.
 * - **A3 is a crystal pillar** (doc stone): a stone face beside the fall
 *   line took an Anchor Arrow from a falling runner, a swing to E alone.
 * - **E is x 25–150** (doc 25–180): a coyote running leap off A3 came
 *   down with its left edge at x 172–176. It now hits E's face; the jump
 *   off echo 1's head lands at x ≈ 129.
 * - lc-2 is at x 140 (doc 300), so its 200 px light reaches A2's spikes.
 *   Segment B's spawn is x 846 on A3, by the beacon (not in the doc).
 * - Echo 1's recording ends mid-fall at tick 123, five ticks after it
 *   freezes: while you record it you're immune to static and fall on.
 * - Left out: the shepherd mural, the "smooth crystal" hook art (the
 *   spark is code-drawn) and the chalk mark of how short a leap fell.
 */
export const STAGE_106: LevelDef = {
  id: 'geode-drop',
  dayLabel: 'Lv 106 • Caverns',
  title: 'Geode Drop',
  subtitle: 'Stone holds a hook. Crystal does not. Static holds anything.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 960,
  height: 2160,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 26000,
  parMoves: 28,
  // No paradox snags (`corruption` unset): the stall step is the lesson,
  // and no echo on the route drifts off its recording (the run plays the
  // same with snags on).
  echoVault: true,
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true, tempered: true },
  spawn: spawnOn(60, 160),
  segments: [
    {
      id: 'rim-shafts',
      title: 'The Rim Shafts',
      spawn: spawnOn(60, 160),
      maxClones: 2,
      beacon: { x: 880, y: 1040 },
    },
    {
      id: 'heart',
      title: 'The Heart',
      spawn: spawnOn(846, 1040),
      maxClones: 2,
    },
  ],
  platforms: [
    crystal('gd-wall-w', 0, 0, 25, 2160),
    crystal('gd-wall-e', 935, 0, 25, 2160),
    // Segment A: the rim, the lintel, the two shafts and the chute.
    stone('gd-t', 25, 160, 355, 40),
    stone('gd-sl', 600, 84, 80, 20),
    stone('gd-a1', 600, 320, 335, 40),
    crystal('gd-a1-mass', 600, 360, 335, 340),
    stone('gd-a2', 25, 480, 315, 40),
    crystal('gd-roof', 400, 480, 200, 40),
    {
      id: 'gd-c1',
      x: 340,
      y: 620,
      width: 100,
      height: 24,
      style: 'ledge',
      crumble: true,
    },
    {
      id: 'gd-c2',
      x: 540,
      y: 760,
      width: 100,
      height: 24,
      style: 'ledge',
      crumble: true,
    },
    crystal('gd-shelf', 25, 840, 675, 40),
    // A3 (the beacon) and the Heart.
    crystal('gd-a3', 760, 1040, 175, 1120),
    stone('gd-e', 25, 1960, 125, 200),
    crystal('gd-floor', 150, 2120, 610, 40),
  ],
  spikes: [
    { id: 'gd-sp-a1', x: 600, y: 320, width: 76, orientation: 'up' },
    { id: 'gd-sp-a2', x: 25, y: 480, width: 75, orientation: 'up' },
    { id: 'gd-sp-roof', x: 400, y: 480, width: 200, orientation: 'up' },
    { id: 'gd-sp-shelf', x: 25, y: 840, width: 675, orientation: 'up' },
    { id: 'gd-sp-heart', x: 150, y: 2120, width: 610, orientation: 'up' },
  ],
  rings: [{ id: 'rg-1', x: 470, y: 40 }],
  lanterns: [
    { id: 'lc-1', x: 700, y: 141 },
    { id: 'lc-2', x: 140, y: 301 },
    { id: 'lc-3', x: 500, y: 461 },
    { id: 'lc-4', x: 700, y: 1021 },
  ],
  gloom: [{ x: 0, y: 180, w: 960, h: 1980 }],
  riftFields: [
    {
      id: 'rf-heart',
      rect: { x: 200, y: 1100, w: 440, h: 800 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 640, y: 1100 },
    },
  ],
  switches: [],
  lasers: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 640, y: 66 },
  exit: {
    x: 60,
    y: 1960,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Pump the ring to the top and let go on the rise. Anchors bite stone, never crystal.',
    'Walk off the lip: static freezes your echo mid-fall. Walk off again on its line.',
    'Crystal is smooth: your hook skids off it and Anchor Arrows snap.',
  ],
};

/** Segment A, the runner alone: two swings and the chute. */
const SEGMENT_A: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [],
  finalPlayer: [
    // Light lc-1 from the rim (A1's spikes show), then rg-1 from T's lip.
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 369 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 4 },
    { kind: 'waitForChain', until: 'swinging' },
    { kind: 'pump', times: 3, dir: 1 },
    { kind: 'waitForSwing', dir: 1, angleDeg: 20 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 40 },
    // On A1 past its spikes: light lc-2 (A2 and its spikes show).
    { kind: 'face', dir: -1 },
    { kind: 'fire', arrow: 'resonance' },
    // An Anchor Arrow 45° into SL's stone underside, and the swing west.
    { kind: 'runTo', x: 812 },
    { kind: 'face', dir: -1 },
    { kind: 'fire', arrow: 'anchor', up: true },
    { kind: 'wait', ticks: 26 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'waitForChain', until: 'swinging' },
    { kind: 'pump', times: 3, dir: -1 },
    { kind: 'waitForSwing', dir: -1, angleDeg: 30 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 45 },
    // On A2: light lc-3, then down the chute: C1, C2, A3 and the beacon.
    { kind: 'runTo', x: 290 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', arrow: 'resonance' },
    { kind: 'runTo', x: 420 },
    { kind: 'runTo', x: 600 },
    { kind: 'runTo', x: 880 },
  ],
};

/** Segment B: echo 1 walks off A3 and freezes mid-fall; you follow it. */
const SEGMENT_B: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [
    {
      roleLabel: 'Walks off A3 and stalls mid-fall in the static: a step',
      actions: [
        { kind: 'face', dir: -1 },
        { kind: 'wait', ticks: 2 },
        { kind: 'walk', dir: -1, ticks: 120 },
      ],
    },
  ],
  finalPlayer: [
    // Light lc-4 (the field and its node show), then echo 1's walk-off.
    { kind: 'face', dir: -1 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 20 },
    { kind: 'walk', dir: -1, ticks: 100 },
    // Onto its frozen head, and a running jump west onto E.
    { kind: 'jumpTo', x: 80 },
    { kind: 'runTo', x: 60 },
  ],
};

export const STAGE_106_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [SEGMENT_A, SEGMENT_B],
};
