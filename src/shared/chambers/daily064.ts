import type { LevelDef, PlatformDef } from '../levels';
import type { MirrorDef } from '../mirrors';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

const FLOOR = 480;

/** How long the two slit bullseyes (T5, T6) burn once lit. */
const SLIT_TICKS = 60;

/** A mirror block by its centre (its 40 px block is solid stone). */
const mirror = (
  id: string,
  cx: number,
  cy: number,
  angle: 45 | 135
): MirrorDef => ({ id, x: cx - 20, y: cy - 20, angle });

/** Silvered stone: an Anchor Arrow snaps on it. */
const silver = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), material: 'glass' });

/** The hall's hanging glass (drawn clear; arrows still snap on it). */
const pane = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), skin: 'glass-case' });

/**
 * Daily 64 · Bank Shot (plans/daily/challenges/daily_064.md), Week 10
 * "Hall of Glass" day 1. Six bullseyes in a ballroom of mirrors, none in
 * sight from anywhere you can stand: trace each one's light back out
 * through the folds to a height someone can shoot from. Arrows leave at
 * the shooter's feet − 19, and the 40 px mirror blocks take any level or
 * upright arrow within 20 px of their centre (`mirrors.ts`).
 *
 * - T1: from the floor east of M1, facing west (461): M1 ↑ M2 ← T1.
 * - T2: standing on an echo in the pocket between the glass curtain and the
 *   baffle (423), through the baffle's 4 px hairline: M3 ↑ M4 → T2.
 * - T3: from RA facing west (381): M5 ↓ M6 ← T3.
 * - T4: from LB's east lip (301), through the curtain's lower slit, across
 *   the hall: M7 ↑ M8 ← T4. 720 px along the folds reaches only from
 *   centre x ≥ 101; from LB's west end it drops short.
 * - T5: the top of a full jump in the pocket (≈ 359), through the baffle's
 *   slit: M9 ↑ T5 in the ceiling.
 * - T6: the top of a full jump on LA's landing (≈ 279), through the
 *   curtain's upper slit: M10 ↑ T6 in the ceiling.
 *
 * T1–T4 latch. T5 and T6 burn 1 s, and the door wants all six at once.
 *
 * - Echo 1 walks into the pocket (x 350) and stands: your pedestal. At 5 s
 *   it jumps on the spot and looses T5 from the top.
 * - Echo 2 climbs through LA to LB's lip and looses T4 (lit 168), drops
 *   onto the landing and at 5 s looses T6 from the top of a jump.
 * - You stand on echo 1, loose T2 through the hairline (116), step off to
 *   the west, walk under the baffle, hop the plinth and M1, loose T1 from
 *   the floor (313), climb RA, loose T3 (347) and wait in the door. T6
 *   lights at 356, T5 at 362, and you're out at 362 (6.0 s).
 *
 * Changes from the doc:
 * - T5 and T6 burn 60 ticks instead of latching (daily 12's rule: the door
 *   opens while all six burn). With latches one echo fired both slit shots
 *   and was your pedestal too (tested: 405 ticks), and you could take them
 *   live. Now they must land within a second of each other while you wait
 *   in the door: from the pocket the door is 120 ticks too far for you
 *   (tested), and one actor lights them 113 ticks apart at best (a raw
 *   input search; the scripted route in the test, 118), so each echo
 *   looses one. Live slit shots are gone.
 * - The glass curtain is a wall from the ceiling to y 431 at x 280–300
 *   (doc: baffle 2, a hanging piece at y 230–288) with two slits, 271–287
 *   for the landing's apex lane and 293–309 for LB's lane. Hanging free, a
 *   hop on LA reached T5's lane as well (tested), so one actor stood on LA
 *   for both slit shots. Its lip (you walk under it) stops a jump under it
 *   from bonking into the echo-head lane: under a curtain ending at y 400
 *   any jump lit T2 (tested).
 * - LA is one-way only at x 80–160, then a stone landing to the curtain
 *   (doc: one-way, x 40–240). You get up through its west half and down
 *   through the 40 px gap under LB, so one actor's fastest route between
 *   the two slit lanes is ≥ 113 ticks (searched; on the doc's LA, 63).
 * - The echo-head lane passes a 4 px hairline (421–425) in the baffle over
 *   a sill you walk under (doc: no slit, a 24 px mirror). The 40 px M3
 *   took any arrow 400–440, so a hop from the floor lit T2 over a
 *   10-tick window (tested). Now a jump threads it only on an exact 3-tick
 *   hold with a 3-tick release window; on an echo you stand at 423.
 * - Positions for 40 px mirrors and feet − 19 arrows (doc: 24 px, − 22):
 *   M1 (670, 460), M2 (670, 260), M3 (420, 420), M4 (420, 180), M5
 *   (560, 381), M6 (560, 460), M7 (610, 301), M8 (610, 180), M9
 *   (450, 359), M10 (340, 275); floor mirrors stand on the floor. The baffle
 *   is at x 380–400 (doc 340–360), so the pocket holds echo 1 with room to
 *   step off it, and the plinth is x 480–540 (doc 440–520) so you can climb
 *   it under M9. The door is centred at x 868 on RA; you spawn at x 200.
 * - Every wall, the floor, the landing and the plinth are silvered
 *   (`material: 'glass'`) and the curtain, baffle and column are clear glass
 *   (`skin: 'glass-case'`): an Anchor Arrow snaps on all of them, so, as
 *   the doc says, there is nothing to hook (in stone walls an Anchor became
 *   a chain ring; tested). Older echoes can still be hooked; it helps
 *   nothing here.
 * - Left out: the Spare Quiver reward and the proposed daily fields
 *   (`dailyNumber`, `riftKit`, `weeklySet`, `dailyReward`), the 1 s folded
 *   trail and the first-leg-only aim line (the client draws its own arrows
 *   and mirror sparks), and the alcoves' stone lips (the faced bullseyes
 *   already snap anything that isn't their final leg).
 */
