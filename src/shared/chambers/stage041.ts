import { SHACKLEJAW } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The kennel yard's floor (every phase). */
const FLOOR = 420;

/**
 * Stage 41 · Shacklejaw (plans/campaign/stages/stage_041.md), the Gearwork
 * Foundry's mini-boss in the kennel yard. The Gaoler's hound growls at its
 * target, charges straight at it and never stops on its own: a crate, a
 * wall, the end of a chain or a crusher stops it. Its collar ring takes a
 * hook while it growls, lies dazed or recovers; tied to a ring, it strains
 * at the end of the chain and its throat latch opens for a level Stun
 * Arrow. Rules: `shacklejaw.ts` (the collar is a chain `ShacklePoint`).
 * - P1 Short Leash: its first charge stops on crate C1. Echo 1 climbs
 *   the bracket perch under R1, hooks the hound as it growls and ties it,
 *   and guards the knot; the second charge runs under the perch and
 *   strains at the end of the chain, facing away from the guard, and you
 *   shoot the latch from x 440 (1 seal).
 * - P2 Crusher Row: the same at R2 and C2, so it strains right under
 *   crusher K; stagger it before K slams at 280 (1 seal + 2 for the
 *   takedown). Every echo lives through every phase.
 * - P3 Two Leashes: it rises from the centre grate at 210; echo 1 ties it
 *   from pillar W, echo 2 from pillar E, and each stays at its knot:
 *   pinned, its latch opens, and you shoot it from x 380 (2 seals). The
 *   kennel gate opens and both crushers re-arm for the exit run.
 *
 * Changes to the doc (physics and cheese):
 * - Guarded knots (`shacklejaw.ts`): a tied leash with nobody at its knot
 *   (a hand within 24 px) is bitten through in 20 ticks, the same for you
 *   and your echoes. Straining, it lunges 40 px. Without this the tier
 *   walks clear before the next charge (the tether always stops the hound
 *   short of it) and shoots the latch itself, so P1 and P2 need no echo
 *   and P3 needs one.
 * - P1–P2's rings are on bracket perches (one-way ledges, top 340, 80 px
 *   up) at x 690–750 and 590–650, with the rings at hand height on them
 *   (y 318; doc: wall rings at y 398 on the floor). The guard stands out of
 *   its bite, it runs under, and it strains west of the perch with its
 *   latch facing away: the guard has no shot, and leaving the knot loses
 *   the leash. (The doc's echo 1 is bitten by the second charge.)
 * - Flow: P1 wakes at 15 and P2 at 0 (doc: 120), and P2's kennel line is
 *   x 1100 (doc 1240), so it strains at 264 / 246 (doc ≈ 370 / 386); you
 *   shoot from x 440 / 330, just outside its lunge (doc x 186). Your
 *   longest wait: 2.7 s, 2.9 s, 2.6 s.
 * - Crushers K and K2 are 70 px wide (doc 80): their 156 px art can't be
 *   drawn wider than 78 px. Both are drop-hammers the hound's phases beat
 *   (K slams at 280, 520, … in P2; after its defeat K at +40 and K2 at
 *   +220, every 240). The doc's K2 (120 after K) never met a runner who
 *   goes as soon as K lifts; 180 after K it does, for one beat.
 * - Latch windows (fire ticks from your spot): P1 255–315, P2 239–272,
 *   P3 238–330.
 * - Pinned, it can't turn: a runner who got east of it can't reach the
 *   latch. Pinned, it rears (it bites 130 px high).
 */
