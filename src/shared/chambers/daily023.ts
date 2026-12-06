import type { LevelDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The vault door's lintel, where every plate's wire ends. */
const DOOR = { x: 974, y: 354 };

/** A plate whose wire climbs to `wireY` and runs to the vault door. */
const plate = (
  id: string,
  x: number,
  width: number,
  color: 'amber' | 'cyan',
  label: string,
  wireY: number,
  weight?: number
): SwitchDef => ({
  id,
  x,
  y: 440,
  width,
  color,
  label,
  ...(weight ? { weight } : {}),
  wirePoints: [
    { x: x + width / 2, y: 440 },
    { x: x + width / 2, y: wireY },
    { x: DOOR.x, y: wireY },
    DOOR,
  ],
});

/**
 * Daily 23 · Rook Toppler (plans/daily/challenges/daily_023.md), Week 4
 * day 2. Two iron rooks march out of the vault hall in mirror, each toward
 * the crate that half-weighs its side of the door. Topple each onto its
 * heavy plate (two bodies) before it shoves its crate into the trench, and
 * reach the door while both lie down.
 *
 * - Echo 1 crosses the west blast wall to brace BL and hooks rook L's back
 *   ring blind as it walks onto HL: the chain parks it there.
 * - Echo 2 crosses the east wall, stuns rook R in the back at once, and
 *   stuns it again only after the 2 s wary grace (a second arrow sooner is
 *   half as long). That puts rook R 2 s behind its twin. It hooks rook R
 *   while the second stun holds, so the park starts only when it wakes.
 * - You join echo 1's pull (rook L topples onto HL), sprint over both walls
 *   to brace BR, join echo 2's pull (rook R topples onto HR) and get into
 *   the door before rook L stands up.
 *
 * Changes from the doc:
 * - Blast walls (80 px stone, x 780 and 1120) close each rook's bay to
 *   arrows and hooks from the centre. In the doc's open hall one echo did
 *   both pulls with you: a stun fired on the sprint east landed while rook
 *   R was still over HR, so echo 2 wasn't needed. Now only an actor in the
 *   east bay can delay rook R, and nobody can be in both bays in time.
 *   Echo 2 fires its first stun from the east bay (doc: from the spawn).
 * - Rook positions are centres (the engine's rook is 48 px wide): 580 and
 *   1340, mirror images about x 960 (doc: left edges 560 / 1320).
 * - The engine counts a fallen rook on a plate by its block's centre with
 *   no ±8 px slack, so each window is 80 px (rook L's centre 320–399, rook
 *   R's 1520–1599), 1.3 s each, not the doc's 2.3 s.
 * - Rule hooks added in `rooks.ts` for this daily: `wary` (diminishing
 *   back-stuns, the sentinel rule) and `pushesCrates` (the rook shoves a
 *   crate ahead and off a floor's edge). Both are opt-in per rook.
 * - Measured 7.9 s (doc ≈ 7.4 s); the door closes 0.57 s behind you
 *   (doc 0.46 s).
 */
export const DAILY_023: LevelDef = {
  id: 'daily-023-rook-toppler',
  dayLabel: 'Daily 17 • Hunting Season',
  title: 'Rook Toppler',
  subtitle: 'Two clocks march in mirror. Make one of them late.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 9000,
  parMoves: 14,
  echoVault: false,
  quiver: { stun: 2, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(960, 440),
  platforms: [
    block('rt-wall-l', 0, 0, 40),
    block('rt-ledge-l', 40, 440, 40),
    // Trench L is the gap x 80–160; trench R is x 1760–1840.
    block('rt-floor', 160, 440, 1600),
    block('rt-ledge-r', 1840, 440, 40),
    block('rt-wall-r', 1880, 0, 40),
    // The blast walls: no arrow or hook crosses from the centre.
    block('rt-blast-w', 780, 360, 20, 80),
    block('rt-blast-e', 1120, 360, 20, 80),
  ],
  switches: [
    plate('cpl', 200, 40, 'cyan', 'Crate', 200),
    plate('hl', 320, 120, 'amber', 'Rook', 230, 2),
    plate('hr', 1480, 120, 'amber', 'Rook', 230, 2),
    plate('cpr', 1680, 40, 'cyan', 'Crate', 200),
  ],
  braces: [
    { id: 'bl', x: 600, y: 440, width: 80 },
    { id: 'br', x: 1240, y: 440, width: 80 },
  ],
  rooks: [
    {
      id: 'rook-l',
      x: 580,
      y: 440,
      dir: -1,
      speed: 60,
      wary: true,
      pushesCrates: true,
    },
    {
      id: 'rook-r',
      x: 1340,
      y: 440,
      dir: 1,
      speed: 60,
      wary: true,
      pushesCrates: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'cl', x: 200, y: 400, size: 40 },
    { id: 'cr', x: 1680, y: 400, size: 40 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 974,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['hl', 'hr', 'cpl', 'cpr'],
    requiresKey: false,
  },
  hints: [
    'One chain only parks a rook. Two reeling from behind topple it, and it falls toward the pull.',
    'Both rooks reach their plates together, and you can’t be in both bays. Make the east rook late.',
    'An arrow in a rook’s back stops it 1 s. One sooner than 2 s after it wakes barely does.',
  ],
};

export const DAILY_023_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Parks rook L over HL from brace BL',
      actions: [
        { kind: 'runTo', x: 890 },
        { kind: 'jumpTo', x: 676 },
        { kind: 'face', dir: -1 },
        // The hook bites at its centre ≈ 398: it falls across x 360–440.
        { kind: 'waitForRook', id: 'rook-l', x: 411, dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 22 },
        { kind: 'chain', action: 'release' },
      ],
    },
    {
      roleLabel: 'Stuns rook R twice, 2 s apart, and parks it over HR',
      actions: [
        { kind: 'runTo', x: 1030 },
        { kind: 'jumpTo', x: 1180 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1284 },
        { kind: 'face', dir: 1 },
        // Woke at 149: an arrow landing after tick 269 is a full stun.
        { kind: 'waitUntil', tick: 268 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 325 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 58 },
        { kind: 'chain', action: 'release' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 890 },
    { kind: 'jumpTo', x: 682 },
    { kind: 'face', dir: -1 },
    { kind: 'waitForRook', id: 'rook-l', x: 410, dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 15 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 880 },
    { kind: 'runTo', x: 1050 },
    { kind: 'jumpTo', x: 1280 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 15 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 1230 },
    { kind: 'jumpTo', x: 1000 },
    { kind: 'runTo', x: 990 },
  ],
};
