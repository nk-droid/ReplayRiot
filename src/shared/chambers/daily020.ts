import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 20 · Tension (plans/daily/challenges/daily_020.md), Week 3 day 6.
 * Two carts cross two pits; a crusher slams over the second. Every chain
 * hold here is a red countdown against something the engine moves.
 *
 * - Echo 1 cuts the crate K's rope onto cart M1, rides to dock B, shoves K
 *   onto the east-running belt and brakes it from the brace: the belt
 *   drags it, the chain goes red, and it must let go inside 60 ticks.
 *   Cart M2 docks late, so an unbraked K reaches the belt's end and falls
 *   into pit 2 first; released on time, K drifts onto M2's rear.
 * - Echo 2 rides M2's front past the crusher (K at the rear passes after
 *   the slam), reels K up the deck, and at dock C ties it to post TC. M2
 *   reverses: the tie holds K (red again) until the deck slides out from
 *   under it; it unties and K drops onto the freight plate PC.
 * - You take the next trips (M1, then M2 at the front) and walk out.
 *
 * Changes from the doc:
 * - The doc's numbers rely on a crate drifting on across a docked cart at
 *   belt speed; in the engine a belt only carries what rests on it, so K
 *   stops at the belt's end. The brake matters here because M2 docks at B
 *   only after an unbraked K would have fallen (M2 arrives from C, at
 *   B 440–500 and 920–980; M1 rests 100 ticks a stop so you only wait
 *   ≈ 30 ticks at B). Crusher slams follow M2's departures (530 + 160k).
 * - Bodies don't block each other, so in the doc's layout one actor could
 *   do every job in turn (0 echoes). The fix keeps both echoes' doc jobs
 *   and pins them: the dock-B brace is also a plate the exit needs (echo 1
 *   stays braced), and PC is a weight-2 freight plate: K plus a body (echo
 *   2 steps down beside it).
 * - The slot under M2's dock-C berth is 60 px deep (doc 20), so M2's next
 *   trip docks over the delivered crate and echo 2 instead of into them.
 *   Because the tie would hold K up in the slot, echo 2 unties once K is
 *   off the deck (K drops straight onto PC).
 * - Echo 2 reels K forward (doc: pushes it); no deck lips (the engine's
 *   crates never slide on their own, and lips would stop the tied drop).
 */
export const DAILY_020: LevelDef = {
  id: 'daily-020-tension',
  dayLabel: 'Daily 53 • Links of Iron',
  title: 'Tension',
  subtitle: 'Iron bends. Chain snaps. Count to one.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 21500,
  parMoves: 24,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(46, 460),
  platforms: [
    block('t-A', 25, 460, 175),
    // The beam K's rope hangs from.
    block('t-beam', 290, 0, 60, 20),
    block('t-B', 880, 460, 120),
    // Dock C's slot: M2 berths over it; the freight plate is on its floor.
    block('t-slot', 1480, 520, 240),
    block('t-C', 1720, 460, 175),
    // Echo glass over the freight plate: only the crate (or you) weighs it.
    {
      id: 'pc-glass',
      x: 1600,
      y: 500,
      width: 80,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    {
      id: 'Gc',
      x: 1780,
      y: 160,
      width: 20,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'PC',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'PB',
      x: 880,
      y: 460,
      width: 30,
      color: 'cyan',
      label: 'Brace',
      wirePoints: [
        { x: 895, y: 460 },
        { x: 895, y: 130 },
        { x: 1838, y: 130 },
      ],
    },
    {
      id: 'PC',
      x: 1600,
      y: 520,
      width: 80,
      color: 'amber',
      label: 'Freight',
      wirePoints: [
        { x: 1640, y: 520 },
        { x: 1640, y: 150 },
        { x: 1790, y: 150 },
      ],
    },
    {
      id: 'P2',
      x: 1680,
      y: 520,
      width: 40,
      color: 'cyan',
      label: 'Tally',
      wirePoints: [
        { x: 1700, y: 520 },
        { x: 1700, y: 120 },
        { x: 1838, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'K', x: 300, y: 380, size: 40, hangFrom: { x: 320, y: 20 } }],
  sentinels: [],
  key: null,
  movers: [
    {
      id: 'M1',
      width: 160,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 280, y: 470 },
        { x: 800, y: 470 },
      ],
      speed: 160,
      pauseTicks: 100,
      startTick: 5,
      carriesCrates: true,
    },
    {
      id: 'M2',
      width: 240,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 1600, y: 470 },
        { x: 1120, y: 470 },
      ],
      speed: 160,
      pauseTicks: 60,
      startTick: 200,
      carriesCrates: true,
    },
  ],
  braces: [{ id: 'br-B', x: 880, y: 460, width: 30 }],
  conveyors: [{ id: 'cv', x: 910, y: 460, width: 90, speed: 60 }],
  crushers: [
    {
      id: 'X',
      x: 1240,
      topY: 300,
      bottomY: 460,
      periodTicks: 160,
      firstSlamTick: 530,
    },
  ],
  posts: [{ id: 'TC', x: 1740, y: 460 }],
  exit: {
    x: 1810,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: ['PB', 'P2'],
    requiresKey: false,
  },
  hints: [
    'A chain holding a crate against a belt or a cart goes red at once: let go inside a second.',
    'The second cart docks at the belt late. Hold the crate on the belt until it does.',
    'Through the crusher, crates ride the rear and bodies the front.',
    'Tie the crate at the far dock near the deck’s front: the deck slides out from under it.',
  ],
};

export const DAILY_020_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Loads the crate, brakes it on the belt, stays braced',
      actions: [
        // 45° up from x 186: the arrow crosses the rope at y ≈ 307.
        { kind: 'runTo', x: 186 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 240 },
        { kind: 'waitUntil', tick: 301 },
        // Shove K off M1 onto the belt, ending on the brace.
        { kind: 'runTo', x: 898 },
        { kind: 'chain', action: 'fire' },
        { kind: 'waitUntil', tick: 380 },
        { kind: 'chain', action: 'release' },
      ],
    },
    {
      roleLabel: 'Rides beside the crate, reels it up, ties it at dock C',
      actions: [
        { kind: 'runTo', x: 280 },
        { kind: 'waitUntil', tick: 301 },
        // Wait on dock B itself (a foot on M1's deck rides it away).
        { kind: 'runTo', x: 900 },
        { kind: 'waitUntil', tick: 445 },
        // Over the crate onto M2, just east of it: the rear band.
        { kind: 'jumpTo', x: 1058 },
        // Past the crusher, walk up the moving deck and reel K forward.
        { kind: 'waitUntil', tick: 592 },
        { kind: 'runTo', x: 1572 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitUntil', tick: 681 },
        { kind: 'runTo', x: 1740 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        // M2 reverses at 740; K is off its deck ≈ 33 ticks later.
        { kind: 'waitUntil', tick: 776 },
        { kind: 'chain', action: 'untie' },
        { kind: 'runTo', x: 1704 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 600 },
    { kind: 'runTo', x: 280 },
    { kind: 'waitUntil', tick: 891 },
    { kind: 'runTo', x: 895 },
    { kind: 'waitUntil', tick: 921 },
    // The rear band: the crusher slams before you reach it.
    { kind: 'runTo', x: 1030 },
    { kind: 'waitUntil', tick: 1161 },
    { kind: 'runTo', x: 1830, maxTicks: 200 },
  ],
};
