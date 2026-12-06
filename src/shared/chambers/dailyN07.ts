import type { LevelDef, PlatformDef } from '../levels';
import type { MirrorDef } from '../mirrors';
import type { LevelSolutionScript } from '../presets';
import { rayLaser } from '../prisms';
import { block, spawnOn } from './build';

const FLOOR = 480;
const WIDTH = 1280;

/** The beam's run over the arcade, out of every jump's reach. */
const BEAM_Y = 300;
/** The fuse: the beam's column up from the floor, east of the spawn. */
const FUSE_X = 180;

/** The abyss the shadow bridge spans, under the arcade. */
const ABYSS_X = 330;
const ABYSS_W = 626;

/** The beam's rhythm: 1 s lit, 1 s dark. */
const PULSE = { onTicks: 60, offTicks: 60 };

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

/**
 * Daily N07 · Afterglow (plans/daily/challenges/new_n07.md), Lightworks,
 * Expert. One pulsing beam, 1 s lit and 1 s dark, rises from the floor east
 * of the spawn (the fuse column), turns east at M1 and runs over the arcade
 * to the lens RX above the door. RX lit opens the door. RX dark raises the
 * shadow bridge over the abyss: a stone bridge that stands only while RX is
 * dark. The light opens the door; the dark holds the bridge.
 *
 * The bridge runs under a low glass arcade with no headroom to jump, so the
 * crossing is a 2.6 s walk. A dark beat is 1 s. An echo walking into the
 * beam shorts it for 2 s: still short. But an echo already standing in the
 * fuse column when the beam comes back shatters on its very first lit
 * tick, and the dark beat and the short run together: 3 s of bridge.
 *
 * - Echo 1 walks into the fuse column as the beam goes dark at 180 and
 *   stands there. It shatters the instant the beam returns (240): dark
 *   until 360.
 * - You cross the fuse column in an early dark beat and wait at the arcade.
 *   You walk out onto the bridge as it rises at 180, are off it by 336,
 *   and wait in the door. The beam comes back at 360: the bridge drops
 *   behind you and the door opens.
 *
 * Only one echo: two shorts back to back would make a 4 s bridge with no
 * thought at all.
 */
export const DAILY_N07: LevelDef = {
  id: 'daily-n07-afterglow',
  dayLabel: 'Daily 48 • Lightworks',
  title: 'Afterglow',
  subtitle: 'The light opens the door. The dark holds the bridge.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: WIDTH,
  height: 540,
  maxClones: 1,
  parAttempts: 15,
  parTimeMs: 11000,
  parMoves: 12,
  echoVault: false,
  spawn: spawnOn(50, FLOOR),
  platforms: [
    block('ag-ceiling', 0, 0, WIDTH, 40),
    block('ag-wall-w', 0, 40, 40, FLOOR - 40),
    block('ag-wall-e', WIDTH - 40, 40, 40, FLOOR - 40),
    block('ag-floor-w', 0, FLOOR, ABYSS_X),
    block('ag-floor-e', ABYSS_X + ABYSS_W, FLOOR, WIDTH - ABYSS_X - ABYSS_W),
    // The arcade: glass with no headroom over the bridge (you can't jump
    // under it), its top out of reach from the floor.
    pane('ag-arcade', ABYSS_X - 40, 340, ABYSS_W + 80, 100),
    // The shadow bridge: it stands only while RX is dark.
    {
      id: 'ag-bridge',
      x: ABYSS_X,
      y: FLOOR,
      width: ABYSS_W,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'rx',
      behavior: 'retract',
    },
  ],
  switches: [],
  lasers: [rayLaser('beam', FUSE_X, FLOOR, 270, { pulse: PULSE })],
  mirrors: [mirror('m1', FUSE_X, BEAM_Y, 45)],
  receivers: [{ id: 'rx', x: WIDTH - 56, y: BEAM_Y, facing: 'west' }],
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
    'The bridge stands only while the lens over the door is dark. The door opens only while it is lit.',
    'A dark beat is 1 s and an echo’s short is 2 s. The walk across takes longer than either.',
    'An echo already standing in the beam’s path shatters the instant it comes back: the dark beat and the short run together.',
    'Walk your echo into the fuse column as the beam goes dark, and step onto the bridge as it rises.',
  ],
};

export const DAILY_N07_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Stands in the fuse column through a dark beat',
      actions: [
        { kind: 'waitUntil', tick: 182 },
        { kind: 'runTo', x: FUSE_X, maxTicks: 50 },
        { kind: 'wait', ticks: 90 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForLaser', laserId: 'beam', on: false, maxTicks: 120 },
    { kind: 'runTo', x: 314 },
    { kind: 'waitUntil', tick: 181 },
    { kind: 'runTo', x: WIDTH - 100, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'rx', maxTicks: 400 },
    { kind: 'runTo', x: WIDTH - 100, maxTicks: 60 },
  ],
};
