import { INPUT_RIGHT } from '../api';
import { sanctumBell } from '../bells';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Iron-clad stone (Screen 2): Anchor Arrows snap on it. */
const iron = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/**
 * Stage 100 · The Hundredth Hour (plans/campaign/stages/stage_100.md).
 * Screen 1 is stage 1's courtyard at its own numbers, remembered
 * backwards: clone slot 1 is locked to the Memory Echo (`memoryEcho`,
 * stage 1's preset run: right 78 ticks, then stand), which reaches the
 * plate at tick 66 and holds the portcullis *down*. Screen 2 is the
 * courtyard in a mirror, with its plate Q behind its gate P2.
 *
 * - The Memory Echo is everyone's step to stage 1's secret ledge.
 * - Echo 2 rides the Memory Echo's head up to the ledge, anchors the winch
 *   beam and hauls onto the battlement (anchor 1), anchors the gap beam
 *   and swings the rampart gap (anchor 2), drops through the slot past
 *   the mirrored gatehouse and stands on Q: P2 rises.
 * - You climb the same way on echo 2's ring, drop off the rampart, jump
 *   the seam pit, go through P2 and jump off echo 2's head into the exit:
 *   stage 1's secret jump, mirrored.
 * - Gold: from the battlement, a level Resonance Arrow into the clock-bell
 *   (pulse 320) breaks the lantern over the secret ledge; drop back to
 *   the ledge, jump for it, and haul up again.
 *
 * Changes from the doc:
 * - **No gatehouse pillars**, only the lintel over the portcullis: solid
 *   pillars from the battlement to the floor walled the gate in, so the
 *   race to the open portcullis (tick 66, 133 needed) was fake.
 * - **The ramparts are 40 px below the battlements (y 180)**, and the gap
 *   is 270 px (880–1150). From y 140 an anchor in the gap beam is only
 *   101 px up (the world's top is a ceiling): that swing never carries
 *   back onto the rampart. From y 180 it's the measured 141 px swing, and
 *   a 240 px gap was a running jump (244 px with coyote time).
 * - **A gallery roof over the mirrored ledge** (1392–1640, iron), with a
 *   32 px slot by the mirrored battlement to drop through. With the doc's
 *   open sky, anyone walking off the mirrored battlement landed on the
 *   mirrored ledge (or fell through the portal): echo 2 wasn't needed.
 * - **The exit stands on a one-way dais (y 270)**, 30 px over the
 *   mirrored ledge: with its base on the ledge (y 300) a plain jump from
 *   the floor touched the portal (the exit takes feet within 36 px), and
 *   echo 2 wasn't needed. One-way, so the jump off echo 2's head still
 *   rises through it into the portal.
 * - **Gold shot from the battlement**, not the ledge: the doc's 45° line
 *   from the ledge to the clock-bell runs into the lintel. The lantern is
 *   a gold case (`contains`) that is never solid (`solid: false`): solid,
 *   it was a step 80 px over the ledge, and from it the battlement.
 *   It regrows (shut) 6 s after the ring; the second Resonance re-rings.
 * - **Par time 11 s** (doc 9 s): the scripted run takes 10.6 s.
 * - Left out: the Bell Sanctum overlay, the painted door, the mirrored
 *   spawn footprint, the Memory Echo's gold rim (it uses the relay gold),
 *   its dotted path and the rewriting tutorial prompt, the clock-strikes-
 *   twelve sting, and mirrored-courtyard edge shimmer.
 */
