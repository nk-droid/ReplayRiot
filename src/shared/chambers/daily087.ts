import { driftingRiftField, sweepLamp } from '../corruption';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

const FLOOR = 420;
/** The catwalk's deck (its underside is 20 px lower). */
const DECK = 240;
/** The girders' underside: the top of both haste fields and the static. */
const ROOF = 140;
/** The pit's lip and its far side. */
const LIP = 1480;
const FAR = 1760;
/** The lintel's underside: 2 px over an echo's head on the deck. */
const LINTEL = 200;
/** The haste plate, sunk 40 px in a niche west of the spawn. */
const NICHE = 460;
/** The static's width: 53 ticks inside met head-on, over 60 met parked. */
const STATIC_W = 420;
/** Echo 1 sets off from the catwalk's west end (clean starts: 155–245). */
const CROSS_AT = 195;
/** Echo 2 steps into the niche; it lands on the plate 19 ticks later. */
const SWITCH_AT = 319;

/**
 * Daily 87 · Haste and Static (plans/daily/challenges/daily_087.md), Week
 * 13 day 3. Haste drifts an echo only where it differs from the recording.
 * HF-A over the static was lit when you recorded: free speed. HF-B over the
 * catwalk's end is lit by a plate the gallery echo never saw, so it runs
 * ahead of its memory, and 60 ticks after its lead tops 48 px it snags into
 * Stall on its own recorded path: a fall into the pit. When you press the
 * plate picks where on that fall it freezes, and the frozen dead echo is
 * the only way over a pit you can't jump.
 *
 * - Echo 1 climbs onto the catwalk, waits at its west end and sets off at
 *   195. Hasted, it meets the westbound Feral static head-on (53 ticks
 *   inside, clean), enters HF-B at 313, walks off the lip and dies.
 * - Echo 2 waits on the niche's lip and drops onto the plate at 338 (25
 *   ticks after echo 1 entered HF-B). Echo 1's lead tops 48 px at 364 and
 *   it snags at 423, 26 ticks into its fall: head 60 px over the floor,
 *   130 px out from the lip.
 * - You walk the floor under the catwalk to the lip, hop onto the frozen
 *   echo as it freezes and on to the far floor (escape 524, 8.7 s). The
 *   lamp's beam reaches it at 517 and wakes it at 547: jump by 504.
 *
 * Changes from the doc:
 * - No engine change: `HasteFieldDef.switchId` (the doc's proposal) is
 *   stage 129's, and the renderer already dims an unlit field.
 * - The static is 420 px wide (doc 360) and rides 180 px of rail (left edge
 *   440 ↔ 620, 120 px/s, resting 120 ticks: a 420-tick cycle). Exposure
 *   counts the centre point (doc: any part of the body), so the doc's
 *   360 px took 61 ticks to cross parked and 4 ticks of head-on motion made
 *   any crossing clean: echo 1 straight from the spawn came through clean
 *   (56 ticks) and clean starts spanned 185 ticks of the 420. Now head-on is
 *   53 ticks and parked breaks it: straight from the spawn it goes feral at
 *   221, and clean starts run 155–245 (doc: enter HF-A 156–251). The engine
 *   has no rail phase, so the westbound pass is 210–299 (doc 195–314). Its
 *   carriage is stage 130's sled on the deck (doc: a ceiling carriage); a
 *   body met head-on passes it.
 * - The girders' underside is y 140 (doc 120), the top of the static and
 *   both haste fields. Under the doc's girders an echo hopping straight from
 *   the spawn lifted its centre to 139, out of the box, every hop: its ring
 *   never passed 22 and it crossed the parked static clean (tested).
 * - An iron lintel over the pit's mouth (x 1480–1560, underside 200, 2 px
 *   over an echo's head on the deck). With echo 2 standing on the plate from
 *   the start, echo 1 drifts from the tick it enters HF-B and freezes just
 *   past the lip, 33 px under the deck; without the lintel you dropped onto
 *   it from the catwalk and crossed (tested, 468 ticks), and the plate's
 *   timing never mattered. Under the lintel you can't stand there. It also
 *   cuts the catwalk jump: the best fell 3 px short of the far floor without
 *   it, 124 px short with it.
 * - No Resonance Arrows (doc: K5's two). Purified, a feral echo resumes its
 *   walk from where it stands and snags 60 ticks later: one echo went feral
 *   in the parked static, you purified it on the catwalk at x 1343 and it
 *   walked off the lip and froze mid-fall (tested, escape at 578). Stun
 *   still answers a feral.
 * - The lamp is the angle form (`sweepLamp`): from (1880, 100) it sweeps
 *   110° → 147° and back every 420 ticks, 7° either side, 490 px (the doc's
 *   205° / 180–250° is another convention). Its beam covers the freeze
 *   during cycle ticks 96–175 (doc 95–155). It never reaches the catwalk or
 *   the floor, so it can't purify a feral there. It is what stops you
 *   pressing the plate yourself: with one echo, you on the plate and the
 *   lamp dark, the run escaped (866 ticks); lit, every freeze is woken
 *   before you can walk from the plate to the pit.
 * - The plate window is wider than the doc's 12 ticks: a freeze is usable
 *   for plates 7–46 ticks after echo 1 enters HF-B (doc 19–31). Early ones
 *   freeze higher, and you can drop onto them from the catwalk's lip (7–15);
 *   late ones freeze up to 90 px under the floor line, and you can drop
 *   onto them (or ride the falling echo down) and jump out (the doc counted
 *   those too deep). Before 7 it freezes under the lintel; after 46 it falls
 *   out of the world first.
 * - An echo standing at the lip is a chain anchor (clean echoes are fixed
 *   hooks). No swing from it reached the far floor (3264 swings searched,
 *   the best 39 px short).
 * - Timing: echo 1 enters HF-B at 313 (doc 312), the plate at 338 (doc
 *   337), the freeze at 423 (doc 421.5) at (1610, feet 398; doc 415). Echo
 *   1 climbs from x 170 (the doc's 220 bonks S1's underside). Walls close
 *   both ends; the pit's west wall, the catwalk, girders, lintel and far
 *   floor are iron.
 * - Left out: the Clarity Salt reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine fields), the Primer
 *   card, the drift ghost's lead arc and the (E, p) debug overlay. The
 *   static's sled, the beam and the drift ghost are the renderer's usual
 *   tells.
 */
