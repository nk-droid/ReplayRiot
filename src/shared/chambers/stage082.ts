import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 82 · Anchors Aweigh (plans/campaign/stages/stage_082.md). Water
 * currents (`water.ts`). Floating crates drift until something pins them, and
 * a tied chain holds a crate taut at its length downstream of the post.
 *
 * - Echo 1 moors C0: from the landing stage under the boathouse it hooks the
 *   crate pinned under the coping, reels it upstream against the race and
 *   ties it at P0 (L ≈ 116, crate at x 556–596). Its chain stays tied.
 * - You wade off the landing stage, the race carries you onto the moored
 *   crate, and you hop up to the quay. From the raft in the pen, a 45° shot
 *   left knocks the boom lever over (armed left). The raft rides the
 *   harbor-mouth current to quay B. At the millrace (−200 px/s, faster than
 *   you swim) you hook R3 as you go under and haul across, so your own chain
 *   must be free. Tie C0 yourself and you are stuck there.
 * - Secret: echo 1 moors C0 and later walks left into the lever; echo 2
 *   stands on C1b. Under the net basket you jump off echo 2's head into it
 *   for the gold, then drop back onto the raft.
 *
 * Changes from the doc:
 * - The slip's current is a 20 px surface race at 240 px/s (doc: full depth,
 *   90). At 90 a crate you reel in and let go drifts slowly enough to jump on
 *   and ride to the quay with no echo. At 240 (faster than you run) a loose
 *   crate can't be caught, and a swimmer below the race (still water) can't
 *   get ahead of it. The still bed also lets a swept swimmer walk back to
 *   the landing stage.
 * - A skirt on the boathouse front (x 412–490, down to y 350, 2 px over a
 *   standing head) roofs the landing stage, so nobody jumps from it. The
 *   loft alone let you ride an echo's running jump off the stage and vault
 *   onto the quay without a mooring. You now wade in and climb onto C0
 *   (20 px) instead of hopping onto it.
 * - R3 is at y 408, 8 px under the millrace surface as the doc's text says
 *   (its y 392 is 8 px over). Hauled to the surface, you'd flip into a swing,
 *   and letting go would launch you with no air control.
 * - The harbor-mouth current runs at 180 px/s (doc: 120), so the raft ride
 *   to quay B takes 3 s instead of 4.5 s of standing still.
 * - Gold radius 20 (a jump off the raft gets your centre to 26.5 px of it).
 * - Quiver: Stun 2, Resonance 2 (the doc's "quiver 4: Stun, Resonance ×2").
 */
export const STAGE_082: LevelDef = {
  id: 'anchors-aweigh',
  dayLabel: 'Lv 82 • Harbor',
  title: 'Anchors Aweigh',
  subtitle: 'A tied chain is a promise. Keep one for yourself.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 2880,
  // The second slot is for the secret: echo 2 is the step to the basket.
  maxClones: 2,
  parAttempts: 2,
  parTimeMs: 17000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  teaches: ['water-current'],
  quiver: { stun: 2, resonance: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 320),
  platforms: [
    // Screen 1: the mooring slip.
    block('aa-quay0', 25, 320, 355),
    ledge('aa-ls0', 380, 390, 80),
    block('aa-bed1', 380, 500, 360),
    block('aa-quayA', 740, 300, 500),
    block('aa-coping', 700, 300, 40, 30),
    block('aa-loft', 400, 0, 320, 210),
    // The boathouse front comes down to 2 px over a standing head: nobody
    // jumps off the landing stage (no Echo Vault launch, no yank-hop).
    block('aa-skirt', 412, 210, 78, 140),
    // Screen 2: the harbor mouth.
    {
      id: 'aa-boom',
      x: 1340,
      y: 340,
      width: 20,
      height: 160,
      style: 'bridge',
      controlledBySwitchId: 'aa-lv-boom',
      behavior: 'retract',
    },
    block('aa-bed2', 1240, 500, 640),
    ledge('aa-net', 1580, 230, 80),
    block('aa-quayB', 1880, 320, 280),
    // Screen 3: the reverse millrace.
    block('aa-retry', 2160, 380, 40),
    block('aa-bed3', 2160, 520, 440),
    block('aa-landing', 2600, 380, 80),
    block('aa-tower', 2680, 300, 175),
  ],
  water: [
    { id: 'w-slip', x: 380, y: 380, width: 360, height: 120 },
    { id: 'w-mouth', x: 1240, y: 380, width: 640, height: 120 },
    { id: 'w-race', x: 2160, y: 400, width: 440, height: 120 },
  ],
  currents: [
    // A surface race: only the top 20 px runs (240 px/s, faster than you
    // run); below it the slip is still, so a swept swimmer walks back.
    { id: 'c-slip', x: 460, y: 380, width: 280, height: 20, vx: 240 },
    { id: 'c-mouth', x: 1240, y: 380, width: 640, height: 120, vx: 180 },
    { id: 'c-race', x: 2200, y: 400, width: 400, height: 120, vx: -200 },
  ],
  posts: [{ id: 'aa-p0', x: 440, y: 390 }],
  // 8 px under the millrace surface (the doc's text; its y 392 is 8 over):
  // a haul ends with you still in the water, so it never turns into a swing.
  rings: [{ id: 'aa-r3', x: 2596, y: 408, mount: 'wall' }],
  levers: [
    { id: 'aa-lv-boom', x: 1200, y: 300, state: 'left', targets: ['aa-boom'] },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'aa-c0', x: 700, y: 360, size: 40 },
    { id: 'aa-c1a', x: 1260, y: 360, size: 40 },
    { id: 'aa-c1b', x: 1300, y: 360, size: 40 },
  ],
  sentinels: [],
  key: null,
  // In the net basket. Radius 20: a jump off the raft tops out with your
  // centre 26.5 px under it (the default 30 would hand it over).
  goldFragment: { x: 1620, y: 208, radius: 20 },
  exit: {
    x: 2760,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'From the landing stage, hook the crate under the coping, reel it out and tap at the post to moor it.',
    'A tied chain stays tied. You need your own at the millrace: let an echo moor the crate.',
    'Shoot 45° left from the raft: an arrow flying left knocks the boom lever over.',
    'In the millrace, hook the ring as you go under and reel. Swept back? Climb the step and retry.',
  ],
};

