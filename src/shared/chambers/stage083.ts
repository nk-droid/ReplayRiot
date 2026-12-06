import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A hanging timber spar (wood: Anchor Arrows bite it). */
const spar = (id: string, x: number, y: number): PlatformDef => ({
  id,
  x,
  y,
  width: 100,
  height: 20,
  style: 'stone',
  material: 'wood',
});

/**
 * Stage 83 · Anchor Arrow (plans/campaign/stages/stage_083.md). An Anchor
 * Arrow bites wood or stone and is a chain ring for 6 s (`anchorArrow.ts`).
 * Every actor carries two; the crossing needs four rings (R0 over the
 * teaching channel, then S1, S2, S3 over the harbor), so the runner
 * borrows two, shot by echoes from the harbor bed: arrows fly through
 * water.
 *
 * - Echo 1 shoots R0 into Y0 from the road's edge and swings onto the
 *   pier, walks off its end into the harbor, along the bed to the near
 *   rowboat (x 984), and shoots 45° up through the surface: S2 bites Y2
 *   at tick 359.
 * - Echo 2 does the same to the far rowboat (x 1330, under the dolphin's
 *   cap): S3 bites Y3 at 453.
 * - You swing your own R0, shoot S1 from the pier's end and swing onto
 *   dolphin D, then hook echo 1's S2 (reel a moment to clear D, pump,
 *   release) onto pile P, echo 2's S3 onto the exit wall, and out. You
 *   wait about 10 ticks at each mark for the echo's ring.
 * - Gold (the doc's convoy): echo 1 as above; echo 2 swings on echo 1's
 *   R0, shoots S1 itself, swings echo 1's S2, shoots S3 from P and ends on
 *   the wall under the crane jib; you trail it through all four rings
 *   spending nothing, land on its head, jump through the jib (one-way) for
 *   the fragment and step off to the door (`anchorArrow.test.ts`).
 *
 * Changes from the doc:
 * - **Gaps are 260 (channel) and 270 (harbor), not 240/220.** A running
 *   jump with coyote time crosses 244 px level and 252 onto a floor 20 px
 *   lower, so the doc's 220 px harbor gaps were jumpable with no rings at
 *   all. Pier 620–900, D 1170–1230, P 1500–1560, wall 1830–1920.
 * - **Marks sit at the edges you swing from.** From the doc's ◇0 (40 px
 *   back from the road's edge) the swing scrapes the road. ◇0 and ◇1 are
 *   at the road's and pier's ends. ◇2 and ◇3 stay near D's and P's left
 *   edges (the rowboats' 45° lines must clear their corners), so those two
 *   swings haul 6 ticks up off D and P before the pump.
 * - **Spars Y0, Y2, Y3 hang 20 px higher** (undersides 140, 160, 180;
 *   hooks ≈ 199 px, doc 171): the 171 px swings don't carry 270 px gaps.
 *   Y1 keeps the doc's 171 (lands mid-D).
 * - **D and P are caps (40 px deep) over open water**, not piles to the
 *   bed: echo 2 walks the bed under D to its rowboat. In the doc D stood
 *   on the bed between the two rowboats and blocked that walk.
 * - **The awning is the harbor-master's office**: stone from the top of
 *   the world down to y 140 (160 px over the pier, as the doc's awning),
 *   x 620–1080, over the pier and spar Y1, which hangs from its eaves. No
 *   Echo Vault launches from under it: a rider on a jumping echo stops
 *   with its head on the slab (engine rule, `carryCeiling.test.ts`). It
 *   also roofs Y1: with the office ending at the pier's end, a rider
 *   jumping off a rising echo there cleared the slab's edge, landed on
 *   Y1's top and walked off its end onto D. The doc's 10 px awning had a
 *   top to stand on. Vaults from D and P stay possible (the doc accepts
 *   them: the mount spent its own anchors to get there).
 * - The exit is at x 1885 and the jib is x 1800–1850, gold at (1825, 196):
 *   bodies stop 32 px from the world's edge, so the doc's jib was a trap,
 *   and landing on the wall must not end the run before the gold hop. A
 *   jump from the wall's top doesn't reach the gold (apex 39 px short).
 * - Every crossing costs a ring, and you hold two: alone you are stuck on
 *   D. The doc's convoy (Insight 3: follow an echo through its live rings)
 *   clears with one echo: echo 1 as above, you on its R0 and S2 and your
 *   own S1 and S3. The doc accepts it; listed as an open call.
 * - Left out: the harbor-master's chest (grant moment and title card),
 *   painted ◇ marks, the sunken rowboats, spar hanger chains and crane art.
 */
