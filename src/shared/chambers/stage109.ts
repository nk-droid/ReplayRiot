import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { rayLaser } from '../prisms';
import { block, ledge, spawnOn } from './build';

/** Smooth geode wall: no hook bites it, no Anchor Arrow embeds in it. */
const crystal = (p: PlatformDef): PlatformDef => ({
  ...p,
  material: 'crystal',
});

/**
 * Stage 109 · The Heart Geode (plans/campaign/stages/stage_109.md), a vault
 * (4 gold fragments from the Frostbloom Reaches). A dormant iron rook
 * (`rooks.ts`) stands on the weight-2 plate that opens the portcullis,
 * inside a cage of light routed by two sealed crystals (`prisms.ts`).
 * Toppled, the rook is two plate bodies for 5 s; a winch whose plate is
 * held re-topples it as it rises, so it stays down for good. The winch's
 * plate is inside the cage. A second ray, the crown, walls off the
 * portcullis until the set prism P3 is reeled from S to SE.
 *
 * - Echo 1, the breaker, drops beside the cage, throws its chain level
 *   through the lit west wall onto the rook's back ring, ties it at W1 (the
 *   dormant rook doesn't pull: the chain waits) and holds the breaker plate
 *   under the stair: the west wall goes dark for 1.75 s.
 * - Echo 2, the winch-hand, trails it, runs in while the wall is dark,
 *   jumps the rook (its overhead swing winds up and misses) and stands on
 *   `p-winch`, 73 px from its face. The winch reels: the rook topples onto
 *   `p-heart` (tick 336) and the portcullis rises for good.
 * - You jump from T to the over-route, jump its gap over the cage's top
 *   beam, hook P3's collar 45° from LP3, reel it counter-clockwise to SE,
 *   drop and walk out. Exit at 7.6 s.
 *
 * Changes from the doc (each keeps an owner's rule or closes a route found
 * in the cheese hunt):
 * - No martyr: no echo dies in the intended solution. The doc's echo 1
 *   shattered on the cage for a 2 s short. Now a plain plate, the breaker
 *   (x 560–600, under the stair), cuts the west wall while held. Only the
 *   west wall: the cage is two rays from floor emitters at x 700 and x 1220
 *   that fold at the far crystal (PF1 faces E, PF2 faces W; doc: one ray,
 *   PF2 facing S), so the top beam is doubled and stays lit. If the
 *   breaker opened the whole cage, an echo holding it let you tie, tread
 *   `p-winch` yourself and walk out east inside the 5 s topple (one echo).
 *   With only the west wall open, the way out is back over the stair: at
 *   5 s you're still on the stair and the gate shuts. A plate, not a timer:
 *   nobody can press it and get in.
 * - Echo 1 ties the rook, not you: one chain each, and yours has to reel
 *   P3 (a tie at W1 keeps it). The doc lists the echo tie as valid.
 * - A stone lintel (x 1700–1740, y 820–880) closes the 60 px slot between
 *   the 120 px portcullis and the alcove ceiling. Through it one echo was
 *   enough: it reeled P3 and stood at the gate, and you hopped from its head
 *   onto the gate's top and walked over (escaped at 9.5 s, no rook).
 * - The stair sits right under T's east edge, so the way down is T → L5 →
 *   L4 and a drop off L4's east end, straight down beside the west wall (an
 *   actor at x 662 clears the beam).
 * - The toppled rook lies on its own tile plus the tile behind it (engine
 *   rule): x 840–920, centre 880, inside `p-heart` (doc: centred, 860–940).
 * - The geode's walls and roof (the doc's 25 px margins) are crystal: no
 *   Anchor Arrow embeds in them.
 * - Vaults hide no gold fragment. Left out: the first-clear Spirit Ink and
 *   silver map fragment, the sealed crystals' iron sheaths, the dormant-rook
 *   pose, the winch crank, the painted 76 px mark and the Shepherd mural.
 */
