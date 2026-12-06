import type { LevelDef, PlatformDef } from '../levels';
import type { MirrorDef } from '../mirrors';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { rayLaser } from '../prisms';
import { block, ledge, spawnOn } from './build';

const FLOOR = 480;
const WIDTH = 2880;

// Segment 1, the Lens Room (x 0–1240).
/** The lens, hung under its emitter, and the floor mirror under it. */
const LENS = { x: 300, y: 200 };
/**
 * Gate A (cut while the lens points west), gate B and gate D (both cut
 * while it points east).
 */
const GATE_A = 440;
const GATE_B = 600;
const GATE_D = 1080;
/** The lens beam's column (C1) and the back beam's column (C2). */
const C1_X = 700;
const C2_X = 1160;
/** The back beam rises behind the spawn and runs along the roof. */
const BACK_X = 110;
const BACK_RUN_Y = 100;

// Segment 2, the Eclipse Bridge (x 1260–2880).
/** The partition between the two rooms. */
const WALL_X = 1240;
/** The echo-glass shelf: the plate PP on it, and the ring's mouth. */
const SHELF_X = 1360;
const SHELF_TOP = 440;
/** The fuse room, sealed over the floor: its floor, and its beam column. */
const ROOM_X = 1500;
const ROOM_FLOOR = 220;
const FUSE_X = 1680;
/** The pulsing beam's run along the roof, to RX over the door. */
const RUN_Y = 80;
/** The abyss under the arcade, and the shadow bridge over it. */
const ABYSS_X = 1880;
const ABYSS_W = 626;

/** A mirror block by its centre (`mirrors.ts`: a 40 px block). */
const mirror = (
  id: string,
  cx: number,
  cy: number,
  angle: 45 | 135
): MirrorDef => ({ id, x: cx - 20, y: cy - 20, angle });

/** Stone drawn as clear glass. */
const pane = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), skin: 'glass-case' });

/** A laser gate from the roof to the floor, cut while `rx` is lit. */
const gate = (id: string, x: number, rx: string) => ({
  id,
  x1: x,
  y1: 40,
  x2: x,
  y2: FLOOR,
  controlledBySwitchIds: [rx],
});

/**
 * Daily N08 · The Lightworks (plans/daily/challenges/new_n08.md),
 * Lightworks, Master: the set's capstone, two rooms with two echoes each.
 *
 * The Lens Room (Turnstile and Backlight). The lens points west at first,
 * lighting RW, which cuts gate A. Only the spawn side can click it (a
 * level arrow off the floor mirror; the fuse ledge beside it stops every
 * 45° shot from past gate A). Four clicks bring it round to east: the beam
 * runs east, lights RE (which cuts gates B and D) and drops as column C1
 * between them. Past gate D the back beam drops as column C2, the last
 * thing before the beacon. Two beams, one short each, and nobody but you
 * gets past gate A once the lens has turned.
 *
 * - Echo 1 clicks the lens four times from the floor mirror once you are
 *   through gate A, then climbs to the fuse ledge (in the east-pointing
 *   beam) as you reach C1: C1 is dark for 2 s.
 * - Echo 2 waits at the spawn and steps back into the back beam as you
 *   reach C2: C2 is dark for 2 s.
 * - You pass gate A while the lens points west, gate B on the fourth
 *   click, C1 in its short, gate D when the lens beam comes back, C2 in
 *   its short, and light the beacon.
 *
 * Gate D is why the lens must end pointing east: with a fifth click (south
 * east, into the fuse ledge) C1 would vanish and nobody would need to
 * short it, but gate D would never open again: back round to east is seven
 * more clicks, twelve in all, and two echoes carry ten arrows (an arrow
 * that strikes the lens is spent).
 *
 * The Eclipse Bridge (Afterglow, with echo glass and a ring). A pulsing
 * beam (1 s lit, 1 s dark) rises in the sealed fuse room, runs along the
 * roof and lights RX over the door: lit, the door opens; dark, the shadow
 * bridge stands over the abyss under its low arcade (a 2.6 s walk). The
 * fuse room is reached only by ring π, which is lit while plate PP is held,
 * and PP and π's mouth sit on a shelf of echo glass: only echoes stand
 * there. You rehearse your echoes' walks on the floor beneath the shelf.
 *
 * - Echo 1 jumps onto the shelf and holds PP.
 * - Echo 2 jumps onto the shelf, walks into π and out into the fuse room,
 *   and steps into the fuse column as a dark beat begins (300). It shatters
 *   the instant the beam returns (360): the bridge stands until 480.
 * - You step onto the bridge as it rises, cross, and wait in the door for
 *   the light.
 *
 * Only one echo can ever reach the fuse room (the other must hold the
 * plate), so the dark beat and the short have to run together.
 */
