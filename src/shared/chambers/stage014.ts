import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A crumbling slab, 80 × 20. */
const crumble = (id: string, x: number, y: number): PlatformDef => ({
  id,
  x,
  y,
  width: 80,
  height: 20,
  style: 'stone',
  crumble: true,
});

/**
 * Stage 14 · Escapement (Clockmaker's Workshop). Two segments split by the
 * first Sundial Beacon.
 * 1. The pallet pan: Gate 1 opens only while two bodies weigh the pan at the
 *    bottom of a shaft under a crumbling trapdoor. Both echoes stand side by
 *    side on the trapdoor and drop onto the pan; you jump the drive pit, hop
 *    the trapdoor, cross the crumbling spans over the abyss, pass Gate 1 and
 *    touch the beacon.
 * 2. The spring escapement: echo A pushes the escapement crate onto pad A
 *    (it flies onto shelf Q and holds Gate 2), then rides pad S2 into the
 *    shaft laser L1 and shorts it; echo B rides through the dead beam and
 *    walks into deck laser L2; you ride S2 inside L1's window and pass L2
 *    inside its window.
 *
 * The doc's secret: a crate brought past the beacon (`cr-loft`, carried
 * into segment 2) is pushed off the drop onto pad S4 and sprung onto lipped
 * shelf HS, a step up into the gear loft. S4 and HS sit at the foot of the
 * drop, before the escapement crate and pad A (the doc had them past pad A,
 * which springs any crate onto Q first): a carried crate pushed off the drop
 * either rests at the foot or flies onto HS, and never jams the escapement
 * crate. An echo standing on HS is also a step into the loft. The arch over
 * Gate 2 keeps the loft from clearing it.
 */
export const STAGE_014: LevelDef = {
  id: 'workshop-escapement',
  dayLabel: 'Lv 14 • Clockmaker’s Workshop',
  title: 'Escapement',
  subtitle: 'Touch the sundial and the Tower keeps the moment.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 22000,
  parMoves: 19,
  echoVault: false,
  spawn: spawnOn(60, 380),
  segments: [
    {
      id: 'pallet-pan',
      title: 'The Pallet Pan',
      spawn: spawnOn(60, 380),
      maxClones: 2,
      beacon: { x: 1760, y: 380 },
    },
    {
      id: 'spring-escapement',
      title: 'The Spring Escapement',
      spawn: spawnOn(1746, 380),
      maxClones: 2,
    },
  ],
  platforms: [
    // Segment 1. The trapdoor comes before the floors either side of it,
    // so a body straddling floor and trapdoor reads as on the floor.
    crumble('td-pallet', 600, 380),
    block('ex-floor-w1', 25, 380, 255),
    // The drive pit (x 280–440) is open to the bottom of the world.
    block('ex-floor-w2', 440, 380, 160),
    // The pallet shaft: the pan lies 120 px under the trapdoor.
    block('ex-shaft', 600, 500, 80),
    block('ex-floor-e1', 680, 380, 80),
    // The abyss (x 760–1120), spanned by two crumbling slabs.
    crumble('s1', 800, 380),
    crumble('s2', 960, 380),
    block('ex-floor-e2', 1120, 380, 800),
    {
      id: 'gate-1',
      x: 1520,
      y: 140,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-pallet',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Segment 2: the floor 80 px down, lipped shelf HS and the gear loft over
    // pad S4, shelf Q over pad A, Gate 2, the spring shaft under the one-way
    // deck, and the upper deck.
    block('ex-floor-2', 1920, 460, 1120),
    ledge('shelf-q', 2340, 240, 80),
    ledge('shelf-hs', 1980, 220, 120),
    block('ex-lip-w', 1980, 200, 10, 20),
    block('ex-lip-e', 2090, 200, 10, 20),
    ledge('gear-loft', 2000, 90, 120),
    block('ex-gate2-arch', 2560, 0, 40, 100),
    {
      id: 'gate-2',
      x: 2560,
      y: 100,
      width: 40,
      height: 360,
      style: 'bridge',
      controlledBySwitchId: 'p-esc',
      behavior: 'retract',
      skin: 'portcullis',
    },
    ledge('deck', 2720, 220, 320),
    block('ex-deck', 3040, 220, 775),
  ],
  switches: [
    {
      id: 'p-pallet',
      x: 600,
      y: 500,
      width: 80,
      color: 'amber',
      label: 'Pallet',
      weight: 2,
      wirePoints: [
        { x: 640, y: 500 },
        { x: 740, y: 500 },
        { x: 740, y: 110 },
        { x: 1540, y: 110 },
        { x: 1540, y: 140 },
      ],
    },
    {
      id: 'p-esc',
      x: 2350,
      y: 240,
      width: 60,
      color: 'cyan',
      label: 'Escapement',
      wirePoints: [
        { x: 2380, y: 240 },
        { x: 2380, y: 80 },
        { x: 2580, y: 80 },
        { x: 2580, y: 100 },
      ],
    },
  ],
  springs: [
    { id: 'spring-s4', x: 2020, y: 460, power: 1 },
    { id: 'spring-a', x: 2360, y: 460, power: 1 },
    { id: 'spring-s2', x: 2760, y: 460, power: 1 },
  ],
  lasers: [
    {
      id: 'laser-shaft',
      x1: 2720,
      y1: 300,
      x2: 2840,
      y2: 300,
      controlledBySwitchIds: [],
    },
    {
      id: 'laser-deck',
      x1: 3200,
      y1: 100,
      x2: 3200,
      y2: 220,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [],
  crates: [
    { id: 'cr-loft', x: 1300, y: 340, size: 40 },
    { id: 'cr-esc', x: 2240, y: 420, size: 40 },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 2060, y: 66 },
  exit: {
    x: 3640,
    y: 220,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Two echoes side by side on the trapdoor: the pan needs both.',
    'A lit sundial keeps the moment: your echoes clear, the world stays.',
    'The pad under the shaft throws you through its beam. Short it first, then ride.',
  ],
};

/** Over the drive pit. */
const DRIVE_PIT: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 260 },
  { kind: 'jumpTo', x: 460 },
];

/** Segment 2: down from the beacon over pad S4, over pad A, through Gate 2. */
const TO_GATE_2: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 1900 },
  { kind: 'jumpTo', x: 2150 },
  { kind: 'runTo', x: 2324 },
  { kind: 'waitForSwitch', switchId: 'p-esc', maxTicks: 300 },
  { kind: 'jumpTo', x: 2470 },
];

