import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 129 · Haste Fields (plans/campaign/stages/stage_129.md). Haste
 * fields (`fields.ts`): an actor whose centre is inside runs on a 1.5×
 * clock, an extra step every other tick on the same input. The paradox
 * snag still counts world ticks, so a hasted echo covers half again the
 * ground before it snags.
 *
 * - Echo 1 (recorded first, the step) shoots t-gate at 45° from the spawn,
 *   races the hasted high lane (hf-1) and through g-timer before it drops
 *   (0.35 s spare), and stops on the chalk mark at x 1189 under the echo
 *   glass's west end. Its recording ends there (4.4 s).
 * - Echo 2 (the dasher) runs the same race, hops onto echo 1's head and
 *   jumps east, holding Right. While recording, you fall through the glass
 *   and run on beneath it into the chasm; on replay the echo lands on the
 *   glass, its memory falls away below it and the snag ring fills. Inside
 *   hf-2 it covers the lane at 352 px/s and steps onto P-B at 80% of the
 *   ring (tick 358), then stalls there for good (369): B-B stands.
 * - You run the same race, under the glass and the pedestal, and over B-B.
 *
 * Changes from the doc:
 * - The echo-glass lane is 400 px (doc 300) and the pedestal, plate,
 *   housing and span sit 100 px further east. The drift only starts once
 *   the echo has landed and your path has fallen 48 px below it (x ≈ 1373,
 *   110 px into the lane), so a 300 px lane left 180 px to outrun: an
 *   unhasted echo made it. Now 280 px separate the drift from the plate:
 *   hasted 48 ticks, unhasted it snags 60 px short.
 * - g-timer is at x 1100 (doc 1160) and the step stands at 1189 (doc
 *   1240): an echo rising off a head with its body under the glass bonks
 *   its underside, so the jump has to leave west of the glass. g-timer
 *   runs floor to ceiling (doc 160 px) and is an iron portcullis: an echo
 *   vaulting off a hopping echo cleared the short gate (no timer for
 *   anyone), and an Anchor Arrow in a stone gate hung a swing onto the
 *   glass without a step.
 * - t-gate holds 225 ticks (doc 240): with 240 a running hop-shot (fire
 *   held, released mid-hop near the spawn) won the race on the low lane.
 *   Now the high lane with a standing shot clears it by 21 ticks and the
 *   best low-lane hop-shot misses by 11.
 * - The upper works are solid iron: a roof over the glass (y 0–190; hf-2
 *   fills the tunnel under it) and a housing east of the pedestal down to
 *   y 360. The roof stops a vault from arcing over the glass onto the
 *   plate; under the housing every jump at the chasm's lip bonks (the doc's
 *   200 px chasm was a coyote jump with no echo). The chasm is 120 px and
 *   the exit is at x 1880 (doc 1846), out of reach of a bonked hop.
 * - Secret: the gold is in a niche beside r-s, sealed from below by the
 *   shutter sh-s (a slab under the ring, open with t-gate; doc: an alcove
 *   ledge level with the ring, which no 60° swing can reach). From the hot
 *   lane at x 300 hook r-s, reel up and pump twice east: the swing passes
 *   the gold. That spends the window, so re-hit t-gate (45° back from the
 *   lane, or an echo's volley) and still make the gate.
 */
export const STAGE_129: LevelDef = {
  id: 'rift-haste-fields',
  dayLabel: 'Lv 129 • Rift Bridge',
  title: 'Haste Fields',
  subtitle: 'Inside the shimmer every tick comes half again as fast.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 10000,
  parMoves: 30,
  teaches: ['haste-field'],
  spawn: spawnOn(60, 420),
  echoVault: true,
  corruption: true,
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  platforms: [
    block('floor', 0, 420, 1740),
    block('exit-floor', 1860, 420, 60),
    block('hf-high-lane', 200, 340, 600, 20),
    block('hf-ceiling', 400, 100, 200, 20),
    {
      id: 'g-timer',
      x: 1100,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: 't-gate',
      behavior: 'retract',
      skin: 'portcullis',
    },
    {
      id: 'sh-s',
      x: 456,
      y: 150,
      width: 84,
      height: 12,
      style: 'bridge',
      controlledBySwitchId: 't-gate',
      behavior: 'retract',
    },
    {
      id: 'eg-lane',
      x: 1260,
      y: 300,
      width: 400,
      height: 12,
      style: 'stone',
      solidFor: 'echoes',
    },
    { ...block('hf-pedestal', 1660, 300, 80, 40), material: 'metal' },
    // The upper works: an iron roof over the lane and the housing east of
    // the pedestal, down to its underside.
    { ...block('uw-roof', 1260, 0, 540, 190), material: 'metal' },
    { ...block('uw-housing', 1740, 190, 60, 170), material: 'metal' },
    {
      id: 'B-B',
      x: 1740,
      y: 420,
      width: 120,
      height: 16,
      style: 'bridge',
      controlledBySwitchId: 'P-B',
      behavior: 'extend',
    },
  ],
  switches: [
    {
      id: 'P-B',
      x: 1660,
      y: 300,
      width: 80,
      color: 'amber',
      label: 'Span',
      wirePoints: [
        { x: 1744, y: 316 },
        { x: 1744, y: 428 },
        { x: 1760, y: 428 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  targets: [{ id: 't-gate', x: 240, y: 220, ticks: 225 }],
  rings: [{ id: 'r-s', x: 480, y: 140, mount: 'ceiling' }],
  hasteFields: [
    { id: 'hf-1', x: 200, y: 220, width: 600, height: 120 },
    { id: 'hf-2', x: 1260, y: 190, width: 400, height: 110 },
  ],
  goldFragment: { x: 510, y: 135 },
  exit: {
    x: 1880,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  bindMarks: [{ x: 1189, y: 420, label: 'step' }],
  hints: [
    'Shoot the bullseye at 45° from the start: the far gate drops in under 4 s. The gold shimmer runs you half again as fast.',
    'Echo glass holds echoes, not you. Record the step first, then jump off its head onto the glass and keep running.',
    'An echo off its path snags after a second. In the shimmer it reaches the plate first.',
  ],
};

export const STAGE_129_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Races the hot lane through the gate: the step',
      actions: [
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 170 },
        { kind: 'jumpTo', x: 260 },
        { kind: 'runTo', x: 1190 },
      ],
    },
    {
      roleLabel: 'Jumps onto the echo glass, outruns its snag to the plate',
      actions: [
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 170 },
        { kind: 'jumpTo', x: 260 },
        { kind: 'runTo', x: 1130 },
        { kind: 'jumpTo', x: 1184, holdJumpTicks: 4 },
        { kind: 'jumpTo', x: 1800, maxTicks: 200 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 170 },
    { kind: 'jumpTo', x: 260 },
    { kind: 'runTo', x: 1700, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'P-B' },
    { kind: 'runTo', x: 1880 },
  ],
};
