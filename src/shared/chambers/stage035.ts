import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 35 · The Curator's Puzzle Box (plans/campaign/stages/stage_035.md),
 * an optional vault. One room, one arrow. Echo A turns to stone on the
 * balcony crystal and jams the pendulum, whose blade sweeps the low passage
 * under the crystal-capped balcony, the only way into the box. Walk through
 * the wire so the gargoyles build a ladder of arrows in the wooden panel,
 * climb to the shelf and fire your only arrow level: it cuts the weight's
 * peg line, then the drawbridge's rope, then snaps on the lintel. Echo B
 * walks the passage, waits out the pulse laser and crosses the glass onto
 * the heavy plate beside the weight: the portcullis rises, the sentinel eats
 * it and dozes on the plate, and you drop onto the fallen bridge, duck under
 * the lintel and slip through while it sleeps.
 *
 * As built (re-laid out from the doc; see the report): the blade gates a
 * 62 px passage you can neither hop nor time; a stone lintel over the gap
 * closes the shelf's east end, stops the arrow, and leaves only the bridge's
 * 4 px of headroom, so the gap can't be jumped.
 */
export const STAGE_035: LevelDef = {
  id: 'curators-puzzle-box',
  dayLabel: 'Lv 35 • Vault • Gallery',
  title: 'The Curator’s Puzzle Box',
  subtitle: 'One shot. Make it count twice.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  maxClones: 2,
  // The doc asks 9, but Region 2 holds only five fragments (21, 22, 31, 32
  // and 33), all before this vault: like stages 15 and 29, it asks for
  // every one found so far.
  vaultUnlock: { region: 2, goldFragments: 5 },
  parAttempts: 4,
  parTimeMs: 9000,
  parMoves: 14,
  echoVault: false,
  spawn: spawnOn(60, 460),
  quiver: { stun: 1, resonance: 0, recover: false },
  platforms: [
    block('wall-l', 0, 0, 40),
    block('wall-r', 920, 0, 40),
    block('floor-a', 40, 460, 640),
    block('pit', 680, 500, 80),
    block('floor-b', 760, 460, 160),
    // The balcony: its left end is plain stone, the rest is crystal-capped,
    // and the floor runs under it through a 62 px passage.
    block('lb', 120, 368, 430, 30),
    // The firing shelf, the lintel over the bridge gap, the exit shelf.
    block('ms', 644, 300, 76, 20),
    block('lintel', 750, 0, 70, 298),
    block('el', 820, 340, 100, 20),
    { id: 'gp', x: 680, y: 460, width: 80, height: 20, style: 'glass' },
    {
      id: 'px',
      x: 830,
      y: 180,
      width: 20,
      height: 160,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'hp',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'hp',
      x: 800,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Gate',
      weight: 2,
      wirePoints: [
        { x: 880, y: 460 },
        { x: 905, y: 460 },
        { x: 905, y: 170 },
        { x: 840, y: 170 },
      ],
    },
  ],
  lasers: [
    {
      id: 'LZ',
      x1: 660,
      y1: 320,
      x2: 660,
      y2: 460,
      controlledBySwitchIds: [],
      pulse: { onTicks: 60, offTicks: 60, offsetTicks: 0 },
    },
  ],
  spikes: [
    // The only crystal the blade reaches: its left apex.
    { id: 'S1', x: 181, y: 368, width: 49, orientation: 'up' },
    { id: 'S-lb', x: 230, y: 368, width: 320, orientation: 'up' },
    { id: 'S-pit', x: 680, y: 500, width: 80, orientation: 'up' },
  ],
  crates: [
    {
      id: 'h',
      x: 840,
      y: 370,
      size: 40,
      // Up behind the exit shelf, over to the peg on the firing shelf.
      rope: [
        { x: 860, y: 370 },
        { x: 860, y: 40 },
        { x: 680, y: 40 },
        { x: 680, y: 300 },
      ],
    },
  ],
  sentinels: [
    { id: 's', x: 850, y: 434, minX: 805, maxX: 905, speed: 60, radius: 22 },
  ],
  key: null,
  pendulums: [
    {
      id: 'P',
      pivot: { x: 400, y: 160 },
      length: 260,
      amplitude: 50,
      period: 132,
      phase: 0,
    },
  ],
  tripwires: [{ id: 'W', x1: 560, x2: 600, y: 450, trapIds: ['g1', 'g2'] }],
  arrowTraps: [
    { id: 'g1', x: 553, y: 410, dir: 1 },
    { id: 'g2', x: 553, y: 350, dir: 1 },
  ],
  panels: [{ id: 'PW', x: 620, y: 330, width: 24, height: 120 }],
  drawbridges: [
    {
      id: 'DB',
      hingeX: 720,
      y: 340,
      length: 100,
      side: 1,
      anchor: { x: 700, y: 300 },
    },
  ],
  exit: {
    x: 885,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The blade guards the only way in, and there’s no room to jump it. Stone stops it.',
    'Walk through the wire and let the gargoyles build your ladder.',
    'One arrow, two ropes: fire level from the shelf, left of the peg.',
    'The gate needs two bodies. The sentinel will take the second one’s place.',
  ],
};

export const STAGE_035_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Turns to stone at the blade’s apex',
      actions: [
        { kind: 'jumpTo', x: 140 },
        { kind: 'runTo', x: 186 },
      ],
    },
    {
      roleLabel: 'Weighs the gate plate, then feeds the sentinel',
      actions: [
        { kind: 'waitForPendulum', id: 'P', until: 'halted' },
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 330 },
        { kind: 'waitForLaser', laserId: 'LZ', on: true },
        { kind: 'waitForLaser', laserId: 'LZ', on: false },
        { kind: 'runTo', x: 830 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForPendulum', id: 'P', until: 'halted' },
    { kind: 'runTo', x: 600 },
    { kind: 'waitForArrowSteps', panelId: 'PW', count: 2 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'jumpTo', x: 660 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'waitForDrawbridge', id: 'DB' },
    { kind: 'runTo', x: 736 },
    { kind: 'waitForSwitch', switchId: 'hp' },
    { kind: 'runTo', x: 890 },
  ],
};
