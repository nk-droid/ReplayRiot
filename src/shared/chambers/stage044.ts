import { IRONCHAIN_GAOLER } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The casting floor (every phase). */
const FLOOR = 420;

/**
 * Stage 44 · The Ironchain Gaoler (plans/campaign/stages/stage_044.md), the
 * Gearwork Foundry's finale on the casting floor. He throws two flails at
 * the nearest actor on a side, landing at its distance clamped to
 * 120–240 px, so a bait standing farther off makes the ball land short of
 * it. A flail's brass ring takes a hook while the ball is embedded; tied to
 * a post, the flail is anchored for 180 ticks. With both his weapons tied
 * down his padlock's keyhole opens for a 45° Stun Arrow (2 seals, Phase
 * Break). Rules: `gaoler.ts` (his rings are chain `ShacklePoint`s).
 * - P1 Same Side: both flails sweep west (200, 260). Echo 1 ties flail 1
 *   at PA, echo 2 flail 2 at PB; you shoot from x 1349.
 * - P2 Both Sides: slams west (300) and east (360). Each echo drops off its
 *   end of the gantry, baits its slam on the scuffed mark, steps back to
 *   its post and ties; you drop west and shoot from x 809.
 * - P3 Shears: echo 1 ties the flail; he walks in until its chain is in
 *   shear reach (x 1120) and opens the shears; echo 2 hooks the ring on his
 *   shears hand (a 45° throw) and ties it before the snip. You shoot from
 *   x 969, then walk past his empty armour to the cell-block door.
 *
 * Changes to the doc (physics, art and cheese):
 * - His lock knows his chains: an arrow from an actor whose own chain is
 *   hooked or tied on him snaps ('bound'). The same for you and your
 *   echoes. Without it whoever makes the second tie walks over and shoots
 *   (the window is 85–120 ticks), and every phase needs one echo, not two.
 * - He stands 220 px tall (doc 260), hitbox 120 × 215, keyhole 170 px up
 *   (doc 200): his 512 px cells hold a 448 px figure, and art is never
 *   drawn above half its source size. The 45° shot is from 151 px (doc
 *   181): x 1349 (P1), 809 (P2), 969 (P3).
 * - P1's flails land at 200 and 260 (doc 300 and 360): with the doc's
 *   times you stood waiting 3.9 s. The second sweep stops 40 px short of
 *   the first ball (x 1300), so the two rings don't lie on top of each
 *   other; a ring takes one chain.
 * - P1's post PB is a taller bollard (its knot 40 px up, a bracket on a
 *   column): a hook thrown at hand height from PA bit PB's knot on its way
 *   to the flail.
 * - P3's posts: the gauntlet post PG at 870 and the flail post PW at 900
 *   (doc 880 and 840). The flail is thrown level from the post nearer it
 *   (a level hook from 840 bit the knot at 880), and the gauntlet ring on
 *   his reaching hand (120 ahead, 150 up) takes a 45° throw from PG over
 *   PW. His flail sweep at 200 (doc 300) keeps your wait under 3 s.
 * - The doc's cell-block door `requiresBossDefeat` is the exit, unlocked by
 *   his defeat (`gaolerExitOpen`).
 */
