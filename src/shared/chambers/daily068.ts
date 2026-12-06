import type { LevelDef, PlatformDef } from '../levels';
import type { MirrorDef } from '../mirrors';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { rayLaser, type PrismDef } from '../prisms';
import { spawnOn } from './build';

/** The walkway's top (runner only), the gallery floor's and the fuse ledge's. */
const WALK = 240;
const GALLERY = 480;
const LB_TOP = 360;
/** Where the ceiling beam runs, and the beam channel inside the ducts. */
const CEIL = 80;
const DUCT = 300;
/** The curtains' x (each crosses the walkway through a grated slot). */
const C1 = 440;
const C2 = 760;
const C3 = 1160;
const C4 = 1520;
const C5 = 1760;
/** The fuse ledge's west face. */
const LB_X = 1760;
/** The spawn pad's west end: behind it the well drops to the gallery. */
const PAD = 64;

/** Smooth geode crystal: no Anchor Arrow embeds in it. */
const crystal = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'crystal',
});

/** Now glass: only the live runner stands on it; beams and arrows pass. */
const nowGlass = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: WALK,
  width,
  height: 20,
  style: 'stone',
  solidFor: 'runner',
});

/** A grated walkway slot a curtain falls through (8 px of now glass). */
const slot = (id: string, x: number): PlatformDef => nowGlass(id, x - 4, 8);

/**
 * A sealed crystal beside D1's line, 40 px down it from P1 and `off` px
 * NE (+) or SW (−) of it: too far for the beam to enter (18 px), close
 * enough that every arrow flying up the line toward P1 crosses one.
 */
const sheath = (id: string, off: number): PrismDef => ({
  id,
  x: C2 + 40 + off,
  y: CEIL + 40 - off,
  angle: 45,
  hookable: false,
  sealed: true,
});

/** A 40 px mirror block centred on (cx, cy). */
const mirror = (
  id: string,
  cx: number,
  cy: number,
  angle: 45 | 135
): MirrorDef => ({ id, x: cx - 20, y: cy - 20, angle });

