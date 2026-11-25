import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 31 · Mirror Maze (plans/daily/challenges/daily_031.md), Week 5 day 3.
 * Two halls facing each other across x 960. The east hall is one cyan
 * Mirror field from the threshold (x 948) to the wall, so any clean echo
 * that walks in turns Mirror within a second and its lefts become rights.
 * Both plates are over there: PF1 high on LL′, PF2 on the floor. The exit is
 * at the far end of the west hall, PF2's reflection.
 *
 * - Echo 1 steps onto the threshold (centre 960) and stands until its ring
 *   fills (fracture 78). Then it's rehearsed walking WEST: a jump over the
 *   glyph of the east-only pit RP straight onto ledge A, a wait at A's end
 *   for the east-only beam RL (glyph x 600) to go dark, up B and LL to its
 *   west end. Mirrored, it jumps RP onto A′, crosses RL dark, climbs B′ and
 *   LL′ and stands on PF1 (302).
 * - Echo 2 steps onto the threshold as echo 1 leaves it (fracture 162) and
 *   is rehearsed walking the west floor: a flat jump over RP's glyph (under
 *   A, not onto it), RL's glyph dark, pit P1, the west-only spikes LS, to
 *   the exit. Mirrored, it stops on PF2 (455).
 * - You walk the west hall (P1, LS) into the exit as PF2 goes down (455,
 *   7.6 s).
 *
 * Changes from the doc:
 * - The ladder is A 600–720 (y 360), B 440–540 (y 280, over pit P1) and LL
 *   80–340 (y 200) with their reflections; the doc's B (280–400) was 200 px
 *   from A, past the ~150 px an 80 px climb can reach, and its LL 120 px
 *   from B. PF1 sits on LL′'s east end (1760–1840).
 * - RL is a full-height beam (doc y 300–440): jumped from A′ the doc's beam
 *   could be cleared over the top.
 * - The field's west edge is x 948 (doc 940), so an echo that stops as its
 *   ring appears is already within ~12 px of the axis. With the scripted
 *   moves echo 1 still clears from axis 952 to 972, echo 2 from 948 to 964.
 * - Its node is shielded (the doc doesn't say). Unshielded, one 45° stun
 *   arrow at it darkened the hall 4 s and two clean echoes simply walked to both
 *   plates, no Mirror at all (tested, 7 s).
 * - You start by the threshold (doc x 320 by the exit, with ~10 s to wait).
 *   The exit's centre is x 74, so it spans the doc's 40–108.
 * - The reflection glyphs are drawn (`reflectionGlyphs`, display only): a
 *   pit outline for RP, a beam line for RL lit in time with it, hatching
 *   over LS. The camera looks ahead of a runner facing west, so RL itself
 *   is never on screen while you record its crossing.
 * - Left out: the silver threshold line and arch, the Hourglass Grain
 *   reward.
 */
export const DAILY_031: LevelDef = {
  id: 'daily-031-mirror-maze',
  dayLabel: 'Daily 31 • Static Bloom',
  title: 'Mirror Maze',
  subtitle: 'Walk the hall you can see; your reflection walks the other.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 11000,
  parMoves: 26,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(860, 440),
  platforms: [
    block('mm-wall-w', 0, 0, 40),
    block('mm-floor-w', 40, 440, 400),
    // Pit P1 (440–520) in the west, the threshold floor, then the east-only
    // pit RP (1080–1160) and P1's twin P1′ (1400–1480).
    block('mm-floor-mid', 520, 440, 560),
    block('mm-floor-e1', 1160, 440, 240),
    block('mm-floor-e2', 1480, 440, 400),
    block('mm-wall-e', 1880, 0, 40),
    // The west ladder and its reflection about x 960.
    ledge('mm-a', 600, 360, 120),
    ledge('mm-b', 440, 280, 100),
    ledge('mm-ll', 80, 200, 260),
    ledge('mm-a2', 1200, 360, 120),
    ledge('mm-b2', 1380, 280, 100),
    ledge('mm-ll2', 1580, 200, 260),
  ],
  switches: [
    {
      id: 'pf1',
      x: 1760,
      y: 200,
      width: 80,
      color: 'cyan',
      label: 'PF1',
      wirePoints: [
        { x: 1800, y: 204 },
        { x: 1800, y: 214 },
        { x: 1576, y: 214 },
        { x: 1576, y: 8 },
        { x: 74, y: 8 },
        { x: 74, y: 354 },
      ],
    },
    {
      id: 'pf2',
      x: 1812,
      y: 440,
      width: 68,
      color: 'cyan',
      label: 'PF2',
      wirePoints: [
        { x: 1846, y: 444 },
        { x: 1846, y: 500 },
        { x: 74, y: 500 },
        { x: 74, y: 444 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fm',
      rect: { x: 948, y: 0, w: 932, h: 540 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 960, y: 40 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  reflectionGlyphs: [
    { id: 'g-rp', kind: 'pit', x: 760, y: 440, width: 80 },
    { id: 'g-rl', kind: 'beam', x: 600, y: 440, width: 0, height: 440, laserId: 'rl' },
    { id: 'g-ls', kind: 'safe', x: 200, y: 440, width: 40 },
  ],
  lasers: [
    // East-only beam RL (its reflection, x 600, is bare in the west).
    {
      id: 'rl',
      x1: 1320,
      y1: 0,
      x2: 1320,
      y2: 440,
      controlledBySwitchIds: [],
      pulse: { onTicks: 60, offTicks: 60, offsetTicks: 0 },
    },
  ],
  // West-only spikes LS (their reflection, x 1680–1720, is plain floor).
  spikes: [{ id: 'ls', x: 200, y: 440, width: 40, orientation: 'up' }],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 74,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pf1', 'pf2'],
    requiresKey: false,
  },
  hints: [
    'The whole east hall is mirror static. Break on the threshold, then walk west: your reflection walks east.',
    'Cyan glyphs mark the east hall: jump its pit and cross its beam dark, even on bare west floor.',
    'The recording has to live through the west hall too: jump the west spikes.',
  ],
};

/** Onto the threshold (centre 960.2) to stand while the ring fills. */
const toThreshold: WaypointAction[] = [{ kind: 'walk', dir: 1, ticks: 22 }];

export const DAILY_031_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'High mirror: walks west to LL, its reflection holds PF1',
      actions: [
        ...toThreshold,
        // Mirrored from tick 78: everything after this walks the east hall.
        { kind: 'waitUntil', tick: 80 },
        { kind: 'runTo', x: 860 },
        // Over RP's glyph and onto A in one jump.
        { kind: 'jumpTo', x: 690 },
        { kind: 'runTo', x: 640 },
        { kind: 'waitForLaser', laserId: 'rl', on: false },
        { kind: 'jumpTo', x: 490 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 120 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Low mirror: walks west to the exit, its reflection holds PF2',
      actions: [
        // Onto the threshold just behind echo 1 as it leaves.
        { kind: 'waitUntil', tick: 84 },
        ...toThreshold,
        { kind: 'waitUntil', tick: 166 },
        // A flat jump over RP's glyph, landing under A.
        { kind: 'runTo', x: 900 },
        { kind: 'jumpTo', x: 690 },
        { kind: 'runTo', x: 640 },
        { kind: 'waitForLaser', laserId: 'rl', on: false },
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 380 },
        { kind: 'runTo', x: 290 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 74 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 200 },
    { kind: 'runTo', x: 560 },
    { kind: 'jumpTo', x: 380 },
    { kind: 'runTo', x: 290 },
    { kind: 'jumpTo', x: 150 },
    { kind: 'runTo', x: 74, maxTicks: 400 },
  ],
};
