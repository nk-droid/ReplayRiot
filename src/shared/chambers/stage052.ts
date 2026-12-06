import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 52 · Grains of Sand (plans/campaign/stages/stage_052.md). Hourglass
 * buttons (timer switches, `timers.ts`) hold their circuit for 5 s; the
 * wall ones sit in arrow slits and take only a 45° arrow from their painted
 * mark. The exit door runs on T3, T3's shutter on T2, T2's shutter on T1.
 * T1 and T2 can only be shot from two sealed sentry posts under the
 * walkway, so two echoes take the posts and you take T3.
 *
 * - Echo 1 drops into post A and shoots T1 at ≈ 5 s: S2 opens.
 * - Echo 2 shoots the practice timer T0 (G0 opens), runs the walkway, drops
 *   into post B and shoots T2 the moment S2 opens: G1 and S3 open.
 * - You walk through G0, reach G1 as it opens, dash to the third mark, shoot
 *   T3 and walk through the exit door inside its 5 s.
 *
 * Changes from the doc:
 * - Marks are where the engine's 45° shot (from the actor's centre, 19 px
 *   above the feet) meets each button: centres 79, 339, 939 and 1599.
 * - Each drop into a post is a 40 × 50 chute (the walkway is 50 px thick
 *   beside gaps A and B; doc 20): a 45° chain throw can't pass it, so
 *   nobody climbs out of a post by hooking an older echo on the walkway.
 * - The stone under the walkway is filled in outside the two posts.
 * - Echo 1 shoots T1 at ≈ 5 s (doc ≈ 7 s), so echo 2 waits less and G1
 *   opens as you arrive: your longest stand is about 1 s.
 * - Left out: the gold fragment behind D-s (the floor timer T-s, the shelf
 *   and D-s are built), the Great Hourglass crack overlay and the slime
 *   smear decal.
 */

/** A gate or shutter that stands while its circuit is off. */
const shut = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  by: string
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'bridge',
  controlledBySwitchId: by,
  behavior: 'retract',
});

export const STAGE_052: LevelDef = {
  id: 'grains-of-sand',
  dayLabel: 'Lv 52 • Hourglass Vault',
  title: 'Grains of Sand',
  subtitle: 'Five-second promises. Each hourglass keeps the next one open.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  hourglassCrackStage: 1,
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 11000,
  parMoves: 14,
  echoVault: false,
  teaches: ['timer-switch'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 220),
  platforms: [
    block('gs-ceiling', 25, 0, 1870, 40),
    // Walkway U (top y 220) over solid stone, except over the two posts.
    block('gs-u-1a', 25, 220, 175),
    block('gs-u-1b', 200, 220, 80, 20),
    block('gs-u-2a', 320, 220, 120, 20),
    block('gs-u-2b', 440, 220, 360),
    block('gs-u-2c', 800, 220, 80, 20),
    block('gs-u-3a', 920, 220, 120, 20),
    block('gs-u-3b', 1040, 220, 855),
    // The chutes into the posts (gaps A and B, 40 px wide, 50 deep).
    block('gs-chute-a-l', 240, 240, 40, 30),
    block('gs-chute-a-r', 320, 240, 40, 30),
    block('gs-chute-b-l', 840, 240, 40, 30),
    block('gs-chute-b-r', 920, 240, 40, 30),
    // Sentry posts A (x 200–440) and B (x 800–1040), floors at y 420.
    block('gs-post-a', 200, 420, 240),
    block('gs-post-b', 800, 420, 240),
    // The practice timer's pillar, and the lintels over G0 and G1.
    block('gs-t0-pillar', 160, 40, 40, 60),
    block('gs-g0-lintel', 600, 40, 20, 60),
    block('gs-g1-lintel', 1240, 40, 20, 60),
    // The side shelf (an 80 px step up) and T3's pillar.
    block('gs-shelf', 1320, 140, 120, 20),
    // The fragment's cubby (x 1400–1440) is walled on the east: otherwise a
    // hop up from the walkway past the shelf takes it with D-s shut.
    block('gs-cubby-wall', 1440, 40, 20, 120),
    block('gs-t3-pillar', 1700, 40, 40, 140),
    shut('gs-g0', 600, 100, 20, 120, 't0'),
    shut('gs-g1', 1240, 100, 20, 120, 't2'),
    // Shutters over T2's and T3's slits.
    shut('gs-s2', 1030, 284, 10, 32, 't1'),
    shut('gs-s3', 1690, 84, 10, 32, 't2'),
    shut('gs-door', 1800, 40, 20, 180, 't3'),
    shut('gs-d-s', 1380, 40, 20, 100, 't-s'),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  timerSwitches: [
    {
      id: 't0',
      x: 180,
      y: 100,
      mount: 'slit',
      slitDir: 'down-left',
      marks: [{ x: 79, y: 220 }],
    },
    {
      id: 't1',
      x: 440,
      y: 300,
      mount: 'slit',
      slitDir: 'down-left',
      marks: [{ x: 339, y: 420 }],
    },
    {
      id: 't2',
      x: 1040,
      y: 300,
      mount: 'slit',
      slitDir: 'down-left',
      shutterId: 'gs-s2',
      marks: [{ x: 939, y: 420 }],
    },
    {
      id: 't3',
      x: 1700,
      y: 100,
      mount: 'slit',
      slitDir: 'down-left',
      shutterId: 'gs-s3',
      marks: [{ x: 1599, y: 220 }],
    },
    { id: 't-s', x: 240, y: 420, mount: 'floor' },
  ],
  goldFragment: { x: 1420, y: 116 },
  exit: {
    x: 1860,
    y: 220,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Stand on the painted mark, hold {fire} and let go: the slit takes only that 45° arrow.',
    'Each hourglass holds its door for 5 s. The posts are sealed: echoes shoot from them, not you.',
    'Record the west post’s archer first, and have it wait: the east post’s shutter opens only while the first hourglass runs.',
    'Reach the second gate just as it opens, then dash to the third mark: its hourglass runs only 5 s.',
  ],
};

export const STAGE_052_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drops into post A and shoots T1 on schedule',
      actions: [
        { kind: 'runTo', x: 300 },
        { kind: 'runTo', x: 339 },
        { kind: 'waitUntil', tick: 290 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
      ],
    },
    {
      roleLabel: 'Shoots T0, drops into post B, shoots T2 when S2 opens',
      actions: [
        { kind: 'runTo', x: 79 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 270 },
        { kind: 'jumpTo', x: 340 },
        { kind: 'runTo', x: 900 },
        { kind: 'runTo', x: 939 },
        { kind: 'waitForSwitch', switchId: 't1', maxTicks: 600 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 270 },
    { kind: 'jumpTo', x: 340 },
    { kind: 'runTo', x: 860 },
    { kind: 'jumpTo', x: 940 },
    { kind: 'runTo', x: 1226 },
    { kind: 'waitForSwitch', switchId: 't2', maxTicks: 600 },
    { kind: 'runTo', x: 1599 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'waitForSwitch', switchId: 't3' },
    { kind: 'runTo', x: 1860 },
  ],
};
