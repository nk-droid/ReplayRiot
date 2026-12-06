import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Floor top, the echo riser's top, the high ledge's top and the lever's. */
const FLOOR = 420;
const RISER_TOP = 390;
const HL_TOP = 256;
const LEVER_Y = 250;

/** The plates' wires meet over the store gate. */
const GATE_X = 1700;
const RAIL_Y = 40;

/**
 * Daily 60 · One Chain (plans/daily/challenges/daily_060.md), Week 9 day 4.
 * A room built for chains, and only you carry one (`ChainKitDef.runnerOnly`:
 * an echo replays its recorded CHAIN presses as dry presses, and its HUD
 * slot shows a crossed-out chain). The store gate wants W held, H at
 * weight 2 and lever L flipped; the echoes do it with bodies and arrows,
 * and your Chain II does only the two jobs nothing else can.
 *
 * - Echo 1 walks west and jumps onto the glass riser by the wall (1.5 s):
 *   echo glass, so only an echo stands on it. It is the step until 2.1 s,
 *   then walks east under the ledge, hops where the crate will lie and
 *   stands on H's east end (6.2 s).
 * - Echo 2 jumps onto echo 1's head on the riser and from there onto the
 *   high ledge HL, treads W (2.4 s) and shoots a level Stun Arrow (2.5 s)
 *   that flips L travelling right (3.4 s): the lever's leaf opens.
 * - You throw 45° up into the iron crate's face from x 820 (2.4 s), reel
 *   it off its shelf and let go as it tips (2.95 s): it drops onto H. Hop
 *   it, hook ring R 45° from the gap's lip (5.9 s), reel a little, swing
 *   and let go at 20° (6.95 s), and walk through both leaves. Exit at 472
 *   (7.9 s).
 *
 * Changes from the doc:
 * - The kit is `chain: { tier: 2, runnerOnly: true }` (the doc's
 *   `echoChains: false`; new engine flag). With a chain for everyone echo
 *   A hauled itself up the bait ring onto W and echo B reeled the crate
 *   onto H: no step, 384 ticks (tested). A chainless echo's press beside a
 *   tied knot still unties it (there are no posts here).
 * - The step stands on a 30 px riser of echo glass and HL is 164 px up
 *   (doc 120 over a floor step). Chain II tows the iron crate (Medium) at
 *   a walk, and its top is 2 px higher than a grounded echo's head, so on
 *   the doc's floor step the crate was as good a step: you towed it to the
 *   ledge, echo A climbed it onto W, echo B stood on H and you towed it
 *   back (975 ticks, tested). The crate and you fall through the riser;
 *   an echo on an echo there reaches 174 px.
 * - The riser and HL are against the west wall and you spawn at x 300
 *   (doc: spawn 80, HL 320–440). Echo glass across the walk would stop
 *   any echo whose recording walked through it: you record, and you pass
 *   the glass.
 * - L sits on a 32 px bracket at y 250 (doc 276): HL's level arrow flies
 *   at y 237 (a body's centre; from the doc's ledge it flew at 281, under
 *   the doc's lever). Floor arrows and floor jumps pass under the bracket.
 * - W is a bellows plate: only a body treading it counts, never the crate
 *   (on W it would leave H to two echoes, and no echo need climb).
 * - H is x 920–1040 (doc 960–1080): the crate tips off the shelf at x 958
 *   and slides toward you while you reel. Letting go anywhere in a
 *   27-tick window (0.45 s) lands it on H; the doc's plate gave 11.
 * - The store gate is two leaves at x 1700 and 1740 (y 300–420 as the
 *   doc): the plates' leaf (W and H) and the lever's (open once L is
 *   flipped), since a door opens only with every circuit on and a lever's
 *   circuit is on while it's armed. No swing from R clears them (tested).
 * - The bait ring is at (250, 205) over HL's east end (doc 380, 200): a
 *   45° throw from the floor at x 446 clears HL's corner and hauls you up
 *   onto W, which goes dark again when you leave.
 * - Alternative (the doc's): your chain flips L from x 941 before the
 *   crate, and echo 2 only treads W: 577 ticks.
 * - Left out: the Riveted Link reward and the recording-order badge on
 *   the HUD slots.
 */
