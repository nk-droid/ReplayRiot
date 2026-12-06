import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { coneLamp } from '../corruption';
import { gearHound } from '../hounds';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 79 · Forbidden Folio (plans/campaign/stages/stage_079.md), a vault
 * (9 gold fragments from the Hollow Deep). The folio cage needs PA and PB.
 *
 * - Echo 1 passes the Loop mote while it's high, rides the glass lift
 *   through cyan static (Mirror) and, rehearsed walking right to the mark,
 *   walks left onto PA.
 * - Echo 2 crosses the grey threshold at speed and lingers in the red pit:
 *   feral. Its static fills the pit's whole column and takes 66 ticks to
 *   cross at full speed, so nothing reaches PB clean.
 * - You walk past it before it breaks and wait right of PB, where H sees
 *   you over the iron desk and keeps dazing itself on it. The feral hunts
 *   you across PB; you calm it there with Resonance. Calm, its recording
 *   spent, it stands on PB for good and pins H. In a daze you hop the desk
 *   and the hound and walk out.
 *
 * Changes from the doc:
 * - Reordered so PB is reachable only through the red pit: the grey
 *   threshold and the pit (x 480–820) now lie between the lift and PB, and
 *   PB, your firing spot, the desk and H's lane follow. In the doc's order
 *   echo 2 simply stood on PB from the start, skipping Feral, Stall and
 *   Resonance. Echo 2 no longer baits H on its way out, and the RS perch
 *   is gone (you wait right of PB, ~2 s).
 * - A clarity lamp hangs over the floor before the threshold (x 340–560
 *   at the floor), and a wall seals the balcony's east end (x 540–560,
 *   y 0–220): a Loop- or Mirror-struck echo walking east would otherwise
 *   cross the static (corrupted echoes ignore it), be calmed on PB and
 *   skip the feral; under the lamp it lingers and comes back to itself.
 * - No chain: a swing launch outruns the static. All field nodes are
 *   shielded. Ferals hop bolted crates like steps (`withBoltedCrates`).
 * - Left out: the folio lectern and cage art, skull marker, painted mark
 *   and empty windows.
 */
export const STAGE_079: LevelDef = {
  id: 'forbidden-folio',
  dayLabel: 'Lv 79 • Vault • Archives',
  title: 'Forbidden Folio',
  subtitle: 'A hunter calmed into bait holds a hound against iron.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1920,
  maxClones: 2,
  vaultUnlock: { region: 4, goldFragments: 9 },
  parAttempts: 7,
  parTimeMs: 26000,
  parMoves: 34,
  // No paradox snags (`corruption` unset): echo 2, calmed on PB, is off
  // its recording, and a snag would stall it; a stalled echo is no hound
  // target, so the pin breaks (the scripted run fails with snags on).
  echoVault: true,
  quiver: { stun: 3, resonance: 1 },
  spawn: spawnOn(60, 420),
  platforms: [
    block('ff-wall-l', 0, 0, 25),
    block('ff-floor-a', 25, 420, 535),
    block('ff-pit', 560, 500, 260),
    block('ff-floor-b', 820, 420, 1075),
    block('ff-wall-r', 1895, 0, 25),
    { id: 'ff-bal-l', x: 100, y: 200, width: 200, height: 20, style: 'stone' },
    { id: 'ff-bal-r', x: 340, y: 200, width: 200, height: 20, style: 'stone' },
    // The balcony ends at a wall: the only way east is the floor.
    { id: 'ff-bal-wall', x: 540, y: 0, width: 20, height: 220, style: 'stone' },
    ledge('ff-lane-perch', 1080, 330, 340),
  ],
  movers: [
    {
      id: 'lift',
      width: 40,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 320, y: 410 },
        { x: 320, y: 210 },
      ],
      speed: 110,
    },
  ],
  motes: [
    {
      id: 'ml',
      strain: 'loop',
      path: [
        { x: 160, y: 300 },
        { x: 160, y: 440 },
      ],
      mode: 'pingpong',
      speed: 60,
    },
  ],
  riftFields: [
    {
      id: 'fcy',
      rect: { x: 290, y: 160, w: 60, h: 240 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 320, y: 160 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fg',
      rect: { x: 480, y: 300, w: 80, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 520, y: 300 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      // The red pit's static fills its whole column: 260 px take 66 ticks
      // at full speed, so nothing crosses it clean.
      id: 'fc',
      rect: { x: 560, y: 0, w: 260, h: 500 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 690, y: 500 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  // A clarity lamp over the floor before the threshold: an echo looping
  // its way east lingers under it and comes back to itself.
  lamps: [
    coneLamp({ id: 'lamp', x: 450, y: 20, halfWidthAtFloor: 110, floorY: 420 }),
  ],
  switches: [
    {
      id: 'pa',
      x: 160,
      y: 200,
      width: 80,
      color: 'cyan',
      label: 'PA',
      // Up the back wall and along the ceiling to the folio cage.
      wirePoints: [
        { x: 200, y: 200 },
        { x: 200, y: 30 },
        { x: 1834, y: 30 },
        { x: 1834, y: 334 },
      ],
    },
    {
      id: 'pb',
      x: 860,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'PB',
      enemyWeight: 'none',
      wirePoints: [
        { x: 900, y: 420 },
        { x: 900, y: 452 },
        { x: 1834, y: 452 },
        { x: 1834, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'id', x: 1020, y: 380, size: 40, material: 'iron', fixed: true },
  ],
  sentinels: [gearHound({ id: 'h', x: 1400, y: 420, minX: 1060, maxX: 1400 })],
  key: null,
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pa', 'pb'],
    requiresKey: false,
  },
  hints: [
    'Nothing crosses the red pit clean. Ferals don’t care about hounds.',
    'The lift’s cyan static mirrors an echo: rehearse a walk right to send it left onto the near plate.',
    'Calm it on the plate, and the hound will keep itself busy.',
  ],
};

export const STAGE_079_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Rides the cyan lift: mirrored, it stops on PA',
      actions: [
        { kind: 'wait', ticks: 24 },
        { kind: 'runTo', x: 290 },
        { kind: 'waitForMover', moverId: 'lift', at: 'start', within: 6 },
        { kind: 'jumpTo', x: 320 },
        { kind: 'waitForMover', moverId: 'lift', at: 'end' },
        { kind: 'runTo', x: 426 },
      ],
    },
    {
      roleLabel: 'Crosses the grey at speed and lingers in the red pit: feral',
      actions: [
        { kind: 'runTo', x: 600, maxTicks: 400 },
        { kind: 'wait', ticks: 62 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 4 },
    { kind: 'runTo', x: 570, maxTicks: 400 },
    { kind: 'jumpTo', x: 740 },
    { kind: 'runTo', x: 800 },
    { kind: 'jumpTo', x: 860 },
    { kind: 'runTo', x: 1000 },
    { kind: 'face', dir: -1 },
    { kind: 'waitForSwitch', switchId: 'pb', maxTicks: 600 },
    { kind: 'fire', arrow: 'resonance' },
    { kind: 'waitForHound', id: 'h', mode: 'growl', maxTicks: 600 },
    { kind: 'waitForHound', id: 'h', mode: 'dazed', maxTicks: 600 },
    { kind: 'jumpTo', x: 1040 },
    { kind: 'jumpTo', x: 1160 },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
  ],
};
