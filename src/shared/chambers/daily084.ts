import { PARADOX_SEER } from '../bosses';
import type { LevelDef, SwitchDef } from '../levels';
import type { SeerEyesDef, SeerPhaseDef } from '../paradoxSeer';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The floor's top y, the fate walk's and the two dial ledges'. */
const FLOOR = 440;
const WALK = 360;
const LEDGE = 280;

/** Both eyes: slot 2 read 240 ahead at c 36, slot 1 120 ahead at c 156. */
const EYES: SeerEyesDef = {
  eyes: [
    { slot: 2, markAt: 36, lookahead: 240 },
    { slot: 1, markAt: 156, lookahead: 120 },
  ],
  hindsightAt: 300,
  apart: 200,
};

/** Campaign fields an eyes phase leaves to the eyes (`SeerPhaseDef.eyes`). */
const PHASE: Pick<
  SeerPhaseDef,
  'cycleTicks' | 'markAt' | 'lookahead' | 'targets' | 'breakHit'
> = {
  cycleTicks: 360,
  markAt: 36,
  lookahead: 240,
  targets: 'all',
  breakHit: 'double-paradox',
};

const plate = (id: string, x: number, y: number, label: string): SwitchDef => ({
  id,
  x,
  y,
  width: 60,
  color: 'magenta',
  label,
  wirePoints: [],
  enemyWeight: 'none',
});

/**
 * Daily 84 · Seer's Prophecy (plans/daily/challenges/daily_084.md), Week 12
 * day 7, the capstone: the Paradox Seer rehearsed on two eyes. Rules:
 * `paradoxSeer.ts` (`SeerPhaseDef.eyes`, `layer`); haste: `fields.ts`;
 * snags: `strains.ts`. Each cycle her left eye reads echo 2 at c 36, 240
 * ticks ahead, and her right eye echo 1 at c 156, 120 ahead: both marks
 * fall at c 276. One broken prophecy she corrects; two, whose drifts began
 * 200 px or more apart, are a double paradox: a 150-tick recoil with her
 * crown (1 seal) and heart (1 seal, the Phase Break) open. 2005 ticks in
 * all (33.4 s; phases 464, 479, 1062).
 * - Two Clocks (gate + crate): you walk back through the lever at the
 *   spawn (gate up at 37). Echo 2 walks the fate walk into the gate after
 *   its mark (157) and stalls (322). You reel the iron crate to your feet
 *   at x 700 (hooked 232); echo 1, which hopped the crate's old spot,
 *   meets it after its own mark (277). Double paradox at 397: the crown
 *   from lg-l, the heart from the walk.
 * - Fold and Haste (fold + haste field): you run to lg-r, right through
 *   the haste lever (307: the field stills) and onto the fold plate. Echo
 *   1, recorded walking west through the hasted field, now lags its
 *   recording (drift 352); echo 2 walks into the folded gap (drift 367).
 *   Double at 397: the crown from lg-r west of the lever, the heart from
 *   the fold.
 * - The Late Echo (resume late + crate): her left eye reads only an echo
 *   woken from Stall, after a 300-tick opening. You raise the gate; echo 2
 *   stalls against it (322); your Resonance Arrow wakes it at 332, from
 *   east of her heart dial, and the left eye reads it at 337, far off its
 *   path (it stalls again). You drop off the walk and reel the crate into
 *   echo 1's floor; double at 577, the dials, then out along the floor.
 *
 * Changes from the doc:
 * - **Two lies in two places** (new, `apart`): a double paradox needs the
 *   two echoes' drifts to have begun 200 px apart. Without it one change
 *   of the world broke both prophecies: one gate stopping both echoes on
 *   the walk, one crate both on the floor, echo 2 riding echo 1 into the
 *   crate, one fold dropping both, one stilled field slowing both (each a
 *   double paradox on a variant without the rule, tested). The doc relied
 *   on the echoes walking different levels, which the player chooses.
 * - **Each phase has only its tools** (`layer`): the gate, its lever and
 *   the crate in phases 1 and 3, the haste field, its lever and the fold
 *   plate in phase 2 (the fold is a solid walk segment otherwise), and
 *   Resonance in phase 3 alone.
 * - **Phase 3's left eye reads only a woken echo** (`woken`) and phase 3
 *   opens for 300 ticks (doc 120). Played like phase 1 (the gate after
 *   her cast, no Resonance) phase 3 was a double paradox (tested on a
 *   variant without `woken`); with the doc's opening, echo 2 can't reach
 *   the gate and stall before c 36 (it arrives ~225 ticks in; c 36 is 156).
 * - No `invert` levers: the gate is a `retract` bridge on a lever armed
 *   right (walking right through it raises the gate), and the field runs
 *   on its lever armed right (walking right through it stills the field).
 *   The spawn is x 160 and the lever x 100 (doc 60 / 200), so echoes
 *   walking east from the spawn never knock it.
 * - The haste lever is at x 1260 and the plate 1310–1370 on lg-r (doc 1340
 *   / 1240; lg-r runs to 1400): you pass the lever once on your way to the
 *   plate (walking back through re-hastes the field), and an arrow that
 *   meets a lever stops, so the crown is shot from west of it.
 * - The field is 180 px wide (doc 120): an echo lags a third of the width,
 *   and 40 px stays under the 48 a break needs. The gate is 120 tall (doc
 *   100): a full jump clears 100. Breaks are the campaign's 48 px (doc 28).
 * - Phase 2's echo 1 walks west through the field and off the walk (doc:
 *   east, down to the floor): stalled on the walk east of her it blocks
 *   the heart shot from the fold.
 * - Her tail ring (a tether stops her casting) is the campaign's.
 * - Alternatives left open: swapped roles (phase 2: the field for echo 2,
 *   the fold for echo 1; phase 3: echo 2 stalled by the crate, woken, and
 *   echo 1 stopped by the gate), and the crate reeled twice in phase 1
 *   (my fastest try landed its second block 15 ticks after the strike).
 * - Left out: the Ember Tip ×2 reward and the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`, `dailyReward`: no engine fields), the Chrono
 *   Lance and Paradox Lens, and new art (the eye glows, "corrected" label
 *   and drift origins are code-drawn).
 */