export const DAILY_N08: LevelDef = {
  id: 'daily-n08-the-lightworks',
  dayLabel: 'Daily 84 • Lightworks',
  title: 'The Lightworks',
  subtitle: 'Turn it, short it, outlast it.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: WIDTH,
  height: 540,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 32000,
  parMoves: 40,
  echoVault: false,
  quiver: { stun: 5, resonance: 0 },
  spawn: spawnOn(170, FLOOR),
  segments: [
    {
      id: 'lens-room',
      title: 'The Lens Room',
      spawn: spawnOn(170, FLOOR),
      maxClones: 2,
      beacon: { x: 1206, y: FLOOR },
    },
    {
      id: 'eclipse-bridge',
      title: 'The Eclipse Bridge',
      spawn: spawnOn(1270, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('lw-ceiling', 0, 0, WIDTH, 40),
    block('lw-wall-w', 0, 40, 40, FLOOR - 40),
    block('lw-floor-1', 0, FLOOR, WALL_X + 20),
    // The Lens Room: two steps up to the fuse ledge, which sits in the
    // east-pointing beam and stops every 45° shot at the lens from the east.
    ledge('lw-s1', 150, 400, 80),
    ledge('lw-s2', 220, 320, 80),
    block('lw-fuse-ledge', 316, 230, 80, 20),
    // The partition.
    block('lw-partition', WALL_X, 40, 20, FLOOR - 40),
    // The Eclipse Bridge: the floor under the shelf and the fuse room.
    block('lw-floor-2', WALL_X + 20, FLOOR, ABYSS_X - WALL_X - 20),
    {
      id: 'lw-shelf',
      x: SHELF_X,
      y: SHELF_TOP,
      width: ROOM_X - SHELF_X,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    // The sealed fuse room: walls, its floor, and an east wall low enough
    // for the beam to leave over it (too high to jump).
    block('lw-room-w', ROOM_X, 40, 20, ROOM_FLOOR - 40 + 20),
    block('lw-room-floor', ROOM_X, ROOM_FLOOR, 260, 20),
    block('lw-room-e', ROOM_X + 240, 96, 20, ROOM_FLOOR - 96),
    // The arcade (no headroom to jump) over the shadow bridge.
    pane('lw-arcade', ABYSS_X - 40, 340, ABYSS_W + 80, 100),
    {
      id: 'lw-bridge',
      x: ABYSS_X,
      y: FLOOR,
      width: ABYSS_W,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'rx',
      behavior: 'retract',
    },
    block('lw-floor-3', ABYSS_X + ABYSS_W, FLOOR, WIDTH - ABYSS_X - ABYSS_W),
    block('lw-wall-e', WIDTH - 40, 40, 40, FLOOR - 40),
  ],
  switches: [
    {
      id: 'pp',
      x: SHELF_X + 10,
      y: SHELF_TOP,
      width: 60,
      color: 'cyan',
      label: 'PP',
      wirePoints: [
        { x: SHELF_X + 40, y: SHELF_TOP + 4 },
        { x: SHELF_X + 40, y: SHELF_TOP + 14 },
        { x: ROOM_X - 30, y: SHELF_TOP + 14 },
      ],
    },
  ],
  lasers: [
    rayLaser('lens-beam', LENS.x, 40, 90),
    rayLaser('back-beam', BACK_X, FLOOR, 270),
    gate('gate-a', GATE_A, 'rw'),
    gate('gate-b', GATE_B, 're'),
    gate('gate-d', GATE_D, 're'),
    rayLaser('fuse-beam', FUSE_X, ROOM_FLOOR, 270, {
      pulse: { onTicks: 60, offTicks: 60 },
    }),
  ],
  prisms: [{ id: 'lens', x: LENS.x, y: LENS.y, angle: 180, hookable: false }],
  receivers: [
    { id: 'rw', x: 56, y: LENS.y, facing: 'east' },
    { id: 're', x: C1_X, y: FLOOR - 16, facing: 'north' },
    { id: 'rx', x: WIDTH - 56, y: RUN_Y, facing: 'west' },
  ],
  mirrors: [
    // The lens room: the floor mirror under the lens, C1's turn, and the
    // back beam's two turns.
    { id: 'fm', x: LENS.x - 20, y: FLOOR - 40, angle: 45 },
    mirror('m-c1', C1_X, LENS.y, 135),
    mirror('m-back', BACK_X, BACK_RUN_Y, 45),
    mirror('m-c2', C2_X, BACK_RUN_Y, 135),
    // The fuse room: the pulsing beam turns east along the roof.
    mirror('m-fuse', FUSE_X, RUN_Y, 45),
  ],
  portals: [
    {
      id: 'pi',
      a: { x: ROOM_X - 30, y: SHELF_TOP - 20 },
      b: { x: ROOM_X + 50, y: ROOM_FLOOR - 20 },
      requiredSwitchIds: ['pp'],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: WIDTH - 100,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: ['rx'],
    requiresKey: false,
  },
  hints: [
    'Lens Room: only the spawn side can click the lens. Four clicks bring it round to east, and the second laser gate opens with the light.',
    'Two beams cross your road, and each echo can short one once, from home: the lens beam on the fuse ledge, the back beam behind the spawn.',
    'Eclipse Bridge: only echoes stand on the glass shelf. One holds the plate so the other can walk into the ring and the fuse room.',
    'Your one fuse must already stand in the dark beam when it returns: the dark beat and the short run together.',
  ],
};

/** Hop the floor mirror on the way east. */
const pastMirror: WaypointAction[] = [
  { kind: 'runTo', x: 240 },
  { kind: 'jumpTo', x: 340 },
];

/** From the floor by the mirror up the steps, ready to hop onto the fuse ledge. */
const upSteps: WaypointAction[] = [
  { kind: 'jumpTo', x: 200 },
  { kind: 'jumpTo', x: 270 },
];

export const DAILY_N08_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel:
            'Clicks the lens round to east, then shorts it on the fuse ledge',
          actions: [
            { kind: 'runTo', x: 250 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 110 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 32 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 32 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 32 },
            { kind: 'fire' },
            ...upSteps,
            { kind: 'waitUntil', tick: 360 },
            { kind: 'jumpTo', x: 340 },
            { kind: 'wait', ticks: 30 },
          ],
        },
        {
          roleLabel: 'Steps back into the back beam',
          actions: [
            { kind: 'waitUntil', tick: 505 },
            { kind: 'runTo', x: 60, maxTicks: 60 },
          ],
        },
      ],
      finalPlayer: [
        ...pastMirror,
        { kind: 'runTo', x: 560 },
        { kind: 'waitForSwitch', switchId: 're', maxTicks: 400 },
        { kind: 'runTo', x: 662 },
        {
          kind: 'waitForLaser',
          laserId: 'lens-beam',
          on: false,
          maxTicks: 400,
        },
        { kind: 'runTo', x: 1044 },
        { kind: 'waitForSwitch', switchId: 're', maxTicks: 200 },
        { kind: 'runTo', x: 1122 },
        {
          kind: 'waitForLaser',
          laserId: 'back-beam',
          on: false,
          maxTicks: 400,
        },
        { kind: 'runTo', x: 1206, maxTicks: 120 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Holds PP on the glass shelf',
          actions: [
            { kind: 'runTo', x: 1310 },
            { kind: 'jumpTo', x: 1400 },
            { kind: 'wait', ticks: 200 },
          ],
        },
        {
          roleLabel:
            'Walks the ring into the fuse room and stands in the dark beam',
          actions: [
            { kind: 'waitUntil', tick: 30 },
            { kind: 'runTo', x: 1310 },
            { kind: 'jumpTo', x: 1440 },
            { kind: 'runTo', x: 1550, maxTicks: 120 },
            { kind: 'waitUntil', tick: 302 },
            { kind: 'runTo', x: 1600, maxTicks: 40 },
            { kind: 'wait', ticks: 90 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: ABYSS_X - 16 },
        { kind: 'waitUntil', tick: 301 },
        { kind: 'runTo', x: WIDTH - 100, maxTicks: 400 },
        { kind: 'waitForSwitch', switchId: 'rx', maxTicks: 400 },
        { kind: 'runTo', x: WIDTH - 100, maxTicks: 60 },
      ],
    },
  ],
};
