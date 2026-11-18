import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 119 · Night Blooms (plans/campaign/stages/stage_119.md).
 * Bloom platforms (`blooms.ts`): breathing floors over a pit, an arrow that
 * snaps one shut, a bud that hides you from a turret, and a tower of echoes
 * folded onto a plate.
 *
 * - Echo 1 (the base) rides the bloom wave B1 → B3, snaps Bc shut from B3
 *   (its crate drops into the cup on `pc`: g1 opens for good), climbs the
 *   side ledge onto B5 and stands just east of its centre.
 * - Echo 2 (the crown) rides the next wave, climbs B5 and stands on echo 1's
 *   head, just west of B5's centre.
 * - You ride the third wave, climb B5 → echo 1 → echo 2, snap B6 shut with a
 *   level shot (its bud hides HL from turret T5), jump onto HL for the key,
 *   come down and snap B5 from the side ledge: the bud's round tip splits
 *   the tower, one echo either side, both onto weight-2 `pG`. G2 rises.
 *
 * Changes from the doc:
 * - The bud is 40 × 60 under the petal line, and nothing stands on its tip:
 *   a body that drops onto it slides off to the nearer side. So the tower
 *   is built off-centre (echo 1 east of B5's centre, echo 2 west of it) and
 *   folds into two bodies side by side on `pG`; stacked, only the lower one
 *   would weigh the plate.
 * - Screen 1's east end moved to fit the buds: Bc is at x 740 (doc 760),
 *   its crate sits on the petals' east end (760–800) beside the bud so it
 *   drops straight down, and `pc` is a 20 px cup (760–800, floor y 440)
 *   that wedges the crate: on a flat floor the next body walking east would
 *   shove it off the plate. B-shy is at x 840 (doc 800), the alcove at
 *   x 900–940 (doc 840–880) and g1 at x 940–960 (doc 880–900), floor to
 *   ceiling (no vault over it).
 * - The alcove is at y 170 and the gold at (920, 140) (doc 200 / 176): from
 *   the doc's spot a jump off the crate (still on Bc) reached the gold
 *   without B-shy.
 * - T5's perch lip runs x 1760–1920 (doc 1840–1920), with G2 hanging under
 *   its west end: the doc's lip let T5 see the floor at x 1500–1700. T5 is
 *   a pedestal mount whose housing sits on the lip (pivot 1880, 268).
 * - HL is a thin one-way crystal shelf (doc: a stone block): T5 looks up at
 *   it from below, and a block's own lip hid most of it. Anchor Arrows snap
 *   on it. The exit is at x 1820.
 * - T5 locks in 20 ticks (doc: the 1 s default) and the key sits at HL's
 *   east end (1590, 120; doc 1550): with a 1 s lock a quick hop for the key
 *   was over before T5 could fire, so the cover was optional. Uncovered, its
 *   bolt now flies while you're on the shelf and chases you down onto the
 *   tower. B6's own closing (every 4 s) and a Stun still work as cover.
 * - The fold is a level shot from the side ledge (doc: 45° from the floor
 *   at x 1249); both work.
 */
export const STAGE_119: LevelDef = {
  id: 'night-blooms',
  dayLabel: 'Lv 119 • Conservatory',
  title: 'Night Blooms',
  subtitle: 'An arrow shuts a bloom. Whatever stands on it falls.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 24000,
  parMoves: 28,
  teaches: ['bloom-platform'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(60, 420),
  platforms: [
    // Screen 1: the Moon Garden.
    block('nb-s1', 25, 420, 175),
    block('nb-land', 680, 420, 80),
    block('nb-cup', 760, 440, 40),
    block('nb-land2', 800, 420, 1120),
    block('nb-alc', 900, 170, 40, 20),
    {
      id: 'g1',
      x: 940,
      y: 0,
      width: 20,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: 'pc',
      behavior: 'retract',
    },
    // Screen 2: the Bridal Shelf.
    block('nb-side', 1200, 340, 80, 20),
    // A thin crystal shelf: T5 sees over its lip to all of it.
    { ...ledge('nb-hl', 1500, 144, 100), material: 'crystal' },
    block('nb-perch', 1760, 300, 160, 20),
    {
      id: 'g2',
      x: 1760,
      y: 320,
      width: 20,
      height: 100,
      style: 'bridge',
      controlledBySwitchId: 'pG',
      behavior: 'retract',
    },
  ],
  blooms: [
    { id: 'b1', x: 280, y: 360, cycle: 240, phase: 0 },
    { id: 'b2', x: 440, y: 360, cycle: 240, phase: 80 },
    { id: 'b3', x: 600, y: 360, cycle: 240, phase: 160 },
    { id: 'bc', x: 740, y: 340, cycle: 240, openTicks: 240 },
    { id: 'b-shy', x: 840, y: 260, cycle: 360, openTicks: 60 },
    { id: 'b5', x: 1360, y: 300, cycle: 240, openTicks: 240, width: 120 },
    { id: 'b6', x: 1700, y: 175, cycle: 240, phase: 0 },
  ],
  turrets: [
    { id: 't5', x: 1880, y: 268, mount: 'pedestal', range: 400, lockTicks: 20 },
  ],
  switches: [
    {
      id: 'pc',
      x: 760,
      y: 440,
      width: 40,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 780, y: 440 },
        { x: 950, y: 440 },
      ],
    },
    {
      id: 'pG',
      x: 1320,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Garden gate',
      weight: 2,
      wirePoints: [
        { x: 1360, y: 420 },
        { x: 1770, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'cr', x: 760, y: 300, size: 40 }],
  sentinels: [],
  key: { id: 'bridal-key', x: 1590, y: 120 },
  goldFragment: { x: 920, y: 140 },
  exit: {
    x: 1820,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pG'],
    requiresKey: true,
  },
  hints: [
    'Blooms breathe: hop with the wave, never onto one that trembles.',
    'An arrow snaps an open bloom shut. Whatever stands on it falls.',
    'A shut bud hides you from the turret. A bud has a round tip: two echoes on it fall to either side.',
  ],
};

/** The bloom wave across the pit (B1 → B2 → B3), from the spawn stone. */
const WAVE: LevelSolutionScript['finalPlayer'] = [
  { kind: 'runTo', x: 170 },
  { kind: 'jumpTo', x: 280 },
  { kind: 'waitForBloom', id: 'b2', until: 'open' },
  { kind: 'jumpTo', x: 440 },
  { kind: 'waitForBloom', id: 'b3', until: 'open' },
  { kind: 'jumpTo', x: 600 },
];

/** Once the crate holds g1: over the bud and the cup, up onto the side ledge. */
const TO_LEDGE: LevelSolutionScript['finalPlayer'] = [
  { kind: 'waitForSwitch', switchId: 'pc' },
  { kind: 'jumpTo', x: 840 },
  { kind: 'runTo', x: 1120 },
  { kind: 'jumpTo', x: 1250 },
];

export const STAGE_119_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Snaps Bc (its crate holds g1), then the tower base on B5',
      actions: [
        ...WAVE,
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...TO_LEDGE,
        { kind: 'jumpTo', x: 1366 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'The crown: stands on echo 1, west of the bud',
      actions: [
        ...WAVE,
        ...TO_LEDGE,
        { kind: 'jumpTo', x: 1330 },
        { kind: 'jumpTo', x: 1352 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: [
    ...WAVE,
    ...TO_LEDGE,
    // A breath on the side ledge while echo 2 climbs onto echo 1.
    { kind: 'wait', ticks: 40 },
    { kind: 'jumpTo', x: 1330 },
    { kind: 'jumpTo', x: 1352 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'jumpTo', x: 1520 },
    { kind: 'runTo', x: 1580 },
    { kind: 'runTo', x: 1250 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1830, maxTicks: 400 },
  ],
};
