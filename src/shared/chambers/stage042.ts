import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 42 · Mite Wrangling (plans/campaign/stages/stage_042.md). Enemies are
 * cargo. Screen 1: reel the two flue mites over the spike trench and let go
 * (they die in the spikes); stand on post M's base, reel the pen mite m3 onto
 * P1 (it lands dazed) and tie: tethered, it holds P1 and gate G1 for the 6 s
 * until it chews free, and all three of you must pass G1 inside them.
 * Screen 2: stun the sentinel at the near end of its patrol (asleep it is
 * Light), hook its collar from the lip and reel it off the bridge into the
 * pit. The exit needs P-b and P-c held at once: those are the two echoes, so
 * the gate is the mite's job.
 *
 * Echo 1 clears the flue, tethers m3 and holds P-c. Echo 2 slips through G1
 * behind it, drops the sentinel and holds P-b. You follow both through G1,
 * cross the bridge and walk out.
 *
 * Engine pieces (`enemyChain.ts`): sentinels as Medium chain targets
 * (stun-then-reel), dragged off ledges into pits, generic tethers with escape
 * timers, mites destroyed in spikes, `SwitchDef.enemyWeight`.
 *
 * Changes from the doc:
 * - Roles follow the doc's "swap roles" alternative: echo 2, not echo 1,
 *   drops the sentinel. One chain per actor: echo 1's chain stays tied at
 *   post M until m3 chews free (6 s) and then reforges (3 s), so it can't
 *   hook the sentinel 3 s after the tie.
 * - The flue's ceiling is 41 px over its floor (doc 60) and covers x 440–600
 *   (doc 400–640). With any hop of 4 px or more you snap onto a mite's back
 *   (a falling body lands on a ledge up to 12 px below its feet) and step off
 *   behind it, past the mite. The open 40 px at each end are the landing pad
 *   from the trench and room to hop the 20 px step (a hop is 3 px in there).
 * - Engine posts aren't solid: post M stands on a 16 × 20 px stone base that
 *   stops mites. You stand on the base to throw and tie (from the floor beside
 *   a post the hook bites the post's own knot); 20 px so you don't press P1
 *   from up there. m3 is reeled in to 30 px from your hand and drops onto P1
 *   dazed beside the base, rather than "against the post"; the tie is ~30 px
 *   (doc 27).
 * - P1 counts only a restrained (stunned or tethered) mite and P-b/P-c count
 *   no enemy (`enemyWeight`), as the doc states. A freed m3 otherwise paces
 *   over P1 most of the time (G1 flickers open for good), and a sentinel
 *   stunned over P-b held it while one echo held P-c.
 * - m1 starts heading west (doc: east), so the flue is clear at 2.5 s (doc
 *   4 s) and nobody idles 5 s at the start. The sentinel starts at x 1400
 *   (doc 1430) so its near end meets echo 2 at the lip. The run is ≈ 12 s
 *   (doc ≈ 18 s).
 * - Left out (no engine support): the gilded mite and its gold fragment (the
 *   plinth stays), patrol guide lines, the kennel and Gaoler scenery.
 * - Known alternative: echo 2 can instead stun the sentinel, stand on P-b and
 *   re-stun it as it wakes while you sprint past it to the exit; it eats
 *   echo 2 just after you escape. Tight, but no layout on the doc's bridge
 *   rules it out.
 */
export const STAGE_042: LevelDef = {
  id: 'mite-wrangling',
  dayLabel: 'Lv 42 • Foundry',
  title: 'Mite Wrangling',
  subtitle: 'Enemies are cargo. Drag them, tie them, drop them.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 18000,
  parMoves: 24,
  echoVault: false,
  teaches: ['chain-enemy-pull', 'enemy-weight', 'stun-then-reel'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  spawn: spawnOn(160, 420),
  platforms: [
    // Screen 1: the mite flue and the pen gate.
    block('floor-a', 25, 420, 255),
    block('plinth', 25, 400, 100, 20),
    block('trench-floor', 280, 460, 120),
    block('flue-floor', 400, 420, 240),
    block('flue-ceiling', 440, 300, 160, 79),
    block('floor-b', 640, 400, 320),
    // Post M's iron base: mites can't pass it; stand on it to throw and tie.
    block('post-m-base', 700, 380, 16, 20),
    block('pen', 840, 380, 60, 20),
    block('lintel', 900, 40, 20, 220),
    {
      id: 'gate-1',
      x: 900,
      y: 260,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-1',
      behavior: 'retract',
    },
    // Screen 2: the kennel bridge.
    block('near-floor', 960, 400, 80),
    ledge('lip', 1040, 400, 80),
    block('bridge', 1280, 424, 320, 30),
    block('far-floor', 1600, 424, 295),
  ],
  switches: [
    {
      id: 'p-1',
      x: 716,
      y: 400,
      width: 80,
      color: 'amber',
      label: 'Pen plate',
      enemyWeight: 'restrained',
      wirePoints: [
        { x: 756, y: 400 },
        { x: 756, y: 430 },
        { x: 910, y: 430 },
        { x: 910, y: 380 },
      ],
    },
    {
      id: 'p-b',
      x: 1400,
      y: 424,
      width: 80,
      color: 'amber',
      label: 'Bridge plate',
      enemyWeight: 'none',
      wirePoints: [
        { x: 1440, y: 424 },
        { x: 1440, y: 440 },
        { x: 1834, y: 440 },
        { x: 1834, y: 424 },
      ],
    },
    {
      id: 'p-c',
      x: 980,
      y: 400,
      width: 60,
      color: 'amber',
      label: 'Near plate',
      enemyWeight: 'none',
      wirePoints: [
        { x: 1010, y: 400 },
        { x: 1010, y: 240 },
        { x: 1834, y: 240 },
        { x: 1834, y: 338 },
      ],
    },
  ],
  lasers: [],
  spikes: [{ id: 't1', x: 280, y: 460, width: 120, orientation: 'up' }],
  crates: [],
  sentinels: [
    { id: 's', x: 1400, y: 398, minX: 1290, maxX: 1580, speed: 80, radius: 22 },
  ],
  key: null,
  mites: [
    { id: 'm1', x: 450, y: 420, dir: -1 },
    { id: 'm2', x: 580, y: 420, dir: -1 },
    { id: 'm3', x: 870, y: 380, dir: -1 },
    { id: 'gm', x: 75, y: 400, dir: 1, gilded: true },
  ],
  posts: [{ id: 'post-m', x: 708, y: 400 }],
  goldFragment: { x: 75, y: 384, carriedByMiteId: 'gm' },
  exit: {
    x: 1834,
    y: 424,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-b', 'p-c'],
    requiredSentinelGoneIds: ['s'],
    requiresKey: false,
  },
  hints: [
    'Reel a flue mite over the trench, then let go: the spikes do the rest.',
    'Stand on the post’s base, reel the pen mite onto the plate and tap: tied.',
    'Both echoes end on plates. The gate is the mite’s job: 6 s for all three.',
    'A sentinel is too heavy until it’s stunned. Shoot, hook, reel it off.',
  ],
};

export const STAGE_042_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Clears the flue, tethers the pen mite, holds the near plate',
      actions: [
        // Reel each flue mite over the trench and let go over the spikes.
        { kind: 'runTo', x: 288 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForChain', until: 'stowed' },
        { kind: 'waitForMite', id: 'm2', x: 480, dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForChain', until: 'stowed' },
        // Through the flue, up onto post M's base.
        { kind: 'jumpTo', x: 420, holdJumpTicks: 6 },
        { kind: 'runTo', x: 626 },
        { kind: 'jumpTo', x: 680, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 708, holdJumpTicks: 8 },
        // Reel the pen mite onto P1 (it lands dazed) and tie at the post.
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'tie' },
        // Over it, through G1, onto the near plate.
        { kind: 'jumpTo', x: 812 },
        { kind: 'jumpTo', x: 870 },
        { kind: 'runTo', x: 1010 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel:
        'Slips through the pen gate, drops the sentinel, holds the bridge plate',
      actions: [
        { kind: 'runTo', x: 266 },
        { kind: 'waitForMite', id: 'm2', x: 1920, maxTicks: 400 },
        { kind: 'jumpTo', x: 420, holdJumpTicks: 6 },
        { kind: 'runTo', x: 626 },
        { kind: 'jumpTo', x: 660, holdJumpTicks: 6 },
        { kind: 'waitForSwitch', switchId: 'p-1', maxTicks: 400 },
        { kind: 'jumpTo', x: 870 },
        { kind: 'runTo', x: 1116 },
        // Stun it at the near end of its patrol, hook its collar, reel.
        { kind: 'face', dir: 1 },
        { kind: 'waitForSentinel', sentinelId: 's', x: 1340, dir: -1 },
        { kind: 'fire' },
        { kind: 'waitForSentinel', sentinelId: 's', asleep: true },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'waitForSentinel', sentinelId: 's', gone: true },
        { kind: 'jumpTo', x: 1320 },
        { kind: 'runTo', x: 1440 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 266 },
    { kind: 'waitForMite', id: 'm2', x: 1920, maxTicks: 400 },
    { kind: 'jumpTo', x: 420, holdJumpTicks: 6 },
    { kind: 'runTo', x: 600 },
    { kind: 'waitForSwitch', switchId: 'p-1', maxTicks: 400 },
    { kind: 'runTo', x: 626 },
    { kind: 'jumpTo', x: 666, holdJumpTicks: 6 },
    { kind: 'jumpTo', x: 870 },
    { kind: 'runTo', x: 1110 },
    { kind: 'waitForSentinel', sentinelId: 's', gone: true },
    { kind: 'jumpTo', x: 1320 },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
    { kind: 'wait', ticks: 20 },
  ],
};
