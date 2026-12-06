import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 107 · Bolt Turrets (plans/campaign/stages/stage_107.md).
 * Three turret rooms (`turrets.ts`): blind it, lock it, feed it a target
 * it can never kill.
 *
 * - Echo 1 (the bait) stuns T1 from outside its circle and climbs behind
 *   its lintel, stuns T2 from the passage foot, hops T2 and stands at DL2:
 *   when T2 wakes it aims at echo 1 and its tail ring swings west.
 * - Echo 2 (the lock, then the blind) waits at p2, hooks T2's tail ring 45°
 *   the moment it turns to echo 1 and ties it on the spot: T2 fires along
 *   p2 → pivot every 2.5 s and keeps bullseye b2 (and bridge BR2) lit.
 *   It crosses, climbs to the walkway and stays on the shelf behind PW:
 *   T4 shoots at it for ever and every bolt lodges in the wood.
 * - You stun T1 yourself once it wakes, cross the locked bridge, and ride
 *   lift M3 to the exit while T4 is busy with echo 2.
 *
 * Changes from the doc:
 * - p2 stands at the hook spot (x 1270; doc 1180). A chain on a Fixed ring
 *   can't pay out, so "hook from x 1259, step back to p2" can't be done:
 *   you hook 45° from p2's foot and tap to tie there.
 * - T1's room moved 95 px west (pivot 822, 400; doc 917): its wall
 *   (x 840–900) then ends before T2's 400 px circle, so the passage foot
 *   (x 938) is a stun spot outside it. No lintel: a stone step beside T1
 *   hid airborne bodies far out (a jump broke its sight and the stun was
 *   skippable). The stair is two one-way ledges (x 720–790 y 340, x 700–
 *   760 y 260) to the passage block (x 790–920, y 180); you are out of
 *   T1's ±60° arc only from the second ledge up. The doc's secret ledge
 *   overlapped its passage: it is a one-way ledge right over T1's housing
 *   (x 805–840, y 280), boxed in by a stone strip, reached only by a jump
 *   from the housing (step off L1's end onto it). The crawl behind it
 *   (x 840–900, y 230–280) holds the gold and drops into screen 2.
 * - T2's pivot is x 1350 (doc 1320) and DL2 is x 1380–1420 (doc 1380–
 *   1420): the bait must be nearer T2 than p2's hooker (53 vs 68 px).
 * - b2 hangs at (1770, 220) on the p2 → pivot line (doc 1880, 167 on its
 *   p2 → ring line). The lip arch is crystal (no Anchor ring) and runs to
 *   x 1560 (doc 1480): a rider on an echo standing at the lip's edge was
 *   out from under it. Under the arch no jump-shot reaches b2.
 * - The blind moved 100 px west: walkway x 2100–2420, PW x 2420–2440 from
 *   a roof (x 2340–2560, y 0–60) down to the shelf (y 60–200; doc 120–200),
 *   T4 hung flush under the roof at (2470, 76) (doc 2560, 120). From the
 *   doc's shelf a running jump (or a hop onto T4's housing) reached the
 *   rising lift and the exit with no decoy; and from the walkway every
 *   arrow at T4 now sticks in the wood.
 * - Tied turrets fire 2.5 s after the tie (enemies.md; the stage doc says
 *   1 s), so echo 2 and you wait about 2 s at the lip for the bridge.
 */