export const DAILY_084: LevelDef = {
  id: 'daily-084-seers-prophecy',
  dayLabel: 'Daily 84 • Warden Rehearsals II',
  title: 'Seer’s Prophecy',
  subtitle: 'She reads the recording. Change the world.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 60000,
  parMoves: 70,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: { boss: PARADOX_SEER, x: 960, y: 400, height: 190 },
  spawn: spawnOn(160, FLOOR),
  segments: [
    { id: 'p1', title: 'Two Clocks', spawn: spawnOn(160, FLOOR), maxClones: 2 },
    {
      id: 'p2',
      title: 'Fold and Haste',
      spawn: spawnOn(160, FLOOR),
      maxClones: 2,
    },
    {
      id: 'p3',
      title: 'The Late Echo',
      spawn: spawnOn(160, FLOOR),
      maxClones: 2,
    },
  ],
  platforms: [
    block('sp-wall-w', 0, 0, 20),
    block('sp-wall-e', 1900, 0, 20),
    block('sp-floor', 20, FLOOR, 1880),
    ledge('sp-walk-a', 600, WALK, 520),
    {
      id: 'sp-fold',
      x: 1120,
      y: WALK,
      width: 80,
      height: 24,
      style: 'bridge',
      controlledBySwitchId: 'sp-pr',
      behavior: 'retract',
    },
    ledge('sp-walk-b', 1200, WALK, 120),
    block('sp-lg-l', 560, LEDGE, 160, 20),
    block('sp-lg-r', 1200, LEDGE, 200, 20),
    {
      id: 'sp-gate',
      x: 1040,
      y: WALK - 120,
      width: 40,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'sp-lv',
      behavior: 'retract',
    },
  ],
  levers: [
    { id: 'sp-lv', x: 100, y: FLOOR, state: 'right', targets: ['sp-gate'] },
    { id: 'sp-hl', x: 1260, y: LEDGE, state: 'right', targets: ['sp-hf'] },
  ],
  hasteFields: [
    {
      id: 'sp-hf',
      x: 700,
      y: 300,
      width: 180,
      height: 60,
      switchId: 'sp-hl',
    },
  ],
  switches: [plate('sp-pr', 1310, LEDGE, 'FOLD')],
  lasers: [],
  spikes: [],
  crates: [{ id: 'sp-ic', x: 380, y: 400, size: 40, material: 'iron' }],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Her left eye reads echo 2 four seconds ahead; her right eye reads echo 1 two seconds ahead. Both marks strike together. Break both, or she corrects you.',
    'Break each prophecy after its own mark, but not a full second before it: an echo stalled when its eye casts can’t be read.',
    'Two echoes knocked off their paths in one place are one lie to her. Use two tools, in two places.',
    'Walk right through the lever by the spawn to raise the gate on the fate walk. Reel the iron crate into the floor ahead of an echo.',
    'An echo recorded walking through the haste field falls behind once you still it. The fold drops whoever is on it while its plate is held.',
    'Her left eye now reads only an echo you woke from Stall. Stall echo 2 early, and wake it in the second before she casts.',
  ],
  seer: [
    {
      ...PHASE,
      rule: 'Two eyes: the left reads echo 2 four seconds ahead, the right echo 1 two seconds ahead, and both marks strike at once. Break both prophecies, each after its own mark and in two places (the gate on the walk, the iron crate on the floor), or she corrects you.',
      eyes: EYES,
      layer: ['sp-gate', 'sp-lv', 'sp-ic'],
      quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
    },
    {
      ...PHASE,
      rule: 'The fold drops whoever is on it while its plate is held. The haste lever stills the field, and an echo recorded walking through it hasted falls behind. Break both prophecies, in two places.',
      eyes: EYES,
      layer: ['sp-hl', 'sp-hf', 'sp-pr'],
      quiver: { stun: 5, resonance: 0, anchor: 2, heavy: 2 },
    },
    {
      ...PHASE,
      rule: 'Her left eye reads only a late echo: one you woke from Stall with a Resonance Arrow. Stall echo 2 early, wake it just before she casts, and break echo 1 in another place.',
      eyes: {
        ...EYES,
        eyes: [
          { slot: 2, markAt: 36, lookahead: 240, woken: true },
          { slot: 1, markAt: 156, lookahead: 120 },
        ],
        openingTicks: 300,
      },
      layer: ['sp-gate', 'sp-lv', 'sp-ic'],
    },
  ],
};

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** From the spawn over the iron crate's spot (a hop) and on along the floor. */
const overCrate: WaypointAction[] = [
  { kind: 'runTo', x: 330 },
  { kind: 'jumpTo', x: 460 },
];

