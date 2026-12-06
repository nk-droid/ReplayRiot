import { HOURGLASS_LEECH } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The vault floor (every phase). */
const FLOOR = 760;
/** The galleries either side of the Great Hourglass. */
const GALLERY = 440;

/**
 * Stage 58 · The Hourglass Leech (plans/campaign/stages/stage_058.md), the
 * Shattered Hourglass Vault's finale. Rules: `hourglassLeech.ts`.
 *
 * Every drink lurches every body with a recording, which is each live echo
 * and you: for 60 ticks the world (plates, bridges, arrows, chains, the
 * Leech) stands still while those bodies play on. You are always recording,
 * so you lurch too, and what you see while recording is what your echo does
 * in replay. A spent echo (its recording over) is drained to sand at the
 * drink. Its sac swells a gulp per body it drank from.
 * - P1 Thirst (2 seals): echo 1 holds plate PB (the stair's top flight, the
 *   bridge) and keeps recording through the drink at 240, so it drinks two
 *   gulps (echo 1 and you). You climb over the bridge onto the gallery and
 *   burst both gulps with level shots.
 * - P2 Muzzle (3 seals): echo 1 holds plate PS (the east stair's top step)
 *   through the drink at 120 (three gulps); echo 2 climbs to R-E. You climb
 *   and burst a gulp (one seal; the rest fade, no stagger). At the next
 *   telegraph the sucker stretches toward echo 2 (the nearest body); it
 *   hooks the ring and ties it at R-E: the drink is off and it chokes, sac
 *   open (it has drunk); you shoot it (Phase Break, two seals).
 * - P3 Overflow (2 seals): echo 1 stands on the west gallery on the mouth's
 *   45° line, so the sucker's ring stops on that line: a 45° hook, tied at
 *   GW, muzzles the drink at 360. Echo 2 fires 45° from the gallery's end,
 *   and you, up on the gantry, fire level within 30 ticks: a coordinated
 *   strike. Then down to the vault door.
 *
 * Changes to the doc (the owner's rules, physics and cheese):
 * - The lurch is the same for you as for an echo (the doc made only echoes
 *   lurch, so a hook had to be recorded "1 s late"). It freezes the world
 *   instead of skipping an echo ahead, and no hook is recorded late.
 * - Gulps: one per body drunk; a bloat hit bursts one (a seal), and it only
 *   staggers when the sac is emptied. P1 is one drink and two gulps (doc:
 *   two drinks), so echo 1 records ≈ 4 s, not 18 s of standing.
 * - Drinks: P1 first at 240; P2 at 120 then every 180 (doc 480/960): with
 *   the doc's times every body stood 6–8 s. P3 keeps 360.
 * - West stair: steps at 695 and 630 (doc 680/600) and the top flight at
 *   535 is the P1 bridge (doc: a gallery-end bridge, which no shot needed).
 *   From an echo's head on the 630 step a jump-shot tops out at hand 467,
 *   under the sac. A buttress under the gallery's end stops 45° floor
 *   shots (one from x ≈ 543 slipped past the gallery's end into the sac).
 * - P2: plate PS holds the east top step (doc: timer switch T-E, which
 *   every body presses for itself: no echo job). R-E is a floor ring at
 *   x 1330 (doc 1180): the sucker reaches for the nearest body, so the
 *   muzzler stands farthest out and nearest at once. No bait echo.
 * - P3 is all on the west side: both stairs are walls from the inside, so
 *   nobody reaches the east gallery from the west spawn (doc: echo 2 via
 *   the crawlway). No haul rings (Chain I can't reach a 250-px ring 45°
 *   from the gallery): a ledge and a one-way gantry W (250) stand over the
 *   west gallery, extended to x 800. The Leech sits on the top bulb (the
 *   frame is open glass y 100–360) and GW is a gallery floor ring. The
 *   archers wait back until the telegraph has picked echo 1.
 */
