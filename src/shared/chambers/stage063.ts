import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block } from './build';

/** Hold a direction for exactly n ticks (a runTo that never arrives). */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/**
 * Stage 63 · Looping Echoes (plans/campaign/stages/stage_063.md). Amber
 * static traps an echo in its last two seconds: it replays the 120 ticks
 * of input before its fracture, forever, from wherever it stands.
 *
 * - The Gargoyle Wall: echo 1 walks left off the spawn floor into amber
 *   cradle K1 and back right. Looping, it paces the cradle and crosses
 *   tripwire W1 on every pass; gargoyle Gy1 fires each time and its
 *   arrows keep a step in the wooden panel for good. You (and echo 2)
 *   climb the step between shots onto the upper floor.
 * - The Bone Ferry: echo 2 walks off into amber cradle K2 holding Right
 *   (it knocks lever Λ over: the B1 stones), then Left (back: the B2
 *   stone). Looping, it rocks the lever every second and the ferry stones
 *   swap on the beat. You hop K2 and cross B1a → B2a → B1b on the beat.
 *
 * Changes from the doc:
 * - The end floor starts at x 1840 (doc 1800): B1b → end is 60 px, so
 *   B2a → end is 260 px. At the doc's 220 a coyote running jump (~245)
 *   crossed it, so B2a alone (lit by default) plus an echo to vault off
 *   at the start ledge skipped the K2 loop. The exit is at x 1880.
 * - A wall closes K1's west side (x 0–25).
 * - Left out: tripwire W2, gargoyle Gy2, the high panel, the secret ledge
 *   and its gold fragment (the secret has nothing to hold without the
 *   gold), pillar 2, the window silhouettes, the scratched-record and
 *   woodblock audio.
 */
export const STAGE_063: LevelDef = {
  id: 'looping-echoes',
  dayLabel: 'Lv 63 • Catacombs',
  title: 'Looping Echoes',
  subtitle: 'Record two seconds of rhythm. The static keeps it forever.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 15000,
  parMoves: 26,
  echoVault: true,
  corruption: true,
  teaches: ['strain-loop'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: { x: 360, y: 342 },
  platforms: [
    block('le-wall', 0, 0, 25),
    block('le-k1-floor', 25, 500, 280),
    block('le-spawn', 305, 380, 355),
    { id: 'le-pillar1', x: 520, y: 0, width: 40, height: 284, style: 'stone' },
    block('le-upper', 660, 220, 340),
    { id: 'le-pillar2', x: 680, y: 0, width: 20, height: 124, style: 'stone' },
    { id: 'le-secret', x: 720, y: 60, width: 50, height: 20, style: 'stone' },
    block('le-k2-floor', 1000, 340, 120),
    block('le-start', 1120, 220, 120),
    {
      id: 'b1a',
      x: 1300,
      y: 220,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'lever-ferry',
      behavior: 'retract',
    },
    {
      id: 'b2a',
      x: 1500,
      y: 220,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'lever-ferry',
      behavior: 'extend',
    },
    {
      id: 'b1b',
      x: 1700,
      y: 220,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'lever-ferry',
      behavior: 'retract',
    },
    block('le-end', 1840, 220, 80),
  ],
  switches: [],
  tripwires: [{ id: 'w1', x1: 150, x2: 170, y: 490, trapIds: ['gy1'] }],
  arrowTraps: [{ id: 'gy1', x: 562, y: 304, dir: 1 }],
  panels: [
    { id: 'pn1', x: 660, y: 220, width: 20, height: 160, stuckTicks: 300 },
  ],
  levers: [
    {
      id: 'lever-ferry',
      x: 1060,
      y: 340,
      state: 'right',
      targets: ['b1a', 'b2a', 'b1b'],
    },
  ],
  riftFields: [
    {
      id: 'fk1',
      rect: { x: 25, y: 400, w: 280, h: 100 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 25, y: 460 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'fk2',
      rect: { x: 1000, y: 240, w: 120, h: 100 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1120, y: 300 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 745, y: 36 },
  exit: {
    x: 1880,
    y: 220,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Amber static traps an echo in its last two seconds.',
    'Walk in one way, then walk back. That’s the rhythm it keeps.',
    'Jump for the next stone just before the one you’re on fades.',
  ],
};

export const STAGE_063_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Loops in K1: re-trips W1, so Gy1 keeps the arrow step',
      // Right a step first, so its window is a full 2 s: [Left 1 s][Right 1 s].
      actions: [hold(1, 24), hold(-1, 60), hold(1, 62)],
    },
    {
      roleLabel: 'Loops in K2 on the lever: the ferry stones swap every second',
      actions: [
        { kind: 'runTo', x: 600 },
        { kind: 'waitForArrowSteps', panelId: 'pn1', count: 1 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 980 },
        // Right off the edge (the walk counts): [Right 1 s][Left 1 s].
        hold(1, 24),
        hold(-1, 62),
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 600 },
    { kind: 'waitForArrowSteps', panelId: 'pn1', count: 1 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'jumpTo', x: 700 },
    { kind: 'runTo', x: 985 },
    { kind: 'jumpTo', x: 1160 },
    { kind: 'runTo', x: 1220 },
    { kind: 'jumpTo', x: 1340 },
    { kind: 'jumpTo', x: 1540 },
    { kind: 'jumpTo', x: 1740 },
    { kind: 'jumpTo', x: 1880 },
    { kind: 'runTo', x: 1880, maxTicks: 60 },
  ],
};