/** From the floor west of the walk up onto its west end. */
const upToWalk: WaypointAction[] = [
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 640 },
];

/** Walk left past the gate lever, then right through it: the gate rises. */
const raiseGate: WaypointAction[] = [
  { kind: 'runTo', x: 50 },
  { kind: 'runTo', x: 150 },
];

/** Facing west, hook the iron crate, reel it to your feet and let go. */
const reelCrate = (at: number, ticks: number): WaypointAction[] => [
  { kind: 'face', dir: -1 },
  wait(at),
  { kind: 'chain', action: 'fire' },
  { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
  { kind: 'chain', action: 'reel', ticks },
  // The tap's second hook flies east into nothing: the chain comes home.
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 25 },
];

/** From the walk east of lg-l up onto it; the crown, then the heart. */
const dialsFromWest: WaypointAction[] = [
  { kind: 'runTo', x: 775 },
  { kind: 'jumpTo', x: 690 },
  { kind: 'face', dir: 1 },
  { kind: 'waitForSeer', until: 'crown', maxTicks: 400 },
  { kind: 'fire' },
  // Off lg-l onto the walk (out of her hindsight mark), the heart.
  { kind: 'runTo', x: 745 },
  { kind: 'face', dir: 1 },
  { kind: 'waitForSeer', until: 'heart', maxTicks: 200 },
  { kind: 'fire' },
];

