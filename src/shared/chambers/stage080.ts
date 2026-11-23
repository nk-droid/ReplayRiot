import { ECHO_THIEF } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The reading hall's floor (every phase). */
const FLOOR = 420;

/**
 * Stage 80 · The Echo Thief (plans/campaign/stages/stage_080.md), the
 * Arcane Archives' finale. Rules: `echoThief.ts`.
 *
 * He steals the highest-numbered free echo he can see within his reach
 * (slot 2, then slot 1) and walks it as his puppet (the hijack strain). A
 * Stun Arrow in his gold face staggers him: he drops his sack and every
 * puppet stalls where it stands. Touching the sack frees your stolen wisp,
 * but only if it holds one of your echoes; then its mouth takes the
 * Resonance Arrow.
 * - P1 Pickpocket (2 seals): echo 1 walks into his reach and is stolen at
 *   60 (Carry). With loot he gloats at 120, face gold: you shoot level from
 *   stack-L, drop down and touch the sack (the Phase Break).
 * - P2 Sack Race (3 seals): echo 2 (the loot) is stolen at 60 and becomes
 *   his Shield. Echo 1 (the bait) passes under him while he steps out of
 *   the smoke and stops at 1240; he stalks it to 1000 and Snatches, the
 *   drawstring ring offered. You tie it to post-c (Sack-bound), shoot 45°
 *   over the Shield, touch the sack, then Resonance into its mouth.
 * - P3 Grand Larceny (4 seals): he reappears east. Echo 2 is stolen at 60
 *   (Shield); echo 1 and you hide in the carrel through the second theft
 *   (150), then come out. Echo 1 stops at 730; he walks to 220 px from it
 *   and Bags. You pin from post-b inside the swing's reach before it lands,
 *   shoot 45°, touch, untie before he re-grabs the sack, then pin and shoot
 *   the second Bag and put the Resonance in the mouth. Over the spikes to
 *   the portal.
 *
 * Changes from the doc (the owner's rules and cheese):
 * - **The touch needs loot** (doc: always). Without it one echo hidden in
 *   the carrel through the theft cleared P2 and P3 alone (the doc's own
 *   "single echo" route), and the stolen echo wasn't needed. Now the
 *   stolen echo is the loot the sack must hold when it falls.
 * - **The claw takes echoes too** (doc: the runner only): recording must
 *   match replay. Thefts, the stalk and the Bag's trigger still single out
 *   echoes (that is the hijack); claws and swings don't.
 * - P2: he steps out of the smoke for 130 ticks (doc 60; the theft still
 *   lands at 60), so the bait and you pass under him unclawed; his Snatch
 *   starts once he is within 240 px of the bait, from 300 (doc: at 300).
 * - P3: he reappears at x 1400 (doc 600; the doc's transition has him flee
 *   east) and his thefts reach the whole hall (1440, doc 480). He hunts you
 *   only while he sees you, so you hide with the bait (doc: you kite him
 *   east); the pin is at post-b (doc post-c), which keeps his walk to the
 *   bait clear of you.
 * - P3's Bag cooldown is 240 (doc 300) and the face's white rim 180 (doc
 *   300): with the doc's numbers you idled ~4 s between the two cycles.
 * - Arrows pass through his robes; only his face (and the dropped sack's
 *   mouth) takes or snaps them (doc: Stun snaps on his body). A 45° shot
 *   at the face crosses his body.
 * - Carry walks at his heel (doc: hoisted onto the sack).
 * - The supplementary sheet in art-source is a different character (a
 *   pixel-art blade rogue): not used. Sack, ring, threads, claws, wisps
 *   and the mouth are code-drawn; the main sheet is cleaned of its labels
 *   and checkerboard (`echo-thief-clean.jpg`).
 * - Left out: the Resonance ×2 reward (no upgrade id), Spirit Ink and the
 *   silver map fragment, the relic and skin, the defeat cinematic and
 *   upgrade altar, and the items (Purifier's Bell, Sundial Aegis,
 *   Gearbreaker, Warden's Shackle, Hushing Arrow).
 */