export const STAGE_100: LevelDef = {
  id: 'the-hundredth-hour',
  dayLabel: 'Lv 100 • Memory',
  title: 'The Hundredth Hour',
  subtitle: 'The room remembers it backwards.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1920,
  maxClones: 2,
  parAttempts: 2,
  parTimeMs: 11000,
  parMoves: 26,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  // Slot 1: stage 1's preset echo (right 78 ticks, then stand).
  memoryEcho: {
    from: 'preset:clocktower-tutorial',
    label: 'First Echo',
    inputs: [[INPUT_RIGHT, 78]],
  },
  spawn: spawnOn(80, 420),
  platforms: [
    // Screen 1: stage 1's courtyard at its own coordinates.
    block('fc-floor', 25, 420, 935),
    // The portcullis, reversed: down while the plate is held.
    {
      id: 'gate-1',
      x: 600,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-gate',
      behavior: 'extend',
      skin: 'portcullis',
    },
    ledge('secret-ledge', 360, 300, 120),
    // The lantern over it: a glass case holding the gold, never solid.
    {
      id: 'hh-lantern',
      x: 400,
      y: 220,
      width: 40,
      height: 40,
      style: 'glass',
      contains: 'gold',
      solid: false,
    },
    // The gatehouse lintel (its top is the battlement).
    block('hh-lintel', 560, 140, 120, 40),
    // Stage 1's portcullis winch housing: wood.
    {
      id: 'hh-beam',
      x: 440,
      y: 80,
      width: 160,
      height: 20,
      style: 'stone',
      material: 'wood',
    },
    block('hh-ramp-a', 680, 180, 200, 20),
    // Screen 2: the courtyard in a mirror, iron-clad but for the gap beam.
    {
      id: 'hh-gapbeam',
      x: 940,
      y: 0,
      width: 120,
      height: 20,
      style: 'stone',
      material: 'wood',
    },
    iron(block('hh-ramp-b', 1150, 180, 90, 20)),
    iron(block('hh-mlintel', 1240, 140, 120, 40)),
    // The gallery roof over the mirrored ledge: no dropping onto it. You
    // go down through the slot between it and the battlement. It sits 25 px
    // over the battlement so the exit's arch clears it.
    iron(block('hh-mroof', 1392, 115, 248, 40)),
    {
      id: 'P2',
      x: 1280,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'Q',
      behavior: 'retract',
      skin: 'portcullis',
    },
    iron(block('hh-floor2', 1140, 420, 755)),
    iron(ledge('mirror-ledge', 1440, 300, 120)),
    // The portal's dais, 30 px up (one-way, like the ledge).
    iron(ledge('mirror-dais', 1440, 270, 50)),
  ],
  switches: [
    {
      id: 'p-gate',
      x: 360,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 400, y: 420 },
        { x: 400, y: 150 },
        { x: 620, y: 150 },
      ],
    },
    {
      id: 'Q',
      x: 1480,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 1520, y: 420 },
        { x: 1520, y: 150 },
        { x: 1300, y: 150 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The stopped clock's bell: its pulse (160) falls short of the lantern
  // (211 px off); a Resonance arrow's (320) breaks it.
  bells: [sanctumBell('clock-bell', 620, 110)],
  goldFragment: { x: 420, y: 240 },
  exit: {
    x: 1460,
    y: 270,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Your first echo holds the gate shut now. Stand on your echo instead.',
    'From the old secret ledge, an Anchor Arrow into the winch beam takes you over the gatehouse.',
    'In the mirror the plate is behind the gate: your second echo goes the long way, with both anchors.',
  ],
};

/** Nock an Anchor Arrow, loose it 45° up and let it bite. */
const shootUp = (flightTicks: number): WaypointAction[] => [
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: flightTicks },
];

/** Onto the Memory Echo's head as it walks, then up through the secret ledge. */
const CLIMB_PAST: WaypointAction[] = [
  { kind: 'runTo', x: 170 },
  { kind: 'jumpTo', x: 400 },
  { kind: 'jump' },
];

/** From the secret ledge, haul to the winch-beam ring onto the battlement. */
const HAUL_OVER: WaypointAction[] = [
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 40 },
  { kind: 'wait', ticks: 12 },
  { kind: 'chain', action: 'release' },
];

/** From the rampart's end, an anchor into the gap beam: swing the gap. */
const OVER_GAP: WaypointAction[] = [
  { kind: 'runTo', x: 883 },
  ...shootUp(13),
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 4 },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
];

export const STAGE_100_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Plays stage 1 in the mirror: holds Q',
      actions: [
        ...CLIMB_PAST,
        // Anchor 1 into the winch beam, straight from where it lands.
        ...shootUp(22),
        ...HAUL_OVER,
        // Anchor 2 across the rampart gap.
        ...OVER_GAP,
        // Up onto the mirrored battlement, down the slot, onto Q.
        { kind: 'runTo', x: 1222 },
        { kind: 'jumpTo', x: 1376 },
        { kind: 'runTo', x: 1488 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 75 },
    { kind: 'runTo', x: 340 },
    { kind: 'jumpTo', x: 400 },
    { kind: 'jump' },
    // Echo 2's ring is still in the winch beam: hook it and haul over.
    { kind: 'face', dir: 1 },
    ...HAUL_OVER,
    // Down off the rampart's end, along the floor, over the seam pit.
    { kind: 'runTo', x: 950 },
    { kind: 'jumpTo', x: 1180 },
    { kind: 'runTo', x: 1262 },
    { kind: 'waitForSwitch', switchId: 'Q', maxTicks: 400 },
    // Through P2, onto echo 2's head, and up: stage 1's secret, mirrored.
    { kind: 'runTo', x: 1452 },
    { kind: 'jumpTo', x: 1488 },
    { kind: 'jump' },
  ],
};
