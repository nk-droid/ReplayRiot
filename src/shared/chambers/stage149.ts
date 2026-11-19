import { SOVEREIGN_OF_HOURS } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The main floor's top y, the well floor's and the dais's. */
const FLOOR = 600;
const WELL = 720;
const DAIS = 360;

/** Every phase's quiver: one arrow each (two in the Rewound Hour). */
const OWNED = { stun: 5, resonance: 2, anchor: 2, heavy: 2, recover: false };

/**
 * Stage 149 · The Sovereign of Hours (plans/campaign/stages/stage_149.md),
 * the Eclipse Crown's finale. Rules: `sovereign.ts` (the four hours, the
 * heartbeat jam, gear rain, scythe waves); the blade: `pendulums.ts`;
 * chains: `chain.ts`; the one-arrow quiver: `quiverCap.ts`.
 *
 * - P1 The Frozen Hour: echo 1 drops into the well (over the blade) and
 *   is frozen at its bottom; the heartbeat strikes it and jams (the
 *   Break window). Echo 2, frozen on the west mark, thaws at the jam and
 *   looses the Break shot. You cross the well and back and take the
 *   opening after the second freeze (an echo is frozen then).
 * - P2 The Rewound Hour: both echoes loose an arrow 3 s before the first
 *   rewind (it snaps on his shut chest and flies again after it), jump
 *   the scythe wave, then loose a live one: four in one window. You cross
 *   the well and take the next window from the east mark.
 * - P3 The Hasted Hour: in his first overheat echo 1's arrow is caught
 *   (it steps off before the throwback) and echo 2's gets through his
 *   reset; in the next wind-up echo 1 ties his staff ring to post-st and
 *   you hit the anchored king's chest from the east mark.
 * - P4 The Last Hour: you take a single chime's opening from the east
 *   mark; both echoes loose their one arrow just before the Last Hour, and
 *   its chimes loose each again twice in time: four arrows and more.
 *   Then the well opens.
 *
 * Changes from the doc (the owner's rules, physics, cheese; details in
 * SOVEREIGN_API.md):
 * - **One arrow each** (two in P2; stage 145's cap): with the full quiver
 *   every phase fell to one echo.
 * - **The jamming echo stays frozen in the blade's grip** until the Break
 *   window closes, then the blade swings back away from it (doc: everyone
 *   thaws at the jam, and the jam echo could shoot its own Break).
 * - **A rewind doesn't unmake arrows in flight** (the doc's live arrows
 *   cross it); only the Frozen Hour's jam staggers him; an anchor after
 *   the Break gives nothing.
 * - **No iron crate** (you could jam the heart with it yourself).
 * - **The dais is 80 thick (top 360)**: he is drawn 230 px tall (art rule)
 *   with the doc's chest (960, 230). **His staff ring hangs at (835, 430)**
 *   off the dais's west face (the doc's spot is behind the dais from
 *   post-st). **Scythe waves leave at pt 230** (doc 200). **P3 volleys
 *   first, then anchors** (ends ~5 s sooner). Gear rain half-width 45,
 *   rotation chosen to leave the marks clear when the hours need them.
 * - No gold fragment (boss stage); no Spirit Ink / map fragment reward.
 */
