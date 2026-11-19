import { driftingRiftField } from '../corruption';
import { gearHound } from '../hounds';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 137 · Gatekeepers (plans/campaign/stages/stage_137.md). Three
 * keepers and four arrows each (Stun ×2, Heavy ×1, Resonance ×1, none
 * recovered): a gear hound under the barbican's roof, a gear hound on the
 * battlement walk and an iron rook pacing in front of the court door, which
 * opens only under a weight of two.
 *
 * - Echo 1 (the hounds, then the sally plate): from the trench lip it stuns
 *   hd-1 as it heads west, hooks it and reels it over the spike trench: it
 *   drops in asleep and dies on the spikes (one Stun). It hops the trench,
 *   runs the corridor, climbs onto the walkway behind hd-2 and lands on the
 *   sally plate P-sally (the gate over the court's parapet rises), then
 *   knocks hd-2 off the walkway's end into the pit with its Heavy Arrow. It
 *   stays on the plate: the sally gate is up for everyone after it.
 * - Echo 2 (the first chain): follows, crosses the pit as the crimson wake
 *   heads east, stands on the brace br-k and hooks the rook's back ring as
 *   it walks east past x 1680 with the wake at its east end. Braced, its
 *   reel only parks the rook over HP.
 * - You: on the brace beside it, hook the same ring and reel. Strength 4
 *   from behind: the rook tilts and falls across HP (two bodies, 5 s), the
 *   court door G-keep retracts; let go, hop the rook and walk out. 10.7 s.
 * - Secret: from the toppled rook, jump onto the ledge over HP for the gold
 *   and drop through the door (`chamberSecrets137.test.ts`).
 *
 * Changes from the doc:
 * - **The sally gate and plate** (new): a portcullis over the parapet at the
 *   pit's east lip (x 1540, y 160–404) rises only while a body stands on
 *   P-sally (the walkway's west end, enemies never weigh it). The doc's
 *   design cleared with one echo: echo 1 could clear both hounds and still
 *   reach the brace in time to pull with you. Now the first echo can never
 *   cross the gate in its own recording, so it holds the plate (where the
 *   doc already left it, idle), and the topple takes echo 2 and you. The
 *   doc's "two-echo topple" alternative is closed by this.
 * - The trench is 40 px deep (doc 20): a hound dragged over a drop of 24 px
 *   or less stays on its lane and never falls onto the spikes.
 * - The barbican roof is solid from y 0 to 340 over x 720–1100 (doc: a 10 px
 *   slab over x 680–1200). The slab's top was 90 px over the floor: a free
 *   walk over hd-1. Ending at 1100 leaves a gap to climb the walkway (flush
 *   with the roof at 1200 there was no way up); starting at 720 keeps the
 *   trench hop out from under its lip.
 * - The court's ceiling (y 0–160) runs on over the walkway from x 1200, so
 *   nobody jumps or vaults the sally gate.
 * - hd-2's band runs to x 1500 (doc 1440): a Heavy knock is clamped to the
 *   band. It still turns at the walkway's edge (≈ 1458). `hounds.ts` now
 *   drops a hound with no floor under its centre (knocked past an edge).
 * - The gold ledge is x 1720–1780 (doc 1720–1800 ran into the door); gold
 *   at (1750, 278) (doc 1760).
 * - The rook turns at the parapet (centre 1576) and the door (1756); it
 *   topples 15 ticks after both reels count (engine). The wake starts at its
 *   east end, so it heads east as echo 2 crosses the pit (the doc's cue).
 */
export const STAGE_137: LevelDef = {
  id: 'eclipse-gatekeepers',
  dayLabel: 'Lv 137 • Eclipse Gate',
  title: 'Gatekeepers',
  subtitle: 'Four arrows each. Spend them where the stone finishes the job.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 14000,
  parMoves: 34,
  echoVault: true,
  corruption: true,
  quiver: { stun: 2, resonance: 1, anchor: 0, heavy: 1, recover: false },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(60, 420),
  platforms: [
    block('gk-wall-w', 0, 0, 25),
    // Screen 1: the Barbican.
    block('gk-floor1', 25, 420, 575),
    block('gk-trench', 600, 460, 80),
    block('gk-floor2', 680, 420, 520),
    block('gk-roof', 720, 0, 380, 340),
    // Screen 2: the Court.
    block('gk-walk', 1200, 340, 260),
    block('gk-court', 1540, 420, 380),
    block('gk-parapet', 1540, 404, 12, 16),
    block('gk-vault', 1200, 0, 720, 160),
    block('gk-ledge', 1720, 300, 60, 16),
    {
      id: 'G-sally',
      x: 1540,
      y: 160,
      width: 12,
      height: 244,
      style: 'bridge',
      controlledBySwitchId: 'P-sally',
      behavior: 'retract',
      skin: 'portcullis',
    },
    {
      id: 'G-keep',
      x: 1780,
      y: 160,
      width: 40,
      height: 260,
      style: 'bridge',
      controlledBySwitchId: 'HP',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'P-sally',
      x: 1200,
      y: 340,
      width: 40,
      color: 'cyan',
      label: 'Sally',
      enemyWeight: 'none',
      wirePoints: [
        { x: 1220, y: 340 },
        { x: 1220, y: 170 },
        { x: 1546, y: 170 },
      ],
    },
    {
      id: 'HP',
      x: 1660,
      y: 420,
      width: 80,
      weight: 2,
      color: 'amber',
      label: 'Court',
      wirePoints: [
        { x: 1700, y: 420 },
        { x: 1700, y: 440 },
        { x: 1800, y: 440 },
        { x: 1800, y: 420 },
      ],
    },
  ],
  braces: [{ id: 'br-k', x: 1560, y: 420, width: 80 }],
  rooks: [
    {
      id: 'rk',
      x: 1625,
      y: 420,
      dir: -1,
      speed: 60,
      minX: 1560,
      maxX: 1760,
    },
  ],
  riftFields: [
    driftingRiftField({
      id: 'df-k',
      size: { w: 120, h: 140 },
      strain: 'feral',
      rail: {
        from: { x: 1560, y: 420 },
        to: { x: 1760, y: 420 },
        speed: 100,
        mode: 'pingpong',
        dwellTicks: 30,
        startAt: 'to',
      },
    }),
  ],
  lasers: [],
  spikes: [{ id: 'sp-1', x: 600, y: 460, width: 80, orientation: 'up' }],
  crates: [],
  sentinels: [
    gearHound({ id: 'hd-1', x: 726, y: 420, minX: 700, maxX: 940 }),
    gearHound({
      id: 'hd-2',
      x: 1371,
      y: 340,
      minX: 1220,
      maxX: 1500,
      dir: 1,
    }),
  ],
  key: null,
  goldFragment: { x: 1750, y: 278 },
  exit: {
    x: 1840,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A stunned hound is light enough to reel. Drag it over the spikes.',
    'The sally gate stays up while someone stands on its plate. A Heavy Arrow near the walkway’s end sends the hound into the pit.',
    'One braced chain only parks the rook. Two reeling from behind topple it onto the plate.',
    'The crimson wake turns a still echo feral: reach the brace as it leaves.',
  ],
};

export const STAGE_137_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Removes both hounds, then holds the sally gate up',
      actions: [
        { kind: 'runTo', x: 584 },
        { kind: 'waitForHound', id: 'hd-1', x: 900, dir: -1, maxTicks: 300 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForHound', id: 'hd-1', mode: 'asleep', maxTicks: 60 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 38 },
        {
          kind: 'waitForSentinel',
          sentinelId: 'hd-1',
          gone: true,
          maxTicks: 60,
        },
        { kind: 'jumpTo', x: 760, holdJumpTicks: 4 },
        { kind: 'runTo', x: 1114 },
        { kind: 'waitForHound', id: 'hd-2', x: 1240, dir: 1, maxTicks: 300 },
        { kind: 'jumpTo', x: 1216 },
        { kind: 'waitForHound', id: 'hd-2', x: 1370, dir: 1, maxTicks: 300 },
        { kind: 'fire', arrow: 'heavy' },
        {
          kind: 'waitForSentinel',
          sentinelId: 'hd-2',
          gone: true,
          maxTicks: 120,
        },
      ],
    },
    {
      roleLabel: 'First chain on the rook, braced (parks it over HP)',
      actions: [
        { kind: 'runTo', x: 560 },
        {
          kind: 'waitForSentinel',
          sentinelId: 'hd-1',
          gone: true,
          maxTicks: 300,
        },
        { kind: 'jumpTo', x: 760, holdJumpTicks: 4 },
        { kind: 'runTo', x: 1114 },
        { kind: 'waitForHound', id: 'hd-2', x: 1240, dir: 1, maxTicks: 300 },
        { kind: 'jumpTo', x: 1236 },
        {
          kind: 'waitForSentinel',
          sentinelId: 'hd-2',
          gone: true,
          maxTicks: 300,
        },
        { kind: 'runTo', x: 1446 },
        { kind: 'jumpTo', x: 1590, holdJumpTicks: 6 },
        { kind: 'waitForRook', id: 'rk', x: 1680, dir: 1, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 34 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 540 },
    { kind: 'waitForSentinel', sentinelId: 'hd-1', gone: true, maxTicks: 300 },
    { kind: 'jumpTo', x: 760, holdJumpTicks: 4 },
    { kind: 'runTo', x: 1114 },
    { kind: 'waitForHound', id: 'hd-2', x: 1240, dir: 1, maxTicks: 300 },
    { kind: 'jumpTo', x: 1250 },
    { kind: 'waitForSentinel', sentinelId: 'hd-2', gone: true, maxTicks: 300 },
    { kind: 'runTo', x: 1446 },
    { kind: 'jumpTo', x: 1610, holdJumpTicks: 6 },
    { kind: 'waitForRook', id: 'rk', parked: true, maxTicks: 400 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 20 },
    { kind: 'waitForRook', id: 'rk', mode: 'down', maxTicks: 60 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 1770, holdJumpTicks: 6 },
    { kind: 'runTo', x: 1840, maxTicks: 200 },
  ],
};
