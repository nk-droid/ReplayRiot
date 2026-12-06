import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Floor top. */
const FLOOR = 420;

/**
 * Daily 62 · Relay of Strangers (plans/daily/challenges/daily_062.md),
 * Week 9 day 6. A relay daily (`relay: true`): slot 1 is today's community
 * relay ghost and you record one echo of your own. Every actor, the relay
 * too, carries one Stun Arrow that never comes back (`recover: false`) and
 * a Chain II. The route asks for three jobs before you pass (P1 holds G1
 * up, the drawbridge's rope, P2 holds G2 up) and one as you pass (the bat
 * in the tunnel). A crate on a shelf can stand in on P1. The relay guard
 * is `relayJob`: P1 lit before 20 s. Every job starts there (G1 is the only
 * way on), so any relay that took one passes, and in each case below what's
 * left fits your echo, your two arrows and the crate. One that only steps
 * on P1 and leaves passes too, and leaves your echo all three (tested).
 *
 * With the bot relay (the solution's first clone, the doc's fallback):
 * - The relay walks onto P1 (0.85 s) and stays there: G1 is up for good.
 * - Your echo walks through G1 to x 600 and shoots the rope at 45° (cut at
 *   3.2 s, the bridge is down at 4.4 s), crosses and stands on P2 (6.1 s).
 * - You follow, wait at the tunnel mouth for the bat's low westward swing,
 *   stun it with a level shot (7.7 s; it drops at x 1404), hop the sill
 *   and walk out (10.0 s).
 *
 * Other relays (pinned in `dailySecrets062.test.ts`). Replayed alone, a
 * relay gets through G1 only with the crate on P1, so one that cut the
 * rope or reached P2 used the crate first:
 * - It cut the rope and shoved the crate back off P1: your echo shoves it
 *   back on and holds P2; you stun the bat (one echo).
 * - It holds P2 (crate on P1, rope cut): you stun the bat alone (no echo).
 * - It holds P2 and dragged the crate off P1 against G1: you reel the crate
 *   back onto P1 and go alone (no echo, the doc's "No own echo").
 * - It reaches P1 late (6.9 s): your echo waits at G1 (one echo).
 *
 * Changes from the doc:
 * - The pit is 300 px (doc 240) and the drawbridge 300 px long, so
 *   everything east of it sits 60 px further east. The rope's anchor is
 *   still 60 px west of the deck's top and 100 px above it, at (880, 20).
 *   With coyote time a running jump cleared the doc's 240 px pit from its
 *   lip (on one takeoff tick of 40) and from the crate shoved to the lip
 *   (on seven): that skips the rope and frees an arrow. Nothing clears
 *   300 px from either.
 * - The bat swoops (`BatDef.swoop`), and a 16 px sill (x 1360–1380) crosses
 *   the tunnel floor. The engine's sine bat reaches only 14 px, so from
 *   the mouth you walked under the doc's bat unstunned on 88 of 280 start
 *   ticks. A swoop alone changes nothing (you never leave the floor), and
 *   with a sill but no swoop you hopped past on 86. With both, the sill
 *   makes you jump and any jump in the tunnel draws a dive: 0 of 1,680
 *   tries got through. The sill's top (y 404) is under the line a level
 *   arrow flies (y 401), so the stun still reaches the whole tunnel.
 * - The bat is hook-proof (`BatDef.hookProof`, daily 59's flag): only a
 *   Stun Arrow stops it, as the doc says. Hooking it never got you through
 *   either (0 of 140 tries), so this is a guard rather than a fix.
 * - Lintels run from G1 and G2 up to the top of the hall, and the tunnel's
 *   roof is solid up to it. The doc has 140 px portcullises and a 40 px
 *   roof slab with open air above. From the crate shoved against G1 you
 *   hopped onto the gate and over it without P1. From the crate at the
 *   tunnel mouth, 135 of 150 hops landed on the doc's slab, over the bat.
 * - The crate's ledge is a 20 px shelf. The doc's 80 × 120 block from the
 *   floor would be a wall: a jump rises 106 px, and spawn is west of it.
 * - You throw the 45° hook from x 430 (doc 420), because from 420 it clanks
 *   on the shelf's corner. Let go after 26 to 49 ticks of reel (the doc's
 *   0.4 s release window) and it tips onto P1.
 * - Arrows don't come back (`QuiverDef.recover: false`): the doc's "no
 *   second arrow".
 * - The bat starts at x 1510 flying east at phase 200° (doc 1580, west), so
 *   its low westward swing comes past the mouth as you get there (7.5 s).
 * - The doc's "cuts the rope only" relay has to put the crate on P1 to get
 *   through G1, and then shove it back off. If it leaves the crate on P1,
 *   it did P1 and the rope.
 * - Left out: the Rift Fragment reward and the weekly-set wiring (no engine
 *   fields), and the "jobs touched" markers on P1, P2 and the rope in the
 *   relay preview (the plates' lamps and the cut rope show them in play).
 */
