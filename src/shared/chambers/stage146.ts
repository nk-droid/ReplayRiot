import { WARDENS_REPRISE } from '../bosses';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The gallery floor's top y; the two daises' top. */
const FLOOR = 440;
const DAIS = 420;

/** A portcullis (iron bars, drawn by the platform skin). */
const gate = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 40,
  height: FLOOR,
  style: 'stone',
  skin: 'portcullis',
});

/**
 * Stage 146 · Wardens' Reprise (plans/campaign/stages/stage_146.md), the
 * gallery at the foot of the Sovereign's stair. Three memories of the
 * wardens: the Lagwarden (screen 1), the Ironchain Gaoler (screen 2) and
 * the Mirror Matron (screen 3), each beaten again with a tool it never
 * faced, then all three at once in screen 2. Rules: `wardensReprise.ts`
 * (reusing `lagwarden.ts`'s clock, `gaoler.ts`'s keyhole and rings and
 * `mirrorMatron.ts` whole); chains `chain.ts` / `bind.ts`.
 *
 * - P1 Late Again (1 echo): the echo stands on the iron crate; you tie his
 *   lantern cuff 45° from post-lw in the first wind-up (the stop rebounds:
 *   he freezes himself), climb off the echo's head to the high ledge and
 *   strike the frozen dial level (the Break), then the dial again in the
 *   next wind-up (the ordinary seal).
 * - P2 Bound (2 echoes): as the flails land, echo 1 ties A to post-g1 and
 *   echo 2 ties B to the ring post-g2; you shoot the open keyhole level
 *   from gl-ledge before the shears (ordinary). At the next slam you hook
 *   A, Bind it to B (he can't shear that) and shoot 45° (the Break).
 * - P3 Shatterglass (1 echo): the echo walks to the right heart tile (she
 *   turns to it); you stagger her back face 45° from the left rose tile in
 *   the volley wind-up; the echo's Heavy Arrow goes into her heartglass.
 * - P4 Encore (2 echoes): echo 1 binds both flails as they land and shoots
 *   the keyhole 45°; echo 2 shoots her back face 45° from behind (she
 *   watches echo 1, east); you strike the dial level from the plinth
 *   behind the Gaoler. All three land inside 60 ticks; the stair door
 *   opens at the gallery's east end.
 *
 * Changes from the doc (physics, the owner's rules, cheese):
 * - **The dial takes only a level arrow** (new): it's a clock face struck
 *   square. Otherwise a 45° shot from the floor near post-lw (x 467–581)
 *   hit it and the ledge, the crate and the mount echo were optional.
 * - **P4 plinth** (`p4-step` 1580–1620 at 360, `p4-plinth` 1620–1680 at
 *   280, new): with a level-only dial, the runner's doc spot (floor x 1644,
 *   45°) can't reach it; a level shot from the plinth does, outside his
 *   lantern's reach.
 * - **lw-ledge and gl-ledge are one-way ledges** (doc: 40 px stone): a jump
 *   from the mount's head or gl-step met the block's side face. Nothing
 *   else reaches them (floor, crate, an echo on the floor are short).
 * - **post-g2 is a ring in the floor** (doc: a post): a post's knot at hand
 *   height between the flail marks bit every level throw across it.
 * - **gl-step and gl-ledge exist only in P2** (the doc's step sits inside
 *   the P4 Matron dais); **pc-23 stands in P1–P3 only**: in P4 the
 *   Lagwarden's lantern holds the east end, and the way to the stair door
 *   opens with the defeat (the door is unlocked by `repriseExitOpen`).
 * - **P1 uses one echo** (doc: two): the tether is yours (you see the cuff
 *   live); one echo is the step. Its jobs don't overlap, so no rule makes a
 *   second echo needed (an Anchor-Arrow climb is the doc's other route).
 * - **The dial isn't armoured after the Break** (he can't stagger while he's
 *   frozen; armour 240 still follows each wind-up stagger), and **his own
 *   freeze holds only while his wrist stays tied** (recalling the chain
 *   thaws him). The cycle is 300 ticks: with armour after the Break the
 *   ordinary seal waited a whole extra cycle.
 * - **She watches the oldest clean echo** (stage 73's rule; doc: the
 *   newest): "newest" reads differently while you record. P4's roles are
 *   mirrored to fit (echo 1 binds east, echo 2 shoots her back from the
 *   west).
 * - **P3's first volley is at 180** (doc 270) and **P4's at 260** (doc 560):
 *   the encore lines up with the Lagwarden's first wind-up (270–329)
 *   instead of the second; with the doc's times every actor stood 5 s.
 * - **Bodies pass through the wardens** (doc: contact pushes 40 px); with a
 *   push nobody could get behind the Gaoler to the doc's dial spot.
 * - No Gaoler chain sweep (boss doc only), no gold fragment (boss stage),
 *   no reprise effects sheet or portrait frames.
 */
