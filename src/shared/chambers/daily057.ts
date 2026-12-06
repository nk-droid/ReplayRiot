import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The weighing room's floor, and the top of the dais and the firing step. */
const FLOOR = 420;
const DAIS = 400;

/** The counterweight's track (centre x), resting and lowered centre y. */
const CW_X = 680;
const CW_REST = 280;
const CW_DOWN = DAIS - 20;

/** The exit gate (west face) and the portal behind it. */
const GATE_X = 1560;
const EXIT_X = 1640;

/** Plate wires run under the floor to the gate's foot. */
const wire = (plateX: number, plateY: number, depth: number) => [
  { x: plateX, y: plateY + 4 },
  { x: plateX, y: FLOOR + depth },
  { x: GATE_X + 10, y: FLOOR + depth },
  { x: GATE_X + 10, y: FLOOR },
];

/**
 * Daily 57 · Single Echo (plans/daily/challenges/daily_057.md), Week 9 day 1.
 * The weighing room's gate opens while the shelf plate PS (one body) and
 * the heavy plate P2 (two) are both held, and slot 2 is sealed: you have
 * one echo. The other two bodies aren't echoes. A brass counterweight hangs
 * over P2's west end, and a tick mite paces the dais P2 lies on; a stunned
 * mite weighs a plate (P2 ignores a walking one).
 *
 * - The echo climbs the step onto the shelf and stands on PS (104) for good:
 *   the shelf is 1160 px from the exit and its east face is a wall, so
 *   whoever holds it stays.
 * - You climb over the shelf to post T, throw 45° at the weight's band
 *   (180), reel it onto P2 and tie off (217): P2 shows one lamp of two.
 *   From then on the mite turns at the weight's face, on P2, for 1.25 s.
 * - You jump the weight onto the dais, wait for the mite to turn at the
 *   dais's east end, jump over it onto the firing step and face west. As
 *   it walks back onto P2 you fire (403): the arrow stuns it there (432),
 *   P2 lights both lamps and the gate drops (433). Hop the breastwork and
 *   walk 540 px out (551, 9.2 s), a second before it wakes. The release
 *   window is 76 ticks.
 *
 * Changes from the doc:
 * - P2 counts only a restrained mite (`enemyWeight: 'restrained'`): the
 *   engine's plain plate weighs a walking mite too, and with it you waited
 *   at the gate for the mite's patrol turn and walked through with no
 *   arrow (tested). The doc's "a stunned mite counts" is this rule.
 * - The mite is shot from a firing step (x 1040–1120) level with the dais,
 *   across a 40 px gap where it turns (doc: from the floor at x 1160). An
 *   arrow flies at the shooter's mid-height and hits a mite on the same
 *   floor; from the floor beside the 20 px dais it snaps on the dais's
 *   face (tested). The dais still does the doc's job: no floor-level arrow
 *   or hook reaches the mite.
 * - The weight hangs over P2's west end (x 660–700; doc 900–940, mid-plate)
 *   and P2 is x 660–760 (doc 860–1020). Arrows snap on the weight, so in
 *   the doc's layout it stood between you and the mite pacing west of it.
 *   Now the mite paces east of it (712–988) and is on P2 for 75 ticks a
 *   turn (doc 1.2 s). With the weight up it turns at the dais's edge, also
 *   on P2 (the doc's "walks straight across" is gone; the weight is needed
 *   as P2's other body either way).
 * - Post T is west of the dais at x 550 (doc 1100): the 45° throw reaches
 *   the weight's band from hand x 519–598 (tested). Tie with your hand at
 *   the knot or east of it (550–574): a tie keeps the longer of hand and
 *   knot lengths, so from west of the knot the weight creeps 15 px back
 *   up, off P2 (tested). Reeling on once it's down hauls you toward it.
 * - A breastwork (x 1120–1140, 60 px) backs the firing step. Without it a
 *   low jump-shot from x 1450, at the arrow's 720 px range, stunned the
 *   mite on P2 and you walked out 17 ticks later (tested); behind it no
 *   level arrow at the mite's height reaches the dais.
 *   Every shot now starts on the step, the dais or the gap, 540 px from
 *   the exit: 2.3 s of walking in a 3 s stun, 1 s to spare (doc: 1.9 s
 *   and 1.1 s).
 * - The gate is at x 1560 and the exit at 1640 (doc 1600 / 1680). The mite
 *   starts at x 768 heading west (doc 700 east; mites always walk 90 px/s):
 *   it turns at the dais's east end as you cross and comes back onto P2 as
 *   you reach the step.
 * - A mite caught under the weight as it comes down is pinned there: it
 *   can't be shot (the arrow snaps on the weight). Untie to free it. The
 *   post can't tether it either: a level hook from T clanks on the dais,
 *   and a 45° hook at the dais's corner drags it off as you walk back.
 * - Slot 2 shows as sealed brass: `sealedSlots` (display only, new).
 * - Left out: the doc's two alternatives (the echo tying the weight can't
 *   get back onto the shelf, whose east face is a 140 px wall in the doc's
 *   layout too, and 3 s is too short to push a stunned mite onto P2 and
 *   walk out), the Ember Tip reward and the Week 9 set (no engine fields).
 *   Corruption is on; no rift source is placed, as in the doc.
 */
