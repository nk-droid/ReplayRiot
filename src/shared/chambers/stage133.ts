import { driftingRiftField } from '../corruption';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Iron: an Anchor Arrow snaps on it and a hook clanks off. */
const iron = (
  id: string,
  x: number,
  y: number,
  width: number,
  height?: number
): PlatformDef => ({ ...block(id, x, y, width, height), material: 'metal' });

/** A rune span that unfolds over a gap while its plate is held. */
const span = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: 420,
  width: 360,
  height: 16,
  style: 'bridge',
  controlledBySwitchId: plate,
  behavior: 'extend',
});

/**
 * Vault 133 · The Unfinished Bridge (plans/campaign/stages/stage_133.md), a
 * vault (4 Eclipse Crown gold fragments). Four fatal gaps, each spanned by a
 * different way of leaving yourself behind:
 *
 * - Gap A: echo 1 walks onto PA on the start pier and stays: the rune
 *   stepping stone SA stands in the gap while it does. Echo 2 and you hop
 *   across on the stone.
 * - Gap B: on pier 2, echo 2 hooks the spring-drum weight CW-B 45° up, reels
 *   it down onto PS-B beside it and Binds it to the post behind it. SB
 *   unfolds and stays (the drum can't stretch a bind). It leaves head-on
 *   into the crimson wake as it comes west, so it passes clean.
 * - Gap C: echo 2 jumps from pier 3 onto the echo-glass stub (recording it,
 *   you fall through). In replay it stands there, snags against its fall
 *   and stalls: a stone step you hop across on.
 * - Gap D: you shoot an Anchor Arrow into the marked pillar, hook HW-D 45°
 *   up, reel it onto PD and Bind it to the ring. SD lasts the ring's life.
 *
 * Changes from the doc (engine physics, owner's rules, the cheese hunt):
 * - The hanging weights are `counterweights` with `return: 'springDrum'`
 *   (`springDrums.ts`; the doc's proposed `hangers`). A reel lands one on
 *   the floor 36 px beside you; it is no platform (you walk through it).
 * - Pillar pl-4 is 80 px tall (y 340–420; doc 300–420): 120 px can't be
 *   jumped (a jump rises ~106) and there is no way round, so the east half
 *   of pier 4, where gap D is worked, was out of reach. You hop it.
 * - pl-4 is split: an iron west half and the marked stone east half. From
 *   pier 3 a level Anchor into its west face, hooked mid-leap, hauled you
 *   onto pier 4 past gap C.
 * - Gap A has no spike pylon and no statue (an echo turned to stone is a
 *   dead echo, and no echo dies in the intended solution). Echo 1 holds
 *   plate PA instead, and a floating rune stepping stone (SA, x 620–660,
 *   y 440) stands in the gap while PA is held: two 140 px hops. Alone you
 *   can't hold PA and cross (it drops the instant you step off), and the
 *   gap is 320 px (a running jump carries ~245).
 * - Piers, beams and gantries are iron (Anchor Arrows snap): the
 *   engine anchors any stone, and the doc anchors only marked stone.
 * - The pier-3 beam runs on over gap C to x 1720 (doc: to 1580). Under the
 *   doc's beam you could ride echo 2 off the lip and jump off its head in
 *   mid-air past the beam's end onto pier 4, skipping the stall. The start
 *   pier's beam runs on to x 600 (doc: to 480) for the same reason: a jump
 *   off an echo's head in flight reached pier 2 without the stone.
 * - Echo 2 works from centre 864 (doc: left edge 860, centre 874): at 874
 *   it held PS-B by standing beside it (plates have ±10 px slack).
 * - Pace: echo 2 waits 1.25 s at the spawn and 1.6 s on SA while the wake
 *   sweeps pier 2, reaches pier 2 as the wake heads east, reels and binds
 *   (~0.9 s), waits 0.5 s and meets the westbound wake head-on on SB
 *   (exposure peaks at 33 of 60 ticks). You wait 1.9 s at the spawn, 1.9 s
 *   at the start pier's lip, 0.7 s on pier 2 and 1.7 s at pier 3's lip for
 *   the stall. Echo 1's recording is 1.4 s; it then holds PA to the end.
 *   The run takes 19.4 s; par is 24 s (doc 20 s: the wake's cycle fixes
 *   echo 2's crossing and the stall at ~12.8 s, so 20 s left no slack).
 * - Gap D is worked from centre ~2093, on PD (any spot a 45° throw reaches
 *   HW-D from is on PD, the doc's x 2120 included); the ring is 91 px from
 *   the hand and HW-D sits 127 px from it.
 * - Left out: mason's crosses, the notes mural, scaffold stubs, gantry and
 *   iron-banded weight art, the hook's "iron" label, first-clear rewards.
 *   Vaults hide no gold fragment.
 */
