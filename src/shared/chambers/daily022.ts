import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { gearHound } from '../hounds';
import { block, spawnOn } from './build';

/**
 * Daily 22 · Hound Bowling (plans/daily/challenges/daily_022.md), Week 4
 * day 1. Three pins stand in plate pits; two gear hounds patrol the lanes
 * below the catwalk. A charge runs a fixed 300 px past where the hound
 * spotted you, and a tether is the only thing that cuts it short.
 *
 * - Echo 1, the decoy: drops through the catwalk hole onto perch P1 and
 *   stands on its plate. H1 spots it from 233 px, charges, smashes pin A
 *   (the catwalk bridge appears) and runs off lip A into gutter 1.
 * - Echo 2, the bumper: crosses the bridge, drops to P2 behind H2, steps
 *   down to post T2, hooks H2 inside a 26-tick band, yanks it round with a
 *   one-tick reel (it turns to the pull, sees the echo and growls), ties
 *   off and hops back onto P2's plate. The tethered charge smashes pin B
 *   (the portcullis lifts) and stops with its front ~30 px short of pin C,
 *   so C stands and the exit laser stays dark.
 * - You follow over the bridge, wait on P2 through the strike, hop the
 *   leashed hound through the portcullis, over pin C and gutter 2, out.
 *
 * The plate pits (`CUP_API.md`): a 20 px recess in the lane, a bolted
 * (`fixed`) wooden crate seated in it, a crate-only plate on its floor.
 * Bolted, a pin can't be shoved, reeled or lifted out; a charge still
 * smashes it, and nothing can press its plate again.
 *
 * Changes from the doc:
 * - Perch plates P1 and P2 hold the exit. Without them one echo (or none,
 *   with Stun Arrows) clears it: the decoy's job ends with H1's strike, so
 *   the runner can be the decoy, and whoever ties H2 can walk out east
 *   while it strains. Both echoes keep their perches once their jobs end.
 * - H2's band starts at x 990 (doc 920). From 920–978 an untethered charge
 *   baited from P2 smashes B and spares C, so the tether wasn't needed. Now
 *   every untethered strike that reaches B also takes C.
 * - A tethered patrolling hound doesn't turn at its tether's end (it
 *   strains, facing out, until it gnaws free), so echo 2 turns it with a
 *   one-tick reel: a dragged hound faces the drag, sees echo 2 and growls.
 * - No second ball: H2 isn't bowled into gutter 1. Waiting for it to gnaw
 *   free (240 ticks of strain, ≈ 7.7 s after the tie) idled the runner
 *   ~9 s on lip A. You pass the leashed hound instead, and a late runner
 *   meets it freed: it charges echo 2 on P2 and smashes pin C.
 * - P2 is out of H2's leap (the slice of it inside the band, 1160–1180,
 *   is narrower than the hound). Standing there is safe, but before the
 *   tie it draws an untethered charge that runs under you through pin C.
 * - Hounds start H1 x 122 facing east (doc 500 west) and H2 x 1010 facing
 *   east (doc 1020 west), so the strikes meet the echoes on time.
 * - Perches are 12 px ledges as in the doc; exit at x 1760 (centre).
 * - Kit: K4 read as Stun ×4 plus Resonance ×2 (the outline's "quiver 4,
 *   Chain II, Resonance x2"); Resonance has no target here.
 * - Left out: the brass pit rims (the bolted-crate brackets stand in), pin
 *   C's red band, drawn patrol lines, primers, the Lull Feather reward.
 */
