import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 33 · Gallery of Statues (plans/campaign/stages/stage_033.md). Three
 * needs, three bodies: stone, wood, stone. Echo A turns to stone on the
 * balcony crystal at the pendulum's left apex and pins it high. Echo B walks
 * the passage under it, pushes the crate to the corridor wall as the step,
 * walks through the wire under the low ceiling and reaches the crystal bed
 * before the gargoyle's arrow: its statue is the arrow's stop and the only
 * step across the bed. You follow: the crate, the wire (the arrow snaps on
 * stone), the statue's head, over the bed, the portal.
 *
 * As built: as in stage 31, the pendulum's floor runs through a 90 px
 * passage under the crystal-capped balcony shelf (no jumping the blade) and
 * it swings in 2.4 s (no running through behind it). The low ceiling ends
 * 52 px short of the crystal so you can climb the statue, and the crystal is
 * a 210 px bed rather than 40 px, so only the statue's head gets you across.
 */
export const STAGE_033: LevelDef = {
  id: 'gallery-of-statues',
  dayLabel: 'Lv 33 • Hall of the Petrified',
  title: 'Gallery of Statues',
  subtitle: 'Arrows break on stone. Aim for the heart.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 12000,
  parMoves: 16,
  echoVault: false,
  spawn: spawnOn(60, 420),
  quiver: { stun: 3, resonance: 0 },
  platforms: [
    block('floor', 25, 420, 855),
    // The step and the balcony shelf over the pendulum's floor zone.
    ledge('st', 100, 340, 60),
    block('b1', 160, 300, 500, 30),
    // The upper corridor, its low ceiling and the end wall.
    block('ug', 880, 300, 1000),
    block('ceiling', 980, 160, 168, 80),
    block('end', 1880, 0, 40),
  ],
  switches: [],
  lasers: [],
  spikes: [
    // The only crystal the blade reaches: its left apex.
    { id: 'S1', x: 200, y: 300, width: 50, orientation: 'up' },
    { id: 'S1-shelf', x: 250, y: 300, width: 410, orientation: 'up' },
    // The crystal bed across the corridor.
    { id: 'S2', x: 1200, y: 300, width: 210, orientation: 'up' },
  ],
  crates: [{ id: 'c-1', x: 700, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  // The doc's reliquary: it hangs over the crate's corner out of every
  // jump's reach. The balcony shelf blocks the doc's shot from the blade's
  // floor, so cut its cord looking back from the corridor's west end (a 45°
  // shot from archer centre x 920–990) and fetch it from the floor.
  goldFragment: { x: 740, y: 120, hangFrom: { x: 740, y: 20 } },
  pendulums: [
    {
      id: 'P',
      pivot: { x: 480, y: 40 },
      length: 340,
      amplitude: 50,
      period: 144,
      phase: 0,
    },
  ],
  tripwires: [{ id: 'W', x1: 1000, x2: 1140, y: 290, trapIds: ['g-hall'] }],
  arrowTraps: [{ id: 'g-hall', x: 1860, y: 275, dir: -1 }],
  exit: {
    x: 1500,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only stone stops the blade, and the only crystal it reaches is on the balcony.',
    'The crate is the step up to the corridor. It can’t come any further.',
    'The second echo must beat its own arrow to the crystal bed: stone stops arrows.',
    'Climb the statue and wait on its head for the arrow to snap, then jump the bed.',
  ],
};

export const STAGE_033_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Onto the step, then straight across the balcony onto the crystal
      // while the blade is on its far swing.
      roleLabel: 'Turns to stone at the blade’s apex',
      actions: [
        { kind: 'jumpTo', x: 130 },
        { kind: 'jumpTo', x: 196 },
      ],
    },
    {
      // Under the pinned blade, pushes the crate to the wall, climbs, and
      // beats its own arrow to the crystal bed.
      roleLabel: 'Turns to stone in the arrow’s path',
      actions: [
        { kind: 'waitForPendulum', id: 'P', until: 'halted' },
        { kind: 'runTo', x: 826 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'jumpTo', x: 905 },
        { kind: 'runTo', x: 1196 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForPendulum', id: 'P', until: 'halted' },
    { kind: 'wait', ticks: 60 },
    { kind: 'runTo', x: 790 },
    { kind: 'jumpTo', x: 860 },
    { kind: 'jumpTo', x: 905 },
    { kind: 'runTo', x: 1160 },
    { kind: 'jumpTo', x: 1192 },
    { kind: 'wait', ticks: 40 },
    { kind: 'runTo', x: 1215 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: 1505 },
  ],
};
