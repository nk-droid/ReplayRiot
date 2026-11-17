import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge } from './build';

/** Hold left or right for exactly `ticks` (a recording that must not drift). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'walk',
  dir,
  ticks,
});

/** A glass pane: solid stone drawn as clear glass. */
const glass = (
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
  skin: 'glass-case',
});

/**
 * Stage 71 · Funhouse (plans/campaign/stages/stage_071.md). Three tricks
 * from the hall, each at its simplest, wired together.
 *
 * - Echo 1 walks left from the spawn through the cyan gallery, hops the
 *   right block and comes down on the silver seam (x 205) just as its ring
 *   fills: it breaks Mirrored about the seam (x 209, 4 px into its last
 *   drop). Rehearsed walking back right over the block to the painted
 *   mark, it walks left over the left block onto PM instead. G1 rises.
 * - Echo 2 waits 2.7 s, then walks right through G1 into the crimson bath
 *   and breaks feral against the bath's far wall. You are the only clean
 *   body (echo 1 is Mirrored): it hunts you, 2.1 s behind you at A2.
 * - You hop into the hanging ring A2 and come out of B2 inside the sealed
 *   glass pit. For 3 s after you use a ring a feral follows you through it
 *   (`feral.ts`): it hops into A2 after you. You hook RP and haul up onto
 *   the ledge by the lip, 120 px over the pit floor (out of its jump); it
 *   is shut in on PC, the plate that spans the pit floor. G3 rises.
 * - You hop into ring C at the chasm's lip and come out of D over the far
 *   floor, then walk to the portal.
 * - The gold: walk under C to the very lip and leap for the floating ring
 *   Ga; it drops you into the sealed glass case (Gb). Walk right over the
 *   gold into Hb, out of Ha above the far floor. Miss Ga and you fall.
 *
 * Changes from the doc:
 * - Ring A2 hangs at y 340 (doc 390, on the floor line): a walker's centre
 *   passes under it, so only a hop (or a feral following you) goes in. On
 *   the floor every feral chasing you right walked into it with or
 *   without the follow rule. B2 sits at y 430 (doc 480) so a body that
 *   hops into A2 comes out above the pit floor (and a feral pacing the
 *   pit floor walks under B2, never back out).
 * - The pit's lip is 120 px over its floor (y 390, doc 130 px, y 380), and
 *   you haul onto a one-way ledge (x 1800–1880) that runs out from it
 *   under the glass roof. Ring RP hangs from the roof's end at (1840,
 *   346): a hook flies level or at 45° only, so from the pit floor it can
 *   reach a ring 145 px up, and a reeled body hangs 43 px under its ring.
 *   120 px is still beyond a feral's jump (106).
 * - The crimson field runs to the top of the world (doc y 200–500) so
 *   nobody crosses the bath in the air above it.
 * - Ring Ha hangs at y 250 (doc 330): at 330 a hop from the far floor went
 *   into it and out of Hb inside the case, the gold with no dare. At 250
 *   it is out of a floor jump's reach. The case's roof is at y 60–80 (doc:
 *   unstated) so a body coming out of Gb never starts inside it.
 * - Walls close both ends of the hall (x 0–25, 2855–2880).
 * - Left out: the painted seam and reflection mark decals, the funhouse
 *   distortion panels and the window reflections (the client draws the
 *   fields, rings and glass).
 */
