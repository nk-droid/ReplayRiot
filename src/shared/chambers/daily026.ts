import type { LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { gearHound } from '../hounds';
import { block, spawnOn } from './build';

/** A gate in a wall up to the ceiling: open only while its plate is held. */
const gate = (
  id: string,
  x: number,
  width: number,
  switchId: string
): PlatformDef => ({
  id,
  x,
  y: 300,
  width,
  height: 140,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior: 'retract',
});

/**
 * A dead man's plate: it takes a body, or a sentinel dozing after a meal.
 * An arrow-stunned or tied sentinel doesn't weigh it (`enemyWeight: 'fed'`).
 */
const plate = (id: string, x: number, gateX: number): SwitchDef => ({
  id,
  x,
  y: 440,
  width: 80,
  color: 'amber',
  label: 'Dead man’s plate',
  enemyWeight: 'fed',
  wirePoints: [
    { x: x + 40, y: 440 },
    { x: x + 40, y: 290 },
    { x: gateX, y: 290 },
  ],
});

/**
 * Daily 26 · Bait and Switch (plans/daily/challenges/daily_026.md), Week 4
 * day 5. Two hounds guard the approaches and two sentinels roll over the
 * dead man's plates that open the gates. Each echo is spent twice: first as
 * bait for a hound (it waits at a brink with the pit at its back and jumps
 * the charge, so the hound runs on into the pit), then as the switch.
 *
 * - Echo 1 drops off the balcony behind H1's back, matadors it into pit 1,
 *   jumps the pit, stuns S1 at the far end of its patrol from x 690 and
 *   holds P1 while echo 2 and you pass the sleeper and G1. As S1 wakes and
 *   comes for it, it backs off out of S1's reach.
 * - Echo 2 waits on the balcony until H1 has charged, crosses floor B with
 *   you in S1's nap, jumps pit 2 onto brink 2 and matadors H2 into it,
 *   climbs onto floor D, stuns S2 as it comes and holds P2.
 * - You trail echo 2, jump into the pen as H2 charges, climb out right
 *   behind echo 2 and walk through G2 while S2 sleeps.
 *
 * Changes from the doc:
 * - No echo dies (the owner's rule). The doc feeds each echo to its
 *   sentinel over its plate; here each echo stuns its sentinel and holds
 *   the plate itself. The doc's feeding still works (a sentinel dozing
 *   after a meal holds the plate for 3 s) and is the alternative. The
 *   plates take only a body or a fed sentinel, so a stun alone never holds
 *   them: you can't stun S1 over P1 and walk through G1 (the doc's "one
 *   echo plus arrows" fails as written). Each gate needs a body that isn't
 *   you, on the far side of G1 from the other, so both echoes are needed.
 * - The pen is sunk 90 px (doc 80; pen floor y 530): at 80 px H2 sees you
 *   standing on the sill K2, charges and runs into pit 2 with no matador.
 *   Climbing out onto floor D takes a full jump.
 * - H1 spawns at x 370 (doc 400): its charge comes 14 ticks sooner, so the
 *   wait on the balcony for echo 2 and you stays under 3 s.
 * - Echo 2 doesn't wait on floor D's lip (in the engine a sentinel chases
 *   an echo within 20 px of its band, so S2 would eat it there). It climbs
 *   as S2 heads its way and shoots it at once.
 * - Sentinels roll on the floor (y 418; doc 414). G1's threshold and K2
 *   are one block (x 1160–1240); the lintels run up to the ceiling. The
 *   exit is at x 1845 (doc 1820) so the door clears G2.
 */
export const DAILY_026: LevelDef = {
  id: 'daily-026-bait-and-switch',
  dayLabel: 'Daily 37 • Hunting Season',
  title: 'Bait and Switch',
  subtitle: 'Bait the hounds into the pits. Then hold the dead man’s plates.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 19000,
  parMoves: 24,
  echoVault: false,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(66, 240),
  platforms: [
    block('wall-w', 0, 0, 40),
    block('wall-e', 1880, 0, 40),
    // The balcony ends 360 px short of floor B: a running jump off its end
    // lands in pit 1.
    block('balcony', 40, 240, 280, 20),
    block('floor-a', 40, 440, 520),
    block('floor-b', 680, 440, 480),
    block('k2', 1160, 440, 80),
    block('lintel-1', 1160, 0, 40, 300),
    gate('g1', 1160, 40, 'p1'),
    block('pen', 1320, 530, 240),
    block('floor-d', 1560, 440, 320),
    block('lintel-2', 1790, 0, 20, 300),
    gate('g2', 1790, 20, 'p2'),
  ],
  switches: [plate('p1', 900, 1180), plate('p2', 1660, 1800)],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    gearHound({ id: 'h1', x: 370, y: 440, minX: 120, maxX: 480, dir: -1 }),
    { id: 's1', x: 979, y: 418, minX: 760, maxX: 1100, speed: 90, radius: 22 },
    gearHound({ id: 'h2', x: 1460, y: 530, minX: 1400, maxX: 1520, dir: 1 }),
    {
      id: 's2',
      x: 1711,
      y: 418,
      minX: 1590,
      maxX: 1770,
      speed: 90,
      radius: 22,
    },
  ],
  key: null,
  exit: {
    x: 1845,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Drop in behind the hound. Let it see you with the pit at your back, then jump.',
    'A plate holds for a body, or for a guard dozing after a meal. A stunned guard is not enough.',
    'Two gates, one nap each: cross together, and keep the last echo on its plate until you pass.',
  ],
};

