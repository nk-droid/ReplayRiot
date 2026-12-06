import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The glass lift's deck (its path is its centre: x 940–980, 20 thick). */
const LIFT_TOP = { x: 960, y: 190 };
const LIFT_BOTTOM = { x: 960, y: 410 };

/**
 * Stage 67 · Through the Glass (plans/campaign/stages/stage_067.md). The
 * hall is mirror-symmetric about x 960. The galleries are reached only by
 * the glass lift up the middle, and its shaft is full of cyan static, so
 * every echo that rides it comes out Mirrored: from the fracture its lefts
 * are rights, about where it broke (the lift's centre line).
 *
 * - Echo 1 is rehearsed walking the left gallery to the laser LZ and
 *   stopping nose to nose with it. Mirrored, it walks the right gallery
 *   and stops on PR, which cuts LZ.
 * - Echo 2 rides the next ascent and is rehearsed walking the right
 *   gallery, hopping over echo 1 on PR, to x 1760. Mirrored, it walks the
 *   left gallery past the dead laser, hops over nothing and stops on PL.
 * - You ride up on echo 2's head and walk the right gallery for real (the
 *   gap, the block, a hop over echo 1) to the portal at its end.
 *
 * Changes from the doc:
 * - The lift runs at 220 px/s (doc 110: 2 s a leg). Three riders on three
 *   ascents of the slow lift left you idle ~10 s at the spawn. A leg is now
 *   1 s; an echo boarding at the bottom still fills its ring before the
 *   top, so it always breaks on the centre line.
 * - The exit portal stands at the far end of the right gallery (doc: on a
 *   balcony over the lift). With the balcony you would wait ~4 s for echo
 *   2's long walk to PL; now you walk the right gallery while it walks the
 *   left one. The balcony is left out.
 * - LZ runs from the ceiling (doc y 100–180): an 80 px beam can be jumped,
 *   and a PL echo jumping it skipped the lesson that PR goes first.
 * - Walls close both ends of the hall (x 0–25, 1895–1920), symmetric.
 * - The secret ledge over PR is one-way at y 48 (doc: stone at 60, which
 *   bonked the jump off echo 1's head), with the gold 24 px over it: off
 *   echo 1's head you rise through it; off the gallery you fall short. A
 *   cap over block R (x 1320–1560, y 0–36) joins the hanging pillar: from
 *   the block's top a jump went off the top of the world onto the pillar
 *   and walked onto the ledge with no echo.
 * - Left out: the paired window silhouettes, gallery dressing and the
 *   glass "shing" / reversed-reverb audio.
 */
