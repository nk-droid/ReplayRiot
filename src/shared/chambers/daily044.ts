import { LAGWARDEN, type BossDef, type CloneFreezePower } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Every floor in the workshop has its top here. */
const FLOOR = 420;

/**
 * The Lagwarden, rehearsed: the same hold (1.5 s), then a time-stop every
 * 3 s instead of 5, each 1 s long after a 0.75 s wind-up. Stops land on
 * world ticks 210, 390, 570, 750, 930…; an echo's recording tick c plays
 * at 90 + c + 60·⌊c/120⌋.
 */
const LAGWARDEN_METRONOME: BossDef & { power: CloneFreezePower } = {
  ...LAGWARDEN,
  powerText:
    'Holds your echoes 1.5 s, then stops time every 3 s for 1 s. Arrows already flying keep flying.',
  power: {
    kind: 'clone-freeze',
    openingHoldTicks: 90,
    pulseEveryTicks: 180,
    pulseHoldTicks: 60,
    windupTicks: 45,
  },
};

/**
 * Daily 44 · Lagwarden's Metronome (plans/daily/challenges/daily_044.md),
 * Week 7 day 2. Four caged lanterns hang on his chains; each cage opens
 * only through its own time-stop (L1 on stops 1, 5, 9…, L2 on 2, 6…, L3
 * on 3, 7…, L4 on 4, 8…), and his watch-face only in a stop that begins
 * with all four broken. Time-stops freeze your echoes, so an echo can't
 * shoot into an open cage: it looses in the calm and the arrow, still
 * flying through the stop, lands while the cage is open. The gate beams
 * are dark only while time is stopped, so you move on the beat and no
 * echo ever gets through. Three Stun Arrows each, none come back.
 *
 * - Echo 1 stands on the floor at 159 and looses 45° at c 100 (world
 *   190): the arrow breaks L1 in stop 1. It climbs the step and the nest
 *   and looses level at c 330 (world 540): L3 breaks in stop 3.
 * - Echo 2 stands at 300 and looses level at c 200 (world 350): the long
 *   shot runs under both ledges and through gate 1 and breaks L2 in
 *   stop 2.
 * - You cross gate 1 in stop 1 and gate 2 in stop 2, climb the balcony,
 *   break L4 yourself in stop 4, step down and put an arrow into the
 *   watch-face in stop 5. He collapses; the door opens on his dais.
 *
 * Changes from the doc:
 * - Seals as code: `LagwardenPhaseDef.cages` and `.face` (`lagwarden.ts`)
 *   instead of the doc's `seals[]` / `phaseBreak` fields, and the beams'
 *   `offWhileClonesFrozen` as proposed. The doc's "one engine change"
 *   (an echo's arrows fly on while it is frozen) was already how shots
 *   work.
 * - The face stays open in every stop that begins with four dark
 *   lanterns, not only the first (a missed shot can be retaken 3 s later).
 * - Arrows aren't recovered (`quiver.recover: false`): the doc's "no
 *   racks" budget. With pickups a lone runner could gather spent shots.
 * - Walls close both ends of the hall; the dais is plain floor.
 * - Kept from the doc: the one-echo leaderboard route (echo 1 takes L1 and
 *   L3; you take L2 from zone B in stop 2, L4 and the face, every arrow
 *   spent). It ranks above two echoes and still needs the lead shots.
 * - Left out: the metronome arm on his chest, the cages' numbered dials
 *   beyond a lit number, each echo slot's lag counter on the HUD, and the
 *   Hourglass Grain reward.
 */
export const DAILY_044: LevelDef = {
  id: 'daily-044-lagwardens-metronome',
  dayLabel: 'Daily 44 • Warden Rehearsals I',
  title: "Lagwarden's Metronome",
  subtitle: 'Loose in the calm. Land in the stop.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 18000,
  parMoves: 22,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0, recover: false },
  boss: {
    boss: LAGWARDEN_METRONOME,
    x: 1680,
    y: FLOOR,
    height: 200,
    faceLeft: true,
  },
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('lm-wall-w', 0, 0, 25),
    block('lm-floor', 25, FLOOR, 1870),
    block('lm-wall-e', 1895, 0, 25),
    // One-way: floor-level arrows fly under both.
    ledge('lm-step', 360, 340, 120),
    ledge('lm-nest', 520, 260, 120),
    // The dividing wall: gate 2 is the doorway under it; it hides L3 from
    // the far side.
    { id: 'lm-wall', x: 1240, y: 0, width: 40, height: 340, style: 'stone' },
    block('lm-balcony', 1360, 340, 120, 80),
  ],
  switches: [],
  lasers: [
    {
      id: 'laser-g1',
      x1: 660,
      y1: 0,
      x2: 660,
      y2: FLOOR,
      controlledBySwitchIds: [],
      offWhileClonesFrozen: true,
    },
    {
      id: 'laser-g2',
      x1: 1260,
      y1: 340,
      x2: 1260,
      y2: FLOOR,
      controlledBySwitchIds: [],
      offWhileClonesFrozen: true,
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  lagwarden: [
    {
      rule: 'He stops time every 3 s. Each lantern’s cage opens only on its own beat, and the beams drop only while time is stopped. Your echoes freeze on the beat: loose in the calm so the arrow lands in the stop.',
      seals: ['L1', 'L2', 'L3', 'L4', 'face'],
      layer: [],
      cages: [
        { id: 'L1', x: 440, y: 120, beat: 1 },
        { id: 'L2', x: 1000, y: 396, beat: 2 },
        { id: 'L3', x: 1180, y: 236, beat: 3 },
        { id: 'L4', x: 1560, y: 140, beat: 4 },
      ],
      face: { id: 'face', x: 1680, y: 250 },
    },
  ],
  // The door on his dais opens once he collapses (`lagwarden.ts`).
  exit: {
    x: 1760,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A frozen echo can’t shoot, but its arrow keeps flying. Loose in the calm before the beat so it lands while the cage is open.',
    'Your echoes run late: 1.5 s at first, then 1 s more every 3 s. Lantern 1 opens on stop 1, lantern 2 on stop 2, and so on.',
    'Cross each beam only while time is stopped. The watch-face opens on the first stop after all four lanterns are dark.',
  ],
};

export const DAILY_044_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Lead shots: L1 from the floor, L3 from the nest',
      actions: [
        { kind: 'runTo', x: 159 },
        // Draw at c 84, loose at c 100 (world 190): lands in stop 1.
        { kind: 'waitUntil', tick: 84 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 330 },
        { kind: 'jumpTo', x: 420 },
        { kind: 'jumpTo', x: 590 },
        { kind: 'runTo', x: 626 },
        // Loose at c 330 (world 540): lands in stop 3.
        { kind: 'waitUntil', tick: 329 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Lead shot: L2, level under the ledges',
      actions: [
        { kind: 'runTo', x: 300 },
        // Loose at c 200 (world 350): lands in stop 2.
        { kind: 'waitUntil', tick: 199 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 620 },
    // Gate 1 in stop 1, gate 2 in stop 2.
    { kind: 'waitUntil', tick: 212 },
    { kind: 'runTo', x: 1230, maxTicks: 300 },
    { kind: 'waitUntil', tick: 392 },
    { kind: 'runTo', x: 1320, maxTicks: 60 },
    { kind: 'jumpTo', x: 1379 },
    // L4 in stop 4, 45° from the balcony.
    { kind: 'waitUntil', tick: 744 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1529, maxTicks: 200 },
    // The watch-face in stop 5.
    { kind: 'waitUntil', tick: 900 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1760, maxTicks: 200 },
  ],
};
