import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Echo glass (cyan): only echoes stand on it. A thin one-way pane. */
const echoGlass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'ledge',
  solidFor: 'echoes',
});

/** Now glass (amber): only the live runner meets it. */
const nowGlass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  style: 'stone' | 'ledge'
): PlatformDef => ({ id, x, y, width, height, style, solidFor: 'runner' });

/**
 * Stage 127 · Echo Glass (plans/campaign/stages/stage_127.md).
 * Region 7 opens on the Rift Bridge: cyan echo glass holds only echoes,
 * amber now glass only the live runner (`PlatformDef.solidFor`).
 *
 * - Echo 1 walks right into the amber alcove wall. You bump it; in replay
 *   the echo walks through the glass onto `p-gate` and gate-1 rises. Its
 *   recording stopped at the wall, so it snags and stalls on the plate:
 *   stone, still holding it.
 * - Echo 2 runs through the open gate off the pier and falls through the
 *   cyan bridge (a failed run, kept). In replay it walks out onto the glass
 *   and stops where you fell; its drift ghost drops into the chasm and it
 *   stalls there, a grey step.
 * - You hop from the pier onto echo 2 and on to the far floor, and climb
 *   the amber stair the echoes could never use.
 *
 * Changes from the doc:
 * - The alcove is a low amber cabinet (walls y 372–420, roof top y 356) at
 *   x 560–720, beside the gate (doc: 120 px tall at x 400–560). The doc's
 *   box sat across the only floor with a roof 136 px up: nobody could get
 *   past it to the gate. Now you hop it (64 px). Moved east so its roof is
 *   no springboard to the loft (from x 400 a jump off it reached the loft).
 * - gate-1 runs floor to ceiling (y 0–420; doc 180–420): a vault off an
 *   echo cleared the doc's gate.
 * - The bridgehead arch is a brass mass from the ceiling down to y 240 over
 *   x 960–1200 (doc: a lintel at y 230–240 over x 960–1160). Under the
 *   doc's span an echo standing at the pier's lip was a launch pad: ride
 *   it as it jumps, run off its head past x 1160 and jump across, with no
 *   failed run (`echoGlass.test.ts`). A mass also leaves no lintel top to
 *   vault onto.
 * - The pier, the arch and the far floor are brass (Anchor Arrows snap),
 *   so nothing over the chasm takes an anchor (the doc's "no chain route").
 * - The loft is solid amber (you can't jump up through it), so riding an
 *   echo walking under it and jumping doesn't reach the gold.
 * - Echo 1 snags and stalls on the plate (its recording stopped at the
 *   wall): harmless, it stays on the plate as stone.
 */
export const STAGE_127: LevelDef = {
  id: 'rift-echo-glass',
  dayLabel: 'Lv 127 • Rift Bridge',
  title: 'Echo Glass',
  subtitle: 'Cyan glass holds your past. Amber glass holds you.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 12000,
  parMoves: 22,
  teaches: ['echo-glass', 'now-glass'],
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
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the Bridgehead.
    block('eg-wall-w', 0, 0, 25),
    block('eg-floor1', 25, 420, 935),
    echoGlass('eg-step', 80, 380, 80, 12),
    nowGlass('eg-loft', 200, 270, 120, 12, 'stone'),
    nowGlass('eg-wall-a', 560, 372, 16, 48, 'stone'),
    nowGlass('eg-wall-b', 704, 372, 16, 48, 'stone'),
    block('eg-alc-roof', 560, 356, 160, 16),
    {
      id: 'gate-1',
      x: 760,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: 'p-gate',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Screen 2: the First Span. The pier, the arch and the far floor are
    // brass-plated: Anchor Arrows snap on them.
    { ...block('eg-pier', 960, 420, 160), material: 'metal' },
    { ...block('eg-arch', 960, 0, 240, 240), material: 'metal' },
    echoGlass('eg-bridge', 1120, 420, 320, 16),
    { ...block('eg-floor2', 1440, 420, 480), material: 'metal' },
    nowGlass('eg-s1', 1560, 340, 80, 12, 'ledge'),
    nowGlass('eg-s2', 1680, 260, 80, 12, 'ledge'),
    block('eg-exit-ledge', 1760, 260, 160),
  ],
  switches: [
    {
      id: 'p-gate',
      x: 600,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 640, y: 420 },
        { x: 640, y: 356 },
        { x: 780, y: 300 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 260, y: 248 },
  exit: {
    x: 1800,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Amber glass stops you, not your echoes. Record a walk into the alcove wall: in replay your echo walks through to the plate.',
    'Cyan glass holds echoes, not you. Fall where you want your step: the echo of that fall stays up.',
    'Hop from the pier onto the grey echo, then climb the amber stair.',
  ],
};

export const STAGE_127_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Walks through the amber wall and holds the gate plate',
      actions: [{ kind: 'walk', dir: 1, ticks: 145 }],
    },
    {
      roleLabel: 'Falls through the cyan bridge: the step it leaves behind',
      actions: [
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 1270, maxTicks: 400 },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 470 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'runTo', x: 1100 },
    { kind: 'waitUntil', tick: 330 },
    { kind: 'jumpTo', x: 1262 },
    { kind: 'jumpTo', x: 1480 },
    { kind: 'jumpTo', x: 1600 },
    { kind: 'jumpTo', x: 1720 },
    { kind: 'runTo', x: 1834, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};

/** The pier and the far side, once the gate is open. */
const ACROSS: LevelSolutionScript['finalPlayer'] = [
  { kind: 'jumpTo', x: 1262 },
  { kind: 'jumpTo', x: 1480 },
  { kind: 'jumpTo', x: 1600 },
  { kind: 'jumpTo', x: 1720 },
  { kind: 'runTo', x: 1834, maxTicks: 200 },
  { kind: 'wait', ticks: 30 },
];

/**
 * The secret, proven in `echoGlass.test.ts`: echo 1 hops up at x 110 (you
 * land on the floor; it lands on the cyan step), waits 2 s, then walks on
 * to the plate. You jump onto its head and up onto the amber loft.
 */
export const STAGE_127_SECRET_ROUTES: Record<'gold', LevelSolutionScript> = {
  gold: {
    clones: [
      {
        roleLabel: 'Stands on the cyan step, then holds the gate plate',
        actions: [
          { kind: 'runTo', x: 110 },
          { kind: 'jump' },
          { kind: 'wait', ticks: 120 },
          { kind: 'walk', dir: 1, ticks: 136 },
        ],
      },
      {
        roleLabel: 'Falls through the cyan bridge: the step it leaves behind',
        actions: [
          { kind: 'runTo', x: 470 },
          { kind: 'jumpTo', x: 640 },
          { kind: 'runTo', x: 740 },
          { kind: 'waitForSwitch', switchId: 'p-gate', maxTicks: 600 },
          { kind: 'runTo', x: 1270, maxTicks: 400 },
          { kind: 'wait', ticks: 60 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'waitUntil', tick: 45 },
      { kind: 'jumpTo', x: 112 },
      { kind: 'jumpTo', x: 250 },
      { kind: 'runTo', x: 470 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'runTo', x: 740 },
      { kind: 'waitForSwitch', switchId: 'p-gate', maxTicks: 600 },
      { kind: 'runTo', x: 1100 },
      { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 600 },
      ...ACROSS,
    ],
  },
};