export const STAGE_044: LevelDef = {
  id: 'ironchain-gaoler',
  dayLabel: 'Lv 44 • Foundry',
  title: 'The Ironchain Gaoler',
  subtitle: 'Tie down both his hands. His keyhole does the rest.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 30000,
  parMoves: 40,
  echoVault: false,
  rewardRelicId: 'foundry-core',
  rewardUpgradeId: 'ratchet-grip',
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  // His 512 px cells hold a 448 px figure: 220 world px is ≈ 0.49×.
  boss: {
    boss: IRONCHAIN_GAOLER,
    x: 1500,
    y: FLOOR,
    height: 220,
  },
  rewardSkinId: 'ember-scout',
  spawn: spawnOn(620, FLOOR),
  segments: [
    {
      id: 'same-side',
      title: 'Same Side',
      spawn: spawnOn(620, FLOOR),
      maxClones: 2,
    },
    {
      id: 'both-sides',
      title: 'Both Sides',
      spawn: spawnOn(960, 120),
      maxClones: 2,
    },
    {
      id: 'shears',
      title: 'Shears',
      spawn: spawnOn(400, FLOOR),
      maxClones: 2,
    },
  ],
  gaoler: [
    {
      rule: 'Both flails sweep west and land at most 240 px out: stand back at a post and the ball lands short of you. Tie each one’s ring to a post. With both tied down his keyhole opens, but only to an archer whose chain isn’t on him.',
      seals: 2,
      start: { x: 1500, y: FLOOR },
      throws: [
        { flail: 0, side: -1, at: 200, mode: 'sweep' },
        { flail: 1, side: -1, at: 260, mode: 'sweep' },
      ],
      every: 480,
      layer: ['pa', 'pb'],
    },
    {
      rule: 'His flails slam down on whoever is nearest on each side. Bait each slam on its mark, step back to your post and tie it: one on each side.',
      seals: 2,
      start: { x: 960, y: FLOOR },
      throws: [
        { flail: 0, side: -1, at: 300, mode: 'slam' },
        { flail: 1, side: 1, at: 360, mode: 'slam' },
      ],
      every: 480,
      layer: ['ig-gantry', 'pw', 'pe'],
    },
    {
      rule: 'One flail and the shears. Tie the flail and he walks in to cut its chain: tie the ring on his shears hand before they snip.',
      seals: 2,
      start: { x: 1200, y: FLOOR },
      throws: [{ flail: 0, side: -1, at: 200, mode: 'sweep' }],
      every: 480,
      shears: true,
      layer: ['pw3', 'pg3'],
    },
  ],
  platforms: [
    block('ig-floor', 25, FLOOR, 1870),
    // P2: an iron catwalk over his head (you start on it).
    {
      id: 'ig-gantry',
      x: 480,
      y: 120,
      width: 960,
      height: 24,
      style: 'stone',
    },
  ],
  posts: [
    { id: 'pa', x: 1100, y: FLOOR },
    // P2: one post on each side of him.
    { id: 'pw', x: 620, y: FLOOR },
    { id: 'pe', x: 1300, y: FLOOR },
    // P3: the flail post.
    { id: 'pw3', x: 840, y: FLOOR },
  ],
  // Anchor rings set in the casting floor (tie points): a level hook from
  // the post behind passes over them, and a 45° throw leaves away from them.
  rings: [
    { id: 'pb', x: 1180, y: FLOOR - 2 },
    { id: 'pg3', x: 880, y: FLOOR - 2 },
  ],
  crates: [],
  spikes: [],
  switches: [],
  lasers: [],
  sentinels: [],
  key: null,
  // The cell-block door: it unlocks when he is defeated.
  exit: {
    x: 1340,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'His flails land at the nearest actor, but only so far: stand back at a post and the ball lands just short of you.',
    'Hook a flail’s brass ring while the ball is embedded, then tap again by a post to tie it. He rips it free 3 s later.',
    'Both weapons tied opens his keyhole for a 45° Stun Arrow, but not for anyone whose chain is on him.',
    'Phase 3: tie his flail and he walks in with the shears. Hook his shears hand (a 45° throw) before they snip.',
  ],
};

/**
 * P1: echo 1 ties flail 1 at PA (≈ 205), echo 2 flail 2 at PB (≈ 270); you
 *     wait behind them and shoot from x 1349 (keyhole open ≈ 270–385).
 * P2: each echo drops off its end of the gantry, baits its slam on the
 *     scuffed mark, steps back to its post and ties (≈ 312, ≈ 372); you
 *     drop west and shoot from x 809.
 * P3: echo 1 ties the flail at PW (≈ 206); he walks to x 1120 and opens
 *     the shears (≈ 286); echo 2 ties his shears hand at PG (≈ 300). You
 *     shoot from x 969, then go to the cell-block door.
 */
export const STAGE_044_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Baits flail 1 short of PA and ties it there',
          actions: [
            { kind: 'runTo', x: 1100 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'flail-1-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel: 'Baits flail 2 short of PB and ties it there',
          actions: [
            { kind: 'runTo', x: 1180 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'flail-2-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1150 },
        { kind: 'waitUntil', tick: 262 },
        { kind: 'runTo', x: 1349 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Drops west, baits the slam on its mark, ties it at PW',
          actions: [
            { kind: 'runTo', x: 450 },
            { kind: 'runTo', x: 740 },
            { kind: 'waitUntil', tick: 253 },
            { kind: 'runTo', x: 620 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'flail-1-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel: 'Drops east, baits the slam on its mark, ties it at PE',
          actions: [
            { kind: 'runTo', x: 1470 },
            { kind: 'runTo', x: 1180 },
            { kind: 'waitUntil', tick: 313 },
            { kind: 'runTo', x: 1300 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForShackle', id: 'flail-2-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 450 },
        { kind: 'runTo', x: 690 },
        { kind: 'waitUntil', tick: 315 },
        { kind: 'runTo', x: 809 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Ties his flail at PW: he walks in with the shears',
          actions: [
            { kind: 'runTo', x: 840 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'flail-1-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel: 'Ties his shears hand at PG before they snip',
          actions: [
            { kind: 'runTo', x: 880 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'gauntlet-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 800 },
        { kind: 'waitUntil', tick: 220 },
        { kind: 'runTo', x: 969 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 276 },
        { kind: 'fire', up: true },
        { kind: 'waitUntil', tick: 330 },
        { kind: 'runTo', x: 1340, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
