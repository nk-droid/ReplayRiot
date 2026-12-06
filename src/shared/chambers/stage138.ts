import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Now glass (amber): only the live runner meets it; echoes walk through. */
const nowGlass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  solidFor: 'runner',
});

/** Echo glass (cyan): only echoes meet it; you walk through. */
const echoFence = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: 312,
  width: 12,
  height: 108,
  style: 'stone',
  solidFor: 'echoes',
});

const SEALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/**
 * Stage 138 · Seven Seals (plans/campaign/stages/stage_138.md). The Eclipse
 * Gate's inner door is bound by seven seals (`gateSeals.ts`), each snapping
 * only to the skill it was forged against. Seals snap for good and survive
 * the beacon (B1 needs I–IV); the door opens when all seven are broken.
 *
 * Segment A (seals I–IV):
 * - Echo 1 hops the step, walks into the amber cell's wall for a beat and
 *   steps back: on replay it walks through the now glass onto P-I (I) with
 *   its memory 43 px behind (under the 48 px snag), and the two meet again
 *   at the step. It hops the cell, takes the hot lane and drops into the
 *   loop pit: the Loop field fractures it there and its pacing presses P-III
 *   on every pass (III).
 * - Echo 2 waits a beat (so it crosses P-II after TB-II's sand), runs the
 *   lane, clears the echo fence from the lane's end, hops the live node and
 *   binds AN to socket A from between them (half of IV).
 * - You drop onto TB-II, race the hasted lane over the pit onto P-II with
 *   0.43 s to spare (II), hook AN from its west and bind it 45° to socket B
 *   (IV, with echo 2's bind), hop the node and light B1.
 * Segment B (seals V–VII):
 * - You fire Heavy at the pane, Heavy at the ice, Stun at the freed T-V (V).
 * - Echo 2 unmakes the mote with a Resonance Arrow from the pit's lip and
 *   drops onto P-VI: 4 s later VI snaps (its recording ends on landing).
 * - Echo 1 crosses the second fence with a level jump-shot that stuns TU
 *   from outside its reach, slips under it and climbs the decoy ledge: TU
 *   wakes onto it, its tail ring swings west, and you hook it 45° from post
 *   α and tie there. 2.5 s later its bolt latches T-VII along α → TU (VII).
 *
 * Changes from the doc:
 * - Seal I's cell is low (walls y 340–420, roof top 326; doc 300–420, roof
 *   284): nobody could get past the doc's cell. P-I starts at x 276 (doc
 *   280): the echo must stop on it within 48 px of the wall it was recorded
 *   against, or it snags. A step (x 120–180) is the meeting wall and the
 *   way onto the roof.
 * - Seal III's plate is in a 110 px pit (x 1300–1400, floor y 530) under the
 *   Loop field, not on the floor with a stub: whoever presses it is trapped
 *   there, so one echo can't do III and anything after it. An echo fence
 *   (echo glass x 1400–1412, top y 312) stands on the far lip: echoes cross
 *   it only from the lane's end, never back, so one echo can't bind at IV
 *   and then come back to the pit. The lane ends at x 1260 (doc 1260) and
 *   is iron, as are the pit rims and the node's pylon (no Anchor ring lets a
 *   runner climb out of the pit). TB-II is a 230-tick floor button (doc a
 *   240-tick wall button you press with your body): with 240 the floor
 *   route was only 13 ticks short; now 23, the lane 26 ticks spare.
 * - Seal IV: AN at (1660, 386) on a 16 px iron pylon (doc (1600, 400)), so
 *   a jump in the loop pit can't hook it; echo 2 binds from between AN and
 *   SK-A (doc: from x 1520, where its second hook bit AN itself); SK-B is at
 *   (1765, 240), 45° from your stand at x 1604.
 * - No Quick-Release before B1: binds don't cross beacons (the doc's "spent
 *   chain" never happens; each segment starts with a fresh chain).
 * - Seal V: the pane (x 2160–2170, y 284–376) and the ice block sit in a
 *   stone niche open only to the west, so every line to the block crosses
 *   the pane. T-V is at the block's centre (2208, 308); the block encases
 *   it (`IceBlockDef.encases`).
 * - Seal VI: P-VI is the floor of an 80 px pit (x 2440–2520, y 530) and the
 *   mote bobs in it (2480, 395 ↔ 505), so whoever holds the plate is
 *   trapped: no echo holds VI and then plays the decoy. A second echo fence
 *   (x 2760, with an iron step west of it) lets echoes east, never back.
 * - Seal VII: the doc's α (260 px from TU) can't hook the ring: a hook flies
 *   level or 45°. TU stays at (3200, 300); α is the 45° hook spot (x 3080)
 *   and its line to TU hits T-VII at (3420, 115) (doc (3600, 100)). β is at
 *   x 3170, walked to with the chain slack. The doc's decoy dies to a bolt:
 *   here echo 1 stuns TU from outside its reach, stands on a ledge east of
 *   it (x 3290–3350, y 340; nearer than α) and the tie lands before TU's
 *   first bolt, so no echo dies. Seal VII takes only a turret bolt
 *   (`by: 'bolt'`); an arrow on T-VII doesn't count.
 * - The door (x 3700–3740) runs from the world's top to the floor (doc
 *   from y 60) and listens to the seven seal circuits.
 * - Gold: the doc's cage on the β line could be cut by any 45° arrow. It
 *   hangs at (3268, 94) in a stone hood open below; only the steep β line
 *   (knot → TU) reaches its rope. Tie at β, wait for the bolt, walk back to
 *   α, recall, re-hook and tie at α while echo 1 still holds TU's eye.
 */
