import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** An iron portcullis that lifts while its gear says so (`driveGears.ts`). */
const gearGate = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  gearId: string
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  // A bridge, so the client draws it rising and falling with its gear.
  style: 'bridge',
  skin: 'portcullis',
  material: 'metal',
  controlledBySwitchId: gearId,
  behavior: 'retract',
});

/**
 * Stage 132 · Two Hands, One Chain (plans/campaign/stages/stage_132.md).
 * Two drive gears (`driveGears.ts`, `DRIVEGEAR_API.md`): a gear stops where
 * a chain tied to its rim goes taut; the taut chains' strengths add (a tie
 * or bind 2, a winch line 4 while its plate is held). Short of its strain
 * it is held but every chain on it goes red and snaps in 2 s (Tempered);
 * at its strain it is halted for good.
 *
 * - Echo 1, the proof and the winch line: from the chalk mark (x 339) it
 *   hooks the governor's ring at the rim's bottom at 45° and ties off at
 *   `pst-g` right behind it. The governor (strain 4) is held short: red,
 *   and its gate `sh-g` stands open for exactly those 2 s; everyone walks
 *   through. Its chain snaps and reforges as it reaches the winch. On the
 *   brace it hooks a wheel ring as it passes the bottom, ties it to `W`
 *   (the wheel stops, red: 2 of 6), and walks onto `PW` (the winch line
 *   jumps to 4), where the grey static stalls it for good.
 * - Echo 2, the bind at range: standing just outside the Loop static it
 *   throws level at `P-A` (inside the static), turns and fires the second
 *   hook at the same wheel ring: a taut bind, 2. With echo 1 on `PW` that
 *   makes 6 inside the first chain's 2 s: halted, and the jaw opens.
 * - Runner: walks through `sh-g` in echo 1's window, waits beside the
 *   plate for the halt, and hooks `R-x` at 45° through the open jaw from
 *   x 1639 (on `PW`, next to the stalled echo 1): haul to the exit.
 * - Gold, on the governor's west spoke: while echo 1's tie holds the
 *   governor, hook its west ring (460, 160) at 45° from x 219, reel up,
 *   take it and drop; then stop the governor yourself from the mark for
 *   the gate (a ring passes the bottom every 3 s). Your chain is back
 *   before `R-x`.
 *
 * Changes from the doc:
 * - Both gears turn counterclockwise (the doc says clockwise). The doc's
 *   own geometry needs the rim's bottom moving east: chains tied to its
 *   west (`pst-g`, `W`, `P-A`) only hold a gear whose next step stretches
 *   them. Clockwise, every one of them went slack first.
 * - `pst-g` stands 19 px behind the mark (doc: 21 px ahead) and the move is
 *   a tie, not a bind: a 45° throw from the mark bit the post ahead of it
 *   (it passes within 16 px), and a tie from between the post and the ring
 *   is taut at once, so the governor freezes with its west ring at the
 *   doc's (460, 160).
 * - Echo 1 is the plate weight and echo 2 binds to `P-A` from outside the
 *   static (the doc's "two-sided bind"). The doc's bind to `P-B` can't be
 *   made: a second hook flies only what is left of the chain (360 − 226),
 *   and a bind holds only if it is taut, i.e. made from between its ends,
 *   so it must run level at hand height to the wheel's bottom ring. Echo 1
 *   leaves `W` because an older echo on that line would take the hook.
 * - The jaw opens only while the wheel is halted (6); the governor's gate
 *   whenever the governor is stopped (the governor variant). With the jaw
 *   on "stopped", one echo's bind alone opened it for 2 s, and one echo
 *   (winch line + plate) plus your bind and a Quick-Release was enough.
 *   So the doc's "runner as the Bind, then Quick-Release" no longer works:
 *   the recall drops the sum to 4 and the jaw slams before `R-x`.
 * - The jaw runs from the top of the world (doc: y 100) so no vault clears
 *   it; the brace is x 1270–1340 (doc 1260) so echo 2's mark (x 1249) is
 *   off it; walls, ceiling, gates and the exit ledge are iron (no Anchor
 *   Arrow holds anywhere).
 */