export const STAGE_083: LevelDef = {
  id: 'anchor-arrow',
  dayLabel: 'Lv 83 • Harbor',
  title: 'Anchor Arrow',
  subtitle: 'Make your own rings. They rust in six seconds.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 11000,
  parMoves: 24,
  echoVault: true,
  corruption: true,
  teaches: ['anchor-arrow'],
  rewardUpgradeId: 'anchor-arrow',
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 300),
  platforms: [
    block('aw-road', 25, 300, 335),
    block('aw-bed1', 360, 520, 260),
    block('aw-pier', 620, 300, 280),
    // The harbor-master's office: no vault from the pier (see above).
    block('aw-office', 620, 0, 460, 140),
    block('aw-bed2', 900, 520, 930),
    block('aw-dolphin', 1170, 320, 60, 40),
    block('aw-pile', 1500, 340, 60, 40),
    block('aw-wall', 1830, 360, 90),
    ledge('aw-jib', 1800, 230, 50),
    spar('aw-y0', 440, 120),
    spar('aw-y1', 966, 140),
    spar('aw-y2', 1270, 140),
    spar('aw-y3', 1600, 160),
  ],
  water: [
    { id: 'w-teach', x: 360, y: 420, width: 260, height: 100 },
    { id: 'w-harbor', x: 900, y: 420, width: 930, height: 100 },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1825, y: 196 },
  exit: {
    x: 1885,
    y: 360,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Press {swap} until the brass arrow is nocked, then hold {fire}: it bites wood and becomes a ring.',
    'Jump + {chain} at your ring, swing, and let go on the rise. It rusts in six seconds.',
    'Two anchors each, four rings to cross. Arrows fly through water: shoot from the rowboats.',
  ],
};

/** Nock an Anchor Arrow, loose it 45° up and let it land. */
const SHOOT_UP: WaypointAction[] = [
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 8 },
];

/**
 * Hook the ring 45° up from here, reel a moment to swing free, pump once
 * and let go on the forward rise.
 */
const swing = (reel = 4, angleDeg = 30): WaypointAction[] => [
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg },
  { kind: 'chain', action: 'release' },
];

/** Screen 1: your own anchor in Y0 from the road's edge, over onto the pier. */
const R0: WaypointAction[] = [
  { kind: 'runTo', x: 363 },
  ...SHOOT_UP,
  ...swing(),
];

/** Off the pier's end into the harbor, along the bed to a rowboat, 45° up. */
const rowboat = (x: number): WaypointAction[] => [
  { kind: 'runTo', x, maxTicks: 600 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 10 },
];

export const STAGE_083_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Rings S2 from the near rowboat',
      actions: [...R0, ...rowboat(984)],
    },
    {
      roleLabel: 'Rings S3 from the far rowboat',
      actions: [...R0, ...rowboat(1330)],
    },
  ],
  finalPlayer: [
    ...R0,
    { kind: 'runTo', x: 903 },
    ...SHOOT_UP,
    ...swing(),
    { kind: 'runTo', x: 1180 },
    // Echo 1's S2 bites Y2 at tick 359.
    { kind: 'waitUntil', tick: 360 },
    ...swing(6),
    { kind: 'runTo', x: 1510 },
    // Echo 2's S3 bites Y3 at tick 453.
    { kind: 'waitUntil', tick: 454 },
    ...swing(6),
    { kind: 'runTo', x: 1885 },
  ],
};