export const STAGE_080: LevelDef = {
  id: 'echo-thief',
  dayLabel: 'Lv 80 • Archives',
  title: 'The Echo Thief',
  subtitle: 'He takes your newest echo. Make it cost him.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 12,
  parTimeMs: 34000,
  parMoves: 42,
  // The Longreach Links (Chain II), from his sack.
  rewardUpgradeId: 'chain-2',
  echoVault: true,
  corruption: true,
  teaches: ['hijack'],
  quiver: { stun: 4, resonance: 1 },
  chain: { tier: 1, ratchet: true },
  boss: {
    boss: ECHO_THIEF,
    x: 600,
    y: FLOOR,
    height: 190,
    faceLeft: true,
  },
  rewardRelicId: 'arcane-grimoire',
  spawn: spawnOn(200, FLOOR),
  segments: [
    {
      id: 'pickpocket',
      title: 'Pickpocket',
      spawn: spawnOn(200, FLOOR),
      maxClones: 2,
    },
    {
      id: 'sack-race',
      title: 'Sack Race',
      spawn: spawnOn(200, FLOOR),
      maxClones: 2,
    },
    {
      id: 'grand-larceny',
      title: 'Grand Larceny',
      spawn: spawnOn(200, FLOOR),
      maxClones: 2,
    },
  ],
  echoThief: [
    {
      mode: 'pickpocket',
      rule: 'He steals your newest echo and walks it as his puppet. While he holds it he stops to gloat, face gold: shoot it, then touch the sack he drops.',
      seals: ['stagger', 'touch'],
      floorY: FLOOR,
      startX: 600,
      facing: -1,
      opening: 60,
      thefts: [60],
      puppets: ['carry'],
      range: 480,
      walk: { x0: 560, x1: 1360 },
      gloat: { first: 120, every: 360, ticks: 90 },
    },
    {
      mode: 'sack-race',
      rule: 'Your newest echo becomes his Shield. He stalks your other echo and Snatches it, his drawstring ring offered: tie it to a post and shoot his face over the Shield. Touch the sack, then Resonance into its mouth.',
      seals: ['stagger', 'touch', 'mouth'],
      floorY: FLOOR,
      startX: 600,
      facing: -1,
      opening: 130,
      thefts: [60],
      puppets: ['shield', 'carry'],
      range: 480,
      walk: { x0: 560, x1: 1360 },
      stalk: {
        keepDistance: 240,
        snatchAt: 300,
        every: 480,
        windup: 60,
        inhale: 30,
      },
    },
    {
      mode: 'larceny',
      rule: 'He steals twice: hide an echo out of his sight. With nothing to steal he hunts you; an echo in sight he Bags. Pin the ring before the swing, shoot over the Shield, rob the sack, and do it again.',
      seals: ['stagger', 'touch', 'stagger', 'mouth'],
      floorY: FLOOR,
      startX: 1400,
      facing: -1,
      opening: 60,
      thefts: [60, 150],
      puppets: ['shield', 'untie'],
      range: 1440,
      walk: { x0: 200, x1: 1640 },
      bag: { trigger: 220, windup: 48, reach: 180, drag: 30, cooldown: 240 },
    },
  ],
  platforms: [
    block('et-wall-w', 0, 0, 25, 540),
    block('et-wall-e', 1895, 0, 25, 540),
    block('et-floor-a', 25, FLOOR, 15, 120),
    // The reading carrel: an 80 px book-pit whose rim hides what is in it.
    block('et-carrel-floor', 40, 500, 80, 40),
    block('et-floor-b', 120, FLOOR, 1560),
    block('et-pit-floor', 1680, 460, 80, 80),
    block('et-floor-c', 1760, FLOOR, 135),
    ledge('step-L', 280, 350, 80),
    ledge('stack-L', 360, 280, 160),
    ledge('stack-R', 1400, 280, 160),
    ledge('step-R', 1560, 350, 80),
  ],
  posts: [
    { id: 'post-a', x: 480, y: FLOOR },
    { id: 'post-b', x: 800, y: FLOOR },
    { id: 'post-c', x: 1120, y: FLOOR },
    { id: 'post-d', x: 1440, y: FLOOR },
  ],
  switches: [],
  lasers: [],
  spikes: [{ id: 'et-spikes', x: 1680, y: 460, width: 80, orientation: 'up' }],
  crates: [],
  sentinels: [],
  key: null,
  // The exit portal past the spike pit opens when the last seal breaks.
  exit: {
    x: 1820,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'He steals your newest echo. Record the one you can spare last.',
    'His face only shows gold while he gloats over loot or strains on a chained sack.',
    'A Stun Arrow snaps on his puppet: shoot 45° over his Shield.',
    'He can’t steal what he can’t see: the reading carrel hides an echo.',
  ],
};

export const STAGE_080_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'The offering: walks into his reach and is stolen',
          actions: [{ kind: 'runTo', x: 440 }],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 300 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'jumpTo', x: 440 },
        { kind: 'runTo', x: 500 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForThief', until: 'exposed' },
        { kind: 'fire' },
        { kind: 'waitForThief', until: 'dropped' },
        { kind: 'runTo', x: 580 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'The bait: walks east; he stalks it and Snatches',
          actions: [{ kind: 'runTo', x: 1240 }],
        },
        {
          roleLabel: 'The sacrifice: stolen at once, it becomes his Shield',
          actions: [{ kind: 'wait', ticks: 5 }],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1120 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForThief', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1141 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForThief', until: 'exposed' },
        { kind: 'fire', up: true },
        { kind: 'waitForThief', until: 'dropped' },
        { kind: 'runTo', x: 1090 },
        { kind: 'runTo', x: 1200 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel:
            'The hidden bait: in the carrel through both thefts, then out where he can Bag it',
          actions: [
            { kind: 'runTo', x: 60 },
            { kind: 'waitUntil', tick: 150 },
            { kind: 'jumpTo', x: 170 },
            { kind: 'runTo', x: 730 },
          ],
        },
        {
          roleLabel: 'The sacrifice: stolen at once, it becomes his Shield',
          actions: [{ kind: 'wait', ticks: 5 }],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 104 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'jumpTo', x: 180 },
        { kind: 'runTo', x: 800 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForThief', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 769 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForThief', until: 'exposed' },
        { kind: 'fire', up: true },
        { kind: 'waitForThief', until: 'dropped' },
        { kind: 'runTo', x: 860 },
        { kind: 'runTo', x: 800 },
        { kind: 'chain', action: 'untie' },
        { kind: 'face', dir: 1 },
        { kind: 'waitForThief', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 769 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForThief', until: 'exposed' },
        { kind: 'fire', up: true },
        { kind: 'waitForThief', until: 'mouth' },
        { kind: 'wait', ticks: 10 },
        { kind: 'fire', arrow: 'resonance' },
        // Over his stalled Shield, then over the spike pit to the portal.
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 960 },
        { kind: 'runTo', x: 1650 },
        { kind: 'jumpTo', x: 1790 },
        { kind: 'runTo', x: 1820, maxTicks: 120 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
