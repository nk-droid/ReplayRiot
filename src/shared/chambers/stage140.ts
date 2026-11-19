import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Iron-banded: an Anchor Arrow snaps on it and a hook clanks off. */
const iron = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), material: 'metal' });

/** A marked stone outcrop: the only faces an Anchor Arrow bites. */
const outcrop = (id: string, x: number, y: number): PlatformDef => ({
  ...block(id, x, y, 40, 40),
  material: 'stone',
});

/** A hatch in a slab, open (retracted) while its circuit is on. */
const hatch = (
  id: string,
  x: number,
  y: number,
  width: number,
  switchId: string
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 20,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior: 'retract',
  material: 'metal',
});

/**
 * Stage 140 · Ascension Shaft (plans/campaign/stages/stage_140.md). A
 * 960 × 2700 shaft climbed in three beacon segments under the eclipse
 * (480-tick cycle, 180 dark; the sky restarts at each segment's tick 0 and
 * is dark on segment ticks 100–279, 580–759, …). Walls, slabs and ledges
 * are iron: Anchor Arrows bite only the marked stone (ao-4, ao-1).
 *
 * - The Stalled Tower (floors 5–4): every echo on the grey pit freezes.
 *   Echo 1 stands on the mark and freezes. Echo 2 waits in the alcove (you
 *   hop onto its head there), walks in carrying you, hops onto echo 1 and
 *   leaps: the static freezes it at the top of the leap with you aboard.
 *   You jump onto the plinth (5A), hook R-5 and swing onto 5B, light the
 *   latch T-H4 (hatch H4 opens), bounce SP-5 up through H4 onto 4L and
 *   SP-4, drift onto 4A, Anchor ao-4 and haul onto beacon B1's ledge.
 * - The Bound Lift (floors 3–2): echo 1 reels the spring-drum weight HW-B
 *   onto PB and Binds it to pst-B: lift-B runs and stays up. A lift sent at
 *   once carries echo 2 through the grey band gf-B in the dark and it
 *   freezes there; echo 1 watches the dial and starts it as the dark ends.
 *   Echo 2 and you jump the gap onto the deck; at the top it walks onto the
 *   echo-glass shelf and holds P-H2 (H2 opens); you hook R-2 through H2 and
 *   haul onto the slab: beacon B2.
 * - The Double Vault (floor 1): echo 1 stands on lift-C's deck and lights
 *   T-C; echo 2 hops onto echo 1, you onto echo 2, and the lift carries the
 *   stack up. At the top echo 1 jumps, echo 2 vaults off it at its apex and
 *   you vault off echo 2: your feet peak 73 px over the summit (383 over
 *   the deck) and you drift west onto it. Exit.
 * - Secret: from the summit's lip, Anchor the stone lintel ao-1 45° up,
 *   swing east over the 260 px gap onto the gold ledge, take the gold, and
 *   Anchor ao-1 again from the ledge's lip to swing back. (The double
 *   vault can also drift east onto the gold ledge; the way back is still
 *   the Anchor swing.)
 *
 * Changes from the doc (each one closes a route with fewer echoes, or keeps
 * the owner's flow rules):
 * - Segment A: a lone echo frozen mid-jump in the doc's field (or one the
 *   runner rides up) was as tall a step as the doc's two-echo tower, so one
 *   echo cleared it. The plinth 5A is now 265 px over floor 5 (doc 160;
 *   floor 5 at y 2600, doc 2660), out of reach of any one-echo step (≤ 246),
 *   and the tower is echo 2 frozen at the top of a leap off echo 1 with you
 *   aboard (reaches 284). The grey field covers the whole pit to a leap's
 *   height (x 160–340, y 2400–2600) so no echo there is a launch pad, and
 *   the spawn alcove has a 160 px roof (no vault). Recording order now
 *   matters: echo 1 is the base.
 * - R-5 (626, 2176) and 5B at y 2340 sit level with the plinth (the doc's
 *   swing landed 160 px higher than it started: not swingable); 5B starts
 *   280 px from the plinth (no running jump). H4 and SP-5 are at 5B's east
 *   end, 4L/SP-4 west of H4 (mirrored), T-H4 at (660, 2180).
 * - ao-4 is a stone block at x 270–310, y 1576–1616 over B1's ledge: the
 *   doc's spot needed a swing ending 100 px above its start (a haul now).
 * - Segment B: the reeler stands east of PB (the doc's mark was on PB, so
 *   the lift left at once), HW-B hangs up-left of it at (60, 1601) and
 *   pst-B is behind it at x 260. lift-B runs at 360 px/s (doc 160: a 5.6 s
 *   ride and a 4.5 s wait for echo 1 broke the 3 s idle rule) and its top
 *   stop is 116 px under the slab (doc 100: you jumped through H2), so the
 *   shelf ES-P is at y 876. The band gf-B is 240 px tall (doc 80) so the
 *   faster ride still freezes echo 2 in a dark crossing, and the eclipse
 *   phase is offset 200 (doc 0) so the dark falls on a lift sent at once:
 *   echo 1 waits ≈ 2.7 s, not 4.5 s.
 * - B1 and B2 have no `requires`: the engine's beacon requirement takes
 *   plates only and ignores echoes on them (P-H2 is held by an echo by
 *   design). The routes force H4 and H2 anyway.
 * - A mover never stops under a stalled echo (not built): a deck that
 *   carries echo 2 into a dark crossing leaves it frozen mid-shaft and goes
 *   on up; the shelf is never reached either way.
 * - Segment C: lift-C's top stop is y 460 (doc 440) and it runs at 240 px/s
 *   (doc 80) with the stack built before it starts. With the doc's numbers
 *   echo 2 leaping off a standing echo 1 (one vault, two echoes) reached
 *   the summit by 2 px; now that tops out 29 px short and only the double
 *   vault (reach 77) lands. ao-1 is a 35 px stone lintel under the world's
 *   top (x 345–380): only shots from the summit's or the gold ledge's lip
 *   reach it (the summit and gold ledge shield every line from below).
 *   The gold ledge is level with the summit (x 500–935, y 150; doc y 280):
 *   the doc's way back climbed 130 px on a swing.
 */
