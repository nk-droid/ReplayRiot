import type { BatDef, LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * A chime bat over a casting pit: it swoops at anyone in the air over its
 * pit (`BatDef.swoop`) and a hook flies past it (`BatDef.hookProof`).
 */
const pitBat = (
  id: string,
  minX: number,
  startX: number,
  dir: 1 | -1,
  phaseDeg: number
): BatDef => ({
  id,
  minX,
  maxX: minX + 80,
  y: 380,
  startX,
  dir,
  phaseDeg,
  swoop: true,
  hookProof: true,
});

/**
 * Daily 59 · Two Arrows, Three Ropes (plans/daily/challenges/daily_059.md),
 * Week 9 day 3. Every actor carries two Stun Arrows and none come back
 * (`QuiverDef.recover: false`). The route asks for seven shots: rope 1 (the
 * drawbridge over pit 1), bat B1 over pit 2, rope 2 (W2 onto P2), B2 over
 * pit 3, B3 over pit 4, rope 3 (W3 onto P3) and the timer bullseye TT. The
 * vault gate EG opens only while P2 and P3 are weighed and TT is lit. Six
 * arrows, so rope 3 burns: a chain tied at the post, through the brazier's
 * flame, to the column ring turns hot after 1 s, and its line crosses
 * rope 3 (`fire.ts`).
 *
 * - Echo 1 cuts rope 1 with a 45° shot from x 180 (the bridge is down at
 *   151), walks onto platform A and stuns B1 with a level shot (262).
 * - Echo 2 jumps pit 2 on that stun, cuts rope 2 at 45° from x 783 (W2
 *   drops into its socket onto P2, 391), walks to B's east end and stuns
 *   B2 as you get there (455).
 * - You jump pit 2 on the same stun (B1's 4 s carry two jumpers) and pit 3
 *   on echo 2's, stun B3 from platform C (528) and jump pit 4. Hook the
 *   ring at 45° from the post and tie off (610): the line heats in the
 *   flame and burns rope 3 (667), and W3 drops into its socket onto P3
 *   (690). Light TT at 45° from x 1604 (748) and walk through the gate
 *   (776, 12.9 s).
 *
 * Changes from the doc:
 * - The bats swoop (`BatDef.swoop`). The engine's plain sine bats have a
 *   14 px reach: past the doc's B1 a lone runner timed the pit-2 jump on
 *   237 of 301 takeoff ticks. Swooping, none of 301 survives at any pit,
 *   and an echo jumping into the pit as bait opens no window.
 * - The bats are hook-proof (`BatDef.hookProof`, an engine addition): any
 *   chime bat is a Light chain target. Echo 1 hooked B1 from A's west end,
 *   reeled it in and held it on a 40 px leash while you hopped it and
 *   jumped pit 2, with echo 1's second arrow still unspent. Every actor's
 *   chain could do a bat's job, which breaks the count.
 * - W2 and W3 drop into 40 px floor sockets onto plates only a weight
 *   presses (`blocksOnly`). The doc's P2 is a plain 80 px plate, and its
 *   "W3 dropped" signal has no engine field, so P3 is the latch. On the
 *   doc's floor plate, echo 2 and you walked on east and shoved the landed
 *   W2 off P2 (at 413), and the gate stayed shut. In a socket each weight
 *   sits flush, and you walk on over it.
 * - A flue hangs over the brazier (x 1480–1520, down to y 318). With the
 *   doc's layout one level jump-shot from platform B (x 850) cut rope 2
 *   and rope 3 at once. Without the flue, the same shot from an echo's
 *   head on B still does. The hot chain and the doc's 45° rope-3 shot from
 *   beside the post pass under the flue.
 * - Rope 2 can only be cut from platform B, so echo 2 has to cross pit 2
 *   (the doc's route, where B1's stun serves two jumpers). A rigging beam
 *   (x 830–850, down to y 260) stops 45° shots from A, and W2 hangs 16 px
 *   higher (top 284, doc 300), out of reach of level jump-shots from the
 *   floor. Without the beam a 45° shot from A cut rope 2; with the doc's
 *   W2, a level jump-shot from A did, under the beam. A 45° shot from B's
 *   west end (up to x 790, the doc's toe-mark) still crosses it.
 * - The stone column reaches down to y 265 (doc 220). With the doc's
 *   column you could jump onto hung W3, and a level jump-shot from its top
 *   cut rope 3 and lit TT with one arrow, so nobody needed the hot chain.
 * - The post is at x 1450 and the ring at (1640, 211) (doc 1440 and
 *   (1640, 200)): knot to ring is 269 px, inside Chain II's 280 (the doc's
 *   is 284). W3 hangs 20 px lower (top 320, doc 300), because a hung crate
 *   is a Fixed chain target. At the doc's height the 45° hook bit W3's
 *   corner instead of the ring, and the hot chain burned nothing.
 * - The pits are bottomless: a stunned bat falls out of the world and
 *   re-forms on its path 4 s after the hit (the doc's 3 s on the pit floor
 *   and 1 s rise; its floors would sit below the 540 px world).
 * - The brazier is a wall basket over the floor with no pedestal block. A
 *   pedestal would only add a 40 px hurdle between the post and the
 *   bullseye spot.
 * - B2 starts at x 1090 heading west at phase 200°, so it dips through
 *   hand height just as echo 2 reaches B's east end. B1 and B3 keep phase
 *   0 (B1 dips through y 396 at 4.4 s, as the doc asks).
 * - Left out: the Spare Quiver reward and the weekly-set wiring (no engine
 *   fields), the lost arrow's spark in the pit, and any mark on the bats
 *   to show that hooks pass them (the hints say so).
 */
export const DAILY_059: LevelDef = {
  id: 'daily-059-two-arrows-three-ropes',
  dayLabel: 'Daily 52 • Scarcity',
  title: 'Two Arrows, Three Ropes',
  subtitle: 'Six arrows, seven shots. Fire takes the last rope.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 13000,
  parMoves: 24,
  echoVault: false,
  corruption: true,
  quiver: { stun: 2, resonance: 0, recover: false },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(80, 420),
  platforms: [
    block('tr-ceiling', 0, 0, 1920, 40),
    block('tr-wall-w', 0, 40, 25),
    // The start floor, pit 1 (the drawbridge), platform A, pit 2 (B1).
    block('tr-start', 25, 420, 195),
    block('tr-a', 500, 420, 120),
    // The rigging beam: A's 45° shots meet it before rope 2; B's pass under.
    block('tr-beam', 830, 40, 20, 220),
    // Platform B, with W2's socket (P2 at its bottom), pit 3 (B2), C,
    // pit 4 (B3), and platform E with W3's socket (P3).
    block('tr-b', 760, 420, 120),
    block('tr-b-socket', 880, 460, 40),
    block('tr-b2', 920, 420, 80),
    block('tr-c', 1140, 420, 120),
    block('tr-e', 1400, 420, 140),
    block('tr-e-socket', 1540, 460, 40),
    block('tr-e2', 1580, 420, 315),
    // The brazier's flue: no level arrow from the west reaches rope 3 above
    // y 318. The hot chain's line passes under it.
    block('tr-hood', 1480, 40, 40, 278),
    // The ring's column, down to y 265: level shots over hung W3 snap on it
    // before the bullseye.
    block('tr-col', 1640, 40, 20, 225),
    // The vault gate's frame (TT is on its face) and the gate itself.
    block('tr-frame', 1760, 40, 20, 240),
    {
      id: 'eg',
      x: 1760,
      y: 280,
      width: 20,
      height: 140,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p2',
      controlledBySwitchIds: ['p2', 'p3', 'tt'],
    },
    block('tr-wall-e', 1895, 40, 25),
  ],
  switches: [
    {
      id: 'p2',
      x: 880,
      y: 460,
      width: 40,
      color: 'amber',
      label: 'P2',
      blocksOnly: true,
      wirePoints: [
        { x: 900, y: 470 },
        { x: 900, y: 500 },
        { x: 1770, y: 500 },
        { x: 1770, y: 420 },
      ],
    },
    {
      id: 'p3',
      x: 1540,
      y: 460,
      width: 40,
      color: 'amber',
      label: 'P3',
      blocksOnly: true,
      wirePoints: [
        { x: 1560, y: 470 },
        { x: 1560, y: 510 },
        { x: 1770, y: 510 },
        { x: 1770, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'w2', x: 880, y: 284, size: 40, hangFrom: { x: 900, y: 40 } },
    { id: 'w3', x: 1540, y: 320, size: 40, hangFrom: { x: 1560, y: 40 } },
  ],
  sentinels: [],
  key: null,
  drawbridges: [
    {
      id: 'db',
      hingeX: 500,
      y: 420,
      length: 280,
      side: -1,
      anchor: { x: 440, y: 80 },
    },
  ],
  bats: [
    pitBat('b1', 650, 650, 1, 0),
    pitBat('b2', 1030, 1090, -1, 200),
    pitBat('b3', 1290, 1290, 1, 0),
  ],
  targets: [{ id: 'tt', x: 1760, y: 240, ticks: 240 }],
  braziers: [{ id: 'br', x: 1480, y: 320, w: 40, h: 60 }],
  posts: [{ id: 'post', x: 1450, y: 420 }],
  rings: [{ id: 'ring', x: 1640, y: 211, mount: 'wall' }],
  exit: {
    x: 1820,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Two arrows each, and none come back. Count the shots: three ropes, three bats, one bullseye.',
    'A hook passes these bats, and any jump over a pit draws its bat. One stun lasts long enough for two jumpers.',
    'Tie your chain at the post, through the brazier, to the ring. In a second it glows hot and burns the rope it crosses.',
    'Burn the rope first, then light the bullseye: the gate needs both weights down and the target lit.',
  ],
};

/**
 * Rope 1 cut 79, bridge down 151; B1 stunned 262 (echo 2 jumps at 281, you
 * at 311 and land on its head); W2 cut 364, on P2 391; B2 stunned 455 (you
 * jump at 456); B3 stunned 528 (you jump at 539); chain tied 610, hot and
 * rope 3 burnt 667, W3 on P3 690; TT lit 748; out at 776.
 */
export const DAILY_059_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Cuts rope 1, stuns B1 for the jumpers',
      actions: [
        { kind: 'runTo', x: 180 },
        { kind: 'fire', up: true },
        { kind: 'waitForDrawbridge', id: 'db' },
        // A's west end, clear of the jumpers' run-up. B1 dips through hand
        // height as the arrow gets there.
        { kind: 'runTo', x: 525 },
        { kind: 'waitUntil', tick: 246 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Crosses on B1, cuts rope 2, stuns B2',
      actions: [
        { kind: 'waitForDrawbridge', id: 'db' },
        { kind: 'runTo', x: 600 },
        { kind: 'waitForBat', id: 'b1', awake: false },
        { kind: 'jumpTo', x: 783 },
        { kind: 'fire', up: true },
        // W2 falls past the socket's lip: let it land before walking on.
        { kind: 'waitForSwitch', switchId: 'p2' },
        { kind: 'runTo', x: 985 },
        { kind: 'waitUntil', tick: 446 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForDrawbridge', id: 'db' },
    { kind: 'runTo', x: 560 },
    { kind: 'waitUntil', tick: 300 },
    { kind: 'runTo', x: 600 },
    { kind: 'jumpTo', x: 800 },
    { kind: 'waitForSwitch', switchId: 'p2' },
    { kind: 'runTo', x: 975 },
    { kind: 'waitForBat', id: 'b2', awake: false },
    { kind: 'jumpTo', x: 1180 },
    { kind: 'runTo', x: 1200 },
    { kind: 'waitUntil', tick: 506 },
    { kind: 'fire' },
    { kind: 'waitForBat', id: 'b3', awake: false },
    { kind: 'runTo', x: 1240 },
    { kind: 'jumpTo', x: 1440 },
    // The hot chain: hook the ring at 45° from the post and tie off.
    { kind: 'runTo', x: 1450 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 1522 },
    // Burn, then light: TT's 4 s start once W3 is down.
    { kind: 'waitForSwitch', switchId: 'p3' },
    { kind: 'runTo', x: 1604 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1854, maxTicks: 300 },
  ],
};