export const STAGE_133: LevelDef = {
  id: 'rift-unfinished-bridge',
  dayLabel: 'Lv 133 • Vault • Rift Bridge',
  title: 'The Unfinished Bridge',
  subtitle: 'Build it out of yourselves.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 2880,
  maxClones: 2,
  // Five Eclipse Crown fragments come before it (127–131).
  vaultUnlock: { region: 7, goldFragments: 4 },
  parAttempts: 5,
  parTimeMs: 24000,
  parMoves: 40,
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
    // The piers are brass-plated (Anchor Arrows snap); only the pillar's
    // marked east half takes one.
    iron('ub-start', 25, 420, 455),
    {
      id: 'SA',
      x: 620,
      y: 440,
      width: 40,
      height: 16,
      style: 'bridge',
      controlledBySwitchId: 'PA',
      behavior: 'extend',
    },
    iron('ub-p2', 800, 420, 200),
    span('SB', 1000, 'PS-B'),
    iron('ub-p3', 1360, 420, 220),
    {
      id: 'eg-C',
      x: 1700,
      y: 420,
      width: 100,
      height: 16,
      style: 'ledge',
      solidFor: 'echoes',
    },
    iron('ub-p4', 1920, 420, 240),
    iron('ub-pillar-w', 1960, 340, 20, 80),
    block('ub-pillar', 1980, 340, 20, 80),
    span('SD', 2160, 'PD'),
    iron('ub-far', 2520, 420, 360),
    // Scaffold beams 180 px over each pier's last 200 px: no room to vault.
    iron('ub-beam-a', 280, 230, 320, 10),
    iron('ub-beam-b', 800, 230, 200, 10),
    iron('ub-beam-c', 1360, 230, 360, 10),
    iron('ub-beam-d', 1920, 230, 240, 10),
    // The gantries the hanging weights' chains run over.
    iron('ub-gantry-b', 960, 150, 150, 10),
    iron('ub-gantry-d', 2240, 130, 160, 10),
  ],
  switches: [
    {
      id: 'PA',
      x: 360,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'SA',
      wirePoints: [
        { x: 400, y: 420 },
        { x: 400, y: 436 },
        { x: 480, y: 436 },
        { x: 640, y: 456 },
      ],
    },
    {
      id: 'PS-B',
      x: 880,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'SB',
      wirePoints: [
        { x: 920, y: 420 },
        { x: 920, y: 436 },
        { x: 1010, y: 436 },
      ],
    },
    {
      id: 'PD',
      x: 2080,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'SD',
      wirePoints: [
        { x: 2120, y: 420 },
        { x: 2120, y: 436 },
        { x: 2170, y: 436 },
      ],
    },
  ],
  posts: [{ id: 'pst-B', x: 820, y: 420 }],
  counterweights: [
    {
      id: 'CW-B',
      x: 1000,
      top: 200,
      bottom: 520,
      rest: 260,
      return: 'springDrum',
      pulleys: [
        { x: 1000, y: 168 },
        { x: 1060, y: 168 },
      ],
    },
    {
      id: 'HW-D',
      x: 2280,
      top: 180,
      bottom: 520,
      rest: 240,
      return: 'springDrum',
      pulleys: [
        { x: 2280, y: 148 },
        { x: 2350, y: 148 },
      ],
    },
  ],
  riftFields: [
    driftingRiftField({
      id: 'df-c',
      size: { w: 160, h: 160 },
      strain: 'feral',
      rail: {
        from: { x: 900, y: 420 },
        to: { x: 1460, y: 420 },
        speed: 120,
        mode: 'pingpong',
        dwellTicks: 30,
        startAt: 'to',
      },
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 2780,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The stepping stone stands only while the plate on the start pier is held. Leave an echo standing on it.',
    'Hook the hanging weight, reel it onto the plate, then Bind it to the post behind you. Leave before the crimson wake reaches you, head-on.',
    'Echo glass holds echoes: jump onto the stub and fall. Your echo stalls there, a step.',
    'No post on the fourth pier: shoot an Anchor into the marked stone, then Bind the weight to its ring and cross in its 6 s.',
  ],
};

export const STAGE_133_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds PA: the stepping stone stands in gap A',
      actions: [{ kind: 'runTo', x: 400 }],
    },
    {
      roleLabel:
        'Binds CW-B onto the plate, crosses head-on, stalls on the echo glass',
      actions: [
        { kind: 'wait', ticks: 75 },
        { kind: 'runTo', x: 466 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'waitUntil', tick: 325 },
        { kind: 'jumpTo', x: 830 },
        { kind: 'runTo', x: 864 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitUntil', tick: 470 },
        { kind: 'runTo', x: 1566, maxTicks: 400 },
        { kind: 'jumpTo', x: 1744, maxTicks: 90 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 115 },
    { kind: 'runTo', x: 466 },
    { kind: 'waitUntil', tick: 330 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'jumpTo', x: 830 },
    { kind: 'waitUntil', tick: 475 },
    { kind: 'runTo', x: 1566, maxTicks: 400 },
    { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 300 },
    { kind: 'jumpTo', x: 1744 },
    { kind: 'jumpTo', x: 1946 },
    { kind: 'jumpTo', x: 2094 },
    { kind: 'face', dir: -1 },
    { kind: 'fire', arrow: 'anchor' },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 40 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'bind' },
    { kind: 'runTo', x: 2814, maxTicks: 300 },
    { kind: 'wait', ticks: 30 },
  ],
};