export const STAGE_138: LevelDef = {
  id: 'eclipse-seven-seals',
  dayLabel: 'Lv 138 • Eclipse Gate',
  title: 'Seven Seals',
  subtitle: 'Seven locks, seven masters, two echoes and one chain.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 22000,
  parMoves: 70,
  teaches: [],
  echoVault: true,
  corruption: true,
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  spawn: spawnOn(60, 420),
  segments: [
    {
      id: 'seals-i-iv',
      title: 'Seals I–IV',
      spawn: spawnOn(60, 420),
      maxClones: 2,
      beacon: { x: 1880, y: 420 },
      requires: { seals: ['I', 'II', 'III', 'IV'] },
    },
    {
      id: 'seals-v-vii',
      title: 'Seals V–VII',
      spawn: spawnOn(1866, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    // Segment A.
    block('fl-a1', 0, 420, 1290),
    { ...block('rim-iii-w', 1290, 420, 10), material: 'metal' },
    block('step-i', 120, 380, 60, 40),
    nowGlass('ng-iw', 240, 340, 16, 80),
    nowGlass('ng-ie', 384, 340, 16, 80),
    block('roof-i', 240, 326, 160, 14),
    { ...block('lane-ii', 560, 340, 700, 20), material: 'metal' },
    block('pit-iii', 1300, 530, 100, 10),
    echoFence('fence-a', 1400),
    { ...block('rim-iii-e', 1400, 420, 10), material: 'metal' },
    block('fl-a2', 1410, 420, 510),
    { ...block('pylon-iv', 1640, 404, 40, 16), material: 'metal' },
    // Segment B.
    block('fl-b1', 1920, 420, 510),
    { ...block('rim-vi-w', 2430, 420, 10), material: 'metal' },
    {
      id: 'gp-v',
      x: 2160,
      y: 284,
      width: 10,
      height: 92,
      style: 'glass',
    },
    block('niche-v-top', 2180, 272, 64, 16),
    block('niche-v-back', 2228, 288, 16, 40),
    block('niche-v-shelf', 2180, 328, 64, 12),
    block('pit-vi', 2440, 530, 80, 10),
    { ...block('rim-vi-e', 2520, 420, 10), material: 'metal' },
    block('fl-b2', 2530, 420, 1310),
    { ...block('step-vi', 2700, 380, 60, 40), material: 'metal' },
    echoFence('fence-b', 2760),
    block('decoy-ledge', 3290, 340, 60, 20),
    // The gold's hood: only a steep line from below reaches its rope.
    block('hood-w', 3242, 30, 10, 78),
    block('hood-e', 3284, 30, 10, 90),
    block('hood-top', 3242, 20, 52, 10),
    {
      id: 'door-d7',
      x: 3700,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      // One circuit per seal (`gateSeals.ts`): open once all seven snap.
      controlledBySwitchIds: SEALS.map((id) => `seal:${id}`),
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    {
      id: 'P-I',
      x: 276,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Seal I',
      wirePoints: [],
    },
    {
      id: 'P-III',
      x: 1335,
      y: 530,
      width: 30,
      color: 'amber',
      label: 'Seal III',
      wirePoints: [],
    },
    {
      id: 'P-II',
      x: 1500,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Seal II',
      wirePoints: [],
    },
    {
      id: 'P-VI',
      x: 2440,
      y: 530,
      width: 80,
      color: 'amber',
      label: 'Seal VI',
      wirePoints: [],
    },
  ],
  timerSwitches: [{ id: 'TB-II', x: 460, y: 420, durationTicks: 230 }],
  hasteFields: [{ id: 'hf-ii', x: 560, y: 220, width: 700, height: 120 }],
  riftFields: [
    {
      id: 'rf-iii',
      rect: { x: 1300, y: 380, w: 100, h: 150 },
      strain: 'loop',
      mode: 'static',
      nodeAt: { x: 1392, y: 522 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  arcNodes: [{ id: 'AN', x: 1660, y: 386, r: 12 }],
  sockets: [
    { id: 'SK-A', x: 1820, y: 401 },
    { id: 'SK-B', x: 1765, y: 240 },
  ],
  iceBlocks: [{ id: 'ib-v', x: 2188, y: 288, encases: 'T-V' }],
  targets: [
    { id: 'T-V', x: 2208, y: 308, ticks: 0, latch: true },
    { id: 'T-VII', x: 3420, y: 115, ticks: 0, latch: true, facing: 'left' },
  ],
  motes: [
    {
      id: 'mt-vi',
      strain: 'feral',
      path: [
        { x: 2480, y: 395 },
        { x: 2480, y: 505 },
      ],
      speed: 60,
    },
  ],
  turrets: [{ id: 'TU', x: 3200, y: 300, mount: 'pedestal' }],
  posts: [
    { id: 'alpha', x: 3080, y: 420 },
    { id: 'beta', x: 3170, y: 420 },
  ],
  gateSeals: [
    { id: 'I', input: { switch: 'P-I' } },
    { id: 'II', input: { all: ['P-II', 'TB-II'] } },
    { id: 'III', input: { edges: 'P-III', count: 3 } },
    { id: 'IV', input: { all: ['SK-A', 'SK-B'] } },
    { id: 'V', input: { target: 'T-V' } },
    { id: 'VI', input: { hold: 'P-VI', ticks: 240 } },
    { id: 'VII', input: { target: 'T-VII', by: 'bolt' } },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 3268, y: 94, hangFrom: { x: 3268, y: 30 } },
  exit: {
    x: 3780,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Echoes walk through amber glass: bump the cell, step back. Only the hot lane beats the hourglass. A looping echo counts presses; two binds can share one node.',
    'Heavy the pane, Heavy the ice, Stun the bullseye; unmake the mote, then stand. While the turret watches an echo, hook its ring 45° from the west post and tie.',
    'Seals snap for good and outlast the beacon: the first four light it, the last three open the door.',
  ],
};

export const STAGE_138_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Seal I through the amber, then counts seal III in a loop',
          actions: [
            { kind: 'runTo', x: 96 },
            { kind: 'jumpTo', x: 206 },
            { kind: 'walk', dir: 1, ticks: 16 },
            { kind: 'walk', dir: -1, ticks: 24 },
            { kind: 'jumpTo', x: 160 },
            { kind: 'jumpTo', x: 300 },
            { kind: 'runTo', x: 380 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 1350, maxTicks: 200 },
            // Paced in the Loop field: it fractures mid-pace and repeats it.
            { kind: 'walk', dir: -1, ticks: 30 },
            { kind: 'walk', dir: 1, ticks: 30 },
          ],
        },
        {
          roleLabel: 'Binds the node to socket A',
          actions: [
            { kind: 'wait', ticks: 64 },
            { kind: 'runTo', x: 96 },
            { kind: 'jumpTo', x: 160 },
            { kind: 'jumpTo', x: 300 },
            { kind: 'runTo', x: 380 },
            { kind: 'jumpTo', x: 600 },
            { kind: 'runTo', x: 1262 },
            { kind: 'jumpTo', x: 1540 },
            { kind: 'runTo', x: 1600 },
            { kind: 'jumpTo', x: 1740 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'walk', dir: -1, ticks: 2 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'bind' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 96 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 480 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 1262 },
        { kind: 'jumpTo', x: 1540 },
        { kind: 'runTo', x: 1604 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'bind', up: true },
        { kind: 'waitForSwitch', switchId: 'seal:IV', maxTicks: 120 },
        { kind: 'jumpTo', x: 1790 },
        { kind: 'runTo', x: 1880 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Stuns the turret, slips under it, holds its eye',
          actions: [
            { kind: 'runTo', x: 2420 },
            { kind: 'jumpTo', x: 2550 },
            { kind: 'runTo', x: 2680 },
            { kind: 'jumpTo', x: 2730 },
            { kind: 'jumpTo', x: 2900, maxTicks: 12 },
            { kind: 'fire' },
            { kind: 'runTo', x: 3260 },
            { kind: 'jumpTo', x: 3320 },
            { kind: 'waitForTurret', id: 'TU', until: 'aiming', who: -1 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Unmakes the mote, holds seal VI in the pit',
          actions: [
            { kind: 'runTo', x: 2420 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 200 },
            { kind: 'fire', arrow: 'resonance' },
            { kind: 'runTo', x: 2480 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2095 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'heavy' },
        { kind: 'wait', ticks: 14 },
        { kind: 'fire', up: true, arrow: 'heavy' },
        { kind: 'wait', ticks: 14 },
        { kind: 'fire', up: true, arrow: 'stun' },
        { kind: 'runTo', x: 2420 },
        { kind: 'jumpTo', x: 2550 },
        { kind: 'runTo', x: 2680 },
        { kind: 'jumpTo', x: 2730 },
        { kind: 'jumpTo', x: 2850 },
        { kind: 'runTo', x: 3080 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForTurret', id: 'TU', until: 'aiming', who: 0 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 3680 },
        { kind: 'waitForSwitch', switchId: 'gate-seals', maxTicks: 400 },
        { kind: 'runTo', x: 3780 },
      ],
    },
  ],
};
