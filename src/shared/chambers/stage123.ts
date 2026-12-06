import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { iceFloor } from '../ice';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 123 · The Conservatory Gardens (plans/campaign/stages/stage_123.md).
 * 5760 × 1080, six screens wide and two tall, three segments and two
 * Sundial Beacons. The three bridal seals are key parts (`keyParts.ts`):
 * each beacon lights only with its house's seal, and the Moonbloom Gate (the
 * exit) wants all three.
 *
 * Segment 1, the Orangery:
 * - Echo 1 (the base) rides VA onto the ledge L1 and leaps straight up at
 *   tick 440. Echo 2 (the middle) stands on its head and vaults at its apex.
 * - You stand on echo 2 and vault at its apex (feet 197), steer east over
 *   the always-open bloom BB into VB's draft, drift onto the dome shelf,
 *   cross the dome bloom BD while it's open, take seal 1, drop off the east
 *   end and pass under BT-O to BC1.
 * Segment 2, the Fernery:
 * - Leap from the floor's lip into VC (stop steering, or you sail out over
 *   the west arm), ride it up, cross the gorge blooms G1–G4 on their slow
 *   wave. From G4 a 45° Stun Arrow drops the seal bat BT-S as it turns over
 *   the gallery's stone lip: it lies there 3 s as a 20 px step. Stand on it
 *   and jump for seal 2, then BC2.
 * Segment 3, the Lily House:
 * - Echo 1 (the step) drops through the root shaft past BT-R, runs the
 *   frozen pond, leaps the breathing holes H1 and H2 at full speed and
 *   slides to a stop under the iron canopy, 85 px from the lethal brink.
 * - You follow, climb onto its head and jump for seal 3, then leap home off
 *   its head (full speed at once: a head isn't ice), H2, H1, hop into VE,
 *   step off onto the terrace at 460, cross the lily blooms LA and LB, gate.
 *
 * Changes from the doc:
 * - Seal 2 rides no bat: key parts attach only to crates (`carries` on an
 *   enemy isn't built). It hangs over the gallery's lip at (3275, 288), out
 *   of a jump from the floor (35 px short); the stunned seal bat is the
 *   step. Stunned over the gorge, the bat falls into the pit (it re-forms
 *   after 4 s).
 * - The Lily House stopper is gone. On this ice you stop in 90 px and can
 *   creep (5 px/s a tick, the same control in the air), so a solo runner
 *   slid to the doc's seal and back; a bind to RR across the pit gives
 *   slack when the runner pushes IB3 east (it doesn't hold); and echo 1
 *   collected the seal itself on its tow walk. Seal 3 now hangs at
 *   (5215, 820): 55 px over a jump from the ice, in reach only from a body
 *   standing on a past self. The iron canopy (x 4800–5440, y 700) keeps
 *   anyone from dropping past it from the terrace and takes no Anchor
 *   Arrow; the far wall is iron too. IB3, RR and the bind are left out.
 * - BB is at y 300 (doc 380) and VB's draft only above it (y 190–300; doc
 *   200–580). A single vault (feet 338) cleared the doc's petals and the
 *   draft lifted you onto the shelf with one echo; pressed under BB a rider
 *   shot its own lid, and an echo's (or your own) 45° shot from L1 let you
 *   rise past the bud in ≈ 2.2 s of a 2.6 s window. The lid routes are cut.
 * - A coyote jump crossed the 240 px breaks: the dome break and both
 *   terrace breaks are 290 px (DS-e x 1430–1550, BD centre 1285; lh-t1
 *   4040–4380, LA 4525, lh-t2 4670–5020, LB 5165, lh-t3 5310–5760).
 * - UG2-east starts at x 3240 (doc 3400; 240 px from G4's petals was out of
 *   reach). UG2-west starts at 2020, east of VC's column (doc 1920 lay over
 *   it); VC's top is 430, 30 px over the gallery. VA's top is 510 and VB's
 *   190, so the bob clears N1, L1 and the shelf lips.
 * - VE's draft starts 60 px over the shore (a raised grate at 940): at floor
 *   level the draft lifted everyone running east and dropped them into H1.
 *   You hop into it on the way back.
 * - BT-S flies x 2860–3300 at y 360 (doc 2400–3400 at 380): at 380 its low
 *   bob struck a runner standing on the gallery, and the long lane took
 *   17 s a lap. The gorge blooms keep the doc's wave, shifted (phases 225,
 *   0, 75, 150) so you step straight onto G1. BD opens at phase 120.
 * - Ink cache 2 is at (2900, 300) (doc 316: a plain jump on G3 reached it).
 * - Left out: the Bride's Portrait mural (no mural object; its alcove ledge
 *   is built), the gate's three-socket sprite (the key-part sockets over the
 *   exit stand in), house dressing.
 */
