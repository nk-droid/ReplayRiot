import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 10 · Lever Logic (Clockmaker's Workshop). A floor lever under a
 * 60 px tunnel roof drives the clockwork door: every body walking east
 * through it shuts the door, every body walking west reopens it, and nobody
 * can jump it. The last body through decides, so echo A walks east with
 * everyone, waits in the bay, then walks home west (reopening the door) to
 * hold Gate I's plate. Echo B crosses early and holds Gate II's plate.
 */
export const STAGE_010: LevelDef = {
  id: 'workshop-lever-logic',
  dayLabel: 'Lv 10 • Clockmaker’s Workshop',
  title: 'Lever Logic',
  subtitle: 'The lever remembers who went through last.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 15000,
  parMoves: 10,
  echoVault: false,
  teaches: ['lever'],
  spawn: spawnOn(300, 420),
  platforms: [
    block('ll-floor-w', 25, 420, 1215),
    // The cellar: 80 px deep, under the trapdoor L2 drives.
    block('ll-cellar', 1240, 500, 80),
    block('ll-floor-e', 1320, 420, 575),
    // The escapement tunnel: 60 px of clearance, so nobody clears L1's zone.
    block('ll-tunnel-roof', 560, 180, 320, 180),
    {
      id: 'gate-1',
      x: 1000,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-escape',
      behavior: 'retract',
    },
    // Open while L2 is armed right (its start); a body walking east through
    // L2 slams it shut, a body hopping L2 leaves the cellar open.
    {
      id: 'trapdoor',
      x: 1240,
      y: 420,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'lever-l2',
      behavior: 'retract',
    },
    {
      id: 'gate-2',
      x: 1640,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-pallet',
      behavior: 'retract',
    },
    // The clockwork door: open while L1 is armed right.
    {
      id: 'door-l1',
      x: 1760,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'lever-l1',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-escape',
      x: 80,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Gate I',
      wirePoints: [
        { x: 120, y: 420 },
        { x: 120, y: 150 },
        { x: 1020, y: 150 },
        { x: 1020, y: 180 },
      ],
    },
    {
      id: 'p-pallet',
      x: 1480,
      y: 420,
      width: 80,
      color: 'cyan',
      label: 'Gate II',
      wirePoints: [
        { x: 1520, y: 420 },
        { x: 1520, y: 150 },
        { x: 1660, y: 150 },
        { x: 1660, y: 180 },
      ],
    },
  ],
  levers: [
    {
      id: 'lever-l1',
      x: 720,
      y: 420,
      state: 'right',
      targets: ['door-l1'],
    },
    { id: 'lever-l2', x: 1160, y: 420, state: 'right', targets: ['trapdoor'] },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1850,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Walking through a lever knocks it over. Walking back knocks it back.',
    'The last one through decides. Make it an echo walking home.',
    'Everyone else crosses first and waits by the first gate.',
  ],
};

export const STAGE_010_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // East through L1 with everyone, then home west through it (door
      // open) to hold Gate I's plate.
      roleLabel: 'Walks home last',
      actions: [
        { kind: 'runTo', x: 940 },
        { kind: 'waitUntil', tick: 360 },
        { kind: 'runTo', x: 106, maxTicks: 400 },
      ],
    },
    {
      // Crosses early, waits at Gate I, then holds Gate II's plate.
      roleLabel: 'Gate II holder',
      actions: [
        { kind: 'runTo', x: 950 },
        { kind: 'waitForSwitch', switchId: 'p-escape', maxTicks: 700 },
        { kind: 'runTo', x: 1506 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 960 },
    { kind: 'waitForSwitch', switchId: 'p-escape', maxTicks: 700 },
    { kind: 'runTo', x: 1610 },
    { kind: 'waitForSwitch', switchId: 'p-pallet', maxTicks: 300 },
    { kind: 'runTo', x: 1840 },
  ],
};