export const STAGE_071: LevelDef = {
  id: 'funhouse',
  dayLabel: 'Lv 71 • Mirrors',
  title: 'Funhouse',
  subtitle: 'Reflect a helper behind you. Lead the hunter into the glass.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 18000,
  parMoves: 28,
  echoVault: true,
  corruption: true,
  teaches: [],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: { x: 520, y: 382 },
  platforms: [
    block('fh-wall-l', 0, 0, 25),
    block('fh-floor-1', 25, 420, 1075),
    { id: 'fh-block-l', x: 130, y: 380, width: 30, height: 40, style: 'stone' },
    { id: 'fh-block-r', x: 250, y: 380, width: 30, height: 40, style: 'stone' },
    {
      id: 'fh-gallery-ceil',
      x: 160,
      y: 260,
      width: 280,
      height: 40,
      style: 'stone',
    },
    {
      id: 'gate-1',
      x: 900,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'pm',
      behavior: 'retract',
      skin: 'portcullis',
    },
    { id: 'fh-lintel-1', x: 900, y: 0, width: 40, height: 180, style: 'stone' },
    block('fh-bath', 1100, 500, 240),
    block('fh-floor-2', 1340, 420, 280),
    // The sealed glass pit: its left wall and roof are glass.
    glass('fh-pit-glass-l', 1620, 300, 20, 240),
    glass('fh-pit-roof', 1620, 300, 220, 20),
    block('fh-pit-floor', 1640, 510, 240),
    block('fh-floor-3', 1880, 420, 420),
    { id: 'fh-lip', x: 1880, y: 390, width: 40, height: 30, style: 'stone' },
    ledge('fh-pit-ledge', 1800, 390, 80),
    {
      id: 'gate-3',
      x: 2000,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'pc',
      behavior: 'retract',
      skin: 'portcullis',
    },
    {
      id: 'fh-lintel-3',
      x: 2000,
      y: 0,
      width: 40,
      height: 180,
      style: 'stone',
    },
    // The glass case over the chasm (the gold): floor, walls, roof.
    {
      id: 'fh-case-floor',
      x: 2400,
      y: 200,
      width: 180,
      height: 20,
      style: 'stone',
    },
    glass('fh-case-l', 2380, 60, 20, 160),
    glass('fh-case-r', 2580, 60, 20, 160),
    glass('fh-case-top', 2380, 60, 220, 20),
    block('fh-floor-4', 2580, 420, 275),
    block('fh-wall-r', 2855, 0, 25),
  ],
  portals: [
    { id: 'cd', a: { x: 2280, y: 340 }, b: { x: 2620, y: 340 } },
    { id: 'gg', a: { x: 2400, y: 300 }, b: { x: 2420, y: 160 } },
    { id: 'hh', a: { x: 2540, y: 180 }, b: { x: 2700, y: 250 } },
    { id: 'a2b2', a: { x: 1500, y: 340 }, b: { x: 1660, y: 430 } },
  ],
  rings: [{ id: 'rp', x: 1840, y: 346, mount: 'ceiling' }],
  switches: [
    {
      id: 'pm',
      x: 25,
      y: 420,
      width: 95,
      color: 'cyan',
      label: 'PM',
      // Up the wall, along the ceiling to G1.
      wirePoints: [
        { x: 72, y: 420 },
        { x: 72, y: 30 },
        { x: 920, y: 30 },
        { x: 920, y: 180 },
      ],
    },
    {
      id: 'pc',
      x: 1640,
      y: 510,
      width: 240,
      color: 'amber',
      label: 'PC',
      wirePoints: [
        { x: 1760, y: 510 },
        { x: 1760, y: 530 },
        { x: 2020, y: 530 },
        { x: 2020, y: 420 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fc',
      rect: { x: 160, y: 300, w: 280, h: 120 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 300, y: 300 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fb',
      rect: { x: 1100, y: 0, w: 240, h: 500 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1220, y: 500 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 2480, y: 176 },
  exit: {
    x: 2800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Stop on the seam. Your echo reflects about the spot where it breaks.',
    'A feral follows you through a ring if it’s close behind.',
    'The pit’s lip is out of its jump. Your chain reaches it.',
  ],
};

export const STAGE_071_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Breaks Mirrored on the seam: walks back onto PM',
      actions: [
        hold(-1, 47),
        { kind: 'jumpTo', x: 205, holdJumpTicks: 3 },
        { kind: 'runTo', x: 205 },
        { kind: 'wait', ticks: 20 },
        { kind: 'jumpTo', x: 300, holdJumpTicks: 3 },
        { kind: 'runTo', x: 335 },
      ],
    },
    {
      roleLabel: 'Turns feral in the crimson bath: the trapped weight on PC',
      actions: [{ kind: 'wait', ticks: 160 }, hold(1, 200)],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 880 },
    { kind: 'waitForSwitch', switchId: 'pm', maxTicks: 200 },
    { kind: 'runTo', x: 1080 },
    { kind: 'jumpTo', x: 1200 },
    { kind: 'runTo', x: 1300 },
    { kind: 'jumpTo', x: 1380 },
    { kind: 'runTo', x: 1460 },
    { kind: 'jumpTo', x: 1709 },
    { kind: 'runTo', x: 1709 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 40 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 2240, maxTicks: 400 },
    { kind: 'jumpTo', x: 2700 },
    { kind: 'runTo', x: 2834, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ],
};
