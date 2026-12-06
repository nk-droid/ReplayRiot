import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { iceFloor } from '../ice';
import { block, spawnOn } from './build';

/**
 * Stage 112 · Bind (plans/campaign/stages/stage_112.md). Chain III's
 * Binding Clasp (`bind.ts`): hook one thing, tap again to hook another, and
 * the chain is a world-owned link between them, as long as the chain you
 * paid out. Your chain does the holding; you walk away.
 *
 * - Echo 1, the first link: from the lip west of the belt, hook the iron
 *   crate C1 as the belt carries it off `p1`, turn, and bind it to R1 from
 *   between them (taut, 211 px). The belt slides under it for the rest of
 *   the run and `g1` stays open. It steps back west: done in 1.2 s.
 * - Echo 2, the long measure: through `g1` and over the blocks; landing at
 *   the 45° mark it hooks R2, slides on to x 1348, turns and binds IB3 to
 *   it (357 px), then walks away down the steps to the low floor.
 * - Runner: from the stone lip, the curling push (IB2 stops dead, IB3
 *   slides over the first lip onto `pN`'s belt, where its link holds it),
 *   then over IB2, hook it from the near mark (43 px), drag it to the 45°
 *   mark, bind it to R2 (186 px), hop back and push: it brakes dead on the
 *   first lip's plate `pM`. `G2` opens.
 * - Gold: frozen in GB on an ice shelf under the roof that no jump reaches.
 *   From IB3's top (once it is parked) hook GB at the top of a jump and
 *   reel once: it slides out and drops to the low floor. Shatter it there
 *   with a Heavy Arrow. Shot in its niche, the gold stays out of reach.
 *
 * Changes from the doc (most closed a route with one echo):
 * - Brake plates (`blocksOnly: 'bound'`): `p1`, `pM` and `pN` feel only a
 *   block that a tied chain or a bind holds. So G2 needs three links at
 *   once, one per actor: no body on a plate, no body or block stopping a
 *   block on one, no held chain let go, no bind untied and re-made, and
 *   no loose block sliding over both plates at once can open it.
 * - The hall steps down twice: `pM` sits at the end of the upper ice (to
 *   x 1442) and `pN` at the end of the middle floor (to 1602), each on
 *   its step. A link too long lets its block slide off the lip.
 * - `pN` lies in a short belt running east to its lip: a block not held
 *   there is carried off.
 * - C1 is iron: a Heavy Arrow knocks a wooden crate 80 px, and two from
 *   beside `g1` pushed C1 back onto `p1` long enough to walk through.
 * - The hall's west wall is gone (it sealed the hall); R1 hangs on a metal
 *   plate (no Anchor ring beside it: a bind to one rusts in 6 s and gives
 *   the chain back after you are through `g1`). The stone runs to x 1040,
 *   so the curling push is made from stone (on ice the pusher keeps
 *   sliding and shoves IB2 on after IB3).
 * - The runner makes the curling push (the doc's "split the push"):
 *   otherwise it waited 6 s at the hall for echo 2.
 * - Measures: a hook bites a block's face, not its centre. The chalk marks
 *   carry the paid-out length the HUD shows there (204 at x 1324, 43 at
 *   x 1123); with the 45° hook from x 1199 (143) the links are 347 / 186.
 *   Windows: far mark x 1286–1336, near mark x 1094–1135.
 */
