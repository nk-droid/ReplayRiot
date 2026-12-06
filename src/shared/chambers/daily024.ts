import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 24 · Turret Puppetry (plans/daily/challenges/daily_024.md), Week 4
 * day 3. Three bolt turrets hang in the Storm-Engine Belfry, each with a
 * tail ring on its bracket. Tie the ring to the post behind a turret and it
 * locks along the line from the post through its pivot, firing away from
 * the post every 2.5 s: every target here sits behind a slanted port only
 * such a line threads.
 *
 * - Echo 1 walks out from under the baffle and, inside T1's 1 s aim-hold,
 *   hooks T1's tail ring and ties it at P1a (not the decoy P1c). T1's locked
 *   bolts cut DB1's rope in housing H1 (the bridge falls across pit 1) and
 *   keep TB1 lit. It crosses first and shelters under the wooden canopy by
 *   T2: T2 holds its aim on echo 1 for good and every bolt breaks on the
 *   planks.
 * - Echo 2 crosses behind it and, while T2 watches echo 1, hooks T2's ring
 *   and ties it at P2b (not P2a): TB2 stays lit.
 * - You walk in behind iron rook K, hidden from T3 by its body, throw over
 *   it into T3's ring, tie at P3 (not P3′, id `P3d`) and head back to the
 *   exit before the rook turns round.
 *
 * Changes from the doc:
 * - Engine (`turrets.ts`, opt-in): `tailRing` is the doc's fixed ring on the
 *   bracket (the engine's ring rides opposite the muzzle and droops under a
 *   stun, which made the doc's lone stun-and-hook and the decoy impossible);
 *   `freeSwivel` lets a tied ceiling mount lock above horizontal (the engine
 *   clamps it flat, and every line here points up); bolts now cut drawbridge
 *   ropes (the API note's "not built").
 * - The doc's decoy is shot; no echo may die, so echo 1 shelters under a
 *   wooden canopy (turrets see through wood, bolts break on its top). T2's
 *   range is 450 (doc 400): at 400 a lone rush hooked and tied T2 inside its
 *   1 s hold, so the decoy wasn't needed. The canopy starts just east of
 *   T2's line to P2b (x 1150; at 1140 it sheltered a lone tier there).
 * - TB1, a third 4 s hourglass on T1's line behind the rope, is required at
 *   the exit. With only the rope (one shot), echo 1 could untie T1 once the
 *   bridge fell and lock T2 itself: one echo cleared it.
 * - Ports are louvred slots under each housing (26–27 px wide, 4 px taller
 *   than wide): no level or 45° arrow threads them, the locked lines do.
 * - T1's complex sits 90 px west of the doc (baffle 250, T1 490, posts
 *   410 / 450, H1 a rope conduit to the hinge), so the 2.5 s tied delay plus
 *   the 1.2 s fall costs the others under 3 s at the pit; pit 1 is 260 px
 *   (doc 240, DB1 260): a coyote running jump cleared 240.
 * - T3 hangs at y 340 (doc 320) with P3 at 1700 (doc 1680, still 53°): at
 *   320 the rook's body hid only a body touching its back. The rook patrols
 *   1380–1800 (doc 960–1800) clear of the echoes and pushes no crate (the
 *   engine's rooks turn at crates): K2 is left out.
 */

/** A stone block of a set size. */
const stone = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number
): PlatformDef => block(id, x, y, w, h);

export const DAILY_024: LevelDef = {
  id: 'daily-024-turret-puppetry',
  dayLabel: 'Daily 39 • Hunting Season',
  title: 'Turret Puppetry',
  subtitle: 'Tie the tail. The crossbow fires away from the post.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 24000,
  parMoves: 32,
  echoVault: false,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(50, 440),
  platforms: [
    // Screen 1: floor A, the baffle, T1's stub, rope housing H1 (TB1 and
    // DB1's rope inside; its port is the slot under its lower-left corner).
    block('d24-floor-a', 0, 440, 740),
    stone('d24-baffle', 250, 0, 40, 400),
    stone('d24-t1-stub', 482, 0, 16, 284),
    stone('d24-h1-top', 510, 110, 250, 32),
    stone('d24-h1-left', 510, 138, 40, 64),
    stone('d24-h1-slot', 510, 198, 24, 31),
    stone('d24-h1-right', 605, 138, 155, 64),
    stone('d24-h1-bottom', 561, 198, 199, 52),
    // Screen 2: floor B, T2's stub, TB2's port housing, T3's stub, TB3's
    // port housing in the right wall.
    block('d24-floor-b', 1000, 440, 880),
    stone('d24-t2-stub', 1252, 0, 16, 204),
    stone('d24-tb2-top', 1300, 46, 100, 28),
    stone('d24-tb2-left', 1300, 70, 30, 52),
    stone('d24-tb2-slot', 1300, 118, 11, 31),
    stone('d24-tb2-right', 1382, 70, 18, 52),
    stone('d24-tb2-bottom', 1338, 116, 62, 44),
    stone('d24-t3-stub', 1752, 0, 16, 324),
    stone('d24-tb3-top', 1800, 160, 80, 28),
    stone('d24-tb3-left', 1800, 184, 33, 52),
    stone('d24-tb3-slot', 1800, 230, 17, 31),
    stone('d24-tb3-bottom', 1844, 230, 36, 50),
    block('d24-wall', 1880, 0, 40),
  ],
  turrets: [
    {
      id: 't1',
      x: 490,
      y: 300,
      mount: 'ceiling',
      tailRing: { x: 468, y: 318 },
      freeSwivel: true,
    },
    {
      id: 't2',
      x: 1260,
      y: 220,
      mount: 'ceiling',
      range: 450,
      tailRing: { x: 1238, y: 238 },
      freeSwivel: true,
    },
    {
      id: 't3',
      x: 1760,
      y: 340,
      mount: 'ceiling',
      tailRing: { x: 1738, y: 350 },
      freeSwivel: true,
    },
  ],
  posts: [
    { id: 'P1a', x: 410, y: 440 },
    { id: 'P1c', x: 450, y: 440 },
    { id: 'P2a', x: 1030, y: 440 },
    { id: 'P2b', x: 1110, y: 440 },
    { id: 'P3d', x: 1620, y: 440 },
    { id: 'P3', x: 1700, y: 440 },
  ],
  drawbridges: [
    {
      id: 'db1',
      hingeX: 740,
      y: 440,
      length: 260,
      side: 1,
      anchor: { x: 553, y: 189 },
    },
  ],
  targets: [
    { id: 'tb1', x: 581, y: 162, ticks: 240 },
    { id: 'tb2', x: 1351, y: 98, ticks: 240 },
    { id: 'tb3', x: 1856, y: 210, ticks: 240 },
  ],
  panels: [{ id: 'd24-canopy', x: 1150, y: 352, width: 100, height: 10 }],
  rooks: [{ id: 'k', x: 1619, y: 440, dir: -1, minX: 1380, maxX: 1800 }],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1500,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['tb1', 'tb2', 'tb3'],
    requiresKey: false,
  },
  hints: [
    'A tied turret fires along the line from the post through its pivot, away from the post.',
    'A turret watches the nearest body it can see. Give it one under the planks.',
    'The rook hides you from the last turret. Throw over it, not into its back.',
  ],
};

export const DAILY_024_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties T1 at P1a inside its aim-hold, then baits T2',
      actions: [
        { kind: 'runTo', x: 365 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'runTo', x: 390 },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 720 },
        { kind: 'waitForDrawbridge', id: 'db1' },
        { kind: 'runTo', x: 1186 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Ties T2 at P2b while it watches echo 1',
      actions: [
        { kind: 'runTo', x: 690 },
        { kind: 'waitForDrawbridge', id: 'db1' },
        { kind: 'runTo', x: 1055 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'runTo', x: 1088 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 680 },
    { kind: 'waitForDrawbridge', id: 'db1' },
    { kind: 'runTo', x: 1300 },
    { kind: 'runTo', x: 1667 },
    { kind: 'waitForRook', id: 'k', x: 1752, dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'runTo', x: 1678 },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 1500 },
    { kind: 'waitForSwitch', switchId: 'tb3' },
    { kind: 'runTo', x: 1500 },
  ],
};
