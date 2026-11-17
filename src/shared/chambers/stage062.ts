import { HOLLOW_TWIN } from '../bosses';
import { coneLamp } from '../corruption';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The ossuary floor (both phases). */
const FLOOR = 420;
/** The galleries' tops (P1) and the bone bridge. */
const HIGH = 340;

/**
 * Stage 62 · The Hollow Twin (plans/campaign/stages/stage_062.md), the
 * first corruption boss. Rules: `hollowTwin.ts`.
 *
 * The Twin hunts the nearest clean echo (you only when none is left) and
 * stomps what it can reach (feet ≤ 60 px up); it drips Stall puddles as it
 * walks. Its feet in a lit lamp's cone for 30 ticks burn it. Kneeling, its
 * ankle ring takes a hook: tie it to a post (a seal) and the crack in its
 * chest turns gold for a Stun Arrow (the Phase Break). It kneels only while
 * every lamp that burned it still shines.
 * - P1 Lamplight (2 seals): echo 1 stands on the west gallery's plate (80 px
 *   up, out of reach): lamp L lights and the Twin walks into its cone after
 *   the echo. You wait at post L, pin the ankle, hop onto the bone bridge
 *   and shoot the crack.
 * - P2 Both Sides Burn (2 seals): echo 1 stands on the west floor plate;
 *   echo 2 takes the high road (the bone bridge) to the east floor plate.
 *   The Twin follows echo 2 east, is scorched by lamp R and stomps echo 2,
 *   which stalls on its plate (lamp R stays lit, and the Twin forgets it).
 *   It turns west to echo 1 and lamp L burns it to its knees. Pin, shoot,
 *   then hop the stone echo to the exit.
 *
 * Changes from the doc:
 * - It kneels only while every lamp that burned it stays lit (P2: both),
 *   until it is pinned. Without that, you could be the bait yourself (P1:
 *   stand on the gallery plate, then walk to the post inside the 180-tick
 *   kneel; P2: hold one plate for the first burn, then sprint to the post),
 *   and the echoes weren't needed. It is also what "keeps lamp R lit"
 *   means in P2. A scorch fades at once if its lamp goes dark.
 * - Lamp pools: lamp L hangs at x 380 with a 70 px half-width, so it
 *   lights x 310–450 (the doc's table also says 330–470); the Twin burns
 *   by its feet in the pool. P1 walks 80 px/s (doc 70) so it is burned at
 *   ≈ 292 as in the doc's timeline (≈ 304) and you wait < 3 s at the post.
 * - Walls at both ends (x 0–25, 1415–1440) and the static well are
 *   decorative floor (drawn by the stage renderer).
 * - P2's runner route: the doc parks you on the bridge for ≈ 13 s. Here you
 *   take the high road with echo 2, cross screen 2 under the flinching Twin
 *   to watch the handoff from beyond its ring, then hop the stone echo and
 *   run back to post L ahead of it.
 */
