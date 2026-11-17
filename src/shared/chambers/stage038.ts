import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 38 · Hook, Line and Crate (plans/campaign/stages/stage_038.md). The
 * Gaoler's storeroom: everything you need is out of reach, and the chain
 * brings it to you. A 45° throw from the brass marks catches the balcony
 * lever's ball and a reel pulls it over (the niche grille opens); a level
 * throw across the casting pit reels the niche crate onto the wide pit
 * plate (the doorway gate under the wall rises); in the lower bay a 45°
 * throw back up-left reels the shelf crate down into the exit plate's
 * cradle. The exit ledge is 120 px up and nothing else is left to stand
 * on, so the echo does all three jobs and then stands at the ledge's foot
 * as your step.
 *
 * Changes from the doc:
 * - The exit plate sits in a sunken cradle (slot x 730–810, floor y 536),
 *   so the crate on it is flush with the bay floor. On the doc's flat plate
 *   the delivered crate lands at the ledge's foot and is itself a 40 px
 *   step: one runner reels it in, hops on it and jumps to the ledge with no
 *   echo at all.
 * - Shelf S is x 600–660 (doc 600–720) and the shelf crate overhangs its
 *   end by 20 px (x 640–680). A crate flush on the shelf has its underside
 *   covered by the stone, so a 45° hook clanks off the shelf; and its side
 *   face is beyond 200 px of chain from any spot on the floor. The hook
 *   mark is x 801–821 (the throws are aimed from the hand, centre at feet
 *   − 19, not the doc's front edge).
 * - The lever ball is the engine's (lever x, floor − 30) = (240, 260); the
 *   first hook mark is x 77–121 (hand to ball 184–200 px).
 * - A reeled crate stops 24 px from your hand and hangs there until you let
 *   go (the doc's "delivered: the hook lets go"); each reel ends with a tap.
 *   The shelf crate is let go over the cradle, a few ticks short of your
 *   hand: fully reeled it hangs half over you and shoves you into the slot
 *   as it drops (harmless, but the echo has to stand beside it).
 * - Bodies push falling crates: after each release the echo waits for the
 *   crate to land, and it jumps over C1 into the pit.
 * - The secret crate-and-echo tower onto shelf S is 12 px short with the
 *   crate in the cradle; the gold fragment isn't in the engine anyway.
 */
export const STAGE_038: LevelDef = {
  id: 'hook-line-and-crate',
  dayLabel: 'Lv 38 • Foundry',
  title: 'Hook, Line and Crate',
  subtitle: 'Everything worth having is out of reach. Bring it to you.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 22000,
  parMoves: 16,
  echoVault: false,
  teaches: ['chain-hook', 'chain-reel', 'chain-lever'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1 },
  spawn: spawnOn(60, 420),
  platforms: [
    block('hl-ceiling', 25, 0, 910, 40),
    // Floor A (spawn side) and the balcony bracket with the lever.
    block('hl-floor-a', 25, 420, 335),
    block('hl-balcony', 220, 290, 80, 20),
    // The casting pit runs under wall W into the lower bay.
    block('hl-pit-floor', 360, 500, 370),
    // The exit plate's sunken cradle.
    block('hl-cradle-floor', 730, 536, 80, 4),
    block('hl-bay-floor', 810, 500, 125),
    // Wall W: upper wall, the niche's back, and the doorway lintel.
    block('hl-wall-w', 520, 40, 80, 340),
    block('hl-niche-back', 568, 380, 32, 40),
    block('hl-lintel', 520, 420, 80, 20),
    // Shelf S on W's right face, and the exit ledge.
    block('hl-shelf', 600, 340, 60, 20),
    block('hl-exit-ledge', 860, 380, 75),
    {
      id: 'niche-grille',
      x: 520,
      y: 380,
      width: 8,
      height: 40,
      style: 'bridge',
      controlledBySwitchId: 'lv-niche',
      behavior: 'retract',
    },
    {
      id: 'gate-w',
      x: 550,
      y: 440,
      width: 20,
      height: 60,
      style: 'bridge',
      controlledBySwitchId: 'p-pit',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-pit',
      x: 360,
      y: 500,
      width: 120,
      color: 'amber',
      label: 'Pit plate',
      wirePoints: [
        { x: 420, y: 500 },
        { x: 420, y: 470 },
        { x: 560, y: 470 },
      ],
    },
    {
      id: 'p-shelf',
      x: 730,
      y: 536,
      width: 80,
      color: 'amber',
      label: 'Exit plate',
      wirePoints: [
        { x: 770, y: 536 },
        { x: 770, y: 520 },
        { x: 845, y: 520 },
        { x: 845, y: 360 },
        { x: 898, y: 360 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'C1', x: 528, y: 380, size: 40 },
    { id: 'C2', x: 640, y: 300, size: 40 },
  ],
  sentinels: [],
  key: null,
  levers: [
    {
      id: 'lv-niche',
      x: 240,
      y: 290,
      state: 'left',
      targets: ['niche-grille'],
    },
  ],
  exit: {
    x: 898,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-shelf'],
    requiresKey: false,
  },
  hints: [
    'Hold Jump and tap the chain to throw 45° up. Hold the chain to reel.',
    'Reeling a lever pulls it toward you: the balcony lever opens the niche.',
    'Reel the niche crate across the pit onto the wide plate; reel the shelf crate down into the cradle.',
    'The ledge needs a step, and the crate is busy. Record an echo that ends at the ledge.',
  ],
};

export const STAGE_038_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Works all three throws, then stands at the ledge as a step',
      actions: [
        // 45° up from the first brass mark: the lever ball, pulled over.
        { kind: 'runTo', x: 100 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 2 },
        { kind: 'chain', action: 'release' },
        // Level across the pit into the open niche: reel C1 out, let go.
        { kind: 'runTo', x: 364 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        // Over the crate into the pit, through the doorway, to the second mark.
        { kind: 'waitForSwitch', switchId: 'p-pit' },
        { kind: 'jumpTo', x: 480 },
        { kind: 'runTo', x: 700, maxTicks: 400 },
        { kind: 'jumpTo', x: 815 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 37 },
        { kind: 'chain', action: 'release' },
        // Let it drop into the cradle, then stand at the ledge's foot.
        { kind: 'waitForSwitch', switchId: 'p-shelf' },
        { kind: 'runTo', x: 844 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 364 },
    { kind: 'waitForSwitch', switchId: 'p-pit', maxTicks: 600 },
    { kind: 'jumpTo', x: 480 },
    { kind: 'runTo', x: 700, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'p-shelf', maxTicks: 600 },
    { kind: 'jumpTo', x: 844 },
    { kind: 'jumpTo', x: 898 },
    { kind: 'wait', ticks: 20 },
  ],
};