export const STAGE_067: LevelDef = {
  id: 'through-the-glass',
  dayLabel: 'Lv 67 • Mirrors',
  title: 'Through the Glass',
  subtitle: 'To send an echo left, walk right.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 14000,
  parMoves: 26,
  echoVault: true,
  corruption: true,
  teaches: ['strain-mirror'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(700, 420),
  platforms: [
    block('tg-wall-l', 0, 0, 25),
    block('tg-wall-r', 1895, 0, 25),
    block('tg-hall', 25, 420, 1870),
    // The left gallery and its mirror twin on the right (gaps 600–760 and
    // 1160–1320 drop to the hall).
    { id: 'tg-gal-l1', x: 25, y: 180, width: 575, height: 40, style: 'stone' },
    { id: 'tg-gal-l2', x: 760, y: 180, width: 160, height: 40, style: 'stone' },
    {
      id: 'tg-gal-r1',
      x: 1000,
      y: 180,
      width: 160,
      height: 40,
      style: 'stone',
    },
    {
      id: 'tg-gal-r2',
      x: 1320,
      y: 180,
      width: 575,
      height: 40,
      style: 'stone',
    },
    // 80 px climbs on each gallery.
    { id: 'tg-block-l', x: 440, y: 100, width: 80, height: 80, style: 'stone' },
    {
      id: 'tg-block-r',
      x: 1400,
      y: 100,
      width: 80,
      height: 80,
      style: 'stone',
    },
    // The secret: a cap over block R and the hanging pillar seal it from
    // the west; the one-way ledge over PR is reached off echo 1's head.
    { id: 'tg-cap', x: 1320, y: 0, width: 240, height: 36, style: 'stone' },
    { id: 'tg-pillar', x: 1560, y: 0, width: 20, height: 60, style: 'stone' },
    { id: 'tg-secret', x: 1580, y: 48, width: 80, height: 20, style: 'ledge' },
  ],
  movers: [
    {
      id: 'lift',
      width: 40,
      height: 20,
      mode: 'pingpong',
      // Starts at the top, heading down; rests 15 ticks at each end: at
      // the bottom at ticks 75–90, 225–240, 375–390; at the top 150–165...
      path: [LIFT_TOP, LIFT_BOTTOM],
      speed: 220,
      pauseTicks: 15,
    },
  ],
  switches: [
    {
      id: 'pl',
      x: 120,
      y: 180,
      width: 80,
      color: 'cyan',
      label: 'PL',
      wirePoints: [
        { x: 160, y: 180 },
        { x: 160, y: 214 },
        { x: 1840, y: 214 },
        { x: 1840, y: 180 },
      ],
    },
    {
      id: 'pr',
      x: 1570,
      y: 180,
      width: 80,
      color: 'amber',
      label: 'PR',
      // Under the galleries and across the hall to LZ's emitter.
      wirePoints: [
        { x: 1610, y: 180 },
        { x: 1610, y: 206 },
        { x: 310, y: 206 },
        { x: 310, y: 4 },
        { x: 300, y: 4 },
      ],
    },
  ],
  lasers: [
    {
      id: 'lz',
      x1: 300,
      y1: 0,
      x2: 300,
      y2: 180,
      controlledBySwitchIds: ['pr'],
    },
  ],
  riftFields: [
    {
      id: 'fm',
      rect: { x: 930, y: 140, w: 60, h: 260 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 960, y: 140 },
      nodeCoverable: false,
      // An arrow on this node would be a shortcut: it lets arrows by.
      nodeShielded: true,
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1620, y: 24 },
  exit: {
    x: 1840,
    y: 180,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pl', 'pr'],
    requiresKey: false,
  },
  hints: [
    'Cyan static reflects an echo: its rights become lefts.',
    'To send an echo left, walk the right gallery.',
    'The right gallery’s plate cuts the laser. The echo bound for it has to ride first.',
  ],
};

/** Beside the lift, wait for its deck to come down, hop on, centre up. */
const BOARD: WaypointAction[] = [
  { kind: 'runTo', x: 918 },
  { kind: 'waitForMover', moverId: 'lift', at: 'end' },
  { kind: 'jumpTo', x: 960, holdJumpTicks: 6 },
  { kind: 'runTo', x: 960 },
  { kind: 'waitForMover', moverId: 'lift', at: 'start' },
];

export const STAGE_067_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Rehearses the left gallery: mirrored, it stops on PR',
      actions: [
        ...BOARD,
        // Left gallery: the gap, the block, down, nose to nose with LZ.
        { kind: 'runTo', x: 780 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'jumpTo', x: 480 },
        { kind: 'runTo', x: 320 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      roleLabel: 'Rehearses the right gallery: mirrored, it stops on PL',
      actions: [
        { kind: 'waitUntil', tick: 160 },
        ...BOARD,
        // Right gallery: the gap, the block, down, a hop over echo 1.
        { kind: 'runTo', x: 1140 },
        { kind: 'jumpTo', x: 1360 },
        { kind: 'jumpTo', x: 1440 },
        { kind: 'runTo', x: 1520 },
        { kind: 'jumpTo', x: 1690 },
        { kind: 'runTo', x: 1760 },
        { kind: 'wait', ticks: 5 },
      ],
    },
  ],
  finalPlayer: [
    // Ride up on echo 2's head, then walk the right gallery to the portal.
    { kind: 'waitUntil', tick: 170 },
    { kind: 'runTo', x: 900 },
    { kind: 'waitForMover', moverId: 'lift', at: 'end' },
    { kind: 'wait', ticks: 3 },
    { kind: 'jumpTo', x: 960 },
    { kind: 'waitForMover', moverId: 'lift', at: 'start' },
    { kind: 'jumpTo', x: 1100 },
    { kind: 'runTo', x: 1140 },
    { kind: 'jumpTo', x: 1360 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: 1520 },
    { kind: 'jumpTo', x: 1690 },
    { kind: 'runTo', x: 1840, maxTicks: 200 },
  ],
};
