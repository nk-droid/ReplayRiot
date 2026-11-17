import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 55 · Crusher Corridor (plans/campaign/stages/stage_055.md). The
 * sand-presses: three crushers with three rhythms. Echo 1 hooks lever L1
 * level from the edge of the first spikes right after C1 slams (the line
 * runs under C1's head) and the pull opens door D1; it jumps the spikes on
 * C1's beat, walks to C2, which never rests, and steps onto the spikes
 * under it while the head glows. It turns to stone and C2's next slam
 * jams on the statue, for good. Echo 2 follows, hops onto the statue and
 * over C2's spikes under the jammed head, makes the running jump over sp3,
 * and hooks iron crate IC from the brace plate as C3 lifts. You join its
 * reel: two chains drag IC into C3's footprint onto seal P3, which jams
 * C3 and holds D3 and the exit. Hop IC under the head and walk out.
 *
 * Engine pieces: crusher jams were already in `machines.ts` (a statue or an
 * iron crate under the head as a slam begins stops it); `crusher-jam` adds
 * the teach card.
 *
 * Changes from the doc:
 * - L1 stands on the far end of sp1 (x 420, doc 470 past it). A running jump
 *   over sp1 comes down through the doc's L1 moving right, which knocks a
 *   pulled lever back and shut D1 behind whoever pulled it. On the spikes no
 *   body touches it; only the chain flips it, still across C1's footprint.
 *   A pull hauls you 6 px, so throw from x ≤ 276 (doc: the spike edge).
 * - Crushers are lethal for `slamTicks` 60 (the doc's slam, hold and rise)
 *   after a 30-tick glow. C1: every 150 from tick 0; C2: every 90 from 70
 *   (up only during its glow); C3: every 120 from 30 (doc 150: up 60 ticks,
 *   not 90).
 * - The exit is wired to P3 too, D3 sits right behind IC (x 2450, doc 2600)
 *   and the exit is at x 2800 (doc 2760). An echo standing on P3 holds it
 *   until the next slam crushes it; with the doc's 1.5 s beat and exit
 *   160 px past D3 you got out in that window with no iron. Now the exit is
 *   85 ticks past D3 and C3 is up 60. The 20 px between IC and D3 also
 *   leaves no room to push IC from behind.
 * - sp3 is 160 px (doc 180). Floor spikes give no coyote time: a jump
 *   carries ~195 px and needs ~20 of them to get on and off the strip.
 * - P3 is x 2310–2380 (doc 2300–2380): you pressed the doc's P3 from the
 *   brace's front edge.
 * - No `waitForCrusher` waypoint: the script waits on the crusher clock.
 * - Left out: the strongbox and its gold fragment (a wooden crate pushed
 *   onto P3 would also hold it until C3 flattened it), the jammed head's
 *   shudder, the "cut" spark label, sand heaps, the hourglass crack.
 */
export const STAGE_055: LevelDef = {
  id: 'crusher-corridor',
  dayLabel: 'Lv 55 • Hourglass Vault',
  title: 'Crusher Corridor',
  subtitle: 'Jam the clock with what you can’t lose.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  hourglassCrackStage: 4,
  width: 2880,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 15000,
  parMoves: 22,
  echoVault: false,
  teaches: ['crusher-jam'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('ceiling', 25, 0, 2830, 40),
    block('floor', 25, 420, 2830),
    ledge('sb-shelf', 110, 330, 80),
    block('lintel-d1', 760, 40, 20, 260),
    {
      id: 'd1',
      x: 760,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'l1',
      behavior: 'retract',
    },
    block('lintel-d3', 2450, 40, 20, 260),
    {
      id: 'd3',
      x: 2450,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-3',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-3',
      x: 2310,
      y: 420,
      width: 70,
      color: 'amber',
      label: 'Press plate',
      wirePoints: [
        { x: 2345, y: 420 },
        { x: 2345, y: 470 },
        { x: 2460, y: 470 },
        { x: 2460, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'sp1', x: 300, y: 420, width: 160, orientation: 'up' },
    { id: 'sp2', x: 1200, y: 420, width: 160, orientation: 'up' },
    { id: 'sp3', x: 1720, y: 420, width: 160, orientation: 'up' },
  ],
  crates: [
    { id: 'strongbox', x: 120, y: 298, size: 32 },
    { id: 'ic', x: 2390, y: 380, size: 40, material: 'iron' },
  ],
  goldFragment: { region: 3, x: 340, y: 396, insideCrateId: 'strongbox' },
  sentinels: [],
  key: null,
  crushers: [
    {
      id: 'c1',
      x: 300,
      width: 80,
      topY: 260,
      bottomY: 420,
      periodTicks: 150,
      firstSlamTick: 0,
      slamTicks: 60,
    },
    {
      id: 'c2',
      x: 1200,
      width: 160,
      topY: 260,
      bottomY: 420,
      periodTicks: 90,
      firstSlamTick: 70,
      slamTicks: 60,
    },
    {
      id: 'c3',
      x: 2300,
      width: 80,
      topY: 260,
      bottomY: 420,
      periodTicks: 120,
      firstSlamTick: 30,
      slamTicks: 60,
    },
  ],
  levers: [{ id: 'l1', x: 420, y: 420, state: 'left', targets: ['d1'] }],
  braces: [{ id: 'br', x: 2260, y: 420, width: 40 }],
  exit: {
    x: 2800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-3'],
    requiresKey: false,
  },
  hints: [
    'Pull the lever right after the first crusher slams, or the head cuts your chain.',
    'The second crusher never rests. A statue under it jams it for good.',
    'Iron jams a crusher too. Reel it in from the brace with your echo, right after a slam.',
  ],
};

/** From the spawn over sp1 (C1 up), through D1, over the statue and sp2, over sp3. */
const TO_BRACE: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 240 },
  { kind: 'waitUntil', tick: 80 },
  { kind: 'runTo', x: 284 },
  { kind: 'jumpTo', x: 520 },
  { kind: 'runTo', x: 1150 },
  { kind: 'waitUntil', tick: 342 },
  { kind: 'jumpTo', x: 1192 },
  { kind: 'jumpTo', x: 1410 },
  { kind: 'runTo', x: 1706 },
  { kind: 'jumpTo', x: 1920 },
  { kind: 'runTo', x: 2286 },
  // C3 slams 630–690: hook IC as its head lifts.
  { kind: 'waitUntil', tick: 692 },
  { kind: 'chain', action: 'fire' },
];

export const STAGE_055_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Pulls lever L1 under C1, becomes C2’s statue',
      actions: [
        { kind: 'runTo', x: 276 },
        { kind: 'waitUntil', tick: 60 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 1 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 520 },
        { kind: 'runTo', x: 1176 },
        { kind: 'waitUntil', tick: 312 },
        { kind: 'runTo', x: 1220 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Braced reeler on iron crate IC',
      actions: [...TO_BRACE, { kind: 'chain', action: 'reel', ticks: 24 }],
    },
  ],
  finalPlayer: [
    ...TO_BRACE,
    { kind: 'chain', action: 'reel', ticks: 18 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 2400 },
    { kind: 'runTo', x: 2800, maxTicks: 200 },
  ],
};
