import type { LevelDef, PlatformDef } from '../levels';
import type { TimerSwitchDef } from '../timers';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 92 · Spillway (plans/campaign/stages/stage_092.md). A three-storey
 * shaft (960 × 1620) climbed in three beacon segments, each ahead of its
 * own rising flood of live water (`WaterDef.rise` + `segment`,
 * `lethal: 'electric'`): dry until its segment starts, then climbing on the
 * segment's clock. Everything an echo does down here has a deadline.
 *
 * - The Sump (segment 1): echo 1 holds plate P1 (hatch H1 opens) while you
 *   climb L1 → L2 → L3 and jump through H1, then hops up L1 → L2 before
 *   the flood reaches the floor at 4.3 s. Up L4 to beacon B1.
 * - The Chimney (segment 2): echo A jumps from B1 onto crate W2 as the
 *   flood floats it and stands centred; you ride its head up the chimney,
 *   turning to shoot four level slits in its walls as your hand passes
 *   each (east, west, east, west): each holds one of the four lock gates
 *   before B2 open for 10 s. The throat jams the crate 200 px under L6:
 *   echo A jumps straight up through the throat with you on its head, and
 *   you Echo Vault off it onto L6, then through the gates to beacon B2.
 * - The Hatch (segment 3): echo 1 holds P3 (hatch H3); echo 2 stalls
 *   mid-jump in field F3, the step up the only open shaft. You climb it,
 *   M2, M3 and jump through H3 to the exit before the flood reaches P3.
 * - Secret: the chimney niche's gold, stepped into off echo A's head as it
 *   passes (5.6–6.2 s, between slits 2 and 3), with a hop back on before
 *   the niche floods at 6.7 s.
 *
 * Changes from the doc:
 * - No echo dies (owner's rule): echo 1 in the Sump steps off P1 and climbs
 *   to L2 (P1 moved to x 460–540, under L2, from 700–780, so it can);
 *   the Chimney's flood stops at y 704 (`rise.toY`), just under the
 *   jammed crate's top, so echo A survives on it; in the Hatch the flood
 *   starts at 5 s (doc 3 s): the roof makes the climb longer, and you're
 *   out ~1.3 s before it reaches P3 (the doc's margin).
 * - The Hatch storey has a low iron roof 160 px over B2's floor (y 340–360,
 *   wall to wall) with one open shaft (x 260–320) for the stall step; the
 *   field covers the shaft's whole jump height (x 246–334, y 380–520). The
 *   roof's top is the doc's M1 height. With the doc's open floor, echo 1
 *   vaulted you onto M1 and then walked to P3 (one echo did both jobs), and
 *   an echo on L6 vaulted you to M2. The roof blocks every vault, and a
 *   mount in the field is locked.
 * - The stall step is 52 px up at x 274–302 (head 433, the doc's height):
 *   the doc's field (y 470–520) couldn't hold an echo that high.
 * - The chimney walls end at y 940 (doc 1000): a full jump from B1 onto the
 *   crate hit their bottoms and dropped echo A into the flood.
 * - The niche's roof is at y 770–790 (doc 810–830): with 12 px of headroom
 *   you couldn't hop back onto echo A's head from it.
 * - The Sump's flood stops at the slab's underside (y 1280; doc: B1's floor
 *   at 1100), so W2 never floats there: risen past L4, it would have floated
 *   W2 up level with B1's floor, in a chain's reach of beacon B1 (a crate
 *   carried over the beacon strands the Chimney).
 * - Every wall, ledge, the chimney, the roof and B2's floor are iron
 *   (`material: 'metal'`), so Anchor Arrows snap: from the throat's top a
 *   ring under B2's (doc: stone) floor hung a lone runner one swing from
 *   its edge.
 * - The Chimney's ride has work in it (owner's rule: no idle over ~3 s):
 *   the flood rises at 60 px/s from 1.7 s (doc 40 px/s from 1 s; B1 still
 *   floods at 3 s), so the ride is 6.3 s, not 10 s, and the four slits and
 *   lock gates (not in the doc) give you a shot every 0.8–1.8 s of it.
 * - Par time 27 s (doc 24 s): the scripted run is 26 s. Par attempts 7
 *   (doc 5): the phases take 1 + 1 + 2 echoes, so 7 runs at the least.
 */
const iron = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/** An iron gate under the Hatch roof, open while its timer slit runs. */
const lockGate = (id: string, x: number, timerId: string): PlatformDef => ({
  id,
  x,
  y: 360,
  width: 12,
  height: 160,
  style: 'bridge',
  controlledBySwitchId: timerId,
  behavior: 'retract',
  material: 'metal',
});

/**
 * A level slit on a chimney wall's inner face (`timers.ts`): a shot flying
 * right (`'left'`, east wall) or left (`'right'`, west wall) holds its gate
 * open 10 s.
 */
const slit = (
  id: string,
  x: number,
  y: number,
  slitDir: 'left' | 'right'
): TimerSwitchDef => ({
  id,
  x,
  y,
  mount: 'slit',
  slitDir,
  durationTicks: 600,
});

export const STAGE_092: LevelDef = {
  id: 'spillway',
  dayLabel: 'Lv 92 • Spillway',
  title: 'Spillway',
  subtitle: 'The water climbs faster than your echoes live.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 960,
  height: 1620,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 27000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  teaches: ['rising-water-escape'],
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(100, 1580),
  segments: [
    {
      id: 'the-sump',
      title: 'The Sump',
      spawn: spawnOn(100, 1580),
      maxClones: 2,
      beacon: { x: 100, y: 1100 },
    },
    {
      id: 'the-chimney',
      title: 'The Chimney',
      spawn: spawnOn(86, 1100),
      maxClones: 2,
      beacon: { x: 100, y: 520 },
    },
    {
      id: 'the-hatch',
      title: 'The Hatch',
      spawn: spawnOn(86, 520),
      maxClones: 2,
    },
  ],
  platforms: [
    iron(block('sp-wl', 0, 0, 40, 1620)),
    iron(block('sp-wr', 920, 0, 40, 1620)),
    // The Sump: floor, the L1–L3 zigzag, the slab with hatch H1, L4, B1.
    block('sp-f0', 40, 1580, 880, 40),
    iron(ledge('sp-l1', 200, 1500, 200)),
    iron(ledge('sp-l2', 440, 1420, 200)),
    iron(ledge('sp-l3', 200, 1340, 200)),
    block('sp-slab1a', 40, 1260, 200, 20),
    block('sp-slab1b', 320, 1260, 600, 20),
    {
      id: 'sp-h1',
      x: 240,
      y: 1260,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'sp-p1',
      behavior: 'retract',
    },
    iron(ledge('sp-l4', 600, 1180, 320)),
    block('sp-b1f', 40, 1100, 520, 20),
    // The Chimney: iron walls (bottoms at y 940), the niche in the right
    // wall, the 30 px throat that jams the crate, L6 and B2's floor.
    iron(block('sp-cl', 660, 700, 20, 240)),
    iron(block('sp-cr', 760, 700, 20, 90)),
    iron(block('sp-cr2', 760, 880, 20, 60)),
    iron(block('sp-niche', 780, 880, 60, 20)),
    iron(block('sp-niche-roof', 780, 770, 60, 20)),
    iron(block('sp-tl', 680, 660, 25, 40)),
    iron(block('sp-tr', 735, 660, 25, 40)),
    iron(ledge('sp-l6', 680, 500, 240)),
    iron(block('sp-b2f', 40, 520, 600, 20)),
    // Four lock gates between L6 and beacon B2, each open while its
    // chimney slit runs (shot during the ride).
    lockGate('sp-g1', 568, 'sp-t1'),
    lockGate('sp-g2', 584, 'sp-t2'),
    lockGate('sp-g3', 600, 'sp-t3'),
    lockGate('sp-g4', 616, 'sp-t4'),
    // The Hatch: the low roof (its top is M1) with the one open shaft,
    // M2, M3 and the top slab with hatch H3.
    iron(block('sp-roof-a', 40, 340, 220, 20)),
    iron(block('sp-roof-b', 320, 340, 600, 20)),
    iron(ledge('sp-m2', 560, 260, 160)),
    iron(ledge('sp-m3', 360, 180, 160)),
    block('sp-top-a', 40, 80, 360, 20),
    block('sp-top-b', 480, 80, 440, 20),
    {
      id: 'sp-h3',
      x: 400,
      y: 80,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'sp-p3',
      behavior: 'retract',
    },
  ],
  water: [
    {
      id: 'w1',
      x: 40,
      // It fills the sump to the slab's underside (doc: to B1's floor).
      y: 1280,
      width: 880,
      height: 340,
      lethal: 'electric',
      rise: { pxPerSec: 30, startTick: 180 },
      segment: 0,
    },
    {
      id: 'w2',
      x: 40,
      y: 520,
      width: 880,
      height: 660,
      lethal: 'electric',
      // It stops 4 px under the jammed crate's top: echo A stays dry.
      rise: { pxPerSec: 60, startTick: 100, toY: 704 },
      segment: 1,
    },
    {
      id: 'w3',
      x: 40,
      y: 100,
      width: 880,
      height: 500,
      lethal: 'electric',
      rise: { pxPerSec: 30, startTick: 300 },
      segment: 2,
    },
  ],
  riftFields: [
    {
      id: 'sp-f3',
      rect: { x: 246, y: 380, w: 88, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 260, y: 510 },
      nodeCoverable: false,
    },
  ],
  switches: [
    {
      id: 'sp-p1',
      x: 460,
      y: 1580,
      width: 80,
      color: 'amber',
      label: 'Hatch 1',
      wirePoints: [
        { x: 500, y: 1580 },
        { x: 500, y: 1592 },
        { x: 280, y: 1592 },
        { x: 280, y: 1280 },
      ],
    },
    {
      id: 'sp-p3',
      x: 480,
      y: 520,
      width: 80,
      color: 'amber',
      label: 'Hatch 3',
      wirePoints: [
        { x: 520, y: 520 },
        { x: 520, y: 532 },
        { x: 905, y: 532 },
        { x: 905, y: 90 },
        { x: 480, y: 90 },
      ],
    },
  ],
  crates: [{ id: 'sp-w2', x: 700, y: 1140, size: 40 }],
  // Level slits on the chimney's inner faces, east and west in turn: only
  // a hand riding up the chimney is ever level with them. Your hand passes
  // them at ticks 278, 323, 433 and 483 (the niche gold fits between 2 and 3).
  timerSwitches: [
    slit('sp-t1', 760, 925, 'left'),
    slit('sp-t2', 680, 880, 'right'),
    slit('sp-t3', 760, 770, 'left'),
    slit('sp-t4', 680, 720, 'right'),
  ],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  // In the chimney niche: from echo A's head as it passes, step in.
  goldFragment: { x: 810, y: 858 },
  exit: {
    x: 760,
    y: 80,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The marks on the wall show where the flood will be each second. An echo is safe only until the water reaches it.',
    'Ride the crate up on an echo’s head. Shoot each chimney slit as your hand passes it: the four gates to the next beacon open.',
    'One echo holds the hatch plate; the other jumps in the static and freezes as your step up the shaft.',
    'Where the crate jams, jump again at the top of the echo’s jump.',
  ],
};

export const STAGE_092_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Holds P1 open, then climbs out of the flood',
          actions: [
            { kind: 'runTo', x: 500 },
            { kind: 'waitUntil', tick: 175 },
            { kind: 'jumpTo', x: 380 },
            { kind: 'jumpTo', x: 480 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 180 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'jumpTo', x: 470 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'runTo', x: 280 },
        { kind: 'waitForSwitch', switchId: 'sp-p1', maxTicks: 200 },
        { kind: 'jumpTo', x: 360 },
        { kind: 'runTo', x: 570 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'runTo', x: 100, maxTicks: 300 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Rides the crate up the chimney: your Echo Vault',
          actions: [
            { kind: 'runTo', x: 540 },
            { kind: 'waitUntil', tick: 105 },
            { kind: 'jumpTo', x: 720 },
            { kind: 'runTo', x: 720 },
            { kind: 'waitUntil', tick: 545 },
            { kind: 'jump', holdJumpTicks: 18 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 540 },
        { kind: 'waitUntil', tick: 140 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'runTo', x: 720 },
        // The four slits as your hand passes each (1 px a tick).
        { kind: 'waitUntil', tick: 276 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 321 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 431 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 481 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 720 },
        { kind: 'waitUntil', tick: 569 },
        { kind: 'jump', holdJumpTicks: 18 },
        { kind: 'runTo', x: 100, maxTicks: 400 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Holds P3: hatch H3 open',
          actions: [{ kind: 'runTo', x: 520 }],
        },
        {
          roleLabel: 'Freezes mid-jump in the static: the step up the shaft',
          actions: [
            { kind: 'runTo', x: 290 },
            { kind: 'waitUntil', tick: 90 },
            { kind: 'jump', holdJumpTicks: 18 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 230 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        { kind: 'jumpTo', x: 290 },
        // From the step's left side, up the shaft and onto the roof.
        { kind: 'runTo', x: 278 },
        { kind: 'jumpTo', x: 360 },
        { kind: 'runTo', x: 540 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'jumpTo', x: 440 },
        // From the hole's west side, up through H3 onto the top slab.
        { kind: 'runTo', x: 418 },
        { kind: 'waitForSwitch', switchId: 'sp-p3', maxTicks: 120 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'runTo', x: 760, maxTicks: 200 },
      ],
    },
  ],
};
