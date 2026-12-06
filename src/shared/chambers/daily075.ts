import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { BOTTOM, block, ledge, spawnOn } from './build';

/** Floor top everywhere (doc y 12). */
const FLOOR = 480;
/** The glass roof's underside (doc: ceiling y 40). */
const ROOF = 40;
/** RG1, the chain ring at V1's foot, level with a standing body's hand. */
const RG1 = { x: 400, y: 460 };
/** PK, the wooden post in V2: a level Anchor Arrow bites its face at y 461. */
const PK_X = 1410;
/** The drying loft's louvred floor over V2 (a one-way ledge). */
const LOFT_Y = 140;
/** Where the baffles stop: the tunnel under the galleries is y 400–480. */
const TUNNEL_Y = 400;

/** Iron: Anchor Arrows snap on it (only PK takes one). */
const iron = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), material: 'metal' });

/**
 * Daily 75 · Updraft Archery (plans/daily/challenges/daily_075.md), Week 11
 * day 5. Two warm-air vents and two baffles pierced with slits; behind them
 * four bullseyes (T1 and T4 latch, T2 and T3 stay lit 4 s), and the door
 * wants all four lit. The rule on show: hook a ring at a vent's foot from
 * the floor, walk into the draft, and you rise until the chain is taut,
 * then hang still exactly as high above the ring as you stood from it.
 * Floor marks (chalk ticks) give the conversion.
 *
 * - Echo 1 walks through the tunnel to V2 and rides it up; on the way its
 *   chest crosses the top slit S2b (y 64–88) in 7 ticks, and a level shot
 *   at 448 latches T4 (487). It rose through the drying loft's louvres, and
 *   up there it stays.
 * - Echo 2 waits on the 320 mark until echo 1 has passed the ring, hooks
 *   RG1 (L 320), kites up V1 to chest 140 (taut at 273) and hangs there; at
 *   563 it fires through S1b: T2 lit 612–852.
 * - You hook RG1 from the 160 mark, kite to chest 300, latch T1 through S1a
 *   (283), tap CHAIN to let go and walk east through the tunnel. From the
 *   240 mark you put an Anchor Arrow in PK (a ring for 6 s), hook it, kite
 *   up V2 to chest 219 and fire through S2a: T3 lit 694–934. Let go, drift
 *   out east, door at 763 (12.7 s), every timer still ringing.
 *
 * Changes from the doc:
 * - The drying loft: a louvred floor (a one-way ledge, y 140) spans V2 and
 *   the space west of it to BW2, walled in iron to the east. You rise
 *   through it and never come back down, so whoever shoots T4 stays up
 *   there and never reaches the door. With the doc's open column one echo
 *   was enough, two ways (both tested): you fired T4 yourself in free
 *   flight, dropped out of the column and kited T3 (door at 1070); or the
 *   only echo shot T4 first, walked back to V1 and kited T2 late (1172).
 *   Any body whose chest reaches S2b's band has its feet above the louvres,
 *   so this holds however it got up (free flight, a long kite, a reel
 *   toward an echo up there). A rule that tells you from your echoes
 *   would not do, because you record every echo yourself: now glass over
 *   V2 held the recording under it while its echo flew on past, and the
 *   echo drifted off its path and snagged into Stall (tested).
 * - The doc's baffles run floor to ceiling, which leaves no way from V1 to
 *   V2: they stop at y 400 over a tunnel under the sealed galleries.
 * - Baffles, galleries, the end walls, the loft wall and RG1's stub are
 *   iron and the roof is glass: Anchor Arrows snap on all of them, so the
 *   doc's "V2 has no ring" holds and PK is the only anchor point.
 * - Letting go of a kite: a tap fires the Binding Clasp's second hook (the
 *   full kit); it finds nothing and both ends come home a moment later.
 *   You let go from the kite and drift out (doc: reel down first).
 * - Timing: the doc's runner waited several seconds by V2; here only echo
 *   2 waits long, 4.8 s on its kite, and fires T2 at 563 (doc 1050). Fired
 *   before about 475 it goes dark before you reach the door.
 * - Alternatives kept, all still two echoes (tested): you shoot T3 in free
 *   flight, rising at V2's west edge, and drift out under the loft (a
 *   7-tick window, door at 810); echo 2 takes T1 too, reeling down from
 *   its 320 kite to 160 after T2. The doc's other alternative (you on T2)
 *   stays too far: T2's 4 s run out on the way to the door.
 * - Left out: the Spare Quiver reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine fields), the Primer
 *   card, painted frost ticks every 20 px (chalk marks every 40 px), the
 *   vents' pollen and the timer hourglass overlays.
 */
