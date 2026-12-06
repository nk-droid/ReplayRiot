import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { iceFloor } from '../ice';
import { block, spawnOn } from './build';

/**
 * Stage 111 · Black Ice (plans/campaign/stages/stage_111.md). The Frozen
 * Spire's lowest hall: ice floors (`ice.ts`: 5 px/s a tick, a ≈ 90 px slide
 * from a run), ice blocks that keep their speed, curling, and the Heavy
 * Arrow, taken at the altar.
 *
 * - Echo 1, the keeper: run the black ice and jump the pit at its lip,
 *   land and keep going so the push sends IB1 sliding onto `pS` (the
 *   shrine door opens), take the Heavy Arrows at the altar, shoot the
 *   cracked ice wall IW1, climb to the upper gallery, drop through H1 into
 *   the Curling Hall and slide to a stop on `pA`.
 * - Runner: the same route (the door and the wall are already open), drop
 *   through H1, push B2 west once: B2 stops dead against B1 and B1 slides
 *   on into the frosted block GB, stopping on `pB`. Gate G opens; slide
 *   east under it into the portal.
 * - Gold: frozen in GB. Shatter it with a Heavy Arrow (it needs a clear
 *   line, so from west of the blocks), take the gold, then the two-push
 *   line: B1 curls to the west wall, B2 follows it onto `pB`
 *   (`ice.test.ts`).
 *
 * Changes from the doc:
 * - **`pA` takes only a standing body** (`bellows: true`). With an ordinary
 *   plate two chain tugs park B2 on it (a sliding block stops dead at your
 *   body), B1 curls onto `pB`, and the hall clears with no echo.
 * - **The shrine has a full-height west wall** (x 880–900, y 0–280) over
 *   its door, and its floor is a 20 px step up (y 400). The doc's "vault
 *   over the door" is gone (an Anchor Arrow in the door also hauled you
 *   over it), and IB1 stops at the step's foot on `pS` instead of sliding
 *   into the shrine once the door opens under it.
 * - IW1 is x 935–960 (doc 935–980) and the ramp is a step, x 960–1000 at
 *   y 350, then the gallery (y 300) from x 1000: the doc's wall overlapped
 *   the hall's west wall and left no room to climb.
 * - IB1 is at x 760 (doc 740) so a jump at the pit's lip lands short of it;
 *   the exit's centre is x 1870, past G. Over G and the exit the gallery
 *   steps up 40 px (roof 260–300) so the door's arch clears it, and G
 *   spans y 300–420 up to it (the doc's height).
 * - The hall's 80 px headroom doesn't stop a hop onto a block (feet within
 *   4 px of its top pass over it). That hop is the gold route; it saves no
 *   echo now that `pA` wants a body.
 */
export const STAGE_111: LevelDef = {
  id: 'black-ice',
  dayLabel: 'Lv 111 • Frozen Spire',
  title: 'Black Ice',
  subtitle: 'Ice keeps promises. Set it moving and it goes where you sent it.',
  bgKey: 'bg-frozen-spire',
  bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
  width: 1920,
  // One slot: echo 1 keeps `pA` and the gold needs no echo (the doc's
  // optional second pusher only saved the runner one push).
  maxClones: 1,
  parAttempts: 5,
  parTimeMs: 22000,
  parMoves: 20,
  rewardUpgradeId: 'heavy-arrow',
  teaches: ['ice-floor', 'ice-block', 'curling', 'heavy-arrow'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 0 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: Shrine Steps.
    block('bi-s1', 0, 420, 200),
    iceFloor('bi-i1', 200, 420, 360),
    block('bi-land', 700, 420, 20),
    iceFloor('bi-i2', 720, 420, 160),
    // The shrine's floor is a step up: a pushed block stops at its foot.
    block('bi-shrine', 880, 400, 80),
    // The shrine's west wall: the door is the only way in.
    block('bi-sw', 880, 0, 20, 280),
    {
      id: 'sd',
      x: 880,
      y: 280,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'pS',
      behavior: 'retract',
    },
    // Behind the cracked ice wall: a step up to the gallery.
    block('bi-step', 960, 350, 40),
    // Screen 2: the upper gallery (the hall's roof) and H1 between.
    block('bi-roof', 1000, 300, 420, 40),
    block('bi-roof2', 1460, 300, 340, 40),
    // Over the exit the gallery steps up 40 px, so the door's arch clears
    // it; G runs up to its underside.
    block('bi-roof3', 1800, 260, 80, 40),
    iceFloor('bi-hall', 1000, 420, 840),
    {
      id: 'g',
      x: 1840,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'pA',
      controlledBySwitchIds: ['pA', 'pB'],
      behavior: 'retract',
    },
    block('bi-exit', 1840, 420, 80),
  ],
  switches: [
    {
      id: 'pS',
      x: 840,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Shrine door',
      wirePoints: [
        { x: 860, y: 420 },
        { x: 890, y: 420 },
      ],
    },
    {
      id: 'pB',
      x: 1040,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Hall gate',
      wirePoints: [
        { x: 1060, y: 420 },
        { x: 1060, y: 344 },
        { x: 1850, y: 344 },
      ],
    },
    {
      id: 'pA',
      x: 1700,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Hall gate',
      // Only a body standing on it: a block reeled or tugged onto it
      // doesn't hold it (that was a no-echo route).
      bellows: true,
      wirePoints: [
        { x: 1720, y: 420 },
        { x: 1720, y: 344 },
        { x: 1850, y: 344 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  iceBlocks: [
    { id: 'ib1', x: 760, y: 380 },
    { id: 'gb', x: 1000, y: 380, contains: 'goldFragment' },
    { id: 'b1', x: 1280, y: 380 },
    { id: 'b2', x: 1320, y: 380 },
  ],
  iceWalls: [{ id: 'iw1', x: 935, y: 240, width: 25, height: 160 }],
  arrowShrines: [{ id: 'altar', x: 917, y: 400, grants: { heavy: 2 } }],
  goldFragment: { x: 1020, y: 396, insideCrateId: 'gb' },
  exit: {
    x: 1870,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'On black ice you cannot brake: run, and jump the pit at its lip.',
    'A block you push on ice slides until something stops it.',
    'Take the Heavy Arrows at the altar (press {swap} to nock). They break cracked ice.',
    'Curling: push the near block and the far one slides on to the plate.',
  ],
};

/** Spawn to the hall: the pit, the shove, the altar, the wall, the gallery. */
const TO_SHRINE = [
  { kind: 'walk', dir: 1, ticks: 119 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x: 820 },
  { kind: 'jumpTo', x: 912 },
] satisfies WaypointAction[];

/** From the broken wall up the step to the gallery and down H1. */
const TO_HALL = [
  { kind: 'jumpTo', x: 975 },
  { kind: 'jumpTo', x: 1030 },
  { kind: 'runTo', x: 1440 },
] satisfies WaypointAction[];

export const STAGE_111_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Opens the shrine and the wall, then holds pA',
      actions: [
        ...TO_SHRINE,
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy' },
        ...TO_HALL,
        { kind: 'slideTo', x: 1720 },
      ],
    },
  ],
  finalPlayer: [
    ...TO_SHRINE,
    ...TO_HALL,
    { kind: 'runTo', x: 1300 },
    { kind: 'waitForSwitch', switchId: 'pB', maxTicks: 200 },
    { kind: 'runTo', x: 1870 },
  ],
};