export const DAILY_060: LevelDef = {
  id: 'daily-060-one-chain',
  dayLabel: 'Daily 36 • Scarcity',
  title: 'One Chain',
  subtitle: 'A room built for three chains. You carry the only one.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 9000,
  parMoves: 18,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0 },
  chain: { tier: 2, showArc: true, runnerOnly: true },
  spawn: spawnOn(300, FLOOR),
  platforms: [
    block('oc-wall-w', 0, 0, 25),
    block('oc-floor', 25, FLOOR, 1275),
    // The echo riser: echo glass, so only an echo stands on it (you and
    // the iron crate pass through). An echo on an echo on it reaches HL.
    {
      id: 'oc-riser',
      x: 25,
      y: RISER_TOP,
      width: 90,
      height: FLOOR - RISER_TOP,
      style: 'stone',
      solidFor: 'echoes',
    },
    { id: 'oc-hl', x: 135, y: HL_TOP, width: 120, height: 20, style: 'stone' },
    // The lever's wall bracket: a jump from below bonks it.
    {
      id: 'oc-bracket',
      x: 744,
      y: LEVER_Y,
      width: 32,
      height: 12,
      style: 'stone',
    },
    // The iron crate's shelf hangs off a pillar from the ceiling.
    { id: 'oc-shelf', x: 1000, y: 240, width: 100, height: 20, style: 'stone' },
    { id: 'oc-pillar', x: 1100, y: 0, width: 40, height: 260, style: 'stone' },
    block('oc-far', 1520, FLOOR, 375),
    block('oc-wall-e', 1895, 0, 25),
    // The store gate's two leaves: the plates' (W and H held) and the
    // lever's (open once L is flipped).
    {
      id: 'G',
      x: GATE_X,
      y: 300,
      width: 20,
      height: FLOOR - 300,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'W',
      controlledBySwitchIds: ['W', 'H'],
    },
    {
      id: 'GL',
      x: GATE_X + 40,
      y: 300,
      width: 20,
      height: FLOOR - 300,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 'L',
    },
  ],
  switches: [
    {
      id: 'W',
      x: 135,
      y: HL_TOP,
      width: 120,
      color: 'amber',
      label: 'W',
      // Treaded only: a body standing on it, never the crate.
      bellows: true,
      wirePoints: [
        { x: 195, y: HL_TOP },
        { x: 195, y: RAIL_Y },
        { x: GATE_X + 10, y: RAIL_Y },
        { x: GATE_X + 10, y: 300 },
      ],
    },
    {
      id: 'H',
      x: 920,
      y: FLOOR,
      width: 120,
      color: 'amber',
      label: 'H',
      weight: 2,
      wirePoints: [
        { x: 1030, y: FLOOR },
        { x: 1030, y: 300 },
        { x: 1160, y: 300 },
        { x: 1160, y: RAIL_Y + 8 },
        { x: GATE_X + 10, y: RAIL_Y + 8 },
      ],
    },
  ],
  levers: [{ id: 'L', x: 760, y: LEVER_Y, state: 'right', targets: ['GL'] }],
  lasers: [],
  spikes: [],
  crates: [{ id: 'IC', x: 1000, y: 200, size: 40, material: 'iron' }],
  rings: [
    // The bait: a haul up to HL, but you can't stay there.
    { id: 'bait', x: 250, y: 205 },
    { id: 'R', x: 1480, y: 216 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only you carry a chain: your echoes’ chain slots are empty. They can be steps, weights and archers.',
    'Only an echo stands on the glass riser. An echo standing on an older echo there reaches the high ledge.',
    'A level arrow from the high ledge flies into the lever. Then the step can walk to the heavy plate.',
  ],
};

export const DAILY_060_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Step on the riser, then the second weight on H',
      actions: [
        { kind: 'runTo', x: 150 },
        { kind: 'jumpTo', x: 86 },
        { kind: 'waitUntil', tick: 125 },
        { kind: 'runTo', x: 870, maxTicks: 400 },
        { kind: 'jumpTo', x: 1016 },
        { kind: 'runTo', x: 1018 },
      ],
    },
    {
      roleLabel: 'Climbs the step, holds W and shoots the lever',
      actions: [
        { kind: 'runTo', x: 150 },
        { kind: 'waitUntil', tick: 70 },
        { kind: 'jumpTo', x: 86 },
        { kind: 'jumpTo', x: 195 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 820, maxTicks: 400 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 40 },
    { kind: 'jumpTo', x: 1020 },
    { kind: 'runTo', x: 1290, maxTicks: 400 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 24 },
    { kind: 'waitForSwing', dir: 1, angleDeg: 20 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
  ],
};