export const STAGE_062: LevelDef = {
  id: 'hollow-twin',
  dayLabel: 'Lv 62 • Catacombs',
  title: 'The Hollow Twin',
  subtitle: 'It hunts your echoes. Lamplight burns it.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1440,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 27000,
  parMoves: 34,
  echoVault: true,
  corruption: true,
  teaches: ['hunts-echoes', 'rift-puddle', 'lamplight-burn', 'ankle-pin'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  // Its 512 px cells hold a ≈ 410 px figure: 176 world px is ≈ 0.43×.
  boss: {
    boss: HOLLOW_TWIN,
    x: 720,
    y: FLOOR,
    height: 176,
    faceLeft: true,
  },
  spawn: spawnOn(80, FLOOR),
  segments: [
    {
      id: 'lamplight',
      title: 'Lamplight',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
    {
      id: 'both-sides-burn',
      title: 'Both Sides Burn',
      spawn: spawnOn(80, FLOOR),
      maxClones: 2,
    },
  ],
  hollowTwin: [
    {
      rule: 'It hunts your echoes first and can’t reach anything 80 px up. Lure it into lamplight: burned, it kneels while the lamp shines. Tie its ankle to a post, then shoot the gold crack.',
      seals: 2,
      start: { x: 720, y: FLOOR },
      facing: -1,
      walkPxPerSec: 80,
      leakEveryWalkTicks: 120,
      openingTicks: 60,
      burnsToKneel: 1,
      layer: [
        'ht-gal-l',
        'ht-gal-r',
        'p-lamp-l',
        'p-lamp-r',
        'lamp-l',
        'lamp-r',
      ],
    },
    {
      rule: 'One lamp only scorches it now. Burn it with both lamps within 10 s and keep both lit until it’s pinned. A stalled echo still holds its plate, and the Twin forgets it.',
      seals: 2,
      start: { x: 720, y: FLOOR },
      facing: -1,
      walkPxPerSec: 100,
      leakEveryWalkTicks: 60,
      openingTicks: 60,
      burnsToKneel: 2,
      layer: ['p2-lamp-l', 'p2-lamp-r', 'lamp-l2', 'lamp-r2'],
    },
  ],
  platforms: [
    block('ht-wall-l', 0, 0, 25),
    block('ht-wall-r', 1415, 0, 25),
    block('ht-floor', 25, FLOOR, 1390),
    // P1: the galleries, 80 px up (out of its reach). They sink in P2.
    {
      id: 'ht-gal-l',
      x: 160,
      y: HIGH,
      width: 160,
      height: FLOOR - HIGH,
      style: 'stone',
    },
    {
      id: 'ht-gal-r',
      x: 1120,
      y: HIGH,
      width: 160,
      height: FLOOR - HIGH,
      style: 'stone',
    },
    // The high road: a one-way bone bridge the Twin walks straight through.
    ledge('ht-bone-bridge', 520, HIGH, 400),
  ],
  switches: [
    {
      id: 'p-lamp-l',
      x: 240,
      y: HIGH,
      width: 60,
      color: 'amber',
      label: 'Lamp L',
      wirePoints: [
        { x: 270, y: HIGH },
        { x: 270, y: 40 },
        { x: 380, y: 40 },
      ],
    },
    {
      id: 'p-lamp-r',
      x: 1140,
      y: HIGH,
      width: 60,
      color: 'amber',
      label: 'Lamp R',
      wirePoints: [
        { x: 1170, y: HIGH },
        { x: 1170, y: 40 },
        { x: 1060, y: 40 },
      ],
    },
    {
      id: 'p2-lamp-l',
      x: 240,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Lamp L',
      wirePoints: [
        { x: 270, y: FLOOR },
        { x: 270, y: 40 },
        { x: 380, y: 40 },
      ],
    },
    {
      id: 'p2-lamp-r',
      x: 1140,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Lamp R',
      wirePoints: [
        { x: 1170, y: FLOOR },
        { x: 1170, y: 40 },
        { x: 1060, y: 40 },
      ],
    },
  ],
  // Clarity lamps over the floor in front of each gallery: their pools are
  // x 310–450 and 990–1130, clear of the plates.
  lamps: [
    coneLamp({
      id: 'lamp-l',
      x: 380,
      y: 40,
      halfWidthAtFloor: 70,
      floorY: FLOOR,
      switchId: 'p-lamp-l',
    }),
    coneLamp({
      id: 'lamp-r',
      x: 1060,
      y: 40,
      halfWidthAtFloor: 70,
      floorY: FLOOR,
      switchId: 'p-lamp-r',
    }),
    coneLamp({
      id: 'lamp-l2',
      x: 380,
      y: 40,
      halfWidthAtFloor: 70,
      floorY: FLOOR,
      switchId: 'p2-lamp-l',
    }),
    coneLamp({
      id: 'lamp-r2',
      x: 1060,
      y: 40,
      halfWidthAtFloor: 70,
      floorY: FLOOR,
      switchId: 'p2-lamp-r',
    }),
  ],
  posts: [
    { id: 'post-l', x: 540, y: FLOOR },
    { id: 'post-r', x: 900, y: FLOOR },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The exit portal opens when the Twin is remembered.
  exit: {
    x: 1330,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'It hunts your echoes first and can’t reach anything 80 px up. An echo on a gallery plate lights the lamp and lures it into the light.',
    'Burned, it kneels. Hook the brass ring on its ankle and tie it to a post: the crack in its chest turns gold. Shoot it.',
    'It kneels only while every lamp that burned it still shines. In phase 2 let its stomp turn your first bait to stone on its plate.',
    'Grey puddles stall an echo that lingers in them. You are immune.',
  ],
};

export const STAGE_062_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Lights lamp L from the gallery, out of its reach',
          actions: [
            { kind: 'runTo', x: 110 },
            { kind: 'jumpTo', x: 270 },
            { kind: 'runTo', x: 270 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 110 },
        { kind: 'jumpTo', x: 250 },
        { kind: 'runTo', x: 540 },
        { kind: 'waitForTwin', until: 'kneel' },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'jump' },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Bait L: stands on the west plate',
          actions: [{ kind: 'runTo', x: 270 }],
        },
        {
          roleLabel:
            'Bait R: takes the high road to the east plate and is stomped to stone on it',
          actions: [
            { kind: 'runTo', x: 470 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 1170, maxTicks: 400 },
          ],
        },
      ],
      finalPlayer: [
        // The high road with echo 2, then screen 2 for the handoff.
        { kind: 'runTo', x: 450 },
        { kind: 'jumpTo', x: 580 },
        { kind: 'runTo', x: 700 },
        { kind: 'waitForSwitch', switchId: 'p2-lamp-r', maxTicks: 400 },
        { kind: 'runTo', x: 880 },
        { kind: 'waitForTwin', until: 'flinch', maxTicks: 600 },
        // Past its ring while it flinches: it stomps echo 2 on the plate.
        { kind: 'runTo', x: 1310, maxTicks: 400 },
        { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 600 },
        { kind: 'waitForTwin', until: 'seek', maxTicks: 200 },
        { kind: 'wait', ticks: 60 },
        // Over the stone echo and back west ahead of it, to post L.
        { kind: 'runTo', x: 1225 },
        { kind: 'jumpTo', x: 1100 },
        { kind: 'runTo', x: 540, maxTicks: 400 },
        { kind: 'waitForTwin', until: 'kneel', maxTicks: 900 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'jump' },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
        { kind: 'runTo', x: 1100, maxTicks: 400 },
        { kind: 'jumpTo', x: 1240 },
        { kind: 'runTo', x: 1330, maxTicks: 400 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
