import { gearHound } from '../hounds';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 25 · The Menagerie (plans/daily/challenges/daily_025.md), Week 4
 * day 4. Eight beasts, one answer each, three Stun Arrows per actor (spent
 * arrows don't come back).
 *
 * - Echo 1, the zookeeper: rides mite M1 over the spike gutter, drops bat
 *   B1 into the chasm (arrow 1), baits gear hound H's charge from the stair,
 *   runs the catwalk while it charges and calls it off its ledge into pit 2
 *   from perch Q. It vaults rook R from Q while the mace is up, crosses the
 *   gantry out of turret T's sight and drops in east of T to hold its eye,
 *   stuns it (arrow 2), lights bullseye tb (arrow 3), crosses bridge B3 and
 *   stands in crimson field Fc: it turns feral.
 * - Echo 2 shadows it; while T watches the zookeeper it hooks T's tail ring
 *   from post PT and ties it there. Locked, T fires level along PT → T every
 *   2.5 s and keeps tb (and B3) lit for good. Echo 2 steps onto door plate
 *   PX, where grey mote Mg stalls it: a weight for good, and a step.
 * - You follow, climb the stalled echo onto perch U and wait at its far end.
 *   The feral hunts you, can't reach U, and pins itself against wall W on
 *   its plate PF. Drop into the exit lane, stun the sentinel (your only
 *   arrow) and walk out under the lintel.
 *
 * Changes from the doc:
 * - Spike gutter 280 px wide (x 320–600; doc 240) and 92 px deep (floor
 *   y 532; doc 480): a coyote running jump carries ~258 px, and a mite
 *   springs 90 px at anyone standing on a bank above it.
 * - Rooks don't push crates in the engine, so crate C, the chute, plate PG
 *   and gate G are left out (the doc opens G at 3.3 s, before anyone gets
 *   there). R paces x 1630–1720: Q's east end is inside its front reach,
 *   and the answer is to vault it from Q during its tell. Wall W2 (x 1820–
 *   1860) ends the pen and hides it from T.
 * - A turret's tail ring always faces away from the body it watches, so a
 *   lone actor can't leash it: echo 2 hooks it while it watches echo 1. A
 *   ceiling mount's locked aim is clamped level, and bolts don't cut
 *   drawbridge ropes, so T hangs at (2000, 382) under a gantry, its line
 *   runs level east into timer bullseye tb (300 ticks), and tb extends
 *   bridge B3 over pit 3 (for drawbridge DB3). Echo 1 is recorded alone, so
 *   it pays for T with a stun and lights tb itself.
 * - Pit 3 is 280 px (x 2080–2360; doc 240): a running jump crosses 240.
 * - The doc's feral is eaten by the sentinel (an echo death). Here it holds
 *   the feral-only plate PF under U instead, and the exit needs PX and PF.
 *   The sentinel guards the exit lane under a lintel (posts x 2790–2810),
 *   out of the feral's way: it costs the runner a Stun Arrow.
 * - The lintel (x 2770–2846, down to y 396) only roofs the sentinel's post,
 *   and the chamber runs on to 2960 so the door stands clear of it, past
 *   the post (doc: 2880 wide, the door under the lintel). Raised clear of
 *   the door's arch, the lintel let half of all jumps clear the sentinel.
 * - U is x 2580–2720 (doc 2680–2800), PX x 2520–2560 (doc 2560–2600), the
 *   exit x 2904 (doc 2820), Fc x 2400–2480 (doc 2440–2520); the mote's loop
 *   is the doc's (centre 2580, 410, r 30), phased so echo 2 stalls on PX.
 */
export const DAILY_025: LevelDef = {
  id: 'daily-025-menagerie',
  dayLabel: 'Daily 78 • Hunting Season',
  title: 'The Menagerie',
  subtitle: 'Eight beasts, three arrows. Each has one right answer.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 2960,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 55000,
  parMoves: 60,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0, recover: false },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(80, 440),
  platforms: [
    // Screen 1: the mite's spike gutter, then the bat's chasm.
    block('f-start', 0, 440, 320),
    block('gutter', 320, 532, 280),
    block('f-lip', 600, 440, 100),
    // Screens 1–2: the far lip runs on as the hound's floor to pit 2.
    block('f-hound', 880, 440, 520),
    ledge('stair', 960, 360, 80),
    block('catwalk', 1040, 320, 440, 20),
    // Screen 2: perch Q over the rook pen; wall W2 hides the pen from T.
    ledge('perch-q', 1520, 380, 80),
    block('f-pen', 1520, 440, 300),
    block('wall-w2', 1820, 360, 40),
    // Screen 3: the turret's floor, pit 3 and its bridge, the far floor.
    block('f-turret', 1860, 440, 220),
    // The gantry T hangs from: out of its sight, over its head.
    block('gantry', 1920, 300, 120, 66),
    {
      id: 'bridge-b3',
      x: 2080,
      y: 440,
      width: 280,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'tb',
      behavior: 'extend',
    },
    block('f-far', 2360, 440, 600),
    // Perch U over the feral pen; wall W; the lintel over the exit lane.
    block('perch-u', 2580, 320, 140, 20),
    block('wall-w', 2640, 340, 80, 100),
    block('lintel', 2770, 0, 76, 396),
  ],
  switches: [
    {
      id: 'px',
      x: 2520,
      y: 440,
      width: 40,
      color: 'cyan',
      label: 'Door',
      wirePoints: [
        { x: 2540, y: 440 },
        { x: 2540, y: 280 },
        { x: 2904, y: 280 },
      ],
    },
    {
      id: 'pf',
      x: 2600,
      y: 440,
      width: 40,
      color: 'magenta',
      label: 'Feral',
      feralOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 2620, y: 440 },
        { x: 2620, y: 290 },
        { x: 2904, y: 290 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'spikes-gutter', x: 320, y: 532, width: 280, orientation: 'up' },
  ],
  crates: [],
  sentinels: [
    gearHound({ id: 'h', x: 1200, y: 440, minX: 1080, maxX: 1360, dir: 1 }),
    { id: 's', x: 2800, y: 418, minX: 2790, maxX: 2810, speed: 90, radius: 22 },
  ],
  key: null,
  mites: [{ id: 'm1', x: 360, y: 532, dir: -1 }],
  bats: [{ id: 'b1', minX: 640, maxX: 920, y: 380, startX: 640 }],
  rooks: [{ id: 'r', x: 1700, y: 440, dir: -1, minX: 1630, maxX: 1720 }],
  turrets: [{ id: 't', x: 2000, y: 382, mount: 'ceiling' }],
  posts: [{ id: 'pt', x: 1938, y: 440 }],
  targets: [{ id: 'tb', x: 2091, y: 382, ticks: 300 }],
  riftFields: [
    {
      id: 'fc',
      rect: { x: 2400, y: 300, w: 80, h: 140 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 2440, y: 300 },
    },
  ],
  motes: [
    {
      id: 'mg',
      strain: 'stall',
      mode: 'loop',
      speed: 60,
      offsetTicks: 56,
      path: [
        { x: 2610, y: 410 },
        { x: 2601, y: 431 },
        { x: 2580, y: 440 },
        { x: 2559, y: 431 },
        { x: 2550, y: 410 },
        { x: 2559, y: 389 },
        { x: 2580, y: 380 },
        { x: 2601, y: 389 },
      ],
    },
  ],
  exit: {
    x: 2904,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['px', 'pf'],
    requiresKey: false,
  },
  hints: [
    'Ride the mite over the spikes. A stunned bat is gone for 4 s.',
    'Bait the hound from the stair, then call it off its ledge from the perch over the rook. Vault the rook while its mace is up.',
    'The turret’s tail ring faces away from whoever it watches: hook it from the post while it watches someone else.',
    'Let the mote stall an echo on the door plate. Wait at the far end of the perch above the plates: the feral pins itself on its plate.',
  ],
};

