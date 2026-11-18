import { TWINSWAP_JESTERS } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The stage floor (top y), the boxes' tops and the galleries'. */
const FLOOR = 440;
const BOX = 280;

/**
 * Stage 114 · The Twinswap Jesters (plans/campaign/stages/stage_114.md),
 * the Frozen Spire's ice theatre. Rules: `jesters.ts` (tosses, twin swaps,
 * trades, dodges, the coordinated strike, the tether fumble, the
 * chandelier, the jump rope and the Bind tangle); binds: `bind.ts`.
 *
 * - P1 The Twin Act (1 echo): echo 1 strikes Tick from the left gallery
 *   with you on the right, ties his ankle at post-l in the swap telegraph
 *   and strikes him again in the fumble while you strike Tock from the
 *   right box.
 * - P2 Switcheroo (2 echoes): echo 1 is the decoy: the nearest body when
 *   Tick first points, it's traded onto his box (and stalls) and plants him
 *   on the floor by the left gallery. Echo 2 strikes Tock from the right
 *   gallery with your level shot at Tick, then baits Tock onto the gold
 *   star; you cut the chandelier from the left gallery.
 * - P3 Jump the Rope (2 echoes): all three of you hop the rope. Echo 2
 *   strikes Tick from the left gallery with you on the right; echo 1 Binds
 *   the twins from the floor between them and is wrapped up in the tangle;
 *   echo 2 and you shoot the heap's masks from either side.
 *
 * Changes from the doc (the owner's rules and cheese):
 * - **Trades take the nearest body, you included** (doc: the nearest
 *   echo; "the runner is never swapped"): the same rule for every body, so
 *   recording matches replay. A traded body is lost to the act: an echo
 *   stalls 60 ticks later (the doc's snag), you lose the attempt.
 * - **P2 opens on its trade** (the doc's cycle entered at c150): every
 *   trade consumes a body, so the first one needs a decoy echo; otherwise
 *   one echo struck, baited and was done.
 * - **P1 opens at c146**: from the spawn nobody reaches the right gallery
 *   before the doc's first exposure (pt 126–197).
 * - **The tangle wraps up its binder** (and anyone standing between the
 *   twins): held fast until the link snaps. And the heap's masks need
 *   their partner within 18 ticks (doc 30): with the bow's 30-tick reload
 *   one body could double-tap the 44 px-apart heap masks 29 ticks apart.
 *   Without both, one echo struck, Bound and shot the heap.
 * - Contact doesn't shove (a 150 px floor jester would wall the stage).
 * - The exit stands on the right box (1320, 280).
 */
