import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 15 · Tug of War (plans/daily/challenges/daily_015.md), Week 3 day 1.
 * One line of floor: an iron crate hangs over it, a one-tile plate lifts
 * the portcullis, and there's a brace plate on each side.
 *
 * Iron is Medium: one Chain I only goes taut on it, two reeling from the
 * same side drag it at 4 px a tick, and nothing stops it but a third chain
 * held from the far side. That brake's length is set where its hook bit, so
 * echo 1 cuts the rope, hooks the crate's east face 80 px out from `br-e`
 * and steps back onto the brace. Echo 2 reels blind from `br-w` (alone it
 * moves nothing). You reel with it: the crate slides 80 px onto the plate
 * and the brake goes red. Let go inside its 60 red ticks, hop the spikes
 * and the crate, and walk out under the raised gate.
 *
 * Change from the doc: the doc wants a plate only the crate can hold,
 * which the engine doesn't have (any body presses a plate). Without a
 * change, one echo standing on `p-park` opens the gate with no chain at
 * all (or an echo petrified on the spikes' east end weighs it as a statue).
 * So a two-tile slab of echo glass covers the plate: echoes stand on it
 * 20 px above the plate, while you and the crate pass through it.
 *
 * Echo 2 stands at the west end of `br-w` and you at the east end, so your
 * level throw doesn't bite its body. The pull starts once the brake is set
 * (≈ 3.6 s; the doc's draft pulled before echo 1 had hooked). The doc's
 * one-echo line still works: skip the brake and stop your own reel inside
 * a 13-tick window.
 */
export const DAILY_015: LevelDef = {
  id: 'daily-015-tug-of-war',
  dayLabel: 'Daily 15 • Links of Iron',
  title: 'Tug of War',
  subtitle: 'One hand can’t move iron. Two hands can’t stop it.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 9000,
  parMoves: 14,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('tw-floor', 25, 420, 910),
    // The hanger beam the crate's rope hangs from.
    block('tw-lintel', 420, 100, 80, 20),
    // Echo glass over the plate: only the crate (or you) can weigh it.
    {
      id: 'tw-glass',
      x: 340,
      y: 400,
      width: 80,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    {
      id: 'gate-x',
      x: 760,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-park',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-park',
      x: 360,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Ballast',
      wirePoints: [
        { x: 380, y: 420 },
        { x: 380, y: 140 },
        { x: 780, y: 140 },
      ],
    },
  ],
  lasers: [],
  spikes: [{ id: 'sp-w', x: 320, y: 420, width: 40, orientation: 'up' }],
  crates: [
    {
      id: 'ic',
      x: 440,
      y: 340,
      size: 40,
      material: 'iron',
      hangFrom: { x: 460, y: 120 },
    },
  ],
  braces: [
    { id: 'br-w', x: 200, y: 420, width: 80 },
    { id: 'br-e', x: 520, y: 420, width: 40 },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 870,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'One chain only strains at iron. Two on the same side drag it.',
    'A chain held from the far side is a brake. Its slack is how far the crate can slide.',
    'Hook from farther out, then step back onto the brace.',
    'Red links snap in a second. Let go.',
  ],
};

export const DAILY_015_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Cuts the rope, hooks the crate 80 px out and brakes from br-e',
      actions: [
        { kind: 'runTo', x: 296 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'runTo', x: 606 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'runTo', x: 526 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Second puller: reels blind from br-w',
      actions: [
        { kind: 'runTo', x: 248 },
        { kind: 'waitUntil', tick: 190 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 200 },
      ],
    },
  ],
  finalPlayer: [
    // East of echo 2, so your hook doesn't bite its body.
    { kind: 'runTo', x: 270 },
    { kind: 'waitUntil', tick: 205 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'reel', ticks: 40 },
    { kind: 'chain', action: 'release' },
    { kind: 'jumpTo', x: 380 },
    { kind: 'runTo', x: 870, maxTicks: 400 },
  ],
};