export const DAILY_025_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Zookeeper: hound decoy, turret bait, then the feral',
      actions: [
        { kind: 'runTo', x: 300 },
        { kind: 'waitForMite', id: 'm1', x: 374, dir: 1 },
        { kind: 'runTo', x: 420 },
        { kind: 'waitForMite', id: 'm1', x: 560, dir: 1 },
        { kind: 'jumpTo', x: 650 },
        { kind: 'runTo', x: 680 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForBat', id: 'b1', maxX: 740, minY: 404, dir: -1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 690 },
        { kind: 'jumpTo', x: 920 },
        { kind: 'jumpTo', x: 1010 },
        { kind: 'waitForHound', id: 'h', mode: 'charge' },
        { kind: 'jumpTo', x: 1090 },
        { kind: 'runTo', x: 1460 },
        { kind: 'runTo', x: 1530 },
        { kind: 'waitForHound', id: 'h', mode: 'charge' },
        { kind: 'runTo', x: 1586 },
        { kind: 'jumpTo', x: 1800 },
        { kind: 'jumpTo', x: 1840 },
        { kind: 'jumpTo', x: 1960 },
        { kind: 'runTo', x: 2030 },
        { kind: 'runTo', x: 2054 },
        { kind: 'face', dir: -1 },
        { kind: 'wait', ticks: 25 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 14 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 2380 },
        { kind: 'waitUntil', tick: 1110 },
        { kind: 'runTo', x: 2440 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      roleLabel: 'Leashes the turret, then stalls on the door plate',
      actions: [
        { kind: 'runTo', x: 290 },
        { kind: 'waitForMite', id: 'm1', x: 374, dir: 1 },
        { kind: 'runTo', x: 410 },
        { kind: 'waitForMite', id: 'm1', x: 560, dir: 1 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 670 },
        { kind: 'waitUntil', tick: 240 },
        { kind: 'runTo', x: 690 },
        { kind: 'jumpTo', x: 920 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'waitForHound', id: 'h', mode: 'charge' },
        { kind: 'jumpTo', x: 1090 },
        { kind: 'runTo', x: 1450 },
        { kind: 'waitForHound', id: 'h', mode: 'growl' },
        { kind: 'runTo', x: 1580 },
        { kind: 'jumpTo', x: 1776 },
        { kind: 'wait', ticks: 10 },
        { kind: 'jumpTo', x: 1832 },
        { kind: 'waitUntil', tick: 862 },
        { kind: 'runTo', x: 1939 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 916 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 2060 },
        { kind: 'waitForSwitch', switchId: 'tb' },
        { kind: 'runTo', x: 2540 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 300 },
    { kind: 'waitForMite', id: 'm1', x: 374, dir: 1 },
    { kind: 'runTo', x: 416 },
    { kind: 'waitForMite', id: 'm1', x: 560, dir: 1 },
    { kind: 'jumpTo', x: 630 },
    { kind: 'runTo', x: 660 },
    { kind: 'waitUntil', tick: 245 },
    { kind: 'runTo', x: 690 },
    { kind: 'jumpTo', x: 920 },
    { kind: 'jumpTo', x: 990 },
    { kind: 'waitForHound', id: 'h', mode: 'charge' },
    { kind: 'jumpTo', x: 1090 },
    { kind: 'runTo', x: 1436 },
    { kind: 'waitForHound', id: 'h', mode: 'growl' },
    { kind: 'wait', ticks: 8 },
    { kind: 'runTo', x: 1574 },
    { kind: 'jumpTo', x: 1758 },
    { kind: 'wait', ticks: 24 },
    { kind: 'jumpTo', x: 1826 },
    { kind: 'waitForTurret', id: 't', until: 'locked' },
    { kind: 'runTo', x: 2060 },
    { kind: 'waitForSwitch', switchId: 'tb' },
    { kind: 'runTo', x: 2500 },
    { kind: 'waitForClone', clone: 1, strain: 'stall' },
    { kind: 'jumpTo', x: 2537 },
    { kind: 'jumpTo', x: 2610 },
    { kind: 'runTo', x: 2680 },
    { kind: 'waitForSwitch', switchId: 'pf', maxTicks: 400 },
    { kind: 'runTo', x: 2710 },
    { kind: 'runTo', x: 2742 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 2904 },
  ],
};
