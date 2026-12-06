import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 15 · The Clockmaker's Drawer (Clockmaker's Workshop, optional
 * vault). No spare bodies: every echo works twice. The desk top is two
 * echo-heights up, so echo 1 stands on the weight-2 seal plate under the
 * desk's west edge and echo 2 climbs onto its head: a tower that also
 * weighs the plate. You climb both and jump up through the desk, hop the
 * crate and push it back west off the edge, so it lands on the plate
 * beside echo 1 (2/2: the drawer front opens). Echo 2, no longer a step,
 * hops down and walks under the desk into the beam, shorting it for 2 s
 * while you cross it on the desk top.
 */
export const STAGE_015: LevelDef = {
  id: 'workshop-clockmakers-drawer',
  dayLabel: 'Lv 15 • Vault • Clockmaker’s Workshop',
  title: 'The Clockmaker’s Drawer',
  subtitle: 'No spare bodies. Every echo works twice.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  maxClones: 2,
  // The doc's 4 Region 1 fragments: stages 1, 3, 6 and 14 hold one each,
  // so this asks for every fragment the Gatehold has.
  vaultUnlock: { region: 1, goldFragments: 4 },
  parAttempts: 6,
  parTimeMs: 8000,
  parMoves: 9,
  echoVault: false,
  teaches: [],
  spawn: spawnOn(60, 420),
  platforms: [
    block('cd-floor', 25, 420, 910),
    // The desk top: one-way, 160 px up, open floor beneath it.
    ledge('desk', 480, 260, 420),
    // The lintel over the drawer front: nobody jumps the front.
    block('cd-lintel', 760, 100, 175, 60),
    {
      id: 'drawer-front',
      x: 780,
      y: 160,
      width: 20,
      height: 100,
      style: 'bridge',
      controlledBySwitchId: 'p-seal',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-seal',
      x: 400,
      y: 420,
      width: 120,
      color: 'amber',
      label: 'Seal',
      weight: 2,
      wirePoints: [
        { x: 460, y: 420 },
        { x: 460, y: 40 },
        { x: 790, y: 40 },
        { x: 790, y: 100 },
      ],
    },
  ],
  lasers: [
    {
      id: 'laser-drawer',
      x1: 720,
      y1: 120,
      x2: 720,
      y2: 420,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [],
  crates: [{ id: 'cr-drawer', x: 520, y: 220, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 860,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The bottom of your tower can hold a plate too.',
    'Not every push goes forward.',
    'A step that’s done stepping can still walk into a beam.',
  ],
};

export const STAGE_015_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Stands on the seal plate under the desk's west edge, forever.
      roleLabel: 'Tower base, seal weight',
      actions: [{ kind: 'runTo', x: 484 }],
    },
    {
      // Climbs onto echo 1, holds still while you climb and push, then
      // walks off east (a hop would bump the crate on the desk) and on
      // under the desk into the beam.
      roleLabel: 'Tower top, shorts the beam',
      actions: [
        { kind: 'runTo', x: 456 },
        { kind: 'jumpTo', x: 484 },
        { kind: 'waitUntil', tick: 234 },
        { kind: 'runTo', x: 740 },
      ],
    },
  ],
  finalPlayer: [
    // Up the tower once echo 2 stands on echo 1, then up through the desk
    // far enough west to clear the crate's top when you hop it.
    { kind: 'runTo', x: 430 },
    { kind: 'waitUntil', tick: 140 },
    { kind: 'jumpTo', x: 484 },
    { kind: 'jumpTo', x: 474, holdJumpTicks: 22 },
    { kind: 'jumpTo', x: 580 },
    // Push it back west off the edge: it drops onto the seal beside echo 1.
    { kind: 'runTo', x: 494 },
    { kind: 'runTo', x: 690 },
    { kind: 'waitForLaser', laserId: 'laser-drawer', on: false, maxTicks: 200 },
    { kind: 'runTo', x: 850 },
  ],
};