export const STAGE_149: LevelDef = {
  id: 'sovereign-of-hours',
  dayLabel: 'Lv 149 • Sovereign Throne',
  title: 'The Sovereign of Hours',
  subtitle: 'Every hour belongs to him. Take them back one at a time.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 1920,
  height: 810,
  maxClones: 2,
  parAttempts: 18,
  parTimeMs: 60000,
  parMoves: 90,
  echoVault: true,
  corruption: true,
  teaches: ['the-four-hours'],
  quiver: { ...OWNED, total: 1 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: {
    boss: SOVEREIGN_OF_HOURS,
    x: 960,
    y: DAIS,
    height: 230,
    faceLeft: true,
  },
  spawn: spawnOn(80, FLOOR),
  segments: [
    {
      id: 'p1',
      title: 'The Frozen Hour',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p2',
      title: 'The Rewound Hour',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p3',
      title: 'The Hasted Hour',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p4',
      title: 'The Last Hour',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('st-wall-w', 0, 0, 20, 810),
    block('st-wall-e', 1900, 0, 20, 810),
    block('st-floor-w', 20, FLOOR, 780, 210),
    block('st-floor-e', 1120, FLOOR, 780, 210),
    block('st-well', 800, WELL, 320, 90),
    block('wl-step-l', 800, 660, 40, 60),
    block('wl-step-r', 1080, 660, 40, 60),
    block('st-dais', 840, DAIS, 240, 80),
  ],
  posts: [{ id: 'post-st', x: 684, y: FLOOR }],
  pendulums: [
    {
      id: 'pd-heart',
      pivot: { x: 960, y: 440 },
      length: 250,
      amplitude: 50,
      period: 180,
      phase: 0,
      bossHeartbeat: true,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 960,
    y: WELL,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Frozen echoes are stone to his heartbeat. Leave one in the well where the blade will meet it when the freeze lands: the jam opens his chest. The opening after a freeze is yours alone.',
    'An arrow in flight 3 s before a rewind flies again. Four arrows in one window after a rewind is the Break; jump the scythe waves.',
    'A lone arrow is caught and thrown back at where you stood; a second inside his reset hits his vented chest. Tie his staff ring to the post while he plants it.',
    'Each chime replays your echoes’ last half-second. An arrow loosed just before the Last Hour is loosed on every chime.',
  ],
  sovereign: {
    heart: 'pd-heart',
    gearRain: {
      spots: [160, 360, 560, 1360, 1560, 1760],
      volleys: [
        [1, 3, 5],
        [0, 3, 4],
        [0, 1, 5],
        [2, 3, 4],
      ],
      firstAt: 120,
      every: 210,
      telegraph: 45,
      half: 45,
      floorY: FLOOR,
    },
    phases: [
      {
        id: 'p1',
        hour: 'freeze',
        rule: 'Echoes are held, then frozen 2 s every 7 s. His chest opens 0.5 s after each freeze. A frozen echo in his heartbeat’s arc jams it: chest open 2.5 s, the Break.',
        freeze: {
          opening: 90,
          firstAt: 330,
          every: 420,
          hold: 120,
          windup: 45,
        },
        jam: { window: 150 },
        open: 30,
        gearRain: true,
      },
      {
        id: 'p2',
        hour: 'rewind',
        rule: 'Every 6 s he rewinds the world 3 s: arrows that were flying then fly again. His chest opens 0.4 s after each rewind; four arrows in one window are the Break.',
        rewind: { firstAt: 450, every: 360, back: 180, telegraph: 45 },
        scythe: {
          firstAt: 230,
          every: 360,
          telegraph: 45,
          pxPerTick: 6,
          w: 24,
          h: 50,
          fromX: [800, 1120],
          toX: [20, 1900],
        },
        open: 24,
        breakArrows: 4,
        quiver: { ...OWNED, total: 2 },
      },
      {
        id: 'p3',
        hour: 'haste',
        rule: 'He catches a lone arrow and throws it back; a second within his reset hits his vented chest after the haste. Tie his staff ring to the post while he plants it: the anchored king can’t haste, and any arrow is the Break.',
        haste: {
          firstAt: 90,
          every: 480,
          windup: 45,
          ticks: 240,
          overheat: 90,
        },
        reset: { normal: 24, haste: 16, overheat: 30 },
        hexAt: 100,
      },
      {
        id: 'p4',
        hour: 'stutter',
        rule: 'Every chime snaps your echoes back 0.5 s; his chest opens 0.5 s after each. Then the Last Hour: four chimes, chest open 2 s, four arrows for the Break.',
        chimes: {
          firstAt: 210,
          every: 120,
          perCycle: 3,
          cycle: 600,
          windup: 36,
          snap: 30,
        },
        lastHour: { at: 570, chimes: 4, every: 30, open: 120 },
        open: 30,
        breakArrows: 4,
        gearRain: true,
      },
    ],
  },
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** Over his heartbeat in the well, west to east (from x 715), and back (from 1215). */
const crossEast: WaypointAction[] = [
  { kind: 'jumpTo', x: 960 },
  { kind: 'jumpTo', x: 1100 },
  { kind: 'jumpTo', x: 1250 },
];
/**
 * P2: from x on the west clock-mark, an arrow 3 s before the first rewind
 * (it snaps on his closed chest and flies again after the rewind), a jump
 * over the scythe wave, a live arrow into the same window, a stroll, and a
 * jump over the second wave.
 */
const rewoundPair = (
  x: number,
  holdAt: number,
  liveAt: number,
  restX: number,
  jumpAt: number
): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  wait(holdAt),
  { kind: 'fire', up: true },
  wait(251),
  { kind: 'jump' },
  wait(liveAt),
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 715 },
  { kind: 'runTo', x: restX },
  wait(jumpAt),
  { kind: 'jump' },
];

/**
 * P4: an echo strolls (out of the gear rain) to the west clock-mark and
 * looses its one arrow at recording tick 470: three chimes put it 90 ticks
 * late, so it flies at pt 560, and the Last Hour's chimes (each snapping it
 * back to recording tick 450) loose it again at 590 and 620. Then it walks
 * off the mark before the gears of pt 750.
 */
const stuckRecord = (
  x1: number,
  x2: number,
  mark: number,
  holdAt: number
): WaypointAction[] => [
  { kind: 'runTo', x: x1 },
  wait(120),
  { kind: 'runTo', x: x2 },
  wait(230),
  { kind: 'runTo', x: x2 - 60 },
  { kind: 'runTo', x: x2 },
  wait(310),
  { kind: 'runTo', x: 690 },
  { kind: 'runTo', x: mark },
  { kind: 'face', dir: 1 },
  wait(holdAt),
  { kind: 'fire', up: true },
  wait(482),
  { kind: 'runTo', x: x2 },
];

const crossWest: WaypointAction[] = [
  { kind: 'jumpTo', x: 960 },
  { kind: 'jumpTo', x: 820 },
  { kind: 'jumpTo', x: 670 },
];

export const STAGE_149_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // P1 The Frozen Hour.
    {
      clones: [
        {
          roleLabel: 'Frozen in the well: his heartbeat jams on it',
          actions: [
            { kind: 'runTo', x: 790 },
            { kind: 'jumpTo', x: 960 },
            { kind: 'jumpTo', x: 1110 },
            { kind: 'jumpTo', x: 1250 },
            { kind: 'wait', ticks: 5 },
          ],
        },
        {
          roleLabel: 'The Break shot, loosed as the jam thaws it',
          actions: [
            wait(35),
            { kind: 'runTo', x: 609 },
            { kind: 'face', dir: 1 },
            wait(234),
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 460 },
          ],
        },
      ],
      finalPlayer: [
        wait(10),
        { kind: 'runTo', x: 715 },
        wait(230),
        ...crossEast,
        { kind: 'runTo', x: 1460 },
        { kind: 'runTo', x: 1215 },
        wait(570),
        ...crossWest,
        wait(752),
        { kind: 'runTo', x: 609 },
        { kind: 'face', dir: 1 },
        wait(820),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P2 The Rewound Hour.
    {
      clones: [
        {
          roleLabel:
            'Two arrows into one window: one the rewind flies again, one live',
          actions: rewoundPair(609, 214, 394, 660, 602),
        },
        {
          roleLabel: 'The same from beside it: the Break’s other two arrows',
          actions: rewoundPair(581, 218, 398, 690, 597),
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 715 },
        wait(222),
        ...crossEast,
        { kind: 'runTo', x: 1311 },
        { kind: 'face', dir: -1 },
        wait(470),
        { kind: 'runTo', x: 1480 },
        { kind: 'runTo', x: 1311 },
        { kind: 'face', dir: -1 },
        wait(606),
        { kind: 'jump' },
        wait(752),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P3 The Hasted Hour.
    {
      clones: [
        {
          roleLabel:
            'Bait: his first catch in the overheat; then ties his staff ring',
          actions: [
            { kind: 'runTo', x: 400 },
            wait(170),
            { kind: 'runTo', x: 609 },
            { kind: 'face', dir: 1 },
            wait(329),
            { kind: 'fire', up: true },
            // Thrown back at where it stood when he caught it (pt 380).
            wait(382),
            { kind: 'runTo', x: 470 },
            wait(500),
            { kind: 'runTo', x: 684 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForSovereign', until: 'ring', maxTicks: 120 },
            { kind: 'chain', action: 'fire', up: true, maxTicks: 30 },
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 470 },
          ],
        },
        {
          roleLabel: 'The volley’s second arrow: through his reset',
          actions: [
            { kind: 'runTo', x: 400 },
            wait(200),
            { kind: 'runTo', x: 581 },
            { kind: 'face', dir: 1 },
            wait(344),
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 715 },
        wait(225),
        ...crossEast,
        { kind: 'runTo', x: 1640 },
        { kind: 'runTo', x: 1311 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForSovereign', until: 'anchored', maxTicks: 300 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    // P4 The Last Hour.
    {
      clones: [
        {
          roleLabel:
            'Looses one arrow just before the Last Hour: it flies on three chimes',
          actions: stuckRecord(250, 470, 609, 454),
        },
        {
          roleLabel: 'The same from beside it: three more',
          actions: stuckRecord(280, 440, 581, 459),
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 715 },
        wait(165),
        ...crossEast,
        wait(332),
        { kind: 'runTo', x: 1311 },
        { kind: 'face', dir: -1 },
        wait(394),
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1480 },
        wait(560),
        { kind: 'runTo', x: 1250 },
        { kind: 'waitForSovereign', until: 'defeated', maxTicks: 300 },
        { kind: 'runTo', x: 960, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
