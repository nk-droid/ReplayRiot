import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { rayLaser } from '../prisms';
import { block, spawnOn } from './build';

const FLOOR = 480;

/** The lens: the one prism, hung under the emitter. */
const LENS = { x: 300, y: 200 };

/** The two laser gates and the door. */
const GATE_A = 400;
const GATE_B = 660;
const DOOR = 860;

/** A pane of hanging glass: stone drawn clear (arrows snap on it). */
const pane = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), skin: 'glass-case' });

/** A laser gate from the ceiling to the floor, cut while `rx` is lit. */
const gate = (id: string, x: number, rx: string) => ({
  id,
  x1: x,
  y1: 40,
  x2: x,
  y2: FLOOR,
  controlledBySwitchIds: [rx],
});

/**
 * Daily N06 · Turnstile (plans/daily/challenges/new_n06.md), Lightworks,
 * Adept. One lens turns one beam onto three locks. The emitter in the roof
 * shines down onto the lens; every arrow that strikes it turns it one
 * click (45°) clockwise (`prisms.ts`), and wherever it points, that lock
 * is lit and nothing else is:
 *
 * - West (the start): lens RW on the west wall, which cuts gate A.
 * - North-west: the bare ceiling. North: straight back into the emitter,
 *   so the beam folds and the whole room is dark.
 * - North-east: lens RN in the ceiling, which cuts gate B.
 * - East: lens RE over the door, which opens it.
 *
 * The lens can only be struck from the spawn side: a level arrow along the
 * floor turns up off the floor mirror under it. The hanging pane beside it
 * stops every 45° shot from past gate A (and shades the south-east click).
 * So you can't turn it yourself once you're through gate A, and if you
 * turn it before, gate A shuts in your face.
 *
 * - Echo 1 stands west of the floor mirror and clicks the lens four times
 *   after you are through gate A: N-W, N (dark), N-E (gate B opens), and,
 *   once you are through gate B, E (the door opens).
 * - You walk through gate A while the lens still points west, wait at gate
 *   B, walk through it on the third click and into the door on the fourth.
 */
export const DAILY_N06: LevelDef = {
  id: 'daily-n06-turnstile',
  dayLabel: 'Daily 27 • Lightworks',
  title: 'Turnstile',
  subtitle: 'One lens, three locks. It only turns one way.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 960,
  height: 540,
  maxClones: 1,
  parAttempts: 10,
  parTimeMs: 9000,
  parMoves: 16,
  echoVault: false,
  quiver: { stun: 5, resonance: 0 },
  spawn: spawnOn(56, FLOOR),
  platforms: [
    block('ts-ceiling', 0, 0, 960, 40),
    block('ts-wall-w', 0, 40, 40, FLOOR - 40),
    block('ts-wall-e', 920, 40, 40, FLOOR - 40),
    block('ts-floor', 0, FLOOR, 960),
    // The lens's shade: every 45° shot from past gate A snaps on it.
    pane('ts-shade', 336, 236, 40, 40),
  ],
  switches: [],
  lasers: [
    rayLaser('beam', LENS.x, 40, 90),
    gate('gate-a', GATE_A, 'rw'),
    gate('gate-b', GATE_B, 'rn'),
  ],
  prisms: [{ id: 'lens', x: LENS.x, y: LENS.y, angle: 180, hookable: false }],
  receivers: [
    { id: 'rw', x: 56, y: LENS.y, facing: 'east' },
    { id: 'rn', x: LENS.x + 140, y: LENS.y - 140, facing: 'south' },
    { id: 're', x: 904, y: LENS.y, facing: 'west' },
  ],
  // The floor mirror under the lens turns a level arrow from the west up.
  mirrors: [{ id: 'fm', x: LENS.x - 20, y: FLOOR - 40, angle: 45 }],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: DOOR,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: ['re'],
    requiresKey: false,
  },
  hints: [
    'Each arrow turns the lens one click clockwise. Wherever it points, that lock is lit.',
    'Only a level shot off the floor mirror reaches the lens. Past the first laser gate, you can’t turn it.',
    'The second gate wants the third click, the door the fourth. Pointing north, the lens folds the beam and the room goes dark.',
    'Leave an echo at the mirror to click on your schedule. Get through the second gate before the fourth.',
  ],
};

export const DAILY_N06_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Clicks the lens four times from the mirror',
      actions: [
        { kind: 'runTo', x: 250 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 100 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 32 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 32 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 230 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 240 },
    { kind: 'jumpTo', x: 340 },
    { kind: 'runTo', x: 620 },
    { kind: 'waitForSwitch', switchId: 'rn', maxTicks: 300 },
    { kind: 'runTo', x: 720 },
    { kind: 'waitForSwitch', switchId: 're', maxTicks: 300 },
    { kind: 'runTo', x: DOOR, maxTicks: 120 },
  ],
};
