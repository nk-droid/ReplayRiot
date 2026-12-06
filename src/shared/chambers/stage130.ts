import { driftingRiftField } from '../corruption';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A floor-to-ceiling iron portcullis that rises while its plate is held. */
const gate = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: 100,
  width: 40,
  height: 320,
  style: 'bridge',
  controlledBySwitchId: plate,
  behavior: 'retract',
  skin: 'portcullis',
});

/**
 * Stage 130 · Paradox Wake (plans/campaign/stages/stage_130.md). Two
 * drifting rift fields ride brass carriages along floor rails
 * (`driftingRiftField` in `corruption.ts`): grey Stall static in screen 1,
 * cyan Mirror static in the hall. The 60-tick ring rides with them, so
 * relative motion decides: met head-on an echo passes clean, walked with or
 * stood under it breaks. A carriage halts against a body on its rail, and
 * dies against stone (a stalled echo).
 *
 * - Echo 1 walks onto P1 behind the grey wake, which it overtakes; it
 *   breaks on the plate and stalls there. The carriage runs into the grey
 *   statue and goes dark: G1 stays open and screen 1 is safe for good.
 * - Echo 2 waits a second (the grey wake must die first), walks the hall,
 *   meets the westbound Mirror wake head-on (clean) and stands on P3: G3
 *   rises. The carriage comes back east, halts against it and mirrors it.
 *   Its recording then walks east for 204 ticks; mirrored, that is 800 px
 *   west, onto P2: G2 rises.
 * - You pass G3 while echo 2 holds P3 and walk out through G2.
 *
 * Changes from the doc:
 * - Echo 1 stops at centre 724, P1's west end (doc x 760). The sled only
 *   reaches x 720, so an echo at 760 was never run into, and the field's rim
 *   covered it 36 ticks a dwell: it never broke. At 724 it walks with the
 *   wake (its ring fills on the way), breaks the tick it reaches the plate
 *   (167, doc ≈ 4.8 s) and the carriage runs into the grey statue next tick.
 * - Rule details (engine): a live body holds a carriage only while it stands
 *   (or lags) in the sled's way; one walking into it head-on or outrunning
 *   it passes through the sled. You hold it like an echo (a recording must
 *   match its replay). Enemies don't.
 * - Timings tightened for the idle rule: echo 2 waits 1 s (doc 2 s), meets
 *   the westbound wake at x ≈ 2000 (tick ≈ 555), stands on P3 2.6 s (doc
 *   ≈ 6 s) and is mirrored by the eastbound pass at tick 760; its 204-tick
 *   walk is the doc's. You wait 2.5 s at the spawn and 2.6 s at G2 (doc
 *   ≈ 8 s). The run takes 16.7 s (par 24 s).
 * - The ceiling is solid stone from y 0 to 110 over all three screens (doc:
 *   a 10 px slab over the hall), with a wall at the spawn.
 * - Secret: from the waiting room a 45° Anchor from the floor meets G2
 *   (iron) or the shelf, so the doc's floor shot can't make the ring. Jump
 *   at x ≈ 2380 and loose it at the top of the jump: it clears the shelf
 *   and bites the ceiling at (2584, 110). Jump again and hook it 45° at the
 *   top, haul, and you're lifted over the shelf's lip onto the niche (no
 *   swing needed). It fits in the wait at G2 (`driftingRift.test.ts`).
 * - Left out: carriage and rail art (code-drawn), the conveyor-frame rail
 *   inlay, a carriage rumble, and arrows on a moving node (shielded).
 */
export const STAGE_130: LevelDef = {
  id: 'rift-paradox-wake',
  dayLabel: 'Lv 130 • Rift Bridge',
  title: 'Paradox Wake',
  subtitle: 'Static that travels. Meet it, or let it change you.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 24000,
  parMoves: 26,
  teaches: ['drifting-rift-field'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(60, 420),
  platforms: [
    block('pw-wall-w', 0, 110, 25, 310),
    block('pw-floor', 0, 420, 2880),
    // The hall's ceiling: bare stone the length of the stage.
    block('pw-ceiling', 0, 0, 2880, 110),
    gate('pw-g1', 880, 'pw-p1'),
    gate('pw-g3', 2320, 'pw-p3'),
    gate('pw-g2', 2600, 'pw-p2'),
    // The secret niche: a stone shelf against G2's west face.
    block('pw-niche', 2520, 200, 80, 16),
  ],
  switches: [
    {
      id: 'pw-p1',
      x: 720,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P1',
      wirePoints: [
        { x: 760, y: 420 },
        { x: 760, y: 440 },
        { x: 900, y: 440 },
        { x: 900, y: 420 },
      ],
    },
    {
      id: 'pw-p2',
      x: 1360,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P2',
      wirePoints: [
        { x: 1400, y: 420 },
        { x: 1400, y: 452 },
        { x: 2620, y: 452 },
        { x: 2620, y: 420 },
      ],
    },
    {
      id: 'pw-p3',
      x: 2160,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P3',
      wirePoints: [
        { x: 2200, y: 420 },
        { x: 2200, y: 440 },
        { x: 2340, y: 440 },
        { x: 2340, y: 420 },
      ],
    },
  ],
  riftFields: [
    driftingRiftField({
      id: 'df-g',
      size: { w: 160, h: 140 },
      strain: 'stall',
      rail: {
        from: { x: 360, y: 420 },
        to: { x: 700, y: 420 },
        speed: 120,
        mode: 'pingpong',
        dwellTicks: 30,
        startAt: 'from',
      },
    }),
    driftingRiftField({
      id: 'df-m',
      size: { w: 160, h: 160 },
      strain: 'mirror',
      rail: {
        from: { x: 1980, y: 420 },
        to: { x: 2340, y: 420 },
        speed: 120,
        mode: 'pingpong',
        dwellTicks: 30,
        startAt: 'to',
      },
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 2560, y: 178 },
  exit: {
    x: 2780,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The runner walks through static untouched. Echoes don’t: a ring fills while they’re inside.',
    'Stand an echo on the first plate and let the grey wake stop it there. A carriage dies against its own victim.',
    'Meet the cyan wake head-on to pass it clean. Then let it catch you standing on the far plate.',
    'A mirrored echo walks its recording backwards: to send it west to the middle plate, walk east.',
  ],
};

export const STAGE_130_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Stalls on P1 under the grey wake (G1 open for good)',
      actions: [{ kind: 'runTo', x: 724 }],
    },
    {
      roleLabel: 'Holds P3 until mirrored, then walks (mirrored) onto P2',
      actions: [
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 650 },
        { kind: 'jumpTo', x: 800 },
        { kind: 'runTo', x: 2200, maxTicks: 600 },
        { kind: 'waitUntil', tick: 770 },
        { kind: 'walk', dir: 1, ticks: 204 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 150 },
    { kind: 'runTo', x: 660 },
    { kind: 'jumpTo', x: 800 },
    { kind: 'runTo', x: 2586, maxTicks: 800 },
    { kind: 'waitForSwitch', switchId: 'pw-p2', maxTicks: 400 },
    { kind: 'runTo', x: 2780 },
  ],
};
