import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge } from './build';

/**
 * Stage 68 · Reflections (plans/campaign/stages/stage_068.md). A tall
 * light-well of silvered mirrors. One red beam from LE folds through M2
 * and M3 into two rows (A at y 820, C at y 700) with a column between: it
 * is one laser, and its breaker is the bullseye TL, hidden in a slot in the
 * ceiling over the archers' floor. Only an arrow banked straight up off the
 * floor mirror M1 reaches it, and every row goes dark for 1.5 s.
 *
 * - Echo 1 stands on plate PG (portcullis G1 stays up while it does),
 *   then banks the first darkness off M1 just as you reach F1: you jump
 *   through row A onto L2.
 * - Echo 2 banks the second darkness off M1 as you reach L2b's end: you
 *   jump through row C onto L3.
 * - You climb to L5 and bank your own arrow straight down off M4 into the
 *   timer bullseye T2 lying on L4: G2 rises for 4 s while you climb L6 and
 *   L7 and jump through it onto the exit ledge.
 *
 * Changes from the doc (its two echoes both died as laser shorts; no echo
 * may die in the intended solution):
 * - The beam is broken by TL, a timer bullseye (90 ticks) in the slot over
 *   M1 where the doc had T1 (the bank-up miniature is now the beam's
 *   breaker). The echoes are its archers. Shorts still work (a run that
 *   dies in a row darkens it for 2 s too), they're just not needed. At
 *   120 ticks a fast runner crossed both rows in one darkness (116 ticks).
 * - Every actor carries one Stun Arrow, not recovered (doc: quiver 4). With
 *   more, one echo banked both darknesses.
 * - G1 is held up by plate PG on the archers' floor (doc: latched by T1).
 *   Otherwise a lone echo could bank one darkness and then walk up and die
 *   in a row for the second, and the other echo wasn't needed.
 * - L2 is a one-way ledge (doc: stone): it overhangs F1, and M2 the rest,
 *   so from F1 the only way onto it is up through it.
 * - Step S1's top is y 970 (doc 960): a full jump from it onto F1 put
 *   your head into row A; now it peaks 4 px under the beam.
 * - The exit ledge E is one piece of stone (doc: a slot for the secret).
 * - The gold cage's bars lift with G2 (on T2, not the doc's latch TS: with
 *   one arrow each nobody has one to spare for TS, mirror M5 is left out).
 *   Grab the gold off E inside T2's 4 s, then drop back out before the
 *   bars come down.
 * - Left out: the silhouette panel decals, the emitter's
 *   draining-hourglass overlay and the bounce sparks' art (the client
 *   draws its own).
 */