export const STAGE_041: LevelDef = {
  id: 'shacklejaw',
  dayLabel: 'Lv 41 • Foundry',
  title: 'Shacklejaw',
  subtitle: 'It never stops charging. Choose where it stops.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1440,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 22000,
  parMoves: 30,
  echoVault: false,
  teaches: ['enemy-tether', 'escape-timer'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  // Its 512 px cells hold a ~430 px figure: 110 world px is ≈ 0.26×.
  boss: {
    boss: SHACKLEJAW,
    x: 1240,
    y: FLOOR,
    height: 110,
    faceLeft: true,
  },
  spawn: spawnOn(60, FLOOR),
  segments: [
    {
      id: 'short-leash',
      title: 'Short Leash',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
    },
    {
      id: 'crusher-row',
      title: 'Crusher Row',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
    },
    {
      id: 'two-leashes',
      title: 'Two Leashes',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
    },
  ],
  shacklejaw: [
    {
      rule: 'It charges whoever is nearest. Bait it into the crate, hook its collar while it’s dazed and tie it to the ring: at the end of the chain it strains, and its latch opens for a level arrow.',
      seals: 1,
      latchSeals: 1,
      start: { x: 1240, y: FLOOR },
      hunt: 'nearest',
      wakeTick: 15,
      latch: 'strain',
      layer: ['r1', 'c1', 'sj-perch-1'],
    },
    {
      rule: 'Tie it so it strains under the crusher, and stagger it before the head comes down: a crusher on a staggered hound breaks two seals.',
      seals: 3,
      latchSeals: 1,
      takedown: { crusherId: 'k', seals: 2 },
      start: { x: 1100, y: FLOOR },
      hunt: 'nearest',
      wakeTick: 0,
      latch: 'strain',
      crushers: [{ crusherId: 'k', first: 280, every: 240 }],
      layer: ['r2', 'c2', 'sj-perch-2'],
    },
    {
      rule: 'It rises from the grate and hunts only you. Tie it from both pillars at once and it can’t move: its latch stays open until it gnaws a chain through.',
      seals: 2,
      latchSeals: 2,
      start: { x: 720, y: FLOOR },
      facing: -1,
      hunt: 'runner',
      emerge: { from: 210, to: 269 },
      gnawTicks: 90,
      latch: 'pinned',
      crushers: [
        { crusherId: 'k', first: 40, every: 240, afterDefeat: true },
        { crusherId: 'k2', first: 220, every: 240, afterDefeat: true },
      ],
      defeatSwitch: 'sj-gate',
      layer: ['rw', 're', 'sj-pillar-w', 'sj-pillar-e'],
    },
  ],
  platforms: [
    block('sj-floor', 25, FLOOR, 1390),
    // P1–P2: iron bracket perches for the ring's guard, 80 px up. It runs
    // under them (they're one-way ledges) and can't bite that high.
    ledge('sj-perch-1', 690, 340, 60),
    ledge('sj-perch-2', 590, 340, 60),
    // P3: stone pillar caps over a low run (bodies and arrows pass under).
    {
      id: 'sj-pillar-w',
      x: 500,
      y: 340,
      width: 80,
      height: 40,
      style: 'stone',
    },
    {
      id: 'sj-pillar-e',
      x: 820,
      y: 340,
      width: 80,
      height: 40,
      style: 'stone',
    },
    // The kennel gate: it opens when Shacklejaw is defeated.
    {
      id: 'sj-gate',
      x: 1300,
      y: 0,
      width: 20,
      height: FLOOR,
      style: 'bridge',
      controlledBySwitchId: 'sj-gate',
      behavior: 'retract',
    },
  ],
  rings: [
    { id: 'r1', x: 720, y: 318, mount: 'wall' },
    { id: 'r2', x: 620, y: 318, mount: 'wall' },
    { id: 'rw', x: 540, y: 318, mount: 'wall' },
    { id: 're', x: 860, y: 318, mount: 'wall' },
  ],
  // Its charges stop on these (and smash them).
  crates: [
    { id: 'c1', x: 820, y: 380, size: 40 },
    { id: 'c2', x: 740, y: 380, size: 40 },
  ],
  // Drop-hammers on circuits the hound's phases beat (`shacklejaw.ts`).
  crushers: [
    {
      id: 'k',
      x: 400,
      width: 70,
      topY: 300,
      bottomY: FLOOR,
      periodTicks: 240,
      firstSlamTick: 180,
      triggerSwitchId: 'sj-k',
    },
    {
      id: 'k2',
      x: 960,
      width: 70,
      topY: 300,
      bottomY: FLOOR,
      periodTicks: 240,
      firstSlamTick: 300,
      triggerSwitchId: 'sj-k2',
    },
  ],
  spikes: [],
  switches: [],
  lasers: [],
  sentinels: [],
  key: null,
  // Beyond the kennel gate, which opens once it is defeated.
  exit: {
    x: 1380,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Its collar ring glows while it growls, lies dazed or recovers: hook it, then tap again by a ring to tie it.',
    'At the end of a tied chain it strains and its throat latch opens: one level arrow staggers it.',
    'A knot with nobody at it is bitten through in moments: whoever ties it stays on the perch by the ring.',
    'Phase 3: tied from both pillars at once, it can’t move at all.',
  ],
};

/**
 * P1: echo 1 jumps onto the perch at R1, hooks the hound as it growls after
 *     the crate stopped it (≈ 186), ties it and stays; the second charge
 *     runs under it and strains at 264. You shoot from x 440.
 * P2: the same at R2 and C2; it strains under crusher K from 246 and you
 *     stagger it before K slams at 280.
 * P3: echo 1 climbs pillar W and echo 2 pillar E; both hook and tie as it
 *     rises (≈ 211–229) and stay at their knots: pinned from 270. You shoot
 *     from x 380, then run the exit past the re-armed crushers K and K2.
 */
export const STAGE_041_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Ties its collar from the perch and guards the knot',
          actions: [
            { kind: 'runTo', x: 650 },
            { kind: 'jumpTo', x: 720 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'collar', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 6 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 440 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 255 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Ties it to strain under the crusher, guards the knot',
          actions: [
            { kind: 'runTo', x: 550 },
            { kind: 'jumpTo', x: 620 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'collar', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 6 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 330 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 239 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Ties it from pillar W',
          actions: [
            { kind: 'runTo', x: 470 },
            { kind: 'jumpTo', x: 540 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'collar', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 6 },
          ],
        },
        {
          roleLabel: 'Ties it from pillar E',
          actions: [
            { kind: 'runTo', x: 790 },
            { kind: 'jumpTo', x: 860 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForShackle', id: 'collar', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 6 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 380 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 238 },
        { kind: 'fire' },
        // The exit run: K slams 40 ticks after the gate opens, K2 220.
        { kind: 'waitUntil', tick: 340 },
        { kind: 'runTo', x: 940 },
        { kind: 'waitUntil', tick: 520 },
        { kind: 'runTo', x: 1380, maxTicks: 300 },
      ],
    },
  ],
};