export const STAGE_140: LevelDef = {
  id: 'eclipse-ascension-shaft',
  dayLabel: 'Lv 140 • Eclipse Gate',
  title: 'Ascension Shaft',
  subtitle: 'Five storeys up. Every answer turns an echo into architecture.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 960,
  height: 2700,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 45000,
  parMoves: 90,
  echoVault: true,
  corruption: true,
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  eclipse: { period: 480, darkTicks: 180, phaseOffset: 200 },
  spawn: spawnOn(106, 2600),
  segments: [
    {
      id: 'stalled-tower',
      title: 'The Stalled Tower',
      spawn: spawnOn(106, 2600),
      maxClones: 2,
      beacon: { x: 200, y: 1760 },
    },
    {
      id: 'bound-lift',
      title: 'The Bound Lift',
      spawn: spawnOn(186, 1760),
      maxClones: 2,
      beacon: { x: 800, y: 760 },
    },
    {
      id: 'double-vault',
      title: 'The Double Vault',
      spawn: spawnOn(786, 760),
      maxClones: 2,
    },
  ],
  platforms: [
    iron('as-wall-w', 0, 0, 25, 2700),
    iron('as-wall-e', 935, 0, 25, 2700),
    // Floor 5: the alcove, the grey pit, the plinth (5A), 5B, the slab.
    iron('as-f5', 25, 2600, 910, 100),
    iron('as-alcove', 25, 2180, 175, 260),
    iron('as-5a', 340, 2335, 140, 265),
    iron('as-5b', 760, 2340, 175, 20),
    iron('as-slab4', 25, 2160, 825, 20),
    hatch('H4', 850, 2160, 85, 'T-H4'),
    // Floor 4: 4L (on the slab), 4A, the outcrop, B1's ledge, the far floor.
    iron('as-4l', 760, 2100, 90, 60),
    iron('as-4a', 560, 1860, 200, 20),
    outcrop('ao-4', 270, 1576),
    iron('as-b1', 25, 1760, 335, 20),
    iron('as-f3-e', 600, 1760, 335, 20),
    // Floors 3–2: the echo shelf, the slab with H2 and lift-C's well.
    {
      id: 'ES-P',
      x: 380,
      y: 876,
      width: 140,
      height: 12,
      style: 'ledge',
      solidFor: 'echoes',
    },
    iron('as-slab2-a', 25, 760, 255, 20),
    iron('as-slab2-b', 360, 760, 200, 20),
    hatch('H2', 560, 760, 120, 'P-H2'),
    iron('as-slab2-c', 680, 760, 255, 20),
    // Floor 1: the summit, the gold ledge and the marked stone lintel.
    iron('as-summit', 25, 150, 215, 20),
    iron('as-gold', 500, 150, 435, 20),
    { ...block('ao-1', 345, 0, 35, 12), material: 'stone' },
  ],
  switches: [
    {
      id: 'PB',
      x: 80,
      y: 1760,
      width: 80,
      color: 'amber',
      label: 'Lift',
      wirePoints: [
        { x: 120, y: 1760 },
        { x: 120, y: 1772 },
        { x: 520, y: 1772 },
      ],
    },
    {
      id: 'P-H2',
      x: 420,
      y: 876,
      width: 80,
      color: 'cyan',
      label: 'H2',
      wirePoints: [
        { x: 460, y: 876 },
        { x: 460, y: 782 },
        { x: 560, y: 782 },
      ],
    },
  ],
  targets: [
    { id: 'T-H4', x: 660, y: 2180, ticks: 0, latch: true },
    { id: 'T-C', x: 441, y: 600, ticks: 0, latch: true },
  ],
  springs: [
    { id: 'SP-5', x: 862, y: 2340, width: 60 },
    { id: 'SP-4', x: 776, y: 2100, width: 60 },
  ],
  rings: [
    { id: 'R-5', x: 626, y: 2176 },
    { id: 'R-2', x: 700, y: 700 },
  ],
  posts: [{ id: 'pst-B', x: 260, y: 1760 }],
  counterweights: [
    {
      id: 'HW-B',
      x: 60,
      top: 1560,
      bottom: 1740,
      rest: 1601,
      return: 'springDrum',
      pulleys: [
        { x: 60, y: 1560 },
        { x: 130, y: 1560 },
      ],
    },
  ],
  movers: [
    {
      id: 'lift-B',
      width: 80,
      height: 20,
      mode: 'onSwitch',
      switchId: 'PB',
      path: [
        { x: 560, y: 1770 },
        { x: 560, y: 886 },
      ],
      speed: 360,
    },
    {
      id: 'lift-C',
      width: 80,
      height: 20,
      mode: 'onSwitch',
      switchId: 'T-C',
      path: [
        { x: 320, y: 770 },
        { x: 320, y: 470 },
      ],
      speed: 240,
    },
  ],
  riftFields: [
    {
      id: 'gf-A',
      rect: { x: 160, y: 2400, w: 180, h: 200 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 330, y: 2410 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'gf-B',
      rect: { x: 500, y: 1160, w: 120, h: 240 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 610, y: 1280 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 880, y: 128 },
  exit: {
    x: 100,
    y: 150,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Every echo in the grey pit freezes. Ride echo 2 in from the alcove: it leaps off echo 1 and freezes at the top with you aboard.',
    'Reel the weight onto the plate and Bind it, but watch the dial: the lift must carry echo 2 through the grey band in the light.',
    'Stack up on the deck before the lift goes. At the top echo 1 jumps, echo 2 vaults off it, and you vault off echo 2.',
  ],
};

export const STAGE_140_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Freezes standing in the grey pit: the low step',
          actions: [{ kind: 'runTo', x: 236 }],
        },
        {
          roleLabel: 'Leaps off echo 1 and freezes at the top: you ride it up',
          actions: [
            { kind: 'runTo', x: 140 },
            { kind: 'waitUntil', tick: 45 },
            { kind: 'runTo', x: 205 },
            { kind: 'jumpTo', x: 236, holdJumpTicks: 3 },
            { kind: 'jump' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 2 },
        { kind: 'jump', holdJumpTicks: 10 },
        { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 300 },
        { kind: 'jumpTo', x: 400 },
        { kind: 'runTo', x: 486 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 8 },
        { kind: 'waitForChain', until: 'swinging', maxTicks: 60 },
        { kind: 'pump', times: 1, dir: 1 },
        { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 800 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'walk', dir: 1, ticks: 22 },
        { kind: 'wait', ticks: 20 },
        { kind: 'walk', dir: -1, ticks: 14 },
        { kind: 'wait', ticks: 40 },
        { kind: 'walk', dir: -1, ticks: 40 },
        { kind: 'runTo', x: 559 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 30 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'waitForChain', until: 'swinging', maxTicks: 60 },
        { kind: 'waitForSwing', dir: -1, angleDeg: 10 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Reels the weight onto PB and Binds it: the lift runs',
          actions: [
            { kind: 'waitUntil', tick: 160 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 40 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'bind' },
          ],
        },
        {
          roleLabel: 'Rides the lift through the band, holds P-H2 on the shelf',
          actions: [
            { kind: 'waitUntil', tick: 110 },
            { kind: 'runTo', x: 352 },
            { kind: 'jumpTo', x: 560 },
            { kind: 'waitForMover', moverId: 'lift-B', at: 'end' },
            { kind: 'walk', dir: -1, ticks: 25 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 110 },
        { kind: 'runTo', x: 352 },
        { kind: 'jumpTo', x: 570 },
        { kind: 'waitForMover', moverId: 'lift-B', at: 'end' },
        { kind: 'runTo', x: 545 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSwitch', switchId: 'P-H2' },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'waitForChain', until: 'swinging', maxTicks: 60 },
        { kind: 'pump', times: 1, dir: 1 },
        { kind: 'waitForSwing', dir: 1, angleDeg: 10 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 800 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Base of the stack: lights T-C, jumps at the top',
          actions: [
            { kind: 'runTo', x: 300 },
            { kind: 'waitUntil', tick: 150 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'waitForMover', moverId: 'lift-C', at: 'end' },
            { kind: 'jump' },
          ],
        },
        {
          roleLabel: 'Rides echo 1 up and vaults off it at its apex',
          actions: [
            { kind: 'runTo', x: 330 },
            { kind: 'jumpTo', x: 307 },
            { kind: 'waitUntil', tick: 290 },
            { kind: 'jump' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 340 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'jumpTo', x: 307 },
        { kind: 'waitUntil', tick: 310 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 100 },
      ],
    },
  ],
};