export const DAILY_084_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    // Two Clocks.
    {
      clones: [
        {
          roleLabel: 'Floor walker: the crate stops it after its mark',
          actions: [wait(230), ...overCrate, { kind: 'runTo', x: 1500 }],
        },
        {
          roleLabel: 'Fate-walk walker: the gate stops it after its mark',
          actions: [...overCrate, ...upToWalk, { kind: 'runTo', x: 1290 }],
        },
      ],
      finalPlayer: [
        ...raiseGate,
        ...overCrate,
        { kind: 'runTo', x: 700 },
        ...reelCrate(205, 45),
        { kind: 'runTo', x: 760 },
        { kind: 'jumpTo', x: 790 },
        ...dialsFromWest,
        { kind: 'wait', ticks: 20 },
      ],
    },
    // Fold and Haste.
    {
      clones: [
        {
          roleLabel: 'Recorded hasted: west through the field, off the walk',
          actions: [
            wait(70),
            ...overCrate,
            { kind: 'runTo', x: 900 },
            { kind: 'jumpTo', x: 940 },
            { kind: 'runTo', x: 400 },
          ],
        },
        {
          roleLabel: 'Crosses the fold onto walk-b by her strike',
          actions: [
            wait(75),
            ...overCrate,
            { kind: 'runTo', x: 940 },
            { kind: 'jumpTo', x: 980 },
            { kind: 'runTo', x: 1290 },
          ],
        },
      ],
      finalPlayer: [
        ...overCrate,
        ...upToWalk,
        { kind: 'runTo', x: 1150 },
        // Up onto lg-r, right through the haste lever, onto the fold plate.
        { kind: 'jumpTo', x: 1225 },
        { kind: 'runTo', x: 1330 },
        { kind: 'waitForSeer', until: 'crown', maxTicks: 400 },
        // West of the lever (an arrow would knock it back), the crown.
        { kind: 'runTo', x: 1212 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        // Down onto the fold, the heart.
        { kind: 'runTo', x: 1185 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForSeer', until: 'heart', maxTicks: 200 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
    // The Late Echo.
    {
      clones: [
        {
          roleLabel: 'Floor walker: the crate stops it after its mark',
          actions: [wait(420), ...overCrate, { kind: 'runTo', x: 1500 }],
        },
        {
          roleLabel: 'Stalls at the gate, woken just before the left eye',
          actions: [...overCrate, ...upToWalk, { kind: 'runTo', x: 1290 }],
        },
      ],
      finalPlayer: [
        ...raiseGate,
        ...overCrate,
        ...upToWalk,
        // East of her heart dial (it would snap a level arrow), at echo 2.
        { kind: 'runTo', x: 978 },
        { kind: 'face', dir: 1 },
        wait(325),
        { kind: 'fire', arrow: 'resonance' },
        // Off the walk's west end, the crate into echo 1's floor.
        { kind: 'runTo', x: 565 },
        ...reelCrate(0, 30),
        { kind: 'runTo', x: 610 },
        { kind: 'jumpTo', x: 680 },
        ...dialsFromWest,
        // Her dials shatter: off the walk and out along the floor.
        { kind: 'runTo', x: 560 },
        { kind: 'runTo', x: 1840, maxTicks: 500 },
      ],
    },
  ],
};