export const STAGE_107: LevelDef = {
  id: 'bolt-turrets',
  dayLabel: 'Lv 107 • Caverns',
  title: 'Bolt Turrets',
  subtitle: 'They shoot the nearest body. Give them a better one.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 30000,
  parMoves: 30,
  teaches: ['bolt-turret'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true, tempered: true },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the Lens Gallery.
    block('bt-f1', 0, 420, 1480),
    ledge('bt-l1', 720, 340, 70),
    ledge('bt-l2', 700, 260, 60),
    block('bt-pass', 790, 180, 130, 50),
    block('bt-strip', 790, 230, 15, 70),
    ledge('bt-secret', 805, 280, 35),
    block('bt-w1', 840, 280, 60, 140),
    // Screen 2: the Locked Bow.
    { ...block('bt-arch', 1260, 220, 300, 20), material: 'crystal' },
    {
      id: 'bt-br2',
      x: 1480,
      y: 420,
      width: 320,
      height: 24,
      style: 'bridge',
      controlledBySwitchId: 'b2',
      behavior: 'extend',
    },
    // Screen 3: the Blind.
    block('bt-f3', 1800, 420, 900),
    ledge('bt-s1', 1940, 340, 80),
    ledge('bt-s2', 2040, 260, 80),
    block('bt-walk', 2100, 200, 320, 24),
    block('bt-roof', 2340, 0, 220, 60),
    block('bt-exit', 2780, 180, 75, 40),
    block('bt-f4', 2780, 420, 100),
  ],
  turrets: [
    { id: 't1', x: 822, y: 400, mount: 'wall' },
    { id: 't2', x: 1350, y: 372, mount: 'pedestal' },
    { id: 't4', x: 2470, y: 76, mount: 'ceiling' },
  ],
  posts: [{ id: 'p2', x: 1270, y: 420 }],
  targets: [{ id: 'b2', x: 1770, y: 220, ticks: 240 }],
  panels: [
    { id: 'pw', x: 2420, y: 60, width: 20, height: 140, stuckTicks: 300 },
  ],
  movers: [
    {
      id: 'm3',
      width: 80,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 2740, y: 430 },
        { x: 2740, y: 190 },
      ],
      speed: 60,
      pauseTicks: 30,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 870, y: 258 },
  exit: {
    x: 2812,
    y: 180,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Turrets shoot the nearest body they can see. Stun one from outside its red circle.',
    'Its tail ring faces away from whoever it watches. Hook it 45° from the post then, and tie it there.',
    'Wood stops bolts but not sight: an echo behind the panel keeps the last turret busy.',
  ],
};

/** Screen 1 behind echo 1's stun: lintel, ledge, passage, drop. */
const CLIMB_T1: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 700 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'jumpTo', x: 714 },
  { kind: 'jumpTo', x: 820 },
  { kind: 'runTo', x: 938 },
];

export const STAGE_107_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Stuns T1 and T2, then stands where T2 will watch it',
      actions: [
        { kind: 'runTo', x: 405 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...CLIMB_T1,
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1300 },
        { kind: 'jumpTo', x: 1395 },
        // Recording, you are the one it turns to (-1).
        { kind: 'waitForTurret', id: 't2', until: 'aiming', who: -1 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Ties T2 to p2 behind echo 1, then sits behind the panel',
      actions: [
        { kind: 'wait', ticks: 20 },
        { kind: 'runTo', x: 405 },
        ...CLIMB_T1,
        { kind: 'runTo', x: 1284 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForTurret', id: 't2', until: 'aiming', who: 0 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1300 },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'runTo', x: 1468 },
        { kind: 'waitForSwitch', switchId: 'b2', maxTicks: 400 },
        { kind: 'runTo', x: 1960 },
        { kind: 'jumpTo', x: 2000 },
        { kind: 'jumpTo', x: 2080 },
        { kind: 'jumpTo', x: 2140 },
        { kind: 'runTo', x: 2390 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 100 },
    { kind: 'runTo', x: 405 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForTurret', id: 't1', until: 'awake' },
    { kind: 'fire' },
    ...CLIMB_T1,
    { kind: 'runTo', x: 1300 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: 1468 },
    { kind: 'waitForSwitch', switchId: 'b2', maxTicks: 400 },
    // In the walkway's shadow until T4 turns to echo 2 on the walkway.
    { kind: 'runTo', x: 2300 },
    { kind: 'waitForTurret', id: 't4', until: 'aiming', who: 1 },
    { kind: 'wait', ticks: 30 },
    { kind: 'runTo', x: 2686 },
    { kind: 'waitForMover', moverId: 'm3', at: 'start' },
    { kind: 'runTo', x: 2740 },
    { kind: 'waitForMover', moverId: 'm3', at: 'end' },
    { kind: 'runTo', x: 2812 },
  ],
};
