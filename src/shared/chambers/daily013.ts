import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 13 · One Arrow (plans/daily/challenges/daily_013.md). Every actor
 * has one arrow and three things to shoot, so the first two shots must
 * come home: the moat rope (the arrow flies on to the far bank), a
 * sentinel (it drops at the sleeper's feet). Only the last may be lost: a
 * bat (it falls into the pit) or the latch TX (it stays in it).
 * - Echo 1: cuts R0 from S0 and fetches the arrow at x 880, stuns S1 and
 *   fetches it, then drops the high bat Bb through the loft slit.
 * - Echo 2: stuns S1 (4 s after echo 1) and S2, fetching each, then
 *   drops the low bat Ba from the perch PB.
 * - You: stun S1 and S2 (full stuns, fetching each), climb to the flue lip,
 *   drop through the flue while both bats are down, latch TX, exit.
 *
 * Changes from the doc:
 * - The bat gap is a flue. In the engine a chime bat is small (14 px
 *   reach), so the doc's two bats leave the 180 px jump clear on two
 *   takeoff ticks in three, and either one alone hardly blocks it. Here
 *   both bats hover in a shaft (x 1660–1716) and bob up and down it; you
 *   enter at the top (lip E, by U1 and U2 from PB) and fall past them onto
 *   F4, so each bat alone blocks it, and both must fall. Slits in the
 *   shaft's west wall keep the doc's lines: the loft slit (y 311) for Bb,
 *   PB (y 380) for Ba. A bat dropped in the shaft falls into the pit with
 *   its arrow. F4 starts at x 1700 (under the shaft).
 * - The moat is 260 px (doc 200; F0 ends at 340, the drawbridge is 260
 *   long): 200 px takes a running jump.
 * - Corridor 1's roof starts at y 290 (doc 300): from an echo's head at the
 *   corridor's mouth you could climb it and skip S1.
 * - Corridor 2's roof ends at x 1432 and the loft wall has no sill under
 *   its slit (open from y 301 down to the roof): otherwise nobody can step
 *   up from the corridor onto PB, and riding an echo on PB lodges you in
 *   the sill.
 */
export const DAILY_013: LevelDef = {
  id: 'daily-013-one-arrow',
  dayLabel: 'Daily 13 • Volley',
  title: 'One Arrow',
  subtitle: 'Three shots. Bring it home twice.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 18,
  parTimeMs: 22000,
  parMoves: 34,
  echoVault: false,
  quiver: { stun: 1, resonance: 0 },
  spawn: spawnOn(80, 440),
  platforms: [
    block('ceiling', 0, 0, 1920, 40),
    block('wall-w', 0, 40, 40, 500),
    block('wall-e', 1880, 40, 40, 500),
    // The yard: F0, the ledges up to S0 (a level shot from S0 flies at y 181
    // over the standing drawbridge and cuts its rope), and the moat.
    block('f0', 40, 440, 300),
    ledge('la', 120, 360, 80),
    ledge('lb', 200, 280, 80),
    ledge('s0', 100, 200, 80),
    // F1, corridor 1 (60 px of headroom), F2 with LR up to the loft on
    // corridor 2's roof, corridor 2, the loft wall and its slit, F3 and PB.
    block('f1', 600, 440, 940),
    block('c1-roof', 900, 290, 240, 90),
    ledge('lr', 1150, 370, 60),
    block('c2-roof', 1220, 330, 212, 50),
    block('lw-a', 1440, 40, 20, 261),
    block('pb', 1460, 399, 40, 41),
    // The bat flue: up from PB by U1 and U2 to the lip E, down the shaft
    // (x 1660–1716) past both bats, onto F4. Slits in its west wall line up
    // with the loft slit (y 311) and with PB (y 380).
    ledge('u1', 1540, 320, 80),
    ledge('u2', 1480, 250, 80),
    block('e', 1580, 190, 80, 20),
    block('fw-a', 1640, 210, 20, 91),
    block('fw-b', 1640, 321, 20, 49),
    block('fw-c', 1640, 390, 20, 10),
    block('fe', 1716, 40, 20, 358),
    block('f4', 1700, 440, 180),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    { id: 's1', x: 1020, y: 418, minX: 920, maxX: 1120, speed: 80, radius: 22 },
    {
      id: 's2',
      x: 1340,
      y: 418,
      minX: 1240,
      maxX: 1440,
      speed: 80,
      radius: 22,
    },
  ],
  key: null,
  drawbridges: [
    {
      id: 'd0',
      hingeX: 600,
      y: 440,
      length: 260,
      side: -1,
      anchor: { x: 560, y: 90 },
    },
  ],
  // Both bats hover in the flue (a 1 px flight) and bob ±40 px up it.
  bats: [
    {
      id: 'bb',
      minX: 1677,
      maxX: 1678,
      y: 280,
      startX: 1678,
      dir: 1,
      phaseDeg: 240,
    },
    {
      id: 'ba',
      minX: 1695,
      maxX: 1696,
      y: 336,
      startX: 1696,
      dir: 1,
      phaseDeg: 0,
    },
  ],
  targets: [{ id: 'tx', x: 1872, y: 421, ticks: 0, latch: true }],
  exit: {
    x: 1790,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['tx'],
    requiresKey: false,
  },
  hints: [
    'One arrow, three shots. Fetch it after the first two, inside its 6 s ring.',
    'A stunned sentinel can be walked through. Wake it fully before you stun it again.',
    'Each bat blocks the flue on its own, and a bat takes its arrow into the pit.',
    'Your echoes drop the bats. Your arrow belongs to the latch.',
  ],
};

/**
 * R0 cut 174, D0 down 246; S1 stuns 391 (echo 1), 644 (echo 2), 896 (you);
 * S2 740 (echo 2), 1005 (you). Ba falls 1145, Bb 1164; both are gone until
 * 1385, and you drop through the flue at 1236.
 */
export const DAILY_013_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Cuts the moat rope, stuns S1, drops the high bat',
      actions: [
        { kind: 'runTo', x: 150 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 240 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 118 },
        { kind: 'fire' },
        { kind: 'runTo', x: 330, maxTicks: 200 },
        { kind: 'waitForDrawbridge', id: 'd0' },
        { kind: 'runTo', x: 880 },
        { kind: 'waitUntil', tick: 368 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1180 },
        { kind: 'jumpTo', x: 1180 },
        { kind: 'jumpTo', x: 1260 },
        { kind: 'runTo', x: 1420 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1138 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
    {
      roleLabel: 'Stuns S1 and S2, drops the low bat from PB',
      actions: [
        { kind: 'waitForDrawbridge', id: 'd0' },
        { kind: 'runTo', x: 880 },
        { kind: 'waitUntil', tick: 628 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1180 },
        { kind: 'waitUntil', tick: 728 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1446 },
        { kind: 'jumpTo', x: 1480 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1124 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForDrawbridge', id: 'd0' },
    { kind: 'runTo', x: 880 },
    { kind: 'waitUntil', tick: 888 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1180 },
    { kind: 'waitUntil', tick: 988 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1446 },
    { kind: 'jumpTo', x: 1492 },
    { kind: 'jumpTo', x: 1580 },
    { kind: 'jumpTo', x: 1520 },
    { kind: 'jumpTo', x: 1610 },
    { kind: 'waitUntil', tick: 1170 },
    { kind: 'runTo', x: 1700 },
    { kind: 'runTo', x: 1760 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1790 },
  ],
};
