import { REWIND_WRAITH, type BossDef, type WorldRewindPower } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Every floor's top. */
const FLOOR = 420;
/** No Hand-Spear in the rehearsal: its lash replaces it. */
const NEVER = 1_000_000;

/**
 * The Rewind Wraith, rehearsal remix: every 8 s (from 8 s) it folds time
 * twice, 2 s back at the cycle's start and 4 s back 4 s later. Its clasp
 * opens 0.6 s after the short fold and 1.2 s after the long one, and as the
 * long one's clasp shuts its hands lash whoever it marked at the snap.
 */
export const WRAITH_REHEARSAL: BossDef & { power: WorldRewindPower } = {
  ...REWIND_WRAITH,
  powerText:
    'Every 8 s it pulls the world back twice: 2 s, then 4 s. Its clasp opens after each; after the long one its hands lash whoever is nearest.',
  power: {
    ...REWIND_WRAITH.power,
    cycleTicks: 480,
    firstRewind: 480,
    windupTicks: 45,
    rewindTicks: 240,
    exposeTicks: 72,
    hourglassRadius: 20,
    staggerTicks: 45,
    staggerCooldownTicks: 150,
    spear: { ...REWIND_WRAITH.power.spear, first: NEVER },
    rewinds: [
      { atOffset: 0, lookBack: 120, exposeTicks: 36 },
      { atOffset: 240, lookBack: 240, exposeTicks: 72, lash: true },
    ],
    lashFrom: { x: 1560, y: 150 },
  },
};

/**
 * Daily 45 · Wraith's Double Rewind (plans/daily/challenges/daily_045.md),
 * Week 7 day 3. The Rewind Wraith rehearsed: every 8 s from 8 s it folds
 * time twice, S (2 s back) at 480 + 480n and L (4 s back) at 720 + 480n.
 * A fold restores the world as it was, the stepping stone's crumble timer
 * included, so a stone broken inside a fold's look-back comes back whole.
 * Its clasp opens 36 ticks after S, 72 after L; a Stun Arrow then is a
 * seal. As each L clasp shuts, its hands lash the actor it marked at the
 * snap (the nearest to its mask), anywhere in the court. After seal 3 its
 * shackle ring hangs in each L clasp; tied to the perch post, it anchors
 * the Wraith, and at its next fold the hourglass cracks. Rules: `wraith.ts`.
 *
 * - Echo 1 crosses the stone at 379 (inside S1's look-back, 360–480, so S1
 *   mends it), looses 45° from the S-spot on S1's snap (seal 1 at 500),
 *   climbs stair 1 and takes the L1 lash (792).
 * - You cross at 520 (L1's look-back, 480–720, mends it again), seal 2 at
 *   742 from the S-spot, climb to the perch, hook the shackle in L2's clasp
 *   (1210) and tie it to the post (1212). The L2 lash takes echo 2; you walk
 *   to the exit, and at 1440 it folds against the chain: anchored, unwound,
 *   escape at 1441 (24.0 s).
 * - Echo 2 crosses at 759, seals S2 (980) and takes the L2 lash (1272).
 *
 * Changes from the doc:
 * - The Phase Break lands at its next fold after the tie, not at the tie.
 *   With the doc's rule one echo was enough: you sealed L1 and S2 (level
 *   from the perch) and tied at 1212, ending the fight before the L2 lash
 *   (as built that route ties at 1212 and is lashed at 1272). Now every
 *   long fold you live through needs its own decoy, one echo each.
 * - The stone bears one body (`crumbleBearsOne`): while it shakes only the
 *   body that set it shaking stands on it. On a plain crumble you followed
 *   echo 1 across on its break (jumps from 362 to 388 all crossed) and the
 *   stone never needed mending.
 * - A gatehouse arch roofs the drop (x 1060–1340, 72 px of headroom): too
 *   low to stand on a head, so nobody rides an echo over the stone (before
 *   the arch you landed on echo 1's head as it dropped onto the stone and
 *   hopped on). It caps a hop at ~75 px, so the gaps beside the stone are
 *   60 px (doc 80): the drop is 160 px, and without the arch a running leap
 *   cleared it with no stone at all.
 * - The lash marks at the snap (doc: a reticle for the whole exposure) and
 *   re-picks the nearest if its mark already died. No Hand-Spear.
 * - Stagger 45 ticks and white rim 150 (doc: 4 s cooldown): seals 2 and 3
 *   come 242 and 238 ticks after the one before. Hourglass radius 20.
 * - Timing: echo 1 lands at 379 (doc 386), you at 520, echo 2 at 759; the
 *   break waits for the 1440 fold, so a clean run is 24 s (doc 22 s).
 *   Walls close both ends.
 * - Left out: the stone's sepia preview (the fold's preview shows arrows
 *   and steps), the S-spot tile, rehearsal art for the lash and ring (both
 *   drawn), and the Hourglass Grain reward. "Chained objects aren't
 *   rewound" has nothing to act on here: the chain was never rewound.
 */