export const STAGE_109: LevelDef = {
  id: 'heart-geode',
  dayLabel: 'Lv 109 • Vault • Caverns',
  title: 'The Heart Geode',
  subtitle: 'A cage of light around a sleeping tower.',
  bgKey: 'bg-crystal-caverns',
  bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  vaultUnlock: { region: 6, goldFragments: 4 },
  parAttempts: 9,
  parTimeMs: 10000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(60, 520),
  platforms: [
    crystal(block('hg-wall-w', 0, 0, 25, 1080)),
    crystal(block('hg-wall-e', 1895, 0, 25, 1080)),
    crystal(block('hg-roof', 25, 0, 1870, 25)),
    block('hg-t', 25, 520, 475, 40),
    block('hg-floor', 25, 1000, 1870, 80),
    // The stair (L1–L5) and the over-route O, with its gap x 760–920 right
    // over the cage's top beam. LP3 is hg-o2's east end.
    ledge('hg-l1', 500, 920, 80),
    ledge('hg-l2', 580, 840, 80),
    ledge('hg-l3', 500, 760, 80),
    ledge('hg-l4', 580, 680, 80),
    ledge('hg-l5', 500, 600, 80),
    ledge('hg-o1', 680, 520, 80),
    ledge('hg-o2', 920, 520, 440),
    // The portal alcove: 180 px of headroom, and a lintel down to the gate.
    block('hg-alc', 1600, 800, 295, 20),
    block('hg-lintel', 1700, 820, 40, 60),
    {
      id: 'gate-heart',
      x: 1700,
      y: 880,
      width: 40,
      height: 120,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'p-heart',
      behavior: 'retract',
    },
  ],
  // Asleep on the vault plate, facing east; its back ring at (876, 975).
  rooks: [
    { id: 'r-heart', x: 900, y: 1000, dir: 1, dormant: true, ringY: 975 },
  ],
  winches: [{ id: 'w1', x: 640, y: 1000, plateId: 'p-winch' }],
  switches: [
    {
      id: 'p-breaker',
      x: 560,
      y: 1000,
      width: 40,
      color: 'cyan',
      label: 'Breaker',
      wirePoints: [
        { x: 580, y: 1000 },
        { x: 580, y: 1040 },
        { x: 700, y: 1040 },
        { x: 700, y: 1000 },
      ],
    },
    {
      id: 'p-heart',
      x: 860,
      y: 1000,
      width: 80,
      color: 'amber',
      label: 'Vault',
      weight: 2,
      wirePoints: [
        { x: 900, y: 1000 },
        { x: 900, y: 1040 },
        { x: 1720, y: 1040 },
        { x: 1720, y: 1000 },
      ],
    },
    {
      id: 'p-winch',
      x: 990,
      y: 1000,
      width: 80,
      color: 'cyan',
      label: 'Winch',
      wirePoints: [
        { x: 1030, y: 1000 },
        { x: 1030, y: 1040 },
        { x: 640, y: 1040 },
      ],
    },
  ],
  // The cage: two rays from the floor that fold at the far crystal (PF1
  // faces E, PF2 faces W), so the top beam is doubled. The breaker cuts only
  // the west one. The crown: down x 1460 through P3.
  lasers: [
    rayLaser('lz-cage-w', 700, 1000, 270, {
      controlledBySwitchIds: ['p-breaker'],
    }),
    rayLaser('lz-cage-e', 1220, 1000, 270),
    rayLaser('lz-crown', 1460, 25, 90),
  ],
  prisms: [
    { id: 'pf1', x: 700, y: 640, angle: 0, hookable: false, sealed: true },
    { id: 'pf2', x: 1220, y: 640, angle: 180, hookable: false, sealed: true },
    { id: 'p3', x: 1460, y: 360, angle: 90, collar: { x: 1460, y: 344 } },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: 1000,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Toppled onto its plate, the rook is two bodies. That is the key.',
    'Five seconds is not enough. A winch whose plate is held pulls it down again.',
    'Chains pass through light; bodies don’t. The breaker darkens only the west wall.',
    'Arrows turn the upper prism clockwise. Keep a chain free to pull its collar toward you.',
  ],
};

export const STAGE_109_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The breaker: ties the rook to W1, then darkens the west wall',
      actions: [
        { kind: 'runTo', x: 676 },
        { kind: 'runTo', x: 640 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 580 },
        { kind: 'wait', ticks: 90 },
        { kind: 'runTo', x: 540 },
      ],
    },
    {
      roleLabel: 'The winch-hand: in while the wall is dark, over the rook',
      actions: [
        { kind: 'wait', ticks: 18 },
        { kind: 'runTo', x: 676 },
        { kind: 'waitForLaser', laserId: 'lz-cage-w', on: false },
        { kind: 'runTo', x: 826 },
        { kind: 'jumpTo', x: 1018 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 480 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'runTo', x: 752 },
    { kind: 'jumpTo', x: 980 },
    { kind: 'runTo', x: 1306 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 2 },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
  ],
};
