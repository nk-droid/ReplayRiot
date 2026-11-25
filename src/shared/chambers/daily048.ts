import { MAGNET_PRIOR } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The gallery floor. */
const FLOOR = 420;

/**
 * The rehearsal Prior: no nails, a whole-half field, crates that slide at
 * a steady 240 px/s while he breathes in and stop dead when he stops, and
 * fly out at 360 px/s (lethal) when he breathes out.
 */
const PRIOR_REHEARSAL: typeof MAGNET_PRIOR = {
  ...MAGNET_PRIOR,
  powerText:
    'His field breathes in halves: pull the West, pull the East, throw the West, throw the East. A crate tied to a post ignores him.',
  power: {
    ...MAGNET_PRIOR.power,
    telegraph: 36,
    fieldPx: 960,
    crateAccelPxPerSec2: 14400,
    crateMaxPxPerSec: 240,
    repelPxPerSec: 360,
    crateFrictionPxPerSec2: 21600,
    crateLethalPxPerSec: 300,
    arrowSteerPx: 260,
    steerDegPerTick: 4,
    nails: { count: 0, pxPerSec: 360, rangePx: 720 },
    shieldPx: 80,
    keeper: { up: 130, radius: 22 },
    chestUp: 70,
    bodyW: 80,
    bodyH: 140,
  },
};

/**
 * Daily 48 · Prior's Pull (plans/daily/challenges/daily_048.md), Week 7
 * day 6. The Magnet Prior hangs over a copper pylon and breathes in
 * halves, one second each: pull the West, pull the East, throw the West,
 * throw the East. A pull drags a half's iron crate 240 px toward the
 * pylon; the throw flings it 360 px back. A crate tied to a post ignores
 * him, so tie it after each pull and untie it before the next: the magnet
 * is a ratchet, and the crate walks into the pylon in three pulls.
 * Rules: `magnetPrior.ts` (`MagnetHalvesDef`) and `magnetism.ts`.
 *
 * - Echo 1 stands on the pylon's copper cap: his in-breath reaches the
 *   floor only through a body on it.
 * - Echo 2 runs the West ratchet: behind CW for the first pull, tie at
 *   PW1, untie, follow, tie at PW2, untie. CW slams the west face at 760.
 * - You run the East ratchet a beat later (PE1, PE2); CE slams the east
 *   face at 830, while CW is still in. Both sink and his halo cracks.
 *   In the next East in-breath you loose a 45° arrow from the East half;
 *   it curves into his gem. The door by the pylon opens.
 *
 * Changes from the doc:
 * - The cap: a half's in-breath draws only while a body has stood on the
 *   pylon's cap since it began (`capSwitch`). Without it one echo and you
 *   cleared it (the doc's own "one-echo route": the echo runs the West,
 *   you the East, then shoot). Now the last cycle needs three bodies at
 *   once: one on the cap through both final pulls, one untying CW at PW2
 *   and one untying CE at PE2.
 * - Crates hold their seals only while they rest in the pylon (doc: a
 *   slam breaks 2 seals for good). The next throw of a crate's half flings
 *   it out again, so both must be in at once: CW's last pull and CE's are
 *   the same cycle. With permanent seals the anchor and you alone could
 *   run the two ratchets one after the other; now CW, in at 772, is out
 *   at 841, and CE, in at 1550, is out at 1621 (tested).
 * - PW2 at 620 and PE2 at 1340 (doc 680 / 1280). With the doc's knots
 *   one actor untied both crates in the last cycle: CW after the West
 *   throw, then a dash over the pylon to PE2 in 141 ticks, inside the
 *   171 left before CE had to start moving. Now the dash takes 171 ticks
 *   of 156.
 * - No grounding flag on posts: any tied chain holds an iron crate
 *   (`magnetism.ts`), as in stage 51.
 * - The gem sits 130 px over his hem, which hangs at y 190, so a jump
 *   from the cap clears him. The exit is on the floor east of the pylon
 *   (doc: it rises where the pylon sinks).
 * - Left out: the polarity dial, the crates' ghost outlines, the Spark
 *   Arrow reward.
 */