export const STAGE_058: LevelDef = {
  id: 'hourglass-leech',
  dayLabel: 'Lv 58 • Hourglass Vault',
  title: 'The Hourglass Leech',
  subtitle: 'It drinks your echoes’ time.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  width: 1920,
  height: 810,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 50000,
  parMoves: 48,
  // No skin: the doc's cyber-cat is a starter skin every player owns.
  rewardRelicId: 'time-shard',
  echoVault: false,
  teaches: ['recording-drain', 'lurch', 'sucker-muzzle'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  // Its 512 px cells hold a ~440 px figure: 200 world px is ≈ 0.45×.
  boss: {
    boss: HOURGLASS_LEECH,
    x: 830,
    y: 470,
    height: 200,
    faceLeft: true,
  },
  spawn: spawnOn(60, FLOOR),
  segments: [
    { id: 'thirst', title: 'Thirst', spawn: spawnOn(60, FLOOR), maxClones: 2 },
    {
      id: 'muzzle',
      title: 'Muzzle',
      spawn: spawnOn(1860, FLOOR),
      maxClones: 2,
    },
    {
      id: 'overflow',
      title: 'Overflow',
      spawn: spawnOn(60, FLOOR),
      maxClones: 2,
    },
  ],
  leech: [
    {
      rule: 'It drinks a second from every recording: the world stands still while you and your echoes lurch on, and a spent echo turns to sand. Its sac swells a gulp for each body it drank from: burst them.',
      seals: 2,
      phaseBreak: 'arrow',
      feet: { x: 800, y: 520 },
      facing: -1,
      mouth: { x: 790, y: 400 },
      sac: { x: 830, y: 430 },
      hide: { x: 800, y: 330, w: 60, h: 70 },
      firstDrink: 240,
      drinkEvery: 480,
      bloats: true,
      layer: ['hl-bridge', 'p-bridge', 'hl-step-e3'],
    },
    {
      rule: 'Its sucker reaches for the nearest body. Hook its brass ring while it stretches out and tie it to a ring: the drink is off and it chokes, its sac open, if it has drunk this phase. Whoever holds that chain can’t shoot it.',
      seals: 3,
      phaseBreak: 'muzzled',
      feet: { x: 1120, y: 520 },
      facing: 1,
      mouth: { x: 1130, y: 400 },
      sac: { x: 1090, y: 430 },
      hide: { x: 1060, y: 330, w: 60, h: 70 },
      firstDrink: 120,
      drinkEvery: 180,
      bloats: true,
      layer: ['hl-step-w3', 'hl-step-e', 'p-step', 'r-e'],
    },
    {
      rule: 'Too full to swell: its sac opens only while it is muzzled. Muzzle the drink, then strike with two arrows at once.',
      seals: 2,
      phaseBreak: 'coordinated',
      feet: { x: 960, y: 300 },
      facing: -1,
      mouth: { x: 900, y: 200 },
      sac: { x: 960, y: 230 },
      hide: { x: 890, y: 110, w: 140, h: 60 },
      firstDrink: 360,
      drinkEvery: 360,
      bloats: false,
      layer: ['hl-step-w3', 'hl-step-e3', 'hl-ledge-w', 'hl-gantry-w', 'gw'],
    },
  ],
  platforms: [
    block('hl-floor', 25, FLOOR, 1870, 50),
    // The Great Hourglass: its top disc, then open glass (the top bulb),
    // then its waist and lower bulb down to the crawlway (60 px under it).
    block('hl-frame-top', 860, 60, 200, 40),
    block('hl-frame', 860, 360, 200, 340),
    // West stair and gallery. P1: the top flight is the bridge on PB.
    block('hl-step-w1', 185, 695, 80, 65),
    block('hl-step-w2', 265, 630, 80, 130),
    {
      id: 'hl-bridge',
      x: 345,
      y: 535,
      width: 110,
      height: 24,
      style: 'bridge',
      controlledBySwitchId: 'p-bridge',
      behavior: 'extend',
    },
    {
      id: 'hl-step-w3',
      x: 345,
      y: 535,
      width: 110,
      height: 24,
      style: 'stone',
    },
    block('hl-gallery-w', 455, GALLERY, 345, 24),
    // Its buttress: no 45° shot from the floor reaches the P1 sac past it.
    block('hl-buttress-w', 760, GALLERY + 24, 40, FLOOR - GALLERY - 24),
    // P3: a ledge and a one-way gantry over the west gallery.
    {
      id: 'hl-ledge-w',
      x: 500,
      y: 345,
      width: 100,
      height: 24,
      style: 'ledge',
    },
    {
      id: 'hl-gantry-w',
      x: 620,
      y: 250,
      width: 160,
      height: 24,
      style: 'ledge',
    },
    // East gallery and stair. P2: the top step stands on plate PS.
    block('hl-gallery-e', 1160, GALLERY, 335, 24),
    {
      id: 'hl-step-e',
      x: 1495,
      y: 520,
      width: 80,
      height: 24,
      style: 'bridge',
      controlledBySwitchId: 'p-step',
      behavior: 'extend',
    },
    {
      id: 'hl-step-e3',
      x: 1495,
      y: 520,
      width: 80,
      height: 24,
      style: 'stone',
    },
    block('hl-step-e2', 1575, 600, 80, 160),
    block('hl-step-e1', 1655, 680, 80, 80),
  ],
  switches: [
    {
      id: 'p-bridge',
      x: 560,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Bridge',
      wirePoints: [
        { x: 600, y: FLOOR },
        { x: 600, y: 600 },
        { x: 400, y: 600 },
        { x: 400, y: 559 },
      ],
    },
    {
      id: 'p-step',
      x: 1770,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Step',
      wirePoints: [
        { x: 1800, y: FLOOR },
        { x: 1800, y: 640 },
        { x: 1535, y: 640 },
        { x: 1535, y: 544 },
      ],
    },
  ],
  // Tie rings set in the gallery floors (17 px under the hand line: hooks
  // pass over them, ties reach them).
  rings: [
    { id: 'r-e', x: 1330, y: GALLERY - 2 },
    { id: 'gw', x: 690, y: GALLERY - 2 },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The vault door: it opens when the Hourglass shatters.
  exit: {
    x: 80,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Every drink freezes the world for a second while you and your echoes move on. An echo whose recording has ended is drained to sand: keep it recording through the drink.',
    'Its sac swells one gulp for every body it drank from. Each arrow bursts one.',
    'The sucker reaches for whoever is nearest. Hook its ring once it’s out and tie it to a ring before the drink.',
    'Whoever’s chain is on the sucker can’t shoot it. P3 wants two arrows within half a second.',
  ],
};

export const STAGE_058_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel:
            'Holds the bridge plate and keeps recording through the drink',
          actions: [
            { kind: 'runTo', x: 160 },
            { kind: 'jumpTo', x: 225 },
            { kind: 'jumpTo', x: 305 },
            { kind: 'runTo', x: 600 },
            { kind: 'waitForLeech', until: 'lurch' },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 160 },
        { kind: 'jumpTo', x: 225 },
        { kind: 'jumpTo', x: 305 },
        { kind: 'waitForSwitch', switchId: 'p-bridge' },
        { kind: 'jumpTo', x: 400 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'runTo', x: 720 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForLeech', until: 'bloated' },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Holds the step plate through the first drink',
          actions: [
            { kind: 'runTo', x: 1800 },
            { kind: 'waitForLeech', until: 'lurch' },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel: 'Climbs to R-E and muzzles the sucker that reaches for it',
          actions: [
            { kind: 'runTo', x: 1760 },
            { kind: 'jumpTo', x: 1695 },
            { kind: 'jumpTo', x: 1615 },
            { kind: 'jumpTo', x: 1535 },
            { kind: 'jumpTo', x: 1460 },
            { kind: 'runTo', x: 1330 },
            { kind: 'face', dir: -1 },
            { kind: 'waitForShackle', id: 'sucker-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1760 },
        { kind: 'jumpTo', x: 1695 },
        { kind: 'jumpTo', x: 1615 },
        { kind: 'jumpTo', x: 1535 },
        { kind: 'jumpTo', x: 1460 },
        { kind: 'runTo', x: 1420 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForLeech', until: 'bloated' },
        { kind: 'fire' },
        { kind: 'waitForLeech', until: 'muzzled' },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Stands on its mouth’s 45° line and muzzles it at GW',
          actions: [
            { kind: 'runTo', x: 160 },
            { kind: 'jumpTo', x: 225 },
            { kind: 'jumpTo', x: 305 },
            { kind: 'jumpTo', x: 400 },
            { kind: 'jumpTo', x: 500 },
            { kind: 'runTo', x: 679 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForShackle', id: 'sucker-ring', until: 'hookable' },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 4 },
          ],
        },
        {
          roleLabel:
            'Fires the first half of the strike, 45° from the gallery’s end',
          actions: [
            { kind: 'runTo', x: 160 },
            { kind: 'jumpTo', x: 225 },
            { kind: 'jumpTo', x: 305 },
            { kind: 'jumpTo', x: 400 },
            { kind: 'jumpTo', x: 500 },
            { kind: 'runTo', x: 590 },
            { kind: 'waitForLeech', until: 'telegraph' },
            { kind: 'runTo', x: 769 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForLeech', until: 'muzzled' },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 4 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 160 },
        { kind: 'jumpTo', x: 225 },
        { kind: 'jumpTo', x: 305 },
        { kind: 'jumpTo', x: 400 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'waitForLeech', until: 'muzzled' },
        { kind: 'jumpTo', x: 680 },
        { kind: 'runTo', x: 740 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForLeech', until: 'staggered' },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
        { kind: 'runTo', x: 520, maxTicks: 200 },
        { kind: 'runTo', x: 440, maxTicks: 200 },
        { kind: 'runTo', x: 80, maxTicks: 400 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
