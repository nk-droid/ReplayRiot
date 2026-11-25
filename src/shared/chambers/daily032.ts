import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 32 · Feral Escort (plans/daily/challenges/daily_032.md), Week 5
 * day 4. The vault plate HP already carries bolted crate C and wants one
 * more body, and only a feral weighs it: the hunter is the key. A feral
 * runs at the nearest clean actor, so you are its leash. Lead it three
 * screens, timing every danger for two bodies, then tree it: stand on
 * perch U (130 px up, out of its 106 px leap) over HP and it waits on the
 * plate beneath you.
 *
 * - Echo 1 idles 4 s, then walks into the crimson field Fc and stands. It
 *   fractures at 316 and tears until 361.
 * - Echo 2 runs ahead: it stuns the sentinel at 325 and slips past, waits
 *   at its mark (x 1540) and walks into the laser at 755, shattering at
 *   767. L is dark until 887.
 * - You wait at x 300 (nearer the feral than echo 2 ever is) and lead it
 *   off with ~150 px in hand: closer than 100 px, a jump of yours looks
 *   like a target above it and it leaps short into a gap. In the corridor
 *   mouth you wait outside the sentinel's lane until 645, when the feral
 *   is close, and stun it (full 2 s: it woke from echo 2's stun 200 ticks
 *   ago). You and the feral pass it; it wakes behind the feral. You cross
 *   L in echo 2's short with the feral 0.6 s behind, jump the spike run,
 *   hop onto C and up onto U, and stand in the portal. The feral steps
 *   onto HP and the door opens around you at 1175 (19.6 s).
 *
 * Changes from the doc:
 * - HP is a feral plate (`feralOnly`; the doc's is plain). On a plain
 *   plate no feral was needed: echo 1 shorted L while echo 2 and you
 *   crossed, echo 2 stood on HP beside the crate and you climbed to the
 *   portal (tested, 1233 ticks).
 * - C is bolted (`fixed`): the feral can't shove it off the plate, and it
 *   hops it like a step, so lingering on C is still a catch. The east wall
 *   closes the vault at x 2680 (doc: floor on to 2880).
 * - Perch U is a one-way ledge (doc: stone). From C the stone perch's
 *   underside stopped every jump up-left onto it. From the floor neither
 *   you nor the feral reaches it (a 106 px jump; U is 130 px up).
 * - The corridor ceiling runs on over L (to x 1680, doc 1440), so the
 *   beam meets stone and nothing climbs over it.
 * - A sentinel stun is 2 s and one within 2 s of its last wake is halved,
 *   so the two stuns have to be far apart: echo 1 dawdles before turning
 *   feral (the doc's feral wakes at 2 s; at 180 px/s it reached the
 *   sentinel 75 ticks after echo 2's stun wore off, and the halved second
 *   stun let the sentinel eat it). Your whole run is 19.6 s (doc ≈ 32 s;
 *   the feral's pace sets it).
 * - Screen 1's terrain is simplified: a step up (80 px), a level 100 px
 *   gap, a step up, a 100 px gap down, a step down into the corridor.
 *   Screen 3 is one step up to the spike run (doc: alternating steps).
 * - Left out: the feral's red target thread, Aegis Pip reward. Post T is
 *   placed (the doc's emergency tether) but the solution doesn't use it.
 */
export const DAILY_032: LevelDef = {
  id: 'daily-032-feral-escort',
  dayLabel: 'Daily 32 • Static Bloom',
  title: 'Feral Escort',
  subtitle: 'The hunter is the key. You are its leash.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 33000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(80, 440),
  platforms: [
    block('fe-wall-w', 0, 0, 40),
    // Screen 1, the Reading Room: feral-sized steps and gaps.
    block('fe-floor-1', 40, 440, 400),
    block('fe-step-1', 440, 360, 80),
    block('fe-shelf', 620, 360, 60),
    block('fe-step-2', 680, 280, 80),
    block('fe-landing', 860, 360, 100),
    // Screen 2, the Stacks: a 140 px corridor under the shelves.
    block('fe-corridor', 960, 440, 1040),
    block('fe-ceiling', 960, 0, 720, 300),
    // Screen 3, the Vault: a step, the spike run, the vault floor.
    block('fe-step-3', 2000, 360, 160),
    block('fe-pit-1', 2160, 520, 100),
    block('fe-plank', 2260, 360, 80, 20),
    block('fe-pit-2', 2340, 520, 100),
    block('fe-vault', 2440, 440, 240),
    ledge('fe-perch', 2520, 310, 120),
    block('fe-wall-e', 2680, 0, 200),
  ],
  switches: [
    {
      id: 'hp',
      x: 2560,
      y: 440,
      width: 120,
      color: 'amber',
      label: 'HP',
      weight: 2,
      feralOnly: true,
      enemyWeight: 'none',
      wirePoints: [
        { x: 2620, y: 444 },
        { x: 2620, y: 460 },
        { x: 2500, y: 460 },
        { x: 2500, y: 320 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'fc',
      rect: { x: 160, y: 340, w: 80, h: 100 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 240, y: 340 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  posts: [{ id: 't', x: 1400, y: 440 }],
  lasers: [
    {
      id: 'l',
      x1: 1600,
      y1: 300,
      x2: 1600,
      y2: 440,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [
    { id: 'sr1', x: 2160, y: 520, width: 100, orientation: 'up' },
    { id: 'sr2', x: 2340, y: 520, width: 100, orientation: 'up' },
  ],
  crates: [{ id: 'c', x: 2640, y: 400, size: 40, fixed: true }],
  sentinels: [
    { id: 's', x: 1200, y: 418, minX: 1120, maxX: 1280, speed: 90, radius: 22 },
  ],
  key: null,
  exit: {
    x: 2580,
    y: 310,
    width: 68,
    height: 86,
    requiredSwitchIds: ['hp'],
    requiresKey: false,
  },
  hints: [
    'The vault plate weighs only a feral. Your echo is the key; you are its leash.',
    'A feral hunts the nearest of you. Stay nearest, keep moving, and time every danger for two.',
    'Stand on the perch over the plate. It will wait beneath you.',
  ],
};

export const DAILY_032_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Turns feral in the crimson field: the key',
      actions: [
        { kind: 'wait', ticks: 240 },
        { kind: 'runTo', x: 200 },
        { kind: 'wait', ticks: 200 },
      ],
    },
    {
      roleLabel: 'Runs ahead, stuns the sentinel and shorts the laser',
      actions: [
        { kind: 'runTo', x: 400 },
        { kind: 'jumpTo', x: 480 },
        { kind: 'jumpTo', x: 650 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'jumpTo', x: 900 },
        { kind: 'runTo', x: 1000 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1540 },
        { kind: 'waitUntil', tick: 755 },
        { kind: 'runTo', x: 1640, maxTicks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 300 },
    { kind: 'waitForClone', clone: 0, strain: 'feral' },
    { kind: 'wait', ticks: 25 },
    { kind: 'runTo', x: 400 },
    { kind: 'jumpTo', x: 480 },
    { kind: 'jumpTo', x: 650 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'jumpTo', x: 900 },
    { kind: 'runTo', x: 1050 },
    { kind: 'waitUntil', tick: 645 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1500 },
    { kind: 'runTo', x: 1900 },
    { kind: 'jumpTo', x: 2080 },
    { kind: 'jumpTo', x: 2300 },
    { kind: 'jumpTo', x: 2500 },
    { kind: 'runTo', x: 2610 },
    { kind: 'jumpTo', x: 2660 },
    { kind: 'jumpTo', x: 2580 },
    { kind: 'wait', ticks: 200 },
  ],
};