export const STAGE_068: LevelDef = {
  id: 'reflections',
  dayLabel: 'Lv 68 • Mirrors',
  title: 'Reflections',
  subtitle: 'Bank it off the silver. One beam, every row.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 16000,
  parMoves: 30,
  echoVault: true,
  corruption: true,
  teaches: ['mirror-reflector'],
  quiver: { stun: 1, resonance: 0, recover: false },
  chain: { tier: 1, ratchet: true },
  rewardRelicId: 'mirror-charm',
  spawn: { x: 80, y: 1002 },
  platforms: [
    block('rf-wall-l', 0, 0, 25, 1080),
    block('rf-wall-r', 935, 0, 25, 1080),
    block('rf-f0', 25, 1040, 910, 40),
    // The archers' ceiling, with the slot over M1 (x 340–380).
    { id: 'rf-ceil-a', x: 25, y: 880, width: 315, height: 20, style: 'stone' },
    { id: 'rf-ceil-b', x: 380, y: 880, width: 220, height: 20, style: 'stone' },
    {
      id: 'gate-1',
      x: 600,
      y: 900,
      width: 40,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'pg',
      behavior: 'retract',
      skin: 'portcullis',
    },
    { id: 'rf-s1', x: 700, y: 970, width: 80, height: 70, style: 'stone' },
    { id: 'rf-f1', x: 800, y: 880, width: 135, height: 160, style: 'stone' },
    // Between the rows (L2 is one-way: you jump up through it from F1),
    // then above row C.
    ledge('rf-l2', 520, 800, 360),
    { id: 'rf-l2b', x: 380, y: 760, width: 140, height: 20, style: 'stone' },
    { id: 'rf-l3', x: 200, y: 680, width: 180, height: 20, style: 'stone' },
    // The climb to the exit.
    { id: 'rf-l4', x: 420, y: 600, width: 220, height: 20, style: 'stone' },
    { id: 'rf-l5', x: 160, y: 520, width: 220, height: 20, style: 'stone' },
    { id: 'rf-l6', x: 420, y: 440, width: 220, height: 20, style: 'stone' },
    { id: 'rf-l7', x: 160, y: 360, width: 280, height: 20, style: 'stone' },
    { id: 'rf-e', x: 25, y: 280, width: 175, height: 20, style: 'stone' },
    {
      id: 'gate-2',
      x: 200,
      y: 180,
      width: 20,
      height: 100,
      style: 'bridge',
      controlledBySwitchId: 't2',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // The lintel: nothing vaults over G2.
    { id: 'rf-lintel', x: 200, y: 0, width: 20, height: 180, style: 'stone' },
    {
      id: 'rf-cage-ledge',
      x: 100,
      y: 200,
      width: 60,
      height: 20,
      style: 'stone',
    },
    // The cage's bars stand on its ledge and lift only while T2 runs.
    {
      id: 'rf-cage-w',
      x: 100,
      y: 140,
      width: 6,
      height: 60,
      style: 'bridge',
      controlledBySwitchId: 't2',
      behavior: 'retract',
      skin: 'portcullis',
    },
    {
      id: 'rf-cage-e',
      x: 154,
      y: 140,
      width: 6,
      height: 60,
      style: 'bridge',
      controlledBySwitchId: 't2',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  mirrors: [
    { id: 'm1', x: 340, y: 1000, angle: 45 },
    { id: 'm2', x: 880, y: 800, angle: 45 },
    { id: 'm3', x: 880, y: 680, angle: 135 },
    { id: 'm4', x: 580, y: 481, angle: 135 },
  ],
  lasers: [
    {
      id: 'le',
      x1: 25,
      y1: 820,
      x2: 880,
      y2: 820,
      controlledBySwitchIds: ['tl'],
      reflect: true,
    },
  ],
  targets: [
    { id: 'tl', x: 360, y: 890, ticks: 90, facing: 'down' },
    { id: 't2', x: 600, y: 600, ticks: 240, facing: 'up' },
  ],
  switches: [
    {
      id: 'pg',
      x: 200,
      y: 1040,
      width: 80,
      color: 'amber',
      label: 'PG',
      wirePoints: [
        { x: 240, y: 1040 },
        { x: 240, y: 1056 },
        { x: 620, y: 1056 },
        { x: 620, y: 1040 },
      ],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 130, y: 176 },
  exit: {
    x: 60,
    y: 280,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Mirrors turn arrows and lasers by a right angle.',
    'It’s one beam: while the slot bullseye glows, every row is dark.',
    'One arrow each. Two darknesses need two archers.',
    'Between the rows, keep your head down: hop, don’t jump.',
  ],
};

export const STAGE_068_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds PG for G1, banks the first darkness off M1',
      actions: [
        { kind: 'runTo', x: 240 },
        { kind: 'waitUntil', tick: 215 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Banks the second darkness off M1',
      actions: [
        { kind: 'runTo', x: 160 },
        { kind: 'waitUntil', tick: 345 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 310 },
    { kind: 'jumpTo', x: 420 },
    { kind: 'runTo', x: 680 },
    { kind: 'jumpTo', x: 740 },
    { kind: 'jumpTo', x: 840 },
    // Row A: wait for the dark, then up onto L2.
    { kind: 'waitForSwitch', switchId: 'tl', maxTicks: 200 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 540 },
    // Between the rows, hop low: a full jump puts your head in row C.
    { kind: 'jumpTo', x: 440, holdJumpTicks: 3 },
    // Row C: wait for the second dark, then up onto L3.
    { kind: 'waitForSwitch', switchId: 'tl', maxTicks: 200 },
    { kind: 'jumpTo', x: 330 },
    { kind: 'jumpTo', x: 470 },
    { kind: 'jumpTo', x: 300 },
    // The bank-down into T2, then the climb through G2.
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'jumpTo', x: 480 },
    { kind: 'runTo', x: 560 },
    { kind: 'jumpTo', x: 330 },
    { kind: 'runTo', x: 280 },
    { kind: 'jumpTo', x: 110 },
    { kind: 'runTo', x: 60, maxTicks: 60 },
  ],
};
