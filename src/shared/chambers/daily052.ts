import { gearHound } from '../hounds';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Hand height on a pylon (top 340): sockets, relay nodes and N's lug. */
const HAND = 321;
/** The canal's surface and bed: 40 px deep, so a hound in it wades. */
const SURFACE = 380;
const BED = 420;
/** The west quay's east edge, where the canal starts. */
const WEST = 660;
/** Pylon P1 (relay R1), pylon P2 (relay R2) and the gate pylon E. */
const P1 = 820;
const P2 = 1060;
const PYLON_W = 80;
const E = 1450;
const E_W = 60;
/** The grate you drop through into the mouth, and the glass lip after it. */
const GRATE = E + E_W;
const LIP = GRATE + 30;
/** The east quay's west edge; the hounds patrol from 20 px in. */
const QUAY = 1624;

/**
 * Daily 52 · Live Current (plans/daily/challenges/daily_052.md), Week 8
 * day 3. The power canal is electric (`electricWater.ts`) while the storm
 * engine's node N feeds it. Three chains, node to relay to relay to the
 * gate socket ES, take the charge out of the water and open the exit gate.
 * Until then the live canal is the only thing that kills the two gear
 * hounds on the far quay (`WaterDef.killsMedium`), and once it is dead a
 * hound that falls in wades the canal mouth you must swim. So the last
 * link waits for the second hound.
 *
 * - Echo 1 jumps to P1 and, standing at R1's socket, hooks N's lug and
 *   ties (link 1, 145): R1's node goes live.
 * - Echo 2 jumps over R1's live node to P2, hooks R1's node from R2's
 *   socket and ties (link 2, 206), then cuts the drawbridge rope with a 45°
 *   Resonance Arrow (268; down at 340). It jumps R2's live node onto the
 *   deck and walks to E's east end as bait: H2 charges off the quay and
 *   fries (496), then H1 (551).
 * - You follow echo 2 to the deck's east end at ES, wait for both hounds,
 *   hook R2's lug (568) and tie: the water goes dead and gate G opens.
 *   Through the grate into the mouth, swim under the glass lip against the
 *   current, climb onto the quay and leave (744, 12.4 s).
 *
 * Changes from the doc:
 * - Relays are a socket plus an arc node wired to it (`switchId`): no new
 *   object. The water is charged by N's dip, a second node cut while ES is
 *   fed (`cutBySwitchIds`), in place of the doc's `divertedBy`; cutting N
 *   itself would kill link 1 and the circuit with it. The water dies the
 *   tick the circuit closes (the doc's 0.5 s fade is left out).
 * - Links are thrown, not carried: a hooked chain is as long as its bite,
 *   so the doc's 30 px hook at N can't reach R1. Each link is hooked level
 *   from its socket at the node it bridges.
 * - Engine: `WaterDef.killsMedium`. Live electric water only put Medium
 *   enemies to sleep (2 s after the last touch), so the doc's trap held
 *   the hounds asleep on the bed until the circuit closed and let them up
 *   behind you.
 * - The canal is 40 px deep (doc 120), its mouth roofed by a glass lip
 *   16 px over the water, entered through a grate under echo glass. In the
 *   doc's deep canal a hound that falls into dead water is stuck on the
 *   bed under you, so tying early (and baiting both hounds in, or not)
 *   did as well as the trap: all 42 timings tested escaped. Shallow, a
 *   hound in dead water wades the mouth and catches the swimmer; the lip
 *   and the grate stop you breaching over it (with no lip, 40 of 42
 *   escaped). The echo glass keeps echoes out: echo 2 stepping in after
 *   its bait was eaten by H1, which dozed 3 s while you swam past (all 16
 *   timings tested).
 * - No Stun Arrows (doc: 4). Tying early and stunning each hound as it
 *   landed in the dead mouth let you swim past (8 of 21 timings). The
 *   rope takes a Resonance Arrow.
 * - P2 to E is 310 px (doc 220): a running jump clears 246 px, and one or
 *   two echoes standing at P2's lip as a step reach x 1433. R2's hook
 *   point is a lug 34 px out over the gap so ES stays in Chain II's 280 px.
 *   The gatehouse roofs the 114 px from E to the quay (the doc's 200 px
 *   gap was jumpable) and the quay itself, and keeps the gate low.
 * - Layout: the hounds patrol x 1644–1796 on a quay from x 1624, so they
 *   see all of E (their cone) while a hound in the mouth sees none of it
 *   or of ES; exit at x 1880 behind G (x 1820, a 60 px gate under the
 *   roof).
 * - Left out: the relay glow ramp, the HUD circuit diagram, the hounds'
 *   swim animation and the Spark Arrow reward (no engine field).
 */