export const STAGE_114: LevelDef = {
  id: 'twinswap-jesters',
  dayLabel: 'Lv 114 • Frozen Spire',
  title: 'The Twinswap Jesters',
  subtitle: 'They never walk. They only trade places.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1440,
  maxClones: 2,
  parAttempts: 12,
  parTimeMs: 36000,
  parMoves: 60,
  echoVault: true,
  corruption: true,
  teaches: ['swap', 'coordinated-strike'],
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  boss: { boss: TWINSWAP_JESTERS, x: 180, y: BOX, height: 150 },
  spawn: spawnOn(46, FLOOR),
  segments: [
    {
      id: 'p1',
      title: 'The Twin Act',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
    { id: 'p2', title: 'Switcheroo', spawn: spawnOn(46, FLOOR), maxClones: 2 },
    {
      id: 'p3',
      title: 'Jump the Rope',
      spawn: spawnOn(46, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ft-wall-l', 0, 0, 20),
    block('ft-wall-r', 1420, 0, 20),
    block('ft-floor', 20, FLOOR, 1400),
    block('ft-box-l', 80, BOX, 200, 40),
    block('ft-box-r', 1160, BOX, 200, 40),
    ledge('ft-gal-l', 320, 360, 160),
    ledge('ft-gal-r', 960, 360, 160),
  ],
  posts: [
    { id: 'post-l', x: 260, y: BOX },
    { id: 'post-r', x: 1180, y: BOX },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    // The icicle chandelier over the gold star (P2 only): any arrow cuts
    // its rope.
    {
      id: 'ft-chandelier',
      x: 690,
      y: 140,
      size: 60,
      hangFrom: { x: 720, y: 0 },
    },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 1320,
    y: BOX,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A lone hit only makes them laugh: hit both masks inside half a second. Tie an ankle to a post while they wind up a swap and they fumble.',
    'Each turn a jester trades places with the nearest body, and a body traded away is lost. Give him an echo, then bait the other onto the gold star and drop the chandelier.',
    'Jump their rope, or stay off the floor while it turns. Bind one ankle to the other and they tangle into a heap: hit both masks.',
  ],
  jesters: [
    {
      rule: 'Hit both masks inside half a second while they’re open after a toss. Tie an ankle to its box’s post while they wind up a swap: the swap fails and they fumble, masks open.',
      act: 'twin',
      marks: [
        { x: 180, y: BOX },
        { x: 1260, y: BOX },
      ],
      offset: 146,
      breakBy: 'tether',
    },
    {
      rule: 'Each turn one jester trades places with the nearest body: an echo traded away stalls, and you lose the attempt. Bait one onto the gold star, then cut the chandelier.',
      act: 'switcheroo',
      marks: [
        { x: 180, y: BOX },
        { x: 1260, y: BOX },
      ],
      offset: 150,
      breakBy: 'chandelier',
      chandelier: 'ft-chandelier',
      layer: ['ft-chandelier'],
    },
    {
      rule: 'Down on the stage they jump rope with their chain: jump it or stay off the floor between them. Bind their ankles together and they tangle into a heap.',
      act: 'rope',
      marks: [
        { x: 560, y: FLOOR },
        { x: 880, y: FLOOR },
      ],
      breakBy: 'bind',
    },
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

export const STAGE_114_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 The Twin Act.
    {
      clones: [
        {
          roleLabel:
            'Strikes Tick from the gallery, ties his ankle, strikes again',
          actions: [
            wait(140),
            { kind: 'runTo', x: 330 },
            { kind: 'jumpTo', x: 353 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForJesters', until: 'exposed', maxTicks: 300 },
            { kind: 'fire', up: true },
            { kind: 'jumpTo', x: 263 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForJesters', until: 'hookable', maxTicks: 400 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'waitForJesters', until: 'fumble', maxTicks: 120 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 930 },
        { kind: 'jumpTo', x: 1087 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForJesters', until: 'exposed', maxTicks: 400 },
        { kind: 'fire', up: true },
        { kind: 'jumpTo', x: 1167 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForJesters', until: 'fumble', maxTicks: 400 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ],
    },
    // P2 Switcheroo.
    {
      clones: [
        {
          roleLabel: 'Draws Tick’s first trade and plants him by the gallery',
          actions: [{ kind: 'runTo', x: 300 }, wait(200)],
        },
        {
          roleLabel: 'Strikes Tock’s mask, then baits him onto the gold star',
          actions: [
            { kind: 'runTo', x: 930 },
            { kind: 'jumpTo', x: 1087 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForJesters', until: 'exposed', maxTicks: 400 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 720 },
            { kind: 'wait', ticks: 200 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 340 },
        { kind: 'jumpTo', x: 400 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForJesters', until: 'exposed', maxTicks: 400 },
        { kind: 'fire' },
        { kind: 'runTo', x: 462 },
        { kind: 'face', dir: 1 },
        wait(436),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 120 },
      ],
    },
    // P3 Jump the Rope.
    {
      clones: [
        {
          roleLabel: 'Jumps the rope, then Binds the twins (and is wrapped up)',
          actions: [
            { kind: 'runTo', x: 600 },
            { kind: 'jumpTo', x: 640 },
            wait(205),
            { kind: 'jump' },
            wait(277),
            { kind: 'jump' },
            wait(345),
            { kind: 'runTo', x: 700 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForJesters', until: 'hookable', maxTicks: 200 },
            { kind: 'chain', action: 'fire' },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'bind' },
            { kind: 'wait', ticks: 20 },
          ],
        },
        {
          roleLabel:
            'Strikes Tick from the gallery, then the heap from the left',
          actions: [
            { kind: 'runTo', x: 580 },
            { kind: 'jumpTo', x: 600 },
            wait(205),
            { kind: 'jump' },
            wait(277),
            { kind: 'jump' },
            { kind: 'runTo', x: 500 },
            { kind: 'jumpTo', x: 470 },
            { kind: 'face', dir: 1 },
            wait(433),
            { kind: 'fire' },
            { kind: 'waitForJesters', until: 'heap', maxTicks: 200 },
            { kind: 'runTo', x: 530 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 608 },
        { kind: 'jumpTo', x: 700 },
        wait(205),
        { kind: 'jump' },
        wait(277),
        { kind: 'jump' },
        { kind: 'runTo', x: 930 },
        { kind: 'jumpTo', x: 975 },
        { kind: 'face', dir: -1 },
        wait(428),
        { kind: 'fire' },
        { kind: 'waitForJesters', until: 'heap', maxTicks: 300 },
        { kind: 'runTo', x: 790 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 940 },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'jumpTo', x: 1250 },
        { kind: 'runTo', x: 1330 },
      ],
    },
  ],
};