export const DAILY_045: LevelDef = {
  id: 'daily-045-wraiths-double-rewind',
  dayLabel: 'Daily 45 • Warden Rehearsals I',
  title: "Wraith's Double Rewind",
  subtitle: 'Break it just before the past reaches back.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 25000,
  parMoves: 24,
  echoVault: false,
  teaches: [],
  quiver: { stun: 4, resonance: 0, recover: false },
  chain: { tier: 1 },
  boss: {
    boss: WRAITH_REHEARSAL,
    x: 1560,
    y: 196 + 120,
    height: 200,
    faceLeft: true,
  },
  wraith: [
    {
      rule: 'Every 8 s it folds time twice: 2 s back, then 4 s back. Its clasp opens after each fold; as the long one shuts, its hands lash whoever was nearest. Three hourglass hits, then tie its shackle to the post: its next fold cracks it.',
      seals: 4,
      phaseBreak: 'shackle',
      shackle: {
        ring: { x: 1630, y: 196 },
        postId: 'post-perch',
        afterSeals: 3,
      },
      floorShots: true,
      hourglass: { x: 1560, y: 196 },
      layer: [],
    },
  ],
  spawn: spawnOn(80, FLOOR),
  platforms: [
    block('wr-wall-w', 0, 0, 25),
    block('wr-floor-a1', 25, FLOOR, 495),
    block('wr-floor-a2', 700, FLOOR, 420),
    {
      id: 'stone',
      x: 1180,
      y: FLOOR,
      width: 40,
      height: 24,
      style: 'stone',
      crumble: true,
      crumbleBearsOne: true,
    },
    // The gatehouse arch over the drop: 72 px of headroom, too low to
    // stand on anyone's head, so nobody crosses on another body.
    block('wr-arch', 1060, 0, 280, FLOOR - 72),
    block('wr-floor-b', 1280, FLOOR, 615),
    block('wr-s1', 1660, 340, 60, 80),
    block('wr-s2', 1720, 260, 60, 160),
    block('wr-perch', 1780, 220, 115, 200),
    block('wr-wall-e', 1895, 0, 25),
  ],
  posts: [{ id: 'post-perch', x: 1800, y: 220 }],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1440,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A fold puts the stone back as it was 2 s (or 4 s) ago. Cross just before one and it is mended for the next body.',
    'An arrow loosed before a fold is unmade. Loose it after the snap.',
    'As the long fold shuts, its hands lash whoever was nearest at the snap. Leave an echo closer than you, every time.',
    'Its shackle hangs after three seals. Tie it to the post and live until its next fold.',
  ],
};

/**
 * Take pit P0 at a run, hop the stone at `hopAt` (landing ~19 ticks later),
 * walk to the S-spot and loose 45° at the hourglass: a 16-tick draw from
 * `drawAt`, so the arrow leaves just after the fold's snap.
 */
const crossAndShoot = (hopAt: number, drawAt: number): WaypointAction[] => [
  { kind: 'runTo', x: 506 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x: 1105 },
  { kind: 'waitUntil', tick: hopAt },
  { kind: 'jumpTo', x: 1200 },
  { kind: 'jumpTo', x: 1300 },
  { kind: 'runTo', x: 1374 },
  { kind: 'waitUntil', tick: drawAt },
  { kind: 'fire', up: true },
];

/** Climb onto stair 1 (the decoy spot) and stand for the lash. */
const decoy: WaypointAction[] = [
  { kind: 'runTo', x: 1640 },
  { kind: 'jumpTo', x: 1690 },
  { kind: 'wait', ticks: 400 },
];

export const DAILY_045_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Crosses before S1, seals S1, takes the L1 lash',
      actions: [...crossAndShoot(360, 464), ...decoy],
    },
    {
      roleLabel: 'Crosses after L1, seals S2, takes the L2 lash',
      actions: [...crossAndShoot(740, 944), ...decoy],
    },
  ],
  finalPlayer: [
    // Cross after S1 mends the stone; seal L1 from the S-spot.
    ...crossAndShoot(500, 706),
    // Up the stairs to the perch, facing the ring.
    { kind: 'runTo', x: 1640 },
    { kind: 'jumpTo', x: 1690 },
    { kind: 'jumpTo', x: 1750 },
    { kind: 'jumpTo', x: 1815 },
    { kind: 'face', dir: -1 },
    // L2's clasp: hook the shackle and tie it to the post.
    { kind: 'waitForShackle', id: 'wraith-shackle', until: 'hookable' },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    // Echo 2 takes the lash; wait at the exit for the 1440 fold.
    { kind: 'waitUntil', tick: 1280 },
    { kind: 'runTo', x: 1440 },
    { kind: 'wait', ticks: 400 },
  ],
};
