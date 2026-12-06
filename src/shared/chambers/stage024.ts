import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 24 · First Light (plans/campaign/stages/stage_024.md), the bow's
 * first night on the Archery Roofs. A level shot lights the painted
 * bullseye on shutter 1; a 45° shot from the pit's edge lights the high one
 * on the pillar and runs the bridge out. Refill at the rack, stun the
 * sentinel in the 60 px covered walk and run through. The far gate is
 * wired to the hourglass bullseye by the start (lit 4 s): echo 1 stands on
 * chalk mark A and fires it 45° as you reach the gate.
 *
 * Fix to the doc's layout: the pit is 280 px (floor 1 ends at x 520, doc:
 * 560). At 240 px a coyote jump cleared it, and at 260 an echo's head did,
 * skipping the 45° shot. Chalk mark B is now centre x 499–531.
 * Not built: the gold fragment and the chalk-mark decals (the secret
 * bullseye and bridge to the roof top are in, with nothing up there yet).
 */
export const STAGE_024: LevelDef = {
  id: 'first-light',
  dayLabel: 'Lv 24 • Archery Roofs',
  title: 'First Light',
  subtitle: 'Every arrow opens something. One of them is fired by your past.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 1920,
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 11000,
  parMoves: 16,
  echoVault: false,
  teaches: ['bow', 'quiver-rack'],
  quiver: { stun: 3, resonance: 0 },
  rewardRelicId: 'pendulum-sigil',
  spawn: spawnOn(60, 420),
  platforms: [
    block('wall', 0, 0, 40),
    // Floor 1 ends at x 520 (doc: 560): a 240 px pit fell to a coyote jump.
    block('f1', 40, 420, 480),
    block('f2', 800, 420, 1080),
    // The hanging pillar (walk under it); t-2 is on its left face.
    block('pillar', 800, 60, 40, 240),
    // The covered roof walk: 60 px under it, its top 160 px up.
    block('roof', 1040, 260, 400, 100),
    block('end', 1880, 0, 40),
    {
      id: 'sh-1',
      x: 360,
      y: 220,
      width: 40,
      height: 200,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 't-1',
    },
    {
      id: 'br-1',
      x: 520,
      y: 420,
      width: 280,
      height: 20,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 't-2',
    },
    {
      id: 'br-secret',
      x: 1440,
      y: 340,
      width: 80,
      height: 20,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 't-secret',
    },
    {
      id: 'sh-exit',
      x: 1720,
      y: 220,
      width: 40,
      height: 200,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 't-exit',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      id: 's-roof',
      x: 1240,
      y: 394,
      minX: 1080,
      maxX: 1400,
      speed: 80,
      radius: 22,
    },
  ],
  key: null,
  targets: [
    // Painted on shutter 1 at bow height.
    { id: 't-1', x: 360, y: 401, ticks: 0, latch: true },
    // High on the pillar: a 45° shot from chalk mark B (centre x 499–531).
    { id: 't-2', x: 800, y: 140, ticks: 0, latch: true },
    // The hourglass ring: 45° facing left from chalk mark A (centre x 181–241).
    { id: 't-exit', x: 40, y: 240, ticks: 240 },
    // Under the roof's eave: 45° facing left from chalk mark C (centre x 1501–1561).
    { id: 't-secret', x: 1440, y: 320, ticks: 0, latch: true },
  ],
  racks: [{ id: 'rack-1', x: 880, y: 380 }],
  exit: {
    x: 1790,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Tap {fire}: a level shot. The bullseye on the shutter is at bow height.',
    'Hold {fire}, then let go: 45° up. Try it from the pit’s edge.',
    'Stun the sentinel from outside its walk, then run straight through.',
    'The hourglass target holds the far gate 4 s. Leave an echo on the chalk mark to fire it late.',
  ],
};

export const STAGE_024_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Fires the hourglass bullseye as you reach the gate',
      actions: [
        { kind: 'runTo', x: 205 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 445 },
        { kind: 'fire', up: true },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 10 },
    { kind: 'fire' },
    { kind: 'runTo', x: 515 },
    { kind: 'fire', up: true },
    { kind: 'waitForSwitch', switchId: 't-2' },
    { kind: 'runTo', x: 880 },
    { kind: 'runTo', x: 1000 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1795, maxTicks: 600 },
  ],
};