export const STAGE_132: LevelDef = {
  id: 'rift-two-hands',
  dayLabel: 'Lv 132 • Rift Bridge',
  title: 'Two Hands, One Chain',
  subtitle: 'Six to stop the Escapement. Keep one hand free.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 16000,
  parMoves: 32,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  teaches: ['drive-gear'],
  spawn: spawnOn(60, 420),
  platforms: [
    { ...block('th-wall-l', 0, 0, 25), material: 'metal' },
    block('th-floor', 25, 420, 1870),
    { ...block('th-ceil', 25, 60, 935, 20), material: 'metal' },
    gearGate('sh-g', 700, 80, 20, 340, 'gov'),
    gearGate('jaw', 1720, 0, 40, 420, 'wheel'),
    { ...block('th-ledge', 1840, 220, 80, 20), material: 'metal' },
    { ...block('th-wall-r', 1895, 0, 25, 420), material: 'metal' },
  ],
  driveGears: [
    {
      id: 'gov',
      center: { x: 520, y: 160 },
      radius: 60,
      degPerSec: -30,
      strain: 4,
      rimRings: [0, 90, 180, 270],
      startDeg: 134,
      controls: ['sh-g'],
      governor: true,
    },
    {
      id: 'wheel',
      center: { x: 1400, y: 240 },
      radius: 160,
      degPerSec: -30,
      strain: 6,
      rimRings: [0, 90, 180, 270],
      startDeg: 25,
      controls: ['jaw'],
    },
  ],
  bindMarks: [
    { x: 339, y: 420, label: 'gov' },
    { x: 1249, y: 420, label: 'bind' },
  ],
  posts: [
    { id: 'pst-g', x: 320, y: 420 },
    { id: 'P-A', x: 1180, y: 420 },
    { id: 'P-B', x: 1680, y: 420 },
  ],
  winches: [{ id: 'W', x: 1300, y: 420, plateId: 'PW' }],
  braces: [{ id: 'br-W', x: 1270, y: 420, width: 70 }],
  rings: [{ id: 'R-x', x: 1880, y: 160 }],
  switches: [
    {
      id: 'PW',
      x: 1580,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Winch',
      wirePoints: [
        { x: 1620, y: 420 },
        { x: 1620, y: 428 },
        { x: 1300, y: 428 },
        { x: 1300, y: 420 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'rf-loop',
      rect: { x: 1120, y: 300, w: 120, h: 120 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1120, y: 410 },
    },
    {
      id: 'rf-grey',
      rect: { x: 1560, y: 300, w: 120, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1560, y: 410 },
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 470, y: 178 },
  exit: {
    x: 1860,
    y: 220,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'One chain stops a gear for 2 s, then snaps. The dial on the hub says how much it takes for good.',
    'A winch line counts 4 while someone stands on its plate, and the grey static keeps an echo there.',
    'The amber static loops an echo that lingers by the middle post. A bind reaches: throw at the post from outside it.',
  ],
};

export const STAGE_132_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Ties off the governor (2 s gate); ties the wheel to the winch, holds its plate',
      actions: [
        { kind: 'runTo', x: 339 },
        { kind: 'waitForGear', id: 'gov', until: 'ring', deg: 98 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1300, maxTicks: 400 },
        { kind: 'waitForChain', until: 'stowed' },
        { kind: 'waitForGear', id: 'wheel', until: 'ring', deg: 100 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1596 },
      ],
    },
    {
      roleLabel: 'Binds the wheel to P-A from outside the Loop static',
      actions: [
        { kind: 'runTo', x: 1254, maxTicks: 600 },
        { kind: 'waitForGear', id: 'wheel', until: 'stopped' },
        { kind: 'wait', ticks: 18 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1555, maxTicks: 600 },
    { kind: 'waitForGear', id: 'wheel', until: 'halted', maxTicks: 900 },
    { kind: 'runTo', x: 1639 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 60 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 60 },
  ],
};