export const STAGE_082_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Moors the crate at the post',
      actions: [
        { kind: 'runTo', x: 398 },
        { kind: 'runTo', x: 440 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 70 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 4 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 398 },
    { kind: 'runTo', x: 430 },
    // Echo 1 ties C0 at tick ≈ 195; wade in and the race carries you to it.
    { kind: 'waitUntil', tick: 190 },
    { kind: 'swimTo', x: 576, maxTicks: 120 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 1238 },
    { kind: 'jumpTo', x: 1290 },
    { kind: 'face', dir: -1 },
    { kind: 'fire', up: true },
    { kind: 'waitForSwitch', switchId: 'aa-lv-boom', maxTicks: 60 },
    // The raft rides 540 px at 180 px/s (3 s) and pins against quay B.
    { kind: 'wait', ticks: 178 },
    { kind: 'jumpTo', x: 1920 },
    { kind: 'runTo', x: 2150 },
    // A running jump off quay B into the buoy line; throw as you go under
    // (the hand within 16 px of R3: ticks 61–67 of the jump).
    { kind: 'jumpTo', x: 2380, maxTicks: 64 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 85 },
    { kind: 'chain', action: 'release' },
    { kind: 'swimTo', x: 2630, maxTicks: 120 },
    { kind: 'jumpTo', x: 2720 },
    { kind: 'runTo', x: 2760 },
    { kind: 'wait', ticks: 20 },
  ],
};
