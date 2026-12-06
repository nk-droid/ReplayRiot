import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { sanctumBell } from '../bells';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 99 · Belfry Ascent (plans/campaign/stages/stage_099.md). Three
 * storeys of the Belfry, one beacon segment each, two stairs per storey up
 * to the central pillar's sundials (B1, B2) and the loft door.
 *
 * - Nave (y 1080–1620). West: an echo hooks cage CA, ties it to winch WA,
 *   treads its plate (CA down, counterweight bell BA up: `lifts.ts`), steps
 *   off and unties at 5 s; you board behind bat-N's sweep and ride up to
 *   Ga, Gb, B1. East: through bat-N, three 45° shots and an echo's two make
 *   a five-step ladder on the panel (four arrows each, 5 s life); cross GR,
 *   jump the 180 px gap and walk the dry cistern to B1.
 * - Choir loft (y 540–1080). West: echo 1 jumps at V1 twice; echo 2 vaults
 *   off it onto L1, anchors beam W, hauls and drops onto L2 and jumps at
 *   V2; you vault onto L1, haul on echo 2's ring and vault off echo 2 onto
 *   B2's walkway, timed around the chime bat that rings bell BB. East:
 *   board crate CB, an echo ties sluice SB from post P (GLB shuts it out),
 *   ride the cistern up, out through GUB and up to B2.
 * - Vow gallery (y 0–540). West: echo 1 blind-pulls stone SBA from brace
 *   BR2; you join from BR1 and the block slides onto heavy plate HPA
 *   (`heavyCrates.ts`); up through hatch GPA and the grates to the loft.
 *   East: an echo holds plate PPB inside crimson field FPB; pass GPB before
 *   it turns Feral and leaves; climb the cracking glass stair and jump the
 *   bridge gap to the loft.
 * - Secrets: gold over the loft (an echo's head under the bell beam), ink
 *   under the raised bell BA, ink low in the full cistern
 *   (`STAGE_099_SECRET_ROUTES`).
 *
 * Changes from the doc:
 * - No Resonance Arrows (doc ×2): they stick in panels as steps, so six
 *   arrows built the five-step ladder solo. The Resonance cure for the
 *   Feral (an alternative) goes with them.
 * - Fields as built: `cageLifts` (not `lifts`), `sanctumBell`, brace
 *   `width`, water `x/y/width/height`.
 * - The doc's nave bridge ran through the cistern's bed. B1's walkway now
 *   runs through the cistern (dry while SB is shut; GLB and a new east gate
 *   GEB stand open then) to a landing; the gap is x 1520–1700 (doc
 *   1360–1540), GR x 1700–1840. The walkway west of B1 is a one-way grate
 *   (Gb is 90 px under it).
 * - bat-N starts at its east end flying west (doc: west end): with the
 *   doc's phase it was far east whenever the cage was down.
 * - Cage CA rests at y 1320 (doc 1360, travel 260) with its ring 50 px
 *   under it, so the doc's hook mark still reaches: from the floor an Echo
 *   Vault reached a cage at 1360 and skipped the winch.
 * - Cistern levels [1100, 660] at 150 px/s (doc [1080, 620], 120): dry
 *   when shut (a walker's centre is under a 1080 surface), and a ride under
 *   3 s. Its top is the lid of the gallery walkway (y 560–580), so CB tops
 *   out at 640, GUB is y 580–640 and the landing (doc "east grate") is at
 *   640, 80 px under B2's one-way walkway. CB at x 1240 (doc 1220): a crate
 *   just inside GLB's 80 px doorway couldn't be boarded.
 * - Ink 2 at (1428, 860), 200 px under the full surface (doc: a bed nook,
 *   which the dry walk-through passed for free).
 * - L1 at y 900, W at 680–690 (doc 920, 690–700): the 45° hook from L1 to
 *   W was 284 px (Chain II: 280). L2 x 600–760 (doc 640–800): a full haul
 *   leaves you hanging just over it. Timings re-cut around the bat (the
 *   doc's ticks put the hauls and the V2 vault in its crests): echo 2
 *   anchors at 230 and jumps at 460, you vault at 478; you haul on echo
 *   2's ring.
 * - Gallery west: hatch GPA over the braces (x 700–780, doc 440–520) and
 *   the slab at y 480 (doc 440): the reeled block ends between the reelers
 *   and the doc's hatch, and walkway-to-slab was 120 px. The slab runs to
 *   the west wall and a cap closes its east end (an Echo Vault from B2
 *   reached the slab around either end). Grates at 400/320/240. Brace roles
 *   swapped: the newer actor (you) must be nearer the block.
 * - Gallery east: the duct is cut and PPB sits before GPB. Anything an echo
 *   crawls you can too, and the duct came up on PPB behind GPB, under the
 *   stair: a route with no echo. GPB has a lintel to y 200 (no vault). The
 *   Feral is held behind GPB once it leaves PPB, so the stair is a climb on
 *   cracking glass, not a chase; bell BF still shatters GS2–GS4 and
 *   purifies, but no route needs it. Stair x 1500–1700 (doc 1320–1520) for
 *   a run-up past GPB; br3b is a one-way grate you jump up through from GS4
 *   (the doc's solid beam roofed GS4).
 * - Gold radius 12 (default 30: a plain jump from the loft took it).
 * - Left out: the Bellringer's Vow mural, fork carvings, sundials.
 */
/** A thin one-way grate (12 px), so bodies can stand under it. */
const grate = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  ...ledge(id, x, y, width),
  height: 12,
});

export const STAGE_099: LevelDef = {
  id: 'belfry-ascent',
  dayLabel: 'Lv 99 • Sanctum',
  title: 'Belfry Ascent',
  subtitle: 'Two stairs to every storey.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 1920,
  height: 1620,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 45000,
  parMoves: 90,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 0, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(86, 1580),
  segments: [
    {
      id: 'ringers-nave',
      title: 'The Ringers’ Nave',
      spawn: spawnOn(86, 1580),
      maxClones: 2,
      beacon: { x: 960, y: 1100 },
    },
    {
      id: 'choir-loft',
      title: 'The Choir Loft',
      spawn: spawnOn(946, 1100),
      maxClones: 2,
      beacon: { x: 960, y: 560 },
    },
    {
      id: 'vow-gallery',
      title: 'The Vow Gallery',
      spawn: spawnOn(946, 560),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ba-wall-w', 0, 0, 40, 1620),
    block('ba-wall-e', 1880, 0, 40, 1620),
    // The central pillar: B1, B2 and the loft on its three sections.
    { ...block('ba-p1', 880, 1100, 160, 360), material: 'metal' },
    { ...block('ba-p2', 880, 560, 160, 340), material: 'metal' },
    { ...block('ba-p3', 880, 160, 160, 200), material: 'metal' },
    // Segment 1: the nave floor, the west grates and the east ladder.
    block('ba-floor', 40, 1580, 1840, 40),
    grate('ba-ga', 560, 1280, 140),
    grate('ba-gb', 720, 1190, 140),
    grate('ba-walk-w', 600, 1100, 280),
    block('ba-panel-wall', 1840, 1100, 40, 480),
    grate('ba-gr', 1700, 1100, 140),
    // B1's east walkway runs on through the cistern's dry bed and out of
    // its east door to the landing over the bridge gap (x 1520–1700).
    { ...block('ba-bridge', 1040, 1100, 480, 40), material: 'metal' },
    // Segment 2 east: the cistern (x 1200–1440, bed 1100), lid at 560.
    { ...block('ba-cis-w', 1180, 640, 20, 380), material: 'metal' },
    { ...block('ba-cis-e', 1440, 580, 20, 440), material: 'metal' },
    {
      id: 'ba-glb',
      x: 1180,
      y: 1020,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'ba-sb',
      behavior: 'extend',
      skin: 'portcullis',
    },
    {
      id: 'ba-geb',
      x: 1440,
      y: 1020,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'ba-sb',
      behavior: 'extend',
      skin: 'portcullis',
    },
    {
      id: 'ba-gub',
      x: 1180,
      y: 580,
      width: 20,
      height: 60,
      style: 'bridge',
      controlledBySwitchId: 'ba-sb',
      behavior: 'retract',
      skin: 'portcullis',
    },
    { ...block('ba-landing', 1040, 640, 140, 20), material: 'metal' },
    // Segment 2 west: L1, beam W (wood), L2.
    grate('ba-l1', 400, 900, 160),
    { ...block('ba-beam-w', 560, 680, 80, 10), material: 'wood' },
    grate('ba-l2', 600, 740, 160),
    // Segment 3: B2's walkways at 560 (one-way west, the cistern lid east).
    grate('ba-walk3-w', 40, 560, 840),
    grate('ba-walk3-e', 1040, 560, 160),
    { ...block('ba-lid', 1200, 560, 260, 20), material: 'metal' },
    block('ba-walk3-far', 1460, 560, 420, 20),
    // Segment 3 west: the hatch slab (hatch GPA over the braces), its cap
    // by the pillar, the stair grates and the bell beam over the loft.
    { ...block('ba-slab-a', 40, 480, 660, 20), material: 'metal' },
    { ...block('ba-slab-b', 780, 480, 100, 20), material: 'metal' },
    {
      id: 'ba-gpa',
      x: 700,
      y: 480,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'ba-hpa',
      behavior: 'retract',
    },
    { ...block('ba-cap', 860, 360, 20, 120), material: 'metal' },
    grate('ba-g1', 640, 400, 160),
    grate('ba-g2', 440, 320, 160),
    grate('ba-g3', 640, 240, 160),
    grate('ba-bell-beam', 900, 40, 120),
    // Segment 3 east: gate GPB (and its lintel) past plate PPB, the glass
    // stair, and the beam bridge back to the loft (gap x 1240–1420).
    {
      id: 'ba-gpb',
      x: 1380,
      y: 400,
      width: 20,
      height: 160,
      style: 'bridge',
      controlledBySwitchId: 'ba-ppb',
      behavior: 'retract',
      skin: 'portcullis',
    },
    { ...block('ba-lintel', 1380, 200, 20, 200), material: 'metal' },
    { ...grate('ba-gs1', 1500, 480, 80), height: 10, style: 'glass' },
    { ...grate('ba-gs2', 1620, 400, 80), height: 10, style: 'glass' },
    { ...grate('ba-gs3', 1500, 320, 80), height: 10, style: 'glass' },
    { ...grate('ba-gs4', 1620, 240, 80), height: 10, style: 'glass' },
    grate('ba-br3b', 1420, 160, 320),
    { ...block('ba-br3a', 1040, 160, 200, 20), material: 'metal' },
  ],
  panels: [
    {
      id: 'ba-panel',
      x: 1840,
      y: 1100,
      width: 20,
      height: 480,
      stuckTicks: 300,
    },
  ],
  water: [
    { id: 'w-cis', x: 1200, y: 660, width: 240, height: 440, startY: 1100 },
  ],
  sluices: [
    {
      id: 'ba-sb',
      waterId: 'w-cis',
      levels: [1100, 660],
      handle: { x: 1150, y: 1081 },
      slotPx: 40,
      ratePxPerSec: 150,
    },
  ],
  posts: [{ id: 'ba-p', x: 1090, y: 1100 }],
  // Segment 1 west: winch WA lowers cage CA; bell BA is its counterweight.
  cageLifts: [
    {
      id: 'ba-lift',
      cage: {
        x: 720,
        w: 120,
        topY: 1320,
        bottomY: 1580,
        ring: { dx: 60, dy: 50 },
      },
      bell: { x: 120, w: 80, h: 80, restY: 1500, weight: 4 },
      pulleys: [
        { x: 780, y: 1140 },
        { x: 160, y: 1140 },
      ],
      returnPxPerSec: 240,
    },
  ],
  winches: [{ id: 'ba-wa', x: 620, y: 1580, plateId: 'ba-pwa' }],
  braces: [
    { id: 'ba-br1', x: 690, y: 560, width: 40 },
    { id: 'ba-br2', x: 730, y: 560, width: 40 },
  ],
  bats: [
    { id: 'ba-batn', minX: 660, maxX: 1260, y: 1530, startX: 1260, dir: -1 },
    { id: 'ba-bat', minX: 560, maxX: 840, y: 760, startX: 560, dir: 1 },
  ],
  switches: [
    {
      id: 'ba-pwa',
      x: 500,
      y: 1580,
      width: 80,
      color: 'cyan',
      label: 'Winch',
      wirePoints: [
        { x: 580, y: 1580 },
        { x: 620, y: 1580 },
      ],
    },
    {
      id: 'ba-hpa',
      x: 600,
      y: 560,
      width: 80,
      color: 'amber',
      label: 'Hatch',
      weight: 2,
      wirePoints: [
        { x: 640, y: 560 },
        { x: 640, y: 540 },
        { x: 740, y: 540 },
        { x: 740, y: 500 },
      ],
    },
    {
      id: 'ba-ppb',
      x: 1260,
      y: 560,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 1300, y: 560 },
        { x: 1300, y: 390 },
        { x: 1390, y: 390 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'ba-fpb',
      rect: { x: 1220, y: 440, w: 160, h: 120 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1230, y: 450 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  bells: [sanctumBell('ba-bb', 700, 776), sanctumBell('ba-bf', 1736, 316)],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'ba-cb', x: 1240, y: 1060, size: 40 },
    { id: 'ba-sba', x: 460, y: 520, size: 40, material: 'stone' },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 960, y: 18, radius: 12 },
  inkCaches: [
    { id: 'ba-ink-1', x: 160, y: 1560, amount: 10 },
    { id: 'ba-ink-2', x: 1428, y: 860, amount: 10 },
  ],
  exit: {
    x: 960,
    y: 160,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Two stairs up: an echo works the winch and unties it, or shoots the top two arrow steps.',
    'Board the crate before an echo ties the sluice from outside the cistern.',
    'Two braced chains slide the stone; the newer actor stands nearer the block.',
    'Every storey has two stairs up to its sundial: take either.',
  ],
};

type Segment = NonNullable<LevelSolutionScript['segments']>[number];
type Actions = Segment['finalPlayer'];

/** Off the spawn: hop bell BA. */
const HOP_BA: Actions = [{ kind: 'jumpTo', x: 230 }];

/** Segment 1, west: the winch lowers the cage; ride it up to B1. */
const NAVE_WEST: Segment = {
  clones: [
    {
      roleLabel: 'Winch operator: hooks cage CA, ties to WA, treads, unties',
      actions: [
        ...HOP_BA,
        { kind: 'runTo', x: 605 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'runTo', x: 618 },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 540 },
        { kind: 'waitForLift', id: 'ba-lift', min: 260 },
        { kind: 'runTo', x: 618 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'chain', action: 'untie' },
      ],
    },
  ],
  finalPlayer: [
    ...HOP_BA,
    { kind: 'runTo', x: 625 },
    // bat-N sweeps west over the lowered cage; run on behind it.
    { kind: 'waitUntil', tick: 265 },
    { kind: 'runTo', x: 780 },
    { kind: 'waitForLift', id: 'ba-lift', max: 0 },
    { kind: 'jumpTo', x: 660 },
    { kind: 'jumpTo', x: 800 },
    { kind: 'jumpTo', x: 860 },
    { kind: 'runTo', x: 960, maxTicks: 200 },
  ],
};

/** Climb the five arrow steps, cross GR and the bridge gap, on to B1. */
const LADDER_UP: Actions = [
  { kind: 'runTo', x: 1820 },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'runTo', x: 1712 },
  { kind: 'jumpTo', x: 1490 },
  { kind: 'runTo', x: 1300 },
  { kind: 'jumpTo', x: 1200 },
  { kind: 'runTo', x: 960, maxTicks: 200 },
];

/** Segment 1, east: an echo volley and three live shots make the ladder. */
const NAVE_EAST: Segment = {
  clones: [
    {
      roleLabel: 'Volley: steps 5 and 4 from x 1459 and 1539',
      actions: [
        ...HOP_BA,
        { kind: 'runTo', x: 1459, maxTicks: 500 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1539 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
      ],
    },
  ],
  finalPlayer: [
    ...HOP_BA,
    { kind: 'runTo', x: 1619, maxTicks: 500 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1699 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1779 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    ...LADDER_UP,
  ],
};

/** A haul on an anchor in beam W from L1, released onto L2. */
const HAUL_W: Actions = [
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 40 },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
];

/** Segment 2, west: two Echo Vaults and the haul, under the bat. */
const LOFT_WEST: Segment = {
  clones: [
    {
      roleLabel: 'Vault mount at V1: jumps at 100 and 250',
      actions: [
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 100 },
        { kind: 'jump' },
        { kind: 'waitUntil', tick: 250 },
        { kind: 'jump' },
      ],
    },
    {
      roleLabel: 'Vaults onto L1, anchors beam W, hauls to L2, mount at V2',
      actions: [
        { kind: 'runTo', x: 640 },
        { kind: 'jump' },
        { kind: 'waitUntil', tick: 118 },
        { kind: 'jumpTo', x: 500, maxTicks: 120 },
        { kind: 'runTo', x: 420 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 230 },
        { kind: 'fire', arrow: 'anchor', up: true },
        // Let the bat pass first: a hook thrown into its path catches it.
        { kind: 'wait', ticks: 44 },
        ...HAUL_W,
        { kind: 'runTo', x: 700 },
        { kind: 'waitUntil', tick: 460 },
        { kind: 'jump' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 640 },
    { kind: 'jump' },
    { kind: 'waitUntil', tick: 268 },
    { kind: 'jumpTo', x: 500, maxTicks: 120 },
    { kind: 'runTo', x: 420 },
    { kind: 'face', dir: 1 },
    // Echo 2's anchor still holds: haul on it once the bat has passed.
    { kind: 'waitUntil', tick: 330 },
    ...HAUL_W,
    { kind: 'runTo', x: 694 },
    { kind: 'jump' },
    { kind: 'waitUntil', tick: 478 },
    { kind: 'jumpTo', x: 760, maxTicks: 120 },
    { kind: 'runTo', x: 960, maxTicks: 200 },
  ],
};

/** Segment 2, east: ride crate CB up the cistern; an echo ties sluice SB. */
const LOFT_EAST: Segment = {
  clones: [
    {
      roleLabel: 'Sluice keeper: hooks HB from post P, reels and ties',
      actions: [
        { kind: 'runTo', x: 1082 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 56 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 7 },
        { kind: 'chain', action: 'tie' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1216 },
    { kind: 'jumpTo', x: 1262 },
    { kind: 'waitForWater', id: 'w-cis', above: 660 },
    { kind: 'runTo', x: 1250 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'runTo', x: 1100 },
    { kind: 'jump' },
    { kind: 'runTo', x: 960 },
  ],
};

/** Up through hatch GPA, the stair grates, onto the loft and the exit. */
const STAIR_WEST: Actions = [
  { kind: 'runTo', x: 742 },
  { kind: 'jumpTo', x: 682 },
  { kind: 'jumpTo', x: 700 },
  { kind: 'jumpTo', x: 560 },
  { kind: 'jumpTo', x: 700 },
  { kind: 'runTo', x: 780 },
  { kind: 'jumpTo', x: 910 },
  { kind: 'runTo', x: 960 },
];

/** Segment 3, west: two chains slide stone SBA onto heavy plate HPA. */
const GALLERY_WEST: Segment = {
  clones: [
    {
      roleLabel: 'Blind pull on stone SBA from brace BR2',
      actions: [
        { kind: 'runTo', x: 752 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 60 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 90 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 712 },
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 40 },
    { kind: 'chain', action: 'release' },
    { kind: 'waitForSwitch', switchId: 'ba-hpa', maxTicks: 60 },
    ...STAIR_WEST,
  ],
};

/** Segment 3, east: pass GPB while the echo holds PPB, climb the glass. */
const GALLERY_EAST: Segment = {
  clones: [
    {
      roleLabel: 'Holds plate PPB in the crimson field; turns Feral',
      actions: [
        { kind: 'runTo', x: 1300 },
        { kind: 'wait', ticks: 4 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1236 },
    { kind: 'waitForSwitch', switchId: 'ba-ppb', maxTicks: 200 },
    { kind: 'runTo', x: 1420 },
    { kind: 'jumpTo', x: 1545 },
    { kind: 'runTo', x: 1514 },
    { kind: 'jumpTo', x: 1660 },
    { kind: 'runTo', x: 1686 },
    { kind: 'jumpTo', x: 1540 },
    { kind: 'runTo', x: 1514 },
    { kind: 'jumpTo', x: 1660 },
    { kind: 'jump' },
    { kind: 'runTo', x: 1434 },
    { kind: 'jumpTo', x: 1200 },
    { kind: 'runTo', x: 960, maxTicks: 200 },
  ],
};

/** Both stairs of every storey (the solvability test runs all eight mixes). */
export const STAGE_099_ROUTES = {
  naveWest: NAVE_WEST,
  naveEast: NAVE_EAST,
  loftWest: LOFT_WEST,
  loftEast: LOFT_EAST,
  galleryWest: GALLERY_WEST,
  galleryEast: GALLERY_EAST,
};

/** Gold: echo 2 joins the pull and waits on the loft; hop its head. */
const GOLD_ROUTE: Segment = {
  clones: [
    GALLERY_WEST.clones[0]!,
    {
      roleLabel: 'Joins the pull from BR1, climbs and waits on the loft',
      actions: [
        ...GALLERY_WEST.finalPlayer.slice(0, -2),
        { kind: 'jumpTo', x: 910 },
        { kind: 'runTo', x: 918 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 742, maxTicks: 200 },
    { kind: 'waitForSwitch', switchId: 'ba-hpa', maxTicks: 200 },
    ...STAIR_WEST.slice(0, -2),
    { kind: 'jumpTo', x: 894 },
    { kind: 'waitUntil', tick: 370 },
    { kind: 'jumpTo', x: 918 },
    { kind: 'jumpTo', x: 975 },
    { kind: 'runTo', x: 1034 },
    { kind: 'runTo', x: 1060, maxTicks: 30 },
    { kind: 'runTo', x: 960, maxTicks: 120 },
  ],
};

/** Ink 1: duck under bell BA while the winch holds it up. */
const INK_BELL_ROUTE: Segment = {
  clones: [
    {
      actions: [
        ...NAVE_WEST.clones[0]!.actions.slice(0, -2),
        { kind: 'waitUntil', tick: 440 },
        { kind: 'chain', action: 'untie' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'jumpTo', x: 240 },
    { kind: 'waitForLift', id: 'ba-lift', min: 60 },
    { kind: 'runTo', x: 160 },
    { kind: 'runTo', x: 625 },
    { kind: 'waitUntil', tick: 390 },
    ...NAVE_WEST.finalPlayer.slice(-6),
  ],
};

/** Ink 2: dive off the crate at the top, down the cistern's east wall. */
const INK_CISTERN_ROUTE: Segment = {
  clones: LOFT_EAST.clones,
  finalPlayer: [
    ...LOFT_EAST.finalPlayer.slice(0, 3),
    { kind: 'walk', dir: 1, ticks: 50 },
    { kind: 'wait', ticks: 45 },
    { kind: 'swimTo', x: 1150, maxTicks: 400 },
    ...LOFT_EAST.finalPlayer.slice(-3),
  ],
};

/** Proofs that each secret is reachable (segments 2, 0 and 1). */
export const STAGE_099_SECRET_ROUTES = {
  gold: GOLD_ROUTE,
  inkUnderBell: INK_BELL_ROUTE,
  inkInCistern: INK_CISTERN_ROUTE,
};

/** The fastest mix: west, east, west. */
export const STAGE_099_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [NAVE_WEST, LOFT_EAST, GALLERY_WEST],
};
