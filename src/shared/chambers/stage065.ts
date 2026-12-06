import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Hold a direction for exactly n ticks (a runTo that never arrives). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/**
 * Stage 65 · The Bone Choir (plans/campaign/stages/stage_065.md), a vault.
 * Three timer bullseyes must ring at once, and each holds only 4 s.
 *
 * - Voice 1 loops in amber stall C1: every pass it crosses tripwire W1, so
 *   skull-gargoyle Gy1 keeps bullseye T1 (and portcullis GT1) lit, and its
 *   short leftward step rocks lever Λ: the bone shutter S opens for a
 *   half-second rest every 2 s.
 * - Voice 2 loops in amber stall C2, crossing W2 twice a pass; Gy2's notes
 *   snap on S unless they reach it in voice 1's rest. Echo 2 enters C2 at
 *   the phase where one note per pass slips through: T2 stays lit. Both
 *   windows are a full 120 ticks, so the phase never drifts.
 * - You walk through GT1, hop C2, shoot T3 at 45° from x ≈ 1360 and walk
 *   into the reliquary door while all three ring.
 *
 * Changes from the doc:
 * - Gargoyle notes light bullseyes only from traps marked `hitsTargets`
 *   (an engine opt-in).
 * - The bone flue: Gy2's line runs in a closed stone pipe from its mouth
 *   to T2 (walls y 210–230 and 250–270, x 900–1240), with the shutter
 *   across it. In the open, you lit T2 yourself with a 45° shot from below
 *   (from x 1060–1100, or up-left from 1310 under its pillar), shot T3 and
 *   walked in with ~30 ticks of T2 to spare, so voice 2 wasn't needed; a
 *   level shot off an echo's head through the rest did the same.
 * - A wall closes the west end (x 0–25).
 * - Left out: the vault unlock (four gold fragments from the Hollow Deep),
 *   the skull-gargoyle art, the window silhouettes, the sung notes and the
 *   three-note chord.
 */
export const STAGE_065: LevelDef = {
  id: 'the-bone-choir',
  dayLabel: 'Lv 65 • Vault • Catacombs',
  title: 'The Bone Choir',
  subtitle:
    'Two loops, one rhythm: the second voice sings in the first one’s rest.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  maxClones: 2,
  vaultUnlock: { region: 4, goldFragments: 4 },
  parAttempts: 6,
  parTimeMs: 14000,
  parMoves: 24,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 380),
  platforms: [
    block('bc-wall', 0, 0, 25),
    block('bc-floor-a', 25, 380, 175),
    block('bc-c1', 200, 500, 120),
    block('bc-floor-b', 320, 380, 440),
    block('bc-c2', 760, 500, 120),
    block('bc-floor-c', 880, 380, 1040),
    {
      id: 'bc-t1-pillar',
      x: 560,
      y: 0,
      width: 40,
      height: 330,
      style: 'stone',
    },
    {
      id: 'gate-t1',
      x: 640,
      y: 180,
      width: 40,
      height: 200,
      style: 'bridge',
      controlledBySwitchId: 't1',
      behavior: 'retract',
    },
    { id: 'bc-lintel', x: 640, y: 0, width: 40, height: 180, style: 'stone' },
    {
      id: 'shutter',
      x: 1000,
      y: 200,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'lever-choir',
      behavior: 'retract',
    },
    {
      id: 'bc-t2-pillar',
      x: 1200,
      y: 0,
      width: 40,
      height: 260,
      style: 'stone',
    },
    // The bone flue: Gy2 sings down a closed pipe (inside 20 px) through
    // the shutter into T2, so only its notes reach T2.
    {
      id: 'bc-gy2-head',
      x: 900,
      y: 210,
      width: 20,
      height: 60,
      style: 'stone',
    },
    {
      id: 'bc-flue-top',
      x: 920,
      y: 210,
      width: 280,
      height: 20,
      style: 'stone',
    },
    {
      id: 'bc-flue-low',
      x: 920,
      y: 250,
      width: 320,
      height: 20,
      style: 'stone',
    },
  ],
  switches: [],
  tripwires: [
    { id: 'w1', x1: 230, x2: 240, y: 490, trapIds: ['gy1'] },
    { id: 'w2', x1: 815, x2: 825, y: 490, trapIds: ['gy2'] },
  ],
  arrowTraps: [
    { id: 'gy1', x: 360, y: 300, dir: 1, hitsTargets: true },
    { id: 'gy2', x: 920, y: 240, dir: 1, hitsTargets: true },
  ],
  targets: [
    { id: 't1', x: 560, y: 300, ticks: 240 },
    { id: 't2', x: 1200, y: 240, ticks: 240 },
    { id: 't3', x: 1600, y: 120, ticks: 240 },
  ],
  levers: [
    { id: 'lever-choir', x: 280, y: 500, state: 'left', targets: ['shutter'] },
  ],
  riftFields: [
    {
      id: 'fc1',
      rect: { x: 200, y: 400, w: 120, h: 100 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 200, y: 460 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fc2',
      rect: { x: 760, y: 400, w: 120, h: 100 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 880, y: 460 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t1', 't2', 't3'],
    requiresKey: false,
  },
  hints: [
    'A bullseye stays lit for four seconds. Only a loop can keep it ringing.',
    'The shutter opens when the first voice rests. Make the second voice sing then.',
    'Both loops are two seconds long: if the second voice misses, enter its stall half a beat later.',
  ],
};

export const STAGE_065_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Voice 1: loops in C1, keeps T1 ringing and rocks the shutter',
      actions: [
        // A short wait first, so the window is a full 120 ticks.
        { kind: 'wait', ticks: 12 },
        hold(1, 48),
        hold(-1, 24),
        hold(1, 40),
      ],
    },
    {
      roleLabel: 'Voice 2: loops in C2, sings T2 through the shutter’s rest',
      actions: [
        { kind: 'runTo', x: 180 },
        { kind: 'jumpTo', x: 350 },
        { kind: 'runTo', x: 584 },
        { kind: 'waitUntil', tick: 176 },
        hold(1, 60),
        hold(-1, 64),
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 180 },
    { kind: 'jumpTo', x: 350 },
    { kind: 'runTo', x: 740 },
    { kind: 'jumpTo', x: 920 },
    { kind: 'runTo', x: 1360 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1800, maxTicks: 200 },
  ],
};
