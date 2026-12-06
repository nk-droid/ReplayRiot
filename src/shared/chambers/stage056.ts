import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 56 · The Counting Room (plans/campaign/stages/stage_056.md). The
 * keepers' lift runs a fixed timetable: it leaves the shaft at once, climbs
 * under the ceiling and stops at ledge X at 4.8 s. The door on X opens only
 * while all three hourglasses run (5 s each): T1 on crumbling ledge C (a
 * body lands on it), T2 in a level slit under X that only a hand on the
 * passing lift is ever level with, and T3 in a slit behind shutter S3,
 * which opens only while plate P3 is held. Four jobs, three bodies: you
 * ride and shoot, your echoes take the rest.
 *
 * - Echo 1 (recorded first, the archer) walks to mark B and shoots T3 at
 *   ≈ 3.9 s. In its own recording that arrow snaps on the shut shutter.
 * - Echo 2 lands on C (T1, ≈ 1 s), then holds P3 until it sees the archer's
 *   arrow go through (T3 lights).
 * - You ride the lift, tap Fire as your hand passes level with T2's slit
 *   (≈ 2.7 s; a 0.4 s window), step off onto X and walk into the door.
 *
 * Changes from the doc (owner's flow rule: the runner may not ride idle for
 * 8.6 s):
 * - The lift is quicker and shorter: up 130 px out of the shaft, then one
 *   straight climb to X (865 px at 180 px/s, 4.8 s; doc 1030 px at
 *   120 px/s with a corner pause, 10.25 s). It then waits at X for the rest
 *   of the run, so there is no second trip.
 * - T2 moved from F2's face (mark A) to a level slit in the right wall
 *   under X at (935, 222): the runner's job. Nobody standing anywhere can
 *   get a hand within 10 px of that height (F2 and C jumps reach 255 at
 *   best), so it is a shot from the lift.
 * - Each echo has one job, plus echo 2's T1 (doc: two each). The pair is
 *   still forced: P3 and the T3 shot must happen together and far apart,
 *   and nobody off the lift can get back on after ≈ 1.4 s, long before the
 *   archer can reach mark B.
 * - Mark B is where the engine's 45° shot meets T3's slit: centre 824.
 * - The exit requires `['t1','t2','t3']` (no `switchGroups`).
 * - Left out: T4, the ceiling hatch D4, the corner pause, the chalk
 *   tally-boards, the door's three hourglass lamps and the breathing loop.
 * - The niche sits 150 px over the lift's corner (doc: 40 px over a paused
 *   lift, behind D4): no pause, so its gold is reached off an echo riding
 *   the lift as it turns, then you steer back aboard. From the lift alone
 *   (or the doc's y 100) nobody can touch it and still get back on.
 */
export const STAGE_056: LevelDef = {
  id: 'the-counting-room',
  dayLabel: 'Lv 56 • Hourglass Vault',
  title: 'The Counting Room',
  subtitle:
    'The lift keeps the time. Three hourglasses must run when it arrives.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  hourglassCrackStage: 5,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 11000,
  parMoves: 12,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(65, 460),
  platforms: [
    block('cr-ceiling', 0, 0, 960, 40),
    // F (with the lift shaft at x 25–105) and the raised floor F2.
    block('cr-f', 105, 460, 375),
    block('cr-shaft', 25, 480, 80),
    block('cr-f2', 480, 380, 455),
    block('cr-wall-r', 935, 40, 25, 340),
    // Ledge X (the door), 240 px over F2: only the lift reaches it.
    block('cr-x', 815, 140, 120, 20),
    // The niche: its gold is an echo-step leap off the turning lift.
    ledge('cr-niche', 25, 180, 80),
    // Crumbling ledge C, 80 px over F: T1 is its floor.
    {
      id: 'cr-c',
      x: 200,
      y: 380,
      width: 80,
      height: 20,
      style: 'ledge',
      crumble: true,
    },
    // Shutter S3 over T3's slit: open while P3 is held.
    {
      id: 'cr-s3',
      x: 925,
      y: 234,
      width: 10,
      height: 32,
      style: 'bridge',
      controlledBySwitchId: 'p-3',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-3',
      x: 320,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Shutter',
      wirePoints: [
        { x: 360, y: 470 },
        { x: 960, y: 470 },
        { x: 960, y: 250 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  movers: [
    {
      id: 'lift',
      width: 80,
      height: 20,
      mode: 'pingpong',
      // Up out of the shaft, then one long climb under the ceiling to X.
      path: [
        { x: 65, y: 470 },
        { x: 65, y: 340 },
        { x: 775, y: 150 },
      ],
      speed: 180,
      // It leaves at tick 0 and then waits at X for the rest of the run
      // (45 s): there is no second trip.
      pauseTicks: 2700,
      startTick: -2700,
    },
  ],
  timerSwitches: [
    { id: 't1', x: 220, y: 380, width: 40, mount: 'floor' },
    // A level slit under X: only a hand on the passing lift is ever level with it.
    { id: 't2', x: 935, y: 222, mount: 'slit', slitDir: 'left' },
    {
      id: 't3',
      x: 935,
      y: 250,
      mount: 'slit',
      slitDir: 'down-left',
      shutterId: 'cr-s3',
      marks: [{ x: 824, y: 380 }],
    },
  ],
  goldFragment: { x: 65, y: 156 },
  exit: {
    x: 884,
    y: 140,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t1', 't2', 't3'],
    requiresKey: false,
  },
  hints: [
    'Ride the lift once and count: it reaches the door at 4.8 s, every time.',
    'The slit under the door is level with your hand only for a moment on the lift: tap {fire} then.',
    'The shutter opens only while its plate is held, and the archer’s mark is far from the plate: two bodies.',
    'Record the archer first. Then hold the plate until you see its arrow go through.',
  ],
};

export const STAGE_056_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The archer: shoots T3 from mark B (blind, on schedule)',
      actions: [
        { kind: 'runTo', x: 466 },
        { kind: 'jumpTo', x: 510 },
        { kind: 'runTo', x: 824 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
      ],
    },
    {
      roleLabel: 'Lands on C (T1), then holds P3 for the T3 arrow',
      actions: [
        { kind: 'runTo', x: 170 },
        { kind: 'jumpTo', x: 240 },
        { kind: 'waitForCrumble', platformId: 'cr-c', phase: 'gone' },
        { kind: 'runTo', x: 360 },
        { kind: 'waitForTimer', id: 't3', until: 'on' },
      ],
    },
  ],
  finalPlayer: [
    // Your hand is level with T2's slit around ticks 145–171.
    { kind: 'waitUntil', tick: 160 },
    { kind: 'fire' },
    { kind: 'waitForMover', moverId: 'lift', at: 'end', within: 1 },
    { kind: 'runTo', x: 884 },
  ],
};
