import type { LevelDef, PlatformDef, Point } from '../levels';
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

/** Echo glass (cyan): only echoes stand on it. A thin one-way pane. */
const echoGlass = (id: string, x: number, y: number): PlatformDef => ({
  id,
  x,
  y,
  width: 80,
  height: 12,
  style: 'ledge',
  solidFor: 'echoes',
});

/** A pane a Heavy Arrow shatters; it grows back 6 s later. */
const pane = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ id, x, y, width, height, style: 'glass' });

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

/** A gilded glass roof: stone drawn as glass (it never cracks). */
const roof = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ ...block(id, x, y, width, height), skin: 'glass-case' });

/** The crimson mote's orbit: a loop of 36 points round (cx, cy). */
const orbit = (cx: number, cy: number, r: number): Point[] =>
  Array.from({ length: 36 }, (_, i) => {
    const a = (i * Math.PI) / 18;
    return {
      x: Math.round((cx + r * Math.cos(a)) * 100) / 100,
      y: Math.round((cy + r * Math.sin(a)) * 100) / 100,
    };
  });

/**
 * Stage 144 · Crown Jewels (plans/campaign/stages/stage_144.md). A 2 × 2
 * key chamber: the Chrono-Key sits in a glass cupola at the top of a cyan
 * stair, and only an echo can take it.
 *
 * - Echo 1 crosses the court well, drops into the lift pit and climbs onto
 *   its east lip. It hooks the spring-drum weight HW-L 45° up, reels it
 *   onto PB (the lift starts) and Binds it level across the pit to pst-L.
 *   The rising deck scoops it up. At the top it hops onto E1, then onto
 *   E2's east end (you fell through both while recording it), and the grey
 *   field stalls it there: a stone step.
 * - Echo 2 rides up with you, hops E1, E2, echo 1's head and E3, walks
 *   through the shattered west wall to the key at the cupola's east end,
 *   then backs out to E3's west lip, out of the turret's reach. The key
 *   needs a living hand: had the turret shot echo 2, the key would fly
 *   back into the cupola and the door would stay shut.
 * - You ride up, Heavy the cupola's west wall 45° from x 1339, unmake the
 *   crimson mote with Resonance (it would turn echo 2 feral on its hop to
 *   E2), and wait under the turret's sill at pst-T. Once the turret's red
 *   sight has echo 2 at the cupola's door, you hook its tail ring 45° and
 *   tie it to the post before it fires: it fires harmlessly into the
 *   corner from then on. Then west, down
 *   the chute's one-way grate, back over the well, out through the door.
 * - Secret: once echo 2 is out of the turret's reach, Quick-Release the
 *   lock, cross the gallery, Anchor ao-G's underside 45° from x 520, haul
 *   and swing onto the jewel-case ledge, Heavy the case's east pane level
 *   and take the gold.
 *
 * Changes from the doc (each one either fits the engine or closes a route
 * with fewer echoes):
 * - The lift sits in a 60 px pit (deck top 1060, doc 1000) and the binder
 *   works from the pit's east lip, its toes over the deck, with pst-L
 *   across the pit (x 975; doc 1160) and PB right beside the lip (x 1100–
 *   1180; doc 1200–1280). A reel lands the weight 36 px from the hand, and
 *   the lift starts the tick it lands, so a binder standing on the deck
 *   drags (or, below it, the drum winds) the weight off PB before the Bind
 *   forms. From the lip the Bind holds, and the deck rises under the
 *   binder's toes and carries it up. HW-L hangs at x 1316 (doc 1300) for
 *   the 45° throw from there. PB takes only the weight (`blocksOnly`), so
 *   nobody holds the lift by standing on it.
 * - lift-J runs at 270 px/s (doc 135): a 4 s ride broke the 3 s idle rule.
 * - The case ledge is a one-way ledge (doc: stone). A stone ledge hid
 *   everything on it, and in the cupola, from the turret below it.
 * - The cupola's roof never cracks (a stone pane drawn as glass): an echo
 *   hopping onto a glass roof from E3 would crack it and fall in without
 *   the Heavy. Inside, an amber now-glass lining (west, east, floor) keeps
 *   the runner out: riding echo 1 up the stair (or vaulting off it) put
 *   the runner on the case ledge, one echo short. So the doc's "runner as
 *   key-bearer" alternative is closed, and "no living hand can reach it"
 *   holds.
 * - The key needs a living hand (`returnsIfCarrierDies`; doc: any touch
 *   counts for good). Otherwise echo 2 could take the key and be shot
 *   afterwards, and the run cleared with no lock at all. To make the
 *   shot certain, the cupola is 16 px wider (x 1600–1716; doc 1700), the
 *   key sits at its east end (x 1700; doc 1650) and the turret reaches
 *   410 px (doc 400). A dash in for the key and straight back out keeps
 *   echo 2 in its sight for 69–84 ticks, against the turret's 60-tick
 *   aim. Echo 1 on E2 (426 px) stays out of reach.
 * - An iron sill (x 1820–1862, y 382–414) under the turret hides the floor
 *   from it. Without it the walk to pst-T was shot. The turret's tail ring
 *   faces away from what it watches, so it can only be hooked from below
 *   while the turret looks up at echo 2 at the cupola's door (≈ 14.6 s;
 *   doc ≈ 11.5 s, before the climb). The doc's Stun is an equal answer
 *   from the same spot (45° from x 1830–1850), shot as the turret first
 *   sees echo 2: it wakes after echo 2 has backed out.
 * - The mote starts 95 ticks along its loop, so it would cross echo 2's
 *   hop to E2; you Heavy first, then shoot Resonance at ≈ 10.5 s.
 * - Echo 2 backs out to E3's west lip after the key. If it stayed in the
 *   turret's view, it would be shot as soon as the secret route released
 *   the lock.
 * - No paradox snags (no `corruption` flag; the field and mote work
 *   without it): echo 2's whole recording falls through the cyan stair,
 *   and a snag would stall it a step short of the key.
 * - The jewel case and its ledge sit 100 px lower (ledge top 300; doc
 *   200), so the haul from the ring under ao-G (y 200) swings down onto it.
 */
