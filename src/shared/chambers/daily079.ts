import { SLOWTIDE_ABBOT } from '../bosses';
import type { LevelDef, PlatformDef, SwitchDef, WaterDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import type {
  AbbotBasinDef,
  AbbotPhaseDef,
  AbbotPlantsDef,
} from '../slowtideAbbot';
import type { SluiceDef } from '../sluices';
import { block, ledge, spawnOn } from './build';

/** The terraces' tops (T3 spawn, T2, T1), the font's floor and the quay. */
const T3 = 360;
const T2 = 400;
const T1 = 440;
const FONT = 480;
const QUAY = 360;
const BALCONY = 280;

/** The slowtide's surface at each phase's start (the basin's lip). */
const TIDE_START = 460;

/** He stands in the font, facing his hourglass's side. */
const font = (face: -1 | 1): AbbotBasinDef => ({
  id: 'font',
  waterId: 'tide',
  x: 960,
  surfaceY: FONT,
  floorY: FONT,
  x0: 800,
  x1: 1140,
  face,
});

/** Campaign fields a rehearsal phase leaves unused (`AbbotPhaseDef.plants`). */
const UNUSED: Pick<
  AbbotPhaseDef,
  | 'phaseBreak'
  | 'schedule'
  | 'firstStay'
  | 'stayTicks'
  | 'undertowAt'
  | 'undertowEvery'
  | 'strandTicks'
> = {
  phaseBreak: 'arrow',
  schedule: ['font'],
  firstStay: 0,
  stayTicks: 100000,
  undertowAt: 100000,
  undertowEvery: 100000,
  strandTicks: 0,
};

/** Both phases' plant rules (the strikes, hourglass and sluices differ). */
const PLANT: Omit<
  AbbotPlantsDef,
  'strikes' | 'hourglass' | 'arrowSeals' | 'sluices'
> = {
  windupTicks: 45,
  exposeTicks: 90,
  robes: { x: 910, y: 200, w: 100, h: 280 },
  windowTicks: 150,
  cooldownTicks: 300,
  sluiceOpenTicks: 180,
  tide: {
    waterId: 'tide',
    startY: TIDE_START,
    stepPx: 40,
    riseTicks: 60,
    ebbY: TIDE_START,
    ebbPxPerTick: 2,
  },
};

const plate = (
  id: string,
  x: number,
  y: number,
  color: SwitchDef['color'],
  label: string
): SwitchDef => ({
  id,
  x,
  y,
  width: 120,
  color,
  label,
  wirePoints: [],
  enemyWeight: 'none',
});

/** A rood-grille hung from the vaults: gone while its plate is held. */
const grille = (
  id: string,
  x: number,
  width: number,
  bottom: number,
  plateId: string
): PlatformDef => ({
  id,
  x,
  y: 120,
  width,
  height: bottom - 120,
  style: 'bridge',
  controlledBySwitchId: plateId,
  behavior: 'retract',
  material: 'metal',
});

/** A brass sluice wheel: only a held chain keeps it open. */
const sluice = (
  id: string,
  x: number,
  y: number,
  slotDir: -1 | 1
): SluiceDef => ({
  id,
  waterId: 'tide',
  levels: [300, TIDE_START],
  handle: { x, y },
  slotPx: 60,
  slotDir,
  heldOnly: true,
});

/** The slowtide: a shallow slow film over the whole chapel. */
const TIDE: WaterDef = {
  id: 'tide',
  x: 20,
  y: 280,
  width: 1880,
  height: 260,
  startY: TIDE_START,
  slow: 0.5,
  shallow: true,
};

/**
 * Daily 79 · Abbot's Undertow (plans/daily/challenges/daily_079.md), Week 12
 * day 2: the Slowtide Abbot rehearsed in a drowned chapel. Rules:
 * `slowtideAbbot.ts` (`AbbotPhaseDef.plants`); slow water: `slowField.ts`.
 * He stands in the font and plants his staff on the gauge's schedule; each
 * plant lifts the slowtide (a shallow slow film over the whole chapel) one
 * terrace, 460 → 420 → 380 → 340 → 300. Echoes in it run at half speed;
 * one standing still only falls behind its recording (lag, no drift), so
 * whatever it does once the tide has it happens at twice the distance.
 * - The Rising (2 seals, plants 6 / 12 / 18 s): echo 1 walks onto the grille
 *   plate on T1 (the west grille lifts) and never moves again; the tide
 *   takes it at 397 and it only lags. You shoot from the west balcony: the
 *   led stagger lands 3 ticks into plant 1's gold (364), the seal at 424,
 *   the plant-2 stagger at 724. Echo 2 reels sluice-w from T2 (open 744)
 *   and holds it; your Ebb arrow lands in the window while it's open (834).
 * - Undertow (3 seals, plants 5 / 10 / 15 / 20 s): echo 1 walks off T1 into
 *   the tide (196) and keeps walking; its drift ghost shows at 221 and it
 *   snags at 280, 164 px on, on the font plate: the east grille lifts and
 *   the Stall is your step up the quay. Echo 2 stands still on T2 until the
 *   tide takes it (637); its hook, recorded at 920, is thrown at 1205. You
 *   cross on the Stall to the east balcony: seals 3 and 4 at plants 2 and
 *   3 (649, 954), the rack, the plant-4 stagger (1214); you hold sluice-e
 *   (open 1215), echo 2's dilated pull opens sluice-w (1249) and Low Tide
 *   lands at 1296. 2130 ticks in all (35.5 s).
 *
 * Changes from the doc:
 * - The engine is the campaign Abbot with a plant schedule switched on per
 *   phase (`AbbotPhaseDef.plants`): no Undertow, drains or Stranded; the
 *   doc's `slowPools` field is a slow `WaterDef` the plants drive. Stage
 *   88 runs exactly as before.
 * - **The Phase Break is an hourglass arrow in a damage window while the
 *   sluice(s) are open** (doc: the sluice opened in a window), and **a
 *   sluice holds only in a hand** (`heldOnly`). With the doc's rule you
 *   staggered at plant 2 from the balcony and still had 3.2 s to drop to
 *   T2 and reel sluice-w yourself: echo 2 was never needed. Without
 *   `heldOnly` you tied the chain at an Anchor ring in the T3 riser and
 *   loosed the Ebb from T3 with only echo 1 (Ebb at 860, tested).
 * - The sluice wheel is at x 640 (doc 700) and only a reel from its west
 *   opens it (`slotDir`): from T1, the plate holder could have reeled it.
 * - **The font is 340 px wide** (doc 280; the quay and east grille move
 *   east 60 px, the font plate is 960–1080): an echo dropping off T1 meets
 *   the tide 24 px down, at x 862, and with the doc's wall its recording
 *   stopped at the wall 51 ticks into its drift, short of the 60 a snag
 *   needs. It never stalled and the quay was out of reach.
 * - **The west grille overhangs the font by 40 px** (760–840, bottom 400):
 *   jumping under its lip shoved you out past its east face, and a 45°
 *   shot from there hit the hourglass with the grille shut (tested).
 * - **Arrows snap on his robes** (910–1010, doc: background plane), so the
 *   hourglasses stand out from them: (890, 250) facing west and **(1060,
 *   250) facing east** (doc 920 / 1000). At 1030 a jumping 45° shot from
 *   the font's east end reached it with no plate held (tested).
 * - **The west balcony is The Rising's alone** (a phase `layer`). In
 *   Undertow echo 2 waited dry on it and came down to T2 only after your
 *   east sluice drained the tide: no lag, Low Tide at 1326 (tested).
 * - The east grille hangs to the quay: shut, there's no room to land past
 *   the quay's lip, so the runner can't stand on the quay without the
 *   font plate held.
 * - The run fails once the last exposure and window are spent ("the gauge
 *   has run out"): an echo's recording therefore ends there too.
 * - Undertow takes six Stun Arrows (no recovery), so the doc's rack is
 *   needed; reels are 10 ticks (60 px slots), not 30.
 * - The tide's drain is the doc's (to 460 at 2 px a tick); his staff drags
 *   an open sluice shut after 3 s (its chain is torn off).
 * - Alternatives left open: echo 1 recorded stopping on the font plate
 *   (the doc's), echo 2 waiting on T3's east edge (dilated from plant 3),
 *   and the runner holding sluice-w while echo 2 does the archery.
 * - Left out: the Hourglass Grain reward and the Chrono Lance (no engine
 *   field), the supplementary sheet (staff-raise, beached frames: drawn
 *   with the main sheet's wind-up, cast and charged cells), and the green
 *   time-water shader (the slow field's violet).
 */
export const DAILY_079: LevelDef = {
  id: 'daily-079-abbots-undertow',
  dayLabel: 'Daily 79 • Warden Rehearsals II',
  title: 'Abbot’s Undertow',
  subtitle: 'Still echoes keep their place in the tide.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 45000,
  parMoves: 55,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2, recover: false },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: { boss: SLOWTIDE_ABBOT, x: 960, y: FONT, height: 280 },
  spawn: spawnOn(80, T3),
  segments: [
    { id: 'rising', title: 'The Rising', spawn: spawnOn(80, T3), maxClones: 2 },
    { id: 'undertow', title: 'Undertow', spawn: spawnOn(80, T3), maxClones: 2 },
  ],
  abbot: [
    {
      ...UNUSED,
      rule: 'Every plant on the gauge lifts the slowtide a terrace: echoes in it run at half speed, but a still echo only falls behind. Stagger him at the gold hourglass, then shoot it in his window. Ebb: shoot him in a window while the west sluice is open.',
      basins: [font(-1)],
      // The west balcony is The Rising's alone (see the doc comment).
      layer: ['au-balc-w'],
      plants: {
        ...PLANT,
        strikes: [360, 720, 1080],
        hourglass: { x: 890, y: 250, radius: 20 },
        arrowSeals: 1,
        sluices: ['sluice-w'],
      },
    },
    {
      ...UNUSED,
      rule: 'He turns east; the east grille opens only while something holds the font’s plate. Two hourglass seals, then Low Tide: shoot him in a window while both sluices are open. An echo walking into the tide snags 4 tiles past the waterline.',
      basins: [font(1)],
      plants: {
        ...PLANT,
        strikes: [300, 600, 900, 1200],
        hourglass: { x: 1060, y: 250, radius: 20 },
        arrowSeals: 2,
        sluices: ['sluice-w', 'sluice-e'],
      },
    },
  ],
  platforms: [
    block('au-wall-w', 0, 0, 20),
    block('au-wall-e', 1900, 0, 20),
    block('au-t3', 20, T3, 460),
    block('au-t2', 480, T2, 160),
    block('au-t1', 640, T1, 160),
    block('au-font', 800, FONT, 340),
    block('au-quay', 1140, QUAY, 760),
    ledge('au-balc-w', 300, BALCONY, 160),
    ledge('au-balc-e', 1300, BALCONY, 160),
    grille('au-grille-w', 760, 80, 400, 'p-grille-w'),
    grille('au-grille-e', 1160, 20, QUAY, 'p-font'),
  ],
  water: [TIDE],
  switches: [
    plate('p-grille-w', 660, T1, 'cyan', 'GRILLE'),
    plate('p-font', 960, FONT, 'magenta', 'FONT'),
  ],
  sluices: [sluice('sluice-w', 640, 380, -1), sluice('sluice-e', 1230, 170, 1)],
  racks: [{ id: 'rack-e', x: 1440, y: BALCONY - 40 }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1820,
    y: QUAY,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The gauge shows every plant. Each one lifts the slowtide a terrace, and an echo in it runs at half speed.',
    'A still echo in the tide only falls behind its recording. Finish moving before the tide reaches it.',
    'An echo already in the tide acts late: from the moment the tide reaches it, every recorded second takes two.',
    'An echo that walks into the tide snags about four tiles past the waterline: aim where it enters.',
  ],
};

