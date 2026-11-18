import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Midnight bloom openings (ticks). Each breathes once a minute and stays
 * open 2 s, so in a run it opens once. They are 3 s apart: the least that
 * stops anyone riding one bloom to its close and leaping onto the next (a
 * leap off at the close lands by +171 ticks).
 */
const T1 = 145;
const T2 = 325;
const T3 = 505;
const MINUTE = 3600;

/**
 * Vault 125 · The Midnight Bloom (plans/campaign/stages/stage_125.md), a
 * vault (14 gold fragments from the Frostbloom Reaches). Three midnight
 * blooms over the bridal chasm open once each, 3 s apart. An echo standing
 * in a bloom's grey static freezes there a second later and stays a stone
 * step after the petals close.
 *
 * - Echo 1, "twenty", turns back at the spawn and shoots BG: its crate
 *   drops into the cup on `pG` and G1 lifts for good. It runs to the lip,
 *   leaps onto MB1 as it opens and freezes in SF1 (the recorder, immune,
 *   hops back to the lip before MB1 shuts).
 * - Echo 2, "forty", leaps onto echo 1's head and, before the static takes
 *   it, drops the chime bat into the chasm with a 45° Stun Arrow. Then it
 *   hops onto MB2 as it opens and freezes in SF2.
 * - You climb the heads as each is ready (echo 1's once echo 2 has left it,
 *   echo 2's once it's frozen), take MB3 in its 2 s and walk to the arch.
 *
 * Changes from the doc (each keeps an owner's rule, the engine's physics or
 * a route found in the cheese hunt):
 * - Pace (no idle over ~3 s): the blooms open at 2.4, 5.4 and 8.4 s (doc
 *   20, 40, 58 s), still on one-minute cycles. The spawn is nearer (x 170),
 *   with BG behind it (x 90) and its crate's cup at x 110–150, flush with
 *   the floor once filled, so nobody walks under the falling crate. Longest
 *   still stretch: you 2.2 s, echo 2 1.6 s, echo 1 0.8 s. The run is ~10.5 s.
 * - The chain can't hook a chime bat in the engine, so the doc's bind
 *   (BT ↔ RB from the raised step) is left out, with RB and the step.
 *   BT flies only the 42 px gap between MB1's and MB2's petals (x 800–842,
 *   line y 250), where it guards the hop between the frozen heads. A
 *   stunned bat there falls into the chasm and re-forms 4 s after the hit.
 *   Over a bud or open petals it lies as a 20 px step for 3 s; on MB2 that
 *   stood in for echo 2, and on MB1's petals for echo 1. Timing the hop
 *   between its bobs also works.
 * - Spacing (measured running jumps: 222 px onto a floor 40 up, 262 onto
 *   one 38 down, ~278 onto one 79 down; an echo can freeze anywhere its
 *   centre stays in a field, mid-hop too): MB2 at x 910 and MB3 at 1150
 *   (doc 880, 1040), the east lip at 1290 (doc 1160) and the arch 280 px
 *   past it, as in the doc. With the doc's spacing the lip reached MB2
 *   without echo 1, echo 1's head reached MB3 without echo 2, and echo 2's
 *   head reached the east lip without MB3.
 * - SF1/SF2 are 60 px tall (y 320–380; doc 100): an echo freezes at most
 *   41 px over the petals. Their nodes are stalactites (uncoverable).
 * - The clock case is iron and reaches x 640 (doc 600), past the lip's
 *   edge: a coyote jump or an Echo Vault off the lip hits it. The chasm's
 *   walls are crystal (20 px strips): no Anchor Arrow ring anywhere near.
 * - Vaults hide no gold fragment. Left out: the clock face with its
 *   :20/:40/:60 marks and live hand, the midnight-blue bloom skin, the
 *   bride's reflection, the bridal arch and altar decor, the first-clear
 *   Spirit Ink and silver map fragment.
 */