export const DAILY_064: LevelDef = {
  id: 'daily-064-bank-shot',
  dayLabel: 'Daily 30 • Hall of Glass',
  title: 'Bank Shot',
  subtitle: 'Six targets. No straight lines.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 960,
  height: 540,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 9000,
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
  spawn: spawnOn(186, FLOOR),
  platforms: [
    silver('bs-ceiling', 0, 0, 960, 40),
    silver('bs-wall-w', 0, 40, 40, FLOOR - 40),
    silver('bs-wall-e', 920, 40, 40, FLOOR - 40),
    silver('bs-floor', 0, FLOOR, 960, 60),
    // LA: a one-way ledge you jump up through (x 80–160), then a stone
    // landing up to the curtain; the gap under LB drops you to the floor.
    ledge('la', 80, 400, 80),
    silver('la-landing', 160, 400, 120, 24),
    ledge('lb', 40, 320, 80),
    ledge('ra', 760, 400, 160),
    // The gallery curtain: slits for the LA-apex lane (271–287) and the LB
    // lane (293–309); you walk under it.
    pane('bs-curtain-top', 280, 40, 20, 231),
    pane('bs-curtain-bar', 280, 287, 20, 6),
    pane('bs-curtain-low', 280, 309, 20, 122),
    // Baffle 1: the floor-apex slit (351–367) and the echo-head slit
    // (421–425) over a sill you walk under.
    pane('bs-baffle-top', 380, 310, 20, 41),
    pane('bs-baffle-mid', 380, 367, 20, 54),
    pane('bs-baffle-sill', 380, 425, 20, 15),
    // The hanging glass column: T2 on its west face, T4 and T1 on its east.
    pane('bs-column', 470, 40, 40, 240),
    // T3's plinth.
    silver('bs-plinth', 480, 440, 60, 40),
  ],
  mirrors: [
    mirror('m1', 670, 460, 135),
    mirror('m2', 670, 260, 135),
    mirror('m3', 420, 420, 45),
    mirror('m4', 420, 180, 45),
    mirror('m5', 560, 381, 45),
    mirror('m6', 560, 460, 45),
    mirror('m7', 610, 301, 45),
    mirror('m8', 610, 180, 135),
    mirror('m9', 450, 359, 45),
    mirror('m10', 340, 275, 45),
  ],
  targets: [
    { id: 't1', x: 500, y: 260, ticks: 240, latch: true, facing: 'right' },
    { id: 't2', x: 480, y: 180, ticks: 240, latch: true, facing: 'left' },
    { id: 't3', x: 530, y: 460, ticks: 240, latch: true, facing: 'right' },
    { id: 't4', x: 500, y: 180, ticks: 240, latch: true, facing: 'right' },
    { id: 't5', x: 450, y: 60, ticks: SLIT_TICKS, facing: 'down' },
    { id: 't6', x: 340, y: 60, ticks: SLIT_TICKS, facing: 'down' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 868,
    y: 400,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t1', 't2', 't3', 't4', 't5', 't6'],
    requiresKey: false,
  },
  hints: [
    'No bullseye is in sight. Trace each one’s light back out through the mirrors to a height someone can shoot from.',
    'A firing height is a standing height: the floor, a ledge, an echo’s head, or the top of a full jump.',
    'The hairline in the glass baffle is exactly one echo above the floor. Stand on one.',
    'The two ceiling bullseyes burn for 1 s, and the door wants all six at once: wait in the door while your echoes loose them from the tops of their jumps.',
  ],
};

export const DAILY_064_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Stands in the pocket as your pedestal, then looses T5 from the top of a jump',
      actions: [
        { kind: 'runTo', x: 350 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'jumpTo', x: 350, maxTicks: 22 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
    {
      roleLabel:
        'Looses T4 from LB’s lip, then T6 from the top of a jump on the landing',
      actions: [
        { kind: 'runTo', x: 130 },
        { kind: 'jumpTo', x: 130 },
        { kind: 'jumpTo', x: 105 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 210, maxTicks: 120 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'jumpTo', x: 210, maxTicks: 22 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 330 },
    { kind: 'jumpTo', x: 350 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 318 },
    { kind: 'runTo', x: 460 },
    { kind: 'jumpTo', x: 520 },
    { kind: 'runTo', x: 600 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'face', dir: -1 },
    { kind: 'fire' },
    { kind: 'jumpTo', x: 800 },
    { kind: 'face', dir: -1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 868, maxTicks: 400 },
  ],
};