export const DAILY_022: LevelDef = {
  id: 'daily-022-hound-bowling',
  dayLabel: 'Daily 35 • Hunting Season',
  title: 'Hound Bowling',
  subtitle: 'Aim the dog. Spare the red pin.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 26000,
  parMoves: 30,
  echoVault: false,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(200, 200),
  platforms: [
    block('hb-wall-l', 0, 0, 40),
    block('hb-wall-r', 1880, 0, 40),
    // The catwalk: CW1, the hole over P1, the bridge pin A holds back, CW2.
    block('hb-cw1', 40, 200, 600, 20),
    {
      id: 'hb-cw-bridge',
      x: 800,
      y: 200,
      width: 240,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p-A',
      behavior: 'retract',
    },
    block('hb-cw2', 1040, 200, 160, 20),
    { id: 'hb-p1', x: 660, y: 380, width: 80, height: 12, style: 'ledge' },
    { id: 'hb-p2', x: 1160, y: 380, width: 80, height: 12, style: 'ledge' },
    // Bay 1, pit A, lip A, gutter 1.
    block('hb-lane1', 40, 440, 660),
    block('hb-cupA', 700, 460, 40),
    block('hb-lipA', 740, 440, 20),
    block('hb-gutter1', 760, 520, 120),
    // Bay 2, pit B, the portcullis sill, pit C, lip C, gutter 2.
    block('hb-lane2', 880, 440, 360),
    block('hb-cupB', 1240, 460, 40),
    block('hb-sillB', 1280, 440, 20),
    block('hb-cupC', 1300, 460, 40),
    block('hb-lipC', 1340, 440, 20),
    block('hb-gutter2', 1360, 520, 120),
    block('hb-exitfloor', 1480, 440, 400),
    // Portcullis GB: down while pin B stands; the lintel above it.
    block('hb-lintel', 1280, 0, 20, 300),
    {
      id: 'hb-gb',
      x: 1280,
      y: 300,
      width: 20,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'p-B',
      behavior: 'extend',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'p-A',
      x: 700,
      y: 460,
      width: 40,
      color: 'amber',
      label: 'A',
      blocksOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 720, y: 460 },
        { x: 720, y: 232 },
        { x: 820, y: 232 },
        { x: 820, y: 220 },
      ],
    },
    {
      id: 'p-B',
      x: 1240,
      y: 460,
      width: 40,
      color: 'amber',
      label: 'B',
      blocksOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 1260, y: 460 },
        { x: 1260, y: 472 },
        { x: 1290, y: 472 },
        { x: 1290, y: 440 },
      ],
    },
    {
      // The spare: its red wire runs to the exit laser.
      id: 'p-C',
      x: 1300,
      y: 460,
      width: 40,
      color: 'magenta',
      label: 'C',
      blocksOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 1320, y: 460 },
        { x: 1320, y: 500 },
        { x: 1350, y: 500 },
        { x: 1350, y: 530 },
        { x: 1560, y: 530 },
        { x: 1560, y: 440 },
      ],
    },
    {
      id: 'q1',
      x: 680,
      y: 380,
      width: 60,
      color: 'cyan',
      label: 'P1',
      enemyWeight: 'none',
      wirePoints: [
        { x: 710, y: 380 },
        { x: 710, y: 244 },
        { x: 1752, y: 244 },
        { x: 1752, y: 354 },
      ],
    },
    {
      id: 'q2',
      x: 1200,
      y: 380,
      width: 40,
      color: 'cyan',
      label: 'P2',
      enemyWeight: 'none',
      wirePoints: [
        { x: 1220, y: 380 },
        { x: 1220, y: 256 },
        { x: 1768, y: 256 },
        { x: 1768, y: 354 },
      ],
    },
  ],
  lasers: [
    {
      id: 'lx',
      x1: 1560,
      y1: 300,
      x2: 1560,
      y2: 440,
      controlledBySwitchIds: ['p-C'],
    },
  ],
  spikes: [],
  crates: [
    { id: 'pin-A', x: 700, y: 420, size: 40, fixed: true },
    { id: 'pin-B', x: 1240, y: 420, size: 40, fixed: true },
    { id: 'pin-C', x: 1300, y: 420, size: 40, fixed: true },
  ],
  sentinels: [
    gearHound({ id: 'h1', x: 122, y: 440, minX: 80, maxX: 600, dir: 1 }),
    gearHound({ id: 'h2', x: 1010, y: 440, minX: 990, maxX: 1180, dir: 1 }),
  ],
  posts: [{ id: 't2', x: 1140, y: 440 }],
  key: null,
  exit: {
    x: 1760,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['q1', 'q2'],
    requiresKey: false,
  },
  hints: [
    'A charge ends about two body-widths past where the hound first saw you.',
    'A hound turns to face whoever drags it. Yank it, then tie it short.',
    'The pin on the magenta plate must stand: the exit laser is dark only while it does.',
    'Both perch plates must be held when you reach the portal.',
  ],
};

export const DAILY_022_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Decoy on P1: bowls H1 through pin A into gutter 1',
      actions: [{ kind: 'runTo', x: 705 }],
    },
    {
      roleLabel: 'Bumper: ties H2 short at T2, holds P2',
      actions: [
        { kind: 'runTo', x: 617 },
        // Pin A falls at tick 222 and the bridge appears.
        { kind: 'waitUntil', tick: 222 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'runTo', x: 1214 },
        { kind: 'waitForHound', id: 'h2', x: 1150, dir: -1 },
        { kind: 'runTo', x: 1140 },
        // Hooked at ~114 px: inside the 26-tick band (B falls, C stands).
        { kind: 'waitForHound', id: 'h2', x: 1038, dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 1 },
        { kind: 'chain', action: 'tie' },
        { kind: 'jumpTo', x: 1210 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 580 },
    { kind: 'waitUntil', tick: 226 },
    { kind: 'runTo', x: 617 },
    { kind: 'jumpTo', x: 840 },
    { kind: 'runTo', x: 1180 },
    { kind: 'waitForHound', id: 'h2', x: 1130, dir: -1 },
    { kind: 'runTo', x: 1246 },
    // The leashed strike: hop it as it rests, under the lintel onto pin C.
    { kind: 'waitForHound', id: 'h2', mode: 'recover' },
    { kind: 'jumpTo', x: 1320, holdJumpTicks: 4 },
    { kind: 'runTo', x: 1350 },
    { kind: 'jumpTo', x: 1520 },
    { kind: 'runTo', x: 1774, maxTicks: 200 },
  ],
};