export const STAGE_123: LevelDef = {
  id: 'conservatory-gardens',
  dayLabel: 'Lv 123 • Conservatory',
  title: 'The Conservatory Gardens',
  subtitle: 'Three houses, three seals.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 5760,
  height: 1080,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 105000,
  parMoves: 80,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 1000),
  segments: [
    {
      id: 'the-orangery',
      title: 'The Orangery',
      spawn: spawnOn(60, 1000),
      maxClones: 2,
      beacon: { x: 1860, y: 1000 },
      requires: { keyParts: ['seal-1'] },
    },
    {
      id: 'the-fernery',
      title: 'The Fernery',
      spawn: spawnOn(1846, 1000),
      maxClones: 2,
      beacon: { x: 3480, y: 460 },
      requires: { keyParts: ['seal-2'] },
    },
    {
      id: 'the-lily-house',
      title: 'The Lily House',
      spawn: spawnOn(3466, 460),
      maxClones: 2,
    },
  ],
  keyParts: [
    { id: 'seal-1', x: 1490, y: 196 },
    { id: 'seal-2', x: 3275, y: 288 },
    { id: 'seal-3', x: 5215, y: 820 },
  ],
  platforms: [
    block('cg-wall-l', 0, 0, 25, 1080),
    // Segment 1: the Orangery. The lower floor ends at the west arm's lip.
    block('og-floor', 25, 1000, 1875, 80),
    // The ink nook N1, west of VA's top.
    block('og-n1', 300, 540, 100, 20),
    // L1, the tower's ledge (VB's grate is above BB, not here).
    block('og-l1', 460, 580, 530, 20),
    // The dome shelf's halves: a 290 px break with BD in it.
    block('og-dsw', 990, 220, 150, 20),
    block('og-dse', 1430, 220, 120, 20),
    // Segment 2: the Fernery. The portrait alcove (mural not built).
    block('fe-alcove', 2020, 720, 140, 20),
    block('fe-ug2w', 2020, 460, 380, 20),
    // The gorge pocket over G3 (ink cache 2).
    ledge('fe-pocket', 2860, 340, 80),
    block('fe-ug2e', 3240, 460, 360, 20),
    // Segment 3: the Lily House. The shore under UG2-east and the shaft.
    block('lh-shore', 3400, 1000, 640, 80),
    // VE's raised grate: its draft starts here, a hop over the shore.
    { ...ledge('lh-grate', 3980, 940, 60), height: 10 },
    // The glasshouse loft at VE's top (the gold).
    block('lh-loft', 3860, 120, 120, 20),
    // The frozen pond in three floes between the breathing holes.
    iceFloor('lh-pond1', 4040, 1000, 80, 80),
    iceFloor('lh-pond2', 4280, 1000, 360, 80),
    iceFloor('lh-pond3', 4800, 1000, 500, 80),
    // The iron canopy over the seal: no drop past it, no Anchor Arrow.
    { ...block('lh-canopy', 4800, 700, 640, 20), material: 'metal' },
    // The pit's far wall (iron).
    { ...block('lh-far', 5440, 480, 320, 600), material: 'metal' },
    // The terrace, broken twice by the lily blooms.
    block('lh-t1', 4040, 460, 340, 20),
    block('lh-t2', 4670, 460, 350, 20),
    block('lh-t3', 5310, 460, 450, 20),
  ],
  vents: [
    // VB's draft starts at BB's petals: only a body above them rises.
    { id: 'va', rect: { x: 400, y: 510, w: 60, h: 490 } },
    { id: 'vb', rect: { x: 870, y: 190, w: 120, h: 110 } },
    { id: 'vc', rect: { x: 1960, y: 430, w: 60, h: 650 } },
    { id: 've', rect: { x: 3980, y: 100, w: 60, h: 840 } },
  ],
  blooms: [
    // BB is always open: VB's floor, folded only by an arrow.
    { id: 'bb', x: 930, y: 300, cycle: 240, openTicks: 240, width: 120 },
    { id: 'bd', x: 1285, y: 220, cycle: 240, phase: 120, width: 120 },
    { id: 'g1', x: 2500, y: 460, cycle: 300, phase: 225 },
    { id: 'g2', x: 2700, y: 460, cycle: 300, phase: 0 },
    { id: 'g3', x: 2900, y: 460, cycle: 300, phase: 75 },
    { id: 'g4', x: 3100, y: 460, cycle: 300, phase: 150 },
    { id: 'la', x: 4525, y: 460, cycle: 240, width: 120 },
    { id: 'lb', x: 5165, y: 460, cycle: 240, phase: 120, width: 120 },
  ],
  bats: [
    { id: 'bt-o', minX: 1600, maxX: 1800, y: 930, startX: 1600 },
    { id: 'bt-s', minX: 2860, maxX: 3300, y: 360, startX: 3140 },
    { id: 'bt-r', minX: 3600, maxX: 3840, y: 760, startX: 3600 },
  ],
  switches: [],
  crates: [],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  inkCaches: [
    { id: 'cg-ink-n1', x: 350, y: 516, amount: 25 },
    { id: 'cg-ink-pocket', x: 2900, y: 300, amount: 25 },
  ],
  goldFragment: { x: 3900, y: 96 },
  exit: {
    x: 5680,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
    requiresKeyParts: 3,
  },
  hints: [
    'Two past selves on the ledge: the base leaps, the middle vaults off it, and you vault off the middle.',
    'Stun the seal bat as it turns over the stone lip. Stand on it, then jump for the seal.',
    'A past self waiting under the seal is your step. From its head, leap home at full speed.',
  ],
};

