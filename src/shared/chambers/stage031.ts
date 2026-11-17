import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 31 · The Long Swing (plans/campaign/stages/stage_031.md). Three
 * pendulums sweep the gallery floor, which runs through low passages under
 * crystal-capped shelves. Echo 1 turns to stone on the balcony crystal at
 * P1's left apex and pins it high. Echo 2 walks under it, climbs the stair
 * (inside P1's other apex) to the high gallery and drops through the gap
 * onto the spiked plinth between the twin blades: one statue stops both.
 * You walk the floor beneath all three.
 *
 * As built: the passages are only 90 px tall (the shelves' undersides are
 * at y 330), so nobody can jump over a low blade, and the swings are faster
 * (P1 2.4 s, the twins 2.2 s) so nobody can run through behind a blade.
 */
export const STAGE_031: LevelDef = {
  id: 'the-long-swing',
  dayLabel: 'Lv 31 • Pendulums',
  title: 'The Long Swing',
  subtitle: 'A blade that strikes stone stops dead.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 17000,
  parMoves: 14,
  echoVault: false,
  teaches: ['pendulum'],
  spawn: spawnOn(60, 420),
  quiver: { stun: 3, resonance: 0 },
  platforms: [
    block('floor', 25, 420, 1855),
    // Screen 1: the step and the balcony shelf over P1's floor zone.
    block('st1', 140, 340, 80, 20),
    block('b1', 220, 300, 510, 30),
    ledge('stair1', 820, 340, 80),
    ledge('stair2', 820, 280, 80),
    // Screen 2: the high gallery ends over the gap above the plinth.
    ledge('gallery', 820, 220, 530),
    ledge('niche-hi', 920, 72, 160),
    block('shelf-a', 1000, 300, 330, 30),
    block('plinth', 1334, 340, 60, 20),
    block('shelf-b', 1398, 300, 322, 30),
    block('end', 1880, 0, 40),
  ],
  switches: [],
  lasers: [],
  spikes: [
    // The only crystal P1's blade reaches: its left apex.
    { id: 'sp-b1', x: 280, y: 300, width: 50, orientation: 'up' },
    // The rest of the shelves are crystal-capped: no walking over the blades.
    { id: 'sp-shelf', x: 330, y: 300, width: 400, orientation: 'up' },
    { id: 'sp-shelf-a', x: 1000, y: 300, width: 330, orientation: 'up' },
    { id: 'sp-plinth', x: 1334, y: 340, width: 60, orientation: 'up' },
    { id: 'sp-shelf-b', x: 1398, y: 300, width: 322, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1000, y: 58 },
  pendulums: [
    {
      id: 'P1',
      pivot: { x: 560, y: 40 },
      length: 340,
      amplitude: 50,
      period: 144,
      phase: 0,
    },
    {
      id: 'P2a',
      pivot: { x: 1180, y: 120 },
      length: 260,
      amplitude: 45,
      period: 132,
      phase: 0,
    },
    {
      id: 'P2b',
      pivot: { x: 1548, y: 120 },
      length: 260,
      amplitude: 45,
      period: 132,
      phase: 0,
    },
  ],
  exit: {
    x: 1790,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'You can’t outrun a blade, and there’s no room to jump it. Stone stops it.',
    'Step onto the balcony crystal while the blade is away: the statue pins it high.',
    'The twin blades meet over one spiked plinth. Drop onto it from the gallery.',
  ],
};

export const STAGE_031_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Up the step and the balcony; onto the crystal while P1 is away.
      roleLabel: 'Turns to stone at P1’s apex',
      actions: [
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 236 },
        { kind: 'runTo', x: 275 },
      ],
    },
    {
      // Under the pinned blade, up the stair, along the gallery, and off
      // its end between blade visits onto the plinth.
      roleLabel: 'Turns to stone on the twins’ plinth',
      actions: [
        { kind: 'waitForPendulum', id: 'P1', until: 'halted' },
        { kind: 'runTo', x: 840 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'runTo', x: 1330 },
        { kind: 'waitForPendulum', id: 'P2a', until: 'rightApex' },
        { kind: 'runTo', x: 1366 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForPendulum', id: 'P1', until: 'halted' },
    { kind: 'runTo', x: 990 },
    { kind: 'waitForPendulum', id: 'P2a', until: 'halted' },
    { kind: 'waitForPendulum', id: 'P2b', until: 'halted' },
    { kind: 'runTo', x: 1795, maxTicks: 600 },
  ],
};
