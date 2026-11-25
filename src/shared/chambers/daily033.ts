import type { LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { coneLamp } from '../corruption';
import { block, ledge, spawnOn } from './build';

/** Workshop crushers: up 90, glow 30, slam 30. */
const PRESS = { periodTicks: 150, slamTicks: 30, telegraphTicks: 30 };

/** A gallery gate: a bar from the workshops' underside to the floor. */
const gate = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: 300,
  width: 20,
  height: 140,
  style: 'bridge',
  controlledBySwitchId: plate,
  behavior: 'retract',
});

/**
 * A wedge beam: a stone bar 45 px over the floor. You walk under it (38 px
 * tall); a 60 px crate pushed into it wedges against its face.
 */
const beam = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 135,
  width: 20,
  height: 20,
  style: 'stone',
});

/** A press plate in a workshop, wired down to its gallery gate. */
const press = (id: string, x: number, gateX: number): SwitchDef => ({
  id,
  x,
  y: 200,
  width: 40,
  color: 'amber',
  label: id.toUpperCase(),
  stoneOnly: true,
  wirePoints: [
    { x: x + 20, y: 204 },
    { x: x + 20, y: 296 },
    { x: gateX + 10, y: 296 },
  ],
});

/** A lamp plate on the gallery floor. */
const lampPlate = (id: string, x: number, lampX: number): SwitchDef => ({
  id,
  x,
  y: 440,
  width: 40,
  color: 'cyan',
  label: id.toUpperCase(),
  wirePoints: [
    { x: x + 20, y: 436 },
    { x: x + 20, y: 304 },
    { x: lampX, y: 304 },
  ],
});

/**
 * Daily 33 · Snag Surgeon (plans/daily/challenges/daily_033.md), Week 5
 * day 5. No rift fields: paradox snags only. Four press plates under four
 * crushers take only stone, and each opens a gate in the gallery below. The
 * only stone here is a seized echo, and the only way to seize one is to
 * change its past: a crate it never met holds it back, it drifts, and a
 * second later it seizes where it stands. Freed by a lamp it resumes late,
 * still far behind its path, and seizes again exactly 60 ticks later,
 * wherever its own recording has walked it.
 *
 * - Echo 2 pushes C1 under K3 and K1 into beam 1 (a bar 45 px up: you walk
 *   under it, a 60 px crate wedges), hops out and waits on the perch.
 * - Echo 1 hops C1's old spot (in its own recording the crate was there),
 *   walks into the wedged crate on P1 and seizes (569): K1 jams, Ga opens.
 *   Its recording walked on past P1, waited, then turned back 100 px.
 * - You follow echo 2 over the wedge, push C2 under K4 and K2 into beam 2,
 *   hop it and drop into the gallery. Echo 2 leaves the perch, walks into
 *   C2 and seizes on P2 (829): Gc opens.
 * - You walk the gallery west: Gc; LP2 lights Λ2 and echo 2 is freed (891),
 *   turns back as recorded and seizes on P4 (950): Gd. Ga; onto LP1 as K3
 *   slams (K1 is jammed), echo 1 is freed (1065) and seizes on P3 (1124)
 *   before the next slam: Gb, and the exit (1184, 19.7 s).
 *
 * Changes from the doc:
 * - One upper level holds both workshops (W1 west, W2 east) with a walk
 *   between; the gallery is below and is reached only by a drop at its
 *   east end, so you walk it west to the exit. The doc's catwalk dropped
 *   into W2 through the gallery: anyone dropping there could step onto the
 *   gallery behind Ga and Gb. Its crushers K5 and K6 are left out: the
 *   travellers already pass all four workshop crushers.
 * - The wedge is a low beam, not a 20 px step. Nothing steps up 20 px
 *   without a jump, and echo 1's recorded jump at the step cleared the
 *   wedged crate on replay. The crates are 60 px so the beam (bottom 45 px
 *   up) stops them and not you.
 * - Each echo's second plate (P3, P4) is behind its first, and its
 *   recording turns back to it. The doc's hop over the crate onto a plate
 *   beyond had to be recorded within 8 ticks of the seize (the echo must
 *   land before the snag), so the window is now 40 ticks (565–605 for echo
 *   1, 825–865 for echo 2).
 * - The plates are press plates (`stoneOnly`; doc plain). With plain plates
 *   the two echoes just stood on them between slams while you walked the
 *   gallery: no crates, snags or lamps (tested, 17 s).
 * - Echo 2 waits on a perch over the walk while you pass below.
 * - K1 and K3 slam together, as do K2 and K4 (doc K3, K4 +60), so one push
 *   crosses both. Stepping onto LP1 in the 60 ticks before K3's slam frees
 *   echo 1 into a crusher (fails).
 * - Left out: the drift ghost and countdown ring readouts beyond the
 *   engine's own, the Clarity Salt reward.
 */