export const STAGE_014_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          // West half of the trapdoor; drops onto the pan with it.
          roleLabel: 'Pan weight (west)',
          actions: [...DRIVE_PIT, { kind: 'runTo', x: 616 }],
        },
        {
          // East half, beside echo A, never on its head.
          roleLabel: 'Pan weight (east)',
          actions: [...DRIVE_PIT, { kind: 'runTo', x: 660 }],
        },
      ],
      finalPlayer: [
        ...DRIVE_PIT,
        { kind: 'runTo', x: 580 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'jumpTo', x: 1160 },
        { kind: 'waitForSwitch', switchId: 'p-pallet', maxTicks: 400 },
        { kind: 'runTo', x: 1270 },
        { kind: 'jumpTo', x: 1360 },
        { kind: 'runTo', x: 1760 },
      ],
    },
    {
      clones: [
        {
          // Pushes the crate onto pad A (it flies onto Q and holds Gate 2),
          // then rides pad S2 into the shaft beam.
          roleLabel: 'Springs the crate, shorts L1',
          actions: [...TO_GATE_2, { kind: 'runTo', x: 2780 }],
        },
        {
          // A beat behind: through the dead beam onto the deck, into L2.
          roleLabel: 'Shorts L2',
          actions: [
            ...TO_GATE_2,
            { kind: 'wait', ticks: 18 },
            { kind: 'runTo', x: 2780 },
            { kind: 'runTo', x: 3260 },
          ],
        },
      ],
      finalPlayer: [
        ...TO_GATE_2,
        { kind: 'wait', ticks: 36 },
        { kind: 'runTo', x: 2780 },
        { kind: 'runTo', x: 3150 },
        {
          kind: 'waitForLaser',
          laserId: 'laser-deck',
          on: false,
          maxTicks: 200,
        },
        { kind: 'runTo', x: 3630, maxTicks: 400 },
      ],
    },
  ],
};
