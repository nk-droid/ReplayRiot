import type { LaserDef, LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A rock mass from the top of the world down to `bottom` (a cave roof). */
const roof = (
  id: string,
  x: number,
  width: number,
  bottom: number,
  extra: Partial<PlatformDef> = {}
): PlatformDef => ({ ...block(id, x, 0, width, bottom), ...extra });

/** A 1 s on / 1 s off pulse laser hung from the roof at y 200. */
const pulse = (
  id: string,
  x: number,
  y2: number,
  offsetTicks = 0
): LaserDef => ({
  id,
  x1: x,
  y1: 200,
  x2: x,
  y2,
  controlledBySwitchIds: [],
  pulse: { onTicks: 60, offTicks: 60, ...(offsetTicks ? { offsetTicks } : {}) },
});

/**
 * Stage 104 · Dark Seams (plans/campaign/stages/stage_104.md). Region 6
 * opens in the dark: gloom covers everything past the cave mouth, so spikes,
 * beams and the sentinel's body show only near a light (you and each echo
 * glow 80 px; a lantern crystal lights 200 px for 6 s once an arrow strikes
 * it). Terrain always reads, and what you've lit stays chalked.
 *
 * - Echo 1, the step: lights lc-1 from the spawn, jumps the hidden spikes
 *   S1, passes PL1 on its off beat and stands at the seam's lip. Its head
 *   is the step up to the crystal shelf over the 280 px spike bed.
 * - Echo 2, the lamp-bearer and gate-holder: lights the seam's lantern
 *   lc-2 at 45°, climbs echo 1, crosses from the shelf on PL2's off beat,
 *   lights lc-4 and passes PL3, lights the gallery's lantern lc-3 and drops
 *   into the plate pit at the gallery mouth: the far gate opens, and its
 *   head is the floor.
 * - You follow 2 s behind in borrowed light (you light nothing): over S1
 *   and PL1, up echo 1 to the shelf, over PL2 and PL3, over echo 2's head,
 *   then stun the sentinel in the low gallery as it comes close and run
 *   through it while it sleeps, under the open gate. 15 s.
 *
 * Changes from the doc (no echo may die in the intended solution):
 * - The doc's statue (echo 1 jumps into the bed and petrifies) is a living
 *   step: echo 1 stands at the lip and a crystal shelf (x 1270–1340, y 300,
 *   120 px up: out of a jump's reach from the floor) hangs over the bed.
 *   Up echo 1's head onto the shelf, then across on PL2's off beat.
 * - The doc's bait (echo 2 eaten on p-dark, the dozing sentinel holds the
 *   gate) is a gate-holder: p-dark lies in a 40 × 38 pit at the gallery
 *   mouth (x 2060–2100, doc x 2240–2320 in the patrol), out of the
 *   sentinel's reach and outside the lane it hunts echoes in, and counts
 *   only bodies (`enemyWeight: 'none'`). You stun the sentinel and pass it
 *   while it sleeps (2 s). Its 80 px headroom still stops every jump over
 *   it (brute-forced). Mind lc-3: it sits in the patrol and catches a shot
 *   at a sentinel beyond it.
 * - Roofs come down from the top of the world (the doc's 40 px slabs left
 *   room above them for an Echo Vault over the seam, the spur and the
 *   gallery), and the seam's roof is crystal (an Anchor Arrow snaps, so no
 *   anchor swing over the bed saves echo 1).
 * - Secret: the gold glints in a crack in the seam's roof right over the
 *   lip (x 1120–1160): ride echo 1 while it hops there and vault off its
 *   head at the top of its hop. lc-2 lights the crack.
 */
export const STAGE_104: LevelDef = {
  id: 'dark-seams',
  dayLabel: 'Lv 104 • Caverns',
  title: 'Dark Seams',
  subtitle: 'Hazards hide in the gloom. Your echoes carry light.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 7,
  parTimeMs: 24000,
  parMoves: 30,
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(60, 420),
  teaches: ['gloom', 'lantern-crystal'],
  platforms: [
    // Screen 1: the cave mouth (lit) and the first seam.
    block('ds-f1', 25, 420, 1135),
    roof('ds-ceil1', 160, 960, 200, { material: 'crystal' }),
    // Screen 2: the spike bed under a crystal roof, with the shelf over it.
    block('ds-bed', 1160, 420, 280),
    roof('ds-ceil2', 1160, 440, 200, { material: 'crystal' }),
    { ...ledge('ds-shelf', 1270, 300, 70), material: 'crystal' },
    block('ds-f2', 1440, 420, 620),
    // The gate plate's pit at the gallery mouth: whoever holds it is floor.
    block('ds-pit', 2060, 458, 40),
    block('ds-f3', 2100, 420, 755),
    roof('ds-spur', 1840, 80, 200),
    // Screen 3: the low gallery (80 px of headroom) and its gate.
    roof('ds-low', 2100, 640, 340),
    {
      id: 'gate-dark',
      x: 2740,
      y: 340,
      width: 40,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'p-dark',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-dark',
      x: 2060,
      y: 458,
      width: 40,
      color: 'amber',
      label: 'Gate',
      enemyWeight: 'none',
      wirePoints: [
        { x: 2080, y: 458 },
        { x: 2080, y: 476 },
        { x: 2760, y: 476 },
        { x: 2760, y: 420 },
      ],
    },
  ],
  lasers: [
    pulse('pl1', 700, 420),
    pulse('pl2', 1400, 360, 30),
    pulse('pl3', 1880, 420),
  ],
  spikes: [
    { id: 's1', x: 400, y: 420, width: 120, orientation: 'up' },
    { id: 's2', x: 1160, y: 420, width: 280, orientation: 'up' },
  ],
  crates: [],
  sentinels: [
    {
      id: 'st-dark',
      x: 2380,
      y: 398,
      minX: 2180,
      maxX: 2620,
      speed: 100,
      radius: 22,
    },
  ],
  key: null,
  gloom: [{ x: 160, y: 0, w: 2720, h: 540 }],
  lanterns: [
    { id: 'lc-1', x: 560, y: 390 },
    { id: 'lc-2', x: 1240, y: 240 },
    { id: 'lc-4', x: 1800, y: 390 },
    { id: 'lc-3', x: 2440, y: 395 },
  ],
  goldFragment: { x: 1140, y: 140 },
  exit: {
    x: 2800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Hazards hide in the gloom. Shoot the lantern crystals: what you light stays chalked.',
    'No jump crosses the seam. An echo standing at its lip is the step up to the shelf.',
    'The gate holds only while someone stands on its plate. The sentinel never reaches the mouth.',
    'Stun the sentinel when its eye is close, and run while it sleeps.',
  ],
};

/** Screen 1: over S1, through PL1 on its off beat. */
const firstSeam: WaypointAction[] = [
  { kind: 'runTo', x: 372 },
  { kind: 'jumpTo', x: 560 },
  { kind: 'runTo', x: 660 },
  { kind: 'waitForLaser', laserId: 'pl1', on: false, maxTicks: 130 },
  { kind: 'runTo', x: 760 },
];

/** Up echo 1's head to the shelf, then across the bed on PL2's off beat. */
const seam: WaypointAction[] = [
  { kind: 'runTo', x: 1100 },
  { kind: 'jumpTo', x: 1146, holdJumpTicks: 8 },
  { kind: 'jumpTo', x: 1300, maxTicks: 120 },
  { kind: 'waitForLaser', laserId: 'pl2', on: false, maxTicks: 130 },
  { kind: 'jumpTo', x: 1470 },
];

/** Screen 2 east: run to PL3 and through it on its off beat. */
const throughPl3: WaypointAction[] = [
  { kind: 'runTo', x: 1840 },
  { kind: 'waitForLaser', laserId: 'pl3', on: false, maxTicks: 130 },
  { kind: 'runTo', x: 1940 },
];

export const STAGE_104_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Lights the first seam and stands at the lip: the step',
      actions: [
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...firstSeam,
        { kind: 'runTo', x: 1148 },
      ],
    },
    {
      roleLabel: 'Carries the light over echo 1 and holds the gate plate',
      actions: [
        ...firstSeam,
        { kind: 'runTo', x: 1079 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'resonance' },
        ...seam,
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...throughPl3,
        { kind: 'runTo', x: 2036 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'runTo', x: 2080 },
      ],
    },
  ],
  finalPlayer: [
    ...firstSeam.slice(0, 3),
    { kind: 'waitUntil', tick: 300 },
    ...firstSeam.slice(4),
    ...seam,
    ...throughPl3,
    { kind: 'runTo', x: 2130 },
    { kind: 'fire' },
    { kind: 'runTo', x: 2840, maxTicks: 400 },
  ],
};