export const DAILY_033: LevelDef = {
  id: 'daily-033-snag-surgeon',
  dayLabel: 'Daily 33 • Static Bloom',
  title: 'Snag Surgeon',
  subtitle: 'A crate picks where it seizes; its own past picks where next.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 28000,
  parMoves: 44,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(60, 200),
  platforms: [
    block('ss-wall-w', 0, 0, 40),
    block('ss-wall-e', 1880, 0, 40),
    // The workshops (upper level), W1 west and W2 east, and the drop.
    block('ss-upper', 40, 200, 1560, 100),
    block('ss-upper-e', 1680, 200, 200, 100),
    beam('ss-beam-1', 460),
    beam('ss-beam-2', 1260),
    // A perch over the walk between the workshops.
    ledge('ss-perch', 640, 120, 80),
    // The gallery (lower level), walked west from the drop to the exit.
    block('ss-gallery', 40, 440, 1840),
    gate('gc', 1540, 'p2'),
    gate('gd', 1300, 'p4'),
    gate('ga', 1100, 'p1'),
    gate('gb', 860, 'p3'),
  ],
  switches: [
    press('p3', 260, 860),
    press('p1', 360, 1100),
    press('p4', 1060, 1300),
    press('p2', 1160, 1540),
    lampPlate('lp1', 960, 380),
    lampPlate('lp2', 1400, 1180),
  ],
  crushers: [
    { id: 'k3', x: 260, topY: 40, bottomY: 200, firstSlamTick: 130, ...PRESS },
    { id: 'k1', x: 360, topY: 40, bottomY: 200, firstSlamTick: 130, ...PRESS },
    { id: 'k4', x: 1060, topY: 40, bottomY: 200, firstSlamTick: 90, ...PRESS },
    { id: 'k2', x: 1160, topY: 40, bottomY: 200, firstSlamTick: 90, ...PRESS },
  ],
  lamps: [
    coneLamp({
      id: 'l1',
      x: 380,
      y: 20,
      halfWidthAtFloor: 16,
      floorY: 200,
      switchId: 'lp1',
    }),
    coneLamp({
      id: 'l2',
      x: 1180,
      y: 20,
      halfWidthAtFloor: 16,
      floorY: 200,
      switchId: 'lp2',
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'c1', x: 160, y: 140, size: 60 },
    { id: 'c2', x: 960, y: 140, size: 60 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 720,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only stone weighs these plates. Hold an echo off its path with a crate and it seizes where you stopped it.',
    'A lamp frees a seized echo late: a second later it seizes again, wherever its own recording carried it.',
    'Wedge each crate with someone newer than the echo it stops.',
  ],
};

/** When echo 1 turns back (just after it seizes on P1). */
const E1_TURN = 585;
/** When echo 2 leaves the perch, and turns back past P2. */
const E2_GO = 590;
const E2_TURN = 845;

const crusherUp = (id: string): WaypointAction[] => [
  { kind: 'waitForCrusher', id, phase: 'slam' },
  { kind: 'waitForCrusher', id, phase: 'up' },
];

export const DAILY_033_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Seizes on P1 behind C1, then walks back onto P3',
      actions: [
        { kind: 'waitUntil', tick: 360 },
        // Over C1 (it's there in this recording), then past P1 under K1.
        { kind: 'runTo', x: 100 },
        { kind: 'jumpTo', x: 240 },
        ...crusherUp('k1'),
        { kind: 'runTo', x: 560 },
        // Past where it seizes: turn back 100 px and stop.
        { kind: 'waitUntil', tick: E1_TURN },
        { kind: 'runTo', x: 460 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Wedges C1, waits on the perch, seizes on P2, then P4',
      actions: [
        { kind: 'runTo', x: 140 },
        ...crusherUp('k1'),
        // Push C1 under K3 and K1 into the beam, and hop out over it.
        { kind: 'runTo', x: 386 },
        { kind: 'jumpTo', x: 540 },
        { kind: 'runTo', x: 650 },
        { kind: 'jumpTo', x: 680 },
        // Wait while you pass below and wedge C2.
        { kind: 'waitUntil', tick: E2_GO },
        { kind: 'runTo', x: 900 },
        { kind: 'jumpTo', x: 1040 },
        ...crusherUp('k2'),
        { kind: 'runTo', x: 1360 },
        { kind: 'waitUntil', tick: E2_TURN },
        { kind: 'runTo', x: 1260 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    // Follow echo 2 through W1 and over the wedge.
    { kind: 'waitUntil', tick: 240 },
    ...crusherUp('k1'),
    { kind: 'runTo', x: 330 },
    { kind: 'jumpTo', x: 540 },
    // Wedge C2 into beam 2 between K4 and K2's slams, and over it.
    { kind: 'runTo', x: 940 },
    ...crusherUp('k2'),
    { kind: 'runTo', x: 1186 },
    { kind: 'jumpTo', x: 1340 },
    // Down the drop into the gallery, and walk it west.
    { kind: 'runTo', x: 1640, maxTicks: 200 },
    { kind: 'runTo', x: 1560, maxTicks: 100 },
    { kind: 'waitForSwitch', switchId: 'p2', maxTicks: 400 },
    // Through Gc; LP2 frees echo 2, which seizes again on P4 (Gd).
    { kind: 'runTo', x: 1420 },
    { kind: 'waitForClone', clone: 1, strain: 'none', maxTicks: 60 },
    { kind: 'runTo', x: 1330 },
    { kind: 'waitForSwitch', switchId: 'p4', maxTicks: 200 },
    // Through Gd and Ga; onto LP1 as K3 slams (K1 is jammed), so echo 1
    // walks back to P3 before the next.
    { kind: 'runTo', x: 1030 },
    { kind: 'waitForCrusher', id: 'k3', phase: 'glow' },
    { kind: 'waitForCrusher', id: 'k3', phase: 'slam' },
    { kind: 'runTo', x: 980 },
    { kind: 'waitForSwitch', switchId: 'p3', maxTicks: 200 },
    { kind: 'runTo', x: 720, maxTicks: 200 },
  ],
};
