import { COPYCAT_AUTOMATON } from '../bosses';
import { COPYCAT_HATCHES, MIRROR_FENCE, PLATE_A, PLATE_B } from '../copycat';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * A gear hatch: a 120 px trapdoor over a pit, wired to its plate. The
 * Automaton holds it shut outside its phase and once it is welded.
 */
const hatch = (h: (typeof COPYCAT_HATCHES)[number]): PlatformDef => ({
  id: h.id,
  x: h.x,
  y: 420,
  width: h.width,
  height: 120,
  style: 'bridge',
  controlledBySwitchId: h.plate,
  behavior: 'retract',
});

/**
 * Stage 8 · The Copycat Automaton (plans/campaign/stages/stage_008.md), the
 * Moonlit Courtyard's finale and the first boss. One flat courtyard split by
 * the Mirror Fence: you on the west half with the plates, the Automaton on
 * the east half over three gear hatches. Three phases, each committed on
 * its own; the boss's rules (leader, mirror chase, hatches, Afterimage,
 * the fence and the 60-tick delay) live in `copycat.ts`.
 */
export const STAGE_008: LevelDef = {
  id: 'copycat-automaton',
  dayLabel: 'Lv 8 • Moonlit Courtyard',
  title: 'The Copycat Automaton',
  subtitle: 'It copies whoever leads. Choose who leads.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1440,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 24000,
  parMoves: 30,
  rewardSkinId: 'clockwork-automaton',
  echoVault: false,
  teaches: [],
  boss: {
    boss: COPYCAT_AUTOMATON,
    x: 1386,
    y: 420,
    height: 150,
    faceLeft: true,
  },
  copycat: true,
  spawn: spawnOn(40, 420),
  segments: [
    {
      id: 'reflection',
      title: 'Reflection',
      spawn: spawnOn(40, 420),
      maxClones: 2,
    },
    {
      id: 'nearest-leads',
      title: 'Nearest Leads',
      spawn: spawnOn(40, 420),
      maxClones: 2,
    },
    {
      id: 'one-second-behind',
      title: 'One Second Behind',
      spawn: spawnOn(40, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    // The runner's half, up to the fence plinth (the Great Hatch in P3).
    block('cc-floor-l', 25, 420, 635),
    ...COPYCAT_HATCHES.map(hatch),
    // The Mirror Fence (it sinks into its plinth for phase 3).
    block(
      MIRROR_FENCE.id,
      MIRROR_FENCE.x,
      0,
      MIRROR_FENCE.width,
      MIRROR_FENCE.height
    ),
    // The Automaton's riveted stage between its hatches.
    block('cc-floor-r1', 780, 420, 20),
    block('cc-floor-r2', 920, 420, 80),
    block('cc-floor-r3', 1120, 420, 40),
    block('cc-floor-r4', 1280, 420, 135),
  ],
  switches: [
    {
      id: PLATE_A,
      x: 100,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Hatch',
      wirePoints: [],
    },
    // Phase 2 only (capped otherwise). 20 px west of the doc's x 420 so a
    // lure standing on it can't also mirror the Automaton over H-west.
    {
      id: PLATE_B,
      x: 400,
      y: 420,
      width: 120,
      color: 'cyan',
      label: 'East hatch',
      weight: 2,
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  // Phase 2's third weight (removed in phases 1 and 3).
  crates: [{ id: 'cc-crate', x: 280, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  // Its cog-hatch opens into the exit once it is defeated (`copycat.ts`).
  exit: {
    x: 1386,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Phase 1: it copies only you. An echo holds the amber plate while you walk its reflection onto the open hatch.',
    'Phase 2: it copies whoever stands nearest the fence. Crate plus echo on the cyan plate, you on amber, the other echo leads.',
    'Phase 3: it copies the nearest body one second late, and its touch kills. Lure it to the centre, step away, then open the hatch.',
  ],
};

/**
 * P1: echo 1 holds plate A (H-mid opens); you walk to x 380 and the
 *     Automaton steps off the lip of H-mid in mirror.
 * P2: echo 1 pushes the crate onto heavy plate B and stands by it (H-east);
 *     echo 2 hops the crate to x 580 and leads (nearest the fence), so the
 *     Automaton lands on H-west, which you hold open from plate A. It
 *     climbs out of its cog and walks across the open H-east.
 * P3: echo 1 lures it to the centre and steps back west after half a
 *     second; echo 2 presses A as it arrives where the lure was. Then you
 *     walk out through its cog-hatch.
 */
export const STAGE_008_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Holds the hatch plate',
          actions: [
            { kind: 'runTo', x: 140 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 380 },
        { kind: 'wait', ticks: 90 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Crate and echo weigh down the east plate',
          actions: [
            { kind: 'runTo', x: 436 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'The lure: nearest the fence',
          actions: [
            { kind: 'runTo', x: 400 },
            { kind: 'jumpTo', x: 580 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 140 },
        { kind: 'wait', ticks: 600 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'The lure: leads it to the centre',
          actions: [
            { kind: 'runTo', x: 720 },
            { kind: 'waitUntil', tick: 200 },
            { kind: 'runTo', x: 140 },
          ],
        },
        {
          roleLabel: 'Opens the Great Hatch under it',
          actions: [
            { kind: 'waitUntil', tick: 222 },
            { kind: 'runTo', x: 140 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        // It falls at ~pt 236; the hatch is welded by pt 268.
        { kind: 'waitUntil', tick: 270 },
        { kind: 'runTo', x: 1386, maxTicks: 400 },
      ],
    },
  ],
};