/**
 * Daily 68 · Kaleidoscope (plans/daily/challenges/daily_068.md), Week 10
 * day 5. One red ray, folded by seven brass mirrors and two prisms, crosses
 * the walkway five times (C1–C5). The walkway is now glass wherever an echo
 * could step onto it, so echoes live in the crystal gallery below, where no
 * beam reaches. A beam that shatters an echo goes dark everywhere for 2 s,
 * so the echoes are fuses: turn a prism and swing the beam into one. A turn
 * deletes every curtain after the prism.
 *
 * - Echo 1 steps off the back of the spawn pad into the gallery, walks to
 *   the fuse ledge LB's face and stands as a step until echo 2 has climbed
 *   it (9 s), then walks back to x 1130, where P1's turned beam D1 will
 *   reach the gallery floor.
 * - Echo 2 drops the same way, jumps onto echo 1's head, onto LB, faces west
 *   and fires 45° up at P2 (9.6 s). P2 turns to SE and its new beam D2 comes
 *   straight back down the arrow's line into echo 2: blackout 1 (10.2 s).
 * - You wait west of C1, cross it on the flash and stop at x 606: from x
 *   574–636 a 45° shot reaches P1 from the west, off D1's line. After the
 *   relight, fire: P1 turns (deleting C3, C4 and D2) and D1 swings into echo
 *   1: blackout 2 (12.8 s). Run on the release, past C2 and D1's glass
 *   crossing with 0.9 s to spare, and walk to the exit, which stood inside
 *   the cage behind C3. 929 ticks (15.5 s).
 *
 * Changes from the doc:
 * - You record as the live runner, and now glass holds you: the doc's echoes
 *   "step off the pad and drop", but your recording stays on the walkway
 *   and dies at C1, so its echo fell at once and snagged into Stall 1.4 s
 *   in. The spawn pad is x 64–124 (doc 40–100) with a well behind it down
 *   to the gallery: step back off the pad and you and your echo drop
 *   together. An echo recorded on the walkway still falls through the
 *   glass (the doc's failure 1).
 * - LB is 120 px over the gallery floor (doc: an 80 px hop) and solid
 *   crystal down to it, so only an echo standing on an older echo reaches
 *   it, and the echoes' roles are no longer interchangeable. On the doc's
 *   ledge both echoes stood on D2's line: the second shattered as the first
 *   blackout ended, 240 dark ticks in a row, and you walked C1, C2 and C3
 *   without P1 ever turning (824 ticks, tested). LB's face is 14 px west of
 *   D2's lowest reachable point, so no floor jump touches the beam.
 * - Two sealed crystals, the sheaths, hang either side of D1's line 18 px
 *   off it at (813, 107) and (787, 133): the beam passes between them, and
 *   every arrow climbing up the line toward P1 snaps on one (swept from the
 *   walkway and the gallery, standing and jumping). Without them an echo
 *   in the gallery turned P1 first (the doc's failure 2) and two echoes on
 *   D1 chained their blackouts: C1, C2 and D1 in 240 ticks (628 ticks,
 *   tested). You could also cross C1 and C2 in blackout 1, fire at P1 from
 *   between C2 and C3 and run east off D1 during the arrow's flight, so
 *   echo 1 was only a step (863 ticks). One sealed crystal on D1 let
 *   arrows clip its corner. The doc's trap is now a dead end: from east of
 *   C2 there is no shot at P1.
 * - Neither prism has a collar (doc: P1's brass collar). A reel turns a
 *   prism toward the reeler, so from x 606 it swings P1 to NE (the doc says
 *   SE); from x 930, just east of D1, it turned P1 to SE and echo 1 was only
 *   a step again (889 ticks).
 * - Every surface is smooth crystal, so no Anchor Arrow embeds: an anchor
 *   in the walkway's underside let echo 1 reel up into D2 after its step
 *   job, a second D2 blackout for C3 (844 ticks, tested on stone).
 * - The spawn pad has a crystal hood (y 100–130): from echo 1's head on the
 *   pad, echo 2 jumped into the emitter's beam at y 80 and shorted the ray
 *   with no prism turned (719 ticks).
 * - The order of the turns is forced, not chosen: only you can turn P1, and
 *   only from beyond C1. The doc's failure 2 can't happen.
 * - The mirror faces are set to make the doc's route (M1, M2, M4, M5, M7
 *   "\", M3 and M6 "/"). Each duct is two crystal slabs with a 4 px channel
 *   for the beam; each curtain falls through an 8 px slot of now glass in
 *   the walkway; C5 ends on the walkway's crystal (doc: a sink under it).
 * - The relight flicker the doc proposes already exists in the ray
 *   renderer: the dark path flickers for the last 30 ticks of a short while
 *   the breaker ring drains on the emitter.
 * - Left out: the Hourglass Grain reward, the daily fields (`dailyNumber`,
 *   `riftKit`, `weeklySet`; the kit is set by hand), the ghost pointer on a
 *   prism you aim at and the Paradox Lens countdown.
 */