type Phase = NonNullable<LevelSolutionScript['segments']>[number];

/** Segment 1's tower: echo 1 leaps at `t`, echo 2 vaults 24 ticks later. */
const tower = (t: number): Phase['clones'] => [
  {
    roleLabel: 'The base: stands on the ledge and leaps',
    actions: [
      { kind: 'rideVent', x: 414 },
      { kind: 'runTo', x: 830 },
      { kind: 'waitUntil', tick: t },
      { kind: 'jump' },
    ],
  },
  {
    roleLabel: 'The middle: rides the base, vaults at its apex',
    actions: [
      { kind: 'wait', ticks: 30 },
      { kind: 'rideVent', x: 446 },
      { kind: 'runTo', x: 760 },
      { kind: 'jumpTo', x: 830 },
      { kind: 'waitUntil', tick: t + 24 },
      { kind: 'jump' },
    ],
  },
];

/** Your vault off the middle (at `t`), the dome and the run to BC1. */
const dome = (t: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: t },
  { kind: 'jumpTo', x: 900, maxTicks: 30 },
  { kind: 'rideVent', x: 930 },
  { kind: 'runTo', x: 1100 },
  { kind: 'waitForBloom', id: 'bd', until: 'open' },
  { kind: 'jumpTo', x: 1285 },
  { kind: 'jumpTo', x: 1490 },
  { kind: 'runTo', x: 1580 },
  { kind: 'runTo', x: 1860, maxTicks: 400 },
  { kind: 'wait', ticks: 30 },
];

/** Segment 2: up VC onto the west gallery. */
const fernIn: WaypointAction[] = [
  { kind: 'runTo', x: 1880 },
  { kind: 'jumpTo', x: 1990, maxTicks: 25 },
  { kind: 'rideVent', x: 1990 },
  { kind: 'runTo', x: 2380 },
];

/** Segment 3's run east over the breathing holes (walk, then leap). */
const pondOut: WaypointAction[] = [
  { kind: 'walk', dir: 1, ticks: 112 },
  { kind: 'jumpTo', x: 4400, maxTicks: 60 },
  { kind: 'walk', dir: 1, ticks: 70 },
  { kind: 'jumpTo', x: 4900, maxTicks: 60 },
];

/** Segment 3: the step echo, and your way out to it and the seal. */
const lilyStep: Phase['clones'] = [
  {
    roleLabel: 'The step: crosses the pond and stops under the seal',
    actions: [
      { kind: 'runTo', x: 3640, maxTicks: 200 },
      ...pondOut,
      { kind: 'slideTo', x: 5215 },
    ],
  },
];
const lilySeal: WaypointAction[] = [
  { kind: 'wait', ticks: 40 },
  { kind: 'runTo', x: 3640, maxTicks: 200 },
  ...pondOut,
  { kind: 'slideTo', x: 5205 },
  { kind: 'jump' },
  { kind: 'jumpTo', x: 5215, maxTicks: 60 },
  { kind: 'jumpTo', x: 4900, maxTicks: 50 },
  { kind: 'walk', dir: -1, ticks: 42 },
  { kind: 'jumpTo', x: 4560, maxTicks: 60 },
  { kind: 'walk', dir: -1, ticks: 86 },
  { kind: 'jumpTo', x: 3990, maxTicks: 60 },
  { kind: 'jumpTo', x: 4010, maxTicks: 30 },
];
/** From the terrace's west end over LA and LB to the gate. */
const terrace: WaypointAction[] = [
  { kind: 'runTo', x: 4360 },
  { kind: 'waitForBloom', id: 'la', until: 'open' },
  { kind: 'jumpTo', x: 4525 },
  { kind: 'jumpTo', x: 4700 },
  { kind: 'runTo', x: 5000 },
  { kind: 'waitForBloom', id: 'lb', until: 'open' },
  { kind: 'jumpTo', x: 5165 },
  { kind: 'jumpTo', x: 5340 },
  { kind: 'runTo', x: 5690, maxTicks: 200 },
  { kind: 'wait', ticks: 30 },
];