export const STAGE_112: LevelDef = {
  id: 'bind',
  dayLabel: 'Lv 112 • Frozen Spire',
  title: 'Bind',
  subtitle: 'Hook one thing, then another. Walk away.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 26000,
  parMoves: 26,
  teaches: ['chain-bind'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the Belt.
    { ...block('bd-ww', 0, 300, 25, 240), material: 'metal' },
    block('bd-s1', 25, 420, 175),
    block('bd-belt', 200, 420, 400),
    block('bd-s2', 680, 420, 360),
    block('bd-tun', 820, 220, 140, 20),
    {
      id: 'g1',
      x: 880,
      y: 240,
      width: 20,
      height: 180,
      style: 'bridge',
      controlledBySwitchId: 'p1',
      behavior: 'retract',
    },
    // Screen 2: the Measured Slide, under a roof (160 px over the ice).
    block('bd-roof', 960, 240, 960, 20),
    iceFloor('bd-ice-u', 1040, 420, 402),
    iceFloor('bd-ice-m', 1442, 460, 98, 80),
    block('bd-belt-n', 1540, 460, 62),
    block('bd-low', 1602, 500, 318),
    // The frost niche under the roof: an ice shelf no jump reaches.
    iceFloor('bd-shelf', 1760, 310, 80, 20),
    {
      id: 'G2',
      x: 1840,
      y: 260,
      width: 20,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'pM',
      controlledBySwitchIds: ['pM', 'pN'],
      behavior: 'retract',
    },
  ],
  conveyors: [
    { id: 'cv1', x: 200, y: 420, width: 400, speed: 60 },
    { id: 'cv-n', x: 1540, y: 460, width: 62, speed: 60 },
  ],
  switches: [
    {
      id: 'p1',
      x: 200,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Belt gate',
      blocksOnly: 'bound',
      wirePoints: [
        { x: 240, y: 420 },
        { x: 240, y: 436 },
        { x: 890, y: 436 },
        { x: 890, y: 420 },
      ],
    },
    {
      id: 'pM',
      x: 1402,
      y: 420,
      width: 40,
      color: 'cyan',
      label: 'Slide gate',
      blocksOnly: 'bound',
      wirePoints: [
        { x: 1422, y: 420 },
        { x: 1422, y: 264 },
        { x: 1850, y: 264 },
      ],
    },
    {
      id: 'pN',
      x: 1562,
      y: 460,
      width: 40,
      color: 'cyan',
      label: 'Slide gate',
      blocksOnly: 'bound',
      wirePoints: [
        { x: 1582, y: 460 },
        { x: 1582, y: 264 },
        { x: 1850, y: 264 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c1', x: 200, y: 380, size: 40, material: 'iron' }],
  iceBlocks: [
    { id: 'ib2', x: 1040, y: 380 },
    { id: 'ib3', x: 1080, y: 380 },
    { id: 'gb', x: 1790, y: 270, contains: 'goldFragment' },
  ],
  goldFragment: { x: 1810, y: 286, insideCrateId: 'gb' },
  rings: [
    { id: 'R1', x: 25, y: 401, mount: 'wall' },
    { id: 'R2', x: 1300, y: 300, mount: 'ceiling' },
  ],
  bindMarks: [
    { x: 180, y: 420, label: 'between' },
    { x: 1123, y: 420, label: '43' },
    { x: 1199, y: 420, label: '45°' },
    { x: 1324, y: 420, label: '204' },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 1888,
    y: 500,
    width: 56,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Hook the crate, turn, tap {chain} again at the ring. From between them the link is taut. Then walk away.',
    'A bind is as long as the chain you paid out. Hook from farther off for a longer one; walking back only adds slack.',
    'A bound block stops dead where its link goes taut. Bind the far block, curl it out from the stone, then measure the near one.',
  ],
};

/** Spawn to the hall: over C1 on the belt, the pit, through `g1`. */
const TO_HALL = [
  { kind: 'runTo', x: 150 },
  { kind: 'jumpTo', x: 330 },
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 740 },
  { kind: 'runTo', x: 980 },
] satisfies WaypointAction[];

export const STAGE_112_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Binds C1 to R1 from between them: the first link',
      actions: [
        { kind: 'runTo', x: 180 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitForChain', until: 'bound' },
        { kind: 'runTo', x: 70 },
      ],
    },
    {
      roleLabel: 'Binds IB3 to R2: the long measure',
      actions: [
        ...TO_HALL,
        { kind: 'jumpTo', x: 1205, maxTicks: 60 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'slideTo', x: 1337 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitForChain', until: 'bound' },
        { kind: 'runTo', x: 1760 },
      ],
    },
  ],
  finalPlayer: [
    ...TO_HALL,
    { kind: 'runTo', x: 1006 },
    { kind: 'waitUntil', tick: 376 },
    { kind: 'walk', dir: 1, ticks: 6 },
    { kind: 'walk', dir: -1, ticks: 7 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'slideTo', x: 1123 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'slideTo', x: 1199 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'bind', up: true },
    { kind: 'waitForChain', until: 'bound' },
    { kind: 'jumpTo', x: 1080 },
    { kind: 'runTo', x: 1300 },
    { kind: 'waitForSwitch', switchId: 'pM', maxTicks: 300 },
    { kind: 'jumpTo', x: 1560, maxTicks: 60 },
    { kind: 'jumpTo', x: 1700 },
    { kind: 'runTo', x: 1888, maxTicks: 400 },
  ],
};