export const DAILY_068: LevelDef = {
  id: 'daily-068-kaleidoscope',
  dayLabel: 'Daily 45 • Hall of Glass',
  title: 'Kaleidoscope',
  subtitle: 'Swing the beam into your echo.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 22000,
  parMoves: 30,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
    showArc: true,
  },
  spawn: spawnOn(PAD + 16, WALK),
  platforms: [
    // The walkway: the spawn pad, now glass, crystal, a grated slot at
    // each curtain, and now glass where D1 and D2 cross it.
    crystal('kl-pad', PAD, WALK, 60, 20),
    nowGlass('kl-ng1', PAD + 60, C1 - 4 - (PAD + 60)),
    slot('kl-s1', C1),
    crystal('kl-wa', C1 + 4, WALK, C2 - 4 - (C1 + 4), 20),
    slot('kl-s2', C2),
    crystal('kl-wa2', C2 + 4, WALK, 860 - (C2 + 4), 20),
    nowGlass('kl-ng2', 860, 120),
    crystal('kl-wb', 980, WALK, C3 - 4 - 980, 20),
    slot('kl-s3', C3),
    crystal('kl-wb2', C3 + 4, WALK, C4 - 4 - (C3 + 4), 20),
    slot('kl-s4', C4),
    crystal('kl-wb3', C4 + 4, WALK, 1640 - (C4 + 4), 20),
    nowGlass('kl-ng3', 1640, 80),
    crystal('kl-wc', 1720, WALK, 200, 20),
    // The emitter's hood over the spawn pad.
    crystal('kl-hood', 0, 100, 190, 30),
    // The sealed ducts under the walkway: crystal above and below the beam.
    crystal('kl-d1t', C1 + 20, 280, C2 - C1 - 40, 18),
    crystal('kl-d1b', C1 + 20, DUCT + 2, C2 - C1 - 40, 18),
    crystal('kl-d2t', C3 + 20, 280, C4 - C3 - 40, 18),
    crystal('kl-d2b', C3 + 20, DUCT + 2, C4 - C3 - 40, 18),
    // The lower gallery and the fuse ledge LB (solid to the floor).
    crystal('kl-gallery', 0, GALLERY, 1920, 60),
    crystal('kl-lb', LB_X, LB_TOP, 1920 - LB_X, GALLERY - LB_TOP),
  ],
  switches: [],
  lasers: [rayLaser('kal', 20, CEIL, 0)],
  mirrors: [
    mirror('m1', C1, CEIL, 135),
    mirror('m2', C1, DUCT, 135),
    mirror('m3', C2, DUCT, 45),
    mirror('m4', C3, CEIL, 135),
    mirror('m5', C3, DUCT, 135),
    mirror('m6', C4, DUCT, 45),
    mirror('m7', C5, CEIL, 135),
  ],
  prisms: [
    { id: 'p1', x: C2, y: CEIL, angle: 0, hookable: false },
    { id: 'p2', x: C4, y: CEIL, angle: 0, hookable: false },
    // The sheaths: sealed crystals either side of D1's line, 18 px off it,
    // so the beam passes between them and every arrow climbing toward P1
    // from the SE snaps on one.
    sheath('sh-a', 13),
    sheath('sh-b', -13),
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1360,
    y: WALK,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Step back off the spawn pad to record in the gallery. The walkway’s glass holds only you: an echo recorded up there falls through.',
    'A beam that shatters an echo goes dark everywhere for 2 s. A turned prism sends its new beam straight back down the arrow’s line.',
    'Only an echo standing on an older echo reaches the fuse ledge. A turned prism deletes every beam after it.',
    'Between the beam’s first two crossings, a 45° shot reaches the first prism without standing in its new beam. Run on the release.',
  ],
};

/** Step back off the spawn pad: you and your echo drop into the gallery. */
const backOff: WaypointAction = { kind: 'runTo', x: 46, maxTicks: 120 };

export const DAILY_068_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The step, then fuse D1 in the gallery',
      actions: [
        backOff,
        { kind: 'runTo', x: 1744, maxTicks: 600 },
        { kind: 'waitUntil', tick: 540 },
        { kind: 'runTo', x: 1130, maxTicks: 300 },
      ],
    },
    {
      roleLabel: 'Climbs onto LB, turns P2 and takes D2',
      actions: [
        backOff,
        { kind: 'runTo', x: 1700, maxTicks: 600 },
        { kind: 'jumpTo', x: 1744 },
        { kind: 'jumpTo', x: 1790 },
        { kind: 'runTo', x: 1774 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 418 },
    { kind: 'waitForLaser', laserId: 'kal', on: false, maxTicks: 900 },
    { kind: 'runTo', x: 620 },
    { kind: 'waitForLaser', laserId: 'kal', on: true, maxTicks: 200 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1360, maxTicks: 400 },
  ],
};