export const DAILY_052: LevelDef = {
  id: 'daily-052-live-current',
  dayLabel: 'Daily 56 • Deep Water',
  title: 'Live Current',
  subtitle: 'Wire the lightning. Kill first, then close the circuit.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 22000,
  parMoves: 28,
  echoVault: false,
  corruption: true,
  quiver: { stun: 0, resonance: 2 },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(300, 360),
  platforms: [
    block('lc-quay-w', 25, 360, WEST - 25),
    block('lc-bed', WEST, BED, QUAY - WEST),
    block('lc-p1', P1, 340, PYLON_W),
    block('lc-p2', P2, 340, PYLON_W),
    block('lc-e', E, 340, E_W),
    // The drop from E into the mouth: a grate nobody rises back through,
    // under echo glass (only the living go down).
    {
      id: 'lc-grate',
      x: GRATE,
      y: 340,
      width: LIP - GRATE,
      height: 24,
      style: 'ledge',
      oneWay: 'down',
    },
    {
      id: 'lc-echo-pane',
      x: GRATE,
      y: 340,
      width: LIP - GRATE,
      height: 10,
      style: 'stone',
      solidFor: 'echoes',
    },
    // The gatehouse over the canal mouth and the quay, and its glass lip
    // (hounds see through it) hanging to 16 px over the water.
    block('lc-gatehouse', LIP, 0, 1840 - LIP, 300),
    {
      id: 'lc-lip',
      x: LIP,
      y: 300,
      width: QUAY - 30 - LIP,
      height: 64,
      style: 'glass',
    },
    block('lc-quay-e', QUAY, 360, 1920 - QUAY),
    {
      id: 'G',
      x: 1820,
      y: 300,
      width: 20,
      height: 60,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'ES',
    },
  ],
  water: [
    {
      id: 'canal',
      x: WEST,
      y: SURFACE,
      width: QUAY - WEST,
      height: BED - SURFACE,
      lethal: 'electric',
      chargedBy: 'N-dip',
      killsMedium: true,
    },
  ],
  currents: [
    {
      x: WEST,
      y: SURFACE,
      width: QUAY - WEST,
      height: BED - SURFACE,
      vx: -60,
    },
  ],
  arcNodes: [
    // The storm engine's terminal at the canal's west wall, hooked by the
    // brass lug on its insulated drop-cable.
    { id: 'N', x: WEST + 14, y: 372, r: 12, lug: { x: WEST + 14, y: HAND } },
    // Where it dips into the canal: cut while the circuit is complete.
    {
      id: 'N-dip',
      x: WEST + 8,
      y: 404,
      r: 10,
      lug: null,
      cutBySwitchIds: ['ES'],
    },
    // Relay heads: each node is live while its own socket is fed.
    { id: 'R1n', x: P1 + PYLON_W + 4, y: HAND, switchId: 'R1s' },
    {
      id: 'R2n',
      x: P2 + PYLON_W + 4,
      y: HAND,
      switchId: 'R2s',
      lug: { x: P2 + PYLON_W + 34, y: HAND },
    },
  ],
  sockets: [
    { id: 'R1s', x: P1 + 14, y: HAND },
    { id: 'R2s', x: P2 + 14, y: HAND },
    { id: 'ES', x: E + 4, y: HAND },
  ],
  drawbridges: [
    {
      id: 'DB',
      hingeX: E,
      y: 340,
      length: E - P2 - PYLON_W,
      side: -1,
      anchor: { x: 1340, y: 10 },
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    gearHound({
      id: 'H1',
      x: QUAY + 20,
      y: 360,
      minX: QUAY + 20,
      maxX: 1796,
      dir: 1,
    }),
    gearHound({
      id: 'H2',
      x: 1796,
      y: 360,
      minX: QUAY + 20,
      maxX: 1796,
      dir: -1,
    }),
  ],
  key: null,
  exit: {
    x: 1880,
    y: 360,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The node feeds the canal. Three chains (node to relay, relay to relay, relay to the gate socket) take the charge out of the water and open the gate.',
    'Stand at a socket and hook the node it should carry. A relay only passes on what it is fed.',
    'Hounds charge whatever they see on the gate pylon, off the quay. Live water kills them; dead water does not. Tie the last link after the second one.',
  ],
};

/** Quay to P1, landing west of R1's node; P1 to P2 over it. */
const TO_P1: WaypointAction[] = [
  { kind: 'runTo', x: 640 },
  { kind: 'jumpTo', x: 840 },
];
const TO_P2: WaypointAction[] = [
  { kind: 'runTo', x: 860 },
  { kind: 'jumpTo', x: 1074 },
];
/** P2 over R2's live node onto the deck, then along it to `x`. */
const DECK = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 1080 },
  { kind: 'jumpTo', x: 1260 },
  { kind: 'runTo', x },
];

export const DAILY_052_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Link 1: N to relay R1',
      actions: [
        ...TO_P1,
        { kind: 'runTo', x: P1 + 14 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Link 2 (R1 to R2), the rope, then bait on E',
      actions: [
        ...TO_P1,
        ...TO_P2,
        { kind: 'runTo', x: P2 + 14 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'resonance' },
        { kind: 'waitForDrawbridge', id: 'DB' },
        ...DECK(1500),
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    ...TO_P1,
    ...TO_P2,
    { kind: 'waitForDrawbridge', id: 'DB' },
    ...DECK(E - 6),
    { kind: 'face', dir: -1 },
    // Both hounds over the edge (and fried), then link 3.
    { kind: 'waitForSentinel', sentinelId: 'H2', gone: true, maxTicks: 900 },
    { kind: 'waitForSentinel', sentinelId: 'H1', gone: true, maxTicks: 900 },
    { kind: 'wait', ticks: 12 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: GRATE + 15 },
    { kind: 'swimTo', x: QUAY + 26, maxTicks: 600 },
    { kind: 'runTo', x: 1880, maxTicks: 300 },
  ],
};