export const DAILY_057: LevelDef = {
  id: 'daily-057-single-echo',
  dayLabel: 'Daily 18 • Scarcity',
  title: 'Single Echo',
  subtitle: 'Count every body in the room before you ask for another echo.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 1,
  sealedSlots: 1,
  parAttempts: 10,
  parTimeMs: 12000,
  parMoves: 18,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0 },
  chain: { tier: 2, showArc: true },
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('se-wall-w', 0, 0, 25),
    block('se-wall-e', 1895, 0, 25),
    block('se-floor', 25, FLOOR, 1870),
    block('se-step', 300, 360, 80, FLOOR - 360),
    block('se-shelf', 400, 280, 80, FLOOR - 280),
    block('se-dais', 660, DAIS, 340, FLOOR - DAIS),
    // The firing step, and the breastwork at its back.
    block('se-firing-step', 1040, DAIS, 80, FLOOR - DAIS),
    block('se-breastwork', 1120, 360, 20, FLOOR - 360),
    {
      id: 'G',
      x: GATE_X,
      y: 300,
      width: 20,
      height: FLOOR - 300,
      style: 'bridge',
      controlledBySwitchId: 'PS',
      controlledBySwitchIds: ['PS', 'P2'],
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'PS',
      x: 400,
      y: 280,
      width: 80,
      color: 'amber',
      label: 'PS',
      wirePoints: wire(440, 280, 12),
    },
    {
      id: 'P2',
      x: 660,
      y: DAIS,
      width: 100,
      color: 'amber',
      label: 'P2',
      weight: 2,
      enemyWeight: 'restrained',
      wirePoints: wire(730, DAIS, 24),
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  posts: [{ id: 'T', x: 550, y: FLOOR }],
  counterweights: [
    {
      id: 'CW',
      x: CW_X,
      top: CW_REST,
      bottom: CW_DOWN,
      rest: CW_REST,
      pulleys: [{ x: CW_X, y: 100 }],
    },
  ],
  mites: [{ id: 'M', x: 768, y: DAIS, dir: -1 }],
  exit: {
    x: EXIT_X,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Three bodies open the gate: one on the shelf, two on the heavy plate. You have one echo. Count what else can sit on a plate.',
    'Stand at the post. Throw your chain 45° at the brass weight, reel it onto the heavy plate and tie it off.',
    'With the weight down, the mite turns at it, on the heavy plate. A stunned mite is a body.',
    'Shoot from the firing step (from the floor you hit the dais). The stun lasts 3 s: shoot, then go.',
  ],
};

export const DAILY_057_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds the shelf plate',
      actions: [
        { kind: 'runTo', x: 280 },
        { kind: 'jumpTo', x: 340 },
        { kind: 'jumpTo', x: 440 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 280 },
    { kind: 'jumpTo', x: 340 },
    { kind: 'jumpTo', x: 440 },
    { kind: 'runTo', x: 556 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 26 },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 610 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'waitForMite', id: 'M', x: 960, dir: -1 },
    { kind: 'jumpTo', x: 1075 },
    { kind: 'face', dir: -1 },
    { kind: 'waitForMite', id: 'M', x: 800, dir: -1 },
    { kind: 'fire' },
    { kind: 'jumpTo', x: 1240 },
    { kind: 'runTo', x: EXIT_X, maxTicks: 400 },
  ],
};