export const STAGE_146: LevelDef = {
  id: 'wardens-reprise',
  dayLabel: 'Lv 146 • Sovereign Throne',
  title: 'Wardens’ Reprise',
  subtitle: 'Three old wardens, remembered. One encore.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 16,
  parTimeMs: 55000,
  parMoves: 80,
  // No paradox snags (`corruption` unset): the four wardens' own rules
  // move and freeze the echoes, so snags stay out of the arena.
  echoVault: true,
  teaches: ['multi-boss', 'encore'],
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  boss: {
    boss: WARDENS_REPRISE,
    x: 720,
    y: FLOOR,
    height: 260,
    faceLeft: true,
  },
  spawn: spawnOn(60, FLOOR),
  segments: [
    {
      id: 'late-again',
      title: 'Late Again',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
    },
    { id: 'bound', title: 'Bound', spawn: spawnOn(1000, FLOOR), maxClones: 2 },
    {
      id: 'shatterglass',
      title: 'Shatterglass',
      spawn: spawnOn(1960, FLOOR),
      maxClones: 1,
    },
    { id: 'encore', title: 'Encore', spawn: spawnOn(880, FLOOR), maxClones: 2 },
  ],
  reprise: [
    {
      rule: 'He holds your echoes 1.5 s, then stops them for 1 s every 5 s. His dial glows in each wind-up: strike it level from the high ledge. Tie his lantern cuff to the post in a wind-up and the stop rebounds: he freezes himself, and the dial takes the Break.',
      lagwarden: { x: 720, feet: FLOOR, faceLeft: true },
      breakHit: 'rebound-freeze',
      layer: ['pc-12', 'pc-23'],
    },
    {
      rule: 'Both flails slam on their marks every 4 s and rest there. Tie both to posts and his keyhole opens, but he shears a tied chain after 1 s, and an archer whose chain is on him can’t open it. Bind the two flails to each other: he can’t shear that (the Break).',
      gaoler: {
        x: 1520,
        feet: FLOOR,
        spots: [1280, 1440],
        slam: { first: 135, every: 240 },
      },
      breakHit: 'bound-flails',
      layer: ['pc-12', 'pc-23', 'gl-step', 'gl-ledge'],
    },
    {
      rule: 'She faces your oldest echo and hexes it with her volley; every body has a Reflection that kills on touch. Shoot her back face in a volley wind-up, then put a Heavy Arrow into her heartglass while she reels: Resonance snaps off it now.',
      matron: {
        x: 2400,
        feet: DAIS,
        openingTicks: 90,
        firstWindup: 180,
        every: 480,
        waltz: { first: 420, every: 480 },
      },
      breakHit: 'heavy-heartglass',
      layer: ['pc-12', 'pc-23'],
    },
    {
      rule: 'All three at once. A hit on one only staggers it: strike the dial, the keyhole (flails bound) and her back face within one second of each other.',
      matron: {
        x: 1120,
        feet: DAIS,
        openingTicks: 90,
        firstWindup: 260,
        every: 480,
      },
      gaoler: {
        x: 1520,
        feet: FLOOR,
        spots: [1280, 1440],
        slam: { first: 75, every: 240 },
      },
      lagwarden: { x: 1840, feet: FLOOR, faceLeft: true },
      breakHit: 'encore',
      layer: ['p4-barrier', 'p4-dais', 'p4-step', 'p4-plinth'],
    },
  ],
  platforms: [
    block('wr-wall-w', 0, 0, 20),
    block('wr-wall-e', 2860, 0, 20),
    block('wr-floor', 20, FLOOR, 2840),
    // Screen 1: the Lagwarden's high ledge.
    ledge('lw-ledge', 200, 280, 160),
    gate('pc-12', 960),
    // Screen 2: the Gaoler's step and keyhole ledge (phase 2).
    block('gl-step', 1120, 360, 40, 80),
    ledge('gl-ledge', 1160, 280, 160),
    // Phases 2–3: the last portcullis. In phase 4 the Lagwarden's lantern
    // holds the east end; the way to the stair is open once he's gone.
    gate('pc-23', 1920),
    // Screen 3: the Matron's dais.
    block('mm-dais', 2320, DAIS, 160, 20),
    // Phase 4: a barrier at the arena's west end, her dais, and the plinth
    // behind the Gaoler (a level shot at the Lagwarden's dial).
    gate('p4-barrier', 800),
    block('p4-dais', 1040, DAIS, 160, 20),
    block('p4-step', 1580, 360, 40, 80),
    block('p4-plinth', 1620, 280, 60, 40),
  ],
  crates: [{ id: 'ic-lw', x: 360, y: 400, size: 40, material: 'iron' }],
  posts: [
    { id: 'post-lw', x: 510, y: FLOOR },
    { id: 'post-g1', x: 1200, y: FLOOR },
  ],
  // post-g2 is a ring set in the floor between the flail marks: a level
  // hook passes over it (a post's knot there bit every throw across it).
  rings: [{ id: 'post-g2', x: 1360, y: FLOOR - 2 }],
  switches: [],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  // The stair door at the gallery's east end.
  exit: {
    x: 2770,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An echo standing on the iron crate is a step to the high ledge. Strike his dial level in a wind-up; tie his lantern cuff 45° from the post in a wind-up and the stop freezes him instead.',
    'Two post ties open his keyhole for a third, free archer, before the shears. Then hook one flail and Bind it to the other: he can’t shear that.',
    'Your echo turns her and stands at the heart tile with a Heavy Arrow. Stagger her back face from the rose tile, then the Heavy goes in.',
    'Bind the flails as they land, strike her back face and his dial in the same second: an echo binds and shoots the keyhole, one shoots her back, you take the dial from the plinth.',
  ],
};