/** Spawn → the west balcony's east end, facing the font. */
const toBalconyW: WaypointAction[] = [
  { kind: 'runTo', x: 360 },
  { kind: 'jumpTo', x: 446 },
  { kind: 'face', dir: 1 },
];

export const DAILY_079_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Holds the grille plate before the tide reaches T1',
          actions: [{ kind: 'runTo', x: 720 }],
        },
        {
          roleLabel: 'Reels the west sluice open from T2',
          actions: [
            { kind: 'runTo', x: 520 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 720 },
            { kind: 'chain', action: 'fire' },
            { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
            { kind: 'chain', action: 'reel', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        ...toBalconyW,
        { kind: 'waitUntil', tick: 320 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 380 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 680 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 790 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 80 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Walks into the tide and snags on the font plate',
          actions: [{ kind: 'runTo', x: 1120, maxTicks: 600 }],
        },
        {
          roleLabel: 'Stands still on T2; its pull lands dilated',
          actions: [
            { kind: 'runTo', x: 520 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 920 },
            { kind: 'chain', action: 'fire' },
            { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
            { kind: 'chain', action: 'reel', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 990 },
        { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 400 },
        { kind: 'jumpTo', x: 1026 },
        { kind: 'jumpTo', x: 1200 },
        { kind: 'runTo', x: 1280 },
        { kind: 'jumpTo', x: 1321 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 579 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 624 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 883 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 929 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1440 },
        { kind: 'runTo', x: 1321 },
        { kind: 'waitUntil', tick: 1188 },
        { kind: 'fire' },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
        { kind: 'chain', action: 'reel', ticks: 10 },
        { kind: 'waitUntil', tick: 1270 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
};
