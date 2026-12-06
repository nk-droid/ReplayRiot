import type { LaserDef, LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A thin roof slab (walk on top, walk under it). */
const slab = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 20,
  style: 'stone',
});

/** A glasshouse pane on the high route (cracks under weight, `glass.ts`). */
const pane = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: 260,
  width,
  height: 20,
  style: 'glass',
});

/** A pulse laser standing on a glasshouse rib (1 s on, 1 s off). */
const ribBeam = (id: string, x: number, offset: number): LaserDef => ({
  id,
  x1: x,
  y1: 110,
  x2: x,
  y2: 260,
  controlledBySwitchIds: [],
  pulse: { onTicks: 60, offTicks: 60, offsetTicks: offset },
});

const door = (
  id: string,
  x: number,
  y: number,
  height: number,
  switchId: string
): PlatformDef => ({
  id,
  x,
  y,
  width: 40,
  height,
  style: 'bridge',
  behavior: 'retract',
  controlledBySwitchId: switchId,
});

/**
 * Stage 29 · Moonlit Skyline (plans/campaign/stages/stage_029.md), the
 * optional vault: six screens of rooftops in three beacon segments, each
 * with a high road and a low road.
 * A, Chimney Row (no echoes): high, a 45° rung into the flue panel, bats bA1
 * and bA2 over the deck (stun or time them), the K2 hop, wire W-hA, and a
 * level shot from K3's top through drawbridge DB-A's rope; low, the gutter
 * tunnel under the deck: hop m-A1, ride m-A2 over the spikes, step onto the
 * nook so gargoyle G-A cuts the rope. Cross the Great Alley, touch B1.
 * B, Glasshouse Roofs: high, panes and pulse beams (wait on the ribs); low,
 * the star garden: a statue step in bed 1 that also shields the wired
 * landing, a ride on m-B over bed 2. Echo 1 leaps into the spiked trough as
 * the statue on heavy plate HP-B, you cut weight h-B onto it, gate G-B opens,
 * touch B2. (Low road: one more echo for the bed-1 statue.)
 * C, the Clock-Hand Spire: echo 1 fires the 4 s bullseye t-C 45° from the
 * start; you take the covered walk (stun sentinel s-C and run) or the ridge
 * (stun bC1 and bC2), reach spire door D-C while t-C burns, drop bat bS at
 * the exit ledge's foot and climb it.
 * The scripted run takes the high roads in A and B and the covered walk in C;
 * the low roads of A and B and the ridge of C were played through as checks.
 *
 * Changes for the engine:
 * - Glasshouse roof and ridge at y 260 (doc: 300). Under 20 px panes at 300
 *   a jump from the garden is capped at ~60 px and the bed-1 statue step
 *   couldn't reach the far path.
 * - Spike beds are 280 px (doc: 240; a coyote jump clears 245 px), and m-B
 *   is kept in bed 2 by two kerbs.
 * - Ribs are 60 px with the beam 45 px in, so you can wait on stone; beams
 *   rise 150 px so they can't be hopped. Panes 85–100 px.
 * - Segment A: the deck ends at 1480 (doc: 1560); the nook (1480–1520, 460)
 *   leads up onto a 40 px west bank (1520–1560, 420) that the fallen bridge
 *   meets (the doc's nook sat under the bridge). Kerbs split the gutter:
 *   m-A2 turns at 1388, more than 60 px from the nook, so it can't spring
 *   at whoever trips the nook wire; the gutter spikes are 1120–1400. DB-A's
 *   anchor is (1920, 230) (doc: 1960) so a level shot from most of K3's top
 *   reaches the rope; G-A hangs on a far tower at (1985, 180).
 * - Spire door D-C is 320 px tall (doc: 200): a jump from the ridge's east
 *   end cleared the doc's door with no bullseye.
 * - A hood (x 3940–3960, y 200–270) over the start floor: a level shot from
 *   the ridge or its stair lit t-C and you reached the door inside its 4 s
 *   without an echo. Echo 1's 45° shot passes under it.
 * Missing in the engine: Spirit Ink caches (all three, with the K3 flashing
 * panel, pane 3's planter and the spire panel P-C that only lead to them)
 * and beacon `requires` (geometry does it: B1 lies past DB-A, B2 past G-B).
 */
