import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 49 · Bellows & Bombs (plans/campaign/stages/stage_049.md). Fire
 * travels two ways: along a red-hot chain, or inside a clock-bomb. Echo 1
 * drops into the sealed bellows pit and treads P1, so brazier Z1 burns.
 * Echo 2 throws from the pillar top over wheel W1: the chain wraps the
 * wheel and drops to a ring behind the pillar, through Z1's flame and past
 * the drawbridge's hidden rope. Tied at Q1, it glows hot after 1 s and
 * burns the rope; D1 falls. Echo 2 unties, crosses and climbs to the
 * balcony bellows P2 (brazier Z2). You cross, stand at the cracked wall's
 * reel spot and reel barrel B2 back through Z2: lit. Hop it, run clear, and
 * the blast takes cracked wall W2 down.
 *
 * Engine pieces: `pulleys.ts` (a wheel with a Fixed ring load), `fire.ts`
 * (braziers on bellows plates, hot chains that burn ropes, clock-bomb
 * barrels, blasts, breakable walls).
 *
 * Changes from the doc:
 * - Pit 1 is 160 px (x 680–840, doc 200), D1 160 px long (its top at
 *   y 271, doc 220) and its rope runs from the pillar's face at y 280
 *   (doc 220). With the doc's rope at y 220–231, you can hang from W1
 *   under the wheel (hand ≈ y 228) and cut it with a level arrow: one echo
 *   less. Hanging, your hand never gets below y ≈ 237 now; the far segment
 *   still crosses the rope at (700, 279). The doc's leap of faith (an echo
 *   falling past the rope, shooting) still works.
 * - A gatehouse wall stands over the far bank (x 840–860, down to y 378):
 *   from the pillar top a running jump clears a 200 px pit (≈ 270 px of
 *   carry falling 196 px). Under it you only walk, off the bridge.
 * - Q1 at x 634 (doc 620): a tie reaches 24 px from the hand, and the doc's
 *   post is 34 px from its throw spot (hand x 654).
 * - P1 and P2 are bellows pedals (`SwitchDef.bellows`): only a body
 *   treading one works it, not a barrel resting on it. Otherwise you can
 *   hook B2 from the east and drag it behind you over W-s onto the balcony
 *   (a Light crate follows a holder who walks away): it holds P2, Z2 burns,
 *   and you light the spare with one echo. The doc's own words: the
 *   braziers burn "while someone works the bellows".
 * - The step and bellows balcony are 160 px west (balcony x 1000–1120,
 *   doc 1160–1280), so P2 is out of a chain's reach of Z2. From the doc's
 *   P2 a chain reaches a barrel in Z2's flame (≈ 100–190 px), so you could
 *   tread the bellows and drag one through the flame yourself (worked out
 *   from the geometry, not scripted).
 * - A brazier lights a barrel only as it passes through the flame (moving),
 *   as the doc words it. Otherwise you park B2 cold in Z2's flame zone,
 *   tread P2 yourself (it would light where it sits), clear the spare out
 *   of the way and push B2 on to W2 well inside its 3 s fuse: one echo
 *   again. Bellows pedals also count only a body standing on them, not one
 *   jumping past.
 * - The cache behind W-s and its gold fragment are left out (no gold
 *   fragments in the engine); W-s and the spare barrel are still there.
 */