export const STAGE_146_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Stands on the iron crate: the step to the high ledge',
          actions: [
            { kind: 'runTo', x: 330 },
            { kind: 'jumpTo', x: 380 },
            { kind: 'waitUntil', tick: 245 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 320 },
        { kind: 'jumpTo', x: 440 },
        { kind: 'runTo', x: 510 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShackle', id: 'reprise-cuff', until: 'hookable' },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 420 },
        { kind: 'jumpTo', x: 381 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 545 },
        { kind: 'fire' },
        { kind: 'walk', dir: -1, ticks: 12 },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Ties flail A to post-g1',
          actions: [
            { kind: 'runTo', x: 1090 },
            { kind: 'jumpTo', x: 1200 },
            { kind: 'runTo', x: 1200 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'flail-1-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel: 'Ties flail B to the ring post-g2',
          actions: [
            { kind: 'runTo', x: 1090 },
            { kind: 'jumpTo', x: 1200 },
            { kind: 'runTo', x: 1360 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'flail-2-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 1214 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1100 },
        { kind: 'jumpTo', x: 1140 },
        { kind: 'jumpTo', x: 1250 },
        { kind: 'runTo', x: 1306 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 140 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 250 },
        { kind: 'runTo', x: 1340 },
        { kind: 'runTo', x: 1336 },
        { kind: 'waitUntil', tick: 376 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'runTo', x: 1369 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      clones: [
        {
          roleLabel:
            'Turns her east and puts a Heavy Arrow into her heartglass',
          actions: [
            { kind: 'runTo', x: 2290 },
            { kind: 'jumpTo', x: 2521 },
            { kind: 'runTo', x: 2521 },
            { kind: 'face', dir: -1 },
            { kind: 'waitUntil', tick: 180 },
            { kind: 'fire', up: true, arrow: 'heavy' },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2204 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 146 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 90 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Binds the flails as they land, then shoots the keyhole',
          actions: [
            { kind: 'runTo', x: 1010 },
            { kind: 'jumpTo', x: 1215 },
            { kind: 'waitUntil', tick: 145 },
            { kind: 'jumpTo', x: 1380 },
            { kind: 'runTo', x: 1384 },
            { kind: 'waitUntil', tick: 226 },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'tie' },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel: 'Strikes her back face from behind',
          actions: [
            // Out of the runner's way, then back to its mark late: its
            // Reflection never meets the runner's or echo 1's path.
            { kind: 'waitUntil', tick: 60 },
            { kind: 'runTo', x: 856 },
            { kind: 'waitUntil', tick: 105 },
            { kind: 'runTo', x: 909 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 193 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1010 },
        { kind: 'jumpTo', x: 1215 },
        { kind: 'jumpTo', x: 1411 },
        { kind: 'runTo', x: 1560 },
        { kind: 'jumpTo', x: 1600 },
        { kind: 'jumpTo', x: 1648 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 302 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 364 },
        { kind: 'runTo', x: 2290 },
        { kind: 'jumpTo', x: 2500 },
        { kind: 'runTo', x: 2804, maxTicks: 300 },
      ],
    },
  ],
};