export const DAILY_075: LevelDef = {
  id: 'daily-075-updraft-archery',
  dayLabel: 'Daily 59 • Frost & Bloom',
  title: 'Updraft Archery',
  subtitle: 'Your chain is your altitude.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 24000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(46, FLOOR),
  platforms: [
    iron('ua-wall-w', 0, 0, 20, BOTTOM),
    iron('ua-wall-e', 1900, 0, 20, BOTTOM),
    block('ua-floor', 20, FLOOR, 1880),
    // The drying house's glass roof.
    {
      id: 'ua-roof',
      x: 20,
      y: 0,
      width: 1880,
      height: ROOF,
      style: 'stone',
      skin: 'glass-case',
    },
    // RG1's stub post.
    iron('ua-stub', RG1.x - 4, FLOOR - 16, 8, 16),
    // Baffle BW1: slits S1b (y 128–152) and S1a (y 288–312).
    iron('ua-bw1-a', 760, ROOF, 40, 128 - ROOF),
    iron('ua-bw1-b', 760, 152, 40, 288 - 152),
    iron('ua-bw1-c', 760, 312, 40, TUNNEL_Y - 312),
    // The sealed galleries: their floor is the tunnel's roof.
    iron('ua-gallery', 800, 360, 280, TUNNEL_Y - 360),
    iron('ua-divider', 950, ROOF, 20, 360 - ROOF),
    // Baffle BW2: slits S2b (y 64–88) and S2a (y 208–232).
    iron('ua-bw2-a', 1080, ROOF, 40, 64 - ROOF),
    iron('ua-bw2-b', 1080, 88, 40, 208 - 88),
    iron('ua-bw2-c', 1080, 232, 40, TUNNEL_Y - 232),
    // The drying loft over V2: louvres you rise through and never drop
    // back down. Whoever flies up to S2b stays up there.
    ledge('ua-loft', 1120, LOFT_Y, 360),
    iron('ua-loft-e', 1480, ROOF, 20, LOFT_Y + 24 - ROOF),
  ],
  vents: [
    {
      id: 'v1',
      rect: { x: 340, y: ROOF, w: 120, h: FLOOR - ROOF },
      force: 220,
    },
    {
      id: 'v2',
      rect: { x: 1360, y: ROOF, w: 120, h: FLOOR - ROOF },
      force: 220,
    },
  ],
  rings: [{ id: 'rg1', x: RG1.x, y: RG1.y }],
  panels: [{ id: 'pk', x: PK_X, y: 440, width: 20, height: 40 }],
  targets: [
    { id: 't1', x: 920, y: 300, ticks: 240, latch: true, facing: 'left' },
    { id: 't2', x: 920, y: 140, ticks: 240, facing: 'left' },
    { id: 't3', x: 1000, y: 220, ticks: 240, facing: 'right' },
    { id: 't4', x: 1000, y: 76, ticks: 240, latch: true, facing: 'right' },
  ],
  // The frost marks: stand here, hook, and this is your altitude.
  bindMarks: [
    { x: 80, y: FLOOR, label: '320' },
    { x: 120, y: FLOOR, label: '280' },
    { x: 160, y: FLOOR, label: '240' },
    { x: 200, y: FLOOR, label: '200' },
    { x: 240, y: FLOOR, label: '160' },
    { x: 280, y: FLOOR, label: '120' },
    { x: 1170, y: FLOOR, label: '240' },
    { x: 1210, y: FLOOR, label: '200' },
    { x: 1250, y: FLOOR, label: '160' },
    { x: 1290, y: FLOOR, label: '120' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1860,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t1', 't2', 't3', 't4'],
    requiresKey: false,
  },
  hints: [
    'Hook the ring from the floor and walk into the draft: you rise until the chain is taut. How far you stood is how high you hang.',
    'The east draft has no ring. An Anchor Arrow in the wooden post is one for 6 s: anchor, hook from the mark, rise, shoot.',
    'No chain reaches the top slit, and nobody who flies up to it comes back through the loft. That shot is an echo’s last job.',
    'Timers ring for 4 s. Fire them last, so both still ring as you reach the door.',
  ],
};

/** Hook RG1 from the mark at x (facing it) and kite up until taut. */
const kiteV1 = (x: number, hookAt: number): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'waitUntil', tick: hookAt },
  { kind: 'chain', action: 'fire' },
  { kind: 'runTo', x: RG1.x, maxTicks: 120 },
  { kind: 'waitForChain', until: 'taut', maxTicks: 200 },
  { kind: 'wait', ticks: 10 },
];

export const DAILY_075_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'T4: rides V2 into the loft, shooting through the top slit',
      actions: [
        { kind: 'runTo', x: 1340, maxTicks: 500 },
        { kind: 'rideVent', x: 1420, feetY: 105 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
      ],
    },
    {
      roleLabel: 'T2: hooks from the 320 mark, kites and fires late',
      actions: [
        ...kiteV1(80, 90),
        { kind: 'waitUntil', tick: 560 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
      ],
    },
  ],
  finalPlayer: [
    // T1 from the 160 kite, then let go and walk east.
    ...kiteV1(240, 92),
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1170, maxTicks: 500 },
    // Anchor PK from the 240 mark, hook it once it bites, kite, T3.
    { kind: 'waitUntil', tick: 470 },
    { kind: 'fire', arrow: 'anchor' },
    { kind: 'wait', ticks: 24 },
    { kind: 'chain', action: 'fire' },
    { kind: 'runTo', x: PK_X + 10, maxTicks: 120 },
    { kind: 'waitForChain', until: 'taut', maxTicks: 200 },
    { kind: 'wait', ticks: 10 },
    { kind: 'face', dir: -1 },
    { kind: 'fire' },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1860, maxTicks: 300 },
  ],
};