export const STAGE_123_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: tower(440),
      finalPlayer: [
        { kind: 'wait', ticks: 70 },
        { kind: 'rideVent', x: 414 },
        { kind: 'runTo', x: 740 },
        { kind: 'jumpTo', x: 830 },
        ...dome(488),
      ],
    },
    {
      clones: [],
      finalPlayer: [
        ...fernIn,
        { kind: 'waitForBloom', id: 'g1', until: 'open' },
        { kind: 'jumpTo', x: 2500 },
        { kind: 'waitForBloom', id: 'g2', until: 'open' },
        { kind: 'jumpTo', x: 2700 },
        { kind: 'waitForBloom', id: 'g3', until: 'open' },
        { kind: 'jumpTo', x: 2900 },
        { kind: 'waitForBloom', id: 'g4', until: 'open' },
        { kind: 'jumpTo', x: 3155 },
        { kind: 'waitUntil', tick: 514 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 12 },
        { kind: 'jumpTo', x: 3250 },
        { kind: 'jumpTo', x: 3270 },
        { kind: 'runTo', x: 3480 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: lilyStep,
      finalPlayer: [
        ...lilySeal,
        { kind: 'rideVent', x: 4010, feetY: 452 },
        ...terrace,
      ],
    },
  ],
};

/**
 * The secrets (`chamberSecrets123.test.ts`), each a full clear of its
 * segment that the main solution doesn't take.
 * - inkNook: drift west at VA's top onto N1, then back into the draft.
 * - inkPocket: wait out a bloom cycle, then from G2's east end a level shot
 *   at the top of a jump drops BT-S onto G3's open petals; stand on it and
 *   jump. Stun it again over the lip for seal 2.
 * - gold: ride VE past the terrace to its top and drift west into the loft.
 */
export const STAGE_123_SECRET_ROUTES: Record<
  'inkNook' | 'inkPocket' | 'gold',
  Phase & { segment: number }
> = {
  inkNook: {
    segment: 0,
    clones: tower(470),
    finalPlayer: [
      { kind: 'rideVent', x: 414 },
      { kind: 'runTo', x: 350 },
      { kind: 'runTo', x: 430, maxTicks: 60 },
      { kind: 'rideVent', x: 414 },
      { kind: 'runTo', x: 740 },
      { kind: 'waitUntil', tick: 420 },
      { kind: 'jumpTo', x: 830 },
      ...dome(518),
    ],
  },
  inkPocket: {
    segment: 1,
    clones: [],
    finalPlayer: [
      { kind: 'wait', ticks: 120 },
      ...fernIn,
      { kind: 'waitUntil', tick: 525 },
      { kind: 'jumpTo', x: 2500 },
      { kind: 'waitForBloom', id: 'g2', until: 'open' },
      { kind: 'jumpTo', x: 2700 },
      { kind: 'runTo', x: 2770 },
      { kind: 'waitUntil', tick: 698 },
      { kind: 'jumpTo', x: 2770, maxTicks: 22 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'jumpTo', x: 2900 },
      { kind: 'jumpTo', x: 2885 },
      { kind: 'jumpTo', x: 3100 },
      { kind: 'jumpTo', x: 3340 },
      { kind: 'waitUntil', tick: 960 },
      { kind: 'face', dir: -1 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 20 },
      { kind: 'jumpTo', x: 3260 },
      { kind: 'jumpTo', x: 3272 },
      { kind: 'runTo', x: 3480 },
      { kind: 'wait', ticks: 30 },
    ],
  },
  gold: {
    segment: 2,
    clones: lilyStep,
    finalPlayer: [
      ...lilySeal,
      { kind: 'rideVent', x: 4010, maxTicks: 400 },
      { kind: 'runTo', x: 3920 },
      { kind: 'runTo', x: 4150, maxTicks: 200 },
      ...terrace,
    ],
  },
};
