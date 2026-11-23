import { SLOWTIDE_ABBOT } from '../bosses';
import type { LevelDef, WaterDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import type { AbbotBasinDef } from '../slowtideAbbot';
import { block, spawnOn } from './build';

/** The harbor's banks (top y) and the basins' floor. */
const BANK = 420;
const BED = 500;

/** Basin W: lever-W drains it (persistent). He faces east in it. */
const BASIN_W: AbbotBasinDef = {
  id: 'W',
  waterId: 'w-W',
  x: 340,
  surfaceY: BANK,
  floorY: BED,
  x0: 200,
  x1: 480,
  face: 1,
};
/** Basin C (P2–P3): the heavy gate drains it. */
const basinC = (face: -1 | 0 | 1): AbbotBasinDef => ({
  id: 'C',
  waterId: 'w-C',
  x: 960,
  surfaceY: BANK,
  floorY: BED,
  x0: 820,
  x1: 1100,
  face,
});
/** Basin E: plate-E drains it while held. He faces east in it. */
const BASIN_E: AbbotBasinDef = {
  id: 'E',
  waterId: 'w-E',
  x: 1580,
  surfaceY: BANK,
  floorY: BED,
  x0: 1440,
  x1: 1720,
  face: 1,
};

/** A full basin: 80 px of slow water flush with the banks. */
const basin = (id: string, x: number): WaterDef => ({
  id,
  x,
  y: BANK,
  width: 280,
  height: BED - BANK,
  slow: 0.5,
});
/** P3's tide: a 20 px slow film on a bank, dry until the tide comes. */
const film = (id: string, x: number, width: number): WaterDef => ({
  id,
  x,
  y: BANK - 20,
  width,
  height: 20,
  startY: BANK,
  slow: 0.5,
  shallow: true,
});
const TIDE = ['tide-0', 'tide-1', 'tide-2', 'tide-3'];
/** Basin C, its floor, water and heavy gate exist from P2 on. */
const C_LAYER = ['sa-C', 'w-C', 's-C'];

/**
 * Stage 88 · The Slowtide Abbot (plans/campaign/stages/stage_088.md), the
 * Sunken Clock Harbor's finale. Rules: `slowtideAbbot.ts`; slow pools:
 * `slowField.ts`; sluices: `sluices.ts`; water: `water.ts`.
 *
 * He stands only in full basins, where his water runs echoes on a half
 * clock: an echo that wades falls behind its own memory and stalls. Each
 * phase, in order: stagger him with a Stun Arrow in the gold hourglass as
 * he winds up his Undertow, strand him by draining his basin while no
 * other is full, then the finisher on the stranded abbot.
 * - P1 Vespers (W, E): echo 1 walks to plate-E (E drains). You stagger him
 *   from ✕ 571 at his wind-up (180), walk west through lever-W (W drains),
 *   and shoot the stranded hourglass level from W's east bank (373).
 * - P2 Compline (C, E, W): echo 1 crosses C on an Anchor Arrow swing from
 *   the beam and holds plate-E. Echo 2 shoots lever-W (W drains), waits at
 *   post-C and, right after your stagger from ✕ 748, reels the heavy gate
 *   open and ties it: C drains inside his damage window, Stranded at 281.
 *   You cross the dry trench and tie his staff ring to post-S (417).
 * - P3 Matins of the Drowned (C only, facing east): you swim C (immune to
 *   its slow water) and stagger the Double Undertow from ✕ 1191; echo 1
 *   ties the gate at once (its 120-tick drain must end inside his window,
 *   or he refills C), and you put a Resonance Arrow in the stranded
 *   hourglass, then swim E to the portal. The tide floods the banks at
 *   300: the gate echo stands still in it, so it never drifts.
 *
 * Changes from the doc (physics, the owner's rules and cheese):
 * - **The Undertow shatters echoes** as it kills you (doc: it pushes them
 *   80 px): recording matches replay. In the solution every wave is
 *   cancelled by a stagger and no recording meets one.
 * - **Seals in order** (stagger, strand, finisher): a strand before the
 *   stagger is no seal, and the stranded hourglass is shut until both have
 *   fallen. Otherwise P1 cleared solo in E (strand first, then Stun).
 * - **He faces east in E** (doc: west) and **east in P3** (doc: toward the
 *   runner). With E west-facing, you could stagger from ✕ 1349, step on
 *   plate-E and shoot the stranded hourglass from the plate: P1 solo. In P3
 *   facing the runner let you stagger from ✕ 729 and tie the gate yourself.
 * - **Stranded ends when his water comes back, or another basin is full
 *   again** (he rises, or sinks away to it). Without it, one echo cleared
 *   P2: you held plate-E until he was stranded, then tied the staff.
 * - **P3's refill:** he refills C whenever he can act and it isn't full
 *   (doc: only when the drain *starts* while he can act), so the drain must
 *   start and end inside his window. With the doc's rule you staggered him
 *   and swam back to tie the gate yourself in time.
 * - **No post-C2:** its knot sat on the gate's hook line (the hook bit the
 *   post) and on the ring's stop. The staff tie is from **post-S, moved to
 *   x 1110** (doc 1160): from plate-E to a tie there takes 73 ticks, more
 *   than E's 60-tick refill, so the plate holder can't also tie the staff.
 * - **The beam is at y 200** (doc 260): from 260 the longest swing that
 *   stays out of C (120 px) can't carry an echo across 280 px of water. Its
 *   anchor is shot from x 710 so the arrow passes over his head (it would
 *   snap on his robes), and P2's anchor echo lands on bank 2 at ~1108.
 * - **Stagger cooldown 180** (doc 300): with 300 you idled ~4 s before each
 *   finisher. His damage window is the doc's 180.
 * - The P2 stagger is from ✕ 748 (doc 729): 729's 45° line passes 24.7 px
 *   from the hourglass, outside its 24 px radius.
 * - The tide film is four shallow 20 px slow films on the banks, driven by
 *   his phase clock (300, then every 600, up 240 ticks, rising over 30).
 * - Arrows snap on his robes (140 × 200 box: 120 wide here, 90 × 120 when
 *   Stranded); hooks pass through him (no clank).
 * - He's drawn 196 px tall (art rule: ≤ 0.5× of the 395 px cells).
 * - Left out: Spirit Ink and the silver map fragment, the supplementary
 *   sheet (art-source's is another character), C "deepening" in P3, the
 *   defeat cinematic, and the items (Stillwater, Echo Banner, Tidebreaker
 *   Harpoon, Hushing Arrow, Sundial Aegis).
 */
export const STAGE_088: LevelDef = {
  id: 'slowtide-abbot',
  dayLabel: 'Lv 88 • Harbor',
  title: 'The Slowtide Abbot',
  subtitle: 'Where he stands, your echoes fall behind.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 30000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  teaches: ['slow-field'],
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  boss: {
    boss: SLOWTIDE_ABBOT,
    x: 340,
    y: BANK,
    // ≈ 395 px cells: 196 world px keeps the art at ≤ 0.5× (doc 200).
    height: 196,
  },
  rewardSkinId: 'tide-runner',
  rewardRelicId: 'tide-pearl',
  spawn: spawnOn(640, BANK),
  segments: [
    { id: 'p1', title: 'Vespers', spawn: spawnOn(640, BANK), maxClones: 2 },
    { id: 'p2', title: 'Compline', spawn: spawnOn(640, BANK), maxClones: 2 },
    {
      id: 'p3',
      title: 'Matins of the Drowned',
      spawn: spawnOn(640, BANK),
      maxClones: 2,
    },
  ],
  platforms: [
    block('sa-wall-w', 0, 0, 25, 540),
    block('sa-wall-e', 1895, 0, 25, 540),
    block('sa-bank-0', 25, BANK, 175),
    block('sa-bank-1', 480, BANK, 340),
    block('sa-bank-2', 1100, BANK, 340),
    block('sa-bank-3', 1720, BANK, 175),
    block('sa-W', 200, BED, 280),
    block('sa-C', 820, BED, 280),
    block('sa-E', 1440, BED, 280),
    // P1: a stone grate over basin C.
    block('sa-grate', 820, BANK, 280),
    // The wooden beam over C: Anchor Arrows embed in it.
    {
      id: 'sa-beam',
      x: 820,
      y: 200,
      width: 280,
      height: 16,
      style: 'stone',
      material: 'wood',
    },
  ],
  water: [
    basin('w-W', 200),
    basin('w-C', 820),
    basin('w-E', 1440),
    film('tide-0', 25, 175),
    film('tide-1', 480, 340),
    film('tide-2', 1100, 340),
    film('tide-3', 1720, 175),
  ],
  levers: [{ id: 'lever-W', x: 520, y: BANK, state: 'left' }],
  switches: [
    {
      id: 'plate-E',
      x: 1380,
      y: BANK,
      width: 60,
      color: 'amber',
      label: 'Sluice',
      wirePoints: [],
    },
  ],
  sluices: [
    { id: 's-W', waterId: 'w-W', leverId: 'lever-W', drainTicks: 60 },
    { id: 's-E', waterId: 'w-E', switchId: 'plate-E', drainTicks: 60 },
    {
      id: 's-C',
      waterId: 'w-C',
      drainTicks: { p2: 60, p3: 120 },
      handle: { x: 820, y: 400 },
      weight: 2,
      heavyGate: true,
      slotPx: 40,
      slotDir: -1,
    },
  ],
  posts: [
    { id: 'post-C', x: 700, y: BANK },
    { id: 'post-S', x: 1110, y: BANK },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1820,
    y: BANK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Keep your echoes out of his violet water: there they fall behind their own memory and stall.',
    'He only flees into full water. Dry the other basins first, then drain his.',
    'Shoot the gold hourglass as he winds up his Undertow, and jump the wave.',
    'Compline ends with a chain on his staff; Matins with a Resonance Arrow.',
  ],
  abbot: [
    {
      rule: 'Stun the gold hourglass as he winds up his Undertow. Then drain his basin while the other one is dry: Stranded, he takes an arrow in the hourglass.',
      phaseBreak: 'arrow',
      basins: [BASIN_W, BASIN_E],
      schedule: ['W', 'E'],
      firstStay: 60,
      stayTicks: 480,
      undertowAt: 120,
      undertowEvery: 540,
      strandTicks: 240,
      layer: ['sa-grate'],
    },
    {
      rule: 'The grate is gone: basin C is his. Stagger him, dry W and E, then reel the heavy gate open inside his damage window. Tie his staff ring to a post.',
      phaseBreak: 'chain',
      basins: [basinC(0), BASIN_E, BASIN_W],
      schedule: ['C', 'E', 'W'],
      firstStay: 60,
      stayTicks: 480,
      undertowAt: 120,
      undertowEvery: 540,
      strandTicks: 240,
      layer: C_LAYER,
    },
    {
      rule: 'He never leaves C now and refills it whenever he can. Stagger the Double Undertow, drain C before his window closes, and put a Resonance Arrow in the hourglass.',
      phaseBreak: 'resonance',
      basins: [basinC(1), BASIN_W, BASIN_E],
      schedule: ['C'],
      firstStay: 60,
      stayTicks: 480,
      undertowAt: 120,
      undertowEvery: 420,
      bothWays: true,
      strandTicks: 300,
      emergencyRefill: true,
      tide: {
        waterIds: TIDE,
        first: 300,
        every: 600,
        upTicks: 240,
        riseTicks: 30,
      },
      layer: [...C_LAYER, ...TIDE],
    },
  ],
};

export const STAGE_088_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 Vespers.
    {
      clones: [
        {
          roleLabel: 'Holds plate-E (E drains)',
          actions: [{ kind: 'runTo', x: 1410, maxTicks: 400 }],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 571 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 154 },
        { kind: 'fire', up: true },
        { kind: 'waitForAbbot', until: 'staggered', maxTicks: 120 },
        { kind: 'runTo', x: 500 },
        { kind: 'waitForAbbot', until: 'finisher', maxTicks: 400 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    // P2 Compline.
    {
      clones: [
        {
          roleLabel: 'Swings over C on an Anchor, holds plate-E',
          actions: [
            { kind: 'runTo', x: 710 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', arrow: 'anchor', up: true },
            { kind: 'wait', ticks: 24 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 13 },
            { kind: 'waitForChain', until: 'swinging' },
            { kind: 'pump', times: 1, dir: 1 },
            { kind: 'waitForSwing', dir: 1, angleDeg: 28 },
            { kind: 'chain', action: 'release' },
            { kind: 'runTo', x: 1410, maxTicks: 200 },
          ],
        },
        {
          roleLabel: 'Shoots lever-W, reels the heavy gate open',
          actions: [
            { kind: 'face', dir: -1 },
            { kind: 'fire' },
            { kind: 'runTo', x: 700 },
            { kind: 'waitUntil', tick: 197 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
            { kind: 'chain', action: 'reel', ticks: 8 },
            { kind: 'chain', action: 'tie' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 748 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 154 },
        { kind: 'fire', up: true },
        { kind: 'waitForAbbot', until: 'ring', maxTicks: 200 },
        { kind: 'runTo', x: 1080 },
        { kind: 'jumpTo', x: 1110 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    // P3 Matins of the Drowned.
    {
      clones: [
        {
          roleLabel: 'Reels the heavy gate open in his window',
          actions: [
            { kind: 'runTo', x: 700 },
            { kind: 'waitUntil', tick: 200 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
            { kind: 'chain', action: 'reel', ticks: 8 },
            { kind: 'chain', action: 'tie' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'swimTo', x: 1191 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 154 },
        { kind: 'fire', up: true },
        { kind: 'waitForAbbot', until: 'staggered', maxTicks: 120 },
        { kind: 'runTo', x: 1340 },
        { kind: 'waitForAbbot', until: 'finisher', maxTicks: 400 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'swimTo', x: 1820, maxTicks: 400 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
