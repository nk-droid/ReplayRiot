import { sanctumBell } from '../bells';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** A glass pane (top-left x, y): a bell's ring breaks it (`bells.ts`). */
const glass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<PlatformDef> = {}
): PlatformDef => ({ id, x, y, width, height, style: 'glass', ...extra });

/**
 * Stage 96 · Ringing Tones (plans/campaign/stages/stage_096.md). The Bell
 * Sanctum opens: two screens that teach the sanctum bell (`bells.ts`). One
 * stroke stuns enemies, shatters glass and wakes frozen echoes within
 * 160 px, and anything can strike it: a jump into it, an arrow, a chain
 * yank, a chime bat flying past.
 *
 * - Echo 1 jumps into B1 (GW1 bursts), shoots B2 at 45° (bat-1 drops into
 *   P1), jumps P1 and P2 and walks into static FS against the booth's glass
 *   door GW2. It freezes there; bat-2's first stroke on B3 wakes it and
 *   breaks the door in one ring, and it walks on to plate PX in the booth
 *   (gate GX opens).
 * - You follow through its openings, wait in FS under B3 while bat-2 flies
 *   over the step, and jump up into B3 when the bat is over P2: it's
 *   stunned and drops into the pit. Then the step, the booth roof, GX and
 *   the exit.
 * - Gold: shoot B2 with a Resonance Arrow instead (320 px pulse): it breaks
 *   the glass case at x 860 too.
 *
 * Changes from the doc:
 * - bat-2 flies x 1080–1680 starting at x 1280 heading east (doc x 1080–
 *   1440 from the west end). On the doc's path it struck B3 every 180 ticks
 *   (90, 270, ...), but glass regrows only 360 ticks after a break: the
 *   tick-90 stroke left GW2 broken until 450, so echo 1 walked straight in
 *   and never froze. Now its first stroke is at 410 (then 590, 1010, ...),
 *   after echo 1 has frozen at the door, and it still crosses P2 (460–540)
 *   and the booth roof. The doc's timetable (echo 1 in FS at 228) was also
 *   too quick for a 1100 px walk with a shot: it gets there at ≈ 300.
 * - Gate GX runs from the ceiling to the floor (doc 200 px tall): an echo
 *   jumping beside it was a vault mount over it, which skipped the booth.
 * - You wait in FS under B3 and jump straight up into it (doc: from the
 *   step): the bat flies low over the step at ≈ 440, just before it's over
 *   P2, so the step isn't a safe place to wait.
 * - Par time 12 s (doc 9 s): the later first stroke puts the escape at
 *   711 ticks.
 */
export const STAGE_096: LevelDef = {
  id: 'ringing-tones',
  dayLabel: 'Lv 96 • Sanctum',
  title: 'Ringing Tones',
  subtitle: 'One stroke: stun, shatter, purify.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 1920,
  // One slot: echo 1 is the whole lesson and the gold needs no echo.
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 12000,
  parMoves: 24,
  echoVault: true,
  corruption: true,
  teaches: ['bell'],
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 420),
  platforms: [
    // Screen 1: Three Strikes.
    block('rt-f1', 25, 420, 535),
    glass('rt-gw1', 300, 220, 20, 200),
    block('rt-f2', 720, 420, 360),
    glass('rt-case', 860, 380, 40, 40, { contains: 'gold' }),
    // Screen 2: The Clapper.
    block('rt-f3', 1160, 420, 735),
    block('rt-step', 1160, 350, 40, 70),
    glass('rt-gw2', 1300, 300, 20, 120),
    block('rt-booth-r', 1400, 300, 20, 120),
    block('rt-roof', 1300, 280, 120, 20),
    {
      id: 'rt-gx',
      x: 1700,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: 'rt-px',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'rt-px',
      x: 1320,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Exit',
      wirePoints: [
        { x: 1360, y: 430 },
        { x: 1720, y: 430 },
      ],
    },
  ],
  bells: [
    sanctumBell('B1', 240, 320),
    sanctumBell('B2', 640, 200),
    sanctumBell('B3', 1260, 300),
  ],
  bats: [
    { id: 'bat-1', minX: 560, maxX: 720, y: 330, startX: 560 },
    { id: 'bat-2', minX: 1080, maxX: 1680, y: 290, startX: 1280, dir: 1 },
  ],
  riftFields: [
    {
      id: 'rt-fs',
      rect: { x: 1200, y: 340, w: 100, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1200, y: 400 },
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 880, y: 398 },
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Jump up into a bell, shoot it or yank it: its ring stuns, shatters glass and wakes frozen echoes.',
    'A chime bat that flies through a bell rings it, and is never stunned by its own stroke.',
    'Let the static freeze your echo at the booth door. The bat’s next stroke wakes it and opens the door at once.',
    'Then ring the bell yourself while the bat is over the pit.',
  ],
};

/** Screen 1, as echo 1 does it: B1, B2 (45° Stun Arrow), P1. */
const screen1: WaypointAction[] = [
  { kind: 'runTo', x: 205 },
  { kind: 'jumpTo', x: 330, holdJumpTicks: 6 },
  { kind: 'runTo', x: 425 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 520 },
  { kind: 'jumpTo', x: 760 },
  // Over the glass case.
  { kind: 'runTo', x: 815 },
  { kind: 'jumpTo', x: 950, holdJumpTicks: 8 },
];

const e1: WaypointAction[] = [
  ...screen1,
  { kind: 'runTo', x: 1040 },
  { kind: 'jumpTo', x: 1170 },
  // Against the glass door until a ring opens it, then onto PX.
  { kind: 'runTo', x: 1360, maxTicks: 260 },
];

export const STAGE_096_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Bells B1 and B2, then frozen at the booth door; holds PX',
      actions: e1,
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 40 },
    { kind: 'runTo', x: 520 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 815 },
    { kind: 'jumpTo', x: 950, holdJumpTicks: 8 },
    { kind: 'runTo', x: 1040 },
    { kind: 'jumpTo', x: 1170 },
    { kind: 'runTo', x: 1232 },
    { kind: 'waitUntil', tick: 465 },
    { kind: 'jump' },
    { kind: 'jumpTo', x: 1172 },
    { kind: 'jumpTo', x: 1320 },
    { kind: 'runTo', x: 1800, maxTicks: 300 },
  ],
};