export const DAILY_062: LevelDef = {
  id: 'daily-062-relay-of-strangers',
  dayLabel: 'Daily 34 • Scarcity',
  title: 'Relay of Strangers',
  subtitle: 'A stranger took a job. Re-split the rest.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 10000,
  parMoves: 16,
  echoVault: false,
  corruption: true,
  relay: true,
  relayJob: { event: 'switch-on:p1', beforeTick: 1200 },
  quiver: { stun: 1, resonance: 0, recover: false },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('rs-wall-w', 0, 0, 25),
    // The start floor, the crate's shelf (P1 below its east end) and G1.
    block('rs-floor-a', 25, FLOOR, 615),
    block('rs-shelf', 240, 300, 80, 20),
    block('rs-lintel-1', 520, 0, 20, 280),
    {
      id: 'g1',
      x: 520,
      y: 280,
      width: 20,
      height: 140,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p1',
    },
    // The casting pit (x 640–940, the drawbridge), the far bank and G2.
    block('rs-floor-b', 940, FLOOR, 955),
    block('rs-lintel-2', 1220, 0, 20, 280),
    {
      id: 'g2',
      x: 1220,
      y: 280,
      width: 20,
      height: 140,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p2',
    },
    // The bat tunnel: 100 px of headroom under a roof up to the top of the
    // hall, and a sill you have to hop (under the arrow line).
    block('rs-tunnel', 1300, 0, 400, 320),
    block('rs-sill', 1360, 404, 20, 16),
    block('rs-wall-e', 1895, 0, 25),
  ],
  switches: [
    {
      id: 'p1',
      x: 300,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'P1',
      wirePoints: [
        { x: 340, y: FLOOR },
        { x: 340, y: 440 },
        { x: 530, y: 440 },
        { x: 530, y: FLOOR },
      ],
    },
    {
      id: 'p2',
      x: 1020,
      y: FLOOR,
      width: 80,
      color: 'cyan',
      label: 'P2',
      wirePoints: [
        { x: 1060, y: FLOOR },
        { x: 1060, y: 440 },
        { x: 1230, y: 440 },
        { x: 1230, y: FLOOR },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c', x: 260, y: 260, size: 40 }],
  sentinels: [],
  key: null,
  drawbridges: [
    {
      id: 'db',
      hingeX: 940,
      y: FLOOR,
      length: 300,
      side: -1,
      anchor: { x: 880, y: 20 },
    },
  ],
  bats: [
    {
      id: 'b',
      minX: 1360,
      maxX: 1640,
      y: 370,
      startX: 1510,
      dir: 1,
      phaseDeg: 200,
      swoop: true,
      hookProof: true,
    },
  ],
  exit: {
    x: 1820,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Watch the stranger first. Which plate is lit, and is the rope still up?',
    'Two arrows are yours, your echo’s and your own. The rope takes one if it’s up; the bat always takes one.',
    'Any jump in the tunnel draws the bat. Stun it on its westward swing, then hop the sill.',
    'The crate can hold the amber plate. Hook it 45° from just east of the plate and let go as it tips.',
  ],
};

/**
 * Relay on P1 at 51; the echo's rope shot 147, cut 190, bridge down 262,
 * P2 366; your shot 453, the bat down 464 (x 1404); out at 600.
 */
export const DAILY_062_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // The bot relay (the doc's fallback): right onto P1, then 20 s idle.
      roleLabel: 'Holds the first gate',
      actions: [
        { kind: 'runTo', x: 326 },
        { kind: 'waitUntil', tick: 1200 },
      ],
    },
    {
      roleLabel: 'Cuts the rope, then holds the second gate',
      actions: [
        { kind: 'runTo', x: 600 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForDrawbridge', id: 'db' },
        { kind: 'runTo', x: 1046 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 560 },
    { kind: 'waitForDrawbridge', id: 'db' },
    { kind: 'runTo', x: 1160 },
    { kind: 'waitForSwitch', switchId: 'p2' },
    { kind: 'runTo', x: 1266 },
    { kind: 'face', dir: 1 },
    // Low (in the arrow's line) on its westward swing.
    { kind: 'waitForBat', id: 'b', dir: -1, maxX: 1480, minY: 385 },
    { kind: 'fire' },
    { kind: 'waitForBat', id: 'b', awake: false },
    { kind: 'runTo', x: 1310 },
    { kind: 'jumpTo', x: 1400 },
    { kind: 'runTo', x: 1850 },
  ],
};