export const STAGE_049: LevelDef = {
  id: 'bellows-and-bombs',
  dayLabel: 'Lv 49 • Belfry',
  title: 'Bellows & Bombs',
  subtitle: 'Carry the fire. Inside a bomb, or along your chain.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 15000,
  parMoves: 24,
  echoVault: false,
  teaches: ['clock-bomb', 'breakable-wall', 'brazier', 'hot-chain'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(380, 260),
  platforms: [
    block('bb-ceiling', 25, 0, 1870, 40),
    // Screen 1: the walkway over the bellows pit, the pillar rig, pit 1.
    block('bb-u-left', 25, 260, 95, 20),
    block('bb-u-right', 160, 260, 400, 20),
    block('bb-pit-floor', 25, 420, 275),
    block('bb-pit-wall-r', 300, 280, 20),
    block('bb-furnace-floor', 320, 420, 280),
    block('bb-pillar', 600, 224, 80),
    block('bb-gatehouse', 840, 40, 20, 338),
    // Screen 2: the forge corridor, the bellows balcony, the cracked wall.
    block('bb-corridor', 840, 420, 1055),
    ledge('bb-step', 960, 340, 40),
    block('bb-balcony', 1000, 300, 120, 20),
    // The cache nook (x 1180–1260) behind W-s: walled and roofed, so only
    // a bomb at W-s opens it (the corridor otherwise walks straight over
    // the fragment and the ink).
    block('bb-cache-wall', 1160, 360, 20, 60),
    block('bb-cache-roof', 1180, 360, 80, 20),
    block('bb-lintel', 1540, 40, 40, 240),
  ],
  switches: [
    {
      id: 'p-1',
      x: 200,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Pit bellows',
      bellows: true,
      wirePoints: [
        { x: 240, y: 430 },
        { x: 240, y: 470 },
        { x: 640, y: 470 },
        { x: 640, y: 120 },
        { x: 696, y: 120 },
        { x: 696, y: 150 },
      ],
    },
    {
      id: 'p-2',
      x: 1040,
      y: 300,
      width: 80,
      color: 'amber',
      label: 'Balcony bellows',
      bellows: true,
      wirePoints: [
        { x: 1080, y: 300 },
        { x: 1080, y: 330 },
        { x: 1420, y: 330 },
        { x: 1420, y: 370 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  drawbridges: [
    {
      id: 'd1',
      hingeX: 840,
      y: 420,
      length: 160,
      side: -1,
      anchor: { x: 680, y: 280 },
    },
  ],
  posts: [{ id: 'q1', x: 634, y: 224 }],
  pulleys: [
    {
      id: 'w1',
      x: 700,
      y: 170,
      load: { kind: 'ring', ring: { x: 700, y: 300 } },
    },
  ],
  braziers: [
    { id: 'z1', x: 676, y: 150, w: 40, h: 40, switchId: 'p-1' },
    { id: 'z2', x: 1400, y: 370, w: 40, h: 40, switchId: 'p-2' },
  ],
  bombs: [
    { id: 'b-s', x: 1300, y: 380 },
    { id: 'b2', x: 1340, y: 380 },
  ],
  breakables: [
    { id: 'w-s', x: 1260, y: 360, w: 40, h: 60 },
    { id: 'w2', x: 1540, y: 280, w: 40, h: 140 },
  ],
  goldFragment: { x: 1230, y: 396 },
  inkCaches: [{ id: 'ink-49', x: 1200, y: 396, amount: 25 }],
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The braziers only burn while someone treads their bellows.',
    'Run your chain over the wheel and through the flame, then tie it: a hot chain burns rope.',
    'Reel the barrel back through the lit brazier, hop it, and run clear of the blast.',
  ],
};

export const STAGE_049_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drops into the bellows pit and treads P1 (brazier Z1)',
      actions: [
        { kind: 'runTo', x: 140 },
        { kind: 'runTo', x: 240 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel:
        'Runs a hot chain over W1 to burn the rope, then treads P2 (brazier Z2)',
      actions: [
        { kind: 'runTo', x: 550 },
        { kind: 'jumpTo', x: 654 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'waitForDrawbridge', id: 'd1' },
        { kind: 'chain', action: 'untie' },
        { kind: 'runTo', x: 720 },
        { kind: 'runTo', x: 950 },
        { kind: 'jumpTo', x: 980 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 550 },
    { kind: 'jumpTo', x: 654 },
    { kind: 'waitForDrawbridge', id: 'd1' },
    { kind: 'runTo', x: 720 },
    { kind: 'runTo', x: 1140 },
    { kind: 'jumpTo', x: 1280 },
    { kind: 'runTo', x: 1526 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 24 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 1420 },
    { kind: 'runTo', x: 1370 },
    { kind: 'waitForBreakable', id: 'w2' },
    { kind: 'runTo', x: 1834, maxTicks: 200 },
    { kind: 'wait', ticks: 20 },
  ],
};
