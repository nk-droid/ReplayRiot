import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** Iron-banded: Anchor Arrows snap on it. */
const iron = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/**
 * The crimson mote's orbit round (240, 330), r 90: 36 points, clockwise
 * from the east (written out, so no engine's Math.cos can differ).
 */
const ORBIT_XY: Array<[number, number]> = [
  [330, 330],
  [328.63, 345.63],
  [324.57, 360.78],
  [317.94, 375],
  [308.94, 387.85],
  [297.85, 398.94],
  [285, 407.94],
  [270.78, 414.57],
  [255.63, 418.63],
  [240, 420],
  [224.37, 418.63],
  [209.22, 414.57],
  [195, 407.94],
  [182.15, 398.94],
  [171.06, 387.85],
  [162.06, 375],
  [155.43, 360.78],
  [151.37, 345.63],
  [150, 330],
  [151.37, 314.37],
  [155.43, 299.22],
  [162.06, 285],
  [171.06, 272.15],
  [182.15, 261.06],
  [195, 252.06],
  [209.22, 245.43],
  [224.37, 241.37],
  [240, 240],
  [255.63, 241.37],
  [270.78, 245.43],
  [285, 252.06],
  [297.85, 261.06],
  [308.94, 272.15],
  [317.94, 285],
  [324.57, 299.22],
  [328.63, 314.37],
];
const ORBIT = ORBIT_XY.map(([x, y]) => ({ x, y }));

/**
 * Stage 145 · The Last Lesson (plans/campaign/stages/stage_145.md). One
 * schoolroom, one exit, every tool laid out, and the stage cap: each actor
 * holds exactly one arrow (`quiver.total: 1`, any owned kind picked with
 * SWAP, `quiverCap.ts`) and its one chain. Six jobs, six spends.
 *
 * - Echo 1, the lever, the mote, the plate: from x 414 it hooks the lever
 *   ball LV level and the first reel (a westward pull) flips it on (tick
 *   31); it lets go (its bind hook misses), Swaps to Resonance and shoots
 *   the crimson mote level as it crosses the floor (destroyed at 50), then
 *   walks onto the heavy plate HP's east end (x 233) and freezes in the
 *   grey (147): a body for good.
 * - Echo 2, the glass, the crate, the launcher: 0.3 s behind (the mote),
 *   it runs to x 278 on the orbit's floor, Swaps three times and looses a
 *   45° Heavy Arrow up-left: the pane GP bursts (111). Jump + Chain along
 *   the same line hooks the iron crate IC (126); it reels 22 ticks, turns
 *   and lets go, and IC drops onto HP west of echo 1 (x 176–216). HP holds
 *   two (193): the iron walkway M slides out and the shutter over the
 *   stone boss SO lifts. Echo 2 walks to the vault mark (x 497) and hops.
 * - You: 1.7 s at the spawn, to x 545 under M, onto echo 2's head as it
 *   reaches the mark, ride its hop and jump again at the top (an Echo
 *   Vault, tick 254) onto M, 180 px up. Swap twice, a 45° Anchor Arrow
 *   into SO (ring at (760, 65)), Jump + Chain onto the ring, haul 30 ticks
 *   up to the exit ledge's corner under SO, let go and walk to the door.
 *   7.0 s (par 9 s).
 * - Every actor fires once; removing any of the six spends (three arrows,
 *   three chains) fails the run (`chamberSecrets145.test.ts`).
 * - Longest still stretch: you 1.7 s (at the spawn; the ride on echo 2 is
 *   0.5 s), echo 1 0.2 s, echo 2 0.4 s.
 *
 * Changes from the doc (most close a route with fewer echoes):
 * - M is an iron walkway that slides out only while HP holds two, and the
 *   shutter lifts only while LV is on and HP holds two (doc: M fixed, the
 *   shutter on LV alone). In the doc's room one echo did it all in turn:
 *   glass, crate, launch you onto M, then walk onto HP and freeze (HP =
 *   crate + it) while you waited on M. With M alone gated, an Anchor shot
 *   from the floor reached SO through M's empty place and you hung from it
 *   until HP filled. Now HP must hold two while you vault, with the
 *   launcher in the air: two echoes. The exit itself needs HP (no door
 *   slab D).
 * - The exit ledge is at y 124 (doc 140): from M a running jump reached
 *   140 and skipped the anchor and haul (132 and up is out of reach).
 * - An iron lintel over the shutter (x 750–810, y 0–30): a double vault
 *   from the floor (≈ 380 px) otherwise lands on the shutter's top and
 *   walks onto the ledge. The only way onto the ledge is under SO.
 * - The grey field covers the whole plate (x 105–255, y 280–420; doc x
 *   120–200, y 300–420): an echo on HP's east third hopped there as a
 *   launcher. Any echo on HP now freezes within 1 s and gives no vault (a
 *   mount in live static), so the doc's "echo 1 on the east third goes
 *   feral" failure can't happen.
 * - The mote is a 36-point loop starting 30 ticks along (motes run
 *   polylines), so echo 1 shoots it at 0.65 s (doc ≈ 3.2 s). Echo 2 fires
 *   from x 278 (doc 295, whose 45° line clears the crate's top), echo 1
 *   stands at x 233 (doc 160) so the crate drops in beside it, and echo 2
 *   hops once (doc: every 1.2 s to the end; a player may keep hopping).
 * - In a Bind kit a tap while holding fires the bind hook: both echoes face
 *   away from everything hookable before they let go, so it misses and the
 *   chain comes home.
 *
 * Secret: the gold fragment sits in a plain glass box on a nub over M's
 * west end (only a Heavy Arrow breaks it). It takes a seventh spend, so
 * echo 1 must save its arrow: it flips LV, times the mote (no Resonance),
 * walks under the falling crate to x 102 and looses a 45° Heavy at the
 * box, then steps onto HP; echo 2 times the mote too. You hop from M onto
 * the nub, take the gold and hop back before the anchor
 * (`chamberSecrets145.test.ts`).
 */
