import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 45 · Iron Weights (plans/campaign/stages/stage_045.md). The
 * Belfry's anchor yard: belt X runs into a chute and drags anyone off weigh
 * plate P-a, which holds the yard gate G1. Hook iron crate IC-A from the
 * plate and just hold (don't reel): one chain can't move iron, so it
 * anchors you on the plate. Past the gate, the bell-weight IC-B sits on
 * P-bad and keeps bridge B3 retracted. Alone it won't come (braced on the
 * brace plate the chain just goes taut; off it you're hauled into the pit),
 * but an echo reeling it from the brace plus you reeling beside it is
 * strength 2: the weight slides off the plate, the bridge grinds out.
 *
 * Engine pieces: `CrateDef.material: 'iron'` (Medium, weight 2), summed
 * reel strength, `braces`, the Ratchet Grip (`chain.ratchet`), and the
 * two-pusher rule (`ironCrates.ts`): two bodies pushing iron together move
 * it at 120 px/s.
 *
 * Changes from the doc:
 * - Pit 2 is roofed: a bell-frame block (x 1440–1640, y 40–360) leaves
 *   60 px of headroom over B3. The doc's 200 px pit is a running jump
 *   (≈ 245 px with coyote time), and from IC-B's top even more; under the
 *   frame nobody jumps it, so B3 is the lock.
 * - The far floor is only IC-B's cradle (x 1400–1440, doc: 1400–1600):
 *   pit 1 on its left, pit 2 (under the frame) on its right. With room
 *   beside the weight, two bodies could push it off P-bad (two-pusher
 *   rule) or two reelers could pull it from the far side, skipping the
 *   brace. P-bad is a 24 px scale pad under the weight's middle, so you
 *   step off it before you step onto B3.
 * - An 8 px iron lip at the head of belt X (x 460–468): pushed or reeled
 *   onto the belt, IC-A would ride over P-a and hold G1 open for 1.3 s,
 *   long enough for two echoes and you to pass with no anchor.
 * - No gold fragment; the crawl, IC-G and R-back are built (the secret
 *   haul across the slag gap and back works).
 */
export const STAGE_045: LevelDef = {
  id: 'iron-weights',
  dayLabel: 'Lv 45 • Belfry',
  title: 'Iron Weights',
  subtitle: 'Iron is an anchor for one chain and cargo for two.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 12000,
  parMoves: 18,
  echoVault: false,
  teaches: ['iron-crate', 'combined-strength', 'brace-plate'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(340, 420),
  platforms: [
    // Screen 1: the secret crawl, the spawn floor, belt X and the chute.
    block('crawl-floor', 25, 420, 155),
    block('crawl-ceiling', 25, 300, 275, 60),
    block('spawn-floor', 300, 420, 160),
    block('belt-lip', 460, 412, 8, 8),
    block('belt-x-body', 460, 420, 380),
    // Screen 2: the yard gate, the brace, the bell-weight's cradle, the
    // roofed bridge pit and the exit floor.
    block('floor-mid', 920, 420, 320),
    block('lintel', 1000, 40, 20, 260),
    {
      id: 'gate-1',
      x: 1000,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-a',
      behavior: 'retract',
    },
    block('cradle', 1400, 420, 40),
    block('bell-frame', 1440, 40, 200, 320),
    {
      id: 'b3',
      x: 1440,
      y: 420,
      width: 200,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p-bad',
      behavior: 'retract',
    },
    block('exit-floor', 1640, 420, 255),
  ],
  switches: [
    {
      id: 'p-a',
      x: 560,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Weigh plate',
      wirePoints: [
        { x: 600, y: 420 },
        { x: 600, y: 470 },
        { x: 1010, y: 470 },
        { x: 1010, y: 420 },
      ],
    },
    {
      id: 'p-bad',
      x: 1408,
      y: 420,
      width: 24,
      color: 'amber',
      label: 'Bell scale',
      wirePoints: [
        { x: 1420, y: 420 },
        { x: 1420, y: 470 },
        { x: 1540, y: 470 },
        { x: 1540, y: 440 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ic-g', x: 70, y: 380, size: 40, material: 'iron' },
    { id: 'ic-a', x: 420, y: 380, size: 40, material: 'iron' },
    {
      id: 'ic-b',
      x: 1400,
      y: 380,
      size: 40,
      material: 'iron',
      skin: 'bell-weight',
    },
  ],
  sentinels: [],
  key: null,
  rings: [{ id: 'r-back', x: 352, y: 398, mount: 'wall' }],
  braces: [{ id: 'brace-1', x: 1160, y: 420, width: 80 }],
  conveyors: [{ id: 'belt-x', x: 468, y: 420, width: 372, speed: 60 }],
  goldFragment: { x: 150, y: 400 },
  exit: {
    x: 1820,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Iron won’t come to one chain. Hook it from the weigh plate and just hold: the belt can’t drag you off.',
    'Reel the bell-weight from the brace plate: it won’t haul you into the pit.',
    'Two chains reeling at once drag iron. Join your echo’s reel from the brace.',
  ],
};

export const STAGE_045_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Anchors on the weigh plate with a chain to IC-A (holds G1)',
      actions: [
        { kind: 'jumpTo', x: 490 },
        { kind: 'runTo', x: 596 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Braced on the brace plate, reels the bell-weight',
      actions: [
        { kind: 'jumpTo', x: 490 },
        { kind: 'runTo', x: 826 },
        { kind: 'jumpTo', x: 950 },
        { kind: 'runTo', x: 1226 },
        { kind: 'chain', action: 'fire' },
        { kind: 'waitUntil', tick: 270 },
        { kind: 'chain', action: 'reel', ticks: 120 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'jumpTo', x: 490 },
    { kind: 'runTo', x: 826 },
    { kind: 'jumpTo', x: 950 },
    { kind: 'runTo', x: 1222 },
    { kind: 'chain', action: 'fire' },
    { kind: 'waitUntil', tick: 290 },
    { kind: 'chain', action: 'reel', ticks: 8 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 1420 },
    { kind: 'runTo', x: 1854, maxTicks: 200 },
    { kind: 'wait', ticks: 20 },
  ],
};
