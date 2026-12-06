import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 8 · Thread the Needle (plans/daily/challenges/daily_008.md). A
 * 4 s timer bullseye on the east wall behind two orbiting gear slabs; five
 * gates on the gallery answer it (sun open while it burns, moon while it
 * sleeps), so it must be lit three separate times. Echo 1 fires a led 45°
 * shot from the near hanging seat W1, echo 2 one from the far seat W2 after
 * the first light dies (the far seat's arrow cuts both ropes, so near seat
 * first), and you fire the third, level, from the gallery's end.
 *
 * Each body carries one arrow (the doc's quiver is 3): in the engine an
 * archer can hop off a falling seat, so with spare arrows one echo could
 * fire from W1, land on W2 and fire again, and the chamber would need only
 * one echo.
 */
export const DAILY_008: LevelDef = {
  id: 'daily-008-thread-the-needle',
  dayLabel: 'Daily 16 • Volley',
  title: 'Thread the Needle',
  subtitle: 'Shoot at the gap that will be there.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 18000,
  parMoves: 24,
  echoVault: false,
  quiver: { stun: 1, resonance: 0 },
  spawn: spawnOn(200, 480),
  platforms: [
    block('ceiling', 0, 0, 960, 40),
    block('wall-w', 0, 40, 40, 500),
    block('wall-e', 920, 40, 40, 500),
    block('g', 40, 480, 520),
    block('st-a', 40, 400, 80, 80),
    ledge('st-b', 80, 320, 80),
    ledge('st-c', 40, 260, 60),
    block('shelf', 160, 200, 460, 20),
    block('lintel', 160, 40, 460, 40),
    {
      id: 'sd1',
      x: 220,
      y: 80,
      width: 20,
      height: 120,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 't-eye',
    },
    {
      id: 'md1',
      x: 310,
      y: 80,
      width: 20,
      height: 120,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 't-eye',
    },
    {
      id: 'sd2',
      x: 410,
      y: 80,
      width: 20,
      height: 120,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 't-eye',
    },
    {
      id: 'md2',
      x: 490,
      y: 80,
      width: 20,
      height: 120,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 't-eye',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    {
      id: 'w1',
      x: 690,
      y: 400,
      size: 40,
      rope: [
        { x: 710, y: 400 },
        { x: 710, y: 330 },
        { x: 920, y: 330 },
      ],
    },
    {
      id: 'w2',
      x: 600,
      y: 480,
      size: 40,
      rope: [
        { x: 620, y: 480 },
        { x: 620, y: 220 },
      ],
    },
  ],
  sentinels: [],
  key: null,
  targets: [{ id: 't-eye', x: 900, y: 180, ticks: 240 }],
  movers: [
    {
      id: 'gear-a',
      mode: 'orbit',
      center: { x: 760, y: 240 },
      radius: 60,
      width: 120,
      height: 20,
      periodTicks: 240,
      phaseDeg: 0,
      dir: -1,
    },
    {
      id: 'gear-b',
      mode: 'orbit',
      center: { x: 760, y: 240 },
      radius: 60,
      width: 120,
      height: 20,
      periodTicks: 240,
      phaseDeg: 180,
      dir: -1,
    },
  ],
  exit: {
    x: 550,
    y: 200,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t-eye'],
    requiresKey: false,
  },
  hints: [
    'Shoot at the gap that will be there when the arrow arrives, not the one you see.',
    'Sun gates open while the bullseye burns, moon gates while it sleeps: light it three times.',
    'Near seat first: the far seat’s arrow cuts both ropes.',
    'One arrow each. Fire the last one from the end of the gallery.',
  ],
};

// Release windows in the engine (ticks mod 120, 45° shots from the toe-marks,
// level from M3): W1 2–22, W2 110–130, M3 77–130. Lit spans: L1 277–516,
// L2 638–877, L3 from 962.
export const DAILY_008_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Near seat: lights the first sun',
      actions: [
        // Across the slot onto W2, up to W1's toe-mark; release 252.
        { kind: 'runTo', x: 615 },
        { kind: 'jumpTo', x: 699 },
        { kind: 'waitUntil', tick: 236 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Far seat: lights the second sun',
      actions: [
        // Waits on W2's toe-mark (W1's arrow never crosses its rope);
        // release 601, after the first light has died.
        { kind: 'runTo', x: 619 },
        { kind: 'waitUntil', tick: 585 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    // Stairs A, B, C to the gallery; lean on each gate until it opens.
    { kind: 'runTo', x: 140 },
    { kind: 'jumpTo', x: 80 },
    { kind: 'jumpTo', x: 100 },
    { kind: 'jumpTo', x: 70 },
    { kind: 'jumpTo', x: 190 },
    { kind: 'runTo', x: 290, maxTicks: 400 },
    { kind: 'runTo', x: 370, maxTicks: 400 },
    { kind: 'runTo', x: 460, maxTicks: 400 },
    { kind: 'runTo', x: 600, maxTicks: 400 },
    // M3: the level shot, released 934; step back into the portal.
    { kind: 'waitUntil', tick: 933 },
    { kind: 'fire' },
    { kind: 'runTo', x: 560, maxTicks: 200 },
  ],
};