export const STAGE_145: LevelDef = {
  id: 'throne-last-lesson',
  dayLabel: 'Lv 145 • Sovereign Throne',
  title: 'The Last Lesson',
  subtitle: 'Spend each thing once.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 9000,
  parMoves: 30,
  teaches: [],
  echoVault: true,
  corruption: true,
  quiver: {
    stun: 5,
    resonance: 2,
    anchor: 2,
    heavy: 2,
    recover: false,
    total: 1,
    types: 'any-owned',
  },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(440, 420),
  platforms: [
    iron(block('ll-ww', 0, 0, 25)),
    iron(block('ll-ew', 935, 0, 25)),
    iron(block('ll-floor', 25, 420, 910)),
    iron(block('ll-shelf', 25, 260, 75, 16)),
    // The pane sealing the shelf: a Heavy Arrow bursts it (6 s regrowth).
    { id: 'll-gp', x: 100, y: 160, width: 10, height: 100, style: 'glass' },
    // M: an iron walkway that slides out only while HP holds two bodies.
    {
      id: 'll-m',
      x: 520,
      y: 240,
      width: 120,
      height: 16,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'll-hp',
      behavior: 'extend',
    },
    iron(block('ll-nub', 380, 160, 60, 16)),
    // The gold box: a plain pane (only a Heavy Arrow breaks it).
    { id: 'll-gbox', x: 380, y: 120, width: 60, height: 40, style: 'glass' },
    iron(block('ll-exit', 760, 124, 175, 16)),
    // The lintel the shutter hangs from: nothing stands over the stone.
    iron(block('ll-lintel', 750, 0, 60, 30)),
    // The stone boss: the room's only anchorable stone.
    block('ll-so', 760, 40, 40, 40),
    // Its iron shutter: open while LV is on and HP holds two.
    {
      id: 'll-shu',
      x: 750,
      y: 30,
      width: 60,
      height: 60,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'll-lv',
      controlledBySwitchIds: ['ll-lv', 'll-hp'],
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'll-hp',
      x: 120,
      y: 420,
      width: 120,
      weight: 2,
      color: 'amber',
      label: 'Exit',
      wirePoints: [
        { x: 180, y: 420 },
        { x: 180, y: 436 },
        { x: 925, y: 436 },
        { x: 925, y: 124 },
      ],
    },
  ],
  levers: [{ id: 'll-lv', x: 600, y: 420, state: 'left', targets: ['ll-shu'] }],
  crates: [{ id: 'll-ic', x: 60, y: 220, size: 40, material: 'iron' }],
  riftFields: [
    {
      id: 'll-gf',
      rect: { x: 105, y: 280, w: 150, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 180, y: 280 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  motes: [
    {
      id: 'll-mt',
      strain: 'feral',
      path: ORBIT,
      mode: 'loop',
      speed: 60,
      offsetTicks: 30,
    },
  ],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 410, y: 140 },
  exit: {
    x: 860,
    y: 124,
    width: 68,
    height: 86,
    requiredSwitchIds: ['ll-hp'],
    requiresKey: false,
  },
  hints: [
    'One arrow and one chain each. Six jobs: the lever, the mote, the glass, the crate, the stone, the climb.',
    'Two bodies on the plate (a past self frozen in the grey, the iron crate behind the glass) raise the walkway and lift the shutter.',
    'The walkway is too high to step to: ride a hopping echo and jump again at the top of its hop.',
    'Keep your own arrow for the stone. Anchor it, haul, and let go over the exit ledge.',
  ],
};

export const STAGE_145_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The lever, the mote, the plate',
      actions: [
        { kind: 'runTo', x: 414 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 1 },
        { kind: 'chain', action: 'release' },
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'runTo', x: 230 },
      ],
    },
    {
      roleLabel: 'The glass, the crate, the launcher',
      actions: [
        { kind: 'waitUntil', tick: 20 },
        { kind: 'runTo', x: 280 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'heavy', up: true },
        { kind: 'wait', ticks: 22 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 22 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 500 },
        { kind: 'wait', ticks: 20 },
        { kind: 'jump' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 100 },
    { kind: 'runTo', x: 545 },
    { kind: 'waitUntil', tick: 180 },
    { kind: 'jumpTo', x: 497 },
    { kind: 'waitUntil', tick: 254 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', arrow: 'anchor', up: true },
    { kind: 'wait', ticks: 22 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 30 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 860 },
  ],
};