export const DAILY_087: LevelDef = {
  id: 'daily-087-haste-and-static',
  dayLabel: 'Daily 67 • The Rift Crown',
  title: 'Haste and Static',
  subtitle: 'Switch the haste late, and your dead echo becomes a bridge.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 11000,
  parMoves: 30,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(146, FLOOR),
  platforms: [
    block('hs-wall-w', 0, 0, 20),
    block('hs-floor-w', 20, FLOOR, 40),
    block('hs-niche', 60, NICHE, 40),
    block('hs-floor', 100, FLOOR, LIP - 20 - 100),
    { ...block('hs-pit-w', LIP - 20, FLOOR, 20), material: 'metal' },
    block('hs-s1', 240, 340, 80, 20),
    block('hs-s2', 320, 280, 80, 20),
    { ...block('hs-gallery', 400, DECK, LIP - 400, 20), material: 'metal' },
    { ...block('hs-girders', 400, 0, LIP - 400, ROOF), material: 'metal' },
    // The lintel over the pit's mouth, just over an echo's head on the deck.
    { ...block('hs-lintel', LIP, 0, 80, LINTEL), material: 'metal' },
    { ...block('hs-far', FAR, FLOOR, 140), material: 'metal' },
    { ...block('hs-wall-e', 1900, 0, 20), material: 'metal' },
  ],
  switches: [
    {
      id: 'ph',
      x: 60,
      y: NICHE,
      width: 40,
      color: 'cyan',
      label: 'Haste',
      wirePoints: [
        { x: 80, y: NICHE + 6 },
        { x: 10, y: NICHE + 6 },
        { x: 10, y: ROOF - 4 },
        { x: 1080, y: ROOF - 4 },
      ],
    },
  ],
  hasteFields: [
    { id: 'hf-a', x: 440, y: ROOF, width: 600, height: DECK - ROOF },
    // The end haste runs only while its plate is held.
    {
      id: 'hf-b',
      x: 1080,
      y: ROOF,
      width: LIP - 1080,
      height: DECK - ROOF,
      switchId: 'ph',
    },
  ],
  riftFields: [
    driftingRiftField({
      id: 'fd',
      size: { w: STATIC_W, h: DECK - ROOF },
      strain: 'feral',
      rail: {
        from: { x: 440 + STATIC_W / 2, y: DECK },
        to: { x: 1040 - STATIC_W / 2, y: DECK },
        speed: 120,
        dwellTicks: 210 - (600 - STATIC_W) / 2,
      },
    }),
  ],
  lamps: [
    sweepLamp({
      id: 'lamp',
      x: 1880,
      y: 100,
      cone: { lengthPx: 490, halfAngleDeg: 7 },
      sweep: { fromDeg: 110, toDeg: 147, periodTicks: 420 },
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1834,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Gold light runs you half again as fast. Static that rides with you breaks an echo; met head-on, it passes clean.',
    'Haste switched on after an echo was recorded runs it ahead of itself. A second later it freezes, on its own path.',
    'Press the plate later and the echo freezes lower on its fall. Hop across before the lamp wakes it.',
  ],
};

export const DAILY_087_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Crosses the static head-on, walks off the lip: the step',
      actions: [
        { kind: 'runTo', x: 170 },
        { kind: 'jumpTo', x: 280 },
        { kind: 'jumpTo', x: 360 },
        { kind: 'jumpTo', x: 420 },
        { kind: 'waitUntil', tick: CROSS_AT },
        { kind: 'runTo', x: 1700, maxTicks: 400 },
      ],
    },
    {
      roleLabel: 'Drops onto the haste plate',
      actions: [
        { kind: 'runTo', x: 114 },
        { kind: 'waitUntil', tick: SWITCH_AT },
        { kind: 'runTo', x: 74 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 60 },
    { kind: 'runTo', x: 1466, maxTicks: 500 },
    { kind: 'waitForClone', clone: 0, strain: 'stall' },
    { kind: 'jumpTo', x: 1610 },
    { kind: 'jumpTo', x: 1800 },
    { kind: 'runTo', x: 1834 },
  ],
};