export const STAGE_144: LevelDef = {
  id: 'throne-crown-jewels',
  dayLabel: 'Lv 144 • Sovereign Throne',
  title: 'Crown Jewels',
  subtitle: 'No living hand can reach it. Your past can.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 24000,
  parMoves: 48,
  teaches: [],
  echoVault: true,
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  spawn: spawnOn(160, 1000),
  platforms: [
    iron('cj-wall-w', 0, 0, 25, 1080),
    iron('cj-wall-e', 1895, 0, 25, 1080),
    // SW court: the well is the open x 520–700.
    iron('cj-sw-w', 25, 1000, 495, 80),
    iron('cj-sw-e', 700, 1000, 300, 80),
    // SE lift room (the lift's shaft is x 1000–1100).
    iron('cj-se', 1100, 1000, 795, 80),
    // The top row: the gallery, the chute's grate, the jewel room.
    iron('cj-top-w', 25, 460, 835, 80),
    // The chute's one-way grate: you drop through it, nobody climbs it.
    {
      id: 'cj-grate',
      x: 860,
      y: 460,
      width: 80,
      height: 12,
      style: 'ledge',
      oneWay: 'down',
    },
    iron('cj-top-m', 940, 460, 60, 80),
    iron('cj-top-e', 1100, 460, 795, 80),
    // The cyan stair, the case ledge and the cupola.
    echoGlass('E1', 1300, 380),
    echoGlass('E2', 1400, 300),
    echoGlass('E3', 1500, 180),
    { id: 'cj-case', x: 1580, y: 180, width: 140, height: 16, style: 'ledge' },
    pane('cup-w', 1600, 110, 10, 70),
    pane('cup-e', 1706, 110, 10, 70),
    roof('cup-roof', 1600, 100, 116, 10),
    // Its amber lining: no living hand reaches the key, only an echo.
    nowGlass('cup-in-w', 1610, 110, 6, 70),
    nowGlass('cup-in-e', 1700, 110, 6, 70),
    nowGlass('cup-in-f', 1610, 174, 96, 6),
    // The turret's iron sill: it hides the floor from the turret.
    iron('tu-sill', 1820, 382, 42, 32),
    // NW gallery: the marked stone and the jewel case on its ledge.
    { ...block('ao-G', 260, 160, 40, 40), material: 'stone' },
    iron('gal-ledge', 80, 300, 120, 16),
    pane('jc-w', 100, 246, 6, 54),
    pane('jc-e', 154, 246, 6, 54),
    roof('jc-roof', 100, 240, 60, 6),
  ],
  switches: [
    {
      id: 'PB',
      x: 1100,
      y: 1000,
      width: 80,
      color: 'amber',
      label: 'Lift',
      wirePoints: [
        { x: 1140, y: 1000 },
        { x: 1140, y: 1070 },
        { x: 1100, y: 1070 },
      ],
      // Only the weight works it: bodies walk over it.
      blocksOnly: true,
    },
  ],
  posts: [
    { id: 'pst-L', x: 975, y: 1000 },
    { id: 'pst-T', x: 1840, y: 460 },
  ],
  counterweights: [
    {
      id: 'HW-L',
      x: 1316,
      rest: 760,
      top: 700,
      bottom: 980,
      return: 'springDrum',
      pulleys: [
        { x: 1316, y: 580 },
        { x: 1376, y: 580 },
      ],
    },
  ],
  movers: [
    {
      id: 'lift-J',
      width: 100,
      height: 20,
      mode: 'onSwitch',
      switchId: 'PB',
      path: [
        { x: 1050, y: 1070 },
        { x: 1050, y: 470 },
      ],
      speed: 270,
    },
  ],
  riftFields: [
    {
      id: 'gf-E2',
      rect: { x: 1400, y: 220, w: 80, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1472, y: 230 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  motes: [
    {
      id: 'mt-J',
      strain: 'feral',
      path: orbit(1440, 280, 90),
      mode: 'loop',
      speed: 60,
      offsetTicks: 95,
    },
  ],
  turrets: [{ id: 'TU', x: 1880, y: 380, mount: 'wall', face: -1, range: 410 }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: {
    id: 'crown-key',
    x: 1700,
    y: 160,
    returnsIfCarrierDies: true,
  },
  goldFragment: { x: 130, y: 278 },
  exit: {
    x: 60,
    y: 1000,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'Reel the weight onto the plate from the lip and Bind it across the pit. The deck carries you up.',
    'Only echoes stand on cyan glass. Stall one on the middle step and climb another over it to the key.',
    'Unmake the mote, Heavy the case, and tie the turret off from its post while it watches your echo.',
  ],
};

export const STAGE_144_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Binds the weight onto PB from the lip, rides up, stalls on E2',
      actions: [
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1040 },
        { kind: 'jumpTo', x: 1104 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 47 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitForMover', moverId: 'lift-J', at: 'end' },
        { kind: 'runTo', x: 1290 },
        { kind: 'jumpTo', x: 1314 },
        { kind: 'waitUntil', tick: 615 },
        { kind: 'jumpTo', x: 1466 },
      ],
    },
    {
      roleLabel: 'Climbs the cyan stair over echo 1 and takes the key',
      actions: [
        { kind: 'waitUntil', tick: 120 },
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1040 },
        { kind: 'waitForMover', moverId: 'lift-J', at: 'end' },
        { kind: 'runTo', x: 1290 },
        { kind: 'waitUntil', tick: 650 },
        { kind: 'jumpTo', x: 1314 },
        { kind: 'jumpTo', x: 1414 },
        { kind: 'jumpTo', x: 1466 },
        { kind: 'jumpTo', x: 1540 },
        { kind: 'runTo', x: 1700 },
        { kind: 'runTo', x: 1495 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 120 },
    { kind: 'runTo', x: 500 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 1016 },
    { kind: 'waitForMover', moverId: 'lift-J', at: 'end' },
    { kind: 'runTo', x: 1339 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', arrow: 'heavy', up: true },
    { kind: 'waitUntil', tick: 610 },
    { kind: 'fire', arrow: 'resonance', up: true },
    { kind: 'runTo', x: 1842 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForTurret', id: 'TU', until: 'aiming', who: 1 },
    { kind: 'wait', ticks: 36 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 900 },
    { kind: 'runTo', x: 720 },
    { kind: 'jumpTo', x: 470 },
    { kind: 'runTo', x: 66 },
  ],
};