export const DAILY_026_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Matador for H1, then stuns S1 and holds P1',
      actions: [
        { kind: 'runTo', x: 540 },
        // H1 turns at x 120, sees the bait at the brink from x 300 and
        // charges: jump as it arrives and it runs on into pit 1.
        { kind: 'waitForHound', id: 'h1', mode: 'charge' },
        { kind: 'wait', ticks: 30 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 690 },
        // S1 is at the far end of its patrol: it sleeps by G1.
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForSentinel', sentinelId: 's1', asleep: true },
        { kind: 'runTo', x: 930 },
        // Awake, S1 comes for it: back off out of its reach.
        { kind: 'waitForSentinel', sentinelId: 's1', x: 1010, dir: -1 },
        { kind: 'runTo', x: 690 },
      ],
    },
    {
      roleLabel: 'Crosses with you, matador for H2, then stuns S2 and holds P2',
      actions: [
        { kind: 'runTo', x: 306 },
        // Step off behind H1's charge.
        { kind: 'waitUntil', tick: 196 },
        { kind: 'runTo', x: 340 },
        { kind: 'runTo', x: 540 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 700 },
        { kind: 'waitForSentinel', sentinelId: 's1', asleep: true },
        { kind: 'runTo', x: 1225 },
        { kind: 'jumpTo', x: 1340 },
        { kind: 'runTo', x: 1340 },
        { kind: 'waitForHound', id: 'h2', mode: 'charge' },
        { kind: 'wait', ticks: 4 },
        { kind: 'jump' },
        { kind: 'runTo', x: 1530 },
        { kind: 'jumpTo', x: 1590 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForSentinel', sentinelId: 's2', asleep: true },
        { kind: 'runTo', x: 1665 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 306 },
    { kind: 'waitUntil', tick: 212 },
    { kind: 'runTo', x: 340 },
    { kind: 'runTo', x: 540 },
    { kind: 'jumpTo', x: 745 },
    { kind: 'runTo', x: 745 },
    { kind: 'waitForSentinel', sentinelId: 's1', asleep: true },
    { kind: 'runTo', x: 1225 },
    // H2 charges echo 2 on the brink: jump in behind it.
    { kind: 'waitForHound', id: 'h2', mode: 'charge' },
    { kind: 'jumpTo', x: 1380 },
    { kind: 'runTo', x: 1530 },
    // Climb out right behind echo 2, while S2 comes for it.
    { kind: 'waitForSentinel', sentinelId: 's2', x: 1700, dir: -1 },
    { kind: 'jumpTo', x: 1590 },
    { kind: 'runTo', x: 1850, maxTicks: 200 },
  ],
};
