import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { sanctumBell } from '../bells';
import { rayLaser } from '../prisms';
import { block, ledge, spawnOn } from './build';

/** A pane of singing glass. */
const glass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<PlatformDef> = {}
): PlatformDef => ({ id, x, y, width, height, style: 'glass', ...extra });

/**
 * Stage 108 · Crystal Resonance (plans/campaign/stages/stage_108.md).
 * Two screens, two beams, one bell. The Chord Hall is split by the wild
 * prism P1's beam pillar; the Fold is shut by a full-height beam and a
 * pane of singing glass, behind grey Stall static.
 *
 * - Echo 1, the turner, climbs the stair to LD and fires its one arrow
 *   level at P1: the pillar swings SW onto the floor at x 260–300. It is
 *   left on the west side of the new beam for good.
 * - Echo 2, the bell's echo, waits in the shelter (floor x 304–449,
 *   between the pillar and where the beam will land), walks on when P1
 *   turns, and through the static toward the Fold plate. On replay the
 *   static stalls it at x ≈ 1195, 55 px short of the plate.
 * - You shelter with echo 2, follow it east, and jump into `bl-2` over its
 *   frozen body: one ring breaks the glass gate and purifies echo 2, which
 *   walks on onto the plate and cuts the Fold beam. Walk through both.
 *
 * Changes from the doc:
 * - No echo dies (owner's rule). The doc shorted each beam with a
 *   shattered echo. Screen 1: echo 1 turns P1 instead of standing where it
 *   lands, and the crossers wait where it can't land. Screen 2: E2 is cut
 *   by the Fold plate (x 1250–1290) between the static and E2, so the bell
 *   releases echo 2 onto the plate instead of into the beam. E2 stays dark
 *   while echo 2 stands there; the glass's 6 s is the window.
 * - P1's frost sheath (an arrow panel, x 400–464, y 203–263). A 45° shot
 *   reaches P1 only up its SW diagonal, and an arrow flies 10 px a tick, so
 *   a shooter on the floor at the doc's x 261 (or mid-jump in the shelter)
 *   had time to step into the shelter before the beam swung onto the shot
 *   line: one body crossed alone. The sheath catches every such arrow (the
 *   beam and bodies pass it), so only a level shot from LD's height turns
 *   P1, and that shooter is left above the new beam.
 * - Quiver: one Stun arrow per body, not recovered (doc: Stun, Resonance
 *   ×2, Anchor ×2). With two arrows you turn P1 to SW from LD, then to W
 *   from LD's west end and drop under the beam before it lands: the hall
 *   is open (W runs at y 200) with no echo, and one echo did everything.
 * - The Fold is spaced for the plate: E2 at x 1320 (doc 1260), the glass
 *   gate at x 1370 (doc 1320), `bl-2` at (1250, 310) (doc (1230, 330)).
 *   The lintel runs from the roof down to the gate (doc: a slab at y 280),
 *   so nothing vaults over the glass.
 * - The static is 160 px tall (doc 120): a jump's peak (centre y 295) left
 *   the doc's field for a few ticks and reset its count, so an echo that
 *   hopped across never stalled and stood on the plate by itself.
 * - `bl-1` hangs at (180, 80) (doc (160, 200)): at the doc's height the
 *   climb up the stair rang it and opened the case for free. Now only a
 *   full jump at LD's west end (or an arrow) reaches it.
 * - Each emitter hangs in a stone housing from the roof.
 * - Secret: ring `bl-1` from LD's west end (the case breaks) and hop west
 *   onto the shelf for the gold, then shelter before P1 turns (echo 1
 *   fires later for it): +3.2 s (`chamberSecrets108.test.ts`).
 * - Left out: first-clear Spirit Ink and silver map fragment, the
 *   shelter's frost ring, the "one bell, two doors" etching, the brass
 *   sheep-bell art (the code-drawn bell stands in) and frost-sheath art
 *   (drawn as a wooden panel).
 */
export const STAGE_108: LevelDef = {
  id: 'crystal-resonance',
  dayLabel: 'Lv 108 • Caverns',
  title: 'Crystal Resonance',
  subtitle: 'One bell, two doors.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 21000,
  parMoves: 24,
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 0, recover: false },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('cr-floor', 25, 420, 1895),
    // Screen 1: the Chord Hall.
    block('cr-h1', 468, 0, 24, 24),
    ledge('cr-sl1', 60, 340, 80),
    ledge('cr-sl2', 140, 280, 60),
    ledge('cr-ld', 200, 220, 200),
    block('cr-shelf', 40, 160, 100, 20),
    glass('cr-case', 60, 140, 60, 20, { contains: 'gold' }),
    // Screen 2: the Fold.
    block('cr-h2', 1308, 0, 24, 24),
    block('cr-gate', 1370, 0, 20, 300),
    glass('cr-gw', 1370, 300, 20, 120),
  ],
  switches: [
    {
      id: 'p-fold',
      x: 1250,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Fold',
      wirePoints: [
        { x: 1270, y: 420 },
        { x: 1270, y: 432 },
        { x: 1320, y: 432 },
        { x: 1320, y: 420 },
      ],
    },
  ],
  lasers: [
    rayLaser('lz-chord', 480, 25, 90),
    {
      id: 'lz-fold',
      x1: 1320,
      y1: 25,
      x2: 1320,
      y2: 420,
      controlledBySwitchIds: ['p-fold'],
    },
  ],
  prisms: [{ id: 'pr-chord', x: 480, y: 200, angle: 90, hookable: false }],
  // P1's frost sheath: it catches every arrow climbing at 45° from below
  // (the beam and bodies pass it), so only a level shot from LD turns P1.
  panels: [{ id: 'cr-sheath', x: 400, y: 203, width: 64, height: 60 }],
  bells: [sanctumBell('bl-1', 180, 80), sanctumBell('bl-2', 1250, 310)],
  riftFields: [
    {
      id: 'rf-fold',
      rect: { x: 960, y: 260, w: 280, h: 160 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 960, y: 300 },
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 90, y: 150 },
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An arrow turns a prism one step clockwise. You get one each.',
    'Wait between the pillar and where it will fall: the turn can’t reach you there.',
    'Grey static freezes an echo. A bell’s ring wakes it and breaks glass.',
    'One bell, two doors: ring it over your frozen echo.',
  ],
};

/** P1 facing SW: its beam lands on the floor at x 260–300. */
const SW = 135;

export const STAGE_108_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The turner: one level shot from LD swings P1 to SW',
      actions: [
        { kind: 'runTo', x: 100 },
        { kind: 'jumpTo', x: 100 },
        { kind: 'jumpTo', x: 186 },
        { kind: 'jumpTo', x: 260 },
        { kind: 'runTo', x: 380 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'The bell’s echo: shelters, then walks into the static',
      actions: [
        { kind: 'runTo', x: 410 },
        { kind: 'waitForPrism', id: 'pr-chord', angle: SW, maxTicks: 400 },
        { kind: 'runTo', x: 1270, maxTicks: 400 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 360 },
    { kind: 'waitForPrism', id: 'pr-chord', angle: SW, maxTicks: 400 },
    { kind: 'runTo', x: 1150, maxTicks: 400 },
    { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 200 },
    { kind: 'jumpTo', x: 1228 },
    { kind: 'waitForSwitch', switchId: 'p-fold', maxTicks: 120 },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
  ],
};