export const STAGE_125: LevelDef = {
  id: 'midnight-bloom',
  dayLabel: 'Vault • Conservatory',
  title: 'The Midnight Bloom',
  subtitle: 'It opens once a minute, and never twice.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  maxClones: 2,
  // 16 Region-6 fragments come before it (103–108, 111–113, 115, 116,
  // 119, 120, 122–124).
  vaultUnlock: { region: 6, goldFragments: 14 },
  parAttempts: 10,
  parTimeMs: 62000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(170, 420),
  platforms: [
    block('mb-w', 25, 420, 85),
    block('mb-cup', 110, 460, 40),
    block('mb-w2', 150, 420, 430),
    // The chasm's walls are crystal and the clock case is iron: no Anchor
    // Arrow bites anywhere a falling or leaping actor could shoot.
    { ...block('mb-lip-w', 580, 420, 20), material: 'crystal' },
    { ...block('mb-case', 380, 220, 260, 20), material: 'metal' },
    { ...block('mb-lip-e', 1290, 420, 20), material: 'crystal' },
    block('mb-e', 1310, 420, 610),
    {
      id: 'g1',
      x: 360,
      y: 0,
      width: 20,
      height: 420,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'pG',
      behavior: 'retract',
    },
  ],
  blooms: [
    { id: 'bg', x: 90, y: 280, cycle: 240, openTicks: 240 },
    { id: 'mb1', x: 720, y: 380, cycle: MINUTE, openTicks: 120, phase: T1 },
    { id: 'mb2', x: 910, y: 380, cycle: MINUTE, openTicks: 120, phase: T2 },
    { id: 'mb3', x: 1150, y: 380, cycle: MINUTE, openTicks: 120, phase: T3 },
  ],
  riftFields: [
    {
      id: 'sf1',
      rect: { x: 660, y: 320, w: 120, h: 60 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 780, y: 320 },
      nodeCoverable: false,
    },
    {
      id: 'sf2',
      rect: { x: 850, y: 320, w: 120, h: 60 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 970, y: 320 },
      nodeCoverable: false,
    },
  ],
  bats: [{ id: 'bt', minX: 800, maxX: 842, y: 250, startX: 800, phaseDeg: 90 }],
  switches: [
    {
      id: 'pG',
      x: 110,
      y: 460,
      width: 40,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 130, y: 460 },
        { x: 130, y: 480 },
        { x: 370, y: 480 },
        { x: 370, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c', x: 110, y: 240, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1570,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A midnight bloom opens once a minute, for two seconds. Freeze an echo on it in the static and it stays a step.',
    'Hop through the static on a frozen echo quickly: linger a second and you freeze there too.',
    'The chime bat guards the gap between the first two steps. Drop it into the chasm with a Stun Arrow.',
  ],
};

export const STAGE_125_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Twenty: drops the crate on the gate plate, freezes on MB1',
      actions: [
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 576 },
        { kind: 'waitUntil', tick: T1 - 22 },
        { kind: 'jumpTo', x: 720 },
        // Frozen a second after landing (the replay); live, you're immune
        // and hop back before MB1 shuts.
        { kind: 'wait', ticks: 60 },
        { kind: 'jumpTo', x: 560 },
      ],
    },
    {
      roleLabel: 'Forty: drops the bat from echo 1, freezes on MB2',
      actions: [
        { kind: 'runTo', x: 576 },
        { kind: 'waitUntil', tick: T2 - 110 },
        { kind: 'jumpTo', x: 720 },
        // Under a second in SF1: a 45° Stun Arrow drops the bat into the
        // chasm (gone 4 s), then onto MB2 as it opens.
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'jumpTo', x: 910 },
        { kind: 'wait', ticks: 62 },
      ],
    },
  ],
  finalPlayer: [
    // Up each head as it's ready: echo 1's once echo 2 has left it, echo
    // 2's once it's frozen, then MB3 in its 2 s.
    { kind: 'runTo', x: 576 },
    { kind: 'waitUntil', tick: T2 - 75 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'waitUntil', tick: T2 + 35 },
    { kind: 'jumpTo', x: 910 },
    { kind: 'waitUntil', tick: T3 - 45 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'jumpTo', x: 1330 },
    { kind: 'runTo', x: 1604 },
  ],
};
