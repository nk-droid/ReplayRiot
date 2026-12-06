import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Echo glass (cyan): only echoes stand on it. A thin one-way pane. */
const echoGlass = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 12,
  style: 'ledge',
  solidFor: 'echoes',
});

/** Now glass (amber): only the live runner meets it. */
const nowGlass = (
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
  style: 'stone',
  solidFor: 'runner',
});

/**
 * Stage 148 · The Hour Before (plans/campaign/stages/stage_148.md).
 * The last corridor before the throne: no enemies, no hazards. The
 * clock-door wants three bodies on three hour-plates; you have two echoes.
 * The third is the Kneeling Keeper, a discarded echo frozen in Stall on a
 * slab that slides in the floor (`frozenEchoes.ts`): free it with a
 * Resonance Arrow when its gold memory-line ends on `P-K` and it walks
 * its last second of memory onto the plate.
 *
 * - Echo 1 walks right into the amber case. You bump its glass; in replay
 *   it walks through onto `H1`. Its recording ended at the wall, so it
 *   snags and stalls there: stone, still on the plate.
 * - Echo 2 runs to the cyan stair (a low hop over the kneeling Keeper on
 *   the way) and hops three times. You fall through each pane; in replay
 *   it climbs ES1, ES2, ES3 and stands on `H2` (it snags up there, on the
 *   plate, harmless).
 * - You stop at x 1000 and loose Resonance at the Keeper as it rides east
 *   (its line is gold from slab x ≈ 1304 to 1404), then walk on to the door.
 *
 * Changes from the doc:
 * - The clock-door runs from the world's top (y 0; doc y 40): the world's
 *   top is the ceiling, and a 40 px gap over the door would pass a body.
 * - You loose the arrow from x 1000 as you arrive (doc: wait at x 1250 for
 *   the slab at x 1340). From 1250 the Keeper is freed while echo 2 is
 *   hopping over it, and a walking Keeper underneath can catch its landing.
 *   From 1000 it is freed before echo 2 gets there and is on `P-K` long
 *   before echo 2 passes. The window is the doc's (slab x 1304–1404
 *   eastbound, ≈ 2.5 s).
 * - Echo 2 hops the Keeper low (the alcove's underside is 104 px over the
 *   floor right where the two meet).
 * - The slab is a mover deck 80 × 20 lying flush in the floor (its top is
 *   the floor's, y 420); the engine has no `inset` flag (the doc's
 *   `dwellTicks` is `pauseTicks`, path points are deck centres).
 */
export const STAGE_148: LevelDef = {
  id: 'throne-hour-before',
  dayLabel: 'Lv 148 • Sovereign Throne',
  title: 'The Hour Before',
  subtitle:
    'Three hours to wake the door. Two echoes, and one you left behind.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 16000,
  parMoves: 24,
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
  spawn: spawnOn(160, 420),
  platforms: [
    block('hb-wall-w', 0, 0, 25),
    // Screen 1: the Gallery of the Erased, and the one empty amber case.
    block('hb-floor1', 25, 420, 935),
    nowGlass('hb-case-w', 560, 372, 16, 48),
    nowGlass('hb-case-e', 704, 372, 16, 48),
    block('hb-roof', 560, 356, 160, 16),
    // Screen 2: the Undertime Window (black glass over the sea, solid).
    block('hb-floor2', 960, 420, 960),
    block('hb-alcove', 1320, 300, 80, 16),
    // Screen 3: the Threshold: the cyan stair and the clock-door.
    block('hb-floor3', 1920, 420, 960),
    echoGlass('ES1', 2080, 380, 80),
    echoGlass('ES2', 2120, 340, 80),
    echoGlass('ES3', 2160, 300, 80),
    {
      id: 'CD',
      x: 2700,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchIds: ['P-K', 'H1', 'H2'],
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  movers: [
    {
      id: 'mv-K',
      width: 80,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 1200, y: 430 },
        { x: 1500, y: 430 },
      ],
      speed: 40,
      pauseTicks: 60,
    },
  ],
  frozenEchoes: [
    {
      id: 'kp',
      riding: 'mv-K',
      recording: { ticks: 60, input: 'right' },
      purifiedBy: ['resonance', 'bell', 'lamp'],
      countsAsBody: true,
    },
  ],
  switches: [
    {
      id: 'H1',
      x: 600,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'First hour',
      wirePoints: [
        { x: 640, y: 420 },
        { x: 2720, y: 420 },
      ],
    },
    {
      id: 'P-K',
      x: 1560,
      y: 420,
      width: 80,
      color: 'magenta',
      label: 'Keeper’s hour',
      wirePoints: [
        { x: 1600, y: 420 },
        { x: 2720, y: 420 },
      ],
    },
    {
      id: 'H2',
      x: 2170,
      y: 300,
      width: 60,
      color: 'cyan',
      label: 'Last hour',
      wirePoints: [
        { x: 2200, y: 300 },
        { x: 2240, y: 300 },
        { x: 2720, y: 200 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1360, y: 278 },
  exit: {
    x: 2790,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Three hour-plates, two echoes. The third body kneels on the glass.',
    'Amber glass stops only you. Cyan glass holds only echoes: record the climb by falling.',
    'Loose Resonance at the Keeper when its gold line ends on the plate.',
  ],
};

/** Over the amber case: onto its roof and off the far side. */
const OVER_THE_CASE: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 520 },
  { kind: 'jumpTo', x: 660 },
  { kind: 'jumpTo', x: 800 },
];

export const STAGE_148_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Walks through the amber case onto the first hour',
      actions: [{ kind: 'walk', dir: 1, ticks: 123 }],
    },
    {
      roleLabel: 'Climbs the cyan stair you fall through: the last hour',
      actions: [
        ...OVER_THE_CASE,
        { kind: 'runTo', x: 1250 },
        { kind: 'jumpTo', x: 1470, holdJumpTicks: 5 },
        { kind: 'runTo', x: 2060 },
        { kind: 'jumpTo', x: 2090 },
        { kind: 'jumpTo', x: 2140 },
        { kind: 'jumpTo', x: 2196 },
      ],
    },
  ],
  finalPlayer: [
    ...OVER_THE_CASE,
    { kind: 'runTo', x: 1000 },
    { kind: 'fire', arrow: 'resonance' },
    { kind: 'runTo', x: 2824, maxTicks: 600 },
    { kind: 'wait', ticks: 30 },
  ],
};

/**
 * The secret, proven in `chamberSecrets148.test.ts`: before you free it,
 * the Keeper is a step that travels. Hop it low as it rides under the
 * alcove, wait past the slab, hop onto its head east of the alcove and
 * jump up-left into the niche (82 px up from the head; no jump from the
 * floor reaches it). Drop back, free the Keeper on its westbound pass
 * (its line is gold from slab x ≈ 1423 down to 1323) and walk to the door.
 */
export const STAGE_148_SECRET_ROUTES: Record<'gold', LevelSolutionScript> = {
  gold: {
    clones: STAGE_148_SOLUTION.clones,
    finalPlayer: [
      ...OVER_THE_CASE,
      { kind: 'runTo', x: 1250 },
      { kind: 'jumpTo', x: 1470, holdJumpTicks: 5 },
      { kind: 'runTo', x: 1500 },
      { kind: 'waitUntil', tick: 420 },
      { kind: 'jumpTo', x: 1462 },
      { kind: 'jumpTo', x: 1360 },
      { kind: 'runTo', x: 1150 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 680 },
      { kind: 'fire', arrow: 'resonance' },
      { kind: 'runTo', x: 2824, maxTicks: 600 },
      { kind: 'wait', ticks: 30 },
    ],
  },
};