export const STAGE_029: LevelDef = {
  id: 'moonlit-skyline',
  dayLabel: 'Lv 29 • Vault • Rooftops',
  title: 'Moonlit Skyline',
  subtitle: 'The whole rooftop district, high road or low.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 5760,
  maxClones: 2,
  // The doc asks 4 Region 2 fragments, but only stages 21 and 22 hold one
  // before this vault (17–20 and 24–28 have none), and a vault must open
  // with the fragments found before it (`chamberSecrets.test.ts`). Raise it
  // back to 4 if those stages get theirs.
  vaultUnlock: { region: 2, goldFragments: 2 },
  parAttempts: 8,
  parTimeMs: 70000,
  parMoves: 90,
  echoVault: false,
  teaches: [],
  quiver: { stun: 3, resonance: 0 },
  spawn: spawnOn(46, 420),
  segments: [
    {
      id: 'chimney-row',
      title: 'Chimney Row',
      spawn: spawnOn(46, 420),
      maxClones: 2,
      beacon: { x: 1880, y: 420 },
    },
    {
      id: 'glasshouse-roofs',
      title: 'Glasshouse Roofs',
      spawn: spawnOn(1866, 420),
      maxClones: 2,
      beacon: { x: 3800, y: 420 },
    },
    {
      id: 'clock-hand-spire',
      title: 'The Clock-Hand Spire',
      spawn: spawnOn(3786, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    // ---- Segment A: Chimney Row (x 0–1920).
    block('roof-s', 25, 420, 535),
    // The deck: the high route walks its top, its underside roofs the gutter.
    block('deck', 600, 300, 880, 120),
    block('k2', 840, 220, 80, 80),
    block('k3', 1120, 220, 80, 80),
    // The gutter tunnel (80 px tall) and its kerbs (the mites turn at them).
    block('gutter', 560, 500, 920, 40),
    block('kerb-w', 600, 484, 16, 16),
    block('kerb-m', 1060, 484, 16, 16),
    block('kerb-e', 1400, 484, 16, 16),
    block('nook', 1480, 460, 40, 80),
    block('bank-w', 1520, 420, 40, 120),
    // The Great Alley (x 1560–1840) under drawbridge DB-A; the far ledge.
    block('far-ledge', 1840, 420, 280),
    block('far-tower', 1990, 0, 50, 200),
    // ---- Segment B: Glasshouse Roofs (x 1920–3840).
    ledge('stair-1', 2000, 380, 40),
    ledge('stair-2', 2040, 340, 40),
    ledge('stair-3', 2080, 300, 40),
    pane('gl-1', 2120, 95),
    slab('rib-1', 2215, 260, 60),
    pane('gl-2', 2275, 100),
    slab('rib-2', 2375, 260, 60),
    pane('gl-3', 2435, 100),
    slab('rib-3', 2535, 260, 60),
    pane('gl-4', 2595, 100),
    slab('rib-4', 2695, 260, 60),
    pane('gl-5', 2755, 85),
    // The star garden (the low route) under the glass.
    block('garden', 2120, 420, 960),
    block('kerb-b2w', 2600, 404, 20, 16),
    block('kerb-b2e', 2900, 404, 20, 16),
    // The ridge: a slab over the garden's east end, steps up from the
    // garden, then solid to the trough.
    slab('ridge-slab', 2840, 260, 140),
    ledge('ridge-step-1', 2980, 380, 40),
    ledge('ridge-step-2', 3020, 340, 40),
    ledge('ridge-step-3', 3060, 300, 20),
    block('ridge', 3080, 260, 280),
    // The trough (HP-B at its bottom), the floor beyond and gate G-B.
    block('trough', 3360, 500, 80),
    block('beyond', 3440, 420, 520),
    door('gate-b', 3600, 220, 200, 'hp-b'),
    // ---- Segment C: the Clock-Hand Spire (x 3840–5760).
    block('beacon-tower', 3840, 0, 20, 260),
    block('tower-hood', 3940, 200, 20, 70),
    ledge('spire-stair-1', 4080, 380, 40),
    ledge('spire-stair-2', 4120, 340, 40),
    ledge('spire-stair-3', 4160, 300, 40),
    slab('ridge-c-w', 4200, 260, 200),
    block('covered-roof', 4400, 260, 400, 100),
    slab('ridge-c-e', 4800, 260, 200),
    block('spire-floor', 3960, 420, 1760),
    door('door-c', 5160, 100, 320, 't-c'),
    block('exit-ledge', 5440, 300, 304),
    block('spire-wall', 5744, 0, 16),
  ],
  switches: [
    {
      id: 'hp-b',
      x: 3360,
      y: 500,
      width: 80,
      color: 'amber',
      label: 'Gate',
      weight: 2,
      wirePoints: [
        { x: 3400, y: 500 },
        { x: 3450, y: 500 },
        { x: 3450, y: 200 },
        { x: 3620, y: 200 },
        { x: 3620, y: 220 },
      ],
    },
  ],
  lasers: [
    ribBeam('lb-1', 2260, 0),
    ribBeam('lb-2', 2420, 60),
    ribBeam('lb-3', 2580, 0),
    ribBeam('lb-4', 2740, 60),
  ],
  spikes: [
    { id: 'sp-gutter', x: 1120, y: 500, width: 280, orientation: 'up' },
    { id: 'sp-b1', x: 2220, y: 420, width: 280, orientation: 'up' },
    { id: 'sp-b2', x: 2620, y: 420, width: 280, orientation: 'up' },
    { id: 'sp-trough', x: 3360, y: 500, width: 80, orientation: 'up' },
  ],
  crates: [
    // Weight h-B over the trough's right half; its peg line (x 3500) is cut
    // by a level shot from the ridge's end or the floor beyond.
    {
      id: 'h-b',
      x: 3400,
      y: 340,
      size: 40,
      material: 'iron',
      rope: [
        { x: 3420, y: 340 },
        { x: 3420, y: 120 },
        { x: 3500, y: 120 },
        { x: 3500, y: 420 },
      ],
    },
  ],
  sentinels: [
    {
      id: 's-c',
      x: 4600,
      y: 394,
      minX: 4440,
      maxX: 4760,
      speed: 90,
      radius: 26,
    },
  ],
  key: null,
  tripwires: [
    { id: 'w-ha', x1: 1000, x2: 1040, y: 290, trapIds: ['g-ha'] },
    { id: 'w-la', x1: 1484, x2: 1516, y: 450, trapIds: ['g-a'] },
    { id: 'w-b', x1: 2920, x2: 3040, y: 410, trapIds: ['g-b1'] },
  ],
  arrowTraps: [
    { id: 'g-ha', x: 1115, y: 275, dir: -1 },
    { id: 'g-a', x: 1985, y: 180, dir: -1 },
    { id: 'g-b1', x: 2225, y: 395, dir: 1 },
  ],
  panels: [
    { id: 'p-a', x: 576, y: 300, width: 24, height: 120 },
    // K3's flashing stops above G-hA's muzzle (1115, 275): any lower and it
    // swallows the gargoyle's arrow and disarms wire W-hA.
    { id: 'p-k3', x: 1096, y: 230, width: 24, height: 30 },
    { id: 'p-c', x: 5720, y: 80, width: 24, height: 220 },
  ],
  inkCaches: [
    { id: 'ink-a', x: 1160, y: 196, amount: 25 },
    { id: 'ink-b', x: 2515, y: 396, amount: 25 },
    { id: 'ink-c', x: 5705, y: 110, amount: 25 },
  ],
  drawbridges: [
    {
      id: 'db-a',
      hingeX: 1840,
      y: 420,
      length: 280,
      side: -1,
      anchor: { x: 1920, y: 230 },
    },
  ],
  mites: [
    { id: 'm-a1', x: 800, y: 500, dir: -1 },
    { id: 'm-a2', x: 1200, y: 500, dir: 1 },
    { id: 'm-b', x: 2700, y: 420, dir: 1 },
  ],
  bats: [
    { id: 'ba-1', minX: 640, maxX: 820, y: 240, startX: 700, dir: 1 },
    { id: 'ba-2', minX: 1240, maxX: 1440, y: 240, startX: 1300, dir: 1 },
    { id: 'bc-1', minX: 4280, maxX: 4520, y: 200, startX: 4400, dir: 1 },
    { id: 'bc-2', minX: 4680, maxX: 4920, y: 200, startX: 4800, dir: -1 },
    { id: 'bs', minX: 5360, maxX: 5440, y: 340, startX: 5400, dir: 1 },
  ],
  racks: [
    { id: 'rack-a', x: 300, y: 380 },
    { id: 'rack-c', x: 3880, y: 380 },
  ],
  targets: [{ id: 't-c', x: 3860, y: 240, ticks: 240 }],
  exit: {
    x: 5640,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Each segment has a high road and a low road. Pick the one that suits you.',
    'The trough is spiked: only stone and iron rest on its plate.',
    'The spire door answers the bullseye on the beacon tower for 4 s. Leave an echo to fire it late.',
  ],
};

/** Segment B's high route: up the stair, across the glasshouse roof between beams, onto the ridge. */
const GLASSHOUSE: WaypointAction[] = [
  { kind: 'runTo', x: 1990 },
  { kind: 'jumpTo', x: 2020 },
  { kind: 'jumpTo', x: 2060 },
  { kind: 'jumpTo', x: 2100 },
  { kind: 'jumpTo', x: 2150 },
  { kind: 'runTo', x: 2235 },
  { kind: 'waitForLaser', laserId: 'lb-1', on: true },
  { kind: 'waitForLaser', laserId: 'lb-1', on: false },
  { kind: 'runTo', x: 2395 },
  { kind: 'waitForLaser', laserId: 'lb-2', on: true },
  { kind: 'waitForLaser', laserId: 'lb-2', on: false },
  { kind: 'runTo', x: 2555 },
  { kind: 'waitForLaser', laserId: 'lb-3', on: true },
  { kind: 'waitForLaser', laserId: 'lb-3', on: false },
  { kind: 'runTo', x: 2715 },
  { kind: 'waitForLaser', laserId: 'lb-4', on: true },
  { kind: 'waitForLaser', laserId: 'lb-4', on: false },
  { kind: 'runTo', x: 2960 },
  { kind: 'jumpTo', x: 3110 },
];

export const STAGE_029_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [],
      finalPlayer: [
        // The flue rung, then up onto the deck.
        { kind: 'runTo', x: 515 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 530 },
        { kind: 'jumpTo', x: 556 },
        { kind: 'jumpTo', x: 640 },
        // Bat bA1 dips over the deck: drop it with a level shot.
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 228 },
        { kind: 'fire' },
        { kind: 'runTo', x: 820 },
        { kind: 'jumpTo', x: 880 },
        { kind: 'jumpTo', x: 960 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'jumpTo', x: 1190 },
        // From K3's top: drop bA2 as it rises into the line, then level
        // through DB-A's rope.
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1470 },
        { kind: 'jumpTo', x: 1540 },
        { kind: 'waitForDrawbridge', id: 'db-a' },
        { kind: 'runTo', x: 1880 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Leaps into the spiked trough: the statue on HP-B',
          actions: [
            ...GLASSHOUSE,
            { kind: 'runTo', x: 3340 },
            { kind: 'jumpTo', x: 3376 },
          ],
        },
      ],
      finalPlayer: [
        ...GLASSHOUSE,
        { kind: 'runTo', x: 3330 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForSwitch', switchId: 'hp-b' },
        { kind: 'jumpTo', x: 3480 },
        { kind: 'runTo', x: 3800 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Lights the spire bullseye as you reach the door',
          actions: [
            { kind: 'runTo', x: 4021 },
            { kind: 'face', dir: -1 },
            { kind: 'waitUntil', tick: 300 },
            { kind: 'fire', up: true },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 4380 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 5100, maxTicks: 400 },
        { kind: 'waitForSwitch', switchId: 't-c' },
        { kind: 'runTo', x: 5300 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 425 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 5360 },
        { kind: 'jumpTo', x: 5386 },
        { kind: 'jumpTo', x: 5480 },
        { kind: 'runTo', x: 5640 },
      ],
    },
  ],
};