export const DAILY_048: LevelDef = {
  id: 'daily-048-priors-pull',
  dayLabel: 'Daily 48 • Warden Rehearsals I',
  title: 'Prior’s Pull',
  subtitle: 'Tie it after the pull. Untie it before the next.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 18000,
  parMoves: 24,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  boss: { boss: PRIOR_REHEARSAL, x: 960, y: 190, height: 170 },
  spawn: spawnOn(946, 340),
  magnetPrior: [
    {
      rule: 'He breathes in halves. Tie each crate after its pull and untie it before the next; with both in the pylon at once his halo cracks. Then shoot his gem from a half he is breathing in.',
      seals: 5,
      phaseBreak: 'arrow',
      at: { x: 960, y: 190 },
      hover: true,
      cycle: [
        [0, 'attract'],
        [60, 'neutral'],
        [120, 'repel'],
        [180, 'neutral'],
      ],
      cycleTicks: 240,
      shield: 'always',
      exposed: 'attract',
      layer: [],
      halves: {
        east: [
          [0, 'neutral'],
          [60, 'attract'],
          [120, 'neutral'],
          [180, 'repel'],
        ],
        from: 240,
        capSwitch: 'cap',
        pylon: 'pp-pylon',
        crates: ['cw', 'ce'],
        slamSeals: 2,
      },
    },
  ],
  platforms: [
    block('pp-wall-w', 0, 0, 25),
    block('pp-floor', 25, FLOOR, 1870),
    block('pp-wall-e', 1895, 0, 25),
    block('pp-pylon', 940, 340, 40, 80),
    block('pp-curb-w', 220, 380, 40, 40),
    block('pp-curb-e', 1700, 380, 40, 40),
  ],
  switches: [
    {
      id: 'cap',
      x: 940,
      y: 340,
      width: 40,
      color: 'cyan',
      label: 'CAP',
      wirePoints: [],
    },
  ],
  crates: [
    { id: 'cw', x: 260, y: FLOOR - 40, size: 40, material: 'iron' },
    { id: 'ce', x: 1660, y: FLOOR - 40, size: 40, material: 'iron' },
  ],
  posts: [
    { id: 'pw1', x: 440, y: FLOOR },
    { id: 'pw2', x: 620, y: FLOOR },
    { id: 'pe2', x: 1340, y: FLOOR },
    { id: 'pe1', x: 1520, y: FLOOR },
  ],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1040,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'His breath reaches the floor only through a body on the pylon’s copper cap.',
    'A tied crate ignores him. Tie it after a pull, untie it before the next.',
    'A crate holds its seals only while it rests in the pylon: both must be in at once.',
  ],
};

const tap = (action: 'fire' | 'tie' | 'untie'): WaypointAction => ({
  kind: 'chain',
  action,
});

export const DAILY_048_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Anchor: on the copper cap',
      actions: [{ kind: 'wait', ticks: 30 }],
    },
    {
      roleLabel: 'West ratchet: CW by PW1 and PW2',
      actions: [
        { kind: 'runTo', x: 340 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'waitUntil', tick: 248 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 440 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 330 },
        tap('fire'),
        tap('tie'),
        { kind: 'waitUntil', tick: 430 },
        tap('untie'),
        { kind: 'waitUntil', tick: 490 },
        { kind: 'runTo', x: 620 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 560 },
        tap('fire'),
        tap('tie'),
        { kind: 'waitUntil', tick: 670 },
        tap('untie'),
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1620 },
    { kind: 'jumpTo', x: 1800 },
    { kind: 'waitUntil', tick: 308 },
    { kind: 'jumpTo', x: 1660 },
    { kind: 'runTo', x: 1520 },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: 380 },
    tap('fire'),
    tap('tie'),
    { kind: 'waitUntil', tick: 490 },
    tap('untie'),
    { kind: 'waitUntil', tick: 550 },
    { kind: 'runTo', x: 1340 },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: 620 },
    tap('fire'),
    tap('tie'),
    { kind: 'waitUntil', tick: 730 },
    tap('untie'),
    // The halo cracks at 830; shoot in the next East in-breath.
    { kind: 'waitUntil', tick: 900 },
    { kind: 'runTo', x: 1160 },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: 1005 },
    { kind: 'fire', up: true },
    { kind: 'wait', ticks: 45 },
    { kind: 'runTo', x: 1040, maxTicks: 200 },
  ],
};
