import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 90 · Neon Current (plans/campaign/stages/stage_090.md). A chase
 * where the water decides who's faster: a feral swims at 117 px/s (you
 * 153), so a current between the two is a wall only you can climb
 * (`feral.ts` `feralSwimInput`, `water.ts`).
 *
 * - Echo 1 dives at the quay's lip, walks the culvert under W1 and comes up
 *   through the grate onto P1: G1 opens (tick 179). Coming up through the
 *   crimson static breaks it Feral (205); it tears on P1 until 250, so G1
 *   stays open while echo 2 and then you leap over it.
 * - Echo 2 goes first and keeps running; you stay between it and the
 *   feral. Both jump the 140 px gap over C2 (the feral wades in and swims),
 *   drop into the Spill and haul across on R2 (230 px/s against −130). The
 *   feral is swept back against the Spill's west face and stays there.
 *   Both jump the millrace C3 (−200, nobody swims it), swim the outflow C4;
 *   echo 2 holds PX and you pass GX.
 *
 * Changes from the doc:
 * - The culvert let anyone past G1 (you, and any echo), so G1 and echo 1
 *   were never needed. The crimson field now starts at W1's face and fills
 *   the culvert's outlet down to its bed and up to the top of the world
 *   (x 440–640, y 0–480; doc x 500–700, y 300–400). Any echo that comes up
 *   the culvert spends ≥ 67 ticks in static (measured over every rise point
 *   and stroke cadence) and breaks; one crossing from G1 at a run spends 51
 *   (echo 2). So the clean echo for PX must pass G1, which needs echo 1 on
 *   P1. You are immune and may swim the culvert yourself.
 * - P1 is at x 480–560 (doc 560–640), where echo 1 surfaces; C1 is x 200–500
 *   (doc 200–720) with its bed at y 480 (doc 520), a 40 px culvert, and the
 *   walkway east of the grate is stone (x 500–820, with ground 1): echo 1
 *   presses P1 26 ticks before it breaks. The doc's field let a holder stand
 *   at the plate's edge, or come up under it, and leave clean.
 * - The footbridge starts at x 260 (doc 200): a one-way bridge can't be
 *   dropped through, so the 60 px gap at the lip is where echo 1 dives. You
 *   and echo 2 hop it.
 * - No Resonance Arrows (doc ×2): purifying echo 1 let one echo hold P1 and
 *   then walk on to PX. Stun 1, Anchor 2.
 * - GX has a stone lintel to the top of the world: a vault cleared it.
 * - The 0.75 s feral tear (stage 70's engine rule) widens the doc's 34-tick
 *   window: you can leave G1 up to ~20 ticks late; 30 and it catches you.
 * - The haul is released in the water (reel 34 ticks): a release after the
 *   swing starts at the waterline is a launch that drops you back into the
 *   current.
 * - Secret: from the east bank at x 1491, a 45° Anchor Arrow into the
 *   ceiling at (1294, 170), a 45° hook, 40 ticks of reel (the gold is
 *   taken on the way up) and a release land you on the bracket; jump right
 *   to the bank.
 */
export const STAGE_090: LevelDef = {
  id: 'neon-current',
  dayLabel: 'Lv 90 • Aqueduct',
  title: 'Neon Current',
  subtitle: 'Hunters swim like stones.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 15000,
  parMoves: 26,
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 0, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 380),
  platforms: [
    // Screen 1: the keepers' gate.
    block('nc-quay', 25, 380, 175),
    ledge('nc-bridge', 260, 380, 140),
    block('nc-w1top', 400, 0, 40, 300),
    block('nc-w1foot', 400, 380, 40, 60),
    {
      id: 'nc-g1',
      x: 400,
      y: 300,
      width: 40,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'nc-p1',
      behavior: 'retract',
    },
    ledge('nc-grate', 440, 380, 60),
    block('nc-walk', 500, 380, 320),
    block('nc-bed1', 200, 480, 300),
    block('nc-bed2', 820, 520, 140),
    // Screen 2: the Spill.
    block('nc-ground2', 960, 380, 240),
    block('nc-ceiling', 1160, 150, 320, 20),
    ledge('nc-bracket', 1260, 230, 80),
    block('nc-bed3', 1200, 520, 240),
    block('nc-east', 1440, 380, 320),
    block('nc-bed4', 1760, 520, 180),
    block('nc-east1b', 1940, 380, 180),
    // Screen 3: the outflow.
    block('nc-bed5', 2120, 520, 200),
    block('nc-east2', 2320, 380, 535),
    block('nc-gxtop', 2600, 0, 40, 180),
    {
      id: 'nc-gx',
      x: 2600,
      y: 180,
      width: 40,
      height: 200,
      style: 'bridge',
      controlledBySwitchId: 'nc-px',
      behavior: 'retract',
    },
  ],
  water: [
    { id: 'w-c1', x: 200, y: 400, width: 300, height: 80 },
    { id: 'w-c2', x: 820, y: 400, width: 140, height: 120 },
    { id: 'w-spill', x: 1200, y: 400, width: 240, height: 120 },
    { id: 'w-c3', x: 1760, y: 400, width: 180, height: 120 },
    { id: 'w-c4', x: 2120, y: 400, width: 200, height: 120 },
  ],
  currents: [
    { id: 'c-spill', x: 1200, y: 400, width: 240, height: 120, vx: -130 },
    { id: 'c-c3', x: 1760, y: 400, width: 180, height: 120, vx: -200 },
    { id: 'c-c4', x: 2120, y: 400, width: 200, height: 120, vx: 70 },
  ],
  riftFields: [
    {
      id: 'nc-fr',
      rect: { x: 440, y: 0, w: 200, h: 480 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 470, y: 470 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  rings: [{ id: 'nc-r2', x: 1436, y: 396, mount: 'wall' }],
  switches: [
    {
      id: 'nc-p1',
      x: 480,
      y: 380,
      width: 80,
      color: 'amber',
      label: 'Keepers’ gate',
      wirePoints: [
        { x: 520, y: 380 },
        { x: 520, y: 290 },
        { x: 420, y: 290 },
      ],
    },
    {
      id: 'nc-px',
      x: 2480,
      y: 380,
      width: 80,
      color: 'amber',
      label: 'Exit',
      wirePoints: [
        { x: 2520, y: 380 },
        { x: 2520, y: 170 },
        { x: 2620, y: 170 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1300, y: 208 },
  exit: {
    x: 2760,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Swim under the wall to reach the plate. Crimson static turns any echo that comes up through it Feral.',
    'Send echo 2 through the gate first and stay between it and the Feral.',
    'Hunters swim like stones: drop into the current, hook the ring and haul across. It can’t follow.',
  ],
};

export const STAGE_090_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Swims the culvert onto the keepers’ plate; turns Feral',
      actions: [
        { kind: 'runTo', x: 230 },
        { kind: 'runTo', x: 456, maxTicks: 200 },
        { kind: 'swimTo', x: 530 },
      ],
    },
    {
      roleLabel:
        'Through the gate first; hauls the Spill; holds the exit plate',
      actions: [
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 386 },
        { kind: 'waitForSwitch', switchId: 'nc-p1' },
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 660 },
        { kind: 'runTo', x: 800 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'runTo', x: 1190 },
        { kind: 'walk', dir: 1, ticks: 20 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 34 },
        { kind: 'chain', action: 'release' },
        { kind: 'swimTo', x: 1470 },
        { kind: 'runTo', x: 1745 },
        { kind: 'jumpTo', x: 1990 },
        { kind: 'runTo', x: 2110 },
        { kind: 'swimTo', x: 2340 },
        { kind: 'runTo', x: 2520 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'jumpTo', x: 300 },
    { kind: 'runTo', x: 358 },
    { kind: 'waitForSwitch', switchId: 'nc-p1' },
    { kind: 'runTo', x: 470 },
    { kind: 'jumpTo', x: 660 },
    { kind: 'runTo', x: 800 },
    { kind: 'jumpTo', x: 1000 },
    { kind: 'runTo', x: 1190 },
    { kind: 'walk', dir: 1, ticks: 20 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 34 },
    { kind: 'chain', action: 'release' },
    { kind: 'swimTo', x: 1470 },
    { kind: 'runTo', x: 1745 },
    { kind: 'jumpTo', x: 1990 },
    { kind: 'runTo', x: 2110 },
    { kind: 'swimTo', x: 2340 },
    { kind: 'runTo', x: 2760 },
  ],
};
