import type { LevelDef, PlatformDef } from '../levels';
import type { MirrorDef } from '../mirrors';
import type { LevelSolutionScript } from '../presets';
import { rayLaser } from '../prisms';
import { block, spawnOn } from './build';

const FLOOR = 440;

/** The abyss under the now glass: no floor, too wide to jump. */
const ABYSS_X = 400;
const ABYSS_W = 300;

/** The beam's two columns: behind the spawn, and across the door. */
const BACK_X = 110;
const DOOR_X = 790;
/** The beam's run along the ceiling, out of every jump's reach. */
const RUN_Y = 90;

/** A mirror block by its centre (`mirrors.ts`: a 40 px block). */
const mirror = (
  id: string,
  cx: number,
  cy: number,
  angle: 45 | 135
): MirrorDef => ({ id, x: cx - 20, y: cy - 20, angle });

/** Now glass: it holds only you. Your echoes fall through it. */
const nowGlass = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 20,
  style: 'stone',
  solidFor: 'runner',
});

/**
 * Daily N05 · Backlight (plans/daily/challenges/new_n05.md), Lightworks,
 * Novice. One red beam folds round the whole room: it rises from an
 * emitter behind the spawn (the back column), turns east at M1 along the
 * ceiling and drops at M2 across the door (the door column). You can't
 * pass the door column alive, and the only thing that darkens a beam is
 * an echo walking into it: 2 s of dark for the whole beam, every fold of
 * it (`prisms.ts`).
 *
 * The way to the door is a bridge of now glass over the abyss. It holds
 * only you, so an echo that follows you falls through and is lost. Your
 * echo can't reach the door column, but it doesn't have to: it shorts the
 * back column, two steps behind the spawn, and the door column goes dark
 * with it.
 *
 * - Echo 1 waits at the spawn, then walks back into the back column as you
 *   reach the door (shattered at 151): the whole beam is dark until 271.
 * - You walk east over the now glass, wait at the door column, cross it in
 *   the dark and walk into the door.
 *
 * The one thing to see: the beam behind you is the beam in front of you.
 */
export const DAILY_N05: LevelDef = {
  id: 'daily-n05-backlight',
  dayLabel: 'Daily 0 • Lightworks',
  title: 'Backlight',
  subtitle: 'The beam behind you is the beam ahead.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 960,
  height: 540,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 6000,
  parMoves: 6,
  echoVault: false,
  spawn: spawnOn(170, FLOOR),
  platforms: [
    block('bl-ceiling', 0, 0, 960, 40),
    block('bl-wall-w', 0, 40, 40, FLOOR - 40),
    block('bl-wall-e', 920, 40, 40, FLOOR - 40),
    // The west floor. The emitter sits in it, behind the spawn.
    block('bl-floor-w', 0, FLOOR, ABYSS_X),
    // The now-glass bridge over the abyss.
    nowGlass('bl-bridge', ABYSS_X, FLOOR, ABYSS_W),
    // The east floor and the door.
    block('bl-floor-e', ABYSS_X + ABYSS_W, FLOOR, 960 - ABYSS_X - ABYSS_W),
  ],
  switches: [],
  // Up from the floor behind you, east along the ceiling, down at the door.
  lasers: [rayLaser('beam', BACK_X, FLOOR, 270)],
  mirrors: [mirror('m1', BACK_X, RUN_Y, 45), mirror('m2', DOOR_X, RUN_Y, 135)],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 868,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Follow the beam with your eye: one emitter, two mirrors, one beam.',
    'An echo that walks into a beam darkens every fold of it for 2 s.',
    'The glass bridge holds only you. Your echo shorts the beam from home.',
    'Have your echo wait, then step back into the light as you reach the door.',
  ],
};

export const DAILY_N05_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Waits at the spawn, then steps back into the beam',
      actions: [
        { kind: 'waitUntil', tick: 135 },
        { kind: 'runTo', x: 60, maxTicks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 752 },
    { kind: 'waitForLaser', laserId: 'beam', on: false, maxTicks: 300 },
    { kind: 'runTo', x: 868, maxTicks: 120 },
  ],
};
